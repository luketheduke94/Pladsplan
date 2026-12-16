
"use strict";
/* Faste grupper med roller, der går på omgang, og makkerkort uden gentagelser. */

let grpView = "groups",
  grpSel = null; // valgt elev, når man bytter to elever

function avoidSet() {
  return new Set(grpAvoid().map((p) => pairKey(p[0], p[1])));
}
/* ---------- Fælles regler med Pladser (2.37) ----------
   Når de er slået til (cls().ruleShare), er "må ikke / skal være sammen" én liste. Hver regel gælder
   "begge" (standard), kun "grupper" eller kun "pladser" – gemt i cls().ruleScope["av|a|b"].
   cls().ruleSnap husker, hvilke regler Pladser havde sidst, så ændringer begge steder kan flettes. */
const rsKey = (t, a, b) => t + "|" + pairKey(a, b);
function ruleScope(t, p) {
  const c = cls();
  return (c.ruleShare && c.ruleScope && c.ruleScope[rsKey(t, p[0], p[1])]) || "begge";
}
const grpAvoid = () => (cls().avoid || []).filter((p) => ruleScope("av", p) !== "pladser");
const grpTogether = () => (cls().together || []).filter((p) => ruleScope("tg", p) !== "pladser");
const RS_NEXT = { begge: "grupper", grupper: "pladser", pladser: "begge" };
const RS_TXT = { begge: "👥🪑 begge", grupper: "👥 kun grupper", pladser: "🪑 kun pladser" };
function rulesForPladser(c) {
  const sel = (t, L) => (L || []).filter((p) => ruleScope(t, p) !== "grupper").map((p) => ({ a: p[0], b: p[1] }));
  return { avoid: sel("av", c.avoid), together: sel("tg", c.together) };
}
let rsPushT = 0;
function rulesPushSoon() {
  clearTimeout(rsPushT);
  rsPushT = setTimeout(rulesPush, 250);
}
async function rulesPush() {
  const c = cls();
  if (!c.ruleShare || !c.ppId || !ppWin) return;
  const r = rulesForPladser(c);
  c.ruleSnap = [...r.avoid.map((p) => rsKey("av", p.a, p.b)), ...r.together.map((p) => rsKey("tg", p.a, p.b))];
  save();
  try {
    await PPX.setPairRules(c.ppId, r);
  } catch (e) {}
}
// Pladser har ændret noget: flet nye og slettede regler ind i den fælles liste
let rsPullT = 0;
function rulesPullSoon() {
  if (!cls().ruleShare) return;
  clearTimeout(rsPullT);
  rsPullT = setTimeout(rulesPull, 300);
}
async function rulesPull() {
  const c = cls();
  if (!c.ruleShare || !c.ppId || !ppWin) return;
  let r;
  try {
    r = await PPX.rules(c.ppId);
  } catch (e) {
    return;
  }
  if (!r || c !== cls()) return;
  c.ruleScope = c.ruleScope || {};
  const S = new Set(c.students);
  const pp = new Map();
  r.avoid.forEach((p) => S.has(p.a) && S.has(p.b) && pp.set(rsKey("av", p.a, p.b), [p.a, p.b]));
  r.together.forEach((p) => S.has(p.a) && S.has(p.b) && pp.set(rsKey("tg", p.a, p.b), [p.a, p.b]));
  const snap = new Set(c.ruleSnap || []);
  const list = (k) => (k.startsWith("av|") ? c.avoid : c.together);
  const find = (k) => list(k).findIndex((q) => rsKey(k.slice(0, 2), q[0], q[1]) === k);
  let ch = false;
  pp.forEach((p, k) => {
    if (snap.has(k)) return;
    // ny regel i Pladser
    if (find(k) < 0) list(k).push(p.slice());
    if (c.ruleScope[k] === "grupper") delete c.ruleScope[k];
    ch = true;
  });
  snap.forEach((k) => {
    if (pp.has(k)) return;
    // slettet i Pladser: væk fra den fælles liste
    const i = find(k);
    if (i >= 0) list(k).splice(i, 1);
    delete c.ruleScope[k];
    ch = true;
  });
  c.ruleSnap = [...pp.keys()];
  if (!ch) return;
  save();
  if (curTab === "grupper") renderGrupper();
}
async function ruleShareSet(on) {
  const c = cls();
  if (!on) {
    // reglerne, der kun gjaldt pladser, bliver i Pladser
    const keep = (t) => (p) => ruleScope(t, p) !== "pladser";
    checkpoint();
    c.avoid = c.avoid.filter(keep("av"));
    c.together = c.together.filter(keep("tg"));
    c.ruleShare = false;
    c.ruleScope = {};
    c.ruleSnap = [];
    save();
    toast("Reglerne er ikke længere fælles. Grupper og Pladser har hver deres igen.");
    return renderGrupper();
  }
  let r;
  try {
    await ppSync(false);
    r = await PPX.rules(c.ppId);
  } catch (e) {
    return toast("Pladsplanen kunne ikke åbnes.", "warn");
  }
  if (!r) return toast("Pladsplanen kunne ikke åbnes.", "warn");
  checkpoint();
  const S = new Set(c.students);
  const scope = {};
  const kh = new Set([...c.avoid.map((p) => rsKey("av", p[0], p[1])), ...c.together.map((p) => rsKey("tg", p[0], p[1]))]);
  const pp = new Set();
  const add = (t, L, p) => {
    if (!S.has(p.a) || !S.has(p.b) || p.a === p.b) return;
    const k = rsKey(t, p.a, p.b);
    if (pp.has(k)) return;
    pp.add(k);
    if (!kh.has(k)) {
      L.push([p.a, p.b]);
      scope[k] = "pladser";
    }
  };
  r.avoid.forEach((p) => add("av", c.avoid, p));
  r.together.forEach((p) => add("tg", c.together, p));
  // alt bliver, hvor det var: kun i Grupper → "kun grupper", kun i Pladser → "kun pladser", begge steder → "begge"
  kh.forEach((k) => pp.has(k) || (scope[k] = "grupper"));
  c.ruleShare = true;
  c.ruleScope = scope;
  c.ruleSnap = [...pp];
  save();
  renderGrupper();
  toast("🔗 Reglerne er nu fælles. Tryk på mærket ved en regel for at vælge, hvor den gælder.");
}
function groupSizes(n, mode, val) {
  const k =
    mode === "count" ? clamp(val, 1, n) : Math.max(1, Math.round(n / clamp(val, 2, n || 2)));
  const base = Math.floor(n / k),
    extra = n % k;
  return Array.from({ length: k }, (_, i) => base + (i < extra ? 1 : 0));
}
// Prøv mange blandinger og behold den med færrest forbudte par og færrest gentagelser.
function makeGroups(names, sizes, hist) {
  const av = avoidSet();
  // "skal være sammen": par, der havner i hver sin gruppe, koster lige så meget som et forbudt par
  const tog = grpTogether().filter((p) => names.includes(p[0]) && names.includes(p[1]));
  let best = null,
    bestScore = Infinity;
  for (let t = 0; t < 600; t++) {
    const sh = shuffle(names);
    const gs = [];
    let p = 0;
    sizes.forEach((s) => {
      gs.push(sh.slice(p, p + s));
      p += s;
    });
    let score = 0;
    for (const g of gs)
      for (let i = 0; i < g.length; i++)
        for (let j = i + 1; j < g.length; j++) {
          const k = pairKey(g[i], g[j]);
          if (av.has(k)) score += 1000;
          score += (hist[k] || 0) * 3;
        }
    if (tog.length) {
      const gi = {};
      gs.forEach((g, i) => g.forEach((n) => (gi[n] = i)));
      tog.forEach(([a, b]) => gi[a] !== gi[b] && (score += 1000));
    }
    if (score < bestScore) {
      best = gs;
      bestScore = score;
      if (score === 0) break;
    }
  }
  return best;
}
// Rollerne går på omgang blandt dem, der er her i dag – fraværende får ingen rolle
function rolesFor(g, round) {
  const R = cls().groups.roles,
    ab = typeof absentToday === "function" ? absentToday() : [],
    here = g.filter((n) => !ab.includes(n)),
    m = here.length;
  return g.map((n) => {
    const k = here.indexOf(n);
    if (k < 0) return [];
    const r = (((k + round) % m) + m) % m;
    const list = [];
    for (let j = r; j < R.length; j += m) list.push(R[j]);
    return list.length ? list : [{ i: "🙂", n: "Medspiller" }];
  });
}
// Kort besked øverst i Grupper og Makkere, når nogen er fraværende
function absentNote(extra) {
  const a = absentToday();
  if (!a.length) return "";
  return `<div class="ab-note">🚪 <b>${a.length} fraværende i dag:</b> ${esc(a.join(", "))}.${extra ? " " + extra : ""}<span class="sp"></span><button class="chip-btn" data-absedit>Ret fravær</button></div>`;
}

/* ---------- genfordel fraværende (kun i dag, 2.32) ----------
   Står en elev alene i en gruppe (resten er fraværende), flyttes eleven midlertidigt til den gruppe,
   der har færrest elever til stede – uden at bryde "må ikke være sammen". De faste grupper ændres ikke:
   fordelingen gælder kun i dag og kun for netop disse grupper (day().regroup = grupperne som tekst). */
const groupsSig = (sets) => JSON.stringify(sets || []);
function regroupCalc(sets) {
  const ab = absentToday();
  const out = sets.map((g) => g.slice());
  const here = (g) => g.filter((n) => !ab.includes(n));
  const av = grpAvoid();
  const clash = (n, g) => av.some(([a, b]) => (a === n && g.includes(b)) || (b === n && g.includes(a)));
  const moved = [];
  sets.forEach((g, gi) => {
    const h = here(g);
    if (g.length < 2 || h.length !== 1) return;
    const n = h[0];
    // mulige grupper: mindst 2 til stede (så eleven ikke kommer til at stå alene igen)
    const cand = out
      .map((x, i) => ({ i, k: here(x).length }))
      .filter((x) => x.i !== gi && x.k >= 2)
      .sort((a, b) => a.k - b.k || a.i - b.i);
    const to = cand.find((x) => !clash(n, here(out[x.i]))) || null;
    if (!to) return;
    out[gi] = out[gi].filter((x) => x !== n);
    out[to.i].push(n);
    moved.push([n, gi, to.i]);
  });
  return { sets: out, moved };
}
function regroupOn() {
  const G = cls().groups;
  return !!(G.sets && day().regroup && day().regroup === groupsSig(G.sets));
}
// Grupperne, som de skal vises i dag
function groupsShown() {
  const G = cls().groups;
  return regroupOn() ? regroupCalc(G.sets) : { sets: G.sets, moved: [] };
}
/* ---------- 🧩 matrixgrupper (2.55) ----------
   Ud fra stamgrupperne: hver matrixgruppe får én fra hver stamgruppe. Antallet af matrixgrupper =
   den største stamgruppe (kun dem, der er her i dag). Mindre stamgrupper fordeler deres huller, så
   matrixgrupperne bliver lige store. Rækkefølgen i stamgrupperne prøves på flere måder (fast frø),
   så "må ikke være sammen" så vidt muligt overholdes. Stamgrupperne ændres ikke.
   G.mx = { sig, on } – gælder kun de stamgrupper, den blev lavet til (sig). */
