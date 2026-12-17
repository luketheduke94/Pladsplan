
"use strict";
/* ================= VALIDERING AF SIKKERHEDSKOPIER =================
   Før en sikkerhedskopi eller datafil bruges, tjekkes hele indholdet: typer, påkrævede felter og
   største mængder. Er noget galt, afvises filen med en forklaring – og intet af det, man har,
   bliver ændret. Små uregelmæssigheder (fx et manglende felt) rettes af normalizeClass bagefter. */
const VAL = {
  classes: 60,
  students: 80,
  nameLen: 80,
  days: 4000,
  courses: 400,
  items: 1500,
  textLen: 20000,
  groupSets: 200,
};
const isObj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const isStr = (x) => typeof x === "string";
/* Beskrivelse af alle felter (typer, største antal og tekstlængder). Ukendte felter tillades, så
   ældre og nyere kopier stadig kan læses – men de felter, Klassehjælper bruger, skal have den rigtige
   type. Bygget ud fra data fra version 2.6–2.28. */
const V = {
  str: (max) => ({ t: "str", max }),
  num: { t: "num" },
  bool: { t: "bool" },
  any: { t: "any" },
  arr: (of, max) => ({ t: "arr", of, max }),
  obj: (f) => ({ t: "obj", f }),
  map: (of, max) => ({ t: "map", of, max }),
  or: (...k) => ({ t: "or", k }),
  nul: (x) => Object.assign({}, x, { nul: true }),
};
const BIG = 15 * 1048576;
const NAME = V.str(VAL.nameLen),
  SHORT = V.str(300),
  TEXT = V.str(VAL.textLen),
  SETS = V.nul(V.arr(V.arr(NAME, 80), VAL.groupSets));
