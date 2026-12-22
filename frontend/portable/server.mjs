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
if (typeof config.server !== "string" || !config.server.trim())
  throw Error("Set server (tls://host:port) in config.json.");
let upstream;
try { upstream = new URL(config.server.trim()); }
catch { throw Error("Use tls://host:port for server in config.json."); }
const host = upstream.hostname.replace(/^\[|\]$/g, "");
const address = upstream.host;
const remotePort = Number(upstream.port);
const port = config.localPort;
const roles = ["Game master", "Blue commander", "Red commander"];
const role = roles.find(name => name.toLowerCase() === String(config.defaultRole ?? roles[0]).trim().toLowerCase());
const password = config.password ?? "";
const accessToken = typeof config.accessToken === "string" ? config.accessToken.trim() : "";
const rawFiddle = config.fiddle === undefined ? {} : config.fiddle;
if (!rawFiddle || typeof rawFiddle !== "object" || Array.isArray(rawFiddle))
  throw Error("fiddle in config.json must be an object.");
const fiddle = {
  enabled: rawFiddle.enabled ?? false,
  missionPort: rawFiddle.missionPort ?? 12080,
  guiPort: rawFiddle.guiPort ?? 12081
};
if (typeof fiddle.enabled !== "boolean") throw Error("Use true or false for fiddle.enabled in config.json.");
for (const [label, value] of [["fiddle.missionPort", fiddle.missionPort], ["fiddle.guiPort", fiddle.guiPort]]) {
  if (!Number.isInteger(value) || value < 1 || value > 65535)
    throw Error(`Use a valid port (1-65535) for ${label} in config.json.`);
}
if (fiddle.enabled && (fiddle.missionPort === port || fiddle.guiPort === port || fiddle.missionPort === fiddle.guiPort))
  throw Error("localPort, fiddle.missionPort, and fiddle.guiPort must be distinct.");
const browser = String(config.browser ?? "default").trim().toLowerCase();
const showSrsUI = config.showSrsUI ?? false;
if (!accessToken || accessToken.length > 256)
  throw Error("Set accessToken in config.json. Obtain a token from your server administrator.");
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
  '" data-folder="' + encodeURIComponent(folder) + '"><meta name="olympus-srs-ui" content="' + (showSrsUI ? "true" : "false") +
  '"><meta name="olympus-fiddle-ui" content="' + (fiddle.enabled ? "true" : "false") +
  '"><meta name="olympus-custom-drawings" content="true">');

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
let serverAllowsFiddle = false;
let serverFiddleKnown = false;
const markupSseClients = new Set();

/**
 * Push a JSON Custom drawings state event to every open local SSE browser tab.
 * @param {Buffer} payload UTF-8 JSON bytes received from the server over OLY1.
 */