function matrixOf(sets) {
  const ab = absentToday();
  const S = sets.map((g) => g.filter((n) => !ab.includes(n)));
  const M = Math.max(0, ...S.map((g) => g.length));
  if (M < 2 || S.filter((g) => g.length).length < 2) return null;
  const avoid = grpAvoid();
  const seed = [...groupsSig(sets)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 233280, 7);
  let best = null;
  for (let t = 0; t < 120; t++) {
    const out = Array.from({ length: M }, () => []),
      from = {};
    let off = 0;
    S.forEach((g, gi) => {
      const order = t ? shuffleSeed(g, (seed + t * 7919 + gi * 131) % 233280) : g;
      order.forEach((n, k) => {
        out[(k + off) % M].push(n);
        from[n] = gi;
      });
      off += M - g.length;
    });
    const gi = {};
    out.forEach((g, i) => g.forEach((n) => (gi[n] = i)));
    const bad = avoid.filter(([a, b]) => gi[a] !== undefined && gi[a] === gi[b]).length;
    if (!best || bad < best.bad) best = { sets: out.filter((g) => g.length), from, bad };
    if (!bad) break;
  }
  return best;
}
const MX_L = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const mxNames = (n) => Array.from({ length: n }, (_, i) => "Matrixgruppe " + (MX_L[i] || i + 1));
const mxTag = (gi, big) => `<span class="mx-from" style="--mc:${COLORS[gi % COLORS.length]}" title="Fra stamgruppe ${gi + 1}"><i aria-hidden="true"></i>${big ? "Gruppe " : ""}${gi + 1}</span>`;
function mxState() {
  const G = cls().groups;
  if (!G.sets || !G.mx || typeof G.mx !== "object" || G.mx.sig !== groupsSig(G.sets)) return null;
  return G.mx;
}
const mxOn = () => !!(mxState() && mxState().on);
/* ---------- 🤝 gruppe-makkere (2.56) ----------
   Grupperne sættes sammen to og to (fx feedback eller fremlæggelse for hinanden). Grupperne ændres ikke.
   Grupper uden nogen til stede er ikke med. Ulige antal: de sidste tre grupper er sammen.
   "Bland igen" undgår så vidt muligt de makkere, grupperne havde sidst.
   G.gpair = { sig, pairs: [[gruppeindeks, …]], prev: ["a|b", …] } – gælder kun de grupper, den blev lavet til. */
function gpairMake(sets, prev = []) {
  const ab = absentToday();
  const idx = sets.map((g, i) => i).filter((i) => sets[i].some((n) => !ab.includes(n)));
  if (idx.length < 2) return null;
  const key = (a, b) => Math.min(a, b) + "|" + Math.max(a, b);
  let best = null;
  for (let t = 0; t < 60; t++) {
    const o = idx.slice();
    for (let i = o.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [o[i], o[j]] = [o[j], o[i]];
    }
    const pairs = [];
    for (let i = 0; i + 1 < o.length; i += 2) pairs.push([o[i], o[i + 1]]);
    if (o.length % 2) {
      if (pairs.length) pairs[pairs.length - 1].push(o[o.length - 1]);
      else pairs.push([o[0]]);
    }
    pairs.forEach((p) => p.sort((a, b) => a - b));
    pairs.sort((a, b) => a[0] - b[0]);
    const rep = pairs.reduce((s, p) => s + p.flatMap((a, i) => p.slice(i + 1).map((b) => key(a, b))).filter((k) => prev.includes(k)).length, 0);
    if (!best || rep < best.rep) best = { pairs, rep };
    if (!rep) break;
  }
  return best.pairs;
}
function gpairState() {
  const G = cls().groups;
  const P = G.gpair;
  if (!G.sets || !P || typeof P !== "object" || P.sig !== groupsSig(G.sets) || !Array.isArray(P.pairs)) return null;
  const n = G.sets.length;
  const pairs = P.pairs.filter((p) => Array.isArray(p) && p.length && p.every((i) => Number.isInteger(i) && i >= 0 && i < n));
  return pairs.length ? { ...P, pairs } : null;
}
const gpairOf = (gi) => {
  const P = gpairState();
  const p = P && P.pairs.find((x) => x.includes(gi));
  return p ? p.filter((x) => x !== gi) : null;
};
function gpairNew() {
  const G = cls().groups;
  const old = gpairState();
  const prev = old ? old.pairs.flatMap((p) => p.flatMap((a, i) => p.slice(i + 1).map((b) => Math.min(a, b) + "|" + Math.max(a, b)))) : [];
  const pairs = gpairMake(G.sets, prev);
  if (!pairs) return toast("Der skal være mindst to grupper med elever, der er her i dag.", "warn");
  checkpoint();
  G.gpair = { sig: groupsSig(G.sets), pairs };
  save();
  renderGrupper();
}
const gpairTxt = (P, names) => P.pairs.map((p) => p.map((i) => gName(names, i)).join(" + ")).join(" · ");
function gpairBox() {
  const P = gpairState();
  if (!P) return "";
  const G = cls().groups;
  return `<div class="infobox gp-box"><span>🤝 <b>Gruppe-makkere:</b> ${esc(gpairTxt(P, G.names))}</span><span class="sp"></span><button class="chip-btn" data-gr="gpairNew" title="Nye gruppe-makkere">🔀 Bland igen</button><button class="chip-btn" data-gr="gpairBoard">📺 På tavlen</button><button class="icon-btn xs" data-gr="gpairOff" title="Fjern gruppe-makkerne" aria-label="Fjern gruppe-makkerne">✕</button></div>`;
}
function gpairBoardHtml() {
  const P = gpairState();
  if (!P) return "";
  const G = cls().groups,
    ab = absentToday();
  return `<div class="gpairs ${P.pairs.length > 4 ? "dense" : ""}">${P.pairs
    .map(
      (p) => `<div class="gpair"><div class="gpair-h">🤝 ${p.map((i) => esc(gName(G.names, i))).join(" + ")}</div><div class="gmini big">${p
        .map((i) => {
          const col = COLORS[i % COLORS.length];
          return `<div class="gmc" style="--gc:${col};--gs:${SOFT(col)}"><div class="gmc-h"><span class="gc-no">${i + 1}</span><b>${esc(gName(G.names, i))}</b></div>${G.sets[i]
            .map((n) => `<div class="gmc-n ${ab.includes(n) ? "away" : ""}" data-tvn="${esc(n)}"><span>${esc(n)}</span></div>`)
            .join("")}</div>`;
        })
        .join("")}</div></div>`,
    )
    .join("")}</div>`;
}
function regroupNote() {
  const G = cls().groups;
  if (!G.sets) return "";
  if (regroupOn()) {
    const { moved } = groupsShown();
    return `<div class="infobox rg-note">🔀 <b>Kun i dag:</b> ${
      moved.length
        ? moved.map(([n, a, b]) => `${esc(n)} er med i ${esc(gName(G.names, b))} (fra ${esc(gName(G.names, a))})`).join(", ") + "."
        : "ingen skal flyttes lige nu."
    } De faste grupper er ikke ændret.<span class="sp"></span><button class="chip-btn" data-gr="regroupOff">↺ Brug de faste grupper</button></div>`;
  }
  const ab = absentToday();
  const thin = G.sets.some((g) => g.length > 1 && g.filter((n) => !ab.includes(n)).length === 1);
  return thin && regroupCalc(G.sets).moved.length
    ? `<div class="infobox rg-note">Nogen står alene i deres gruppe i dag.<span class="sp"></span><button class="b soft" data-gr="regroup">🔀 Genfordel fraværende (kun i dag)</button></div>`
    : "";
}

