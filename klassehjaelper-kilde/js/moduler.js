
/* ================= MODULER TIL "I TIMEN" =================
   Siden "I timen" er et dashboard af moduler, som læreren selv vælger, flytter og gør brede/smalle.
   Hvert modul har en tegnefunktion f(el, big) – big = vist stort på tavlen. */

const MOD_INFO = {
  timer: { i: "⏳", n: "Timer", d: "Nedtælling med trafiklys og lyd, når tiden er gået.", w: 5 },
  prog: { i: "📋", n: "Dagens program", d: "Punkterne for timen – sæt flueben undervejs.", w: 7 },
  speak: {
    i: "🙋",
    n: "Hvem tager ordet?",
    d: "Træk en tilfældig elev, og hold styr på fravær.",
    w: 7,
  },
  noise: { i: "🔊", n: "Lydniveau", d: "Måler lyden i klassen med mikrofonen.", w: 5 },
  news: {
    i: "📰",
    n: "Dagens nyheder",
    d: "De 5 øverste nyheder fra DR eller BBC – og 3 spørgsmål til dem.",
    w: 6,
  },
  bb: {
    i: "🤸",
    n: "Brain break",
    d: "En tilfældig leg eller Just Dance-video til en pause.",
    w: 6,
  },
  week: { i: "🗺️", n: "Denne uge i forløbet", d: "Ugens punkt fra dine forløbsplaner.", w: 6 },
  word: {
    i: "🇬🇧",
    n: "Word of the day",
    d: "Dagens engelske ord med oversættelse og eksempel.",
    w: 4,
  },
  weather: {
    i: "🌦️",
    n: "Vejret",
    d: "Vejret nu og i dag – skal der jakke på i frikvarteret?",
    w: 4,
  },
  duk: {
    i: "🧹",
    n: "Ugens dukse",
    d: "Dukse, der går på omgang hver uge, og deres opgaver.",
    w: 4,
  },
  skema: {
    i: "🗓️",
    n: "Skema",
    d: "Klassens skema fra Th. Langs' hjemmeside – eller dit eget.",
    w: 8,
  },
  quiz: {
    i: "🧠",
    n: "Quiz",
    d: "Nyheder, facts og sjove spørgsmål – sværhed efter klassetrin.",
    w: 6,
  },
  note: { i: "📌", n: "Huskeseddel", d: "Ugens fokus, regler eller en besked til klassen.", w: 4 },
  grp: { i: "👥", n: "Grupper", d: "De grupper, der gælder nu – fra Grupper, forløbet eller programpunktet.", w: 6 },
  aar: { i: "🎉", n: "Årshjul", d: "Nedtælling til klassens begivenheder og ferier – fx \"12 dage til lejrskole\".", w: 4 },
  fdig: { i: "✅", n: "Når du er færdig", d: "Ekstraopgaver i tre niveauer til dem, der bliver hurtigt færdige.", w: 6 },
};
// Ny bruger: kun fire moduler fremme. Resten ligger klar under "Vælg moduler".
const DEFAULT_DASH = [
  { t: "prog", w: 7 },
  { t: "timer", w: 5 },
  { t: "bb", w: 7 },
  { t: "duk", w: 5 },
];
const WIDTHS = [4, 5, 6, 7, 8, 12];
function dashCfg() {
  DB.dash = Object.assign(
    { mods: null, news: { src: "dr" }, bbKind: "alle", bbOwn: [], city: null },
    ownObj(DB.dash),
  );
  if (!Array.isArray(DB.dash.mods)) {
    DB.dash.mods = DEFAULT_DASH.map((m) => ({ ...m }));
    DB.dash.v2 = DB.dash.v3 = 1; // en ny bruger skal ikke have de ekstra moduler slået til
  }
  DB.dash.mods = DB.dash.mods.filter((m) => MOD_INFO[m.t]);
  if (!DB.dash.v2) {
    DB.dash.v2 = 1;
    ["duk", "skema"].forEach(
      (t) => DB.dash.mods.some((m) => m.t === t) || DB.dash.mods.push({ t, w: MOD_INFO[t].w }),
    );
  }
  if (!DB.dash.v3) {
    DB.dash.v3 = 1;
    if (!DB.dash.mods.some((m) => m.t === "quiz")) DB.dash.mods.push({ t: "quiz", w: 6 });
  }
  // alle moduler findes i listen; dem man ikke har valgt, er gemt væk (off)
  Object.keys(MOD_INFO).forEach(
    (t) =>
      DB.dash.mods.some((m) => m.t === t) || DB.dash.mods.push({ t, w: MOD_INFO[t].w, off: true }),
  );
  return DB.dash;
}
// Lille hjælper: overskrift, indhold og knapper i et vindue
function modModal(title, body, btns) {
  const m = openModal(
    `<h3>${title}</h3>${body}<div class="row" style="justify-content:flex-end;margin-top:12px">${btns
      .map(
        (b, i) =>
          `<button class="b ${b.primary ? "primary" : "ghost"}" data-mb="${i}">${b.t}</button>`,
      )
      .join("")}</div>`,
  );
  m.onclick = (e) => {
    const b = e.target.closest("[data-mb]");
    if (!b) return;
    const f = btns[+b.dataset.mb].f;
    if (f && f() === false) return;
    closeModal();
  };
}
const modId = (t) => "w" + t[0].toUpperCase() + t.slice(1);
let dashEdit = false;

function renderDash() {
  const D = dashCfg();
  const host = $("dash");
  host.classList.toggle("editing", dashEdit);
  const vis = D.mods.map((m, i) => [m, i]).filter(([m]) => !m.off);
  $("dashPick").innerHTML =
    `<span class="dp-lbl">Vælg moduler:</span>` +
    Object.keys(MOD_INFO)
      .map((t) => {
        const on = D.mods.some((m) => m.t === t && !m.off);
        return `<button class="dp-chip ${on ? "on" : ""}" data-dpick="${t}" title="${esc(MOD_INFO[t].d)}">${MOD_INFO[t].i} ${MOD_INFO[t].n}</button>`;
      })
      .join("") +
    `<button class="dp-chip dp-reset" data-dreset title="Vis kun de fire grundmoduler igen">↺ Enkel opsætning</button>`;
  host.innerHTML = vis
    .map(
      ([m, i]) => `<div class="card dmod ${m.h ? "fixh" : ""}" style="${m.h ? `height:${m.h}px` : ""}" data-mi="${i}">
        <span class="dm-grip" title="Træk for at flytte modulet" aria-hidden="true">⠿</span>
        <span class="dm-resize" title="Træk for at ændre størrelsen · dobbeltklik for at nulstille højden" aria-hidden="true"></span>
        <div class="dm-tools"><span class="dm-name">${MOD_INFO[m.t].i} ${MOD_INFO[m.t].n}</span>
          <button data-dm="left" title="Flyt en kolonne til venstre">◀</button>
          <button data-dm="right" title="Flyt en kolonne til højre">▶</button>
          <button data-dm="wide" title="Gør bredere/smallere">↔ ${m.w}/12</button>
          <button data-dm="del" title="Gem modulet væk" class="dm-x">✕</button></div>
        <div class="dm-body" id="${modId(m.t)}"></div></div>`,
    )
    .join("");
  if (!vis.length)
    host.innerHTML = `<div class="card empty-s" style="padding:40px;text-align:center">Vælg de moduler, du vil se, i linjen ovenfor.</div>`;
  vis.forEach(([m]) => WIDGETS[m.t].f($(modId(m.t)), false));
  dashMasonry();
  $("btnDashEdit").classList.toggle("on", dashEdit);
  $("btnDashEdit").textContent = dashEdit ? "✓ Færdig" : "↔ Størrelser";
}
// Fri placering: hvert modul har en kolonne (x, 0–11) og en ønsket lodret plads (y).
// Modulerne lægges i rækkefølge efter y og "falder" så højt op som muligt i deres kolonner,
// så der ikke opstår tomme huller. Moduler uden x får den kolonne, hvor de kan ligge højest.
const DASH_GAP = 16,
  DASH_NARROW = 700;
let dashOver = null, // midlertidig placering under træk: {mi, x, y}
  dashLast = [];
