
"use strict";
/* 🤝 CL-strukturer med timer (Pakke 3, version 2.40)
   Læreren vælger en struktur, hvem der arbejder sammen og opgaven. Tavlen viser trin, nedtælling og hvem der taler,
   og trinene skifter af sig selv, når tiden er gået. En struktur med opgave kan gemmes på en lektion i forløbet (it.cl). */

// trin: [tekst, minutter]. "turn": der tales på omgang ("{n}" = personens nummer). "mix": nye makkere hver runde.
const CL_STRUCTS = {
  mpm: {
    n: "Møde på midten",
    rx: /møde\s+på\s+midten/i,
    size: 4,
    steps: [
      ["Tænk selv og skriv dit svar på dit papir", 3],
      ["Læs dit svar op på skift – person 1 begynder", 4],
      ["Bliv enige og skriv jeres fælles svar i midten", 4],
    ],
  },
  or: {
    n: "Ordet rundt",
    rx: /ordet\s+rundt|round\s*robin/i,
    size: 4,
    turn: true,
    steps: [
      ["Tænk selv", 1],
      ["Person {n} taler – de andre lytter", 1],
    ],
  },
  tpd: {
    n: "Tænk-par-del",
    rx: /tænk[\s-]+par[\s-]+del|think[\s-]+pair[\s-]+share/i,
    size: 2,
    steps: [
      ["Tænk selv", 1],
      ["Fortæl din makker, hvad du tænker", 2],
      ["Del med klassen", 3],
    ],
  },
  mix: {
    n: "Mix-par-del",
    rx: /mix[\s-]+par[\s-]+del|mix[\s-]+pair[\s-]+share/i,
    size: 2,
    mix: true,
    rounds: 3,
    steps: [
      ["Bland – gå rundt i klassen", 1],
      ["Find din makker", 0.5],
      ["Del med din makker", 2],
    ],
  },
  qob: {
    n: "Quiz og byt",
    rx: /quiz\s*(?:og|&)\s*byt|quiz[\s-]+quiz[\s-]+trade/i,
    size: 2,
    mix: true,
    cards: true,
    rounds: 4,
    steps: [
      ["Find en makker", 0.5],
      ["Stil dit spørgsmål – din makker svarer – byt roller", 2],
      ["Byt kort og find en ny makker", 0.5],
    ],
  },
  ppt: {
    n: "Par på tid",
    rx: /par\s+på\s+tid|timed[\s-]+pair[\s-]+share/i,
    size: 2,
    turn: true,
    steps: [
      ["Tænk selv", 1],
      ["Person {n} taler – makkeren lytter", 1],
    ],
  },
};
const CL_WHO = { cur: "Klassens grupper", course: "Forløbets faste grupper", pairs: "Makkere", seats: "Sidemakkere fra pladsplanen", new: "Nye tilfældige grupper" };
function clDetect(text) {
  for (const [k, s] of Object.entries(CL_STRUCTS)) if (s.rx.test(text || "")) return k;
  return "";
}
// trinene med tur udfoldes: "Person {n} taler" én gang pr. person i den største gruppe
function clExpand(s, steps, groups) {
  const S = CL_STRUCTS[s];
  if (!S || !S.turn) return steps.map((x) => x.slice());
  const max = Math.max(2, ...(groups || []).map((g) => g.length));
  const out = [];
  steps.forEach((x) => {
    if (/\{n\}/.test(x[0])) for (let n = 1; n <= max; n++) out.push([x[0].replace("{n}", n), x[1], n]);
    else out.push(x.slice());
  });
  return out;
}
const clClean = (steps) =>
  (Array.isArray(steps) ? steps : [])
    .filter((x) => Array.isArray(x) && typeof x[0] === "string")
    .map((x) => [x[0].slice(0, 120), Math.max(0.25, Math.min(60, +x[1] || 1))])
    .slice(0, 20);

