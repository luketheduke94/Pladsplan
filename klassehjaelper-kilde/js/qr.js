
/* ---------- 🔳 QR-kode (version 2.32) ----------
   Læreren skriver et link (fx Google Forms, Classroom eller Padlet), og der vises en stor QR-kode,
   som eleverne kan scanne. Koden laves her i filen (js/qrkode-lib.js, MIT, Kazuhiko Arase) –
   intet sendes ud. Linket gemmes pr. klasse i cls().qr = { url, t }. Ingen elevdata. */
MOD_INFO.qr = { i: "🔳", n: "QR-kode", d: "Vis et link som en stor QR-kode, eleverne kan scanne.", w: 4 };
const QR_MAX = 600;

// Gør et link klar: kun http(s). "forms.gle/abc" bliver til https://forms.gle/abc. Ugyldigt → ""
function qrUrl(s) {
  s = String(s || "").trim();
  if (!s || s.length > QR_MAX || /\s/.test(s)) return "";
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = "https://" + s;
  try {
    const u = new URL(s);
    if (u.protocol !== "https:" && u.protocol !== "http:") return "";
    if (!u.hostname.includes(".")) return "";
    return u.href;
  } catch (e) {
    return "";
  }
}
// QR-koden som SVG (sort på hvidt, med stille zone, så den kan scannes fra tavlen)
function qrSvg(text, label) {
  qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"]; // æ, ø og å i links
  const q = qrcode(0, "M");
  q.addData(text, "Byte");
  q.make();
  const n = q.getModuleCount(),
    m = 4;
  let d = "";
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
  return `<svg class="qr-svg" viewBox="0 0 ${n + 2 * m} ${n + 2 * m}" role="img" aria-label="${esc(label || "QR-kode")}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
function qrCfg() {
  const c = cls();
  if (!c.qr || typeof c.qr !== "object") c.qr = { url: "", t: "" };
  return c.qr;
}
function renderQr(el, big) {
  const Q = qrCfg();
  const url = qrUrl(Q.url);
  let pic = "";
  try {
    pic = url ? qrSvg(url, "QR-kode til " + url) : "";
  } catch (e) {
    pic = `<p class="small muted">Linket er for langt til en QR-kode.</p>`;
  }
  if (big) {
    el.innerHTML = url
      ? `<div class="qr-big">${Q.t ? `<div class="qr-title">${esc(Q.t)}</div>` : ""}${pic}<div class="qr-url">${esc(url.replace(/^https?:\/\//, "").replace(/\/$/, ""))}</div></div>`
      : `<div class="qr-big"><p class="muted">Skriv et link i modulet 🔳 QR-kode i I timen.</p></div>`;
    return;
  }
  el.innerHTML =
    modHead("qr") +
    `<div class="qr-mod">
      <input type="text" id="qrUrl" placeholder="Indsæt et link, fx forms.gle/…" value="${esc(Q.url || "")}" aria-label="Link til QR-koden" inputmode="url" autocomplete="off" spellcheck="false">
      <input type="text" id="qrT" placeholder="Overskrift (valgfri), fx Svar på quizzen" value="${esc(Q.t || "")}" aria-label="Overskrift til QR-koden" maxlength="80">
      <div class="qr-prev">${pic || (Q.url ? `<p class="small" style="color:var(--bad,#c0392b)">Det ligner ikke et link. Det skal starte med fx https:// eller forms.gle/</p>` : `<p class="small muted">QR-koden vises her. Tryk ⛶ for at vise den stort på tavlen.</p>`)}</div>
    </div>`;
}
let qrT = null;
document.addEventListener("input", (e) => {
  const id = e.target.id;
  if (id !== "qrUrl" && id !== "qrT") return;
  const Q = qrCfg();
  if (id === "qrUrl") Q.url = e.target.value.slice(0, QR_MAX);
  else Q.t = e.target.value.slice(0, 80);
  save();
  // tegn kun forhåndsvisningen igen (feltet beholder fokus)
  clearTimeout(qrT);
  qrT = setTimeout(() => {
    qa(".qr-mod").forEach((m) => {
      const p = m.querySelector(".qr-prev");
      if (!p) return;
      const tmp = document.createElement("div");
      renderQr(tmp, false);
      const np = tmp.querySelector(".qr-prev");
      if (np) p.innerHTML = np.innerHTML;
    });
    // tavlen opdateres, hvis QR-koden vises dér
    qa('.bd-pane[data-w="qr"]').forEach((pn) => renderQr(pn, true));
  }, 250);
});
WIDGETS.qr = { n: "🔳 QR-kode", f: renderQr };

