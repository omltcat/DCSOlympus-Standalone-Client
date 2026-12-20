// The browser sees one loopback origin. Only Olympus data routes leave this process.
import http from "node:http";
import tls from "node:tls";
import { createPublicKey } from "node:crypto";
import wire from "./olympus-wire.cjs";
import { folder, scanMaps, serveMap } from "./maps.mjs";
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";

process.chdir(import.meta.dirname);
const config = JSON.parse(fs.readFileSync("config.json", "utf8").replace(/^\uFEFF/, ""));
const upstream = new URL(config.server);
const host = upstream.hostname.replace(/^\[|\]$/g, "");
const address = upstream.host;
const remotePort = Number(upstream.port);
const port = config.localPort;
const roles = ["Game master", "Blue commander", "Red commander"];
const role = roles.find(name => name.toLowerCase() === String(config.defaultRole ?? roles[0]).trim().toLowerCase());
const password = config.password ?? "";
const browser = String(config.browser ?? "default").trim().toLowerCase();
const showSrsUI = config.showSrsUI ?? false;
if (!role || typeof password !== "string") throw Error("Use Game master, Blue commander or Red commander for defaultRole and a string for password.");
if (!["default", "chrome", "chromium", "edge", "firefox", "disabled"].includes(browser))
  throw Error("Use default, chrome, chromium, edge, firefox or disabled for browser.");
if (typeof showSrsUI !== "boolean") throw Error("Use true or false for showSrsUI.");
if (upstream.protocol !== "tls:" || !/^[a-z0-9.:-]+$/i.test(host) || !remotePort || upstream.username || upstream.password ||
    upstream.search || upstream.hash || !["", "/"].includes(upstream.pathname) || !Number.isInteger(port) || port < 1 || port > 65535)
  throw Error("Use tls://host:port for server and a valid localPort in config.json.");
if (["localhost", "127.0.0.1", "::1"].includes(host) && remotePort === port)
  throw Error("Choose a different localPort.");
const trustedKey = createPublicKey(fs.readFileSync("server-public-key.pem"));
const local = "127.0.0.1:" + port;
const origin = "http://" + local;
const types = {
  ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".gif": "image/gif", ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json", ".json": "application/json"
};
// Index packaged files once. Browser paths are never used as filesystem paths.
const files = new Map();
for (const name of fs.readdirSync("public", { recursive: true })) {
  if (types[path.extname(name)]) files.set("/" + name.replaceAll("\\", "/"), path.join("public", name));
}
for (const unit of ["aircraft", "helicopter", "groundunit", "navyunit"]) {
  const name = unit + "database";
  files.set("/api/databases/units/" + name, "units/" + name + ".json");
}
const html = fs.readFileSync("public/index.html", "utf8").replace("<head>",
  '<head><meta name="olympus-role" content="' + role + '"><meta name="olympus-maps" content="' + scanMaps() +
  '" data-folder="' + encodeURIComponent(folder) + '"><meta name="olympus-srs-ui" content="' + (showSrsUI ? "true" : "false") + '">');

/**
 * The public key replaces CA and DNS authentication. The connection is private
 * to this function until the server proves possession of the pinned key.
 * @returns {tls.TLSSocket} Transport that emits readyForOlympus only after verification.
 */
function openStream() {
  // tls.connect resolves host locally. Omitting servername keeps SNI out of ClientHello.
  const socket = tls.connect({
    host, port: remotePort, minVersion: "TLSv1.3", ALPNProtocols: [wire.protocol],
    rejectUnauthorized: false
  });
  socket.once("secureConnect", () => {
    try {
      const certificate = socket.getPeerX509Certificate();
      if (!certificate || !trustedKey.equals(certificate.publicKey))
        throw Error("Server public key mismatch. Check server-public-key.pem.");
      if (socket.alpnProtocol !== wire.protocol) throw Error("Expected Olympus TCP service");
      socket.emit("readyForOlympus");
    } catch (error) { socket.destroy(error); }
  });
  return socket;
}

let connection;
let serial = 0;

/**
 * Share one authenticated connection across concurrent polls. When it fails, fail
 * outstanding requests once. Only a new request may establish another connection.
 * @returns {Promise<object>} Ready stream and its pending browser responses.
 */
function connect() {
  if (connection) return connection;
  const pending = new Map();
  connection = new Promise((resolve, reject) => {
    const socket = openStream();
    const deadline = setTimeout(() => socket.destroy(Error("Olympus handshake timed out")), 10000);
    socket.on("error", error => {
      console.error("Olympus connection failed:", error.message);
      reject(error);
    });
    socket.once("close", () => {
      clearTimeout(deadline);
      connection = undefined;
      reject(Error("Connection closed"));
      for (const res of pending.values()) res.writeHead(502).end();
      pending.clear();
    });
    socket.once("readyForOlympus", () => {
      clearTimeout(deadline);
      wire.listen(socket, ({ id, status, type, roles }, body) => {
        const res = pending.get(id);
        if (!res) return;
        if (type) res.setHeader("Content-Type", type);
        if (roles) res.setHeader("X-Enabled-Command-Modes", roles);
        res.writeHead(status).end(body);
        pending.delete(id);
      });
      resolve({ socket, pending });
    });
  });
  return connection;
}

