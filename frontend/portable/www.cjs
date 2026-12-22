// Drop-in frontend/build/www.js for Olympus {{OLYMPUS_VERSION_NUMBER}}. Only TLS game messages reach this public port.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const net = require("node:net");
const tls = require("node:tls");
const { createHash, randomBytes, timingSafeEqual } = require("node:crypto");
const wire = require("./olympus-wire.cjs");
const { createMarkupsService } = require("./markups-server.cjs");

const clientsPath = path.join(__dirname, "../cert/clients.json");
const DEFAULT_PATCH_CONFIG = {
  fiddle: {
    host: "127.0.0.1",
    missionPort: 12080,
    guiPort: 12081,
    username: "",
    password: ""
  }
};
const AUTH_WINDOW_MS = 60_000;
const AUTH_MAX_FAILURES = 5;
const AUTH_BLOCK_MS = 60_000;
const MAX_TRACKED_IPS = 1024;

let cachedClients = [];
let cachedClientsMtimeMs = -1;
const failedAuth = new Map();

/**
 * Parse and validate the server's client token allowlist JSON.
 * Each entry stores only a SHA-256 hex digest and permissions (never the raw token).
 * @param {string} raw UTF-8 contents of clients.json.
 * @returns {Array<{ name: string, digest: Buffer, fiddle: boolean }>} Validated client records.
 */
function parseClients(raw) {
  const parsed = JSON.parse(raw.replace(/^\uFEFF/, ""));
  if (!parsed || typeof parsed !== "object" || !parsed.clients || typeof parsed.clients !== "object" || Array.isArray(parsed.clients)) {
    throw Error("clients.json must contain a \"clients\" object.");
  }
  const records = [];
  for (const [name, entry] of Object.entries(parsed.clients)) {
    if (!name || !entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw Error(`Invalid client entry "${name}" in clients.json.`);
    }
    if (typeof entry.sha256 !== "string" || !/^[0-9a-f]{64}$/i.test(entry.sha256)) {
      throw Error(`Client "${name}" in clients.json must have a 64-character hex sha256 field.`);
    }
    if (typeof entry.fiddle !== "boolean") {
      throw Error(`Client "${name}" in clients.json must have a boolean fiddle field.`);
    }
    records.push({
      name,
      digest: Buffer.from(entry.sha256, "hex"),
      fiddle: entry.fiddle
    });
  }
  return records;
}

/**
 * Load clients.json from disk, reloading only when its modification time changes.
 * If clients.json does not exist yet (or is deleted), fail closed with an empty allowlist
 * so all connections are rejected until a token is added via manage-clients.cjs.
 * At startup (force=true), a malformed existing file throws so the server fails fast.
 * During runtime reloads, malformed edits log an error and keep the previous valid list.
 * @param {boolean} force True on startup to validate any existing file immediately.
 * @returns {Array<{ name: string, digest: Buffer, fiddle: boolean }>} Active client records.
 */
function loadClients(force) {
  try {
    const stat = fs.statSync(clientsPath);
    if (!force && stat.mtimeMs === cachedClientsMtimeMs) return cachedClients;
    const records = parseClients(fs.readFileSync(clientsPath, "utf8"));
    cachedClients = records;
    cachedClientsMtimeMs = stat.mtimeMs;
    if (records.length === 0) {
      console.warn("No client tokens configured in clients.json");
    }
    return cachedClients;
  } catch (error) {
    if (error && error.code === "ENOENT") {
      const hadEntries = force || cachedClientsMtimeMs !== -1;
      cachedClients = [];
      cachedClientsMtimeMs = -1;
      if (hadEntries) {
        console.warn(`No ${clientsPath} found; rejecting all clients until tokens are added with: node frontend/build/manage-clients.cjs add <name> [--fiddle]`);
      }
      return cachedClients;
    }
    if (force) throw Error(`Failed to load ${clientsPath}: ${error.message}`);
    console.error(`Failed to reload ${clientsPath}; keeping previous allowlist:`, error.message);
    return cachedClients;
  }
}

/**
 * Compare a presented access token against every configured SHA-256 digest in constant time.
 * Iterates through all entries without breaking early so timing does not leak which slot matched.
 * @param {unknown} token Plaintext token sent by the client in the hello frame.
 * @param {Array<{ name: string, digest: Buffer, fiddle: boolean }>} clientList Loaded allowlist entries.
 * @returns {{ name: string, fiddle: boolean } | null} Matched client metadata, or null if rejected.
 */
