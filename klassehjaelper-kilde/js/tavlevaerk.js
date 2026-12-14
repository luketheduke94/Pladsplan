
"use strict";
/* ================= ✏️ TAVLENS VÆRKTØJER (2.43) =================
   ✏️ Tegn oven på tavlen · 🔦 Lyskegle (resten mørklægges) · 🪟 Afdæk (et gardin trækkes ned linje for linje)
   + tavlemodulerne 🖼️ Billede/tekst (WIDGETS.show) og 🧩 Tænkeskema (WIDGETS.think).
   Tegning, lyskegle, afdækning og billeder gemmes ikke. Tænkeskemaets tekst gemmes i klassen (cls().think)
   og kan gemmes på en lektion (it.think). Virker også i tavlevinduet (alle elementer ligger i #board). */

const INK_COLORS = [
  ["auto", "Sort/hvid"],
  ["#2563eb", "Blå"],
  ["#16a34a", "Grøn"],
  ["#ea580c", "Orange"],
];
const BT = {
  ink: false,
  spot: false,
  cover: false,
  strokes: [],
  cur: null,
  color: "auto",
  size: 4,
  erase: false,
  sig: null,
  sx: 0.5,
  sy: 0.45,
  sr: 0.16,
  cy: 0,
};

/* ---------- laget over tavlen ---------- */
function btLayer() {
  const B = $("board");
  let L = B.querySelector(":scope > .bd-layer");
  if (L) return L;
  const d = B.ownerDocument;
  L = d.createElement("div");
  L.className = "bd-layer";
  L.innerHTML = `<div class="bd-cover" hidden><div class="bd-cover-h" title="Træk ned for at vise mere">⠿ Træk ned – eller tryk ↓</div></div>
    <div class="bd-spot" hidden></div><canvas class="bd-ink" hidden></canvas><div class="bd-tbar" hidden></div>`;
  B.appendChild(L);
  const cv = L.querySelector(".bd-ink");
  cv.addEventListener("pointerdown", inkDown);
  cv.addEventListener("pointermove", inkMove);
  cv.addEventListener("pointerup", inkUp);
  cv.addEventListener("pointercancel", inkUp);
  B.addEventListener("pointermove", (e) => {
    if (!BT.spot) return;
    const r = btRect();
    BT.sx = (e.clientX - r.left) / r.width;
    BT.sy = (e.clientY - r.top) / r.height;
    spotPaint();
  });
  B.addEventListener(
    "wheel",
    (e) => {
      if (!BT.spot) return;
      e.preventDefault();
      spotSize(e.deltaY < 0 ? 1 : -1);
    },
    { passive: false },
  );
  const h = L.querySelector(".bd-cover-h");
  h.addEventListener("pointerdown", (e) => {
    h.setPointerCapture(e.pointerId);
    h.dataset.drag = "1";
  });
  h.addEventListener("pointermove", (e) => {
    if (!h.dataset.drag) return;
    const r = btRect();
    BT.cy = clamp(e.clientY - r.top, 0, r.height);
    coverPaint();
  });
  const stop = () => delete h.dataset.drag;
  h.addEventListener("pointerup", stop);
  h.addEventListener("pointercancel", stop);
  L.querySelector(".bd-tbar").addEventListener("click", btBarClick);
  const W = d.defaultView;
  if (W.ResizeObserver) {
    const ro = new W.ResizeObserver(() => btFit());
    ro.observe(B);
    if (B.querySelector(".bd-top")) ro.observe(B.querySelector(".bd-top"));
  }
  return L;
}
const btRect = () => btLayer().getBoundingClientRect();
function btFit() {
  const B = $("board"),
    L = B.querySelector(":scope > .bd-layer");
  if (!L) return;
  const top = B.querySelector(".bd-top");
  L.style.top = (top ? top.offsetHeight : 0) + "px";
  const cv = L.querySelector(".bd-ink"),
    dpr = (B.ownerDocument.defaultView || window).devicePixelRatio || 1;
  const w = Math.round(L.clientWidth * dpr),
    h = Math.round(L.clientHeight * dpr);
  if (w && h && (cv.width !== w || cv.height !== h)) {
    cv.width = w;
    cv.height = h;
    inkRedraw();
  }
  coverPaint();
}

