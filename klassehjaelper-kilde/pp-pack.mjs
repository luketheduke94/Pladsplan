// Pakker vendor/pladsplan.html (Pladsplanlæggeren) ind igen efter en ændring:
// gzip + base64 → vendor/pladsplan.gz.b64, og Pladser-iframens script-hashes i build.json opdateres.
import fs from "fs";
import zlib from "zlib";
import crypto from "crypto";
const h = (t) => "'sha256-" + crypto.createHash("sha256").update(t, "utf8").digest("base64") + "'";
// kun script-mærket selv afgør typen (hovedprogrammet nævner application/json i en kommentar)
const scripts = (html) => [...html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)].filter((m) => !/type="application\/json"/.test(m[1] || "")).map((m) => h(m[2]));
const oldHtml = zlib.gunzipSync(Buffer.from(fs.readFileSync("vendor/pladsplan.gz.b64", "utf8").trim(), "base64")).toString("utf8");
const newHtml = fs.readFileSync("vendor/pladsplan.html", "utf8");
if (oldHtml === newHtml) { console.log("Pladsplanlæggeren er uændret"); process.exit(0); }
const A = scripts(oldHtml), N = scripts(newHtml);
const B = JSON.parse(fs.readFileSync("build.json", "utf8"));
B.hashSeq = B.hashSeq.filter((x) => !A.includes(x) || N.includes(x));
for (const x of N) if (!B.hashSeq.includes(x)) B.hashSeq.push(x);
fs.writeFileSync("build.json", JSON.stringify(B, null, 2) + "\n");
fs.writeFileSync("vendor/pladsplan.gz.b64", zlib.gzipSync(Buffer.from(newHtml, "utf8"), { level: 9 }).toString("base64"));
console.log("Pladsplanlæggeren pakket ind igen");
