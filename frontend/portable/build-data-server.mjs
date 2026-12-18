// Build a one-file overlay from the exact server tag without changing normal website builds.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import ts from "../react/node_modules/typescript/lib/typescript.js";

const source = execFileSync("git", ["show", "v2.0.5:frontend/server/src/app.ts"], {
  cwd: import.meta.dirname, encoding: "utf8",
});
const staticRoute = '  app.use(express.static(path.join(__dirname, "..", "public")));\n';
const start = source.indexOf("  /* Set default index */");
const end = source.indexOf("  /* Start the audio backend */");
if (!source.includes(staticRoute) || start < 0 || end <= start) throw Error("Unexpected v2.0.5 router layout");

// Remove public files, the root HTML response and the optional Vite fallback.
// Leave API routers, authentication and the audio service exactly as released.
// Close non-API connections before CORS or the body parser can send HTTP headers.
const entry = "  const app = express();";
if (!source.includes(entry)) throw Error("Unexpected v2.0.5 Express setup");
const guard = `
  app.use((req, res, next) => {
    if (/^[/](olympus|resources|api|admin)([/]|$)/i.test(req.path)) return next();
    res.destroy();
  });`;
const patched = source.slice(0, start).replace(staticRoute, "").replace(entry, entry + guard) +
  '  app.use((_req, res) => res.status(404).end());\n\n' + source.slice(end);
const result = ts.transpileModule(patched, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2023, esModuleInterop: true },
  reportDiagnostics: true,
});
if (result.diagnostics.length) throw Error(result.diagnostics[0].messageText);
const out = new URL("../../build/Olympus-Data-Only-v2.0.5/frontend/build/", import.meta.url);
mkdirSync(out, { recursive: true });
writeFileSync(new URL("app.js", out), result.outputText);