/* ---------- faste grupper ---------- */
function renderGroups() {
  const G = cls().groups,
    S = cls().students;
  const nHere = S.filter((n) => !isAbsent(n)).length; // nye grupper laves kun af dem, der er her (2.51)
  const sizes = groupSizes(nHere, G.mode, G.val);
  let h = `<div class="grp-layout"><div class="grp-main">`;
  // forløb i gang med faste grupper
  const acg = typeof activeCourseGroups === "function" && !G.fromCourse ? activeCourseGroups() : [];
  if (acg.length && S.length)
    h += acg
      .map(
        (c) =>
          `<div class="infobox cg-hint">🗺️ Forløbet <b>${esc(c.title)}</b> er i gang og har faste grupper.<span class="sp"></span><button class="b show soft" data-cgshow="${c.id}">📺 Vis dem</button><button class="b soft" data-cgedit="${c.id}">✏️ Ret dem her</button></div>`,
      )
      .join("");
  if (!S.length)
    h += `<div class="card"><p class="empty-s">Skriv elevernes navne under <a href="#" data-go="elever">Elever</a> først.</p></div>`;
  else if (!G.sets) {
    h += `<div class="card hero-s"><div class="hero-ico">👥</div><h2>Ingen grupper endnu</h2><p class="muted">${nHere} elever${nHere < S.length ? " (til stede i dag)" : ""} bliver til ${sizes.length} grupper (${[...new Set(sizes)].sort().join(" eller ")} i hver).</p><button class="b fun big" data-gr="make">✨ Lav grupper</button><p class="small muted" style="margin:8px 0 0">eller <button class="chip-btn" data-gr="fromSeats" title="Dem, der sidder ved samme bord i denne uges pladsplan">🪑 Brug bordene fra pladsplanen</button></p></div>`;
  } else {
    const missing = S.filter((n) => !G.sets.flat().includes(n) && !isAbsent(n));
    const awayOut = S.filter((n) => !G.sets.flat().includes(n) && isAbsent(n));
    const stale = G.sets.flat().filter((n) => !S.includes(n));
    const savedAs = savedMatch();
    // grupper åbnet fra et forløb: ændringer gemmes tilbage i forløbet
    const fc = G.fromCourse && cls().courses.find((x) => x.id === G.fromCourse);
    if (G.fromCourse && !fc) delete G.fromCourse;
    if (fc) {
      fc.groups = Object.assign(fc.groups || {}, { sets: G.sets.map((x) => x.slice()), names: (G.names || []).slice(), round: G.round });
      h += `<div class="infobox cg-edit">🗺️ Du retter de faste grupper til forløbet <b>${esc(fc.title)}</b>. Ændringerne gemmes i forløbet.<span class="sp"></span><button class="b soft" data-gr="cgdone">✓ Færdig</button></div>`;
    }
    h += absentNote("De er streget over i grupperne, og deres roller går videre til de andre.");
    h += `<div class="grp-bar">
      <button class="b primary big" data-gr="make" title="Lav et nyt forslag til grupper">🔀 Nye grupper</button>
      <span class="sp"></span>
      <button class="b big" data-gr="board">📺 Vis for klassen</button>
      ${savedAs ? "" : `<button class="b big" data-gr="save">💾 Gem</button>`}
      <details class="menu"><summary class="icon-btn" title="Flere valg" aria-label="Flere valg">⋯</summary><div class="menu-pop">
        <button data-gr="present" title="Træk en gruppe, der ikke har fremlagt endnu">🎤 Hvem fremlægger?</button>
        <button data-gr="why" title="Nye par, regler og fravær">ℹ️ Hvorfor disse grupper?</button>
        <div class="sep"></div>
        <button data-gr="share">📤 Del med andre hold</button>
        <button data-gr="print">🖨 Udskriv</button>
        ${savedAs ? `<button data-gr="save">💾 Gem under et andet navn</button>` : ""}
        <div class="sep"></div>
        <button data-gr="addG">➕ Tilføj en tom gruppe</button>
        <button data-gr="fromSeats" title="Dem, der sidder ved samme bord i denne uges pladsplan">🪑 Grupper fra pladsplanen (samme bord)</button>
        <button data-gr="hist">📊 Gruppehistorik – hvem har været sammen?</button>
        <button data-gr="cl">🤝 Start en CL-struktur med grupperne</button>
        <button data-gr="matrix" title="Nye grupper med én fra hver af de nuværende grupper (stamgrupper)">🧩 Matrixgrupper – én fra hver gruppe</button>
        <button data-gr="gpairNew" title="Sæt grupperne sammen to og to, fx til feedback eller fremlæggelse for hinanden">🤝 Gruppe-makkere – grupper to og to</button>
        <div class="sep"></div><button data-gr="clear" class="danger">🗑 Fjern grupperne</button>
      </div></details>
    </div>
    <p class="grp-status">${savedAs ? `<span class="grp-saved">✓ Gemt som “${esc(savedAs.name)}”</span>` : `<span class="grp-unsaved">● Ikke gemt endnu</span>`}</p>`;
    if (missing.length || stale.length)
      h += `<div class="infobox">${missing.length ? `Ikke i en gruppe: <b>${missing.map(esc).join(", ")}</b>. ` : ""}${stale.length ? `Ikke længere i klassen: <b>${stale.map(esc).join(", ")}</b>. ` : ""}<button class="b soft" data-gr="fix">Ret automatisk</button></div>`;
    if (awayOut.length) h += `<p class="grp-status grp-away">🚪 Fraværende i dag og ikke med i grupperne: ${awayOut.map(esc).join(", ")}</p>`;
    G.names = G.names || [];
    const mxs = mxState();
    if (mxs)
      h += `<div class="mx-seg" role="group" aria-label="Vis"><button class="chip-btn ${mxs.on ? "" : "on"}" data-gr="stam" aria-pressed="${!mxs.on}">👥 Stamgrupper</button><button class="chip-btn ${mxs.on ? "on" : ""}" data-gr="matrix" aria-pressed="${mxs.on}">🧩 Matrixgrupper</button></div>`;
    if (mxs && mxs.on) {
      const M = matrixOf(G.sets);
      if (M) {
        h += `<p class="help">Hver matrixgruppe har én fra hver stamgruppe – tallet ved navnet er stamgruppen. Stamgrupperne er ikke ændret.${absentToday().length ? " Fraværende er ikke med." : ""}</p>`;
        h += groupIssuesBox(M.sets);
        h += groupCards(M.sets, null, false, mxNames(M.sets.length), [], M.from);
        h += `</div><aside class="grp-side">${savedCard()}${groupSettings(sizes)}</aside></div>`;
        return h;
      }
    }
    h += `<p class="help">Klik på to elever for at bytte dem. Klik på en elev og derefter på ➕ ved en gruppe for at flytte eleven.</p>`;
    const shown = groupsShown();
    h += gpairBox();
    h += regroupNote();
    h += groupIssuesBox(shown.sets);
    h += groupCards(shown.sets, G.round, false, G.names, shown.moved);
  }
  h += `</div><aside class="grp-side">${savedCard()}${groupSettings(sizes)}</aside></div>`;
  return h;
}
function savedCard() {
  const S = cls().groups.saved || [];
  return `<div class="card"><h3>💾 Gemte grupper</h3>${
    S.length
      ? `<div class="saved">${S.map(
          (
            s,
            i,
          ) => `<div class="sv"><div class="sv-t"><b>${esc(s.name)}</b><small>${s.sets.length} grupper · ${s.date.split("-").reverse().slice(0, 2).join("/")}</small></div>
          <button class="icon-btn xs" data-grsv="show" data-i="${i}" title="Vis for klassen">📺</button><button class="chip-btn" data-grsv="use" data-i="${i}" title="Brug disse grupper">Brug</button><button class="icon-btn xs" data-grsv="del" data-i="${i}" title="Slet">🗑</button></div>`,
        ).join("")}</div>`
      : `<p class="small muted" style="margin:0">Tryk på 💾 Gem for at gemme de nuværende grupper, fx “Engelsk-grupper” eller “Læsegrupper”. Så kan du hente dem frem igen senere.</p>`
  }</div>`;
}
// Tavlevisning af grupper med egne knapper, så man kan skifte runde uden at lukke tavlen
let gbd = null;
// sets = null: klassens grupper (følger med, når de ændres). Ellers faste grupper: gemte (savedIdx) eller et forløbs (names).
function showGroupBoard(sets, round, title, savedIdx, names, from) {
  gbd = { sets, round, title, savedIdx, names, from };
  renderGroupBoard();
}
function renderGroupBoard() {
  const G = cls().groups;
  const live = !gbd.sets;
  const sets = live ? groupsShown().sets || [] : gbd.sets,
    round = live ? G.round : gbd.round || 0,
    names = live ? G.names || [] : gbd.savedIdx !== undefined ? (G.saved[gbd.savedIdx] || {}).names || [] : gbd.names || [];
  boardHtml(
    `${esc(gbd.title)}`,
    gbd.from
      ? `<p class="gbd-mx">Én fra hver stamgruppe – tallet er din stamgruppe.</p>` + groupCards(sets, null, true, names, [], gbd.from)
      : `<div class="gbd-ctl">${live ? `<button class="b soft" data-gbd="present">🎤 Hvem fremlægger?</button>` : ""}${G.roles.length ? `<button class="b soft" data-gbd="roles">${G.showRoles ? "🙈 Skjul roller" : "🎭 Vis roller"}</button>` : ""}</div>` +
          groupCards(sets, G.showRoles ? round : null, true, names),
  );
}
$("bdGrid").addEventListener("click", (e) => {
  const b = e.target.closest("[data-gbd]");
  if (!b || !gbd) return;
  const G = cls().groups;
  if (b.dataset.gbd === "present") return presentPick();
  if (b.dataset.gbd === "roles") {
    G.showRoles = !G.showRoles;
    save();
  }
  renderGroupBoard();
});
const gName = (names, gi) => (names && names[gi] && names[gi].trim()) || "Gruppe " + (gi + 1);
// Hvilke regler er ikke overholdt i disse grupper? Giver beskeder og en liste over elever pr. navn
function groupRuleIssues(sets) {
  const gi = {};
  sets.forEach((g, i) => g.forEach((n) => (gi[n] = i)));
  const bad = new Map(),
    msgs = [];
  const flag = (n, why) => bad.set(n, (bad.get(n) || []).concat(why));
  grpAvoid().forEach(([a, b]) => {
    if (gi[a] !== undefined && gi[a] === gi[b]) {
      msgs.push([a, b, `er i samme gruppe, men må ikke være sammen`]);
      flag(a, `må ikke være sammen med ${b}`);
      flag(b, `må ikke være sammen med ${a}`);
    }
  });
  grpTogether().forEach(([a, b]) => {
    if (gi[a] !== undefined && gi[b] !== undefined && gi[a] !== gi[b]) {
      msgs.push([a, b, `skal være sammen, men er i hver sin gruppe`]);
      flag(a, `skal være sammen med ${b}`);
      flag(b, `skal være sammen med ${a}`);
    }
  });
  return { bad, msgs };
}
function groupIssuesBox(sets) {
  const { msgs } = groupRuleIssues(sets);
  if (!msgs.length) return "";
  return `<div class="warnbox grp-warn"><b>⚠ ${msgs.length === 1 ? "1 regel kunne" : msgs.length + " regler kunne"} ikke overholdes</b> – eleverne er markeret med rødt. Prøv 🔀 Nye grupper, eller byt selv ved at klikke på to elever.<br>${msgs
    .map(
      ([a, b, t]) =>
        `<span class="badname">${esc(a)}</span> og <span class="badname">${esc(b)}</span> ${t}`,
    )
    .join("<br>")}</div>`;
}
function groupCards(sets, round, big, names, moved = [], from = null) {
  // from (matrixgrupper, 2.55): navn → stamgruppens nummer; kortene kan ikke rettes
  const fixed = big || !!from;
  const tmp = new Set(moved.map((m) => m[0]));
  // på tavlen for klassen vises ingen røde markeringer
  const issues = big ? { bad: new Map() } : groupRuleIssues(sets);
  const noRoles = round === null;
  if (noRoles) round = 0;
  // På tavlen skal alle grupper kunne ses på én gang: beregn kolonner og skriftstørrelse
  let fit = "";
  if (big) {
    const n = sets.length,
      maxM = Math.max(1, ...sets.map((s) => s.length));
    const cols = n <= 3 ? n : n <= 8 ? Math.ceil(n / 2) : Math.ceil(n / 3);
    const rows = Math.ceil(n / cols);
    // smalle kort med roller: rollerne kommer på en linje under navnet
    const lf = !noRoles && cols >= 5 ? 1.7 : 1;
    const line = clamp((62 / rows - 5) / (maxM * lf + 1), 2.4, 6.5);
    // længste navn (i tegn) – navnene gøres mindre, så de altid kan være i kortet
    const nl = Math.max(4, ...sets.flat().map((x) => String(x).length));
    fit = ` style="grid-template-columns:repeat(${cols},minmax(0,1fr));--gl:${line.toFixed(2)}vh;--nl:${nl}"`;
  }
  return `<div class="gcards ${big ? "big" : ""} ${big && sets.length > 10 ? "dense" : ""}"${fit}>${sets
    .map((g, gi) => {
      // matrixgrupper er neutrale, så farverne kun viser stamgrupperne
      const col = from ? "#8b85a8" : COLORS[gi % COLORS.length];
      const roles = rolesFor(g, round);
      const warn = !big && g.some((n) => issues.bad.has(n));
      const ab = absentToday(),
        here = g.filter((n) => !ab.includes(n)).length,
        thin = !big && g.length > 1 && here <= 1;
      return `<div class="gcard" style="--gc:${col};--gs:${SOFT(col)}"><div class="gc-head"><span class="gc-no" title="${from ? esc(gName(names, gi)) : "Gruppe " + (gi + 1)}">${from ? MX_L[gi] || gi + 1 : gi + 1}</span>${
        fixed || !names
          ? `<b title="${esc(gName(names, gi))}">${esc(gName(names, gi))}</b>`
          : `<input class="gc-name" data-grname="${gi}" value="${esc(gName(names, gi))}" title="Klik for at give gruppen et navn" aria-label="Gruppens navn">`
      }${!from && sets === cls().groups.sets && gpairOf(gi) ? `<span class="gp-tag" title="Gruppe-makker">🤝 ${gpairOf(gi).map((x) => x + 1).join(" + ")}</span>` : ""}${presDone(sets).includes(gi) ? `<span class="pres-tag" title="Har fremlagt">🎤</span>` : ""}${warn ? `<span title="En regel er ikke overholdt i denne gruppe">⚠️</span>` : ""}${thin ? `<span class="away-tag" title="Næsten alle i gruppen er fraværende i dag">${here ? "kun 1 her" : "ingen her"}</span>` : ""}${fixed ? "" : `<button class="icon-btn xs" data-grmove="${gi}" title="Flyt den valgte elev hertil">➕</button>`}</div>
      ${g
        .map(
          (n, k) =>
            `<div class="gm ${grpSel === n && !big ? "sel" : ""} ${issues.bad.has(n) ? "bad" : ""} ${ab.includes(n) ? "away" : ""}" ${big ? `data-tvn="${esc(n)}"` : from ? "" : `data-grn="${esc(n)}"`} ${issues.bad.has(n) ? `title="${esc(n)} ${esc(issues.bad.get(n).join(" og "))}"` : ab.includes(n) ? 'title="Fraværende i dag"' : ""}><span class="gm-n">${issues.bad.has(n) ? "⚠ " : ""}${esc(n)}${tmp.has(n) && !big ? ` <span class="away-tag rg-tag" title="Kun i dag – gruppen er fraværende">kun i dag</span>` : ""}</span><span class="gm-r">${from && from[n] !== undefined ? mxTag(from[n], big) : ab.includes(n) ? `<span class="away-tag">🚪 ikke her i dag</span>` : noRoles ? "" : roles[k].map((r) => `<span title="${esc(r.n)}">${r.i} ${big ? esc(r.n) : `<small>${esc(r.n)}</small>`}</span>`).join(" ")}</span></div>`,
        )
        .join("")}
      ${g.length ? "" : `<div class="small muted">Tom</div>`}</div>`;
    })
    .join("")}</div>`;
}
function groupSettings(sizes) {
  const G = cls().groups,
    S = cls().students;
  const nHere = S.filter((n) => !isAbsent(n)).length;
  return `<div class="card"><h3>Størrelse</h3>
    <div class="seg mini" style="margin-bottom:8px"><button data-grmode="size" class="${G.mode === "size" ? "on" : ""}">Elever pr. gruppe</button><button data-grmode="count" class="${G.mode === "count" ? "on" : ""}">Antal grupper</button></div>
    <div class="row"><button class="icon-btn" data-grval="-1">−</button><b class="bignum">${G.val}</b><button class="icon-btn" data-grval="1">+</button><span class="small muted">${nHere ? `= ${sizes.length} grupper${nHere < S.length ? " i dag" : ""}` : ""}</span></div>
    <p class="small muted" style="margin:8px 0 0">Gælder, næste gang du laver grupper.</p></div>
  <div class="card"><h3>Roller</h3><p class="small muted" style="margin-top:-4px">Hver elev i gruppen får en rolle. Nye grupper giver nye roller.</p>
    <div class="roles">${G.roles.map((r, i) => `<span class="role"><input class="r-ico" value="${esc(r.i)}" data-rolei="${i}" aria-label="Ikon"><input value="${esc(r.n)}" data-rolen="${i}" aria-label="Rolle"><button class="icon-btn xs" data-roledel="${i}" title="Fjern">✕</button></span>`).join("")}</div>
    <div class="row" style="margin-top:8px"><button class="chip-btn" data-roleadd>➕ Rolle</button><button class="chip-btn" data-rolereset>↺ Standard</button></div></div>
  ${avoidCard()}`;
}
function avoidCard() {
  const S = cls()
    .students.slice()
    .sort((a, b) => a.localeCompare(b, "da"));
  const opts = S.map((n) => `<option>${esc(n)}</option>`).join("");
  const c = cls(),
    on = !!c.ruleShare;
  const chip = (t, p, i) =>
    on ? `<button class="rs-chip rs-${ruleScope(t, p)}" data-rscope="${t}" data-i="${i}" title="Hvor gælder reglen? Klik for at skifte">${RS_TXT[ruleScope(t, p)]}</button>` : "";
  const pills = (t, L, del) =>
    L.map((p, i) => `<span class="pill">${esc(p[0])} · ${esc(p[1])}${chip(t, p, i)}<button data-${del}="${i}" title="Fjern">×</button></span>`).join("") ||
    `<span class="small muted">Ingen endnu.</span>`;
  const share = on
    ? `<div class="card rs-on"><h3>🔗 Fælles regler med Pladser</h3><p class="small muted" style="margin:-4px 0 8px">Reglerne herunder er de samme som under 🪑 Pladser → Regler. Ændrer du dem ét sted, ændres de begge steder. Mærket ved hver regel viser, hvor den gælder.</p><button class="b ghost" data-rshare="0">Slå fælles regler fra</button></div>`
    : `<div class="card"><h3>🔗 Regler fra Pladser</h3><p class="small muted" style="margin:-4px 0 8px">Brug de samme regler som i pladsplanen, så elever, der ikke må sidde sammen, heller ikke kommer i samme gruppe.</p><div class="row" style="gap:8px;flex-wrap:wrap"><button class="b soft" data-rshare="1" title="Én liste med regler for både grupper og pladser">🔗 Gør reglerne fælles</button><button class="b ghost" data-rulesfromplads title="Kopiér reglerne én gang">📥 Hent én gang</button></div></div>`;
  return `${share}
  <div class="card"><h3>🤝 Skal være sammen</h3><p class="small muted" style="margin-top:-4px">${on ? "Fælles for grupper og pladser." : "Gælder grupper."}</p>
    <div class="row"><select id="tgA" aria-label="Første elev, der skal være sammen">${opts}</select><span>+</span><select id="tgB" aria-label="Anden elev, der skal være sammen">${opts}</select><button class="b soft" data-tgadd>Tilføj</button></div>
    <div class="pills">${pills("tg", c.together, "tgdel")}</div></div>
  <div class="card"><h3>🚫 Må ikke være sammen</h3><p class="small muted" style="margin-top:-4px">${on ? "Fælles for grupper, makkere og pladser." : "Gælder både grupper og makkere."}</p>
    <div class="row"><select id="avA" aria-label="Første elev, der ikke må være sammen">${opts}</select><span>+</span><select id="avB" aria-label="Anden elev, der ikke må være sammen">${opts}</select><button class="b soft" data-avadd>Tilføj</button></div>
    <div class="pills">${pills("av", c.avoid, "avdel")}</div></div>`;
}
function histAdd(sets, d) {
  const G = cls().groups;
  for (const g of sets)
    for (let i = 0; i < g.length; i++)
      for (let j = i + 1; j < g.length; j++) {
        const k = pairKey(g[i], g[j]);
        G.hist[k] = Math.max(0, (G.hist[k] || 0) + d);
        if (!G.hist[k]) delete G.hist[k];
      }
}
function groupsCommit(sets) {
  const G = cls().groups;
  // Et forslag, der ikke blev brugt (ingen runde, ikke gemt), skal ikke tælle som "har været sammen"
  if (G.sets && G.draft) histAdd(G.sets, -1);
  G.prev = G.sets;
  G.sets = sets;
  G.draft = true;
  histAdd(sets, 1);
  G.histIn = setKey(sets); // disse grupper tæller selv med i historikken (bruges af "Hvorfor disse grupper?")
}
// Er de nuværende grupper gemt? (samme elever i samme grupper, uanset rækkefølge)
const setKey = (sets) =>
  sets
    .map((s) => s.slice().sort().join("|"))
    .sort()
    .join("§");
