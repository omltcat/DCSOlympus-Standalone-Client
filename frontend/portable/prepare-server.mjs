// Explicit first-time setup only. Normal builds require an existing matching identity.
import { createPrivateKey, createPublicKey, generateKeyPairSync, X509Certificate } from "node:crypto";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "../../build");
const server = join(root, "Olympus-TCP-Server-v2.0.5");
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
const cert = new X509Certificate(readFileSync(certFile));
if (!cert.checkPrivateKey(createPrivateKey(readFileSync(keyFile)))) throw Error("Server certificate and private key do not match.");
if (existsSync(pinFile) && !cert.publicKey.equals(createPublicKey(readFileSync(pinFile)))) throw Error("Existing client trusts a different key.");
mkdirSync(code, { recursive: true });
copyFileSync(join(import.meta.dirname, "www.cjs"), join(code, "www.js"));
copyFileSync(join(import.meta.dirname, "olympus-wire.cjs"), join(code, "olympus-wire.cjs"));
copyFileSync(join(import.meta.dirname, "SERVER.txt"), join(server, "SERVER.txt"));
// Export only the verification key to the clean client staging area.
const staging = join(root, "client-deps/server-public-key.pem");
mkdirSync(join(root, "client-deps"), { recursive: true });
writeFileSync(staging, cert.publicKey.export({ type: "spki", format: "pem" }));
console.log("Server identity verified. Certificate valid until", cert.validTo);