/* ---------- hvem arbejder sammen ---------- */
async function clGroups(who, s) {
  const c = cls(),
    ab = absentToday(),
    here = (L) => L.map((g) => g.filter((n) => !ab.includes(n))).filter((g) => g.length);
  const S = CL_STRUCTS[s] || {};
  if (who === "cur" && c.groups.sets) return here(groupsShown().sets);
  if (who === "course") {
    const cg = typeof activeCourseGroups === "function" ? activeCourseGroups()[0] : null;
    if (cg) return here(cg.groups.sets);
  }
  if (who === "pairs" && c.pairs.cur) return here(c.pairs.cur);
  if (who === "seats" && c.ppId) {
    try {
      await ppSync(false);
      const pr = await PPX.neighborPairs(c.ppId);
      if (pr && pr.length) {
        const used = new Set(),
          out = [];
        pr.forEach((p) => {
          if (p.length === 2 && p.every((n) => !ab.includes(n) && !used.has(n))) {
            out.push(p.slice());
            p.forEach((n) => used.add(n));
          }
        });
        const rest = c.students.filter((n) => !ab.includes(n) && !used.has(n));
        while (rest.length > 1) out.push(rest.splice(0, 2));
        if (rest.length) out.length ? out[out.length - 1].push(rest[0]) : out.push(rest);
        return out;
      }
    } catch (e) {}
  }
  const names = c.students.filter((n) => !ab.includes(n));
  if (!names.length) return [];
  const size = S.size || 4;
  return makeGroups(names, groupSizes(names.length, "size", size), c.groups.hist || {});
}
// person 1, 2, 3 … i hver gruppe skifter på omgang fra gang til gang
function clPersons(groups) {
  const c = cls();
  const r = c.clRot | 0;
  return groups.map((g) => g.map((_, i) => g[(i + r) % g.length]));
}
function clMixPairs(prev) {
  const ab = absentToday();
  const names = shuffle(cls().students.filter((n) => !ab.includes(n)));
  const seen = new Set((prev || []).flatMap((rnd) => rnd.map((p) => p.slice().sort().join("|"))));
  let best = null,
    bestScore = Infinity;
  for (let t = 0; t < 60; t++) {
    const sh = shuffle(names);
    const pr = [];
    for (let i = 0; i + 1 < sh.length; i += 2) pr.push([sh[i], sh[i + 1]]);
    if (sh.length % 2) pr.length ? pr[pr.length - 1].push(sh[sh.length - 1]) : pr.push([sh[sh.length - 1]]);
    const score = pr.filter((p) => seen.has(p.slice(0, 2).sort().join("|"))).length;
    if (score < bestScore) {
      best = pr;
      bestScore = score;
      if (!score) break;
    }
  }
  return best || [];
}

