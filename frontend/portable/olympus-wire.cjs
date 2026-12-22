// One TLS stream carries independent Olympus operations. Only the two loopback
// adapters know the HTTP routes. Payloads, including binary deltas, stay byte-for-byte intact.
"use strict";
const protocol = "olympus/1";
/** Control frame sent before any Olympus operation to authenticate the TLS stream. */
const helloOp = "hello";
/** Control operation forwarding external local-port DCS Fiddle traffic (requires --fiddle token). */
const fiddleOp = "fiddle";
/** Control operation forwarding client-program-originated Fiddle commands (allowed for all clients). */
const clientFiddleOp = "clientFiddle";
/** Control operation for synchronized Custom drawings (DCS F10 markups). */
const markupsOp = "markups";
/** Server-to-client push event carrying the latest Custom drawings state (sent with id: 0). */
const markupsEventOp = "markupsEvent";
const limit = 64 * 1024 * 1024;
const operations = new Map([
  ["config", ["GET", "/resources/config"]],
  ["mods", ["GET", "/api/databases/units/mods"]],
  ["airfield", ["GET", "/api/airbases/:theatre/:name"]],
  ["elevation", ["GET", "/api/elevation/:lat/:lon"]],
  ["command", ["PUT", "/olympus"]],
  ["profile", ["PUT", "/resources/profile/:user"]],
  ["resetProfile", ["PUT", "/resources/profile/reset/:user"]],
  ["deleteProfiles", ["PUT", "/resources/profile/delete/all"]],
  ["loadSession", ["PUT", "/resources/sessiondata/load/:user"]],
  ["saveSession", ["PUT", "/resources/sessiondata/save/:user"]],
  ["adminRead", ["GET", "/admin/config"]],
  ["adminSave", ["PUT", "/admin/config"]],
  ["synthesize", ["PUT", "/api/speech/generate"]],
  ["recognize", ["PUT", "/api/speech/recognize"]]
]);
for (const name of ["mission", "units", "weapons", "logs", "airbases", "bullseyes", "spots", "commands", "drawings"]) {
  operations.set(name, ["GET", "/olympus/" + name]);
}

/**
 * @param {string} method Local browser request method.
 * @param {string} url Local request target.
 * @returns {object | undefined} Named operation and data fields for the wire.
 */
function identify(method, url) {
  if (!url.startsWith("/") || url.startsWith("//")) return;
  const parsed = new URL(url, "http://127.0.0.1");
  const parts = parsed.pathname.split("/");
  for (const [op, [verb, template]] of operations) {
    if (method !== verb) continue;
    const fields = template.split("/");
    if (parts.length !== fields.length) continue;
    const args = [];
    let match = true;
    for (let i = 0; i < fields.length; i++) {
      if (fields[i].startsWith(":")) args.push(decodeURIComponent(parts[i]));
      else if (fields[i] !== parts[i]) match = false;
    }
    if (match) return { op, args, time: parsed.searchParams.get("time"), commandHash: parsed.searchParams.get("commandHash") };
  }
}

/**
 * @param {object} message Decoded operation.
 * @returns {object} Fixed local destination. Remote peers cannot supply a URL or arbitrary headers.
 */
function destination({ op, args, time, commandHash }) {
  const route = operations.get(op);
  if (!route || !Array.isArray(args)) throw Error("Unknown operation");
  const [method, template] = route;
  let index = 0;
  const path = template.replace(/:\w+/g, () => {
    const value = args[index++];
    if (typeof value !== "string" || !value || /[/\\\x00-\x1f]/.test(value) || value === "." || value === "..")
      throw Error("Invalid argument");
    return encodeURIComponent(value);
  });
  if (args.length !== index) throw Error("Unexpected argument");
  const query = new URLSearchParams();
  if (time != null && ["units", "weapons", "logs"].includes(op)) query.set("time", time);
  if (commandHash != null && op === "commands") query.set("commandHash", commandHash);
  return { method, path: path + (query.toString() ? "?" + query : "") };
}

/**
 * @param {import("node:tls").TLSSocket} socket Authenticated TLS stream.
 * @param {object} message Metadata with a request ID shared by the reply.
 * @param {Buffer} body Raw data after the metadata.
 */
function send(socket, message, body) {
  const meta = Buffer.from(JSON.stringify(message));
  if (socket.destroyed || meta.length > 65536 || body.length > limit || socket.writableLength > limit)
    throw Error("Connection closed or message limit reached");
  const prefix = Buffer.alloc(12);
  prefix.write("OLY1");
  prefix.writeUInt32BE(meta.length, 4);
  prefix.writeUInt32BE(body.length, 8);
  socket.cork();
  socket.write(prefix);
  socket.write(meta);
  if (body.length) socket.write(body);
  socket.uncork();
}

/**
 * @param {import("node:tls").TLSSocket} socket Connected peer.
 * @param {Function} receive Called once per complete message, regardless of TLS packet boundaries.
 */
function listen(socket, receive) {
  if (socket.alpnProtocol !== protocol) return socket.destroy(Error("Expected Olympus TLS service"));
  socket.setNoDelay(true);
  socket.setKeepAlive(true, 15000);
  // Read exact sizes to handle both fragmented messages and multiple replies in one packet.
  let metaLength = 0, bodyLength = 0;
  socket.on("readable", () => {
    try {
      while (!socket.destroyed) {
        if (!metaLength) {
          const prefix = socket.read(12);
          if (!prefix) return;
          metaLength = prefix.readUInt32BE(4);
          bodyLength = prefix.readUInt32BE(8);
          if (prefix.toString("latin1", 0, 4) !== "OLY1" || !metaLength || metaLength > 65536 || bodyLength > limit)
            throw Error("Invalid Olympus frame");
        }
        const packet = socket.read(metaLength + bodyLength);
        if (!packet) return;
        const message = JSON.parse(packet.toString("utf8", 0, metaLength));
        // id: 0 is reserved for server-to-client push events; request handlers enforce id >= 1.
        if (!Number.isSafeInteger(message.id) || message.id < 0) throw Error("Invalid request ID");
        receive(message, packet.subarray(metaLength));
        metaLength = 0;
      }
    } catch (error) { socket.destroy(error); }
  });
}

/**
 * @param {import("node:http").IncomingMessage} stream Local browser request or Express reply.
 * @returns {Promise<Buffer>} Bounded payload to be placed in a single frame.
 */
async function collect(stream) {
  const chunks = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > limit) throw Error("Olympus payload exceeds 64 MiB");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}

module.exports = { protocol, helloOp, fiddleOp, clientFiddleOp, markupsOp, markupsEventOp, identify, destination, send, listen, collect };