function authenticateToken(token, clientList) {
  if (typeof token !== "string" || token.length < 16 || token.length > 256) return null;
  const incoming = createHash("sha256").update(token, "utf8").digest();
  let matched = null;
  for (const entry of clientList) {
    if (timingSafeEqual(incoming, entry.digest)) {
      matched = { name: entry.name, fiddle: entry.fiddle };
    }
  }
  return matched;
}

/**
 * Remove expired IP entries when the rate-limit table grows large.
 * @param {number} now Current epoch timestamp in milliseconds.
 */
function pruneRateLimit(now) {
  if (failedAuth.size <= MAX_TRACKED_IPS) return;
  for (const [ip, record] of failedAuth) {
    if (record.blockedUntil <= now && now - record.windowStart >= AUTH_WINDOW_MS) {
      failedAuth.delete(ip);
    }
  }
}

/**
 * Check whether an IP address is temporarily blocked after repeated failed handshakes.
 * @param {string} ip Client remote IP address.
 * @returns {boolean} True if authentication attempts from this IP must be rejected with 429.
 */
function isRateLimited(ip) {
  const now = Date.now();
  const record = failedAuth.get(ip);
  if (!record) return false;
  if (record.blockedUntil > now) return true;
  if (now - record.windowStart >= AUTH_WINDOW_MS) {
    failedAuth.delete(ip);
  }
  return false;
}

/**
 * Record one failed hello authentication attempt for an IP and block it once the limit is reached.
 * @param {string} ip Client remote IP address.
 */
function recordAuthFailure(ip) {
  const now = Date.now();
  pruneRateLimit(now);
  let record = failedAuth.get(ip);
  if (!record || now - record.windowStart >= AUTH_WINDOW_MS) {
    record = { count: 0, windowStart: now, blockedUntil: 0 };
    failedAuth.set(ip, record);
  }
  record.count += 1;
  if (record.count >= AUTH_MAX_FAILURES) {
    record.blockedUntil = now + AUTH_BLOCK_MS;
  }
}

/**
 * Clear failure history for an IP after a successful handshake.
 * @param {string} ip Client remote IP address.
 */
function clearAuthFailures(ip) {
  failedAuth.delete(ip);
}

/**
 * Send a small control reply and close the socket cleanly, with a short destroy fallback.
 * @param {tls.TLSSocket} socket Client TLS socket.
 * @param {number} id Request ID from the incoming hello frame.
 * @param {number} status HTTP-style status code (401 or 429).
 */
function rejectAndClose(socket, id, status) {
  try { wire.send(socket, { id, status }, Buffer.alloc(0)); }
  catch { socket.destroy(); return; }
  const timer = setTimeout(() => socket.destroy(), 500);
  timer.unref();
  socket.once("close", () => clearTimeout(timer));
  socket.end();
}

const args = process.argv.slice(2);
const index = args.findIndex(arg => arg === "--config" || arg === "-c");
const rawLocation = index >= 0 ? args[index + 1] : args.find(arg => arg.startsWith("--config="))?.slice(9);
if (!rawLocation) throw Error("Missing --config path to olympus.json");
const location = path.resolve(rawLocation);
const { frontend } = JSON.parse(fs.readFileSync(location, "utf8").replace(/^\uFEFF/, ""));
const port = Number(frontend.port);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error("Invalid Olympus frontend.port");
if (frontend.customAuthHeaders?.enabled) throw Error("Olympus TCP requires built-in login. External HTTP authentication headers are unavailable.");

// A remote player must never inherit the local auto-login, role override or password disclosure.
// Install this before the stock app and its resources router import the shared utility.
require("./utils").connectionIsLocal = () => false;
const internalKey = randomBytes(32).toString("hex");
const agent = new http.Agent({ keepAlive: true });
const options = {
  key: fs.readFileSync(path.join(__dirname, "../cert/server.key")),
  cert: fs.readFileSync(path.join(__dirname, "../cert/server.crt")),
  minVersion: "TLSv1.3", ALPNProtocols: [wire.protocol], handshakeTimeout: 10000
};
/**
 * Validate a TCP port number from configuration.
 * @param {unknown} value Candidate port value.
 * @param {string} label Human-readable setting name for error messages.
 * @returns {number} Validated integer port (1-65535).
 */