/* ---------- strukturen, der kører ---------- */
let CL = null; // { s, q, steps, i, groups, round, mixPairs: [[par]], cards, from }
async function clStart(o) {
  const S = CL_STRUCTS[o.s];
  if (!S) return;
  const groups = S.mix ? [] : clPersons(await clGroups(o.who || "cur", o.s));
  const steps = clExpand(o.s, clClean(o.steps && o.steps.length ? o.steps : S.steps), groups);
  CL = { s: o.s, q: String(o.q || "").slice(0, 600), steps, i: 0, groups, round: 1, mixPairs: [], cards: o.cards || [] };
  const c = cls();
  c.clRot = ((c.clRot | 0) + 1) % 12;
  save();
  if (S.mix) CL.mixPairs.push(clMixPairs([]));
  bdShow = ["cl", "timer"];
  bdCustom = false;
  clStep(0);
  if (boardOpen() || (typeof tvOn === "function" && tvOn())) renderBoard();
  else openBoard();
}
function clStep(i) {
  if (!CL) return;
  const S = CL_STRUCTS[CL.s];
  if (i >= CL.steps.length) {
    // ny runde i strukturer med runder (Mix-par-del, Quiz og byt)
    if (S.rounds && CL.round < S.rounds) {
      CL.round++;
      CL.mixPairs.push(clMixPairs(CL.mixPairs));
      i = 0;
    } else return clEnd(true);
  }
  CL.i = Math.max(0, i);
  timerSet(Math.round(CL.steps[CL.i][1] * 60));
  timerToggle();
  TM.cl = true;
  clPaint();
}
function clEnd(done) {
  CL = null;
  if (typeof TM === "object") {
    TM.cl = false;
    if (TM.run) timerToggle();
  }
  bdShow = ["timer", "prog"];
  if (boardOpen() || (typeof tvOn === "function" && tvOn())) renderBoard();
  if (done) toast("🤝 Strukturen er færdig – godt arbejde!");
}
// kaldes, når timeren når 0
function clTimerDone() {
  if (!CL || !TM.cl) return;
  setTimeout(() => {
    if (CL) clStep(CL.i + 1);
  }, 1200);
}
function clPaint() {
  if (boardOpen() || (typeof tvOn === "function" && tvOn())) renderBoard();
}
function renderClWidget(el, big) {
  if (!CL) {
    el.innerHTML = `<p class="empty-s">Ingen CL-struktur i gang. <button class="b soft" data-clnew>🤝 Vælg en struktur</button></p>`;
    return;
  }
  const S = CL_STRUCTS[CL.s],
    st = CL.steps[CL.i],
    n = st[2] || 0;
  const rounds = S.rounds ? ` · runde ${CL.round} af ${S.rounds}` : "";
  const groupsHtml = S.mix
    ? CL.mixPairs.length && CL.i >= 1
      ? `<div class="cl-pairs">${CL.mixPairs[CL.mixPairs.length - 1].map((p) => `<span class="cl-pair">${p.map(esc).join(" + ")}</span>`).join("")}</div>`
      : ""
    : CL.groups.length
      ? `<div class="cl-groups">${CL.groups
          .map(
            (g, gi) =>
              `<div class="cl-g"><b>${gi + 1}</b>${g.map((nm, k) => `<span class="${n && k + 1 === n ? "cl-now" : ""}"><i>${k + 1}</i>${esc(nm)}</span>`).join("")}</div>`,
          )
          .join("")}</div>`
      : "";
  el.innerHTML = `<div class="cl-w ${big ? "big" : ""}">
    <div class="cl-name">🤝 ${esc(S.n)}<span>${rounds}</span></div>
    ${CL.q ? `<div class="cl-q">${esc(CL.q)}</div>` : ""}
    <div class="cl-step"><span class="cl-no">Trin ${CL.i + 1} af ${CL.steps.length}</span>${esc(st[0])}</div>
    <ol class="cl-next" start="${CL.i + 2}">${CL.steps
      .slice(CL.i + 1)
      .map((x) => `<li>${esc(x[0])} <small>${x[1] < 1 ? Math.round(x[1] * 60) + " sek." : x[1] + " min"}</small></li>`)
      .join("")}</ol>
    ${groupsHtml}
    <div class="cl-ctl"><button class="b soft" data-cl="prev" ${CL.i ? "" : "disabled"}>◀</button><button class="b soft" data-cl="pause">${TM.run ? "⏸ Pause" : "▶ Fortsæt"}</button><button class="b soft" data-cl="plus">+1 min</button><button class="b primary" data-cl="next">Næste ▶</button><button class="b ghost" data-cl="end">Afslut</button></div>
  </div>`;
}
WIDGETS.cl = { n: "🤝 CL-struktur", f: renderClWidget };
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("[data-cl]");
  if (b && CL) {
    const a = b.dataset.cl;
    if (a === "next") clStep(CL.i + 1);
    if (a === "prev") clStep(CL.i - 1);
    if (a === "pause") {
      timerToggle();
      clPaint();
    }
    if (a === "plus") {
      if (TM.run) TM.end += 60000;
      else TM.left = (TM.left || 0) + 60;
      TM.total += 60;
      TM.done = false;
      timerPaint(true);
    }
    if (a === "end") clEnd(false);
    return;
  }
  const n = e.target.closest && e.target.closest("[data-clnew]");
  if (n) {
    if (boardOpen()) closeBoard();
    clModal({});
  }
});

