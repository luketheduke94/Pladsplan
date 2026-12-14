
"use strict";
/* Grupper og Forløb forbundet: faste grupper til et forløb, "Lav grupper" fra en lektion,
   gruppestørrelse fra planen og roller, der går på skift fra lektion til lektion. */

// "grupper á 4", "grupper a 3", "4-mandsgrupper", "grupper på 5", "3 i hver gruppe", "par" → 4/3/4/5/3/2
function grpSizeFrom(text) {
  const t = String(text || "").toLowerCase();
  let m =
    t.match(/grupper?\s*(?:á|à|a|af|på|med)\s*(\d{1,2})/) ||
    t.match(/(\d{1,2})\s*-?\s*(?:mands|personers?|pers\.?)\s*-?\s*grupper?/) ||
    t.match(/(\d{1,2})\s*(?:elever\s*)?i\s*hver\s*gruppe/) ||
    t.match(/grupper?\s*\(\s*(\d{1,2})\s*\)/);
  if (m && +m[1] >= 2 && +m[1] <= 12) return +m[1];
  if (/\b(makkerpar|i par|parvis|to og to|2 og 2)\b/.test(t)) return 2;
  return 0;
}
const GRP_WORD = /(grupp|makkerpar|\bi par\b|parvis|\bcl[- ]?struktur)/i;
const itemText = (it) => [it.title, ...(it.acts || []), ...(it.goals || []), it.info || ""].join("\n");
const itemHasGroups = (it) => GRP_WORD.test(itemText(it));
// størrelsen foreslås fra lektionen, ellers fra hele forløbet, ellers klassens indstilling
function grpSizeFor(c, it) {
  if (it) {
    const s = grpSizeFrom(itemText(it));
    if (s) return s;
  }
  for (const x of [c.about, ...c.items]) {
    const s = x && grpSizeFrom(itemText(x));
    if (s) return s;
  }
  const G = cls().groups;
  return G.mode === "size" ? G.val : 0;
}
function courseGroupsNew(c, size) {
  const S = cls().students.filter((n) => !isAbsent(n)); // fraværende i dag kommer ikke med (2.51)
  const G = cls().groups;
  const sizes = size ? groupSizes(S.length, "size", size) : groupSizes(S.length, G.mode, G.val);
  return { sets: makeGroups(S, sizes, G.hist || {}), names: [], round: 0, lastItem: null, size: size || 0, date: today() };
}
// forløb, der er i gang i denne uge og har faste grupper
function activeCourseGroups() {
  const w = curW();
  return cls().courses.filter((c) => c.groups && c.groups.sets && c.items.some((it) => inWeek(it, w)));
}
// kort i forløbet
function courseGroupsCard(c) {
  const g = c.groups;
  const sz = grpSizeFor(c);
  const S = cls().students;
  if (!S.length) return "";
  const has = g && g.sets;
  const groupLessons = c.items.filter(itemHasGroups).length;
  let h = `<details class="card cg-card" ${has || groupLessons ? "open" : ""}><summary><h3>👥 Forløbets grupper</h3><span class="small muted">${
    has
      ? `${g.sets.length} faste grupper`
      : groupLessons
        ? `${groupLessons} ${groupLessons === 1 ? "punkt nævner" : "punkter nævner"} gruppearbejde${sz ? ` · grupper á ${sz}` : ""}`
        : "Ingen faste grupper"
  }</span></summary>`;
  if (!has) {
    const saved = cls().groups.saved || [];
    h += `<p class="small muted" style="margin:8px 0">Giv forløbet faste grupper, så de samme grupper bruges hele forløbet – i forløbet, på tavlen og på vikarsedlen.</p>
      <div class="row" style="gap:8px;flex-wrap:wrap">
        <button class="b fun" data-cg="new">✨ Lav nye grupper${sz ? ` á ${sz}` : ""}</button>
        ${cls().groups.sets ? `<button class="b soft" data-cg="cur">Brug klassens nuværende grupper</button>` : ""}
        ${saved.length ? `<select id="cgSaved"><option value="">Hent gemte grupper …</option>${saved.map((s, i) => `<option value="${i}">${esc(s.name)}</option>`).join("")}</select>` : ""}
      </div>`;
  } else {
    const roles = cls().groups.roles || [];
    h += `<div class="cg-grid">${g.sets
      .map((set, i) => {
        const rs = roles.length ? rolesFor(set, g.round) : [];
        return `<div class="cg-g"><b>${esc((g.names && g.names[i]) || "Gruppe " + (i + 1))}</b>${set
          .map((n, k) => `<span>${esc(n)}${rs[k] && rs[k].length ? ` <small>${rs[k].map((r) => r.i).join("")}</small>` : ""}</span>`)
          .join("")}</div>`;
      })
      .join("")}</div>
      <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px">
        <button class="b show" data-cg="board">📺 Vis for klassen</button>
        <button class="b soft" data-cg="open" title="Åbn grupperne i Grupper, hvor du kan bytte elever">✏️ Ret i Grupper</button>
        <span class="sp"></span>
        <button class="b soft" data-cg="new" title="Lav nye grupper til forløbet">🔀 Nye</button>
        <button class="icon-btn sm" data-cg="del" title="Fjern forløbets grupper">🗑</button>
      </div>`;
    const miss = S.filter((n) => !g.sets.flat().includes(n) && !isAbsent(n));
    const away = S.filter((n) => !g.sets.flat().includes(n) && isAbsent(n));
    if (miss.length) h += `<p class="small" style="margin:8px 0 0">Ikke i en gruppe: <b>${miss.map(esc).join(", ")}</b> <button class="chip-btn" data-cg="fix">Fordel dem</button></p>`;
    if (away.length) h += `<p class="small muted" style="margin:8px 0 0">🚪 Fraværende i dag og ikke med: ${away.map(esc).join(", ")}</p>`;
  }
  return h + `</details>`;
}
// knap på et punkt, der nævner gruppearbejde
function itemGroupBtn(it, c) {
  if (!itemHasGroups(it) || !cls().students.length) return "";
  const s = grpSizeFrom(itemText(it));
  return `<button class="chip-btn" data-ia="grp" title="${c.groups && c.groups.sets ? "Vis forløbets grupper for klassen – rollerne skifter fra lektion til lektion" : "Lav grupper til forløbet"}">👥 ${c.groups && c.groups.sets ? "Grupper" : "Lav grupper"}${s ? ` á ${s}` : ""}</button>`;
}
// fra en lektion: lav (eller hent) forløbets grupper (rollerne bliver, hvor de er – runder er fjernet i 2.50)
function itemGroups(c, it) {
  if (!c.groups || !c.groups.sets) {
    checkpoint();
    c.groups = courseGroupsNew(c, grpSizeFor(c, it));
    c.groups.lastItem = it.id;
    save();
    renderForloeb();
    toast(`Forløbet har nu ${c.groups.sets.length} faste grupper 👥 De bruges hele forløbet.`);
  } else if (c.groups.lastItem !== it.id) {
    checkpoint();
    c.groups.lastItem = it.id;
    save();
    renderForloeb();
  }
  logRoles(c.groups.sets, c.groups.round, "c:" + c.id);
  showGroupBoard(c.groups.sets, c.groups.round, "👥 " + c.title + (it.title ? " · " + it.title : ""), undefined, c.groups.names || []);
}
document.addEventListener("change", (e) => {
  if (e.target.id !== "cgSaved" || e.target.value === "") return;
  const c = course(),
    s = cls().groups.saved[+e.target.value];
  if (!c || !s) return;
  checkpoint();
  c.groups = { sets: s.sets.map((x) => x.slice()), names: (s.names || []).slice(), round: 0, lastItem: null, date: today() };
  save();
  renderForloeb();
  toast(`Forløbet bruger nu “${s.name}” 👥`);
});
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-cg]");
  if (!b) return;
  const c = course();
  if (!c) return;
  const a = b.dataset.cg;
  if (a === "new") {
    if (c.groups && c.groups.sets && !(await confirmBox("Lav nye grupper til forløbet? De nuværende erstattes.", "Lav nye"))) return;
    checkpoint();
    c.groups = courseGroupsNew(c, grpSizeFor(c));
    save();
    toast("Forløbet har fået nye grupper ✨");
  }
  if (a === "cur") {
    const G = cls().groups;
    checkpoint();
    c.groups = { sets: G.sets.map((x) => x.slice()), names: (G.names || []).slice(), round: G.round || 0, lastItem: null, date: today() };
    save();
  }
  if (a === "board") {
    logRoles(c.groups.sets, c.groups.round, "c:" + c.id);
    return showGroupBoard(c.groups.sets, c.groups.round, "👥 " + c.title, undefined, c.groups.names || []);
  }
  if (a === "open") {
    const G = cls().groups;
    checkpoint();
    G.sets = c.groups.sets.map((x) => x.slice());
    G.names = (c.groups.names || []).slice();
    G.round = c.groups.round;
    G.fromCourse = c.id;
    save();
    showTab("grupper");
    return toast(`Forløbets grupper er åbnet i Grupper. Ændringer gemmes tilbage i “${c.title}”.`, "info", 5000);
  }
  if (a === "fix") {
    checkpoint();
    const S = cls().students;
    c.groups.sets = c.groups.sets.map((g) => g.filter((n) => S.includes(n)));
    S.filter((n) => !c.groups.sets.flat().includes(n) && !isAbsent(n)).forEach((n) => c.groups.sets.slice().sort((x, y) => x.length - y.length)[0].push(n));
    save();
  }
  if (a === "del") {
    if (!(await confirmBox("Fjern forløbets faste grupper?", "Fjern"))) return;
    checkpoint();
    delete c.groups;
    save();
  }
  renderForloeb();
});