function parsePort(value, label) {
  const num = Number(value);
  if (!Number.isInteger(num) || num < 1 || num > 65535) {
    throw Error(`Invalid ${label}: expected an integer port between 1 and 65535.`);
  }
  return num;
}

/**
 * Load optional patch-specific settings from olympus-patch.json beside olympus.json.
 * Native olympus.json is never modified. Missing file falls back to defaults.
 * @param {string} olympusConfigPath Resolved path to olympus.json.
 * @returns {{ fiddle: { host: string, missionPort: number, guiPort: number, auth: string | undefined } }} Validated patch configuration.
 */
function loadPatchConfig(olympusConfigPath) {
  const patchPath = path.join(path.dirname(olympusConfigPath), "olympus-patch.json");
  if (!fs.existsSync(patchPath)) {
    return { fiddle: { host: DEFAULT_PATCH_CONFIG.fiddle.host, missionPort: DEFAULT_PATCH_CONFIG.fiddle.missionPort, guiPort: DEFAULT_PATCH_CONFIG.fiddle.guiPort, auth: undefined } };
  }
  const parsed = JSON.parse(fs.readFileSync(patchPath, "utf8").replace(/^\uFEFF/, ""));
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw Error(`${patchPath} must contain a JSON object.`);
  }
  const rawFiddle = parsed.fiddle === undefined ? {} : parsed.fiddle;
  if (!rawFiddle || typeof rawFiddle !== "object" || Array.isArray(rawFiddle)) {
    throw Error(`"fiddle" in ${patchPath} must be an object.`);
  }
  const host = rawFiddle.host === undefined ? DEFAULT_PATCH_CONFIG.fiddle.host : rawFiddle.host;
  if (typeof host !== "string" || !host.trim()) {
    throw Error(`Invalid fiddle.host in ${patchPath}.`);
  }
  const missionPort = rawFiddle.missionPort === undefined
    ? DEFAULT_PATCH_CONFIG.fiddle.missionPort
    : parsePort(rawFiddle.missionPort, "fiddle.missionPort");
  const guiPort = rawFiddle.guiPort === undefined
    ? DEFAULT_PATCH_CONFIG.fiddle.guiPort
    : parsePort(rawFiddle.guiPort, "fiddle.guiPort");
  const username = rawFiddle.username === undefined ? DEFAULT_PATCH_CONFIG.fiddle.username : rawFiddle.username;
  const password = rawFiddle.password === undefined ? DEFAULT_PATCH_CONFIG.fiddle.password : rawFiddle.password;
  if (typeof username !== "string" || typeof password !== "string") {
    throw Error(`fiddle.username and fiddle.password in ${patchPath} must be strings.`);
  }
  const auth = (username !== "" || password !== "")
    ? "Basic " + Buffer.from(`${username}:${password}`, "utf8").toString("base64")
    : undefined;
  return { fiddle: { host: host.trim(), missionPort, guiPort, auth } };
}

/**
 * Forward an authenticated Fiddle HTTP request to the DCS Fiddle server on loopback.
 * Credentials come strictly from server-side olympus-patch.json; client-supplied auth is ignored.
 * Uses exact header casing because dcs-fiddle-server.lua looks up headers case-sensitively,
 * and sets X-Forwarded-Host so FIDDLE.BYPASS_LOCAL does not silently skip FIDDLE.AUTH.
 * @param {tls.TLSSocket} socket Authenticated client TLS socket.
 * @param {object} message OLY1 frame metadata ({ id, target, method }).
 * @param {Buffer} body Raw request URL bytes (`/<base64>?env=...`).
 * @param {boolean} allowed True if this request is permitted to forward to DCS Fiddle.
 */
