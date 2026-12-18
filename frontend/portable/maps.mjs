// Only expose complete, named terrain files. PMTiles reads small byte ranges on demand.
import fs from "node:fs";
import path from "node:path";

const catalog = JSON.parse(fs.readFileSync(new URL("terrain.json", import.meta.url), "utf8"));
export const folder = path.join(import.meta.dirname, "maps");
const installed = new Map();

/**
 * @param {string} file Absolute path from the bundled catalog.
 * @returns {number} Archive size, or zero when missing or truncated.
 */
function archiveSize(file) {
  let fd;
  try {
    if (!fs.lstatSync(file).isFile()) return 0;
    fd = fs.openSync(file, "r");
    const header = Buffer.alloc(127);
    const size = fs.fstatSync(fd).size;
    if (fs.readSync(fd, header, 0, header.length, 0) !== header.length ||
        header.toString("latin1", 0, 7) !== "PMTiles" || header[7] !== 3 || header[100] > header[101]) return 0;
    // Section offsets and lengths are 64-bit little-endian values, often beyond 4 GiB.
    for (const i of [8, 24, 40, 56]) {
      const offset = header.readBigUInt64LE(i);
      const length = header.readBigUInt64LE(i + 8);
      if (offset + length > BigInt(size) || ((i === 8 || i === 56) && (!length || offset < 127n))) return 0;
    }
    return size;
  } catch { return 0; }
  finally { if (fd !== undefined) fs.closeSync(fd); }
}

/** @returns {string} List of installed archives for the initial browser document. */
export function scanMaps() {
  try { fs.mkdirSync(folder, { recursive: true }); }
  catch (error) { console.warn("Cannot create map directory:", error.message); }
  installed.clear();
  for (const [, , filename] of catalog.maps) {
    const file = path.join(folder, filename);
    const size = archiveSize(file);
    if (size) installed.set(filename, { file, size });
  }
  return [...installed.keys()].join(",");
}

/**
 * @param {import("node:http").IncomingMessage} req Local PMTiles request.
 * @param {import("node:http").ServerResponse} res Local byte-range response.
 * @param {string} filename Catalog filename without the route prefix.
 */
export function serveMap(req, res, filename) {
  const entry = installed.get(filename);
  if (!entry) return res.writeHead(404).end();
  const { file, size } = entry;
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Content-Type", "application/octet-stream");
  if (req.method === "HEAD") return res.writeHead(200, { "Content-Length": size }).end();
  // Never send an entire multi-gigabyte file for an accidental browser visit.
  const match = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
  const start = match ? Number(match[1]) : NaN;
  const end = match?.[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  if (!Number.isSafeInteger(start) || start > end) return res.writeHead(416, { "Content-Range": "bytes */" + size }).end();
  const stream = fs.createReadStream(file, { start, end });
  res.once("close", () => stream.destroy());
  stream.on("error", () => res.headersSent ? res.destroy() : res.writeHead(500).end());
  stream.on("open", () => {
    if (res.destroyed) return stream.destroy();
    res.writeHead(206, { "Content-Range": "bytes " + start + "-" + end + "/" + size, "Content-Length": end - start + 1 });
    stream.pipe(res);
  });
}