function savedMatch() {
  const G = cls().groups;
  if (!G.sets) return null;
  const k = setKey(G.sets);
  return (G.saved || []).find((s) => setKey(s.sets) === k) || null;
}
function printGroups() {
  const G = cls().groups;
  printHtml(
    `<h1>${esc(cls().name)} · Grupper</h1>${groupCards(G.sets, G.round, true, G.names || [])}`,
    "Grupper",
  );
}

/* ---------- makkerkort ---------- */
const SYMBOLS =
  "🍎 🍌 🍇 🍓 🍒 🥝 🍍 🥥 🌵 🌻 🌈 ⭐ 🌙 ⚡ 🔥 💧 🍀 🎈 🎨 🎸 ⚽ 🏀 🚀 🐶 🐱 🐸 🐼 🦊 🦁 🐙 🐢 🦋 🐝 🦄 🐳 🍩".split(
    " ",
  );
function makePairs(names, hist) {
  const av = avoidSet();
  let best = null,
    bestScore = Infinity;
  for (let t = 0; t < 400; t++) {
    const left = shuffle(names),
      out = [];
    let score = 0;
    while (left.length > 1) {
      const a = left.shift();
      let bi = 0,
        bs = Infinity;
      for (let i = 0; i < left.length; i++) {
        const k = pairKey(a, left[i]);
        const s = (av.has(k) ? 1000 : 0) + (hist[k] || 0) * 10 + Math.random();
        if (s < bs) {
          bs = s;
          bi = i;
        }
      }
      score += Math.floor(bs);
      out.push([a, left.splice(bi, 1)[0]]);
    }
    if (left.length) {
      // ulige antal: den sidste kommer med i den makkergruppe, der passer bedst
      let bi = 0,
        bs = Infinity;
      out.forEach((p, i) => {
        const s = p.reduce(
          (s2, x) =>
            s2 + (av.has(pairKey(x, left[0])) ? 1000 : 0) + (hist[pairKey(x, left[0])] || 0) * 10,
          0,
        );
        if (s < bs) {
          bs = s;
          bi = i;
        }
      });
      if (out.length) {
        out[bi].push(left[0]);
        score += bs;
      } else out.push([left[0]]);
    }
    if (score < bestScore) {
      best = out;
      bestScore = score;
      if (score === 0) break;
    }
  }
  return best;
}
function pairCards(pairs, big) {
  const symOrder = shuffleSeed(SYMBOLS, cls().pairs.round);
  const av = avoidSet();
  return `<div class="pcards ${big ? "big" : ""}">${pairs
    .map((p, i) => {
      const col = COLORS[i % COLORS.length];
      let bad = false;
      for (let a = 0; a < p.length; a++)
        for (let b = a + 1; b < p.length; b++) if (av.has(pairKey(p[a], p[b]))) bad = true;
      bad = bad && !big;
      return `<div class="pcard ${bad ? "bad" : ""}" style="--gc:${col};--gs:${SOFT(col)}" ${bad ? 'title="Disse elever må ikke være sammen"' : ""}><span class="p-sym">${bad ? "⚠" : symOrder[i % symOrder.length]}</span><div class="p-names">${p.map((n) => `<span class="${bad ? "badname" : ""} ${absentToday().includes(n) ? "away" : ""}"${big ? ` data-tvn="${esc(n)}"` : ""}${absentToday().includes(n) ? ' title="Fraværende i dag"' : ""}>${esc(n)}</span>`).join("<i>+</i>")}</div></div>`;
    })
    .join("")}</div>`;
}
function shuffleSeed(arr, seed) {
  const a = arr.slice();
  let s = (seed * 9301 + 49297) % 233280;
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280;
    const j = Math.floor((s / 233280) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function renderPairs() {
  const P = cls().pairs,
    S = cls().students,
    ab = absentToday();
  const repeats = P.cur
    ? P.cur.filter((p) => p.length > 1 && (P.hist[pairKey(p[0], p[1])] || 0) > 1).length
    : 0;
  let h = `<div class="grp-layout"><div class="grp-main">`;
  if (!S.length)
    h += `<div class="card"><p class="empty-s">Skriv elevernes navne under <a href="#" data-go="elever">Elever</a> først.</p></div>`;
  else {
    h += `<div class="toolbar-s"><button class="b fun big" data-pr="new">🎲 Nye makkere</button><button class="b soft" data-pr="fromSeats" title="Makkerne er dem, der sidder ved siden af hinanden i denne uges pladsplan">🪑 Sidemakkere</button><button class="b ghost" data-pr="hist" title="Hvem har været makkere sammen?">📊 Historik</button>${P.cur ? `<span class="chip">Runde ${P.round}</span><span class="chip ${repeats ? "warnchip" : "okchip"}">${repeats ? repeats + " par har prøvet det før" : "✓ Ingen gentagelser"}</span>` : ""}<span class="sp"></span>
      ${P.cur ? `<button class="b show soft" data-pr="board">📺 Tavle</button>` : ""}
      <details class="menu"><summary class="b soft">🖨 Makkerkort</summary><div class="menu-pop">
        <button data-pr="printNames" ${P.cur ? "" : "disabled"}>🃏 Kort med navne (de nuværende par)</button>
        <button data-pr="printBlank">🎴 Kort uden navne – del dem tilfældigt ud</button>
        <div class="hint">Makkerne finder hinanden ved at lede efter samme tegn og farve.</div>
      </div></details>
      <details class="menu"><summary class="icon-btn" title="Mere">⋯</summary><div class="menu-pop"><button data-pr="reset" class="danger">↺ Glem tidligere makkere</button></div></details></div>
      <label class="small chk" style="margin:-4px 0 12px;display:inline-flex"><input type="checkbox" data-pr="skip" ${P.skipAbsent ? "checked" : ""}> Spring elever over, der er markeret fraværende i dag${ab.length ? ` (${ab.length})` : ""}</label>${absentNote(P.cur && P.cur.flat().some((n) => ab.includes(n)) ? "Tryk på 🎲 Nye makkere for at lave par uden dem." : "")}`;
    h += P.cur
      ? pairCards(P.cur, false)
      : `<div class="card hero-s"><div class="hero-ico">🃏</div><h2>Tryk på “Nye makkere”</h2><p class="muted">Programmet husker, hvem der har været makkere før, og undgår gentagelser.</p></div>`;
  }
  h += `</div><aside class="grp-side">${pairStats()}${avoidCard()}</aside></div>`;
  return h;
}
function pairStats() {
  const P = cls().pairs,
    S = cls().students;
  const total = (S.length * (S.length - 1)) / 2;
  const met = Object.keys(P.hist).filter((k) => {
    const [a, b] = k.split("|");
    return S.includes(a) && S.includes(b);
  }).length;
  return `<div class="card"><h3>Makker-overblik</h3><div class="big-stat">${total ? Math.round((met / total) * 100) : 0}%</div><p class="small muted" style="margin:2px 0 0">af alle mulige makkerpar har arbejdet sammen (${met} af ${total}).</p></div>`;
}
function printPairs(withNames) {
  let cards = [];
  if (withNames) {
    const sy = shuffleSeed(SYMBOLS, cls().pairs.round);
    cls().pairs.cur.forEach((p, i) =>
      p.forEach((n) => cards.push({ s: sy[i % sy.length], c: COLORS[i % COLORS.length], n })),
    );
  } else {
    const n = cls().students.length || 24;
    const sy = shuffle(SYMBOLS);
    for (let i = 0; i < Math.floor(n / 2); i++)
      for (let k = 0; k < 2; k++)
        cards.push({ s: sy[i % sy.length], c: COLORS[i % COLORS.length] });
    if (n % 2) cards.push({ s: sy[0], c: COLORS[0] });
    cards = shuffle(cards);
  }
  printHtml(
    `<div class="mk-sheet">${cards.map((c) => `<div class="mk" style="--gc:${c.c};--gs:${SOFT(c.c)}"><div class="mk-s">${c.s}</div>${c.n ? `<div class="mk-n">${esc(c.n)}</div>` : ""}<div class="mk-t">Find din makker med samme tegn!</div></div>`).join("")}</div>`,
    "Makkerkort",
  );
}

/* ---------- tegning og klik ---------- */
function renderGrupper() {
  document
    .querySelectorAll("#grpSeg button")
    .forEach((b) => b.classList.toggle("on", b.dataset.g === grpView));
  $("grpBody").innerHTML = grpView === "groups" ? renderGroups() : renderPairs();
}
RENDER.grupper = renderGrupper;
$("grpSeg").onclick = (e) => {
  const b = e.target.closest("[data-g]");
  if (!b) return;
  grpView = b.dataset.g;
  grpSel = null;
  renderGrupper();
};
function boardHtml(title, inner) {
  const was = boardOpen();
  openBoard(); // fokus, inert og fuld skærm som den almindelige tavle
  bdCustom = true;
  if (!was) document.body.style.overflow = "hidden";
  $("bdTitle").textContent = cls().name;
  $("bdPick").innerHTML = "";
  $("bdGrid").dataset.n = 1;
  $("bdGrid").innerHTML = `<div class="bd-pane wide"><h2 class="bd-h">${title}</h2>${inner}</div>`;
}
$("grpBody").addEventListener("click", async (e) => {
  const G = cls().groups,
    P = cls().pairs;
  const t = e.target;
  const gr = t.closest("[data-gr]");
  if (gr) {
    const a = gr.dataset.gr;
    if (a === "make") {
      if (
        G.sets &&
        !G.draft &&
        !savedMatch() &&
        !(await confirmBox(
          "Lav nye grupper? De nuværende grupper er ikke gemt og bliver erstattet.",
          "Lav nye",
        ))
      )
        return;
      // fraværende i dag kommer ikke med i grupperne (2.51)
      const here = cls().students.filter((n) => !isAbsent(n));
      if (!here.length) return toast("Alle er markeret fraværende i dag – der er ingen at lave grupper med.");
      const nAb = cls().students.length - here.length;
      checkpoint();
      groupsCommit(makeGroups(here, groupSizes(here.length, G.mode, G.val), G.hist));
      G.round = 0;
      if (typeof confetti === "function") confetti();
      grpSel = null;
      save();
      toast(
        nAb
          ? `Nyt forslag ✨ ${nAb === 1 ? "1 fraværende elev er" : nAb + " fraværende elever er"} ikke med.`
          : "Nyt forslag ✨ Tryk 🔀 igen for et andet, eller ↶ Fortryd for det forrige.",
      );
    }
    if (a === "matrix" || a === "stam") {
      if (a === "matrix" && !matrixOf(G.sets)) return toast("Der skal være mindst to grupper med mindst to elever for at lave matrixgrupper.", "warn");
      G.mx = { sig: groupsSig(G.sets), on: a === "matrix" };
      save();
      const det = gr.closest("details");
      if (det) det.open = false;
      return renderGrupper();
    }
    if (a === "gpairNew") {
      const det = gr.closest("details");
      if (det) det.open = false;
      return gpairNew();
    }
    if (a === "gpairOff") {
      checkpoint();
      delete G.gpair;
      save();
      return renderGrupper();
    }
    if (a === "gpairBoard") {
      if (!gpairState()) return;
      gbd = null;
      return boardHtml("🤝 Gruppe-makkere", gpairBoardHtml());
    }
    if (a === "fromSeats") return groupsFromSeats();
    if (a === "why") return groupsExplainModal();
    if (a === "cl") return clModal({});
    if (a === "hist") return histModal("g");
    if (a === "present") return presentPick();
    if (a === "regroup") {
      checkpoint();
      day().regroup = groupsSig(G.sets);
      save();
      const n = groupsShown().moved.length;
      toast(`🔀 ${n === 1 ? "1 elev er" : n + " elever er"} flyttet – kun i dag. De faste grupper er ikke ændret.`);
    }
    if (a === "regroupOff") {
      checkpoint();
      delete day().regroup;
      save();
    }
    if (a === "cgdone") {
      delete G.fromCourse;
      save();
      return renderGrupper();
    }
    if (a === "addG") {
      checkpoint();
      G.sets.push([]);
      save();
    }
    if (a === "clear") {
      checkpoint();
      G.sets = null;
      delete G.fromCourse;
      save();
    }
    if (a === "fix") {
      checkpoint();
      const S = cls().students;
      G.sets = G.sets.map((g) => g.filter((n) => S.includes(n)));
      S.filter((n) => !G.sets.flat().includes(n) && !isAbsent(n)).forEach((n) => {
        G.sets.sort((x, y) => x.length - y.length)[0].push(n);
      });
      save();
    }
    if (a === "print") return printGroups();
    if (a === "share") return shareModal();
    if (a === "board") {
      if (mxOn()) {
        const M = matrixOf(G.sets);
        if (M) return showGroupBoard(M.sets, null, "🧩 Matrixgrupper", undefined, mxNames(M.sets.length), M.from);
      }
      logRoles(groupsShown().sets, G.round, G.fromCourse ? "c:" + G.fromCourse : "g");
      return showGroupBoard(null, null, "👥 Grupper");
    }
    if (a === "save") {
      const def = "Grupper " + today().split("-").reverse().slice(0, 2).join("/");
      const m = openModal(
        `<h3>Gem grupperne</h3><input type="text" id="svName" value="${esc(def)}" style="width:100%"><p class="small muted">Fx “Engelsk-grupper” eller “Læsegrupper”.</p><div class="row" style="justify-content:flex-end"><button class="b ghost" data-x="0">Annullér</button><button class="b save" data-x="1">💾 Gem</button></div>`,
        "small",
      );
      $("svName").select();
      m.onclick = (ev) => {
        const x = ev.target.closest("[data-x]");
        if (!x) return;
        if (x.dataset.x === "1") {
          checkpoint();
          G.draft = false;
          G.saved.unshift({
            name: $("svName").value.trim() || def,
            sets: G.sets.map((s) => s.slice()),
            names: (G.names || []).slice(0, G.sets.length),
            round: G.round,
            date: today(),
          });
          save();
          toast("Grupperne er gemt 💾");
        }
        closeModal();
        renderGrupper();
      };
      return;
    }
    return renderGrupper();
  }
  const cs = t.closest("[data-cgshow],[data-cgedit]");
  if (cs) {
    const c = cls().courses.find((x) => x.id === (cs.dataset.cgshow || cs.dataset.cgedit));
    if (!c || !c.groups) return;
    if (cs.dataset.cgshow) {
      logRoles(c.groups.sets, c.groups.round, "c:" + c.id);
      return showGroupBoard(c.groups.sets, c.groups.round, "👥 " + c.title, undefined, c.groups.names || []);
    }
    checkpoint();
    G.sets = c.groups.sets.map((x) => x.slice());
    G.names = (c.groups.names || []).slice();
    G.round = c.groups.round;
    G.fromCourse = c.id;
    save();
    return renderGrupper();
  }
  const sv = t.closest("[data-grsv]");
  if (sv) {
    const i = +sv.dataset.i,
      s = G.saved[i];
    if (sv.dataset.grsv === "show") return showGroupBoard(s.sets, s.round, "👥 " + s.name, i);
    if (sv.dataset.grsv === "use") {
      if (
        G.sets &&
        !(await confirmBox(
          `Brug <b>${esc(s.name)}</b>? De nuværende grupper erstattes (gem dem først, hvis du vil beholde dem).`,
          "Brug",
        ))
      )
        return;
      checkpoint();
      G.sets = s.sets.map((x) => x.slice());
      G.names = (s.names || []).slice();
      s.lastUsed = today();
      G.round = s.round || 0;
      delete G.fromCourse;
      save();
      logRoles(G.sets, G.round, "g");
      toast(`Grupperne “${esc(s.name)}” er hentet.`);
    }
    if (sv.dataset.grsv === "del") {
      if (!(await confirmBox(`Slet de gemte grupper <b>${esc(s.name)}</b>?`, "Slet"))) return;
      checkpoint();
      G.saved.splice(i, 1);
      save();
    }
    return renderGrupper();
  }
  const gn = t.closest("[data-grn]");
  if (gn) {
    const n = gn.dataset.grn;
    if (!grpSel || grpSel === n) grpSel = grpSel === n ? null : n;
    else {
      checkpoint();
      const find = (x) => {
        for (const g of G.sets) {
          const i = g.indexOf(x);
          if (i >= 0) return [g, i];
        }
      };
      const [ga, ia] = find(grpSel),
        [gb, ib] = find(n);
      ga[ia] = n;
      gb[ib] = grpSel;
      grpSel = null;
      save();
    }
    return renderGrupper();
  }
  const mv = t.closest("[data-grmove]");
  if (mv) {
    if (!grpSel) return toast("Klik først på den elev, der skal flyttes.", "info");
    checkpoint();
    G.sets.forEach((g) => {
      const i = g.indexOf(grpSel);
      if (i >= 0) g.splice(i, 1);
    });
    G.sets[+mv.dataset.grmove].push(grpSel);
    grpSel = null;
    save();
    return renderGrupper();
  }
  const md = t.closest("[data-grmode]");
  if (md) {
    G.mode = md.dataset.grmode;
    G.val = G.mode === "count" ? Math.max(1, Math.round(cls().students.length / 4) || 1) : 4;
    save();
    return renderGrupper();
  }
  const gv = t.closest("[data-grval]");
  if (gv) {
    G.val = clamp(
      G.val + +gv.dataset.grval,
      G.mode === "count" ? 1 : 2,
      Math.max(2, cls().students.length),
    );
    save();
    return renderGrupper();
  }
  if (t.closest("[data-roleadd]")) {
    G.roles.push({ i: "⭐", n: "Ny rolle" });
    save();
    return renderGrupper();
  }
  if (t.closest("[data-rolereset]")) {
    G.roles = DEFAULT_ROLES.map((r) => ({ ...r }));
    save();
    return renderGrupper();
  }
  const rd = t.closest("[data-roledel]");
  if (rd) {
    G.roles.splice(+rd.dataset.roledel, 1);
    save();
    return renderGrupper();
  }
  if (t.closest("[data-avadd]")) {
    const a = $("avA").value,
      b = $("avB").value;
    if (!a || !b || a === b) return toast("Vælg to forskellige elever.", "warn");
    if (cls().avoid.some((p) => pairKey(p[0], p[1]) === pairKey(a, b))) return toast("Det par findes allerede.", "info");
    checkpoint();
    cls().avoid.push([a, b]);
    save();
    rulesPushSoon();
    return renderGrupper();
  }
  if (t.closest("[data-tgadd]")) {
    const a = $("tgA").value,
      b = $("tgB").value;
    if (!a || !b || a === b) return toast("Vælg to forskellige elever.", "warn");
    if (cls().together.some((p) => pairKey(p[0], p[1]) === pairKey(a, b)))
      return toast("Det par findes allerede.", "info");
    if (avoidSet().has(pairKey(a, b)))
      return toast(`${a} og ${b} står allerede under “Må ikke være sammen”.`, "warn");
    checkpoint();
    cls().together.push([a, b]);
    save();
    rulesPushSoon();
    return renderGrupper();
  }
  const td = t.closest("[data-tgdel]");
  if (td) {
    checkpoint();
    cls().together.splice(+td.dataset.tgdel, 1);
    save();
    rulesPushSoon();
    return renderGrupper();
  }
  if (t.closest("[data-rulesfromplads]")) return rulesFromPladser();
  const rsh = t.closest("[data-rshare]");
  if (rsh) return ruleShareSet(rsh.dataset.rshare === "1");
  const rsc = t.closest("[data-rscope]");
  if (rsc) {
    const c = cls(),
      tt = rsc.dataset.rscope,
      p = (tt === "av" ? c.avoid : c.together)[+rsc.dataset.i];
    if (!p) return;
    checkpoint();
    c.ruleScope = c.ruleScope || {};
    const k = rsKey(tt, p[0], p[1]),
      nx = RS_NEXT[ruleScope(tt, p)];
    if (nx === "begge") delete c.ruleScope[k];
    else c.ruleScope[k] = nx;
    save();
    rulesPushSoon();
    return renderGrupper();
  }
  const ad = t.closest("[data-avdel]");
  if (ad) {
    checkpoint();
    cls().avoid.splice(+ad.dataset.avdel, 1);
    save();
    rulesPushSoon();
    return renderGrupper();
  }
  const pr = t.closest("[data-pr]");
  if (pr) {
    const a = pr.dataset.pr;
    if (a === "fromSeats") return pairsFromSeats();
    if (a === "hist") return histModal("p");
    if (a === "skip") {
      P.skipAbsent = pr.checked;
      save();
      return;
    }
    if (a === "new") {
      const names = cls().students.filter((n) => !(P.skipAbsent && day().absent.includes(n)));
      if (names.length < 2) return toast("Der skal være mindst to elever.", "warn");
      checkpoint();
      P.cur = makePairs(names, P.hist);
      P.round++;
      P.cur.forEach((p) => {
        for (let i = 0; i < p.length; i++)
          for (let j = i + 1; j < p.length; j++)
            P.hist[pairKey(p[i], p[j])] = (P.hist[pairKey(p[i], p[j])] || 0) + 1;
      });
      save();
      document.querySelectorAll(".pcard").forEach((c) => c.classList.add("out"));
      return setTimeout(renderGrupper, 150);
    }
    if (a === "board") return boardHtml("🃏 Makkere", pairCards(P.cur, true));
    if (a === "printNames") return printPairs(true);
    if (a === "printBlank") return printPairs(false);
    if (a === "reset") {
      if (!(await confirmBox("Glem alle tidligere makkerpar?", "Glem"))) return;
      checkpoint();
      P.hist = {};
      P.cur = null;
      P.round = 0;
      save();
    }
    return renderGrupper();
  }
});
$("grpBody").addEventListener("change", (e) => {
  const G = cls().groups,
    t = e.target;
  if (t.dataset.rolei !== undefined) G.roles[+t.dataset.rolei].i = t.value.trim() || "⭐";
  else if (t.dataset.rolen !== undefined) G.roles[+t.dataset.rolen].n = t.value.trim() || "Rolle";
  else return;
  save();
  renderGrupper();
});

/* ---------- del grupper og regler med andre hold ---------- */
function shareModal() {
  const G = cls().groups,
    others = DB.classes.map((c, i) => ({ c, i })).filter((x) => x.i !== DB.cur);
  const m = openModal(
    `<h2 style="margin-top:0">📤 Del med andre hold</h2>
    <p class="small muted" style="margin-top:-6px">Kopiér grupper og regler fra <b>${esc(cls().name)}</b> til et andet hold – eller gem dem som fil til en kollega eller en anden computer.</p>
    <h3>Hvad skal med?</h3>
    <div class="share-list">
      ${G.sets ? `<label class="chk"><input type="checkbox" data-sh="cur" checked> De nuværende grupper</label>` : ""}
      ${(G.saved || []).map((s, i) => `<label class="chk"><input type="checkbox" data-sh="saved" data-i="${i}" checked> 💾 ${esc(s.name)}</label>`).join("")}
      <label class="chk"><input type="checkbox" data-sh="avoid" ${cls().avoid.length ? "checked" : ""}> 🚫 Må ikke være sammen (${cls().avoid.length} par)</label>
      <label class="chk"><input type="checkbox" data-sh="roles" checked> 🎭 Roller (${G.roles.length})</label>
    </div>
    <h3>Til hvilket hold?</h3>
    <div class="share-list">
      ${others.map((x) => `<label class="chk"><input type="checkbox" data-to="${x.i}"> ${esc(x.c.name)} <span class="muted small">(${x.c.students.length} elever)</span></label>`).join("")}
      <label class="chk"><input type="checkbox" data-to="new" ${others.length ? "" : "checked"}> ➕ Nyt hold med de samme elever: <input type="text" id="shNew" value="${esc(cls().name)} – hold 2" style="flex:1"></label>
    </div>
    <div class="row" style="margin-top:16px"><button class="b ghost" data-x="file">⬇️ Download som fil</button><label class="b ghost" style="cursor:pointer">📥 Hent fra fil<input type="file" id="shFile" accept=".json" hidden></label><span class="sp"></span><button class="b ghost" data-x="0">Annullér</button><button class="b primary" data-x="1">Kopiér</button></div>`,
    "wide",
  );
  const pack = () => {
    const P = {
      klassehjaelperGrupper: 1,
      fra: cls().name,
      students: cls().students.slice(),
      groups: [],
      avoid: [],
      roles: null,
    };
    m.querySelectorAll("[data-sh]:checked").forEach((x) => {
      if (x.dataset.sh === "cur")
        P.groups.push({
          name: "Grupper fra " + cls().name,
          sets: G.sets,
          names: G.names || [],
          round: G.round,
          cur: true,
        });
      if (x.dataset.sh === "saved") P.groups.push(G.saved[+x.dataset.i]);
      if (x.dataset.sh === "avoid") {
        P.avoid = cls().avoid.slice();
        P.together = cls().together.slice();
      }
      if (x.dataset.sh === "roles") P.roles = G.roles;
    });
    return JSON.parse(JSON.stringify(P));
  };
  $("shFile").onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const P = safeParse(await f.text());
      if (!P.klassehjaelperGrupper) throw Error("Filen indeholder ikke grupper fra Klassehjælper");
      validateShare(P);
      closeModal();
      const r = applyShare(cls(), P);
      save();
      renderGrupper();
      toast(`Hentet fra fil: ${r}`, "ok", 6000);
    } catch (err) {
      toast("Kunne ikke læse filen: " + (err.html ? err.message : esc(err.message)), "warn", 9000);
    }
  };
  m.onclick = (e) => {
    const x = e.target.closest("[data-x]");
    if (!x) return;
    if (x.dataset.x === "0") return closeModal();
    const P = pack();
    if (!P.groups.length && !P.avoid.length && !P.roles)
      return toast("Vælg hvad der skal med.", "warn");
    if (x.dataset.x === "file") {
      download(
        `grupper-${cls().name.replace(/[^\wæøåÆØÅ-]+/g, "-")}.json`,
        JSON.stringify(P, null, 1),
      );
      return;
    }
    const targets = [...m.querySelectorAll("[data-to]:checked")].map((t) => t.dataset.to);
    if (!targets.length) return toast("Vælg mindst ét hold.", "warn");
    checkpoint();
    const msgs = [];
    targets.forEach((t) => {
      let c;
      if (t === "new") {
        c = newClass($("shNew").value.trim() || cls().name + " – hold 2", cls().students.slice());
        DB.classes.push(c);
      } else c = DB.classes[+t];
      msgs.push(`<b>${esc(c.name)}</b>: ${applyShare(c, P)}`);
    });
    save();
    closeModal();
    renderClassSel();
    renderGrupper();
    toast(msgs.join("<br>"), "ok", 7000);
  };
}
// Læg grupper/regler/roller ind på et hold. Navne, der ikke findes på holdet, tages ud.
function applyShare(c, P) {
  normalizeClass(c);
  if (!c.students.length && P.students) c.students = P.students.slice();
  const has = new Set(c.students);
  const out = [];
  let missing = new Set();
  const fit = (sets) =>
    sets.map((s) =>
      s.filter((n) => {
        if (!has.has(n)) missing.add(n);
        return has.has(n);
      }),
    );
  (P.groups || []).forEach((gr) => {
    // gruppenavnene følger med deres gruppe, også når tomme grupper tages ud
    const pairs = fit(gr.sets)
      .map((s, i) => [s, (gr.names || [])[i] || ""])
      .filter(([s]) => s.length);
    const sets = pairs.map((x) => x[0]),
      names = pairs.map((x) => x[1]);
    if (!sets.length) return;
    c.groups.saved.unshift({ name: gr.name, sets, names, round: gr.round || 0, date: today() });
    if (gr.cur && !c.groups.sets) {
      c.groups.sets = sets.map((s) => s.slice());
      c.groups.names = names.slice();
    }
  });
  if (P.groups && P.groups.length) out.push(`${P.groups.length} gemte grupper`);
  if (P.avoid && P.avoid.length) {
    const keys = new Set(c.avoid.map((p) => pairKey(p[0], p[1])));
    let n = 0;
    P.avoid.forEach((p) => {
      if (has.has(p[0]) && has.has(p[1]) && !keys.has(pairKey(p[0], p[1]))) {
        c.avoid.push(p.slice());
        keys.add(pairKey(p[0], p[1]));
        n++;
      }
    });
    out.push(`${n} regler`);
  }
  if (P.together && P.together.length) {
    c.together = c.together || [];
    const keys = new Set(c.together.map((p) => pairKey(p[0], p[1])));
    P.together.forEach((p) => {
      if (has.has(p[0]) && has.has(p[1]) && !keys.has(pairKey(p[0], p[1]))) {
        c.together.push(p.slice());
        keys.add(pairKey(p[0], p[1]));
      }
    });
  }
  if (P.roles) {
    c.groups.roles = P.roles.map((r) => ({ ...r }));
    out.push("roller");
  }
  let s = out.join(", ") || "intet nyt";
  if (missing.size)
    s += ` (${missing.size} navne findes ikke på holdet og er sprunget over: ${[...missing].slice(0, 6).map(esc).join(", ")}${missing.size > 6 ? " …" : ""})`;
  return s;
}