/* ---------- ✏️ tegn ---------- */
function inkColor(c) {
  if (c !== "auto") return c;
  return getComputedStyle($("board")).getPropertyValue("--ink").trim() || "#272340";
}
function inkStroke(g, s, W, H, from) {
  const dpr = W / Math.max(1, btLayer().clientWidth);
  g.save();
  g.globalCompositeOperation = s.er ? "destination-out" : "source-over";
  g.strokeStyle = s.c;
  g.lineWidth = (s.er ? 34 : s.w) * dpr;
  g.lineCap = g.lineJoin = "round";
  g.beginPath();
  const P = s.p,
    a = Math.max(0, (from || 0) - 1);
  g.moveTo(P[a][0] * W, P[a][1] * H);
  if (P.length === 1) g.lineTo(P[0][0] * W + 0.1, P[0][1] * H);
  for (let i = a + 1; i < P.length; i++) g.lineTo(P[i][0] * W, P[i][1] * H);
  g.stroke();
  g.restore();
}
function inkRedraw() {
  const cv = btLayer().querySelector(".bd-ink"),
    g = cv.getContext("2d");
  g.clearRect(0, 0, cv.width, cv.height);
  BT.strokes.forEach((s) => inkStroke(g, s, cv.width, cv.height));
}
function inkPt(e) {
  const r = btRect();
  return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
}
function inkDown(e) {
  if (!BT.ink || (e.pointerType === "mouse" && e.button !== 0)) return;
  e.preventDefault();
  e.currentTarget.setPointerCapture(e.pointerId);
  BT.cur = { c: inkColor(BT.color), w: BT.size, er: BT.erase, p: [inkPt(e)] };
  BT.strokes.push(BT.cur);
  const cv = e.currentTarget;
  inkStroke(cv.getContext("2d"), BT.cur, cv.width, cv.height);
}
function inkMove(e) {
  if (!BT.cur) return;
  const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
  const n = BT.cur.p.length;
  (evs.length ? evs : [e]).forEach((x) => BT.cur.p.push(inkPt(x)));
  const cv = e.currentTarget;
  inkStroke(cv.getContext("2d"), BT.cur, cv.width, cv.height, n);
}
function inkUp() {
  if (!BT.cur) return;
  BT.cur = null;
  btBar();
}

/* ---------- 🔦 lyskegle ---------- */
function spotPaint() {
  const s = btLayer().querySelector(".bd-spot");
  s.hidden = !BT.spot;
  if (!BT.spot) return;
  const r = btRect();
  const R = Math.round(BT.sr * Math.min(r.width, r.height) * 1.6);
  s.style.background = `radial-gradient(circle ${R}px at ${(BT.sx * 100).toFixed(2)}% ${(BT.sy * 100).toFixed(2)}%, transparent 97%, rgba(8, 8, 14, 0.9) 100%)`;
}
function spotSize(d) {
  BT.sr = clamp(Math.round((BT.sr + d * 0.03) * 100) / 100, 0.06, 0.5);
  spotPaint();
}

/* ---------- 🪟 afdæk ---------- */
function coverPaint() {
  const c = btLayer().querySelector(".bd-cover");
  c.hidden = !BT.cover;
  if (BT.cover) c.style.top = Math.round(BT.cy) + "px";
}
// stop ved næste linje: bunden af tekstlinjer, punkter, felter og spørgsmål på tavlen
function coverStops() {
  const r = btRect(),
    g = $("bdGrid");
  const els = g ? [...g.querySelectorAll(".sh-line, .th-f, .qz-q, .qz-o, .qz-ans, .cl-step, .cl-next li, li, p, h1, h2, h3, .pg-t, .wd-w")] : [];
  return [...new Set(els.map((x) => Math.round(x.getBoundingClientRect().bottom - r.top + 6)).filter((y) => y > 0 && y <= r.height))].sort((a, b) => a - b);
}
function coverStep(dir) {
  const H = btRect().height,
    S = coverStops(),
    y = BT.cy;
  let n;
  // tekstlinjer: én linje ad gangen; ingen linjer (fx et billede): 10 % ad gangen
  if (dir > 0) {
    n = S.find((s) => s > y + 4);
    if (n === undefined) n = S.length ? H : Math.min(H, y + H * 0.1);
  } else {
    n = [...S].reverse().find((s) => s < y - 4);
    if (n === undefined) n = S.length ? 0 : Math.max(0, y - H * 0.1);
  }
  BT.cy = n;
  coverPaint();
}

