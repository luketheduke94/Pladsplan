// Samler programmet til én HTML-fil, der kan åbnes uden internet.
// Brug: node build.mjs [--html designs/farverig/index.html] [--config config.js] [--out dist/pladsplanlaegger.html]
// Uden --out skrives også index.html i roden, så GitHub Pages viser den nyeste udgave.
// Alle <link rel="stylesheet" href="…"> og <script src="…"> bliver lagt direkte ind i filen.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve, basename } from "node:path";

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf("--" + name);
  return i >= 0 ? args[i + 1] : def;
};
const htmlFile = opt("html", "designs/farverig/index.html");
const configFile = opt("config", null);
const outFile = opt("out", "dist/pladsplanlaegger.html");
const base = dirname(resolve(htmlFile));
const read = (f) => readFileSync(f, "utf8");
const safe = (code) => code.replace(/<\/script/gi, "<\\/script");

let html = read(htmlFile);
html = html.replace(/<link rel="stylesheet" href="([^"]+)"\s*\/?>/g, (_, href) => "<style>\n" + read(resolve(base, href)) + "\n</style>");
html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, src) => {
  const file = configFile && basename(src) === "config.js" ? resolve(configFile) : resolve(base, src);
  return "<script>\n" + safe(read(file)) + "\n</script>";
});
mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, html);
console.log("Skrev " + outFile + " (" + Math.round(html.length / 1024) + " KB)");
if (!process.argv.includes("--out")) {
  writeFileSync("index.html", html);
  console.log("Skrev index.html");
}