function dashNarrow() {
  return $("dash").clientWidth < DASH_NARROW;
}
function dashLayout() {
  const host = $("dash");
  if (!host || !host.classList.contains("free")) return [];
  const W = host.clientWidth;
  if (!W) return [];
  const narrow = W < DASH_NARROW,
    unit = (W - DASH_GAP * 11) / 12,
    M = dashCfg().mods;
  const its = [...host.querySelectorAll(":scope > .dmod")].map((c, k) => {
    const mi = +c.dataset.mi,
      m = M[mi],
      o = dashOver && dashOver.mi === mi ? dashOver : null;
    return {
      c, mi, k,
      w: narrow ? 12 : clamp(m.w || 6, 3, 12),
      x: o ? o.x : m.x,
      y: o ? o.y : m.y == null ? 1e7 + k : m.y,
    };
  });
  its.sort((a, b) => a.y - b.y || (a.x ?? 99) - (b.x ?? 99) || a.k - b.k);
  // hvert modul lægges på den højeste ledige plads i sine kolonner – også i et hul under et lavere modul
  const placed = [];
  const fits = (x, w, y, h) =>
    placed.every((p) => x + w <= p.x || p.x + p.w <= x || y + h + DASH_GAP <= p.y || p.y + p.h + DASH_GAP <= y);
  const lowest = (x, w, h) => {
    const ys = [0, ...placed.map((p) => p.y + p.h + DASH_GAP)].sort((a, b) => a - b);
    return ys.find((y) => fits(x, w, y, h));
  };
  its.forEach((it) => {
    it.c.style.width = it.w * unit + (it.w - 1) * DASH_GAP + "px";
    const h = it.c.offsetHeight;
    let x, y;
    if (narrow || it.x == null) {
      x = 0;
      y = lowest(0, it.w, h);
      if (!narrow)
        for (let i = 1; i <= 12 - it.w; i++) {
          const yy = lowest(i, it.w, h);
          if (yy < y) (x = i), (y = yy);
        }
    } else {
      x = clamp(it.x, 0, 12 - it.w);
      y = lowest(x, it.w, h);
    }
    it.c.style.left = x * (unit + DASH_GAP) + "px";
    it.c.style.top = y + "px";
    placed.push({ x, w: it.w, y, h });
    it.lx = x;
    it.ly = y;
  });
  const sky = placed.map((p) => p.y + p.h + DASH_GAP);
  host.style.height = Math.max(0, ...sky) - DASH_GAP + "px";
  dashLast = its;
  return its;
}
// gem den placering, man ser, så den ligger fast næste gang
function dashCommit() {
  const M = dashCfg().mods,
    narrow = dashNarrow();
  dashLast.forEach((it) => {
    const m = M[it.mi];
    if (!narrow) m.x = it.lx;
    m.y = it.ly;
  });
}
let dashRaf = 0;
function dashQueue() {
  if (dashRaf) return;
  // højden sættes i næste billede, så ResizeObserver ikke løber i ring (advarsel i Chrome)
  dashRaf = requestAnimationFrame(() => {
    dashRaf = 0;
    dashLayout();
  });
}
const dashRO = typeof ResizeObserver === "function" ? new ResizeObserver(dashQueue) : null;
function dashMasonry() {
  const host = $("dash");
  host.classList.add("free", "noanim");
  dashLayout();
  if (dashRO) {
    dashRO.observe(host);
    host.querySelectorAll(".dmod").forEach((c) => dashRO.observe(c));
  }
  requestAnimationFrame(() => requestAnimationFrame(() => host.classList.remove("noanim")));
}
addEventListener("resize", dashQueue);
// moduler, der tegnes igen hver gang noget ændrer sig (resten tegnes kun, når siden vises)
function dashRerenderLive() {
  ["prog", "speak", "noise", "timer", "grp"].forEach(
    (t) => $(modId(t)) && WIDGETS[t].f($(modId(t)), false),
  );
}
document.addEventListener("click", async (e) => {
  if (e.target.closest("[data-dreset]")) {
    if (!(await confirmBox("Vis kun de fire grundmoduler: Dagens program, Timer, Brain break og Ugens dukse? Indholdet i de andre moduler bliver gemt.", "Enkel opsætning")))
      return;
    checkpoint();
    const D = dashCfg();
    D.mods = DEFAULT_DASH.map((m) => ({ ...m }));
    dashCfg();
    save();
    return renderDash();
  }
  const p = e.target.closest("[data-dpick]");
  if (p) {
    const D = dashCfg();
    const m = D.mods.find((x) => x.t === p.dataset.dpick);
    checkpoint();
    m.off = !m.off;
    // et modul, der vælges, kommer frem bagerst blandt de synlige
    if (!m.off) {
      D.mods.splice(D.mods.indexOf(m), 1);
      D.mods.push(m);
      m.x = null;
      m.y = 1e9; // nederst, i den kolonne hvor der er bedst plads
    }
    save();
    renderDash();
    if (!m.off) {
      const el = $(modId(m.t));
      if (el) el.closest(".dmod").scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    return;
  }
  const b = e.target.closest("[data-dm]");
  if (!b) return;
  const D = dashCfg();
  const i = +b.closest("[data-mi]").dataset.mi;
  const m = D.mods[i];
  checkpoint();
  if (b.dataset.dm === "left" || b.dataset.dm === "right") {
    dashCommit();
    m.x = clamp((m.x || 0) + (b.dataset.dm === "left" ? -1 : 1), 0, 12 - m.w);
  }
  if (b.dataset.dm === "wide") m.w = WIDTHS[(WIDTHS.indexOf(m.w) + 1) % WIDTHS.length];
  if (b.dataset.dm === "del") m.off = true;
  save();
  renderDash();
});
/* træk og slip med mus eller finger: tag fat i håndtaget ⠿ eller i modulets overskrift.
   Modulet kan lægges i en hvilken som helst kolonne; de andre flytter sig til side, mens man trækker.
   Bygget med pointer-hændelser, så det også virker på en interaktiv tavle. */
let dashDrag = null;
$("dash").addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return;
  const h = e.target.closest(".dm-grip, .dmod .wh h3, .dm-tools .dm-name");
  const card = h && h.closest(".dmod");
  if (!card) return;
  e.preventDefault();
  dashDrag = { card, mi: +card.dataset.mi, x0: e.clientX, y0: e.clientY, on: false, ghost: null };
});
document.addEventListener("pointermove", (e) => {
  const D = dashDrag;
  if (!D) return;
  if (!D.on) {
    if (Math.hypot(e.clientX - D.x0, e.clientY - D.y0) < 6) return;
    D.on = true;
    // det, man ser nu, bliver udgangspunktet for alle moduler
    D.undo = JSON.stringify(dashCfg().mods);
    dashCommit();
    const r = D.card.getBoundingClientRect();
    D.dx = D.x0 - r.left;
    D.dy = D.y0 - r.top;
    D.ghost = D.card.cloneNode(true);
    D.ghost.querySelectorAll("[id]").forEach((x) => x.removeAttribute("id"));
    D.ghost.className = "card dmod dm-ghost";
    D.ghost.style.cssText = `width:${r.width}px;height:${Math.min(r.height, 260)}px`;
    document.body.appendChild(D.ghost);
    D.card.classList.add("dragging");
    document.body.classList.add("dm-dragging");
    if (typeof tvOn === "function" && tvOn()) tvDropZone(true);
  }
  D.ghost.style.transform = `translate(${e.clientX - D.dx}px, ${e.clientY - D.dy}px) rotate(1.5deg)`;
  // over feltet "Til tavlen": modulerne bliver, hvor de er
  const overTv = typeof tvOverDrop === "function" && tvOverDrop(e.clientX, e.clientY);
  D.ghost.classList.toggle("to-tv", overTv);
  if (overTv) {
    if (dashOver) {
      dashOver = null;
      D.o = null;
      dashLayout();
    }
    D.toTv = true;
    return;
  }
  D.toTv = false;
  const host = $("dash"),
    hr = host.getBoundingClientRect(),
    unit = (hr.width - DASH_GAP * 11) / 12,
    w = dashNarrow() ? 12 : dashCfg().mods[D.mi].w;
  const x = clamp(Math.round((e.clientX - D.dx - hr.left) / (unit + DASH_GAP)), 0, 12 - w);
  // slipper man på den øverste halvdel af et modul i de samme kolonner, tager man dets plads
  const gy = e.clientY - D.dy - hr.top,
    narrow = dashNarrow(),
    M = dashCfg().mods;
  let y = gy - 1;
  host.querySelectorAll(":scope > .dmod").forEach((c) => {
    const mi = +c.dataset.mi,
      m = M[mi];
    if (mi === D.mi || m.y == null) return;
    const ox = narrow ? 0 : m.x,
      ow = narrow ? 12 : m.w;
    if (ox + ow <= x || x + w <= ox) return;
    if (gy < m.y + c.offsetHeight / 2) y = Math.min(y, m.y - 1);
  });
  if (!D.o || D.o.x !== x || Math.abs(D.o.y - y) > 12) {
    D.o = dashOver = { mi: D.mi, x, y };
    dashLayout();
  }
  // rul siden, når man trækker mod kanten
  if (e.clientY < 60) window.scrollBy(0, -14);
  if (e.clientY > innerHeight - 60) window.scrollBy(0, 14);
});
function dashDragEnd(e) {
  const D = dashDrag;
  dashDrag = null;
  if (!D || !D.on) return;
  if (D.ghost) D.ghost.remove();
  document.body.classList.remove("dm-dragging");
  D.card.classList.remove("dragging");
  if (typeof tvDropZone === "function") tvDropZone(false);
  if (D.toTv) {
    dashOver = null;
    dashLayout();
    return tvAdd(dashCfg().mods[D.mi].t);
  }
  const cancel = e && e.type === "pointercancel";
  if (!cancel && dashOver) {
    dashLayout();
    const M = dashCfg().mods,
      now = JSON.stringify(M);
    // fortryd skal kunne hente placeringen fra før trækket
    dashCfg().mods = JSON.parse(D.undo);
    checkpoint();
    dashCfg().mods = JSON.parse(now);
    dashCommit();
    save();
  }
  dashOver = null;
  dashLayout();
}
document.addEventListener("pointerup", dashDragEnd);
/* størrelse: træk i hjørnet nederst til højre – bredden følger sidens 12 kolonner */
let dashRs = null;
$("dash").addEventListener("pointerdown", (e) => {
  const h = e.target.closest(".dm-resize");
  if (!h || e.button !== 0) return;
  e.preventDefault();
  e.stopPropagation();
  const card = h.closest(".dmod");
  const host = $("dash").getBoundingClientRect();
  const r = card.getBoundingClientRect();
  dashRs = {
    card,
    mi: +card.dataset.mi,
    left: r.left,
    top: r.top,
    h0: r.height,
    y0: e.clientY,
    unit: (host.width - DASH_GAP * 11) / 12,
    gap: DASH_GAP,
    moved: false,
    w0: dashCfg().mods[+card.dataset.mi].w,
  };
  document.body.classList.add("dm-resizing");
});
document.addEventListener("pointermove", (e) => {
  const R = dashRs;
  if (!R) return;
  const span = clamp(Math.round((e.clientX - R.left + R.gap) / (R.unit + R.gap)), 3, 12);
  if (span !== R.span) {
    R.span = span;
    dashCfg().mods[R.mi].w = span;
    dashLayout();
  }
  if (Math.abs(e.clientY - R.y0) > 8 || R.moved) {
    R.moved = true;
    R.hh = Math.max(140, Math.round(e.clientY - R.top));
    R.card.style.height = R.hh + "px";
    R.card.classList.add("fixh");
  }
  R.card.dataset.size = span + "/12";
});
document.addEventListener("pointerup", () => {
  const R = dashRs;
  if (!R) return;
  dashRs = null;
  document.body.classList.remove("dm-resizing");
  delete R.card.dataset.size;
  const m = dashCfg().mods[R.mi];
  m.w = R.w0;
  checkpoint();
  if (R.span) m.w = R.span;
  if (R.moved) m.h = R.hh;
  save();
  renderDash();
});
$("dash").addEventListener("dblclick", (e) => {
  const h = e.target.closest(".dm-resize");
  if (!h) return;
  const m = dashCfg().mods[+h.closest(".dmod").dataset.mi];
  checkpoint();
  delete m.h;
  save();
  renderDash();
});
document.addEventListener("pointercancel", dashDragEnd);
$("btnDashEdit").onclick = () => {
  dashEdit = !dashEdit;
  renderDash();
};
const modHead = (t, extra = "") =>
  `<div class="wh"><h3>${MOD_INFO[t].i} ${MOD_INFO[t].n}</h3>${extra}<button class="icon-btn sm" data-board="${t}" title="Vis stort på tavlen">⛶</button></div>`;

