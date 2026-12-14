
"use strict";
/* Pladser: hele Pladsplanlæggeren ligger inde i Klassehjælper.
   Den indlæses først, når den skal bruges, og deler klasser og elevlister med resten af
   Klassehjælper. Pladsplanlæggerens egne data (lokaler, regler og planer) gemmes som før. */

let ppWin = null,
  ppReady = null;
async function gunzipText(id) {
  const el = $(id);
  if (!el) return null;
  if (!el.hasAttribute("data-gz")) return el.textContent;
  const t = el.textContent.trim();
  if (t.length < 100) return null;
  const bin = Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
  return new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
}
/* ---------- Pladsplanlæggeren i en lukket iframe ----------
   Iframen har sandbox uden allow-same-origin: den kører med sin egen, ukendte oprindelse og kan
   hverken nå Klassehjælpers vindue, dets data eller browserens lager. Al kontakt går gennem
   postMessage med en nøgle, der laves ved hver start. Klassehjælper gemmer Pladsers data (ppCache). */
const PP_CH = "kh-pp";
const PP_PREFS = ["pp_q3d", "pp_anim", "pp_big3d"];
let ppTok = "",
  ppCache = null, // Pladsers data som tekst (seneste fra planlæggeren)
  ppCur = null, // den klasse, der er valgt i Pladser: { id, name, students }
  ppSeq = 0;
