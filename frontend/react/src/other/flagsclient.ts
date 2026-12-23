import flagsLua from "./dcsflags.lua?raw";

const FLAGS_STORAGE_KEY = "olympus-flags-list";

/**
 * Encode a UTF-8 string into standard Base64 safely for non-ASCII flag names.
 * @param text Raw UTF-8 Lua source string.
 * @returns Base64-encoded string suitable for DCS Fiddle's request path.
 */
function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Serialize a JS string into a safely escaped double-quoted Lua string literal.
 * @param value Raw flag name string.
 * @returns Quoted Lua literal.
 */
function toLuaString(value: string): string {
  const escaped = value
    .replaceAll("\\", "\\\\")
    .replaceAll('"', '\\"')
    .replaceAll("\r", "\\r")
    .replaceAll("\n", "\\n")
    .replaceAll("\0", "");
  return `"${escaped}"`;
}

/**
 * Execute one on-demand Lua chunk in the DCS mission environment via the local client bridge.
 * Works for all authenticated clients regardless of local Fiddle port state or `--fiddle`.
 * @param luaCode Lua source code returning a JSON-serializable result.
 * @returns Decoded `result` field from dcs-fiddle-server.lua.
 */
async function evalMissionLua<T>(luaCode: string): Promise<T> {
  const encoded = utf8ToBase64(luaCode);
  let res: Response;
  try {
    res = await fetch(`/client/fiddle/mission/${encoded}?env=default`, { method: "GET" });
  } catch {
    throw new Error("Cannot reach DCS Fiddle mission server (is the mission running and unpaused?).");
  }
  if (res.status === 401) {
    throw new Error("DCS Fiddle authentication failed (check olympus-patch.json).");
  }
  const text = await res.text();
  let parsed: { result?: T; error?: string };
  try {
    parsed = JSON.parse(text) as { result?: T; error?: string };
  } catch {
    throw new Error(`Unexpected DCS Fiddle response (HTTP ${res.status}).`);
  }
  if (!res.ok || parsed.error) {
    throw new Error(parsed.error || `DCS Fiddle error (HTTP ${res.status}).`);
  }
  return parsed.result as T;
}

/**
 * Fetch the current numeric values of one or more DCS user flags in a single Fiddle request.
 * @param names Flag names to query.
 * @returns Map of flag name to numeric value (`0` if unset or zero).
 */
export async function fetchFlagValues(names: string[]): Promise<Record<string, number>> {
  if (names.length === 0) return {};
  const luaList = names.map(toLuaString).join(",");
  const lua = `local M = (function()\n${flagsLua}\nend)()\nreturn M.getFlags({${luaList}})`;
  const raw = await evalMissionLua<unknown>(lua);
  const values: Record<string, number> = {};
  if (Array.isArray(raw)) {
    names.forEach((name, idx) => {
      const n = Number(raw[idx]);
      values[name] = Number.isFinite(n) ? n : 0;
    });
  }
  return values;
}

/**
 * Update a DCS user flag to a non-negative numeric value and return the confirmed value.
 * @param name Flag name to update.
 * @param value Non-negative finite number to assign.
 * @returns Value confirmed by DCS after the update.
 */
export async function updateFlagValue(name: string, value: number): Promise<number> {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error("Value must be a non-negative number.");
  }
  const lua = `local M = (function()\n${flagsLua}\nend)()\nreturn M.setFlag(${toLuaString(name)}, ${value})`;
  const confirmed = Number(await evalMissionLua<unknown>(lua));
  return Number.isFinite(confirmed) ? confirmed : value;
}

/**
 * Load the global watch list of DCS flag names from browser localStorage.
 * @returns Deduplicated ordered array of trimmed non-empty flag names.
 */
export function loadStoredFlags(): string[] {
  try {
    const raw = localStorage.getItem(FLAGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const item of parsed) {
      if (typeof item !== "string") continue;
      const trimmed = item.trim();
      if (!trimmed || seen.has(trimmed)) continue;
      seen.add(trimmed);
      result.push(trimmed);
    }
    return result;
  } catch {
    return [];
  }
}

/**
 * Persist the global watch list of DCS flag names to browser localStorage.
 * @param names Ordered flag names to save.
 */
export function saveStoredFlags(names: string[]): void {
  try {
    localStorage.setItem(FLAGS_STORAGE_KEY, JSON.stringify(names));
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}