const VDAY = V.obj({
  program: V.arr(
    V.obj({
      t: TEXT, min: V.nul(V.num), done: V.bool, d: V.nul(V.arr(TEXT, 30)),
      wf: V.nul(V.obj({ k: SHORT, n: V.nul(V.num), src: V.nul(SHORT) })), // arbejdsform (2.47)
      quiz: V.nul(SHORT), // quiz fra lektionen (2.47)
    }),
    300,
  ),
  src: V.nul(V.obj({ cid: SHORT, iid: SHORT })), // lektionen, programmet kom fra (2.47)
  note: V.nul(TEXT), // note om lektionen, når programmet ikke kom fra et forløb (2.47)
  noteHide: V.bool,
  spoke: V.arr(NAME, 5000),
  spokeOld: V.arr(NAME, 5000),
  absent: V.arr(NAME, 200),
  exits: V.arr(V.any, 1000),
  vikar: V.nul(TEXT),
  regroup: V.nul(TEXT), // genfordel fraværende (kun den dag)
});
const VITEM = V.obj({
  id: SHORT, title: TEXT, topic: TEXT, week: V.nul(V.num), week2: V.nul(V.num), date: V.nul(SHORT),
  think: V.nul(V.obj({ k: SHORT, q: V.nul(SHORT), f: V.arr(V.str(1000), 12) })),
  cl: V.nul(V.obj({ s: SHORT, q: V.nul(TEXT), steps: V.arr(V.any, 20), who: V.nul(SHORT), cards: V.nul(V.str(4000)) })),
  acts: V.arr(TEXT, 500), hw: V.arr(TEXT, 300), goals: V.arr(TEXT, 300), fm: V.arr(SHORT, 60),
  mats: V.arr(V.any, 300), links: V.arr(V.any, 300), notes: V.arr(V.any, 300), glos: V.arr(TEXT, 300),
});
const VCOURSE = V.obj({
  id: SHORT, title: TEXT, color: SHORT, hold: V.nul(SHORT), fm: V.arr(SHORT, 60), links: V.arr(V.any, 300),
  items: V.arr(VITEM, VAL.items), about: V.nul(VITEM),
  groups: V.nul(V.obj({ sets: SETS, round: V.nul(V.num) })),
  // 🎨 tavle-tema (2.58); eget tema (2.61) med farver, skrift og billede (data-URL, kontrolleres igen i btOwn)
  theme: V.nul(V.obj({ k: SHORT, a: V.nul(SHORT), b: V.nul(SHORT), f: V.nul(SHORT), img: V.nul(V.str(1600000)) })),
  themeOwn: V.nul(V.obj({ k: SHORT, a: V.nul(SHORT), b: V.nul(SHORT), f: V.nul(SHORT), img: V.nul(V.str(1600000)) })),
});
const VCLASS = V.obj({
  id: SHORT, name: V.str(200), ppId: V.nul(SHORT), demo: V.bool,
  students: V.arr(NAME, VAL.students),
  days: V.map(VDAY, VAL.days),
  courses: V.arr(VCOURSE, VAL.courses),
  groups: V.obj({
    mode: SHORT, val: V.num, round: V.num, showRoles: V.bool, draft: V.bool,
    roles: V.arr(V.obj({ n: V.str(60), i: V.nul(V.str(20)) }), 30),
    sets: SETS,
    saved: V.arr(V.obj({ name: V.str(300), sets: SETS, round: V.nul(V.num) }), 300),
    hist: V.map(V.num, 200000),
    roleLog: V.map(V.map(V.num, 60), 200),
    roleDays: V.map(V.map(V.map(V.num, 60), 200), 400),
    roleSeen: V.map(V.num, 5000),
  }),
  pairs: V.obj({ cur: V.nul(V.arr(V.arr(NAME, 6), 200)), hist: V.map(V.num, 200000), round: V.num, skipAbsent: V.bool }),
  avoid: V.arr(V.arr(V.or(V.str(200), V.num), 4), 2000),
  together: V.arr(V.arr(V.or(V.str(200), V.num), 4), 2000),
  holds: V.arr(V.or(V.obj({ id: SHORT, name: SHORT, color: SHORT }), SHORT), 60),
  templates: V.arr(V.obj({ name: V.str(300), items: V.arr(V.any, 300) }), 300),
  duk: V.obj({
    n: V.num, order: V.nul(V.arr(NAME, VAL.students)), tasks: V.arr(V.str(300), 60), img: V.nul(V.str(BIG)),
    start: V.nul(SHORT), over: V.map(V.any, 2000), assign: V.map(V.any, 2000), days: V.map(V.any, 2000),
    vikar: V.map(V.any, 2000), dayTasks: V.map(V.any, 20), sub: V.map(V.map(NAME, 200), 2000),
  }),
  skema: V.nul(V.obj({ kind: SHORT, n: V.nul(V.num), data: V.nul(V.str(BIG)) })),
  word: V.nul(V.obj({ grade: V.nul(V.num), diff: V.nul(V.num) })),
  spkFair: V.bool,
  think: V.nul(V.obj({ k: SHORT, q: V.nul(SHORT), f: V.arr(V.str(1000), 12) })),
  lister: V.arr(V.obj({ id: SHORT, kind: SHORT, n: V.str(200), cid: V.nul(SHORT), iid: V.nul(SHORT), rows: V.arr(V.arr(V.str(300), 2), 200) }), 200),
  glosCur: V.nul(V.obj({ n: V.nul(V.str(200)), rows: V.arr(V.arr(V.str(300), 2), 200) })),
  tlCur: V.nul(V.obj({ n: V.nul(V.str(200)), rows: V.arr(V.arr(V.str(300), 2), 200) })),
  events: V.arr(V.obj({ id: SHORT, n: V.str(200), d: SHORT, e: V.nul(SHORT) }), 200), evHol: V.bool,
  fdig: V.nul(V.obj({ b: V.arr(V.str(300), 50), m: V.arr(V.str(300), 50), u: V.arr(V.str(300), 50), at: V.nul(SHORT), src: V.nul(V.str(200)) })),
  quizzes: V.arr(V.obj({ id: SHORT, n: V.str(200), cid: V.nul(SHORT), iid: V.nul(SHORT), mix: V.bool,
    qs: V.arr(V.obj({ q: V.str(600), a: V.arr(V.str(300), 6), x: V.nul(V.str(600)) }), 300) }), 200),
});
const VDB = V.obj({
  v: V.num, cur: V.num, sound: V.bool, guideDone: V.bool, seenVer: SHORT, since: SHORT, cleaned: SHORT,
  lastBackup: V.nul(SHORT), nagDay: V.nul(SHORT), schemaVersion: V.num,
  classes: V.arr(VCLASS, VAL.classes),
  dash: V.obj({
    mods: V.arr(V.obj({ t: V.str(30), w: V.num, h: V.nul(V.num), x: V.nul(V.num), y: V.nul(V.num), off: V.bool }), 80),
    bbOwn: V.arr(V.any, 500), bbKind: SHORT, bbJul: SHORT, city: V.nul(SHORT), news: V.nul(V.obj({ src: SHORT })),
  }),
  noise: V.obj({ limit: V.num, sens: V.num, beep: V.bool }),
  bd: V.obj({ hc: V.bool, z: V.num }),
  tabsOff: V.arr(SHORT, 40),
  lib: V.arr(V.obj({ id: SHORT, lines: V.arr(V.str(400), 40), src: V.nul(V.str(200)), at: V.nul(SHORT) }), 600), // 🧱 gemte klodser (2.54)
  libCat: V.map(SHORT, 2000), // 🗂 aktivitetens kategori i biblioteket, valgt af læreren (2.60)
  ferie: V.nul(V.obj({ src: SHORT, at: SHORT, list: V.arr(V.any, 200) })),
  myskema: V.nul(
    V.obj({
      lessons: V.arr(V.obj({ d: V.num, s: SHORT, e: SHORT, k: SHORT, f: SHORT, t: V.nul(SHORT), r: V.nul(SHORT) }), 1000),
      me: V.nul(SHORT), blok: V.arr(V.obj({ k: SHORT, w1: V.num, w2: V.num, t: SHORT, f: SHORT }), 3000),
      blokSY: V.nul(V.num), map: V.map(SHORT, 100), auto: V.bool, at: V.nul(SHORT), staff: V.nul(V.arr(SHORT, 400)),
      course: V.nul(V.map(SHORT, 200)), // holdets valgte forløb (2.47)
    }),
  ),
});
function vCheck(spec, v, path, bad) {
  if (v === undefined) return; // felter må mangle
  if (v === null) return spec.nul || spec.t === "any" ? undefined : bad(`${path} mangler (er tom)`);
  switch (spec.t) {
    case "any":
      return;
    case "or": {
      const errs = [];
      for (const k of spec.k) {
        const e = [];
        vCheck(k, v, path, (m) => e.push(m));
        if (!e.length) return;
        errs.push(e[0]);
      }
      return bad(errs[0]);
    }
    case "str":
      if (typeof v !== "string") return bad(`${path} skal være tekst`);
      if (v.length > spec.max) return bad(`${path} er for lang (${v.length} tegn)`);
      return;
    case "num":
      if (typeof v !== "number" || !isFinite(v)) return bad(`${path} skal være et tal`);
      return;
    case "bool":
      if (typeof v !== "boolean") return bad(`${path} skal være ja/nej`);
      return;
    case "arr":
      if (!Array.isArray(v)) return bad(`${path} skal være en liste`);
      if (v.length > spec.max) return bad(`${path} har ${v.length} punkter (højst ${spec.max})`);
      for (let i = 0; i < v.length; i++) if (vCheck(spec.of, v[i], `${path} nr. ${i + 1}`, bad) === false) return false;
      return;
    case "obj":
      if (!isObj(v)) return bad(`${path} skal være et objekt`);
      for (const k in spec.f) if (Object.prototype.hasOwnProperty.call(v, k)) if (vCheck(spec.f[k], v[k], `${path} → ${k}`, bad) === false) return false;
      return;
    case "map": {
      if (!isObj(v)) return bad(`${path} skal være et objekt`);
      const ks = Object.keys(v);
      if (ks.length > spec.max) return bad(`${path} har for mange punkter (${ks.length})`);
      for (const k of ks) {
        if (k.length > 300 || BAD_KEYS.has(k)) return bad(`${path} har en ugyldig nøgle`);
        if (vCheck(spec.of, v[k], `${path} → ${k.slice(0, 30)}`, bad) === false) return false;
      }
      return;
    }
  }
}
function validateKH(kh) {
  const errs = [];
  const bad = (m) => {
    errs.push(m);
    return errs.length < 8 ? undefined : false; // højst 8 fejl – så stoppes
  };
  if (!isObj(kh)) return ["Filen indeholder ikke Klassehjælper-data."];
  if (!Array.isArray(kh.classes) || !kh.classes.length) return ["Filen indeholder ingen klasser."];
  // klasserne kaldes ved navn i fejlbeskederne
  const named = Object.assign({}, kh, { classes: undefined });
  vCheck(VDB, named, "Indstillingerne", bad);
  if (kh.classes.length > VAL.classes) bad(`Filen har ${kh.classes.length} klasser (højst ${VAL.classes}).`);
  kh.classes.slice(0, VAL.classes).forEach((c, i) => {
    if (errs.length >= 8) return;
    const nm = isObj(c) && isStr(c.name) ? `Klasse “${c.name.slice(0, 40)}”` : `Klasse nr. ${i + 1}`;
    if (!isObj(c)) return bad(`${nm} er ikke en klasse.`);
    if (!isStr(c.name)) bad(`${nm} har intet gyldigt navn.`);
    if (!Array.isArray(c.students)) bad(`${nm}: elevlisten mangler.`);
    vCheck(VCLASS, c, nm, bad);
    if (Array.isArray(c.students)) {
      const rs = c.students.find((s) => isStr(s) && isReservedName(s));
      if (rs) bad(`${nm}: “${rs.slice(0, 20)}” kan ikke bruges som elevnavn.`);
    }
    if (c.days && isObj(c.days)) {
      const k = Object.keys(c.days).find((k) => !/^\d{4}-\d{2}-\d{2}$/.test(k));
      if (k) bad(`${nm}: dagen “${k.slice(0, 20)}” er ikke en dato.`);
    }
    try {
      if (JSON.stringify(c).length > 40 * 1048576) bad(`${nm} fylder usædvanligt meget.`);
    } catch (e) {
      bad(`${nm} kan ikke læses.`);
    }
  });
  return errs.map((m) => m.replace(/^Indstillingerne → /, "Indstilling: "));
}
function validatePP(pp) {
  if (pp == null) return [];
  let d;
  try {
    d = typeof pp === "string" ? safeParse(pp) : pp;
  } catch (e) {
    return ["Pladsplanlæggerens data kan ikke læses."];
  }
  if (!isObj(d) || !Array.isArray(d.classes)) return ["Pladsplanlæggerens data er ikke gyldige."];
  if (d.classes.length > VAL.classes) return ["Pladsplanlæggeren har for mange klasser."];
  for (const c of d.classes) {
    if (!isObj(c)) return ["En klasse i Pladser er ikke gyldig."];
    if (c.students !== undefined && (!Array.isArray(c.students) || c.students.some((s) => !isStr(s))))
      return ["Elevlisten i Pladser er ikke gyldig."];
    if (c.rooms !== undefined && !Array.isArray(c.rooms)) return ["Lokalerne i Pladser er ikke gyldige."];
  }
  return [];
}
// kaster en fejl med en forklaring, hvis noget er galt
function validateBackup(d) {
  // ældre data opgraderes først (migrateDB) – nyere data end denne app afvises
  if (isObj(d.kh) && migrateDB(d.kh) === "newer") {
    const e = Error(esc(NEWER_MSG) + "<br><small>Dine nuværende data er ikke ændret.</small>");
    e.html = true;
    throw e;
  }
  const errs = [...validateKH(d.kh), ...validatePP(d.pp)];
  if (errs.length) {
    const e = Error("Filen blev ikke indlæst, fordi den ikke er gyldig:<br>• " + errs.map(esc).join("<br>• ") + "<br><small>Dine nuværende data er ikke ændret.</small>");
    e.html = true;
    throw e;
  }
  return d;
}