function broadcastMarkupsEvent(payload) {
  const frame = `data: ${payload.toString("utf8")}\n\n`;
  for (const res of markupSseClients) {
    if (res.destroyed || res.writableEnded) {
      markupSseClients.delete(res);
      continue;
    }
    try { res.write(frame); }
    catch { markupSseClients.delete(res); }
  }
}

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
      // Authenticate the TLS stream with the Layer-1 access token before forwarding any poll.
      let authenticated = false;
      const helloId = ++serial;
      wire.listen(socket, ({ id, op, status, type, roles, cors, fiddle: fiddleAllowed }, body) => {
        if (!authenticated) {
          if (id !== helloId) {
            socket.destroy(Error("Unexpected server response before authentication"));
            return;
          }
          if (status === 200) {
            authenticated = true;
            serverAllowsFiddle = Boolean(fiddleAllowed);
            serverFiddleKnown = true;
            clearTimeout(deadline);
            resolve({ socket, pending });
          } else if (status === 401) {
            socket.destroy(Error("Olympus access token rejected. Check accessToken in config.json."));
          } else if (status === 429) {
            socket.destroy(Error("Too many failed authentication attempts. Wait before retrying."));
          } else {
            socket.destroy(Error("Olympus authentication failed (status " + status + ")."));
          }
          return;
        }
        if (id === 0 && op === wire.markupsEventOp) {
          broadcastMarkupsEvent(body);
          return;
        }
        const res = pending.get(id);
        if (!res) return;
        if (type) res.setHeader("Content-Type", type);
        if (roles) res.setHeader("X-Enabled-Command-Modes", roles);
        if (cors) res.setHeader("Access-Control-Allow-Origin", cors);
        res.writeHead(status).end(body);
        pending.delete(id);
      });
      wire.send(socket, { id: helloId, op: wire.helloOp, token: accessToken }, Buffer.alloc(0));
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
  if (url === "/client/fiddle" && req.method === "GET") {
    return handleGetFiddleStatus(res);
  }
  if (url === "/client/fiddle" && req.method === "POST") {
    return handleSetFiddleStatus(req, res);
  }
  if (url === "/client/markups/events" && req.method === "GET") {
    return handleMarkupsEvents(res);
  }
  if (url === "/client/markups" && req.method === "GET") {
    return forwardMarkups(req, res, "get");
  }
  if (url === "/client/markups" && req.method === "POST") {
    return forwardMarkups(req, res, "create");
  }
  if (url === "/client/markups" && req.method === "PUT") {
    return forwardMarkups(req, res, "update");
  }
  if (url === "/client/markups" && req.method === "DELETE") {
    return forwardMarkups(req, res, "delete");
  }
  if (url === "/client/markups/load-last" && req.method === "POST") {
    return forwardMarkups(req, res, "loadLast");
  }
  // Client-program-originated Fiddle routes work for all authenticated clients regardless of local port state or --fiddle flag.
  if (url.startsWith("/client/fiddle/mission/") || url.startsWith("/client/fiddle/gui/")) {
    const target = url.startsWith("/client/fiddle/mission/") ? "mission" : "gui";
    const prefix = "/client/fiddle/" + target;
    const rawUrl = (req.url || "").slice(prefix.length) || "/";
    return forwardFiddle(req, res, target, rawUrl, wire.clientFiddleOp);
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

/**
 * Open a local Server-Sent Events stream for real-time Custom drawings updates.
 * Ensures the shared TLS connection is active so server push events can arrive immediately.
 * @param {http.ServerResponse} res Local same-origin SSE response.
 */
function handleMarkupsEvents(res) {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-store",
    Connection: "keep-alive"
  });
  res.write(": connected\n\n");
  markupSseClients.add(res);
  const heartbeat = setInterval(() => {
    if (res.destroyed || res.writableEnded) {
      clearInterval(heartbeat);
      markupSseClients.delete(res);
      return;
    }
    try { res.write(": ping\n\n"); }
    catch {
      clearInterval(heartbeat);
      markupSseClients.delete(res);
    }
  }, 25000);
  heartbeat.unref();
  res.once("close", () => {
    clearInterval(heartbeat);
    markupSseClients.delete(res);
  });
  connect().catch(() => { /* Retried on next client request or reconnect. */ });
}

/**
 * Forward a same-origin Custom drawings action over the authenticated OLY1 TLS stream.
 * @param {http.IncomingMessage} req Local browser request.
 * @param {http.ServerResponse} res Local browser response.
 * @param {"get" | "create" | "update" | "delete" | "loadLast"} action Server markups action.
 * @returns {Promise<void>} Settles after dispatch or connection failure.
 */
async function forwardMarkups(req, res, action) {
  try {
    const body = action === "get" ? Buffer.alloc(0) : await wire.collect(req);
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
    wire.send(socket, { id, op: wire.markupsOp, action }, body);
  } catch {
    if (!res.destroyed) {
      res.writeHead(502, { "Content-Type": "application/json" }).end(JSON.stringify({ error: "Cannot reach Olympus server" }));
    }
  }
}

/**
 * Proxy a local DCS Fiddle HTTP request over the authenticated TLS stream.
 * Strips any incoming Authorization header; Fiddle credentials live strictly on the server.
 * @param {http.IncomingMessage} req Incoming Fiddle HTTP request from any origin or internal route.
 * @param {http.ServerResponse} res HTTP response back to the local caller.
 * @param {"mission" | "gui"} target Target DCS Lua environment on the server.
 * @param {string} [rawUrlOverride] Optional stripped request URL (`/<base64>?env=...`) for internal routes.
 * @param {string} [wireOp] Wire operation name (`wire.fiddleOp` for local ports, `wire.clientFiddleOp` for client-originated calls).
 * @returns {Promise<void>} Settles after dispatch or connection failure.
 */