// Gruppenavne: klik på "Gruppe 1" og skriv et nyt navn (fx Løverne). Tomt felt = "Gruppe 1" igen.
document.addEventListener("input", (e) => {
  const inp = e.target.closest("[data-grname]");
  if (!inp) return;
  const G = cls().groups;
  G.names = G.names || [];
  const gi = +inp.dataset.grname;
  const v = inp.value.trim();
  G.names[gi] = v === "Gruppe " + (gi + 1) ? "" : v;
  // er grupperne gemt, får den gemte udgave også det nye navn
  const sv = savedMatch();
  if (sv) sv.names = G.names.slice(0, G.sets.length);
  save();
});
// hele navnet markeres, når man klikker i det, så man bare kan skrive det nye
document.addEventListener("focusin", (e) => {
  const inp = e.target.closest("[data-grname]");
  if (!inp) return;
  inp.select();
  inp.dataset.justFocused = "1";
});
document.addEventListener("mouseup", (e) => {
  const inp = e.target.closest("[data-grname]");
  if (inp && inp.dataset.justFocused) {
    e.preventDefault();
    delete inp.dataset.justFocused;
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.closest("[data-grname]")) e.target.blur();
});
document.addEventListener("focusout", (e) => {
  const inp = e.target.closest("[data-grname]");
  if (inp && !inp.value.trim()) inp.value = "Gruppe " + (+inp.dataset.grname + 1);
});

