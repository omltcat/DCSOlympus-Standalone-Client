// Server-side coordinator for synchronized Custom drawings (DCS F10 markups).
// Calls DCS Fiddle strictly on cold-start recovery or user mutations (zero polling),
// keeps an authoritative live table inside DCS (_G.OlympusMarkups), persists per-theatre
// snapshots under <configDir>/olympus-markups/<theatre>.json, and pushes updates to all clients.
"use strict";
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const VALID_SHAPES = new Set(["line", "arrow", "circle", "polygon", "text"]);
const VALID_COALITIONS = new Set([-1, 1, 2]);
const LOAD_BATCH_SIZE = 10;

// Standalone Lua module lazily injected into the DCS mission environment on demand.
// Does not depend on markboard.lua and uses a high markID offset (500000+) to avoid conflicts.
const BOOTSTRAP_LUA = fs.readFileSync(path.join(__dirname, "olympus-markups.lua"), "utf8");

/**
 * Serialize a validated JS value into a safe Lua literal expression.
 * @param {unknown} value JSON-safe primitive, array, or plain object.
 * @returns {string} Equivalent Lua literal source code.
 */
function toLuaLiteral(value) {
  if (value === null || value === undefined) return "nil";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw Error("Non-finite number in markup payload");
    return String(value);
  }
  if (typeof value === "string") {
    const escaped = value
      .replaceAll("\\", "\\\\")
      .replaceAll('"', '\\"')
      .replaceAll("\r", "\\r")
      .replaceAll("\n", "\\n")
      .replaceAll("\0", "");
    return `"${escaped}"`;
  }
  if (Array.isArray(value)) {
    return `{${value.map(toLuaLiteral).join(",")}}`;
  }
  const entries = [];
  for (const [key, val] of Object.entries(value)) {
    if (val === undefined) continue;
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(key)) throw Error(`Invalid Lua table key: ${key}`);
    entries.push(`${key}=${toLuaLiteral(val)}`);
  }
  return `{${entries.join(",")}}`;
}

/**
 * Validate and normalize an RGBA color array of 4 finite numbers in [0, 1].
 * @param {unknown} raw Candidate color array.
 * @param {number[]} fallback Default RGBA color if omitted.
 * @returns {number[]} Normalized 4-element RGBA tuple.
 */
function normalizeRgba(raw, fallback) {
  if (raw === undefined) return [...fallback];
  if (!Array.isArray(raw) || raw.length !== 4 || !raw.every(n => typeof n === "number" && Number.isFinite(n))) {
    throw Error("Color must be an array of 4 numbers [r, g, b, a].");
  }
  return raw.map(n => Math.max(0, Math.min(1, n)));
}

/**
 * Validate and normalize a custom markup specification from a client or saved file.
 * @param {any} input Raw markup object.
 * @returns {object} Canonical markup spec without runtime markIDs.
 */
function normalizeMarkupSpec(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw Error("Markup payload must be an object.");
  }
  const shape = input.shape;
  if (!VALID_SHAPES.has(shape)) {
    throw Error(`Unsupported markup shape "${shape}".`);
  }
  const coalition = input.coalition === undefined ? -1 : Number(input.coalition);
  if (!VALID_COALITIONS.has(coalition)) {
    throw Error("Coalition must be -1 (all), 1 (red), or 2 (blue).");
  }
  const name = typeof input.name === "string" ? input.name.slice(0, 120) : "";
  if (!Array.isArray(input.points)) {
    throw Error("Markup points must be an array.");
  }
  const points = input.points.map(p => {
    if (!p || typeof p.lat !== "number" || typeof p.lng !== "number" || !Number.isFinite(p.lat) || !Number.isFinite(p.lng)) {
      throw Error("Each point must have finite numeric lat and lng.");
    }
    return { lat: p.lat, lng: p.lng };
  });
  if ((shape === "line" || shape === "arrow") && points.length < 2) {
    throw Error(`${shape} requires at least 2 points.`);
  }
  if (shape === "polygon" && points.length < 3) {
    throw Error("polygon requires at least 3 points.");
  }
  if ((shape === "circle" || shape === "text") && points.length < 1) {
    throw Error(`${shape} requires at least 1 point.`);
  }
  if (shape === "circle" || shape === "text") {
    points.length = 1;
  }

  const color = normalizeRgba(input.color, shape === "text" ? [0, 0, 0, 1] : [1, 1, 1, 1]);
  const fillColor = normalizeRgba(
    input.fillColor,
    shape === "text" ? [1, 1, 1, 0.5] : [color[0], color[1], color[2], 0.2]
  );
  const lineType = input.lineType === undefined ? 1 : Math.round(Number(input.lineType));
  if (!Number.isInteger(lineType) || lineType < 0 || lineType > 6) {
    throw Error("lineType must be an integer between 0 and 6.");
  }

  const spec = { shape, coalition, name, points, color, fillColor, lineType };
  if (shape === "circle") {
    const radius = Number(input.radius);
    if (!Number.isFinite(radius) || radius <= 0) {
      throw Error("Circle radius must be a positive number (meters).");
    }
    spec.radius = radius;
  }
  if (shape === "text") {
    const text = typeof input.text === "string" ? input.text.slice(0, 500) : "";
    const fontSize = input.fontSize === undefined ? 16 : Math.round(Number(input.fontSize));
    if (!Number.isInteger(fontSize) || fontSize < 8 || fontSize > 72) {
      throw Error("fontSize must be an integer between 8 and 72.");
    }
    spec.text = text;
    spec.fontSize = fontSize;
  }
  return spec;
}

