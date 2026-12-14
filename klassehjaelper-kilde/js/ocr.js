
"use strict";
/* 📷 Læs skemaet fra et billede (tekstgenkendelse, version 2.41)
   Tesseract (Apache-2.0) og dansk sprogdata hentes fra Klassehjælpers side på GitHub første gang og gemmes i browseren.
   Selve billedet bliver på computeren – genkendelsen sker her i Edge. Scriptet godkendes i CSP'en med sin sha256
   (byggescriptet sætter den ind), og indholdet tjekkes, før det bruges. */

const OCR_BASE = "https://luketheduke94.github.io/Pladsplan/klassehjaelper/ocr/";
const OCR_SHA = "c58b46a4c796c0b8afccf77591d5b875b6896b45d402bbce8caa6f5362447b38"; // hex – sættes ind af build.mjs
const OCR_DB = "klassehjaelper_ocr";
let OCR_MOD = null,
  OCR_API = null;

// lille lager til de hentede filer (ingen elevdata)
function ocrStore(mode, key, val) {
  return new Promise((res) => {
    if (!window.indexedDB) return res(null);
    const rq = indexedDB.open(OCR_DB, 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore("f");
    rq.onerror = () => res(null);
    rq.onsuccess = () => {
      const db = rq.result;
      try {
        const tx = db.transaction("f", mode === "get" ? "readonly" : "readwrite");
        const st = tx.objectStore("f");
        const r = mode === "get" ? st.get(key) : st.put(val, key);
        r.onsuccess = () => res(mode === "get" ? r.result || null : true);
        r.onerror = () => res(null);
      } catch (e) {
        res(null);
      }
    };
  });
}
async function ocrFetch(name, onp) {
  const have = await ocrStore("get", name);
  if (have) return have;
  const base = window.KH_OCR_BASE || OCR_BASE;
  onp && onp(`Henter ${name === "core" ? "tekstgenkendelsen" : "dansk sprogdata"} (kun første gang) …`);
  const NET = "Første gang skal tekstgenkendelsen hentes fra internettet (ca. 6 MB). Tjek forbindelsen og prøv igen – bagefter virker det uden net.";
  let r;
  try {
    r = await fetch(base + (name === "core" ? "tesseract-core.js" : "dan.traineddata.gz"));
  } catch (e) {
    throw Object.assign(Error(NET), { known: true });
  }
  if (!r.ok) throw Object.assign(Error(NET + " (" + r.status + ")"), { known: true });
  const buf = await r.arrayBuffer();
  await ocrStore("put", name, buf);
  return buf;
}
async function sha256hex(buf) {
  const h = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function ocrInit(onp) {
  if (OCR_API) return OCR_API;
  const core = await ocrFetch("core", onp);
  if ((await sha256hex(core)) !== OCR_SHA) {
    await ocrStore("put", "core", null);
    throw Object.assign(Error("Tekstgenkendelsen er ikke den rigtige version. Prøv igen med internet."), { known: true });
  }
  if (typeof TesseractCore === "undefined") {
    const s = document.createElement("script");
    s.textContent = new TextDecoder().decode(core);
    document.head.appendChild(s);
  }
  if (typeof TesseractCore === "undefined") throw Error("Tekstgenkendelsen kunne ikke startes.");
  onp && onp("Starter tekstgenkendelsen …");
  OCR_MOD = await globalThis.TesseractCore({ print: () => {}, printErr: () => {} });
  const gz = await ocrFetch("dan", onp);
  const data = new Uint8Array(await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  OCR_MOD.FS.writeFile("dan.traineddata", data);
  OCR_API = new OCR_MOD.TessBaseAPI();
  if (OCR_API.Init(null, "dan", 1) !== 0) {
    OCR_API = null;
    throw Error("Sprogdata kunne ikke læses.");
  }
  return OCR_API;
}

// billede → gråtoner, 3 gange større (Lanczos – skarpe små bogstaver) og fuld kontrast
function lanczos1d(src, sw, sh, dw, horiz) {
  // skalerer langs én akse; src: Float32Array (sw × sh)
  const a = 3,
    n = horiz ? sw : sh,
    m = horiz ? dw : dw,
    scale = n / m;
  const out = new Float32Array(horiz ? dw * sh : sw * dw);
  const L = (x) => (x === 0 ? 1 : Math.abs(x) >= a ? 0 : (a * Math.sin(Math.PI * x) * Math.sin((Math.PI * x) / a)) / (Math.PI * Math.PI * x * x));
  const taps = [];
  for (let i = 0; i < m; i++) {
    const c = (i + 0.5) * scale - 0.5,
      lo = Math.floor(c) - a + 1;
    const w = [];
    let sum = 0;
    for (let k = 0; k < 2 * a; k++) {
      const v = L(c - (lo + k));
      w.push(v);
      sum += v;
    }
    taps.push([lo, w.map((v) => v / sum)]);
  }
  if (horiz)
    for (let y = 0; y < sh; y++)
      for (let x = 0; x < dw; x++) {
        const [lo, w] = taps[x];
        let v = 0;
        for (let k = 0; k < w.length; k++) v += w[k] * src[y * sw + Math.min(sw - 1, Math.max(0, lo + k))];
        out[y * dw + x] = v;
      }
  else
    for (let y = 0; y < dw; y++) {
      const [lo, w] = taps[y];
      for (let x = 0; x < sw; x++) {
        let v = 0;
        for (let k = 0; k < w.length; k++) v += w[k] * src[Math.min(sh - 1, Math.max(0, lo + k)) * sw + x];
        out[y * sw + x] = v;
      }
    }
  return out;
}
async function ocrPrepare(file) {
  const bmp = await createImageBitmap(file);
  const W = bmp.width,
    H = bmp.height,
    S = W < 1600 ? 3 : 2;
  const c0 = document.createElement("canvas");
  c0.width = W;
  c0.height = H;
  const g0 = c0.getContext("2d", { willReadFrequently: true });
  g0.fillStyle = "#fff";
  g0.fillRect(0, 0, W, H);
  g0.drawImage(bmp, 0, 0);
  const d0 = g0.getImageData(0, 0, W, H).data;
  const gray = new Float32Array(W * H);
  for (let i = 0, j = 0; i < d0.length; i += 4, j++) gray[j] = (d0[i] * 299 + d0[i + 1] * 587 + d0[i + 2] * 114) / 1000;
  const big = lanczos1d(lanczos1d(gray, W, H, W * S, true), W * S, H, H * S, false);
  let lo = 255,
    hi = 0;
  // Lanczos kan skyde over 0–255; klip først (som et almindeligt billedprogram), så baggrunden bliver helt hvid
  for (let j = 0; j < big.length; j++) big[j] = Math.max(0, Math.min(255, Math.round(big[j])));
  for (const v of big) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  const k = 255 / Math.max(1, hi - lo);
  const c = document.createElement("canvas");
  c.width = W * S;
  c.height = H * S;
  const g = c.getContext("2d");
  const im = g.createImageData(c.width, c.height),
    d = im.data;
  for (let i = 0, j = 0; j < big.length; i += 4, j++) {
    const v = Math.max(0, Math.min(255, Math.round((big[j] - lo) * k)));
    d[i] = d[i + 1] = d[i + 2] = v;
    d[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const png = new Uint8Array(await (await new Promise((r) => c.toBlob(r, "image/png"))).arrayBuffer());
  return { png, w: c.width, h: c.height };
}
const ocrTick = () => new Promise((r) => setTimeout(r, 0));

/* ---------- skemaets gitter: ugedage (kolonner) og tider (rækker) ---------- */
function ocrGrid(words) {
  const W = words.filter((w) => w.t && w.t.trim()).map((w) => Object.assign({}, w, { t: w.t.trim(), cx: w.x + w.w / 2, cy: w.y + w.h / 2 }));
  const DAYS = { man: 1, tir: 2, ons: 3, tor: 4, fre: 5 };
  const heads = W.filter((w) => /^(man|tir|ons|tor|fre)dag$/i.test(w.t.replace(/[^a-zæøå]/gi, "")));
  if (heads.length < 2) return null;
  const cols = {};
  heads.forEach((h) => (cols[DAYS[h.t.replace(/[^a-z]/gi, "").slice(0, 3).toLowerCase()]] = h.cx));
  const known = Object.entries(cols)
    .map(([d, x]) => [+d, x])
    .sort((a, b) => a[0] - b[0]);
  const step = (known[known.length - 1][1] - known[0][1]) / (known[known.length - 1][0] - known[0][0]);
  if (!(step > 0)) return null;
  const colX = [1, 2, 3, 4, 5].map((d) => [d, cols[d] !== undefined ? cols[d] : known[0][1] + (d - known[0][0]) * step]);
  const headY = Math.max(...heads.map((h) => h.cy));
  const leftLimit = colX[0][1] - step * 0.55;
  const left = W.filter((w) => w.cy > headY && w.cx < leftLimit).sort((a, b) => a.cy - b.cy || a.x - b.x);
  const lines = [];
  left.forEach((w) => {
    const L = lines.find((l) => Math.abs(l.cy - w.cy) < w.h * 0.8);
    if (L) L.w.push(w);
    else lines.push({ cy: w.cy, w: [w] });
  });
  const times = [];
  lines.forEach((l) => {
    const t = l.w
      .sort((a, b) => a.x - b.x)
      .map((w) => w.t)
      .join("")
      .replace(/[–—~]/g, "-")
      .replace(/[;,.]/g, ":")
      .replace(/[oO]/g, "0");
    const m = t.match(/(\d{1,2}):?(\d{2})-+(\d{1,2}):?(\d{2})/);
    if (m) times.push({ s: m[1].padStart(2, "0") + ":" + m[2], e: m[3].padStart(2, "0") + ":" + m[4], cy: l.cy });
  });
  if (!times.length) return null;
  // en tid, der er læst forkert (start efter slut), rettes til forrige times slut
  times.forEach((t, i) => {
    if (t.s >= t.e && i > 0) t.s = times[i - 1].e;
  });
  const gaps = times.slice(1).map((t, i) => t.cy - times[i].cy);
  const rowH = gaps.length ? Math.min(...gaps) : 60;
  const kw = W.find((w) => w.cy < headY && /^\d{1,2}\.?\s*[KkxX][LlIi1]\.?$/.test(w.t.replace(/\s/g, "")));
  const k = kw ? kw.t.replace(/\D/g, "") + "KL" : "";
  const cells = [];
  colX.forEach(([d, x]) =>
    times.forEach((t, ti) => cells.push({ d, ti, s: t.s, e: t.e, x: x - step / 2 + 4 + (step - 8) * 0.07, y: t.cy - rowH / 2 + 3, w: (step - 8) * 0.93, h: rowH - 6 })),
  );
  return { k, cells, times, rowH, leftLimit };
}
// teksten fra én celle → fag (første linje) og initialer (resten)
function ocrCell(text) {
  const L = String(text || "")
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x && /[A-ZÆØÅa-zæøå]/.test(x));
  if (!L.length) return null;
  const f = L[0]
    .toUpperCase()
    .replace(/0/g, "O")
    .replace(/[^A-ZÆØÅ\-\/ ]/g, "")
    .trim();
  const t = L.slice(1).join("/");
  return { f, t };
}
// Initialer, hvor "/" er læst forkert ("BUJMADH" → BU/JM/LDH): teksten deles i kendte initialer med mindst mulig "pris"
const OCR_CONF = { IJ: 0.3, JI: 0.3, AL: 0.3, LA: 0.3, VJ: 0.4, JV: 0.4, IL: 0.3, LI: 0.3, OD: 0.4, DO: 0.4, CG: 0.4, GC: 0.4 };
function ocrInitials(raw, known) {
  const s = String(raw || "")
    .toUpperCase()
    .replace(/[|!1]/g, "/")
    .replace(/[^A-ZÆØÅ\/]/g, "");
  if (!s) return { t: "", cost: 0 };
  if (!known.size) return { t: s.replace(/\/+/g, "/").replace(/^\/|\/$/g, ""), cost: /[^A-ZÆØÅ\/]|[A-ZÆØÅ]{4,}/.test(s) ? 1 : 0 };
  const K = [...known];
  const sub = (a, b) => (a === b ? 0 : OCR_CONF[a + b] !== undefined ? OCR_CONF[a + b] : 0.7);
  const n = s.length;
  const dp = new Array(n + 1).fill(Infinity),
    from = new Array(n + 1).fill(null);
  dp[0] = 0;
  for (let i = 0; i < n; i++) {
    if (dp[i] === Infinity) continue;
    const skip = s[i] === "/" ? 0 : s[i] === "I" ? 0.25 : 1.2;
    if (dp[i] + skip < dp[i + 1]) {
      dp[i + 1] = dp[i] + skip;
      from[i + 1] = [i, null];
    }
    for (const k of K) {
      if (i + k.length > n) continue;
      let c = 0;
      for (let j = 0; j < k.length && c < 1.5; j++) c += sub(s[i + j], k[j]);
      if (c >= 1) continue;
      if (dp[i] + c < dp[i + k.length]) {
        dp[i + k.length] = dp[i] + c;
        from[i + k.length] = [i, k];
      }
    }
  }
  const out = [];
  for (let i = n; i > 0; ) {
    const [p, k] = from[i] || [i - 1, null];
    if (k) out.unshift(k);
    i = p;
  }
  return { t: out.join("/"), cost: dp[n] };
}

/* ---------- læs ét billede af et klasseskema ---------- */
async function ocrSchedule(file, known, onp) {
  const api = await ocrInit(onp);
  onp && onp("Forbereder billedet …");
  const img = await ocrPrepare(file);
  OCR_MOD.FS.writeFile("/input", img.png);
  if (api.SetImageFile(1, 0) === 1) throw Error("Billedet kunne ikke læses.");
  // 1) hele billedet: find ugedage, tider og klassen
  api.SetVariable("tessedit_pageseg_mode", "11");
  api.SetVariable("tessedit_char_whitelist", "");
  api.SetRectangle(0, 0, img.w, img.h);
  onp && onp("Finder dage og tider …");
  await ocrTick();
  api.Recognize(null);
  const words = api
    .GetTSVText(0)
    .split("\n")
    .map((l) => l.split("\t"))
    .filter((c) => c[0] === "5")
    .map((c) => ({ x: +c[6], y: +c[7], w: +c[8], h: +c[9], c: +c[10], t: c[11] || "" }));
  const g = ocrGrid(words);
  if (!g) return null;
  // tiderne læses igen, kun med tal – det giver færre fejl end at læse hele billedet på én gang
  api.SetVariable("tessedit_pageseg_mode", "7");
  api.SetVariable("tessedit_char_whitelist", "0123456789:.-–");
  const fixed = [];
  for (const t of g.times) {
    const y = Math.max(0, Math.round(t.cy - g.rowH * 0.28)),
      h = Math.round(g.rowH * 0.56);
    api.SetRectangle(0, y, Math.max(10, Math.round(g.leftLimit)), Math.min(h, img.h - y - 1));
    api.Recognize(null);
    const m = api
      .GetUTF8Text()
      .replace(/[–.]/g, (c) => (c === "." ? ":" : "-"))
      .replace(/\s/g, "")
      .match(/(\d{1,2}):?(\d{2})-+(\d{1,2}):?(\d{2})/);
    fixed.push(m && +m[2] < 60 && +m[4] < 60 ? { s: m[1].padStart(2, "0") + ":" + m[2], e: m[3].padStart(2, "0") + ":" + m[4] } : null);
  }
  g.times.forEach((t, i) => fixed[i] && Object.assign(t, fixed[i]));
  // urimelige tider rettes: minutter over 59, eller en start før forrige slut
  g.times.forEach((t, i) => {
    if (+t.s.slice(3) > 59 || (i > 0 && t.s < g.times[i - 1].e)) t.s = i > 0 ? g.times[i - 1].e : t.s;
  });
  g.cells.forEach((c) => {
    const t = g.times[c.ti];
    c.s = t.s;
    c.e = t.e;
  });
  // 2) hver celle for sig
  api.SetVariable("tessedit_pageseg_mode", "6");
  api.SetVariable("tessedit_char_whitelist", "ABCDEFGHIJKLMNOPQRSTUVWXYZÆØÅ/-");
  const raw = [];
  for (let i = 0; i < g.cells.length; i++) {
    const c = g.cells[i];
    if (i % 3 === 0) {
      onp && onp(`Læser timerne … ${Math.round((i / g.cells.length) * 100)} %`);
      await ocrTick();
    }
    const l = Math.max(0, Math.round(c.x)),
      t = Math.max(0, Math.round(c.y));
    api.SetRectangle(l, t, Math.min(Math.round(c.w), img.w - l - 1), Math.min(Math.round(c.h), img.h - t - 1));
    api.Recognize(null);
    const x = ocrCell(api.GetUTF8Text());
    if (x && x.f.length >= 2) raw.push(Object.assign(x, { d: c.d, s: c.s, e: c.e, conf: api.MeanTextConf() }));
  }
  api.SetVariable("tessedit_char_whitelist", "");
  // initialer, der er læst sikkert i dette skema, hjælper med resten
  const K = new Set(known);
  raw.forEach((x) =>
    x.t
      .split("/")
      .filter((p) => /^[A-ZÆØÅ]{2,3}$/.test(p))
      .forEach((p) => x.conf >= 85 && K.add(p)),
  );
  const lessons = raw.map((x) => {
    const isBlok = /^B?L?OK$|^BLO?K$|^BL[O0]K/.test(x.f) || x.f === "BLOK";
    const ini = ocrInitials(x.t, K);
    const f = isBlok ? "BLOK" : x.f;
    const unsure = x.conf < 70 || ini.cost >= 0.5 || (!isBlok && !ini.t);
    return { d: x.d, s: x.s, e: x.e, k: g.k, f, t: isBlok ? "" : ini.t, unsure };
  });
  return { k: g.k, lessons };
}