/* ---------- 📰 Nyheder ---------- */
const NEWS_SRC = {
  dr: { n: "DR – seneste nyt", u: "https://www.dr.dk/nyheder/service/feeds/senestenyt" },
  drall: { n: "DR – alle nyheder", u: "https://www.dr.dk/nyheder/service/feeds/allenyheder" },
  drind: { n: "DR – indland", u: "https://www.dr.dk/nyheder/service/feeds/indland" },
  drkul: { n: "DR – kultur", u: "https://www.dr.dk/nyheder/service/feeds/kultur" },
  drsport: { n: "DR – sporten", u: "https://www.dr.dk/nyheder/service/feeds/sporten" },
  bbc: { n: "BBC News – top stories (engelsk)", u: "https://feeds.bbci.co.uk/news/rss.xml" },
  bbcw: { n: "BBC News – world (engelsk)", u: "https://feeds.bbci.co.uk/news/world/rss.xml" },
};
const NEWS = { busy: false, err: "", items: null, at: 0, src: "" };
const newsUrl = () => {
  const s = dashCfg().news;
  // egne RSS-adresser kan ikke længere hentes (de gik gennem fremmede mellemled) – så bruges DR
  return NEWS_SRC[s.src] ? NEWS_SRC[s.src].u : NEWS_SRC.dr.u;
};
async function fetchWithTimeout(u, ms = 9000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(u, { signal: ac.signal, cache: "no-store" });
    if (!r.ok) throw new Error(r.status);
    return await r.text();
  } finally {
    clearTimeout(t);
  }
}
// Nyhederne fra DR og BBC hentes af en lille GitHub Action på Klassehjælpers egen GitHub-side
// (grenen "nyheder") – så går ingen forespørgsler gennem fremmede mellemled.
const NEWS_GH = "https://raw.githubusercontent.com/luketheduke94/pladsplan/nyheder/";
async function fetchFeed(u) {
  const key = Object.keys(NEWS_SRC).find((k) => NEWS_SRC[k].u === u && k !== "own");
  if (key) {
    try {
      const j = safeParse(await fetchWithTimeout(NEWS_GH + key + ".json"));
      if (j && Array.isArray(j.items) && j.items.length) return j.items;
    } catch (e) {}
  }
  // hvis GitHub ikke svarer: prøv direkte (virker kun, hvis nyhedssiden tillader det)
  const t = await fetchWithTimeout(u);
  if (/<(rss|feed|rdf)/i.test(t)) return parseFeed(t);
  throw new Error("ikke et feed");
}
function parseFeed(xml) {
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  return [...doc.querySelectorAll("item, entry")].map((it) => {
    const g = (s) => (it.querySelector(s) ? it.querySelector(s).textContent.trim() : "");
    const link = it.querySelector("link");
    return {
      t: g("title"),
      l: (link && (link.getAttribute("href") || link.textContent.trim())) || "",
      d: g("pubDate") || g("updated") || g("published"),
      s: g("description") || g("summary"),
    };
  });
}
// Tekst fra et nyhedsfeed: læses som ren tekst uden at billeder eller kode i feedet bliver hentet eller kørt
const plain = (h) => new DOMParser().parseFromString(String(h || ""), "text/html").body.textContent.replace(/\s+/g, " ").trim();
function ago(d) {
  const t = Date.parse(d);
  if (!t) return "";
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return "lige nu";
  if (m < 60) return `for ${m} min. siden`;
  if (m < 60 * 24) return `for ${Math.round(m / 60)} t. siden`;
  return new Date(t).toLocaleDateString("da-DK", { day: "numeric", month: "short" });
}
async function newsLoad(force) {
  const u = newsUrl();
  if (!u || NEWS.busy) return;
  const cache = DB.newsCache && DB.newsCache.u === u ? DB.newsCache : null;
  if (!force && cache && Date.now() - cache.at < 20 * 60000) {
    Object.assign(NEWS, { items: cache.items, at: cache.at, src: u, err: "" });
    return newsPaint();
  }
  if (cache) Object.assign(NEWS, { items: cache.items, at: cache.at, src: u });
  NEWS.busy = true;
  NEWS.err = "";
  newsPaint();
  try {
    const items = (await fetchFeed(u)).filter((x) => x.t).slice(0, 5);
    if (!items.length) throw new Error("tom");
    Object.assign(NEWS, { items, at: Date.now(), src: u });
    DB.newsCache = { u, at: NEWS.at, items };
    save();
  } catch (e) {
    NEWS.err =
      navigator.onLine === false
        ? "Computeren er ikke på nettet."
        : "Nyhederne kunne ikke hentes lige nu.";
  }
  NEWS.busy = false;
  newsPaint();
}
function newsList(big) {
  if (!NEWS.items || NEWS.src !== newsUrl()) return "";
  return `<ol class="news ${big ? "big" : ""}">${NEWS.items
    .map(
      (
        x,
        i,
      ) => `<li><span class="nn">${i + 1}</span><div><a href="${safeUrl(x.l)}" target="_blank" rel="noopener">${esc(x.t)}</a>
      ${!big && x.s ? `<p>${esc(plain(x.s).slice(0, 150))}${plain(x.s).length > 150 ? " …" : ""}</p>` : ""}
      <small>${esc(ago(x.d))}</small></div></li>`,
    )
    .join("")}</ol>`;
}
function newsPaint() {
  qa(".news-host").forEach((h) => {
    const big = h.classList.contains("big");
    let s = newsList(big);
    if (NEWS.busy && !s)
      s = `<div class="center muted" style="padding:24px"><div class="spinner"></div>Henter nyheder …</div>`;
    if (NEWS.err)
      s += `<div class="warnbox small">${NEWS.err} <a href="${safeUrl((NEWS_SRC[dashCfg().news.src] || {}).u ? "https://www.dr.dk/nyheder" : newsUrl())}" target="_blank" rel="noopener">Åbn nyhedssiden</a></div>`;
    h.innerHTML = s;
  });
  document
    .querySelectorAll(".news-at")
    .forEach(
      (e) =>
        (e.textContent = NEWS.busy
          ? "Henter …"
          : NEWS.at
            ? "Hentet " + ago(new Date(NEWS.at).toISOString())
            : ""),
    );
}
function renderNews(el, big) {
  const s = dashCfg().news;
  let h = big
    ? ""
    : modHead(
        "news",
        `<button class="icon-btn sm" data-news="reload" title="Hent igen">↻</button>`,
      );
  if (!big)
    h += `<div class="row small" style="margin-bottom:8px"><select data-newssrc>${Object.entries(
      NEWS_SRC,
    )
      .map(([k, v]) => `<option value="${k}" ${s.src === k ? "selected" : ""}>${v.n}</option>`)
      .join("")}</select>

      <span class="sp"></span><span class="news-at muted"></span></div>`;
  h += `<div class="news-host ${big ? "big" : ""}"></div><div class="nq-host ${big ? "big" : ""}"></div>`;
  el.innerHTML = h;
  newsPaint();
  nqPaint();
  newsLoad(false);
}
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-news=reload]")) newsLoad(true);
});
document.addEventListener("change", (e) => {
  const s = e.target.closest("[data-newssrc]");
  const o = e.target.closest("[data-newsown]");
  if (!s && !o) return;
  const N = dashCfg().news;
  if (s) N.src = s.value;
  if (o) N.own = o.value.trim();
  save();
  NEWS.items = null;
  renderDash();
});
setInterval(() => document.querySelector(".news-host") && newsLoad(false), 10 * 60000);

/* 3 spørgsmål til dagens nyheder (hvilket ord mangler i overskriften?) */
const NQ = { qs: null, i: 0, pick: null, score: 0 };
function nqStart() {
  const qs = shuffle(quizNewsQuestions()).slice(0, 3);
  if (!qs.length) return toast("Hent nyhederne først – så kan der laves spørgsmål til dem.", "warn");
  NQ.qs = qs.map((q) => ({ q: q[2], a: q[3][0], o: shuffle(q[3].slice()), x: q[4] }));
  Object.assign(NQ, { i: 0, pick: null, score: 0 });
}
function nqHtml() {
  if (!NQ.qs)
    return `<button class="b soft sm nq-go" data-nq="start">🧠 3 spørgsmål til nyhederne</button>`;
  if (NQ.i >= NQ.qs.length)
    return `<div class="nq nq-done"><b>🎉 ${NQ.score} af ${NQ.qs.length} rigtige</b><span class="sp"></span><button class="b ghost sm" data-nq="start">Nye spørgsmål</button><button class="b ghost sm" data-nq="close">Luk</button></div>`;
  const q = NQ.qs[NQ.i],
    done = NQ.pick != null;
  return `<div class="nq"><div class="nq-h"><span>Spørgsmål ${NQ.i + 1} af ${NQ.qs.length}</span><button class="icon-btn sm" data-nq="close" title="Luk">✕</button></div>
    <p class="nq-q">${esc(q.q)}</p>
    <div class="nq-opts">${q.o
      .map(
        (o, j) =>
          `<button class="nq-o ${done ? (o === q.a ? "ok" : j === NQ.pick ? "bad" : "") : ""}" data-nq="o" data-j="${j}" ${done ? "disabled" : ""}>${done && o === q.a ? "✓ " : done && j === NQ.pick ? "✗ " : ""}${esc(o)}</button>`,
      )
      .join("")}</div>
    ${done ? `<div class="row"><small class="muted">${esc(q.x)}</small><span class="sp"></span><button class="b primary sm" data-nq="next">Næste →</button></div>` : ""}</div>`;
}
function nqPaint() {
  qa(".nq-host").forEach((h) => (h.innerHTML = nqHtml()));
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-nq]");
  if (!b) return;
  const a = b.dataset.nq;
  if (a === "start") nqStart();
  if (a === "close") NQ.qs = null;
  if (a === "next") (NQ.i++, (NQ.pick = null));
  if (a === "o" && NQ.pick == null) {
    NQ.pick = +b.dataset.j;
    const q = NQ.qs[NQ.i];
    if (q.o[NQ.pick] === q.a) NQ.score++;
  }
  nqPaint();
});