/**
 * Create the server-side Custom drawings coordinator bound to one Olympus Config directory.
 * @param {object} options Service dependencies.
 * @param {string} options.configDir Directory containing olympus.json and olympus-patch.json.
 * @param {() => { fiddle: { host: string, missionPort: number, guiPort: number, auth?: string } }} options.getPatchConfig Accessor for live Fiddle config.
 * @param {(state: object) => void} options.broadcast Push callback invoked whenever markup state changes.
 * @returns {object} Public methods used by www.cjs.
 */
function createMarkupsService({ configDir, getPatchConfig, broadcast }) {
  const markupsDir = path.join(configDir, "olympus-markups");
  let currentSessionHash = "";
  let currentTheatre = "";
  let hydrated = false;
  let version = 0;
  let dirty = false;
  let items = [];
  let queue = Promise.resolve();

  /**
   * Compute the per-theatre persistence file path safely.
   * @param {string} theatre DCS theatre name from mission data.
   * @returns {string | null} JSON file path, or null when theatre is unknown.
   */
  function theatreFilePath(theatre) {
    if (!theatre || typeof theatre !== "string") return null;
    const safeName = theatre.trim().replace(/[^a-zA-Z0-9._-]/g, "_");
    if (!safeName) return null;
    return path.join(markupsDir, `${safeName}.json`);
  }

  /**
   * Read the last saved markups for the given theatre from disk.
   * @param {string} theatre DCS theatre name.
   * @returns {object[]} Validated markup specs, or empty array if none saved.
   */
  function readSavedForTheatre(theatre) {
    const filePath = theatreFilePath(theatre);
    if (!filePath || !fs.existsSync(filePath)) return [];
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, ""));
      if (!parsed || !Array.isArray(parsed.items)) return [];
      const valid = [];
      for (const entry of parsed.items) {
        try { valid.push(normalizeMarkupSpec(entry)); } catch { /* Skip malformed saved entries. */ }
      }
      return valid;
    } catch (error) {
      console.warn(`Failed to read saved markups from ${filePath}:`, error.message);
      return [];
    }
  }

  /**
   * Persist the live markups for the active theatre atomically.
   * Only writes when the mission is dirty so a fresh mission restart never clobbers the last save.
   * @param {string} theatre DCS theatre name.
   * @param {object[]} list Live canonical markup items.
   */
  function writeSavedForTheatre(theatre, list) {
    if (!dirty) return;
    const filePath = theatreFilePath(theatre);
    if (!filePath) return;
    try {
      fs.mkdirSync(markupsDir, { recursive: true });
      const tmpPath = `${filePath}.tmp`;
      const data = {
        theatre,
        updatedAt: new Date().toISOString(),
        items: list.map(normalizeMarkupSpec)
      };
      fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2) + "\n", "utf8");
      fs.renameSync(tmpPath, filePath);
    } catch (error) {
      console.warn(`Failed to persist markups to ${filePath}:`, error.message);
    }
  }

  /**
   * Build the public state snapshot sent to clients via RPC or server push.
   * @returns {object} Public Custom drawings state.
   */
  function buildPublicState() {
    const saved = currentTheatre ? readSavedForTheatre(currentTheatre) : [];
    return {
      version,
      theatre: currentTheatre,
      dirty,
      canLoadLast: !dirty && items.length === 0 && saved.length > 0,
      savedCount: saved.length,
      items
    };
  }

  /**
   * Execute one on-demand Lua string in the DCS mission environment via DCS Fiddle.
   * @param {string} luaCode Lua chunk to run inside env=default.
   * @returns {Promise<any>} Decoded `result` field from dcs-fiddle-server.lua.
   */
  function evalInMission(luaCode) {
    const { fiddle } = getPatchConfig();
    const encoded = Buffer.from(luaCode, "utf8").toString("base64");
    const headers = {
      Host: `${fiddle.host}:${fiddle.missionPort}`,
      "X-Forwarded-Host": "olympus-proxy",
      Connection: "close"
    };
    if (fiddle.auth) headers["Authorization"] = fiddle.auth;
    return new Promise((resolve, reject) => {
      const request = http.request({
        host: fiddle.host,
        port: fiddle.missionPort,
        method: "GET",
        path: `/${encoded}?env=default`,
        headers,
        agent: false
      }, reply => {
        const chunks = [];
        let size = 0;
        reply.on("data", chunk => {
          size += chunk.length;
          if (size > 16 * 1024 * 1024) {
            request.destroy(Error("DCS Fiddle response too large"));
            return;
          }
          chunks.push(chunk);
        });
        reply.on("end", () => {
          const text = Buffer.concat(chunks, size).toString("utf8");
          if (reply.statusCode === 401) {
            reject(Error("DCS Fiddle authentication failed (check olympus-patch.json)."));
            return;
          }
          let parsed;
          try { parsed = JSON.parse(text); }
          catch { reject(Error(`Unexpected DCS Fiddle response (HTTP ${reply.statusCode}).`)); return; }
          if (reply.statusCode >= 400 || parsed.error) {
            reject(Error(parsed.error || `DCS Fiddle error (HTTP ${reply.statusCode}).`));
            return;
          }
          resolve(parsed.result);
        });
      });
      request.on("error", () => reject(Error("Cannot reach DCS Fiddle mission server (is the mission running and unpaused?).")));
      request.setTimeout(15000, () => request.destroy(Error("DCS Fiddle timed out (is the mission paused?).")));
      request.end();
    });
  }

  /**
   * Run a Lua expression against _G.OlympusMarkups, lazily bootstrapping it if missing.
   * @param {string} bodyLua Lua body that assumes `_G.OlympusMarkups` exists.
   * @returns {Promise<any>} Result returned by DCS Lua.
   */
  async function runMarkupCall(bodyLua) {
    const wrapped = `if not _G.OlympusMarkups then return { needBootstrap = true } end\n${bodyLua}`;
    let res = await evalInMission(wrapped);
    if (res && res.needBootstrap) {
      await evalInMission(BOOTSTRAP_LUA);
      res = await evalInMission(bodyLua);
    }
    return res;
  }

  /**
   * Normalize a snapshot returned by `_G.OlympusMarkups.snapshot()` and update cache.
   * @param {any} snap Lua snapshot object.
   */
  function applySnapshot(snap) {
    if (!snap || typeof snap !== "object") return;
    version = Number(snap.version) || 0;
    dirty = Boolean(snap.dirty);
    items = Array.isArray(snap.items) ? snap.items : [];
    hydrated = true;
  }

  /**
   * Serialize async operations so concurrent client edits never interleave in DCS.
   * @param {() => Promise<any>} task Work function returning the next public state.
   * @returns {Promise<any>} Resolves or rejects with the task's outcome.
   */
  function enqueue(task) {
    const next = queue.then(task, task);
    queue = next.catch(() => {});
    return next;
  }

  /**
   * Passively observe mission metadata from proxied GET /olympus/mission traffic.
   * Detects DCS mission restarts with zero Fiddle calls.
   * @param {string} sessionHash Current DCS Olympus sessionHash.
   * @param {string} theatre Current DCS theatre name.
   */
  function onMissionInfo(sessionHash, theatre) {
    let changed = false;
    if (typeof theatre === "string" && theatre && theatre !== currentTheatre) {
      currentTheatre = theatre;
      changed = true;
    }
    if (typeof sessionHash === "string" && sessionHash) {
      if (currentSessionHash && currentSessionHash !== sessionHash) {
        // DCS restarted a mission: drop live state without overwriting the last saved theatre file.
        hydrated = false;
        items = [];
        dirty = false;
        version += 1;
        changed = true;
      }
      currentSessionHash = sessionHash;
    }
    if (changed) {
      broadcast(buildPublicState());
    }
  }

  /**
   * Return the current Custom drawings state, hydrating once from DCS on cold start.
   * @returns {Promise<object>} Public Custom drawings state.
   */
  async function getState() {
    if (!hydrated) {
      await enqueue(async () => {
        if (hydrated) return;
        try {
          const snap = await runMarkupCall("return _G.OlympusMarkups.snapshot()");
          applySnapshot(snap);
        } catch (error) {
          // Stay unhydrated so a later request recovers cleanly once DCS is reachable.
          console.warn("Could not hydrate custom drawings from DCS Fiddle:", error.message);
        }
      });
    }
    return buildPublicState();
  }

  /**
   * Handle a client Custom drawings action (`get`, `create`, `update`, `delete`, `loadLast`).
   * @param {string} action Action name.
   * @param {any} payload Optional JSON payload from the client.
   * @returns {Promise<object>} Updated public state.
   */
  async function handleAction(action, payload) {
    if (action === "get") {
      return getState();
    }
    return enqueue(async () => {
      if (action === "create") {
        const spec = normalizeMarkupSpec(payload);
        const snap = await runMarkupCall(`return _G.OlympusMarkups.create(${toLuaLiteral(spec)})`);
        applySnapshot(snap);
        writeSavedForTheatre(currentTheatre, items);
        const state = buildPublicState();
        broadcast(state);
        return state;
      }
      if (action === "update") {
        const id = Number(payload?.id);
        if (!Number.isInteger(id) || id < 1) throw Error("Invalid markup id.");
        const spec = normalizeMarkupSpec(payload);
        const res = await runMarkupCall(`return _G.OlympusMarkups.update(${id}, ${toLuaLiteral(spec)})`);
        if (res && res.error) {
          if (res.snapshot) applySnapshot(res.snapshot);
          throw Error(res.error);
        }
        applySnapshot(res);
        writeSavedForTheatre(currentTheatre, items);
        const state = buildPublicState();
        broadcast(state);
        return state;
      }
      if (action === "delete") {
        const id = Number(payload?.id);
        if (!Number.isInteger(id) || id < 1) throw Error("Invalid markup id.");
        const snap = await runMarkupCall(`return _G.OlympusMarkups.remove(${id})`);
        applySnapshot(snap);
        // Deleting the last item in a dirty mission updates the saved file to [].
        if (dirty) writeSavedForTheatre(currentTheatre, items);
        const state = buildPublicState();
        broadcast(state);
        return state;
      }
      if (action === "loadLast") {
        if (!currentTheatre) throw Error("Mission theatre is not known yet.");
        const saved = readSavedForTheatre(currentTheatre);
        if (saved.length === 0) throw Error("No saved custom drawings found for this theatre.");
        let lastSnap = null;
        for (let i = 0; i < saved.length; i += LOAD_BATCH_SIZE) {
          const chunk = saved.slice(i, i + LOAD_BATCH_SIZE);
          const isFirst = i === 0;
          const res = await runMarkupCall(`return _G.OlympusMarkups.loadBatch(${toLuaLiteral(chunk)}, ${isFirst ? "true" : "false"})`);
          if (res && res.error) {
            if (res.snapshot) applySnapshot(res.snapshot);
            throw Error(res.error);
          }
          lastSnap = res;
        }
        applySnapshot(lastSnap);
        writeSavedForTheatre(currentTheatre, items);
        const state = buildPublicState();
        broadcast(state);
        return state;
      }
      throw Error(`Unknown markups action "${action}".`);
    });
  }

  return { onMissionInfo, getState, handleAction };
}

module.exports = { createMarkupsService, normalizeMarkupSpec };