/* ---------- værktøjslinjen nederst ---------- */
function btBar() {
  const bar = btLayer().querySelector(".bd-tbar");
  const parts = [];
  if (BT.ink)
    parts.push(`<span class="bt-grp" aria-label="Tegn">${INK_COLORS.map(
      ([c, n]) => `<button class="bt-col ${!BT.erase && BT.color === c ? "on" : ""}" data-bt="col" data-c="${c}" title="${n}" aria-label="${n}" style="--ic:${c === "auto" ? "var(--ink)" : c}"></button>`,
    ).join("")}
      <button class="bt-b ${!BT.erase && BT.size === 4 ? "on" : ""}" data-bt="size" data-s="4" title="Tynd streg" aria-label="Tynd streg"><i style="height:3px"></i></button>
      <button class="bt-b ${!BT.erase && BT.size === 10 ? "on" : ""}" data-bt="size" data-s="10" title="Tyk streg" aria-label="Tyk streg"><i style="height:8px"></i></button>
      <button class="bt-b ${BT.erase ? "on" : ""}" data-bt="erase" title="Viskelæder">🧽</button>
      <button class="bt-b" data-bt="undo" title="Fortryd (Ctrl+Z)" ${BT.strokes.length ? "" : "disabled"}>↶</button>
      <button class="bt-b" data-bt="clear" title="Ryd alt" ${BT.strokes.length ? "" : "disabled"}>🗑</button>
      <button class="bt-b x" data-bt="ink" title="Luk pennen – tegningen bliver stående">✏️ ✕</button></span>`);
  if (BT.spot)
    parts.push(`<span class="bt-grp" aria-label="Lyskegle"><button class="bt-b" data-bt="spot-" title="Mindre lyskegle">−</button>🔦<button class="bt-b" data-bt="spot+" title="Større lyskegle">+</button>
      <button class="bt-b x" data-bt="spot" title="Sluk lyskeglen">✕</button></span>`);
  if (BT.cover)
    parts.push(`<span class="bt-grp" aria-label="Afdæk"><button class="bt-b" data-bt="up" title="Dæk en linje til (↑)">▲</button><button class="bt-b" data-bt="down" title="Vis næste linje (↓)">▼ Næste</button>
      <button class="bt-b" data-bt="all" title="Vis det hele">Vis alt</button><button class="bt-b x" data-bt="cover" title="Fjern gardinet">✕</button></span>`);
  bar.innerHTML = parts.join("");
  bar.hidden = !parts.length;
  const cv = btLayer().querySelector(".bd-ink");
  cv.hidden = !BT.ink && !BT.strokes.length;
  cv.classList.toggle("on", BT.ink);
  ["Ink", "Spot", "Cover"].forEach((k) => {
    const b = $("bd" + k);
    if (b) {
      b.classList.toggle("on", BT[k.toLowerCase()]);
      b.setAttribute("aria-pressed", BT[k.toLowerCase()] ? "true" : "false");
    }
  });
}
function btBarClick(e) {
  const b = e.target.closest("[data-bt]");
  if (!b) return;
  const a = b.dataset.bt;
  if (a === "col") {
    BT.color = b.dataset.c;
    BT.erase = false;
  } else if (a === "size") {
    BT.size = +b.dataset.s;
    BT.erase = false;
  } else if (a === "erase") BT.erase = !BT.erase;
  else if (a === "undo") {
    BT.strokes.pop();
    inkRedraw();
  } else if (a === "clear") {
    BT.strokes = [];
    inkRedraw();
  } else if (a === "spot-" || a === "spot+") spotSize(a === "spot+" ? 1 : -1);
  else if (a === "down" || a === "up") coverStep(a === "down" ? 1 : -1);
  else if (a === "all") {
    BT.cover = false;
    coverPaint();
  } else return btToggle(a);
  btBar();
}
function btToggle(k, on) {
  btLayer();
  btFit();
  BT[k] = on === undefined ? !BT[k] : on;
  if (k === "ink" && !BT.ink) BT.cur = null;
  if (k === "spot") spotPaint();
  if (k === "cover") {
    BT.cy = 0;
    coverPaint();
  }
  btBar();
}
// når tavlen viser noget andet, forsvinder tegningen (og gardinet starter forfra)
function bdToolsSync() {
  const sig = bdCustom ? "c:" + ($("bdTitle") ? $("bdTitle").textContent : "") : bdShow.join(",");
  if (BT.sig === sig) return;
  BT.sig = sig;
  if (!$("board").querySelector(":scope > .bd-layer")) return;
  BT.strokes = [];
  BT.cur = null;
  inkRedraw();
  if (BT.cover) BT.cy = 0;
  coverPaint();
  btBar();
}
function bdToolsOff() {
  if (!$("board").querySelector(":scope > .bd-layer")) return;
  BT.ink = BT.spot = BT.cover = false;
  BT.strokes = [];
  BT.cur = null;
  BT.sig = null;
  inkRedraw();
  spotPaint();
  coverPaint();
  btBar();
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("#bdInk, #bdSpot, #bdCover");
  if (b) btToggle({ bdInk: "ink", bdSpot: "spot", bdCover: "cover" }[b.id]);
});
// genveje: D tegn, L lyskegle, G gardin (afdæk), ↓/↑ i afdæk, Ctrl+Z fortryd, Esc slukker værktøjet før tavlen lukkes
document.addEventListener(
  "keydown",
  (e) => {
    if (!boardOpen() && !(typeof tvOn === "function" && tvOn() && e.view === tvWin)) return;
    if ($("modal").classList.contains("on") || typing(e.target)) return;
    const k = e.key,
      eat = () => (e.preventDefault(), e.stopImmediatePropagation());
    if ((e.ctrlKey || e.metaKey) && (k === "z" || k === "Z") && BT.ink && BT.strokes.length) {
      BT.strokes.pop();
      inkRedraw();
      btBar();
      return eat();
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === "Escape" && (BT.ink || BT.spot || BT.cover)) {
      if (BT.ink) btToggle("ink", false);
      else if (BT.spot) btToggle("spot", false);
      else btToggle("cover", false);
      return eat();
    }
    if (BT.cover && (k === "ArrowDown" || k === "ArrowUp")) {
      coverStep(k === "ArrowDown" ? 1 : -1);
      return eat();
    }
    const t = { d: "ink", D: "ink", l: "spot", L: "spot", g: "cover", G: "cover" }[k];
    if (t) {
      btToggle(t);
      return eat();
    }
  },
  true,
);
BD_KEYS.splice(BD_KEYS.length - 2, 0, ["D", "Tegn på tavlen til/fra"], ["L", "Lyskegle til/fra (musehjulet ændrer størrelsen)"], ["G", "Afdæk: gardin over tavlen – ↓ / ↑ viser én linje mere / mindre"]);