/* ---------- kopi af dine data før en indlæsning ---------- */
// Gemmes i browserens database (ellers kun mens siden er åben), så indlæsningen kan fortrydes.
const BEFORE_KEY = () => CFG.storeKey + "_foer";
let beforeMem = null;
async function keepBefore(memOnly) {
  const rec = { at: Date.now(), kh: JSON.stringify(DB), pp: ppDump() };
  beforeMem = rec;
  // når man arbejder i en fil, gemmes intet i browseren – så ligger kopien kun i hukommelsen
  try {
    if (!memOnly && !FILE.mode && typeof idbOk === "function" && idbOk()) await dataIdb("readwrite", (s) => s.put(rec, BEFORE_KEY()));
  } catch (e) {}
  beforeBtn();
}
async function getBefore() {
  if (beforeMem) return beforeMem;
  try {
    if (typeof idbOk === "function" && idbOk()) return (await dataIdb("readonly", (s) => s.get(BEFORE_KEY()))) || null;
  } catch (e) {}
  return null;
}
async function dropBefore() {
  beforeMem = null;
  try {
    if (typeof idbOk === "function" && idbOk()) await dataIdb("readwrite", (s) => s.delete(BEFORE_KEY()));
  } catch (e) {}
  beforeBtn();
}
async function undoRestore() {
  const r = await getBefore();
  if (!r) return toast("Der er ingen indlæsning at fortryde.");
  const when = new Date(r.at).toLocaleString("da-DK", { dateStyle: "short", timeStyle: "short" });
  if (!(await confirmBox(`Gå tilbage til dine data fra før indlæsningen (${esc(when)})?`, "Gå tilbage"))) return;
  const d = { kh: safeParse(r.kh), pp: r.pp || null };
  if (migrateDB(d.kh) === "newer") return toast(esc(NEWER_MSG), "warn", 10000);
  if (FILE.mode) {
    fileUse(d);
    fileSaveSoon();
  } else {
    trialUse(d.kh);
    save();
    ppRestart(d.pp);
    renderClassSel();
    renderNames();
    renderAll();
  }
  await dropBefore();
  toast("↶ Dine data fra før indlæsningen er tilbage.", "ok");
}
async function beforeBtn() {
  const b = $("btnUndoRestore");
  if (b) b.hidden = !(await getBefore());
}
// kopien slettes efter 14 dage (den indeholder personoplysninger)
(async () => {
  const r = await getBefore();
  if (r && Date.now() - r.at > 14 * 864e5) dropBefore();
  else beforeBtn();
})();
$("btnUndoRestore").onclick = () => {
  $("mFile").open = false;
  undoRestore();
};

