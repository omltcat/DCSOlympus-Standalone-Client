// Drop-in frontend/build/www.js for Olympus {{OLYMPUS_VERSION_NUMBER}}. Only TLS game messages reach this public port.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const net = require("node:net");
const tls = require("node:tls");
const { randomBytes } = require("node:crypto");
const wire = require("./olympus-wire.cjs");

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
const app = require("./app")(location, false);
app.set("port", port);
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
  socket.on("error", () => socket.destroy());
  socket.setTimeout(90000, () => socket.destroy());
  socket.on("close", () => {
    for (const request of active.values()) request.destroy();
    active.clear();
  });
  wire.listen(socket, (message, body) => {
    const { id, auth, mode } = message;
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