/* ---------- dialogen ---------- */
let clDraft = null;
function clModal(o) {
  const c = cls();
  const it = o.it || null;
  const saved = it && it.cl && CL_STRUCTS[it.cl.s] ? it.cl : null;
  const s = (saved && saved.s) || o.s || (it ? clDetect(itemText(it)) : "") || "mpm";
  clDraft = {
    s,
    q: (saved && saved.q) || o.q || "",
    steps: clClean((saved && saved.steps) || CL_STRUCTS[s].steps),
    who: (saved && saved.who) || (c.groups.sets ? "cur" : CL_STRUCTS[s].size === 2 && c.pairs.cur ? "pairs" : "new"),
    cards: (saved && saved.cards) || "",
    it,
    course: o.course || null,
    keep: !!it,
  };
  if (!clDraft.q && it) {
    // linjen, der nævner strukturen, er opgaven
    const line = itemText(it)
      .split("\n")
      .map((x) => richPlain(x.replace(/^\s*(- |\d+\.\s)/, "")))
      .find((x) => CL_STRUCTS[s].rx.test(x));
    if (line) clDraft.q = line.replace(CL_STRUCTS[s].rx, "").replace(/\(\s*\d+\s*min\.?\s*\)/i, "").replace(/^[\s:–—-]+|[\s:–—-]+$/g, "").trim();
  }
  const m = openModal(clHtml(), "wide cl-modal");
  m.oninput = (e) => {
    const t = e.target;
    if (t.id === "clQ") clDraft.q = t.value;
    if (t.id === "clCards") clDraft.cards = t.value;
    if (t.dataset.cls !== undefined) clDraft.steps[+t.dataset.cls][0] = t.value;
    if (t.dataset.clm !== undefined) clDraft.steps[+t.dataset.clm][1] = Math.max(0.25, Math.min(60, +t.value || 1));
  };
  m.onchange = (e) => {
    if (e.target.id === "clWho") clDraft.who = e.target.value;
    if (e.target.id === "clKeep") clDraft.keep = e.target.checked;
  };
  m.onclick = async (e) => {
    const p = e.target.closest("[data-clpick]");
    if (p) {
      clDraft.s = p.dataset.clpick;
      clDraft.steps = clClean(CL_STRUCTS[clDraft.s].steps);
      if (CL_STRUCTS[clDraft.s].size === 2 && clDraft.who === "cur") clDraft.who = c.pairs.cur ? "pairs" : "new";
      m.innerHTML = clHtml();
      return;
    }
    const b = e.target.closest("[data-clx]");
    if (!b) return;
    const a = b.dataset.clx;
    if (a === "close") return closeModal();
    if (a === "add") {
      clDraft.steps.push(["Nyt trin", 1]);
      m.innerHTML = clHtml();
      return;
    }
    if (a === "del") {
      clDraft.steps.splice(+b.dataset.i, 1);
      m.innerHTML = clHtml();
      return;
    }
    if (a === "print") return clPrintCards(clDraft.cards);
    if (a === "start") {
      if (!clDraft.steps.length) return toast("Strukturen skal have mindst ét trin.", "warn");
      if (clDraft.keep && clDraft.it) {
        checkpoint();
        clDraft.it.cl = { s: clDraft.s, q: clDraft.q.slice(0, 600), steps: clClean(clDraft.steps), who: clDraft.who, cards: String(clDraft.cards || "").slice(0, 4000) };
        save();
      }
      closeModal();
      await clStart({ s: clDraft.s, q: clDraft.q, steps: clDraft.steps, who: clDraft.who, cards: clCardsParse(clDraft.cards) });
    }
  };
}
function clHtml() {
  const D = clDraft,
    S = CL_STRUCTS[D.s],
    c = cls();
  const whoOk = (k) => (k === "cur" ? !!c.groups.sets : k === "course" ? typeof activeCourseGroups === "function" && activeCourseGroups().length > 0 : k === "pairs" ? !!c.pairs.cur : k === "seats" ? !!c.ppId : true);
  return `<h2 style="margin-top:0">🤝 CL-struktur</h2>
  <div class="cl-picks">${Object.entries(CL_STRUCTS)
    .map(([k, x]) => `<button class="chip-btn ${k === D.s ? "on" : ""}" data-clpick="${k}">${esc(x.n)}</button>`)
    .join("")}</div>
  <div class="sk-grid2" style="margin-top:8px">
    <div>
      <label class="field"><span>Opgaven eller spørgsmålet (vises stort på tavlen)</span><textarea id="clQ" class="short" style="height:90px" placeholder="Fx: Hvad gør en person til en game changer?">${esc(D.q)}</textarea></label>
      <label class="field"><span>Hvem arbejder sammen?</span><select id="clWho">${Object.entries(CL_WHO)
        .filter(([k]) => whoOk(k) && !(S.mix && k !== "new"))
        .map(([k, t]) => `<option value="${k}" ${k === D.who ? "selected" : ""}>${t}</option>`)
        .join("")}</select></label>
      <p class="small muted" style="margin:2px 0 8px">${S.mix ? "Makkerne trækkes blandt dem, der er her, i hver runde." : "Fraværende i dag tages ud. Hvem der er person 1, 2, 3 … skifter fra gang til gang."}</p>
      ${
        S.cards
          ? `<label class="field"><span>Kort til Quiz og byt – én linje pr. kort: <code>spørgsmål = svar</code></span><textarea id="clCards" class="short" style="height:110px" placeholder="What is a game changer? = Someone who changes the rules">${esc(D.cards)}</textarea></label><button class="chip-btn" data-clx="print">🖨 Udskriv kortene</button>`
          : ""
      }
      ${D.it ? `<label class="chk" style="margin-top:8px"><input type="checkbox" id="clKeep" ${D.keep ? "checked" : ""}> Gem strukturen og opgaven på lektionen “${esc(D.it.title)}”</label>` : ""}
    </div>
    <div>
      <b>Trin</b> <span class="small muted">${S.turn ? "– “Person {n}” gentages for hver person i gruppen" : S.rounds ? `– gentages ${S.rounds} runder` : ""}</span>
      <div class="cl-steps">${D.steps
        .map((x, i) => `<div class="row" style="gap:8px;margin:4px 0"><input data-cls="${i}" value="${esc(x[0])}" style="flex:1" aria-label="Trin ${i + 1}"><input type="number" data-clm="${i}" value="${x[1]}" min="0.25" max="60" step="0.25" style="width:4.5em" aria-label="Minutter"><span class="small muted">min</span><button class="icon-btn xs" data-clx="del" data-i="${i}" aria-label="Slet trinet">✕</button></div>`)
        .join("")}</div>
      <button class="chip-btn" data-clx="add">➕ Trin</button>
    </div>
  </div>
  <div class="row" style="margin-top:12px"><span class="sp"></span><button class="b ghost" data-clx="close">Annullér</button><button class="b show big" data-clx="start">▶ Start på tavlen</button></div>`;
}
function clCardsParse(t) {
  return String(t || "")
    .split("\n")
    .map((l) => l.split(/\s*=\s*/))
    .filter((p) => p[0] && p[0].trim())
    .map((p) => [p[0].trim().slice(0, 200), (p[1] || "").trim().slice(0, 200)])
    .slice(0, 60);
}
function clPrintCards(t) {
  const C = clCardsParse(t);
  if (!C.length) return toast("Skriv kortene først – én linje pr. kort: spørgsmål = svar.", "info");
  printHtml(
    `<style>.qc{display:grid;grid-template-columns:1fr 1fr;gap:8mm}.qc div{border:1.5px dashed #777;border-radius:4mm;padding:6mm;min-height:40mm;break-inside:avoid;font:14pt system-ui}.qc b{display:block;margin-bottom:4mm}.qc i{display:block;border-top:1px solid #ccc;padding-top:3mm;color:#444;font-style:normal;font-size:12pt}</style><div class="qc">${C.map((x) => `<div><b>${esc(x[0])}</b><i>${esc(x[1])}</i></div>`).join("")}</div>`,
    "Quiz og byt – kort",
  );
}

/* ---------- forløb og program ---------- */
function itemClBtn(it) {
  const s = (it.cl && it.cl.s) || clDetect(itemText(it));
  if (!s || !CL_STRUCTS[s]) return "";
  return `<button class="chip-btn" data-ia="cl" title="Start strukturen på tavlen med timer og trin">🤝 ${esc(CL_STRUCTS[s].n)}${it.cl ? " ✓" : ""}</button>`;
}

