
"use strict";
/* ================= TAVLEVINDUE =================
   Tavlen kan ligge i et ekstra vindue på smartboardet (skærm 2), mens læreren arbejder videre i
   Klassehjælper på sin egen skærm. Alt styres herfra: ⛶ på et modul, "Vis på tavlen", grupper og
   forløb sendes til tavlevinduet, og man kan trække et modul hen på feltet "📺 Til tavlen".
   Vinduet er en tom side (about:blank) med samme oprindelse, så Klassehjælper tegner direkte i det –
   der bruges ingen server, og intet sendes nogen steder hen.
   - Tavlens element (#board) flyttes over i vinduet og tilbage igen, når det lukkes.
   - Klassehjælpers knaplyttere (noteret i tavle-pre.js) sættes også på vinduet.
   - Har browseren adgang til skærmene (Edge/Chrome, "Vinduesstyring"), lægges vinduet selv på
     den anden skærm. */
let tvWin = null;
window.__tvDoc = null;
const tvOn = () => !!(tvWin && !tvWin.closed && window.__tvDoc);

// Kopiér Klassehjælpers udseende (farver, tema) til tavlevinduet
function tvCopyLook() {
  const d = window.__tvDoc;
  if (!d) return;
  [...document.documentElement.attributes].forEach((a) => d.documentElement.setAttribute(a.name, a.value));
  d.body.className = document.body.className + " tv-body";
  d.head.querySelectorAll("style[data-kh]").forEach((s) => s.remove());
  document.querySelectorAll("style").forEach((s) => {
    const c = d.createElement("style");
    c.dataset.kh = "1";
    c.textContent = s.textContent;
    d.head.appendChild(c);
  });
}
new MutationObserver(() => tvOn() && tvCopyLook()).observe(document.documentElement, { attributes: true });

// Læg vinduet på den anden skærm, hvis browseren må se skærmene
async function tvPlace(ask) {
  if (!tvOn() || !("getScreenDetails" in window)) return false;
  try {
    if (!ask) {
      const st = await navigator.permissions.query({ name: "window-management" });
      if (st.state !== "granted") return false;
    }
    const sd = await window.getScreenDetails();
    const other = sd.screens.find((s) => s !== sd.currentScreen) || null;
    if (!other) return false;
    tvWin.moveTo(other.availLeft, other.availTop);
    tvWin.resizeTo(other.availWidth, other.availHeight);
    return true;
  } catch (e) {
    return false;
  }
}

function tvOpen() {
  if (tvOn()) {
    tvWin.focus();
    return;
  }
  const w = window.open("", "khTavle", "popup=yes,width=1280,height=760,left=60,top=60");
  if (!w) return toast("Browseren blokerede tavlevinduet. Tillad pop op-vinduer for Klassehjælper og prøv igen.", "warn", 7000);
  tvWin = w;
  const d = w.document;
  d.open();
  d.write('<!doctype html><html lang="da"><head><meta charset="utf-8"><title>Klassehjælper – tavle</title></head><body></body></html>');
  d.close();
  window.__tvDoc = d;
  tvCopyLook();
  // luk først en åben tavle her i vinduet
  if (boardOpen()) closeBoardHere();
  const b = $("board");
  d.body.appendChild(d.adoptNode(b));
  b.classList.add("on", "tv");
  b.classList.remove("idle");
  // samme knaplyttere som i Klassehjælper
  (window.__docListeners || []).forEach(([t, fn, o]) => d.addEventListener(t, fn, o));
  ["mousemove", "pointerdown", "keydown", "touchstart"].forEach((ev) => d.addEventListener(ev, bdWake, { passive: true }));
  // en kort vejledning i vinduet, indtil man har brugt det
  const help = d.createElement("div");
  help.id = "tvHelp";
  help.className = "tv-help";
  help.innerHTML = `<b>🖥️ Tavlevinduet</b><span>Træk vinduet over på smartboardet, og tryk <kbd>F</kbd> (eller ⛶) for fuld skærm.</span>
    ${"getScreenDetails" in window ? `<button class="b soft sm" id="tvFind">🔎 Læg det selv på den anden skærm</button>` : ""}
    <button class="icon-btn sm" id="tvHelpX" aria-label="Luk vejledningen">✕</button>`;
  b.appendChild(help);
  const hb = d.getElementById("tvFind");
  if (hb)
    hb.onclick = async () => {
      if (await tvPlace(true)) help.remove();
      else toast("Der blev ikke fundet en anden skærm – træk vinduet over på smartboardet.", "info", 6000);
    };
  d.getElementById("tvHelpX").onclick = () => help.remove();
  w.addEventListener("pagehide", tvClosed);
  // Tavlevinduet driver selv timeren og uret. Ligger Klassehjælpers eget vindue skjult (minimeret,
  // dækket af et andet vindue eller i strømsparetilstand), bremser Edge/Chrome dets timere – så
  // stod tallet stille på tavlen. Tavlevinduet er synligt på smartboardet og bliver ikke bremset.
  window.__tvTicks = 0;
  w.setInterval(tvTick, 200);
  d.addEventListener("visibilitychange", () => tvOn() && timerPaint(true));
  // skærmlås: tavlevinduet holder smartboardet vågent
  d.addEventListener("visibilitychange", () => tvOn() && bdKeepAwake(true));
  bdKeepAwake(false).then(() => bdKeepAwake(true));
  bdApply();
  bdWake();
  renderBoard();
  tvPlace(false).then((ok) => ok && help.remove());
  tvStatus();
  if (curTab === "timen") rerenderTimen();
}
// den almindelige tavle (over hele Klassehjælper) lukkes, uden at tavlevinduet bliver brugt
function closeBoardHere() {
  const w = tvWin;
  tvWin = null;
  closeBoard();
  tvWin = w;
}
// vinduet er lukket: tavlen flyttes tilbage til Klassehjælper
function tvClosed() {
  const d = window.__tvDoc;
  window.__tvDoc = null;
  tvWin = null;
  const b = d && d.getElementById("board");
  if (b) {
    b.classList.remove("on", "tv", "idle");
    const h = b.querySelector("#tvHelp");
    if (h) h.remove();
    document.body.insertBefore(document.adoptNode(b), $("modal"));
  }
  bdCustom = false;
  bdKeepAwake(false);
  // støjmåleren tegnede i tavlevinduets takt – fortsæt i Klassehjælpers eget vindue
  if (NZ.on && NZ.rafWin !== window) {
    NZ.rafWin = window;
    requestAnimationFrame(noiseLoop);
  }
  timerPaint(true);
  tvStatus();
}
function tvClose() {
  if (tvWin && !tvWin.closed) tvWin.close();
  tvClosed();
}
addEventListener("pagehide", () => tvWin && !tvWin.closed && tvWin.close());
let tvClockAt = 0;
function tvTick() {
  window.__tvTicks++;
  try {
    if (TM.run) timerPaint(false);
    if (Date.now() - tvClockAt > 5000) {
      tvClockAt = Date.now();
      clock();
    }
  } catch (e) {}
}
setInterval(() => tvWin && tvWin.closed && tvClosed(), 1500);