/* ---------- 🤸 Brain break ---------- */
const YT = (id) => "https://www.youtube.com/watch?v=" + id;
const YTS = (q) => "https://www.youtube.com/results?search_query=" + encodeURIComponent(q);
const BRAIN_BREAKS = [
  {
    n: "Høj som et hus",
    k: "leg",
    min: 3,
    how: [
      "Høj som et hus – stræk armene så højt op, du kan",
      "Lille som en mus – sid helt sammenkrøbet i hug",
      "Bred som en vej – spred ben og arme ud til siden",
      "Smal som en streg – stå ret med armene ned langs siden",
      "Flad som en pandekage – læg dig på maven",
      "Rund som en kugle – rul dig sammen på ryggen",
    ],
    vary: "Skift rækkefølge og tempo · lukkede øjne · gør det modsatte · en makker styrer · med musik",
    links: [
      ["Musik: Plié no. 1 (ballet)", YT("RqB9VDgXTro")],
      ["Musik: Christopher – Told You So", YT("XfrIwdTE_IM")],
    ],
  },
  {
    n: "Stoleleg",
    k: "leg",
    min: 3,
    how: [
      "Alle stiller sig ved deres stol",
      "Aftal fem positioner omkring stolen med numrene 1–5",
      "Læreren råber et tal – alle skifter til den position",
      "Giv hver position en bevægelse, fx med jul, sommer, ordklasser eller matematik som tema",
    ],
    vary: "Sig tallet, mens eleverne laver bevægelsen · sæt tempoet op",
  },
  {
    n: "Katzofant",
    k: "leg",
    min: 3,
    how: [
      "Vis første dias og aftal en bevægelse og en lyd til hvert dyr",
      "Klik hurtigt gennem diasene – eleverne laver dyrets bevægelse og lyd",
    ],
    links: [
      [
        "Diasshowet med dyrene",
        "https://docs.google.com/presentation/d/15_mAWow7gU8RdscmcycsBd4GP8W_JiHN-T9-Sa3czYA/edit",
      ],
    ],
  },
  {
    n: "Bobslæde",
    k: "leg",
    min: 4,
    how: [
      "Eleverne stiller sig i 'slæder' på 4–5, med hænderne på skuldrene af den foran",
      "Change – den forreste løber om bagerst",
      "Switch – nr. 2 og nr. 4 bytter plads",
      "Rotate – slæden vender og kører den anden vej",
      "Bytte-bytte-bobslæde – alle finder en ny slæde",
    ],
    vary: "Ude eller i en sal kan man vælge et hurtigere nummer",
    links: [
      ["Musik: Cool Runnings – 'Jamaica we have a bobsled'", YT("rr6z3ZBBRjE")],
      [
        "Beskrivelse hos Skoleidræt",
        "https://skoleidraet.dk/bevaegelse-hele-skoledagen/projekter/bevaegelse-i-undervisningen/%C3%B8velsesdatabase/brain-breaks/%C3%B8velser/bobslaeden/",
      ],
    ],
  },
  {
    n: "Hansen til Jensen",
    k: "leg",
    min: 3,
    how: [
      "Eleverne går sammen to og to",
      "Læreren siger to kropsdele, som skal røre hinanden, fx fod mod knæ",
      "Det kan være ens eller forskellige kropsdele – eller et antal i gulvet, fx to fødder og én hånd",
      "Når læreren siger 'Hansen til Jensen', finder alle en ny makker",
    ],
    links: [["Legen hos DGI", "https://www.dgi.dk/leg-bevaegelse-0-6-aar/oevelser/11178"]],
  },
  {
    n: "Tænk på tre",
    k: "leg",
    min: 3,
    how: [
      "Vælg tre elever og giv dem numrene 1, 2 og 3",
      "Alle andre løber rundt om nr. 1, kravler under nr. 2 og hopper over nr. 3",
    ],
    vary: "Først uden regler · derefter ingen berøring og ingen stemmer – kun kropssprog",
  },
  {
    n: "1-2-3",
    k: "leg",
    min: 2,
    how: [
      "Gå sammen to og to og tæl til tre på skift: 1 – 2 – 3 – 1 – 2 – 3 …",
      "Skift tallene ud med bevægelser ét ad gangen, fx klap, piruette og hop",
    ],
    vary: "Gør bevægelserne større for mere puls: klap i gulvet, store piruetter, højt hop",
  },
  {
    n: "Rør ved én, som …",
    k: "leg",
    min: 3,
    how: [
      "Læreren siger: 'Rør ved én, som …' – har rødt hår, har en lillesøster, har været i udlandet i sommerferien, har en god fantasi …",
      "Eleverne finder en, det passer på, og rører (pænt) ved dem",
    ],
    vary: "Skift måden at komme frem på: kravle, dreje, bakke, slowmotion, målerlarve · skift hvor man rører",
  },
  {
    n: "Jens Hansen-leg",
    k: "leg",
    min: 4,
    how: [
      "Hver elev får et kort med et dyr – billedet vender nedad",
      "Mens sangen spiller, bytter eleverne kort med hinanden",
      "Stop! 1-2-3 – vend! Alle siger deres dyrs lyd og finder dem med samme dyr",
      "Når gruppen er samlet, sætter de sig ned",
    ],
    links: [
      ["Sangen: Jens Hansen", YT("7kpHl_kFFQs")],
      [
        "Dyrekort til udklip",
        "https://docs.google.com/document/d/1h7HsHWTkh7gyTYRo0mzuJvF7QVwUEZbZ74gswjSQrcg/edit",
      ],
    ],
  },
  {
    n: "To skridt til højre",
    k: "leg",
    min: 3,
    how: [
      "Syng og lav bevægelserne: to skridt til højre, to til venstre, arme bøj og stræk, klap-klap-klap",
      "Op på tæerne, ned i knæene, knæ og mave, bryst og pande, klap-klap-klap",
    ],
    vary: "Hurtigt tempo · gør det modsatte af det, man synger · to og to med front mod hinanden, hvor den ene gør det modsatte",
  },
  {
    n: "Gruppejonglering",
    k: "leg",
    min: 4,
    how: [
      "Stå i en rundkreds og kast en bold rundt, så alle får den én gang – husk rækkefølgen",
      "Gentag samme rækkefølge hurtigere, og sæt flere bolde i spil",
    ],
    links: [
      [
        "Vejledning (PDF)",
        "https://xn--trivselogbevgelse-2rb.dk/wp-content/uploads/2016/01/Gruppe-jonglering.pdf",
      ],
    ],
  },
  {
    n: "Følg mig-dans",
    k: "leg",
    min: 4,
    how: [
      "Gå sammen to og to: den ene kan se læreren, den anden står med ryggen til",
      "Musikken starter – den, der kan se læreren, efterligner læreren, og makkeren efterligner sin makker",
      "Byt roller",
    ],
    links: [["Musik: Circle of Life", YT("GibiNy4d4gc")]],
  },
  {
    n: "Kort-kaos",
    k: "leg",
    min: 5,
    how: [
      "Du skal bruge et eller flere sæt spillekort",
      "Bestem en opgave til hver kulør – den kan være fysisk eller faglig",
      "Vis hver elev et kort; de løser opgaven og kommer tilbage efter et nyt",
    ],
  },
  {
    n: "Lucky number 7",
    k: "leg",
    min: 5,
    how: [
      "Stil jer i to rundkredse over for hinanden to og to, med saksegreb og samme retning",
      "4 skridt frem – saks – 4 skridt baglæns (to gange)",
      "Klap din makker i hænderne; yderkredsen rykker én til venstre og klapper igen",
      "Den 7. person er 'lucky number 7' – vis overdreven glæde og dans 16 takter sammen",
    ],
    vary: "Lettere udgave: 8 takter frem – saks – 8 takter tilbage",
  },
];
const JUST_DANCE = [
  "Happy – Pharrell Williams",
  "Can't Stop the Feeling – Justin Timberlake",
  "Waka Waka – Shakira",
  "Uptown Funk – Mark Ronson",
  "Macarena",
  "Gangnam Style – PSY",
  "Shake It Off – Taylor Swift",
  "Rasputin – Boney M",
  "Ghostbusters",
  "Daddy Cool – Boney M",
  "Y.M.C.A.",
  "Cotton Eye Joe",
  "Chiwawa",
  "Watch Me (Whip/Nae Nae)",
  "Old Town Road – Lil Nas X",
  "Dance Monkey – Tones and I",
  "Bailando – Enrique Iglesias",
  "Sorry – Justin Bieber",
].map((s) => ({
  n: "Just Dance: " + s,
  k: "dans",
  min: 4,
  how: [
    "Sæt videoen på tavlen, og dans med figuren på skærmen",
    "Tip: lad eleverne stå i rækker, så alle kan se",
  ],
  links: [["▶ Find den på YouTube", YTS("Just Dance " + s.split(" – ")[0])]],
}));
// 🎄 Bevægelsesjulekalender: i december kan man kun få dagens og de tidligere låger
const JULE_BB = [
  {
    d: 1,
    n: "The Grinch",
    kat: "Tillid og samarbejde · Puls og styrke",
    min: 10,
    sted: "Klasselokalet, gangen eller hallen",
    rek: "Ingen",
    how: [
      "Grupper á 4: én er julen, én er Grinchen og to er hvemmere, der passer på julen",
      "Julen og de to hvemmere holder i hånd i en lille rundkreds",
      "Grinchen står uden for kredsen og prøver at røre julen – hvemmerne drejer rundt for at beskytte den",
      "Når Grinchen rører julen, bytter I roller",
    ],
    vary: "Større grupper med flere hvemmere",
  },
  {
    d: 2,
    n: "Frosne hænder",
    kat: "Koncentration og opmærksomhed",
    min: 10,
    sted: "Klasselokalet",
    rek: "Papirkugler",
    how: [
      "To elever står over for hinanden ved hver sin ende af et bord med hænderne fladt på bordet",
      "Hænderne er frosset fast og må ikke flyttes – en papirkugle lægges midt på bordet",
      "Læreren tæller ned: \"3–2–1 FROST!\"",
      "Få kuglen ud over makkerens bordkant ved at puste eller bruge hoved og overkrop – ikke skubbe til bordet",
      "Når kuglen ryger ud, starter I selv en ny runde",
    ],
    vary: "Flere papirkugler · spil på hold · lav en turnering",
  },
  {
    d: 3,
    n: "Guirlande (sten-saks-papir)",
    kat: "Tillid og samarbejde",
    min: 8,
    sted: "Klasselokalet, gangen eller hallen",
    rek: "Ingen",
    how: [
      "Alle finder en makker og spiller sten-saks-papir",
      "Vinderen tager taberen under armen – nu er I en guirlande",
      "Guirlanden finder en anden guirlande og dyster igen; vinderne samler taberne op",
      "Til sidst er der én lang guirlande, der har vundet",
    ],
    vary: "Roligere: hold fast med pege- og tommelfinger i stedet for armkrog · start forfra, når en guirlande er 5",
  },
];
// 💃 julesange som Just Dance – kun i december
const JULE_DANS = [
  "All I Want for Christmas Is You – Mariah Carey",
  "Jingle Bells",
  "Last Christmas – Wham!",
  "Rockin' Around the Christmas Tree",
  "Jingle Bell Rock",
  "Santa Claus Is Comin' to Town",
  "Feliz Navidad",
  "Run Rudolph Run",
  "Let It Go – Frozen",
  "Rudolph the Red-Nosed Reindeer",
].map((s) => ({
  n: "Just Dance: " + s,
  k: "dans",
  min: 4,
  how: [
    "Sæt videoen på tavlen, og dans med figuren på skærmen",
    "Tip: lad eleverne stå i rækker, så alle kan se",
  ],
  links: [["▶ Find den på YouTube", YTS("Just Dance " + s.split(" – ")[0] + " christmas")]],
}));
// hvilken låge er vi nået til? (0 = ikke december)
function juleDag() {
  const t = new Date();
  return t.getMonth() === 11 ? t.getDate() : 0;
}
function juleListe() {
  const dag = juleDag();
  return [...JULE_BB, ...dashCfg().bbOwn.filter((x) => x.jul).map((x) => ({ ...x, d: x.jul, k: "egen" }))]
    .filter((x) => x.d <= dag)
    .sort((a, b) => a.d - b.d);
}
const bbAll = () => [
  ...BRAIN_BREAKS,
  ...JUST_DANCE,
  ...dashCfg().bbOwn.map((x) => ({ ...x, k: "egen" })),
];
let bbCur = null;
function bbPick(first) {
  if (juleDag()) {
    // i december: kun julekalenderens låger (dagens og de tidligere) og julesange
    const kind = dashCfg().bbJul || "alle",
      L = juleListe();
    let pool;
    if (kind === "dans") pool = JULE_DANS;
    else if (first && L.some((x) => x.d === juleDag())) pool = L.filter((x) => x.d === juleDag());
    else if (kind === "lege" || !L.length) pool = L;
    else pool = Math.random() < 0.6 ? L : JULE_DANS;
    if (pool.length > 1 && bbCur) pool = pool.filter((x) => x.n !== bbCur.n);
    bbCur = pool[Math.floor(Math.random() * pool.length)] || null;
    return;
  }
  const kind = dashCfg().bbKind;
  let L = bbAll().filter((x) => kind === "alle" || x.k === kind);
  if (kind === "alle") {
    // halvt lege, halvt dans, så Just Dance ikke drukner legene
    const pool =
      Math.random() < 0.6 ? L.filter((x) => x.k !== "dans") : L.filter((x) => x.k === "dans");
    if (pool.length) L = pool;
  }
  if (L.length > 1 && bbCur) L = L.filter((x) => x.n !== bbCur.n);
  bbCur = L[Math.floor(Math.random() * L.length)] || null;
}
function renderBB(el, big) {
  const D = dashCfg();
  const jul = juleDag();
  if (!bbCur || (jul && !juleListe().some((x) => x.n === bbCur.n) && !JULE_DANS.some((x) => x.n === bbCur.n))) bbPick(true);
  const b = bbCur;
  let h = big ? "" : modHead("bb");
  if (jul) {
    if (!big)
      h += `<div class="seg mini" style="margin-bottom:8px">${[
        ["alle", "🎄 Alle"],
        ["lege", "🤸 Julekalender"],
        ["dans", "💃 Julesange"],
      ]
        .map(([k, n]) => `<button data-bbjul="${k}" class="${(D.bbJul || "alle") === k ? "on" : ""}">${n}</button>`)
        .join("")}</div>`;
    h += `<p class="bb-jul">${b && b.k === "dans" ? "💃 Julesang – Just Dance" : `🎄 Bevægelsesjulekalender · ${b ? `låge ${b.d}${b.d === jul ? " – dagens låge" : ""}` : "ingen låger endnu"}`}</p>`;
  }
  else if (!big)
    h += `<div class="seg mini" style="margin-bottom:8px">${[
      ["alle", "Alle"],
      ["leg", "🤸 Lege"],
      ["dans", "💃 Just Dance"],
      ["egen", "⭐ Mine egne"],
    ]
      .map(
        ([k, n]) =>
          `<button data-bbkind="${k}" class="${D.bbKind === k ? "on" : ""}">${n}</button>`,
      )
      .join("")}</div>`;
  if (!b && jul)
    h += `<p class="empty-s">Dagens låge er ikke lagt ind endnu. <a href="#" data-bb="own">Tilføj den</a>.</p>`;
  else if (!b)
    h += `<p class="empty-s">Ingen brain breaks i denne gruppe endnu. <a href="#" data-bb="own">Tilføj din egen</a>.</p>`;
  else
    h += `<div class="bb ${big ? "big" : ""}"><div class="bb-top"><span class="bb-ico">${b.k === "dans" ? "💃" : b.k === "egen" ? "⭐" : "🤸"}</span><h4>${esc(b.n)}</h4><span class="chip">ca. ${b.min || 3} min.</span></div>
      ${b.kat || b.sted || b.rek ? `<p class="bb-meta">${[b.kat && "🏷 " + b.kat, b.sted && "📍 " + b.sted, b.rek && "🎒 " + b.rek].filter(Boolean).map(esc).join(" · ")}</p>` : ""}
      <ol>${(b.how || []).map((x) => `<li>${esc(x)}</li>`).join("")}</ol>
      ${b.vary ? `<p class="bb-vary"><b>Variationer:</b> ${esc(b.vary)}</p>` : ""}
      ${(b.links || []).length ? `<div class="row">${b.links.map(([n, u]) => `<a class="b soft sm" href="${safeUrl(u)}" target="_blank" rel="noopener">${esc(n)}</a>`).join("")}</div>` : ""}</div>`;
  h += `<div class="row center" style="margin-top:12px"><button class="b fun ${big ? "big" : ""}" data-bb="new">🎲 ${jul ? (b && b.k === "dans" ? "En anden julesang" : "En anden låge") : "Ny brain break"}</button>
    ${jul && b && (b.k === "dans" || b.d !== jul) && juleListe().some((x) => x.d === jul) ? `<button class="b soft" data-bb="today">🎄 Dagens låge</button>` : ""}
    ${b ? `<button class="b soft" data-bb="timer" title="Sæt timeren til legen">⏳ ${b.min || 3} min.</button>` : ""}
    ${!big ? `<span class="sp"></span><button class="chip-btn" data-bb="own">➕ Egen</button>` : ""}</div>`;
  el.innerHTML = h;
}
function bbRedraw() {
  document.querySelectorAll("#wBb").forEach((e) => renderBB(e, false));
  if (boardOpen() && bdShow.includes("bb")) renderBoard();
}
function bbOwnModal() {
  modModal(
    "Egen brain break",
    `<label class="field"><span>Navn</span><input id="bbN" placeholder="fx Kongens efterfølger" style="width:100%"></label>
     <label class="field"><span>Sådan gør I (én linje pr. trin)</span><textarea id="bbH" rows="5" style="width:100%"></textarea></label>
     <div class="fields"><label class="field" style="flex:1"><span>Link (fx YouTube) – valgfrit</span><input id="bbL" type="url" placeholder="https://…" style="width:100%"></label>
     <label class="field"><span>Minutter</span><input id="bbM" type="number" min="1" max="20" value="3" style="width:80px"></label>
     <label class="field"><span>🎄 Julekalender, låge</span><input id="bbJ" type="number" min="1" max="24" placeholder="–" value="${juleDag() && juleDag() <= 24 ? juleDag() : ""}" style="width:80px" title="Skriv en dato i december, så legen hører til julekalenderen. Tomt = almindelig brain break."></label></div>
     ${
       dashCfg().bbOwn.length
         ? `<p class="small muted">Dine egne: ${dashCfg()
             .bbOwn.map(
               (x, i) =>
                 `<span class="chip">${x.jul ? `🎄${x.jul} ` : ""}${esc(x.n)} <a href="#" data-bbdel="${i}" title="Slet">✕</a></span>`,
             )
             .join(" ")}</p>`
         : ""
     }`,
    [
      { t: "Annullér" },
      {
        t: "Gem",
        primary: true,
        f: () => {
          const n = $("bbN").value.trim();
          if (!n) return false;
          const u = $("bbL").value.trim();
          checkpoint();
          const jul = Math.round(+$("bbJ").value) || 0;
          dashCfg().bbOwn.push({
            n,
            ...(jul >= 1 && jul <= 31 ? { jul } : {}),
            min: +$("bbM").value || 3,
            how: $("bbH")
              .value.split("\n")
              .map((x) => x.trim())
              .filter(Boolean),
            links: u ? [["▶ Åbn", u]] : [],
          });
          save();
          dashCfg().bbKind = "egen";
          bbCur = null;
          if (jul && jul === juleDag()) bbCur = { ...dashCfg().bbOwn[dashCfg().bbOwn.length - 1], d: jul, k: "egen" };
          bbRedraw();
          toast("Din brain break er gemt");
        },
      },
    ],
  );
}
document.addEventListener("click", (e) => {
  const d = e.target.closest("[data-bbdel]");
  if (d) {
    e.preventDefault();
    checkpoint();
    dashCfg().bbOwn.splice(+d.dataset.bbdel, 1);
    save();
    closeModal();
    bbCur = null;
    bbRedraw();
    return;
  }
  const kj = e.target.closest("[data-bbjul]");
  if (kj) {
    dashCfg().bbJul = kj.dataset.bbjul;
    save();
    bbCur = null;
    return bbRedraw();
  }
  const k = e.target.closest("[data-bbkind]");
  if (k) {
    dashCfg().bbKind = k.dataset.bbkind;
    save();
    bbCur = null;
    return bbRedraw();
  }
  const b = e.target.closest("[data-bb]");
  if (!b) return;
  e.preventDefault();
  if (b.dataset.bb === "new") {
    bbPick();
    bbRedraw();
  }
  if (b.dataset.bb === "today") {
    bbCur = juleListe().find((x) => x.d === juleDag()) || bbCur;
    bbRedraw();
  }
  if (b.dataset.bb === "timer" && bbCur) {
    timerSet((bbCur.min || 3) * 60);
    timerToggle();
    toast(`⏳ Timeren kører: ${bbCur.min || 3} minutter`);
  }
  if (b.dataset.bb === "own") bbOwnModal();
});

