// Samler programmet til én HTML-fil, der kan åbnes uden internet.
// Brug: node build.mjs [config-fil] [output-fil]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const configFile = process.argv[2] || "config.js";
const outFile = process.argv[3] || "dist/pladsplanlaegger.html";
const read = (f) => readFileSync(f, "utf8");
const inlineScript = (code) => "<script>\n" + code.replace(/<\/script/gi, "<\\/script") + "\n</script>";

let html = read("index.html");
const swap = (tag, content) => {
  if (!html.includes(tag)) throw new Error("Fandt ikke: " + tag);
  html = html.replace(tag, () => content);
};
swap('<link rel="stylesheet" href="style.css" />', "<style>\n" + read("style.css") + "</style>");
swap('<script src="vendor/three.min.js"></script>', inlineScript(read("vendor/three.min.js")));
swap('<script src="vendor/OrbitControls.js"></script>', inlineScript(read("vendor/OrbitControls.js")));
swap('<script src="config.js"></script>', inlineScript(read(configFile)));
swap('<script src="app.js"></script>', inlineScript(read("app.js")));

mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, html);
console.log("Skrev " + outFile + " (" + Math.round(html.length / 1024) + " KB)");