/* ---------- regler fra Pladser ---------- */
// data: { avoid: [{a,b,level}], together: [{a,b}], spread: [{name, members}] } fra pladsplanen
async function rulesFromPladser(data) {
  if (!data) {
    try {
      await ppSync(false);
      data = ppValidRules(await ppWin.PP.rules(cls().ppId));
    } catch (e) {
      return toast("Pladsplanen kunne ikke åbnes.", "warn");
    }
  }
  const S = new Set(cls().students);
  const ok = (a, b) => a !== b && S.has(a) && S.has(b);
  const av = (data.avoid || []).filter((p) => ok(p.a, p.b)).map((p) => [p.a, p.b]);
  const tg = (data.together || []).filter((p) => ok(p.a, p.b)).map((p) => [p.a, p.b]);
  const sp = [];
  (data.spread || []).forEach((t) => {
    const m = t.members.filter((n) => S.has(n));
    for (let i = 0; i < m.length; i++)
      for (let j = i + 1; j < m.length; j++) sp.push([m[i], m[j], t.name]);
  });
  const tagNames = [...new Set(sp.map((x) => x[2]))];
  if (!av.length && !tg.length && !sp.length)
    return toast(
      "Der er ingen regler om elever i pladsplanen endnu. Tilføj dem under Pladser → Regler.",
      "info",
    );
  const pills = (L) =>
    L.map((p) => `<span class="pill">${esc(p[0])} · ${esc(p[1])}</span>`).join("");
  modModal(
    "Brug reglerne fra Pladser i grupperne",
    `<p class="small muted" style="margin-top:-4px">Reglerne lægges oveni dem, der allerede er under Grupper. Par, der findes i forvejen, kommer ikke med to gange.</p>
     ${av.length ? `<label class="chk"><input type="checkbox" id="rfAv" checked> 🚫 <b>${av.length} par må ikke sidde sammen</b> → må ikke være i samme gruppe</label><div class="pills" style="margin:4px 0 8px 24px">${pills(av)}</div>` : ""}
     ${tg.length ? `<label class="chk"><input type="checkbox" id="rfTg" checked> 🤝 <b>${tg.length} par skal sidde sammen</b> → skal være i samme gruppe</label><div class="pills" style="margin:4px 0 8px 24px">${pills(tg)}</div>` : ""}
     ${sp.length ? `<label class="chk"><input type="checkbox" id="rfSp" checked> 🏷 <b>Mærker, der skal spredes: ${tagNames.map(esc).join(", ")}</b> → eleverne med mærket kommer i hver sin gruppe (${sp.length} par)</label>` : ""}`,
    [
      { t: "Annullér" },
      {
        t: "Brug reglerne",
        primary: true,
        f: () => {
          checkpoint();
          const c = cls();
          const keys = new Set(c.avoid.map((p) => pairKey(p[0], p[1])));
          const tkeys = new Set(c.together.map((p) => pairKey(p[0], p[1])));
          let na = 0,
            nt = 0;
          const addAv = (p) => {
            const k = pairKey(p[0], p[1]);
            if (keys.has(k)) return;
            keys.add(k);
            c.avoid.push([p[0], p[1]]);
            na++;
          };
          if ($("rfAv") && $("rfAv").checked) av.forEach(addAv);
          if ($("rfSp") && $("rfSp").checked) sp.forEach(addAv);
          if ($("rfTg") && $("rfTg").checked)
            tg.forEach((p) => {
              const k = pairKey(p[0], p[1]);
              if (tkeys.has(k) || keys.has(k)) return;
              tkeys.add(k);
              c.together.push([p[0], p[1]]);
              nt++;
            });
          save();
          showTab("grupper");
          renderGrupper();
          toast(
            na || nt
              ? `Grupperne bruger nu ${[na ? na + " “ikke sammen”" : "", nt ? nt + " “skal sammen”" : ""].filter(Boolean).join(" og ")} fra Pladser. Tryk 🔀 Nye grupper for at bruge dem.`
              : "Reglerne fandtes allerede under Grupper.",
          );
        },
      },
    ],
  );
}