/* ---------- 🗺️ Denne uge i forløbet ---------- */
function renderWeekMod(el, big) {
  const w = curW();
  const hits = [];
  cls().courses.forEach((c) =>
    c.items.filter((it) => inWeek(it, w)).forEach((it) => hits.push([c, it])),
  );
  let h = big ? "" : modHead("week");
  const hw = holWeekYW(isoWeek().y, w);
  h += `<p class="small muted" style="margin:-4px 0 8px">Uge ${w}${hw ? ` · <a href="#" data-holplan>🌴 ${esc(hw.n)}${hw.full ? "" : " (" + holDaysTxt(hw) + ")"}</a>` : ""}</p>`;
  if (!hits.length && hw && hw.full) h += `<p class="empty-s">🌴 ${esc(hw.n)} – god ferie!</p>`;
  else if (!hits.length)
    h += `<p class="empty-s">Intet i dine forløb i denne uge. <a href="#" data-go="forloeb">Gå til Forløb</a></p>`;
  hits.slice(0, big ? 3 : 4).forEach(([c, it]) => {
    // er ugen delt op i dage, vises kun i dag
    const tday = dayEntries(it.acts).find((d) => d.day === new Date().getDay());
    const list = (k, ic, n) => {
      let xs = it[k] || [];
      if (k === "acts" && tday) {
        xs = [it.acts.find((a) => richPlain(richParts(a)[0]) === tday.d)];
        n = "I dag";
      }
      return xs.length
        ? `<div class="wk-f"><b>${ic} ${n}</b><ul>${xs
            .slice(0, big ? 6 : 4)
            .map((x) => `<li>${richHtml(x)}</li>`)
            .join("")}</ul></div>`
        : "";
    };
    h += `<div class="wk-it ${big ? "big" : ""}" style="--gc:${c.color || "#3d8bff"}"><small>${holdName(c) ? `<b>${esc(holdName(c))}</b> · ` : ""}${esc(c.title)}</small><h4>${esc(capFirst(it.title))}</h4>
      ${list("goals", "🎯", "Mål")}${list("acts", "✏️", "Aktiviteter")}${big ? "" : list("hw", "🏠", "Lektier")}
      ${big ? "" : `<button class="chip-btn" data-weekprog="${c.id}|${it.id}">📋 Sæt i dagens program</button>`}</div>`;
  });
  el.innerHTML = h;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-weekprog]");
  if (!b) return;
  const [cid, iid] = b.dataset.weekprog.split("|");
  const c = cls().courses.find((x) => x.id === cid);
  const it = c && c.items.find((x) => x.id === iid);
  // i dag – ellers den næste dag i ugen med noget (fx tirsdag, hvis det er mandag)
  const ds = it ? dayEntries(it.acts) : [];
  const td = new Date().getDay();
  const tday = ds.find((d) => d.day === td) || ds.find((d) => d.day > td) || (ds.length === 1 ? ds[0] : null);
  if (tday) dayToProgram(tday);
  else if (it) courseToProgram(c, [it]);
});

