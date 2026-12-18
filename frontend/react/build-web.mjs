// Build a website-only overlay for an existing Olympus installation.
// Keep the normal suite build and its public databases out of the output directory.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const root = fileURLToPath(new URL(".", import.meta.url));
const { version } = JSON.parse(readFileSync(new URL("../../version.json", import.meta.url), "utf8"));
const portable = process.argv.includes("--portable");
const outDir = fileURLToPath(new URL(portable ? "../../build/portable/public" : "../../build/website/frontend/public", import.meta.url));

/**
 * Apply the release version before Vite hashes the bundles.
 * @param {string} source HTML or TypeScript containing the version token.
 * @returns {string} Source with the same version displayed as the full installation.
 */
function stampVersion(source) {
  return source.replaceAll("{{OLYMPUS_VERSION_NUMBER}}", version);
}

await build({
  root,
  mode: portable ? "portable" : "production",
  build: { outDir, emptyOutDir: true, copyPublicDir: portable },
  plugins: [{
    name: "olympus-website-version",
    enforce: "pre",
    /**
     * @param {string} html Website template.
     * @returns {string} Versioned page with locally packaged fonts in portable mode.
     */
    transformIndexHtml(html) {
      if (portable) html = html.replace(/<link\b[^>]*https:\/\/fonts\.[^>]*>/g, "")
        .replace("</head>", '<link rel="stylesheet" href="/fonts/inter.css"></head>');
      return stampVersion(html);
    },
    /**
     * @param {string} code Source supplied by Vite.
     * @param {string} id Module filename.
     * @returns {string | undefined} Updated application version for the website entry.
     */
    transform(code, id) {
      if (id.endsWith("/src/olympusapp.ts")) return stampVersion(code);
    },
  }],
});