/* ---------- roller, eleverne har haft (til Overblik pr. elev) ---------- */
// En runde tælles én gang pr. dag og pr. gruppesæt, når den bruges (vises, skiftes eller hentes).
function logRoles(sets, round, src = "g") {
  const G = cls().groups;
  const R = G.roles || [];
  if (!sets || !R.length) return;
  G.roleDays = G.roleDays || {};
  G.roleSeen = G.roleSeen || {};
  // kort nøgle (et fingeraftryk af gruppesættet) – navnene kan fylde mange hundrede tegn i store klasser
  const key = today() + "|" + src + "|" + round + "|#" + shortHash(setKey(sets));
  if (G.roleSeen[key]) return;
  // hold kun de seneste 400 nøgler
  const ks = Object.keys(G.roleSeen);
  if (ks.length > 400) ks.slice(0, ks.length - 400).forEach((k) => delete G.roleSeen[k]);
  G.roleSeen[key] = 1;
  sets.forEach((set) => {
    const rs = rolesFor(set, round);
    set.forEach((n, k) =>
      (rs[k] || []).forEach((r) => {
        if (r.n === "Medspiller" || isReservedName(n) || isReservedName(r.n)) return;
        // tælles pr. dag, så tællingerne kan ryddes op efter 60 dage
        const D = (G.roleDays[today()] = G.roleDays[today()] || {});
        const L = (D[n] = D[n] || {});
        L[r.n] = (L[r.n] || 0) + 1;
      }),
    );
  });
  save();
}

// Grupperoller pr. elev, lagt sammen for de dage, der er gemt (højst 60 dage tilbage)
function roleSum(c) {
  const out = {};
  const RD = (c.groups && c.groups.roleDays) || {};
  for (const d of Object.keys(RD))
    for (const n of Object.keys(RD[d] || {})) {
      if (isReservedName(n)) continue;
      const o = (out[n] = out[n] || {});
      for (const r of Object.keys(RD[d][n] || {})) if (!isReservedName(r)) o[r] = (o[r] || 0) + (+RD[d][n][r] || 0);
    }
  return out;
}