function forwardFiddle(socket, message, body, allowed) {
  const { id, target, method } = message;
  /**
   * @param {number} status HTTP status code.
   * @param {Buffer} data Response body bytes.
   * @param {string | undefined} type Optional Content-Type header.
   * @param {string} cors Access-Control-Allow-Origin header value.
   */
  function sendReply(status, data, type, cors = "*") {
    if (socket.destroyed) return;
    try { wire.send(socket, { id, status, type, cors }, data); }
    catch (error) { socket.destroy(error); }
  }
  if (!allowed) {
    sendReply(403, Buffer.from(JSON.stringify({ error: "Fiddle access not permitted for this token" })), "application/json");
    return;
  }
  if (target !== "mission" && target !== "gui") {
    throw Error("Invalid fiddle target");
  }
  if (typeof method !== "string" || !/^[A-Z]{1,16}$/.test(method)) {
    throw Error("Invalid fiddle method");
  }
  const rawUrl = body.toString("utf8");
  if (!rawUrl.startsWith("/") || /[\r\n\0]/.test(rawUrl)) {
    throw Error("Invalid fiddle request URL");
  }
  const fiddlePort = target === "gui" ? patchConfig.fiddle.guiPort : patchConfig.fiddle.missionPort;
  const fiddleHeaders = {
    Host: `${patchConfig.fiddle.host}:${fiddlePort}`,
    "X-Forwarded-Host": "olympus-proxy",
    Connection: "close"
  };
  if (patchConfig.fiddle.auth) {
    fiddleHeaders["Authorization"] = patchConfig.fiddle.auth;
  }
  const request = http.request({
    host: patchConfig.fiddle.host,
    port: fiddlePort,
    method,
    path: rawUrl,
    headers: fiddleHeaders,
    // dcs-fiddle-server.lua omits Content-Length and closes each socket immediately.
    agent: false
  }, async reply => {
    try {
      const data = await wire.collect(reply);
      sendReply(reply.statusCode, data, reply.headers["content-type"], reply.headers["access-control-allow-origin"] || "*");
    } catch {
      sendReply(502, Buffer.from(JSON.stringify({ error: "Failed to read Fiddle response" })), "application/json");
    }
  });
  request.on("error", () => {
    sendReply(502, Buffer.from(JSON.stringify({ error: "Cannot reach DCS Fiddle server" })), "application/json");
  });
  request.setTimeout(30000, () => request.destroy(Error("Fiddle timeout")));
  request.end();
}

const app = require("./app")(location, false);
app.set("port", port);
const patchConfig = loadPatchConfig(location);
loadClients(true);
const authenticatedSockets = new Set();
const markupsService = createMarkupsService({
  configDir: path.dirname(location),
  getPatchConfig: () => patchConfig,
  broadcast(state) {
    const payload = Buffer.from(JSON.stringify(state), "utf8");
    for (const sock of authenticatedSockets) {
      if (sock.destroyed) continue;
      try { wire.send(sock, { id: 0, op: wire.markupsEventOp }, payload); }
      catch { sock.destroy(); }
    }
  }
});
const local = http.createServer((req, res) => {
  if (req.headers["x-olympus-internal"] !== internalKey) return res.writeHead(403).end();
  delete req.headers["x-olympus-internal"];
  app(req, res);
});

/**
 * @param {tls.TLSSocket} socket One player connection, supporting concurrent data requests.
 */