async function forwardFiddle(req, res, target, rawUrlOverride, wireOp = wire.fiddleOp) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "*");
    res.setHeader("Access-Control-Allow-Private-Network", "true");
    res.writeHead(204).end();
    return;
  }
  try {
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
    // Carry the full request URL in the body buffer to avoid the 64 KiB frame metadata limit.
    const meta = { id, op: wireOp, target, method: req.method };
    wire.send(socket, meta, Buffer.from(rawUrlOverride ?? req.url ?? "/", "utf8"));
  } catch {
    if (!res.destroyed) res.writeHead(502, { "Content-Type": "application/json" }).end(JSON.stringify({ error: "Cannot reach Olympus server" }));
  }
}

/**
 * Bind one local loopback HTTP listener for a DCS Fiddle environment port.
 * @param {number} listenPort Local loopback port to bind.
 * @param {"mission" | "gui"} target Target DCS Lua environment on the server.
 * @returns {Promise<http.Server>} Resolves with the listening server, or rejects on bind error.
 */
function bindFiddleListener(listenPort, target) {
  return new Promise((resolve, reject) => {
    const fiddleServer = http.createServer({ maxHeaderSize: 1024 * 1024 }, (req, res) => {
      forwardFiddle(req, res, target);
    });
    const onStartupError = error => reject(Object.assign(error, { fiddlePort: listenPort, fiddleTarget: target }));
    fiddleServer.once("error", onStartupError);
    fiddleServer.listen(listenPort, "127.0.0.1", () => {
      fiddleServer.removeListener("error", onStartupError);
      fiddleServer.on("error", error => {
        console.warn(`Fiddle ${target} proxy error on 127.0.0.1:${listenPort}:`, error.message);
      });
      resolve(fiddleServer);
    });
  });
}

const fiddleState = {
  mission: { port: fiddle.missionPort, server: null, running: false, busy: false, error: null },
  gui: { port: fiddle.guiPort, server: null, running: false, busy: false, error: null }
};
let fiddleStartupPromise = null;

/**
 * @returns {{ allowed: boolean, mission: { running: boolean, port: number, error: string | null }, gui: { running: boolean, port: number, error: string | null } }} Public per-port Fiddle proxy status without credentials.
 */
function getFiddleStatus() {
  return {
    allowed: fiddle.enabled && serverAllowsFiddle,
    mission: { running: fiddleState.mission.running, port: fiddleState.mission.port, error: fiddleState.mission.error },
    gui: { running: fiddleState.gui.running, port: fiddleState.gui.port, error: fiddleState.gui.error }
  };
}

/**
 * Close a single HTTP listener and drop any open connections so its port is freed immediately.
 * @param {http.Server} server Active HTTP listener.
 * @returns {Promise<void>} Resolves once the server has closed.
 */
function closeHttpServer(server) {
  return new Promise(resolve => {
    server.closeAllConnections?.();
    server.close(() => resolve());
  });
}

/**
 * Start one Fiddle proxy listener independently so a busy GUI port never blocks Mission.
 * @param {"mission" | "gui"} target Target DCS Lua environment on the server.
 * @returns {Promise<void>} Resolves after the listener starts or records its bind error.
 */
async function startFiddleTarget(target) {
  const state = fiddleState[target];
  if (state.running) return;
  try {
    state.server = await bindFiddleListener(state.port, target);
    state.running = true;
    state.error = null;
    console.log(`Fiddle ${target} proxy listening on http://127.0.0.1:${state.port}`);
  } catch (err) {
    state.server = null;
    state.running = false;
    if (err && err.code === "EADDRINUSE") {
      state.error = `Port ${state.port} is already in use`;
      console.warn(`Skipping Fiddle ${target} proxy: port ${state.port} is already in use (local DCS may be running).`);
    } else {
      state.error = err?.message ?? String(err);
      console.warn(`Skipping Fiddle ${target} proxy: ${state.error}`);
    }
  }
}

/**
 * Stop one Fiddle proxy listener independently and release its loopback port.
 * @param {"mission" | "gui"} target Target DCS Lua environment on the server.
 * @returns {Promise<void>} Resolves once the listener has closed.
 */