const ppWait = new Map();
function ppRpc(m, ...a) {
  const f = $("ppFrame");
  if (!f || !f.contentWindow) return Promise.reject(Error("Pladsplanlæggeren er ikke startet"));
  const id = ++ppSeq;
  return new Promise((res, rej) => {
    const t = setTimeout(() => (ppWait.delete(id), rej(Error("Pladsplanlæggeren svarede ikke"))), 15000);
    ppWait.set(id, { res, rej, t });
    f.contentWindow.postMessage({ ch: PP_CH, tok: ppTok, id, m, a }, "*");
  });
}
// samme navne som før, men alle kald går gennem broen (og svarer med et Promise)
const PPX = {
  ensure: async (id, name, st) => {
    const r = await ppRpc("ensure", id, name, st);
    if (typeof r !== "string" || r.length > 100) throw Error("Ugyldigt svar fra Pladser");
    return r;
  },
  students: async (id) => {
    const r = await ppRpc("students", id);
    return isStrArr(r) ? r : [];
  },
  setStudents: (id, st) => ppRpc("setStudents", id, st),
  rename: (id, n) => ppRpc("rename", id, n),
  select: (id) => ppRpc("select", id),
  setAbsent: (n) => ppRpc("setAbsent", n),
  setGroups: (g) => ppRpc("setGroups", g),
  setSchoolHolidays: (w, l) => ppRpc("setSchoolHolidays", w, l),
  setDark: (d) => ppRpc("setDark", !!d),
  planSvg: async (k) => {
    const p = await ppRpc("planSvg", k);
    return p && typeof p.svg === "string" ? { svg: ppSafeSvg(p.svg), title: String(p.title || "").slice(0, 120) } : null;
  },
  rules: async (id) => ppValidRules(await ppRpc("rules", id)),
  seats: (id) => ppRpc("seats", id),
  generate: (id, o) => ppRpc("generate", id, o),
  // denne uges borde og sidemakkere (kun navne fra klassen kommer igennem)
  tableGroups: async (id) => ppNameSets(await ppRpc("tableGroups", id)),
  neighborPairs: async (id) => ppNameSets(await ppRpc("neighborPairs", id)),
  weekSeats: async (id) => {
    const r = await ppRpc("weekPlan", id);
    if (!r || typeof r.seats !== "object") return null;
    const out = {};
    for (const [k, v] of Object.entries(r.seats)) if (/^\d{1,3}$/.test(k) && typeof v === "string" && v.length <= 100) out[k] = v;
    return out;
  },
  setPairRules: (id, r) => ppRpc("setPairRules", id, r),
  current: () => ppCur,
  dump: () => ppCache,
};
function ppNameSets(r) {
  if (!Array.isArray(r) || r.length > 200) return null;
  const S = cls().students;
  return r.filter(isStrArr).map((g) => g.filter((n) => S.includes(n))).filter((g) => g.length);
}
const isStrArr = (x) => Array.isArray(x) && x.length <= 200 && x.every((s) => typeof s === "string" && s.length <= 100);
function ppValidCur(c) {
  return c && typeof c === "object" && typeof c.id === "string" && typeof c.name === "string" && isStrArr(c.students);
}
window.addEventListener("message", (e) => {
  const f = $("ppFrame"),
    d = e.data;
  // kun beskeder fra vores egen iframe og med den rigtige nøgle
  if (!f || e.source !== f.contentWindow || !d || d.ch !== PP_CH || d.tok !== ppTok) return;
  if (d.id) {
    const w = ppWait.get(d.id);
    if (!w) return;
    ppWait.delete(d.id);
    clearTimeout(w.t);
    return d.err ? w.rej(Error(String(d.err))) : w.res(d.r);
  }
  const x = d.data || {};
  if (d.ev === "ready" || d.ev === "change") {
    if (typeof x.dump === "string" && x.dump.length < 30 * 1048576) ppCache = x.dump;
    if (ppValidCur(x.cur)) ppCur = x.cur;
    if (d.ev === "ready") return ppReadyRes && ppReadyRes();
    ppPull();
    if (typeof rulesPullSoon === "function") rulesPullSoon();
    if (FILE.mode) fileSaveSoon();
    else if (IDBS.on && !window.__khIdbWait) idbSaveSoon();
    else ppSaveLocal();
  } else if (d.ev === "editGroups") showTab("grupper");
  else if (d.ev === "exportRules") rulesFromPladser(ppValidRules(x));
  else if (d.ev === "err" && x && typeof x.m === "string")
    khLog({ message: x.m.slice(0, 300), stack: typeof x.s === "string" ? x.s.slice(0, 700) : "" }, "Pladser");
  else if (d.ev === "pref" && PP_PREFS.includes(x.k) && typeof x.v === "string" && x.v.length < 10)
    try {
      localStorage.setItem(x.k, x.v);
    } catch (err) {}
});
// Pladsplanens tegning (SVG) fra iframen renses, før den sættes ind i Klassehjælper:
// kun tegne-elementer, ingen scripts, ingen on…-attributter og ingen links ud af tegningen
const SVG_OK = new Set(["svg", "g", "rect", "text", "tspan", "line", "path", "circle", "ellipse", "polygon", "polyline", "defs", "clipPath", "title", "linearGradient", "radialGradient", "stop", "pattern", "mask", "marker", "symbol", "use", "style"]);
function ppSafeSvg(src) {
  if (typeof src !== "string" || src.length > 5 * 1048576) return "";
  const doc = new DOMParser().parseFromString(src, "image/svg+xml");
  const root = doc.documentElement;
  if (!root || root.nodeName !== "svg" || doc.querySelector("parsererror")) return "";
  const walk = (el) => {
    [...el.children].forEach((c) => {
      if (!SVG_OK.has(c.nodeName)) return c.remove();
      if (c.nodeName === "style" && /@import|url\s*\(\s*['"]?\s*(?!#)/i.test(c.textContent)) return c.remove();
      walk(c);
    });
    [...el.attributes].forEach((a) => {
      const n = a.name.toLowerCase(),
        v = a.value.trim();
      if (n.startsWith("on")) el.removeAttribute(a.name);
      else if ((n === "href" || n === "xlink:href") && !v.startsWith("#")) el.removeAttribute(a.name);
      else if (/url\s*\(\s*['"]?\s*(?!#)/i.test(v) || /javascript:/i.test(v)) el.removeAttribute(a.name);
    });
  };
  walk(root);
  return new XMLSerializer().serializeToString(root);
}
// regler fra Pladser til Grupper: kun par af elevnavne
function ppValidRules(r) {
  const pair = (p) => p && typeof p.a === "string" && typeof p.b === "string";
  if (!r || typeof r !== "object") return { avoid: [], together: [], spread: [] };
  return {
    avoid: (Array.isArray(r.avoid) ? r.avoid : []).filter(pair).slice(0, 500),
    together: (Array.isArray(r.together) ? r.together : []).filter(pair).slice(0, 500),
    spread: (Array.isArray(r.spread) ? r.spread : [])
      .filter((g) => g && typeof g.name === "string" && isStrArr(g.members))
      .slice(0, 50),
  };
}
// uden browserens database (og uden fil): Pladsers data gemmes i localStorage af Klassehjælper
function ppSaveLocal() {
  if (FILE.mode || IDBS.on || window.__khWiped || !ppCache) return;
  try {
    localStorage.setItem(PP_KEY, ppCache);
  } catch (e) {}
}
let ppReadyRes = null;
function ppLoad() {
  if (ppReady) return ppReady;
  ppReady = (async () => {
    const html = await gunzipText("ppSrc");
    if (!html) throw Error("Pladsplanlæggeren mangler i denne udgave af filen");
    // startdata: fra databasen/filen – ellers (uden database) fra localStorage
    let db = window.__ppBoot ? window.__ppBoot.db : null;
    if (!window.__ppBoot)
      try {
        db = localStorage.getItem(PP_KEY);
      } catch (e) {}
    ppCache = db;
    ppTok = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
    const prefs = {};
    PP_PREFS.forEach((k) => {
      try {
        const v = localStorage.getItem(k);
        if (v != null) prefs[k] = v;
      } catch (e) {}
    });
    const boot = { db, noLocal: true, tok: ppTok, prefs, dark: document.documentElement.dataset.theme === "dark" };
    const f = document.createElement("iframe");
    f.id = "ppFrame";
    f.title = "Pladsplanlægger";
    f.allow = "fullscreen; clipboard-write";
    // lukket iframe: kun scripts, download (billede/filer) og udskrift – ikke samme oprindelse og ingen nye vinduer
    f.setAttribute("sandbox", "allow-scripts allow-downloads allow-modals");
    // Klassehjælpers farver (og tema) lægges oven på planlæggerens egne
    const theme = [...document.querySelectorAll("style")].find((s) => s.textContent.includes("Farver og temaer"));
    const css = (theme ? theme.textContent : "") + "\n" + (($("ppThemeSrc") || {}).textContent || "");
    // startdata som data (ikke kode); "<" skrives som <, så de ikke kan afslutte script-elementet
    const bootJson = JSON.stringify(boot).replace(/</g, "\\u003c");
    f.srcdoc = html
      .replace(
        /<head>/i,
        () =>
          `<head><script>document.documentElement.classList.add("embed")<\/script><script type="application/json" id="khBoot">${bootJson}<\/script>`,
      )
      .replace(/<\/head>/i, () => `<style id="khTheme">${css.replace(/<\//g, "<\\/")}</style></head>`);
    const ready = new Promise((res) => (ppReadyRes = res));
    $("ppHost").appendChild(f);
    await Promise.race([ready, new Promise((_, rej) => setTimeout(() => rej(Error("Pladsplanlæggeren kunne ikke starte")), 20000))]);
    ppReadyRes = null;
    ppWin = { PP: PPX };
    themeApply();
    $("ppLoading").remove();
    return PPX;
  })();
  ppReady.catch((err) => {
    $("ppLoading") && ($("ppLoading").innerHTML = `<div class="warnbox">${esc(err.message)}.</div>`);
    ppReady = null;
  });
  return ppReady;
}
// Sørg for at den aktuelle klasse findes i planlæggeren med samme elever
async function ppSync(show) {
  const PP = await ppLoad();
  const c = cls();
  c.ppId = await PP.ensure(c.ppId, c.name, c.students);
  const theirs = (await PP.students(c.ppId)) || [];
  if (!c.students.length && theirs.length) {
    c.students = theirs.filter((x) => typeof x === "string" && !isReservedName(x));
    renderNames();
  } else await PP.setStudents(c.ppId, c.students);
  await PP.rename(c.ppId, c.name);
  await PP.setAbsent(absentToday());
  save();
  if (show) await PP.select(c.ppId);
  ppGroups();
  // fælles regler: hent ændringer fra Pladser, og send Klassehjælpers liste
  if (c.ruleShare && typeof rulesPull === "function") {
    await rulesPull();
    await rulesPush();
  }
}
// Grupperne fra fanen Grupper vises i Pladser under "Se plan → Grupper"
function ppGroups() {
  if (!ppWin || !ppWin.PP.setGroups) return;
  const G = cls().groups || {};
  const sv = typeof savedMatch === "function" ? savedMatch() : null;
  ppWin.PP.setGroups({
    sets: G.sets ? G.sets.map((g) => g.slice()) : null,
    names: (G.names || []).slice(),
    title: sv ? "Grupperne “" + sv.name + "” fra fanen Grupper" : "Grupperne fra fanen Grupper",
  });
  ppHolidays();
}
// Planlæggeren har ændret noget: hent elevlisten tilbage
function ppPull() {
  const cur = ppCur;
  if (!ppWin || !cur) return;
  const c = DB.classes.find((x) => x.ppId === cur.id);
  if (!c) return;
  if (c.students.join("\n") !== cur.students.join("\n")) {
    c.students = cur.students.filter((x) => !isReservedName(x));
    save();
    if (c === cls()) renderNames();
  }
  if (c.name !== cur.name && cur.name) {
    c.name = cur.name;
    save();
    renderClassSel();
  }
}
// Navnene skrives kun ét sted: under Elever
function ppEmptyNote() {
  const none = !cls().students.length;
  let n = $("ppEmpty");
  if (none && !n) {
    $("ppHost").insertAdjacentHTML(
      "afterbegin",
      `<div id="ppEmpty" class="card hero-s"><div class="hero-ico">🧑‍🎓</div><h2>Klassen har ingen elever endnu</h2><p class="muted">Navnene skrives ét sted – under Elever. Så kommer de automatisk med i Pladser, Grupper og I timen.</p><button class="b fun big" data-go="elever">🧑‍🎓 Skriv elevernes navne</button></div>`,
    );
  } else if (!none && n) n.remove();
  document.body.classList.toggle("pp-empty", none);
}
function renderPladser() {
  ppEmptyNote();
  ppSync(true).catch(() => {});
}
RENDER.pladser = renderPladser;
// Indlæs planlæggeren i baggrunden kort efter start, så ros fra pladsplanen er klar
setTimeout(() => ppSync(curTab === "pladser").catch(() => {}), 1500);

// Dagens fravær sendes til Pladser (midlertidige makkere – planen ændres ikke)
function ppAbsentSync() {
  if (ppWin && ppWin.PP && ppWin.PP.setAbsent) ppWin.PP.setAbsent(absentToday());
}
function ppClassChanged() {
  if (ppWin) ppSync(curTab === "pladser").catch(() => {});
}
function ppPush() {
  const c = cls();
  if (!ppWin || !c.ppId) return;
  ppWin.PP.setStudents(c.ppId, c.students);
  ppWin.PP.rename(c.ppId, c.name);
}

// Skolens ferieuger fra ferieplanen, så Pladser kan springe dem over
function ppHolidays() {
  if (!ppWin || !ppWin.PP.setSchoolHolidays) return;
  ppWin.PP.setSchoolHolidays(holWeeksStr(), DB.ferie ? "din ferieplan" : "skolens ferieplan");
}