/* ---------- 🇬🇧 Word of the day ---------- */
const WORDS = [
  ["brave", "modig", "It was brave of her to speak first."],
  ["curious", "nysgerrig", "Cats are curious animals."],
  ["borrow", "låne", "Can I borrow your pencil?"],
  ["weather", "vejr", "The weather is lovely today."],
  ["although", "selvom", "Although it rained, we played outside."],
  ["whisper", "hviske", "Please whisper in the library."],
  ["delicious", "lækker", "The cake was delicious."],
  ["journey", "rejse", "The journey took six hours."],
  ["neighbour", "nabo", "Our neighbour has a big dog."],
  ["improve", "forbedre", "Reading every day will improve your English."],
  ["honest", "ærlig", "Thank you for being honest with me."],
  ["enough", "nok", "Do we have enough chairs?"],
  ["laugh", "grine", "The joke made everyone laugh."],
  ["through", "gennem", "We walked through the forest."],
  ["thoughtful", "betænksom", "What a thoughtful present!"],
  ["remember", "huske", "Remember to bring your book."],
  ["frightened", "bange", "The little boy was frightened of the dark."],
  ["argue", "skændes / argumentere", "My brothers argue about everything."],
  ["opinion", "mening", "In my opinion, summer is the best season."],
  ["describe", "beskrive", "Describe your best friend in three words."],
  ["suddenly", "pludselig", "Suddenly, the lights went out."],
  ["recipe", "opskrift", "This is my grandma's recipe."],
  ["knowledge", "viden", "Knowledge is power."],
  ["kind", "venlig", "Be kind to everyone."],
  ["climb", "klatre", "We climbed to the top of the hill."],
  ["exhausted", "udmattet", "After the match we were exhausted."],
  ["achieve", "opnå", "You can achieve anything if you practise."],
  ["polite", "høflig", "It is polite to say thank you."],
  ["environment", "miljø", "We must protect the environment."],
  ["although", "selvom", "Although he was tired, he finished his homework."],
  ["challenge", "udfordring", "This puzzle is a real challenge."],
  ["confident", "selvsikker", "She felt confident before the test."],
  ["decide", "beslutte", "We have to decide by Friday."],
  ["embarrassed", "flov", "I was embarrassed when I fell."],
  ["favourite", "yndlings-", "What is your favourite book?"],
  ["gorgeous", "smuk", "What a gorgeous sunset!"],
  ["huge", "kæmpe", "There was a huge spider in the bath."],
  ["imagine", "forestille sig", "Imagine a world without music."],
  ["jealous", "jaloux", "He was jealous of his friend's new bike."],
  ["knee", "knæ", "I hurt my knee playing football."],
  ["lonely", "ensom", "The old man felt lonely."],
  ["mistake", "fejl", "Everybody makes mistakes."],
  ["nervous", "nervøs", "I am nervous about the presentation."],
  ["ordinary", "almindelig", "It was just an ordinary Tuesday."],
  ["proud", "stolt", "I am proud of you."],
  ["quiet", "stille", "Please be quiet during the film."],
  ["receive", "modtage", "Did you receive my message?"],
  ["scared", "bange", "Are you scared of spiders?"],
  ["though", "dog / selvom", "It's cold. I like it, though."],
  ["upset", "ked af det", "She was upset about the news."],
  ["village", "landsby", "They live in a small village."],
  ["wonder", "undre sig", "I wonder what will happen next."],
  ["yell", "råbe", "Don't yell in the classroom."],
  ["actually", "faktisk", "Actually, I don't like pizza."],
  ["sensible", "fornuftig", "That's a sensible idea."],
  ["eventually", "til sidst", "Eventually, we found the way home."],
].filter((w, i, a) => a.findIndex((x) => x[0] === w[0]) === i);
// Niveau 1 (0.–3. klasse): korte hverdagsord
const WORDS_EASY = [
  ["apple", "æble", "I eat an apple every day."],
  ["house", "hus", "My house is yellow."],
  ["dog", "hund", "The dog is very happy."],
  ["happy", "glad", "I am happy today."],
  ["school", "skole", "We go to school on Monday."],
  ["friend", "ven", "She is my best friend."],
  ["red", "rød", "I have a red bike."],
  ["big", "stor", "An elephant is big."],
  ["small", "lille", "The mouse is small."],
  ["ball", "bold", "Can you kick the ball?"],
  ["book", "bog", "I like this book."],
  ["sun", "sol", "The sun is hot."],
  ["water", "vand", "Can I have some water, please?"],
  ["cake", "kage", "Happy birthday! Here is your cake."],
  ["jump", "hoppe", "Frogs can jump high."],
  ["sleep", "sove", "I sleep in my bed."],
  ["mother", "mor", "My mother has a car."],
  ["rain", "regn", "I don't like rain."],
  ["chair", "stol", "Please sit on the chair."],
  ["green", "grøn", "The grass is green."],
  ["tree", "træ", "The cat is in the tree."],
  ["fish", "fisk", "Fish can swim."],
  ["milk", "mælk", "Cows give milk."],
  ["run", "løbe", "I can run fast."],
  ["cold", "kold", "It is cold in winter."],
  ["play", "lege / spille", "Let's play football!"],
  ["bird", "fugl", "The bird can sing."],
  ["snow", "sne", "We play in the snow."],
  ["teacher", "lærer", "Our teacher is nice."],
  ["window", "vindue", "Open the window, please."],
];
// Niveau 3 (7.–10. klasse): ord til argumentation, samfund og prøven
const WORDS_HARD = [
  ["reluctant", "modvillig", "He was reluctant to admit his mistake."],
  ["consequence", "konsekvens", "Every choice has a consequence."],
  ["significant", "betydelig", "There was a significant change in the results."],
  ["assume", "antage", "Don't assume that everyone agrees with you."],
  ["evidence", "bevis / belæg", "What evidence do you have for that claim?"],
  ["opportunity", "mulighed", "This trip is a great opportunity to practise English."],
  ["controversial", "kontroversiel", "The new law is very controversial."],
  ["persuade", "overtale", "She tried to persuade her parents to buy a dog."],
  ["reliable", "pålidelig", "Is this website a reliable source?"],
  ["approximately", "cirka", "The journey takes approximately two hours."],
  ["consider", "overveje", "You should consider both sides of the argument."],
  ["influence", "indflydelse / påvirke", "Social media can influence how we think."],
  ["inequality", "ulighed", "Inequality is a problem in many countries."],
  ["perspective", "perspektiv", "Try to see it from a different perspective."],
  ["bias", "skævhed / fordom", "Every newspaper has some kind of bias."],
  ["source", "kilde", "Always check your source before you share a story."],
  ["essential", "afgørende / nødvendig", "Sleep is essential for learning."],
  ["contribute", "bidrage", "Everyone in the group must contribute."],
  ["sustainable", "bæredygtig", "We need more sustainable energy."],
  ["awareness", "bevidsthed / opmærksomhed", "The campaign raised awareness of climate change."],
  ["ambiguous", "tvetydig", "The ending of the film was ambiguous."],
  ["emphasize", "understrege", "The author wants to emphasize the importance of friendship."],
  ["thorough", "grundig", "She did a thorough job on her project."],
  ["acknowledge", "anerkende / indrømme", "He acknowledged that he had been wrong."],
  ["compromise", "kompromis", "After a long discussion they reached a compromise."],
  ["nevertheless", "ikke desto mindre", "It was raining. Nevertheless, we went for a walk."],
  ["furthermore", "desuden", "The plan is cheap. Furthermore, it is good for the environment."],
  ["claim", "påstand / påstå", "The article claims that teenagers sleep too little."],
  ["immigrant", "indvandrer", "Many immigrants came to the USA through New York."],
  ["independent", "uafhængig / selvstændig", "India became independent in 1947."],
];
// klassetrin og sværhed (samme princip som i quizzen)
function wordCfg() {
  const c = cls();
  if (!c.word || c.word.grade === undefined) {
    const m =
      (c.name || "").match(/(\d{1,2})\s*\.?\s*(kl|klasse|\.)/i) ||
      (c.name || "").match(/^(\d{1,2})\b/);
    c.word = { grade: m && +m[1] <= 10 ? +m[1] : 5, diff: 0 };
  }
  return c.word;
}
function wordList() {
  const W = wordCfg();
  const lvl = clamp((W.grade <= 3 ? 1 : W.grade <= 6 ? 2 : 3) + (+W.diff || 0), 1, 3);
  return [null, WORDS_EASY, WORDS, WORDS_HARD][lvl];
}
function wordToday(off = 0) {
  const L = wordList();
  const d = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 864e5) + off;
  return L[((d % L.length) + L.length) % L.length];
}
let wordOff = 0;
function renderWord(el, big) {
  const [w, da, ex] = wordToday(wordOff);
  let h = big ? "" : modHead("word");
  if (!big) {
    const W = wordCfg();
    h += `<div class="row small qz-set" style="justify-content:center">
      <select data-wordgrade title="Klassetrin">${Array.from({ length: 11 }, (_, g) => `<option value="${g}" ${W.grade === g ? "selected" : ""}>${g}. klasse</option>`).join("")}</select>
      <div class="seg mini">${[
        [-1, "Lettere"],
        [0, "Passende"],
        [1, "Sværere"],
      ]
        .map(
          ([d, n]) =>
            `<button data-worddiff="${d}" class="${+W.diff === d ? "on" : ""}">${n}</button>`,
        )
        .join("")}</div></div>`;
  }
  h += `<div class="wotd ${big ? "big" : ""}"><div class="wo-w">${esc(w)}</div>
    <div class="wo-da"><span>🇩🇰</span> <span class="wo-hide" tabindex="0" title="Klik for at vise">${esc(da)}</span></div>
    <p class="wo-ex">“${esc(ex)}”</p></div>`;
  if (!big)
    h += `<div class="row center"><button class="chip-btn" data-word="-1">◀</button><button class="chip-btn" data-word="0">I dag</button><button class="chip-btn" data-word="1">▶</button>
      <button class="chip-btn" data-word="say" title="Læs ordet højt">🔈 Udtale</button></div>`;
  el.innerHTML = h;
}
function wordRedraw() {
  document.querySelectorAll("#wWord").forEach((x) => renderWord(x, false));
  if (boardOpen() && bdShow.includes("word")) renderBoard();
}
document.addEventListener("change", (e) => {
  const g = e.target.closest("[data-wordgrade]");
  if (!g) return;
  wordCfg().grade = +g.value;
  save();
  wordRedraw();
});
document.addEventListener("click", (e) => {
  const wd = e.target.closest("[data-worddiff]");
  if (wd) {
    wordCfg().diff = +wd.dataset.worddiff;
    save();
    return wordRedraw();
  }
  const s = e.target.closest(".wo-hide");
  if (s) s.classList.add("shown");
  const b = e.target.closest("[data-word]");
  if (!b) return;
  const v = b.dataset.word;
  if (v === "say") {
    try {
      const [w, , ex] = wordToday(wordOff);
      const u = new SpeechSynthesisUtterance(w + ". " + ex);
      u.lang = "en-GB";
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    } catch (err) {}
    return;
  }
  wordOff = v === "0" ? 0 : wordOff + +v;
  document.querySelectorAll("#wWord").forEach((x) => renderWord(x, false));
  if (boardOpen() && bdShow.includes("word")) renderBoard();
});