/* ---------- prøveindlæsning ----------
   Nye data (sikkerhedskopi, datafil eller "fortryd") tages først i brug, når alle klasser kan vises
   i I timen, Grupper, Forløb og Elever. Fejler noget, kommer de gamle data tilbage, og intet gemmes. */
function trialUse(kh) {
  const prev = DB;
  window.__khTrial = true;
  try {
    DB = kh;
    fileNormalize();
    const cur = DB.cur;
    for (let i = 0; i < DB.classes.length; i++) {
      DB.cur = i;
      renderNames();
      ["timen", "grupper", "forloeb", "elever"].forEach((t) => RENDER[t] && RENDER[t]());
      if (typeof renderOverblik === "function") renderOverblik();
    }
    DB.cur = cur;
  } catch (e) {
    DB = prev;
    window.__khTrial = false;
    try {
      renderClassSel();
      renderNames();
      renderAll();
    } catch (e2) {}
    const err = Error(
      "Filen blev ikke indlæst, fordi Klassehjælper ikke kunne vise dataene (" + esc(String((e && e.message) || e).slice(0, 120)) + ").<br><small>Dine nuværende data er ikke ændret.</small>",
    );
    err.html = true;
    throw err;
  }
  window.__khTrial = false;
}

/* ---------- delte grupper fra en kollega (Grupper → Del) ---------- */
const VSHARE = V.obj({
  students: V.arr(NAME, VAL.students),
  groups: V.arr(V.obj({ name: V.str(300), sets: V.arr(V.arr(NAME, 80), VAL.groupSets), names: V.arr(V.str(300), VAL.groupSets), round: V.nul(V.num), cur: V.bool }), 300),
  avoid: V.arr(V.arr(V.or(V.str(200), V.num), 4), 2000),
  together: V.arr(V.arr(V.or(V.str(200), V.num), 4), 2000),
  roles: V.arr(V.obj({ n: V.str(60), i: V.nul(V.str(20)) }), 30),
});
function validateShare(P) {
  const errs = [];
  vCheck(VSHARE, P, "Filen", (m) => (errs.push(m), errs.length < 6 ? undefined : false));
  if (isObj(P) && Array.isArray(P.groups) && P.groups.some((g) => isObj(g) && !Array.isArray(g.sets))) errs.push("En gruppe i filen har ingen elever.");
  if (isObj(P) && Array.isArray(P.students) && P.students.some((n) => isReservedName(n))) errs.push("Et elevnavn i filen kan ikke bruges.");
  if (errs.length) {
    const e = Error("Filen blev ikke brugt, fordi den ikke er gyldig:<br>• " + errs.map(esc).join("<br>• ") + "<br><small>Intet er ændret.</small>");
    e.html = true;
    throw e;
  }
  return P;
}