function accept(socket) {
  const active = new Map();
  const ip = socket.remoteAddress || "unknown";
  // Authenticated client identity ({ name, fiddle }), set once the hello frame succeeds.
  let client = null;
  socket.on("error", () => socket.destroy());
  // Enforce a tight timeout until the client completes Layer-1 token authentication.
  socket.setTimeout(5000, () => socket.destroy());
  socket.on("close", () => {
    authenticatedSockets.delete(socket);
    for (const request of active.values()) request.destroy();
    active.clear();
  });
  wire.listen(socket, (message, body) => {
    const { id, op, auth, mode } = message;
    if (id < 1) throw Error("Invalid request ID");
    if (!client) {
      if (op !== wire.helloOp || body.length > 0) throw Error("Authentication required");
      if (isRateLimited(ip)) {
        rejectAndClose(socket, id, 429);
        return;
      }
      const matched = authenticateToken(message.token, loadClients(false));
      if (!matched) {
        recordAuthFailure(ip);
        console.warn(`Rejected client authentication from ${ip}`);
        rejectAndClose(socket, id, 401);
        return;
      }
      clearAuthFailures(ip);
      client = matched;
      authenticatedSockets.add(socket);
      socket.setTimeout(90000, () => socket.destroy());
      wire.send(socket, { id, status: 200, fiddle: client.fiddle }, Buffer.alloc(0));
      return;
    }
    if (op === wire.helloOp) throw Error("Unexpected handshake");
    if (op === wire.fiddleOp) {
      forwardFiddle(socket, message, body, client.fiddle);
      return;
    }
    if (op === wire.clientFiddleOp) {
      forwardFiddle(socket, message, body, true);
      return;
    }
    if (op === wire.markupsOp) {
      let payload;
      if (body.length > 0) {
        try { payload = JSON.parse(body.toString("utf8")); }
        catch {
          wire.send(socket, { id, status: 400, type: "application/json" }, Buffer.from(JSON.stringify({ error: "Invalid JSON body" })));
          return;
        }
      }
      markupsService.handleAction(message.action, payload)
        .then(state => {
          if (!socket.destroyed) {
            wire.send(socket, { id, status: 200, type: "application/json" }, Buffer.from(JSON.stringify(state), "utf8"));
          }
        })
        .catch(error => {
          if (!socket.destroyed) {
            wire.send(socket, { id, status: 502, type: "application/json" }, Buffer.from(JSON.stringify({ error: error.message }), "utf8"));
          }
        });
      return;
    }
    if (active.has(id) || active.size >= 128) throw Error("Too many outstanding operations");
    const { method, path } = wire.destination(message);
    if (method === "GET" && body.length) throw Error("Unexpected payload");
    const headers = { "x-olympus-internal": internalKey };
    if (auth) {
      if (typeof auth !== "string" || !/^Basic [a-zA-Z0-9+/]+=*$/.test(auth)) throw Error("Invalid login format");
      headers.authorization = auth;
    }
    if (mode) {
      if (typeof mode !== "string") throw Error("Invalid command mode");
      headers["x-command-mode"] = mode;
    }
    if (method === "PUT") {
      headers["content-type"] = "application/json";
      headers["content-length"] = body.length;
    }

    /**
     * @param {number} status Local operation result.
     * @param {Buffer} data Unmodified result bytes.
     * @param {object} fields Optional response metadata.
     */
    function finish(status, data, fields = {}) {
      if (!active.delete(id) || socket.destroyed) return;
      try { wire.send(socket, { id, status, ...fields }, data); }
      catch (error) { socket.destroy(error); }
    }
    const request = http.request({ host: "127.0.0.1", port: local.address().port, method, path, headers, agent }, async reply => {
      try {
        const data = await wire.collect(reply);
        if (op === "mission" && reply.statusCode === 200) {
          try {
            const parsed = JSON.parse(data.toString("utf8"));
            markupsService.onMissionInfo(parsed.sessionHash, parsed.mission?.theatre);
          } catch { /* Ignore non-JSON replies so mission polling is never disrupted. */ }
        }
        finish(reply.statusCode, data, {
          type: reply.headers["content-type"],
          roles: reply.headers["x-enabled-command-modes"]
        });
      } catch { finish(502, Buffer.alloc(0)); }
    });
    active.set(id, request);
    request.on("error", () => finish(502, Buffer.alloc(0)));
    request.setTimeout(30000, () => request.destroy(Error("Olympus timeout")));
    request.end(body);
  });
}

const service = tls.createServer(options, accept);
// Olympus Manager polls localhost to enable its Stop button. This endpoint
// has no access to Express, credentials, or files, and only receives loopback traffic.
const health = http.createServer((req, res) => {
  if (req.method !== "GET" || req.url !== "/" || req.headers.host !== "localhost:" + port) return res.destroy();
  res.writeHead(200, { "Content-Type": "text/plain", Connection: "close" }).end("Olympus TCP");
});
const listener = net.createServer(socket => {
  if (!["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(socket.remoteAddress)) {
    service.emit("connection", socket);
    return;
  }
  // A local game client can also use this port. Preserve the first byte for TLS.
  socket.on("error", () => socket.destroy());
  socket.setTimeout(10000, () => socket.destroy());
  socket.once("readable", () => {
    const first = socket.read(1);
    if (!first) return socket.destroy();
    socket.setTimeout(0);
    socket.unshift(first);
    (first[0] === 0x47 ? health : service).emit("connection", socket);
  });
});
local.listen(0, "127.0.0.1", () => {
  listener.listen(port, () => console.log("Olympus {{OLYMPUS_VERSION_NUMBER}} TCP/TLS listening on", port));
});