/* ---------- Samspil med Pladser og tavlen (2.37) ---------- */
// Grupper = dem, der sidder ved samme bord i denne uges pladsplan
async function groupsFromSeats() {
  let sets;
  try {
    await ppSync(false);
    sets = await PPX.tableGroups(cls().ppId);
  } catch (e) {
    return toast("Pladsplanen kunne ikke åbnes.", "warn");
  }
  if (!sets || !sets.length) return toast("Der er ingen pladsplan for denne uge. Lav den under 🪑 Pladser.", "info");
  const big = sets.filter((g) => g.length > 1);
  if (big.length < 2) return toast("Bordene i pladsplanen har kun én plads hver. Brug 🔀 Nye grupper i stedet.", "info");
  const G = cls().groups;
  if (G.sets && !G.draft && !savedMatch() && !(await confirmBox("Erstat de nuværende grupper med bordene fra pladsplanen? De nuværende grupper er ikke gemt.", "Erstat")))
    return;
  const placed = new Set(big.flat());
  const loose = cls().students.filter((n) => !placed.has(n));
  const out = big.map((g) => g.slice());
  // elever, der sidder alene eller ikke har en plads, kommer i den mindste gruppe
  loose.forEach((n) => out.reduce((a, g) => (g.length < a.length ? g : a)).push(n));
  checkpoint();
  groupsCommit(out);
  G.names = [];
  G.round = 0;
  grpSel = null;
  save();
  renderGrupper();
  toast(`🪑 ${out.length} grupper – én for hvert bord i denne uges pladsplan.`);
}
// Makkere = sidemakkerne i denne uges pladsplan
async function pairsFromSeats() {
  let pr;
  try {
    await ppSync(false);
    pr = await PPX.neighborPairs(cls().ppId);
  } catch (e) {
    return toast("Pladsplanen kunne ikke åbnes.", "warn");
  }
  if (!pr || !pr.length) return toast("Der er ingen sidemakkere i denne uges pladsplan. Lav den under 🪑 Pladser.", "info");
  const P = cls().pairs,
    ab = P.skipAbsent ? absentToday() : [];
  const S = cls().students.filter((n) => !ab.includes(n));
  const used = new Set(),
    out = [];
  pr.forEach((p) => {
    if (p.length !== 2) return;
    const [a, b] = p;
    if (S.includes(a) && S.includes(b) && !used.has(a) && !used.has(b)) {
      out.push([a, b]);
      used.add(a);
      used.add(b);
    }
  });
  // dem, hvis sidemakker mangler, sættes sammen to og to (en enkelt kommer med i det sidste par)
  const rest = S.filter((n) => !used.has(n));
  while (rest.length > 1) out.push(rest.splice(0, 2));
  if (rest.length) out.length ? out[out.length - 1].push(rest[0]) : out.push(rest);
  if (!out.length) return toast("Der er ingen makkere at lave.", "info");
  checkpoint();
  P.cur = out;
  P.round++;
  P.cur.forEach((p) => {
    for (let i = 0; i < p.length; i++)
      for (let j = i + 1; j < p.length; j++) P.hist[pairKey(p[i], p[j])] = (P.hist[pairKey(p[i], p[j])] || 0) + 1;
  });
  save();
  renderGrupper();
  toast("🪑 Makkerne er sidemakkerne fra denne uges pladsplan.");
}
// Hvilke grupper har fremlagt (for de nuværende grupper)? Nulstilles, når grupperne ændres.
function presDone(sets) {
  const G = cls().groups;
  if (!sets || !G.pres || G.pres.sig !== groupsSig(sets)) return [];
  return G.pres.done || [];
}
function presentPick() {
  const G = cls().groups;
  if (!G.sets || !G.sets.length) return toast("Lav grupper først.", "warn");
  const sets = groupsShown().sets,
    ab = absentToday(),
    sig = groupsSig(sets);
  if (!G.pres || G.pres.sig !== sig) G.pres = { sig, done: [] };
  const here = sets.map((g, i) => i).filter((i) => sets[i].some((n) => !ab.includes(n)));
  if (!here.length) return toast("Ingen grupper at vælge imellem.", "warn");
  let pool = here.filter((i) => !G.pres.done.includes(i));
  if (!pool.length) {
    G.pres.done = [];
    pool = here;
    toast("Alle grupper har fremlagt 🎉 Nu starter en ny runde.", "info");
  }
  const win = pool[Math.floor(Math.random() * pool.length)];
  const names = G.names || [];
  checkpoint();
  G.pres.done.push(win);
  save();
  bigPick(
    pool.map((i) => gName(names, i)),
    gName(names, win),
    "🎤 Fremlægger nu",
    sets[win].filter((n) => !ab.includes(n)).join(" · "),
    () => {
      if (curTab === "grupper") renderGrupper();
      if (typeof gbd === "object" && gbd && bdCustom) renderGroupBoard();
      else if (boardOpen()) renderBoard();
    },
  );
}
/* De grupper, der gælder nu (2.47): grupperne fra programpunktet, der kører (idé 1), ellers forløbets
   faste grupper, hvis et forløb med grupper er i gang i ugen, ellers klassens grupper.
   plain: kun forløb/klasse og klassens faste grupper uden genfordeling (vikarsedlen). */