/* ---------- 🌦️ Vejret (Open-Meteo, gratis og uden login) ---------- */
const WMO = {
  0: ["☀️", "Klart"],
  1: ["🌤️", "Mest klart"],
  2: ["⛅", "Delvist skyet"],
  3: ["☁️", "Overskyet"],
  45: ["🌫️", "Tåge"],
  48: ["🌫️", "Rimtåge"],
  51: ["🌦️", "Let støvregn"],
  53: ["🌦️", "Støvregn"],
  55: ["🌧️", "Kraftig støvregn"],
  56: ["🌧️", "Isslag"],
  57: ["🌧️", "Isslag"],
  61: ["🌦️", "Let regn"],
  63: ["🌧️", "Regn"],
  65: ["🌧️", "Kraftig regn"],
  66: ["🌧️", "Isregn"],
  67: ["🌧️", "Isregn"],
  71: ["🌨️", "Let sne"],
  73: ["🌨️", "Sne"],
  75: ["❄️", "Kraftig sne"],
  77: ["🌨️", "Snekorn"],
  80: ["🌦️", "Byger"],
  81: ["🌧️", "Regnbyger"],
  82: ["⛈️", "Kraftige byger"],
  85: ["🌨️", "Snebyger"],
  86: ["❄️", "Kraftige snebyger"],
  95: ["⛈️", "Torden"],
  96: ["⛈️", "Torden og hagl"],
  99: ["⛈️", "Torden og hagl"],
};
const WX = { busy: false, err: "", d: null, at: 0 };
async function wxLoad(force) {
  const c = dashCfg().city;
  if (!c || WX.busy) return;
  if (!force && WX.d && WX.key === c.name && Date.now() - WX.at < 20 * 60000) return wxPaint();
  WX.busy = true;
  WX.err = "";
  wxPaint();
  try {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,precipitation&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&hourly=precipitation_probability&timezone=auto&forecast_days=1&wind_speed_unit=ms`;
    WX.d = safeParse(await fetchWithTimeout(u));
    WX.at = Date.now();
    WX.key = c.name;
  } catch (e) {
    WX.err = "Vejret kunne ikke hentes lige nu.";
  }
  WX.busy = false;
  wxPaint();
}
function wxAdvice(cur, day) {
  const t = cur.apparent_temperature,
    rain = Math.max(day.precipitation_probability_max[0] || 0, cur.precipitation > 0 ? 80 : 0);
  const a = [];
  if (t < 3) a.push("🧤 Hue og vanter");
  else if (t < 10) a.push("🧥 Jakke på");
  else if (t < 16) a.push("🧥 Tag en trøje eller jakke med");
  else a.push("👕 T-shirt-vejr");
  if (rain >= 60) a.push("☔ Regntøj");
  else if (rain >= 30) a.push("🌂 Måske regn");
  if (cur.wind_speed_10m >= 10) a.push("💨 Det blæser");
  return a;
}
function wxPaint() {
  qa(".wx-host").forEach((h) => {
    const big = h.classList.contains("big");
    if (WX.busy && !WX.d)
      return (h.innerHTML = `<div class="center muted"><div class="spinner"></div>Henter vejret …</div>`);
    if (WX.err && !WX.d) return (h.innerHTML = `<div class="warnbox small">${WX.err}</div>`);
    if (!WX.d) return (h.innerHTML = "");
    const cur = WX.d.current,
      dd = WX.d.daily;
    const [ic, txt] = WMO[cur.weather_code] || ["🌡️", ""];
    h.innerHTML = `<div class="wx ${big ? "big" : ""}"><div class="wx-now"><span class="wx-ic">${ic}</span><span class="wx-t">${Math.round(cur.temperature_2m)}°</span>
      <div><b>${txt}</b><br><span class="small muted">Føles som ${Math.round(cur.apparent_temperature)}° · vind ${Math.round(cur.wind_speed_10m)} m/s</span></div></div>
      <div class="small">I dag: ${Math.round(dd.temperature_2m_min[0])}° – ${Math.round(dd.temperature_2m_max[0])}° · regn ${dd.precipitation_probability_max[0] ?? 0}%</div>
      <div class="row" style="margin-top:8px">${wxAdvice(cur, dd)
        .map((x) => `<span class="chip">${x}</span>`)
        .join("")}</div></div>`;
  });
}
function renderWeather(el, big) {
  const c = dashCfg().city;
  let h = big
    ? ""
    : modHead(
        "weather",
        c ? `<button class="icon-btn sm" data-wx="city" title="Skift by">📍</button>` : "",
      );
  if (big) h += c ? `<p class="small muted" style="margin:0 0 8px">${esc(c.name)}</p>` : "";
  else if (c) h += `<p class="small muted" style="margin:-4px 0 8px">${esc(c.name)}</p>`;
  if (!c)
    h += `<div class="row"><input id="wxCity" placeholder="Skriv byen, fx Aarhus" style="flex:1"><button class="b primary" data-wx="find">Find</button></div><p class="small muted">Vejret hentes fra Open-Meteo, gratis og uden login.</p>`;
  else h += `<div class="wx-host ${big ? "big" : ""}"></div>`;
  el.innerHTML = h;
  if (c) {
    wxPaint();
    wxLoad(false);
  }
}
async function wxFind() {
  const q = ($("wxCity") || {}).value;
  if (!q || !q.trim()) return;
  try {
    const j = safeParse(
      await fetchWithTimeout(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q.trim())}&count=1&language=da`,
      ),
    );
    const r = j.results && j.results[0];
    if (!r) return toast("Byen blev ikke fundet", "warn");
    dashCfg().city = {
      name: r.name + (r.admin1 ? ", " + r.admin1 : ""),
      lat: r.latitude,
      lon: r.longitude,
    };
    save();
    WX.d = null;
    renderDash();
  } catch (e) {
    toast("Kunne ikke søge efter byen – er computeren på nettet?", "warn");
  }
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-wx]");
  if (!b) return;
  if (b.dataset.wx === "find") wxFind();
  if (b.dataset.wx === "city") {
    dashCfg().city = null;
    save();
    renderDash();
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.id === "wxCity") wxFind();
});

