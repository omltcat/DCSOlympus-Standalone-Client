// Explicit first-time setup only. Normal builds require an existing matching identity.
import { createPrivateKey, createPublicKey, generateKeyPairSync, X509Certificate } from "node:crypto";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "../../build");
const { version } = JSON.parse(readFileSync(resolve(import.meta.dirname, "../../version.json"), "utf8").replace(/^\uFEFF/, ""));
if (typeof version !== "string" || !/^v\d+\.\d+\.\d+/.test(version)) throw Error(`Invalid Olympus version in version.json: ${version}`);
const server = join(root, "Olympus-TCP-Server-" + version);
const certDir = join(server, "frontend/cert");
const code = join(server, "frontend/build");
const keyFile = join(certDir, "server.key");
const certFile = join(certDir, "server.crt");
const pinFile = join(root, "Olympus Client/server-public-key.pem");

if (process.argv.includes("--initialize")) {
  if ([keyFile, certFile, pinFile].some(file => existsSync(file))) throw Error("Identity already exists. Restore the matching files instead of overwriting.");
  mkdirSync(certDir, { recursive: true });
  const { privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  writeFileSync(keyFile, privateKey.export({ type: "pkcs8", format: "pem" }), { flag: "wx", mode: 0o600 });
  execFileSync(process.env.OPENSSL || "openssl", ["req", "-new", "-x509", "-sha256", "-days", "10958",
    "-key", keyFile, "-out", certFile, "-subj", "/CN=Olympus", "-addext", "basicConstraints=critical,CA:FALSE",
    "-addext", "keyUsage=critical,digitalSignature", "-addext", "extendedKeyUsage=serverAuth"]);
}
if (!existsSync(certFile) || !existsSync(keyFile)) {
  throw Error(`Missing server.key or server.crt in ${certDir}. Restore them from your private backup for an existing deployment, or run with --initialize for a new one.`);
}
const cert = new X509Certificate(readFileSync(certFile));
if (!cert.checkPrivateKey(createPrivateKey(readFileSync(keyFile)))) throw Error("Server certificate and private key do not match.");
if (existsSync(pinFile) && !cert.publicKey.equals(createPublicKey(readFileSync(pinFile)))) throw Error("Existing client trusts a different key.");
mkdirSync(code, { recursive: true });
/**
 * Copy a UTF-8 template while filling in the target Olympus version.
 * @param {string} sourcePath Template file path.
 * @param {string} destPath Output file path.
 */
function copyWithVersion(sourcePath, destPath) {
  const contents = readFileSync(sourcePath, "utf8").replaceAll("{{OLYMPUS_VERSION_NUMBER}}", version);
  writeFileSync(destPath, contents, "utf8");
}
copyWithVersion(join(import.meta.dirname, "www.cjs"), join(code, "www.js"));
copyFileSync(join(import.meta.dirname, "olympus-wire.cjs"), join(code, "olympus-wire.cjs"));
copyFileSync(join(import.meta.dirname, "manage-clients.cjs"), join(code, "manage-clients.cjs"));
copyFileSync(join(import.meta.dirname, "markups-server.cjs"), join(code, "markups-server.cjs"));
copyFileSync(join(import.meta.dirname, "olympus-markups.lua"), join(code, "olympus-markups.lua"));
copyWithVersion(join(import.meta.dirname, "SERVER.txt"), join(server, "SERVER.txt"));
// Export only the verification key to the clean client staging area.
const staging = join(root, "client-deps/server-public-key.pem");
mkdirSync(join(root, "client-deps"), { recursive: true });
writeFileSync(staging, cert.publicKey.export({ type: "spki", format: "pem" }));
console.log("Server identity verified. Certificate valid until", cert.validTo);
