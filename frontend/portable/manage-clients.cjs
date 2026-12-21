// Manage Layer-1 client access tokens directly on the Olympus server.
// Lives in frontend/build/manage-clients.cjs and updates ../cert/clients.json.
// www.js hot-reloads clients.json on new connections, so no restart is needed.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { createHash, randomBytes } = require("node:crypto");

const certDir = path.join(__dirname, "../cert");
const clientsFile = path.join(certDir, "clients.json");
const CLIENT_NAME_PATTERN = /^[a-zA-Z0-9._-]{1,64}$/;

/**
 * Print usage instructions for the server-side client token CLI.
 */
function printUsage() {
  console.error("Usage:");
  console.error("  node manage-clients.cjs add <name> [--fiddle] [--force]");
  console.error("  node manage-clients.cjs list");
  console.error("  node manage-clients.cjs revoke <name>");
}

/**
 * Read and validate ../cert/clients.json.
 * @param {boolean} allowMissing When true, return an empty allowlist if clients.json does not exist yet.
 * @returns {{ clients: Record<string, { sha256: string, fiddle: boolean, createdAt?: string }> }} Validated allowlist object.
 */
function readClientsFile(allowMissing) {
  if (!fs.existsSync(clientsFile)) {
    if (allowMissing) return { clients: {} };
    throw Error(`Missing ${clientsFile}. Run "node manage-clients.cjs add <name>" first.`);
  }
  const parsed = JSON.parse(fs.readFileSync(clientsFile, "utf8").replace(/^\uFEFF/, ""));
  if (!parsed || typeof parsed !== "object" || !parsed.clients || typeof parsed.clients !== "object" || Array.isArray(parsed.clients)) {
    throw Error(`${clientsFile} must contain a "clients" object.`);
  }
  for (const [name, entry] of Object.entries(parsed.clients)) {
    if (!name || !entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw Error(`Invalid client entry "${name}" in ${clientsFile}.`);
    }
    if (typeof entry.sha256 !== "string" || !/^[0-9a-f]{64}$/i.test(entry.sha256)) {
      throw Error(`Client "${name}" in ${clientsFile} must have a 64-character hex sha256 field.`);
    }
    if (typeof entry.fiddle !== "boolean") {
      throw Error(`Client "${name}" in ${clientsFile} must have a boolean fiddle field.`);
    }
  }
  return parsed;
}

/**
 * Persist ../cert/clients.json with owner-only permissions where supported.
 * @param {{ clients: Record<string, { sha256: string, fiddle: boolean, createdAt?: string }> }} data Allowlist to save.
 */
function writeClientsFile(data) {
  fs.mkdirSync(certDir, { recursive: true });
  fs.writeFileSync(clientsFile, JSON.stringify(data, null, 2) + "\n", { encoding: "utf8", mode: 0o600 });
}

/**
 * Execute one subcommand (add, list, or revoke) against ../cert/clients.json.
 * @param {string[]} argv Command-line arguments excluding node and script path.
 */
function main(argv) {
  const [command, name, ...rest] = argv;
  if (command === "add") {
    const flags = new Set(rest);
    const allowedFlags = new Set(["--fiddle", "--force"]);
    for (const flag of flags) {
      if (!allowedFlags.has(flag)) throw Error(`Unknown option "${flag}".`);
    }
    if (!name || !CLIENT_NAME_PATTERN.test(name)) {
      throw Error("Client name must be 1-64 characters using letters, digits, '.', '_' or '-'.");
    }
    const data = readClientsFile(true);
    if (Object.hasOwn(data.clients, name) && !flags.has("--force")) {
      throw Error(`Client "${name}" already exists in ${clientsFile}. Pass --force to rotate its token.`);
    }
    const token = randomBytes(32).toString("base64url");
    const sha256 = createHash("sha256").update(token, "utf8").digest("hex");
    const fiddle = flags.has("--fiddle");
    data.clients[name] = { sha256, fiddle, createdAt: new Date().toISOString() };
    writeClientsFile(data);
    console.log(`Client "${name}" saved to ${clientsFile} (fiddle: ${fiddle}).`);
    console.log('Plaintext access token (shown once — paste into client config.json as "accessToken"):');
    console.log(token);
    return;
  }

  if (command === "revoke") {
    if (!name || rest.length > 0) {
      printUsage();
      process.exitCode = 1;
      return;
    }
    const data = readClientsFile(false);
    if (!Object.hasOwn(data.clients, name)) {
      throw Error(`Client "${name}" was not found in ${clientsFile}.`);
    }
    delete data.clients[name];
    writeClientsFile(data);
    console.log(`Revoked client "${name}" from ${clientsFile}.`);
    return;
  }

  if (command === "list") {
    if (argv.length > 1) {
      printUsage();
      process.exitCode = 1;
      return;
    }
    const data = readClientsFile(true);
    const names = Object.keys(data.clients);
    if (names.length === 0) {
      console.log(`No clients configured in ${clientsFile}.`);
      return;
    }
    for (const entryName of names) {
      const entry = data.clients[entryName];
      console.log(`${entryName}\tfiddle=${entry.fiddle}\tcreatedAt=${entry.createdAt ?? "unknown"}`);
    }
    return;
  }

  printUsage();
  process.exitCode = 1;
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