/* ---------- 📌 Huskeseddel ---------- */
function renderNote(el, big) {
  const n = cls().note || "";
  if (big) {
    el.innerHTML = `<div class="note-big">${esc(n) || '<span class="muted">Huskesedlen er tom</span>'}</div>`;
    return;
  }
  el.innerHTML =
    modHead("note") +
    `<textarea id="noteTxt" class="note-txt" rows="5" placeholder="Fx: Ugens fokus – vi rækker hånden op. Husk idrætstøj torsdag!">${esc(n)}</textarea>`;
}
document.addEventListener("input", (e) => {
  if (e.target.id !== "noteTxt") return;
  cls().note = e.target.value;
  save();
});

/* Ugens dukse ligger i dukse.js */

/* ---------- 🗓️ Skema ---------- */
// Skemaerne ligger som billeder på Th. Langs Skoles hjemmeside (thlang.dk/klassetrin)
const THL_SKEMA = (n, i) =>
  [
    `https://thlang.dk/wp-content/smush-webp/2026/08/${n}KL-scaled.png.webp`,
    `https://thlang.dk/wp-content/uploads/2026/08/${n}KL-scaled.png`,
    `https://thlang.dk/wp-content/uploads/2026/08/${n}KL-1024x513.png`,
  ][i];
function skemaCfg() {
  const c = cls();
  if (!c.skema) {
    const m =
      (c.name || "").match(/(\d{1,2})\s*\.?\s*(kl|klasse|\.)/i) ||
      (c.name || "").match(/^(\d{1,2})\b/);
    c.skema = { kind: "thl", n: m && +m[1] <= 10 ? +m[1] : null };
  }
  return c.skema;
}
function skemaImg(big) {
  const S = skemaCfg();
  if (S.kind === "own" && S.data)
    return `<img class="skema-img" src="${safeImg(S.data)}" alt="Skema">`;
  if (S.kind === "thl" && S.n !== null && S.n !== undefined)
    return `<img class="skema-img" src="${THL_SKEMA(+S.n | 0, 0)}" data-n="${+S.n | 0}" data-try="0" alt="Skema for ${+S.n | 0}. klasse" data-skemaimg="1">
      <div class="skema-err warnbox small" hidden>Skemaet kunne ikke hentes fra skolens hjemmeside – er computeren på nettet? Du kan også uploade skemaet selv.</div>`;
  return `<p class="empty-s">Vælg klassen ovenfor, eller upload et billede af skemaet.</p>`;
}
function skemaErr(img) {
  const t = +img.dataset.try + 1;
  if (t <= 2) {
    img.dataset.try = t;
    img.src = THL_SKEMA(img.dataset.n, t);
  } else {
    img.hidden = true;
    const e = img.parentNode.querySelector(".skema-err");
    if (e) e.hidden = false;
  }
}
function renderSkema(el, big) {
  const S = skemaCfg();
  let h = big ? "" : modHead("skema");
  if (!big)
    h += `<div class="row small" style="margin-bottom:8px"><select data-skema>
      ${Array.from({ length: 11 }, (_, n) => `<option value="${n}" ${S.kind === "thl" && S.n === n ? "selected" : ""}>${n}. klasse</option>`).join("")}
      <option value="own" ${S.kind === "own" ? "selected" : ""}>Mit eget skema (billede)</option>
      ${S.kind === "thl" && (S.n === null || S.n === undefined) ? `<option value="" selected>Vælg klasse …</option>` : ""}</select>
      <span class="sp"></span>
      <button class="chip-btn" data-skopen title="Dit eget skema: Nu/Næste, skift klasse efter skemaet og blokkalender">🗓️ Mit skema</button>
      <label class="chip-btn" title="Upload et billede eller en PDF af skemaet">⬆️ Upload<input type="file" accept="image/*,application/pdf" data-skemafile hidden></label>
      ${S.kind === "thl" && S.n !== null ? `<a class="chip-btn" href="https://thlang.dk/klassetrin/" target="_blank" rel="noopener" title="Skemaerne på skolens hjemmeside">🔗 thlang.dk</a>` : ""}</div>`;
  h += `<div class="skema ${big ? "big" : ""}" ${big ? "" : 'data-board="skema" title="Klik for at vise stort"'}>${skemaImg(big)}</div>`;
  el.innerHTML = h;
}
document.addEventListener("change", async (e) => {
  const s = e.target.closest("[data-skema]");
  if (s) {
    checkpoint();
    const c = cls();
    if (s.value === "own") c.skema = Object.assign({}, c.skema, { kind: "own" });
    else c.skema = Object.assign({}, c.skema, { kind: "thl", n: s.value === "" ? null : +s.value });
    save();
    document.querySelectorAll("#wSkema").forEach((x) => renderSkema(x, false));
    return;
  }
  const f = e.target.closest("[data-skemafile]");
  if (!f || !f.files[0]) return;
  try {
    const data = await skemaFileToImage(f.files[0]);
    checkpoint();
    cls().skema = { kind: "own", data, n: skemaCfg().n };
    save();
    document.querySelectorAll("#wSkema").forEach((x) => renderSkema(x, false));
    toast("Skemaet er gemt for " + cls().name);
  } catch (err) {
    toast("Filen kunne ikke læses – prøv med et billede (PNG eller JPG).", "warn");
  }
});
// Billeder gøres mindre, og en PDF laves om til et billede af første side, så det kan gemmes i browseren
async function skemaFileToImage(file) {
  let canvas;
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
    const lib = await loadPdfjs();
    const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const page = await doc.getPage(1);
    const vp = page.getViewport({ scale: 2 });
    canvas = document.createElement("canvas");
    canvas.width = vp.width;
    canvas.height = vp.height;
    await page.render({ canvasContext: canvas.getContext("2d"), viewport: vp }).promise;
  } else {
    const url = URL.createObjectURL(file);
    const img = await new Promise((ok, bad) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = bad;
      i.src = url;
    });
    canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    canvas.getContext("2d").drawImage(img, 0, 0);
    URL.revokeObjectURL(url);
  }
  const max = 1800;
  if (canvas.width > max) {
    const c2 = document.createElement("canvas");
    c2.width = max;
    c2.height = Math.round((canvas.height * max) / canvas.width);
    const g = c2.getContext("2d");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c2.width, c2.height);
    g.drawImage(canvas, 0, 0, c2.width, c2.height);
    canvas = c2;
  }
  return canvas.toDataURL("image/jpeg", 0.85);
}

Object.assign(WIDGETS, {
  news: { n: "📰 Nyheder", f: renderNews },
  bb: { n: "🤸 Brain break", f: renderBB },
  week: { n: "🗺️ Ugens forløb", f: renderWeekMod },
  word: { n: "🇬🇧 Word", f: renderWord },
  weather: { n: "🌦️ Vejret", f: renderWeather },
  note: { n: "📌 Huskeseddel", f: renderNote },
  duk: { n: "🧹 Dukse", f: renderDuk },
  skema: { n: "🗓️ Skema", f: renderSkema },
});

// et skemabillede, der ikke kan hentes (uden inline-kode, så CSP kan være streng)
document.addEventListener(
  "error",
  (e) => {
    if (e.target && e.target.dataset && e.target.dataset.skemaimg) skemaErr(e.target);
  },
  true,
);