function groupsNow(d = new Date(), plain = false) {
  const c = cls();
  const pg = !plain && typeof progGrpNow === "function" ? progGrpNow() : null;
  if (pg && pg.sets) return Object.assign({ round: null, names: [] }, pg);
  const w = isoWeek(d).w;
  const cg = pg && pg.live ? null : c.courses.find(
    (cc) => cc.groups && cc.groups.sets && cc.groups.sets.length && cc.items.some((it) => inWeek(it, w)),
  );
  if (cg) return { sets: cg.groups.sets, round: null, names: [], title: cg.title, cid: cg.id };
  const G = c.groups;
  if (!G.sets) return null;
  return {
    sets: plain ? G.sets : groupsShown().sets,
    round: G.roles.length && G.showRoles ? G.round : null,
    names: G.names || [],
    live: true,
  };
}
// små kort med fornavne (og rollernes ikoner) – I timen og som felt på tavlen
function grpMiniHtml(g, big) {
  const ab = absentToday();
  const r = big || g.round === null ? null : g.round;
  return `<div class="gmini ${big ? "big" : ""}">${g.sets
    .map((s, gi) => {
      const col = COLORS[gi % COLORS.length];
      const roles = r === null ? null : rolesFor(s, r);
      const nm = gName(g.names, gi);
      return `<div class="gmc" style="--gc:${col};--gs:${SOFT(col)}"><div class="gmc-h"><span class="gc-no">${gi + 1}</span>${big && nm === "Gruppe " + (gi + 1) ? "" : `<b title="${esc(nm)}">${esc(nm)}</b>`}</div>${s
        .map(
          (n, k) =>
            `<div class="gmc-n ${ab.includes(n) ? "away" : ""}" ${ab.includes(n) ? 'title="Fraværende i dag"' : ""} ${big ? `data-tvn="${esc(n)}"` : ""}><span>${esc(n)}</span>${roles && roles[k] && roles[k].length ? `<small>${roles[k].map((x) => x.i).join("")}</small>` : ""}</div>`,
        )
        .join("")}</div>`;
    })
    .join("")}</div>`;
}
// 👥 Grupper i I timen (2.47): små kort med fornavne
function renderGrpMod(el) {
  const g = groupsNow();
  if (!g) {
    el.innerHTML = `<p class="empty-s">Ingen grupper endnu. Lav dem under 👥 Grupper, eller vælg grupper ved et punkt i Dagens program.</p>`;
    return;
  }
  el.innerHTML =
    (g.title ? `<div class="gmod-src">${g.prog ? "▶ " : "📚 "}${esc(g.title)}</div>` : "") +
    grpMiniHtml(g) +
    `<div class="row gmod-btns"><button class="b soft" data-gmod="board">📺 På tavlen</button><button class="b soft" data-gmod="edit">✏️ Ret</button></div>`;
  el.onclick = (e) => {
    const b = e.target.closest("[data-gmod]");
    if (!b) return;
    const now = groupsNow();
    if (b.dataset.gmod === "board") {
      if (!now) return;
      if (now.live) showGroupBoard(null, null, "👥 Grupper");
      else showGroupBoard(now.sets, now.round || 0, "👥 " + (now.title || "Grupper"), undefined, now.names);
    } else if (now && now.cid && !now.prog) {
      flSel = now.cid;
      showTab("forloeb");
    } else showTab("grupper");
  };
}
// Grupperne som modul på tavlen (bruges også af "Gruppearbejde" i programmet)
function renderGrpWidget(el, big) {
  if (!big) return renderGrpMod(el);
  const now = groupsNow();
  // ved siden af andre moduler: kompakte kort med navnene (rollerne ses i den store gruppevisning)
  if (bdShow.length > 1) {
    el.innerHTML = now
      ? `${now.live || !now.title ? "" : `<div class="gmod-src gmb-src">${now.prog ? "👥 " : "📚 "}${esc(now.title)}</div>`}${grpMiniHtml(now, true)}`
      : `<p class="empty-s">Ingen grupper endnu. Lav dem under 👥 Grupper.</p>`;
    return;
  }
  if (now && !now.live) {
    el.innerHTML = `<h2 class="bd-h">👥 ${esc(now.title || "Grupper")}</h2>` + groupCards(now.sets, now.round, true, now.names || []);
    return;
  }
  const G = cls().groups;
  el.innerHTML =
    `<h2 class="bd-h">👥 Grupper</h2>` +
    (G.sets
      ? groupCards(groupsShown().sets, G.roles.length && G.showRoles ? G.round : null, true, G.names || [])
      : `<p class="empty-s">Ingen grupper endnu. Lav dem under 👥 Grupper.</p>`);
}
WIDGETS.grp = { n: "👥 Grupper", f: renderGrpWidget };