async function stopFiddleTarget(target) {
  const state = fiddleState[target];
  const active = state.server;
  state.server = null;
  state.running = false;
  state.error = null;
  if (active) {
    await closeHttpServer(active);
    console.log(`Fiddle ${target} proxy stopped.`);
  }
}

/**
 * Start both local Fiddle proxy listeners independently.
 * @returns {Promise<object>} Updated per-port proxy status.
 */
async function startFiddleProxies() {
  await Promise.all([startFiddleTarget("mission"), startFiddleTarget("gui")]);
  return getFiddleStatus();
}

/**
 * Return the current per-port Fiddle proxy status as JSON for the local browser UI.
 * @param {http.ServerResponse} res Same-origin browser response.
 * @returns {Promise<void>} Settles after writing the response.
 */
async function handleGetFiddleStatus(res) {
  if (fiddleStartupPromise) await fiddleStartupPromise;
  if (fiddle.enabled && !serverFiddleKnown) {
    try { await connect(); } catch { /* Server unreachable; keep allowed false until connected. */ }
  }
  if (!res.destroyed) {
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(getFiddleStatus()));
  }
}

/**
 * Toggle one local Fiddle proxy listener on or off from the local browser UI.
 * @param {http.IncomingMessage} req Same-origin POST request with `{ target: "mission" | "gui", enabled: boolean }`.
 * @param {http.ServerResponse} res Same-origin browser response.
 * @returns {Promise<void>} Settles after writing the response.
 */
async function handleSetFiddleStatus(req, res) {
  if (fiddleStartupPromise) await fiddleStartupPromise;
  if (fiddle.enabled && !serverFiddleKnown) {
    try { await connect(); } catch { /* Keep allowed false when server is unreachable. */ }
  }
  if (!fiddle.enabled || !serverAllowsFiddle) {
    res.writeHead(403, { "Content-Type": "application/json" }).end(JSON.stringify({ ...getFiddleStatus(), error: "Fiddle port proxy is not permitted for this token" }));
    return;
  }
  let payload;
  try {
    const raw = await wire.collect(req);
    payload = JSON.parse(raw.toString("utf8"));
  } catch {
    res.writeHead(400, { "Content-Type": "application/json" }).end(JSON.stringify({ error: "Invalid JSON body" }));
    return;
  }
  if (!payload || (payload.target !== "mission" && payload.target !== "gui") || typeof payload.enabled !== "boolean") {
    res.writeHead(400, { "Content-Type": "application/json" }).end(JSON.stringify({ error: "Expected \"target\" (\"mission\" or \"gui\") and boolean \"enabled\" fields" }));
    return;
  }
  const state = fiddleState[payload.target];
  if (state.busy) {
    res.writeHead(409, { "Content-Type": "application/json" }).end(JSON.stringify(getFiddleStatus()));
    return;
  }
  state.busy = true;
  try {
    if (payload.enabled) await startFiddleTarget(payload.target);
    else await stopFiddleTarget(payload.target);
    const httpCode = payload.enabled && !state.running ? 409 : 200;
    if (!res.destroyed) {
      res.writeHead(httpCode, { "Content-Type": "application/json" }).end(JSON.stringify(getFiddleStatus()));
    }
  } finally {
    state.busy = false;
  }
}

const app = http.createServer(serve);
app.on("error", error => {
  console.error("Cannot start local service:", error.message);
  process.exitCode = 1;
});
app.listen(port, "127.0.0.1", () => {
  console.log("Olympus client", origin, "-> TLS", address);
  console.log("Keep this window open. Press Ctrl+C to stop. Reload the browser after reconnecting.");
  if (fiddle.enabled) {
    fiddleStartupPromise = (async () => {
      try { await connect(); } catch { return; }
      if (serverAllowsFiddle) await startFiddleProxies();
    })().finally(() => {
      fiddleStartupPromise = null;
    });
  }
  if (browser !== "disabled" && !process.argv.includes("--no-browser")) {
    const file = findBrowser(browser);
    if (!file) return console.warn("Could not locate", browser, "— open", origin, "manually.");
    const child = spawn(file, [origin + "/"], { stdio: "ignore", detached: true });
    child.on("error", () => console.warn("Could not launch", browser, "— open", origin, "manually."));
    child.unref();
  }
});