/**
 * @param {http.IncomingMessage} req Browser request.
 * @param {http.ServerResponse} res Browser response.
 * @param {object} operation Named Olympus operation and its arguments.
 * @returns {Promise<void>} Settles after dispatch or a connection failure.
 */
async function forward(req, res, operation) {
  try {
    const body = await wire.collect(req);
    const { socket, pending } = await connect();
    if (res.destroyed) return;
    if (pending.size >= 128) return res.writeHead(503).end();
    const id = ++serial;
    const timer = setTimeout(() => {
      if (pending.delete(id)) res.writeHead(504).end();
    }, 35000);
    res.once("close", () => {
      clearTimeout(timer);
      pending.delete(id);
    });
    pending.set(id, res);
    wire.send(socket, { id, ...operation, auth: req.headers.authorization, mode: req.headers["x-command-mode"] }, body);
  } catch {
    if (!res.destroyed) res.writeHead(502).end("Cannot reach Olympus. Check the client console and config.json.");
  }
}

/**
 * @param {http.IncomingMessage} req Browser request for a local file or Olympus data.
 * @param {http.ServerResponse} res Response confined to this client origin.
 */
function serve(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.headers.host !== local || (req.headers.origin && req.headers.origin !== origin) ||
      (req.headers["sec-fetch-site"] && !["same-origin", "none"].includes(req.headers["sec-fetch-site"])) ||
      (!["GET", "HEAD"].includes(req.method) && req.headers.origin !== origin)) return res.writeHead(403).end();
  let url;
  try { url = decodeURIComponent(req.url.split("?")[0]); }
  catch { return res.writeHead(400).end(); }
  // Only the local login form can request the prefill. Keep it out of HTML, URLs and logs.
  if (req.method === "POST" && url === "/client/password" && req.headers["x-olympus-prefill"] === "1") {
    return res.writeHead(200, {"Content-Type":"application/json"}).end(JSON.stringify(password));
  }
  if (url.includes("\\") || url.split("/").some(p => p === "." || p === "..")) return res.writeHead(400).end();
  if (url.startsWith("/maps/") && ["GET", "HEAD"].includes(req.method)) return serveMap(req, res, url.slice(6));
  if (req.method === "GET") {
    if (url === "/" || url === "/index.html") return res.writeHead(200, {"Content-Type":"text/html; charset=utf-8"}).end(html);
    const file = files.get(url);
    if (file) {
      res.setHeader("Content-Type", types[path.extname(file)]);
      fs.createReadStream(file).on("error", () => res.destroy()).pipe(res);
      return;
    }
  }
  const operation = wire.identify(req.method, req.url);
  if (operation) return forward(req, res, operation);
  res.writeHead(404).end();
}

/**
 * @param {string} choice Validated browser name.
 * @returns {string | undefined} Installed executable, or undefined if unavailable.
 */
function findBrowser(choice) {
  if (choice === "default") return path.join(process.env.SystemRoot, "explorer.exe");
  const [exe, folder] = {
    chrome: ["chrome.exe", "Google/Chrome/Application"],
    chromium: ["chromium.exe", "Chromium/Application"],
    edge: ["msedge.exe", "Microsoft/Edge/Application"],
    firefox: ["firefox.exe", "Mozilla Firefox"]
  }[choice];
  // Windows App Paths also covers custom installations outside Program Files.
  for (const hive of ["HKCU", "HKLM"]) {
    try {
      const key = hive + "\\Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\" + exe;
      // Missing registry entries are normal. Report failure only after checking all locations.
      const result = execFileSync(path.join(process.env.SystemRoot, "System32", "reg.exe"),
        ["query", key, "/ve"], { encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
      const file = result.match(/REG_SZ\s+([^\r\n]+)/)?.[1].trim().replace(/^"|"$/g, "");
      if (file && path.isAbsolute(file) && fs.existsSync(file)) return file;
    } catch {
      // Some browsers only install in a standard directory or on PATH.
    }
  }
  const roots = [process.env.LOCALAPPDATA, process.env.ProgramFiles, process.env["ProgramFiles(x86)"]];
  const dirs = roots.filter(Boolean).map(root => path.join(root, folder));
  // Chromium builds often ship as chrome.exe inside the Chromium directory.
  for (const dir of dirs) {
    for (const name of choice === "chromium" ? [exe, "chrome.exe"] : [exe]) {
      const file = path.join(dir, name);
      if (fs.existsSync(file)) return file;
    }
  }
  return process.env.PATH.split(path.delimiter).filter(dir => path.isAbsolute(dir))
    .map(dir => path.join(dir, exe)).find(file => fs.existsSync(file));
}

const app = http.createServer(serve);
app.on("error", error => {
  console.error("Cannot start local service:", error.message);
  process.exitCode = 1;
});
app.listen(port, "127.0.0.1", () => {
  console.log("Olympus client", origin, "-> TLS", address);
  console.log("Keep this window open. Press Ctrl+C to stop. Reload the browser after reconnecting.");
  if (browser !== "disabled" && !process.argv.includes("--no-browser")) {
    const file = findBrowser(browser);
    if (!file) return console.warn("Could not locate", browser, "— open", origin, "manually.");
    const child = spawn(file, [origin + "/"], { stdio: "ignore", detached: true });
    child.on("error", () => console.warn("Could not launch", browser, "— open", origin, "manually."));
    child.unref();
  }
});
