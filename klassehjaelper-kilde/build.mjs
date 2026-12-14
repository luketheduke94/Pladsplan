// Bygger dist/klassehjaelper.html af index.template.html, js/, css/ og vendor/.
// CSP'en får sha256 af hvert inline-script; ekstra hashes (Pladser-iframen, pdf.js, tekstgenkendelse) står i build.json.
import fs from "fs";
import crypto from "crypto";
const B = JSON.parse(fs.readFileSync("build.json", "utf8"));
const rd = (p) => fs.readFileSync(p, "utf8");
const h = (t) => "'sha256-" + crypto.createHash("sha256").update(t, "utf8").digest("base64") + "'";
let t = rd("index.template.html");
const js = Object.fromEntries(B.order.map((n) => [n, rd(`js/${n}.js`)]));
const seq = B.hashSeq.map((x) => (x.startsWith("kh:") ? h(js[x.slice(3)]) : x));
for (const n of B.order) if (!B.hashSeq.includes("kh:" + n)) throw new Error("modul mangler i CSP: " + n);
t = t.replace("{{csphashes}}", () => seq.join(" "));
t = t.replace(/\{\{js:([\w-]+)\}\}/g, (_, n) => {
  if (!(n in js)) throw new Error("ukendt modul " + n);
  return js[n];
});
t = t.replace(/\{\{css:([\w-]+)\}\}/g, (_, n) => rd(`css/${n}.css`));
t = t.replace(/\{\{raw:([\w.-]+)\}\}/g, (_, n) => rd(`vendor/${n}`));
if (/\{\{(js|css|raw|csphashes)/.test(t)) throw new Error("pladsholder ikke udfyldt");
if (/\son[a-z]+="/i.test(t.replace(/<script[\s\S]*?<\/script>/g, ""))) throw new Error("inline-kode i HTML (onclick=…) er ikke tilladt");
fs.mkdirSync("dist", { recursive: true });
fs.writeFileSync("dist/klassehjaelper.html", t);
const v = (t.match(/const KH_VERSION = "([\d.]+)"/) || [])[1];
console.log(`bygget ${v} · ${(Buffer.byteLength(t) / 1e6).toFixed(2)} MB · ${B.order.length} moduler`);