/* ---------- 🖼️ billede eller tekst på tavlen (gemmes ikke) ---------- */
const SHOW = { img: null, text: "" };
function renderShow(el) {
  if (!SHOW.img && !SHOW.text) {
    el.innerHTML = `<div class="sh-empty"><div class="sh-big">🖼️</div>
      <div class="row center" style="gap:8px;flex-wrap:wrap"><button class="b primary big" data-sh="img">🖼️ Vælg et billede</button><button class="b soft big" data-sh="text">✍️ Skriv en tekst</button></div>
      <p class="muted">…eller tryk <b>Ctrl+V</b> for at sætte et billede eller en tekst ind. Brug 🔦 og 🪟 øverst til lyskegle og afdækning.</p>
      <input type="file" accept="image/*" data-shfile hidden></div>`;
    return;
  }
  el.innerHTML = `<div class="sh-wrap ${SHOW.img ? "im" : "tx"}">${
    SHOW.img ? `<img class="sh-img" src="${esc(SHOW.img)}" alt="Billede på tavlen">` : `<div class="sh-text">${SHOW.text.split("\n").map((l) => `<div class="sh-line">${esc(l) || "&nbsp;"}</div>`).join("")}</div>`
  }<div class="sh-ctl"><button class="icon-btn" data-sh="${SHOW.img ? "img" : "text"}" title="${SHOW.img ? "Vælg et andet billede" : "Ret teksten"}">${SHOW.img ? "🔄" : "✏️"}</button><button class="icon-btn" data-sh="clear" title="Fjern">✕</button></div>
    <input type="file" accept="image/*" data-shfile hidden></div>`;
}
function showRedraw() {
  if (boardOpen() || (typeof tvOn === "function" && tvOn())) renderBoard();
}
function showImageFile(f) {
  if (!f || !/^image\//.test(f.type)) return;
  if (f.size > 15e6) return toast("Billedet er for stort (højst 15 MB).", "warn");
  const r = new FileReader();
  r.onload = () => {
    SHOW.img = String(r.result);
    SHOW.text = "";
    if (!bdShow.includes("show")) {
      bdCustom = false;
      bdShow = [...bdShow.filter((k) => k !== "show"), "show"].slice(-4);
    }
    showRedraw();
  };
  r.readAsDataURL(f);
}
function showTextModal() {
  const m = openModal(
    `<h3>✍️ Tekst på tavlen</h3><p class="small muted">Hver linje bliver sin egen linje på tavlen, så den kan afdækkes én ad gangen med 🪟. Teksten gemmes ikke.</p>
    <textarea id="shText" rows="10" style="width:100%">${esc(SHOW.text)}</textarea>
    <div class="row" style="justify-content:flex-end;margin-top:8px"><button class="b ghost" data-x="0">Annullér</button><button class="b primary" data-x="1">Vis på tavlen</button></div>`,
  );
  m.onclick = (e) => {
    const x = e.target.closest("[data-x]");
    if (!x) return;
    if (x.dataset.x === "1") {
      SHOW.text = $("shText").value.replace(/\s+$/, "").slice(0, 5000);
      if (SHOW.text) SHOW.img = null;
    }
    closeModal();
    showRedraw();
  };
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-sh]");
  if (!b) return;
  const a = b.dataset.sh;
  if (a === "img") {
    const f = b.closest(".bd-pane, .sh-empty, .sh-wrap").querySelector("[data-shfile]");
    if (f) f.click();
  }
  if (a === "text") showTextModal();
  if (a === "clear") {
    SHOW.img = null;
    SHOW.text = "";
    showRedraw();
  }
});
document.addEventListener("change", (e) => {
  const f = e.target.closest("[data-shfile]");
  if (f && f.files && f.files[0]) showImageFile(f.files[0]);
});
document.addEventListener("paste", (e) => {
  if (!boardOpen() && !(typeof tvOn === "function" && tvOn() && bdShow.length)) return;
  if (typing(e.target) || $("modal").classList.contains("on")) return;
  const cd = e.clipboardData;
  if (!cd) return;
  const img = [...(cd.items || [])].find((it) => it.kind === "file" && /^image\//.test(it.type));
  const txt = cd.getData("text/plain");
  if (!img && !txt) return;
  e.preventDefault();
  if (img) return showImageFile(img.getAsFile());
  SHOW.text = txt.replace(/\s+$/, "").slice(0, 5000);
  SHOW.img = null;
  if (!bdShow.includes("show")) {
    bdCustom = false;
    bdShow = [...bdShow, "show"].slice(-4);
  }
  showRedraw();
});
WIDGETS.show = { n: "🖼️ Billede/tekst", f: renderShow };

/* ---------- 🧩 tænkeskemaer ---------- */
// felter: [standardtekst, pladsholder]; overskrifter har en standardtekst, felterne er tomme
const TH_T = {
  venn: { n: "Venn-diagram", rx: /venn/i, f: [["A", "Overskrift"], ["B", "Overskrift"], ["", "Kun A"], ["", "Begge"], ["", "Kun B"]] },
  t: { n: "T-skema", rx: /t-skema|tskema/i, f: [["Fordele", ""], ["Ulemper", ""], ["", "Skriv her"], ["", "Skriv her"]] },
  fud: { n: "Før – under – efter", rx: /før.{0,3}under.{0,3}efter/i, f: [["Før", ""], ["Under", ""], ["Efter", ""], ["", "Skriv her"], ["", "Skriv her"], ["", "Skriv her"]] },
  kwl: { n: "KWL – ved, vil vide, lærte", rx: /\bkwl\b|vil vide/i, f: [["Det ved jeg", ""], ["Det vil jeg vide", ""], ["Det har jeg lært", ""], ["", "Skriv her"], ["", "Skriv her"], ["", "Skriv her"]] },
  fish: { n: "Fiskeben", rx: /fiskeben|fishbone/i, f: [["", "Problem / virkning"], ["", "Årsag"], ["", "Årsag"], ["", "Årsag"], ["", "Årsag"], ["", "Årsag"], ["", "Årsag"]] },
  map: { n: "Tankekort", rx: /tankekort|mind ?map/i, f: [["", "Emne"], ["", "Idé"], ["", "Idé"], ["", "Idé"], ["", "Idé"], ["", "Idé"], ["", "Idé"]] },
};
function thClean(t) {
  if (!t || typeof t !== "object" || !TH_T[t.k]) return null;
  const D = TH_T[t.k].f;
  const f = D.map((d, i) => (Array.isArray(t.f) && typeof t.f[i] === "string" ? t.f[i].slice(0, 1000) : d[0]));
  return { k: t.k, q: typeof t.q === "string" ? t.q.slice(0, 300) : "", f };
}
function thNew(k) {
  return { k, q: "", f: TH_T[k].f.map((d) => d[0]) };
}
function th() {
  const c = cls();
  c.think = thClean(c.think) || thNew("venn");
  return c.think;
}
function thField(T, i, cls2 = "") {
  const d = TH_T[T.k].f[i];
  const v = T.f[i] || "";
  return `<div class="th-f ${cls2}" contenteditable="true" spellcheck="false" data-thf="${i}" data-ph="${esc(d[1])}" role="textbox" aria-multiline="true" aria-label="${esc(d[1] || d[0])}">${esc(v).replace(/\n/g, "<br>")}</div>`;
}
function thBody(T) {
  const F = (i, c) => thField(T, i, c);
  if (T.k === "venn")
    return `<div class="th-venn"><div class="th-c a"></div><div class="th-c b"></div>${F(0, "th-hd va")}${F(1, "th-hd vb")}${F(2, "v1")}${F(3, "v2")}${F(4, "v3")}</div>`;
  if (T.k === "t") return `<div class="th-cols n2">${F(0, "th-hd")}${F(1, "th-hd")}${F(2, "th-bd")}${F(3, "th-bd")}</div>`;
  if (T.k === "fud" || T.k === "kwl") return `<div class="th-cols n3">${F(0, "th-hd")}${F(1, "th-hd")}${F(2, "th-hd")}${F(3, "th-bd")}${F(4, "th-bd")}${F(5, "th-bd")}</div>`;
  if (T.k === "fish")
    return `<div class="th-fish"><svg class="th-bones" viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true"><path d="M4 30 H74 M13 8 L25 30 M37 8 L49 30 M61 8 L72 30 M13 52 L25 30 M37 52 L49 30 M61 52 L72 30"/></svg>${F(1, "c1")}${F(2, "c2")}${F(3, "c3")}${F(4, "c4")}${F(5, "c5")}${F(6, "c6")}${F(0, "hd")}</div>`;
  return `<div class="th-map"><svg class="th-bones" viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true"><path d="M50 30 L14 10 M50 30 L50 6 M50 30 L86 10 M50 30 L14 50 M50 30 L50 54 M50 30 L86 50"/></svg>${F(1, "m1")}${F(2, "m2")}${F(3, "m3")}${F(4, "m4")}${F(5, "m5")}${F(6, "m6")}${F(0, "mc")}</div>`;
}
function renderThink(el) {
  const T = th();
  el.innerHTML = `<div class="th th-${T.k}">
    <div class="th-bar"><select data-thk aria-label="Vælg tænkeskema">${Object.entries(TH_T)
      .map(([k, x]) => `<option value="${k}" ${k === T.k ? "selected" : ""}>${x.n}</option>`)
      .join("")}</select>
      <button class="chip-btn" data-thx="print" title="Udskriv skemaet tomt som elevark">🖨 Elevark</button>
      <button class="chip-btn" data-thx="clear" title="Tøm felterne">🧹 Ryd</button>
      ${(cls().courses || []).length ? `<button class="chip-btn" data-thx="save" title="Gem skemaet på en lektion i Forløb">📌 Gem på lektion</button>` : ""}</div>
    <div class="th-q" contenteditable="true" spellcheck="false" data-thq data-ph="Overskrift eller spørgsmål (valgfrit)" role="textbox" aria-label="Overskrift">${esc(T.q)}</div>
    ${thBody(T)}</div>`;
}
let thSaveT = null;
document.addEventListener("input", (e) => {
  const f = e.target.closest("[data-thf], [data-thq]");
  if (!f) return;
  const T = th();
  const v = f.innerText.replace(/\n$/, "");
  if (f.dataset.thq !== undefined) T.q = v.slice(0, 300);
  else T.f[+f.dataset.thf] = v.slice(0, 1000);
  clearTimeout(thSaveT);
  thSaveT = setTimeout(save, 400);
});
document.addEventListener("change", (e) => {
  const s = e.target.closest("[data-thk]");
  if (!s || !TH_T[s.value]) return;
  cls().think = thNew(s.value);
  save();
  renderBoard();
});
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-thx]");
  if (!b) return;
  const a = b.dataset.thx;
  if (a === "print") return thPrint(th().k, th().q);
  if (a === "clear") {
    const q = th().q;
    cls().think = thNew(th().k);
    cls().think.q = q;
    save();
    return renderBoard();
  }
  if (a === "save") thSaveModal();
});
function thPrint(k, q) {
  const T = thNew(k);
  T.q = q || "";
  printHtml(
    `<div class="th th-${k} th-print"><h1 style="font:700 18pt system-ui;margin:0 0 3mm">${esc(T.q || TH_T[k].n)}</h1><p style="font:11pt system-ui;margin:0 0 5mm">Navn: ______________________________</p>${thBody(T).replace(/contenteditable="true"/g, "")}</div>`,
    TH_T[k].n,
  );
}
function thSaveModal() {
  const C = cls().courses || [];
  if (!C.length) return;
  const opts = (c) =>
    (c.items || [])
      .map((it, i) => `<option value="${esc(it.id)}">${it.week ? "Uge " + esc(String(it.week)) + " · " : ""}${esc(richPlain(it.title || (it.acts || [])[0] || "Lektion " + (i + 1)).slice(0, 70))}${it.think ? " 🧩" : ""}</option>`)
      .join("");
  const m = openModal(
    `<h3>📌 Gem tænkeskemaet på en lektion</h3><p class="small muted">Skemaet (${esc(TH_T[th().k].n)}) og teksten i det gemmes på lektionen. Ved lektionen i Forløb kommer der en 🧩-knap, der viser det på tavlen.</p>
    <label class="field"><span>Forløb</span><select id="thCo">${C.map((c) => `<option value="${esc(c.id)}">${esc(c.title || "Forløb")}</option>`).join("")}</select></label>
    <label class="field"><span>Lektion</span><select id="thIt">${opts(C[0])}</select></label>
    <div class="row" style="justify-content:flex-end;margin-top:8px"><button class="b ghost" data-x="0">Annullér</button><button class="b primary" data-x="1">Gem</button></div>`,
  );
  m.onchange = (e) => {
    if (e.target.id === "thCo") $("thIt").innerHTML = opts(C.find((c) => c.id === e.target.value) || C[0]);
  };
  m.onclick = (e) => {
    const x = e.target.closest("[data-x]");
    if (!x) return;
    if (x.dataset.x === "1") {
      const c = C.find((y) => y.id === $("thCo").value),
        it = c && (c.items || []).find((y) => y.id === $("thIt").value);
      if (it) {
        checkpoint();
        it.think = thClean(th());
        save();
        toast(`📌 ${TH_T[th().k].n} er gemt på lektionen.`);
      }
    }
    closeModal();
  };
}
// lektionsknap i Forløb: gemt skema (✓) eller et skema, lektionen nævner
function itemThinkBtn(it) {
  const k = (it.think && TH_T[it.think.k] && it.think.k) || Object.keys(TH_T).find((x) => TH_T[x].rx.test(itemText(it)));
  if (!k) return "";
  return `<button class="chip-btn" data-ia="think" title="Vis tænkeskemaet på tavlen">🧩 ${esc(TH_T[k].n)}${it.think ? " ✓" : ""}</button>`;
}
function itemThink(it) {
  const k = (it.think && it.think.k) || Object.keys(TH_T).find((x) => TH_T[x].rx.test(itemText(it)));
  if (!k) return;
  cls().think = thClean(it.think) || thNew(k);
  save();
  openBoard("think");
}
WIDGETS.think = { n: "🧩 Tænkeskema", f: renderThink };

// data, der blev læst, før denne fil var indlæst, renses nu
(DB.classes || []).forEach((c) => normalizeClass(c));