// Knappen i "I timen" viser, om vinduet er åbent
function tvStatus() {
  const b = $("btnTv");
  if (b) {
    b.textContent = tvOn() ? "🖥️ Luk tavlevindue" : "🖥️ Tavlevindue";
    b.classList.toggle("on", tvOn());
  }
  const bb = $("btnBoard");
  if (bb) bb.textContent = tvOn() ? "📺 Send til tavlen" : "📺 Vis på tavlen";
  document.body.classList.toggle("tv-open", tvOn());
}
// lille bekræftelse, når noget er sendt til tavlen
function tvShown() {
  // vejledningen forsvinder lidt efter, at tavlen er taget i brug
  const h = $("tvHelp");
  if (h && !h.dataset.t) h.dataset.t = setTimeout(() => h.remove(), 6000);
  const n = bdCustom ? ($("board").querySelector(".bd-h") || {}).textContent : bdShow.map((k) => (WIDGETS[k] || {}).n).filter(Boolean).join(", ");
  toast(`📺 På tavlen: ${esc(n || "tavlen")}`, "ok", 1800);
}
$("btnTv").onclick = () => (tvOn() ? tvClose() : tvOpen());

/* ---------- træk et modul hen på "📺 Til tavlen" ---------- */
// Feltet vises øverst, mens man trækker et modul, og kun når tavlevinduet er åbent.
function tvDropZone(show) {
  let z = document.getElementById("tvDrop");
  if (!z && show) {
    z = document.createElement("div");
    z.id = "tvDrop";
    z.className = "tv-drop";
    z.innerHTML = "📺 Slip her for at vise det på tavlen";
    document.body.appendChild(z);
  }
  if (z) z.classList.toggle("on", !!show);
  return z;
}
function tvOverDrop(x, y) {
  const z = document.getElementById("tvDrop");
  if (!z || !z.classList.contains("on")) return false;
  const r = z.getBoundingClientRect();
  const over = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  z.classList.toggle("hot", over);
  return over;
}
// et modul lagt på tavlen: vises sammen med det, der allerede er der (højst 4)
function tvAdd(k) {
  if (!WIDGETS[k]) return toast("Det modul kan ikke vises på tavlen.", "info");
  if (bdCustom) bdShow = [];
  bdCustom = false;
  bdShow = [...bdShow.filter((x) => x !== k), k].slice(-4);
  openBoard();
}

/* ---------- pladsplanen på tavlen ---------- */
function renderPladsBoard(el, big) {
  el.innerHTML = `<h2 class="bd-h">🪑 Pladsplan</h2><p class="muted">Henter pladsplanen …</p>`;
  ppSync(false)
    .then(() => ppWin.PP.planSvg(today()))
    .then((p) => {
      el.innerHTML = p
        ? `<h2 class="bd-h">🪑 ${esc(p.title)}</h2><div class="bd-plan">${p.svg}</div>`
        : `<h2 class="bd-h">🪑 Pladsplan</h2><p class="empty-s">Der er ingen pladsplan for denne uge. Lav den under 🪑 Pladser.</p>`;
    })
    .catch(() => (el.innerHTML = `<p class="empty-s">Pladsplanen kunne ikke hentes.</p>`));
}
WIDGETS.plads = { n: "🪑 Pladsplan", f: renderPladsBoard };
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-tvadd]");
  if (b) tvAdd(b.dataset.tvadd);
});

