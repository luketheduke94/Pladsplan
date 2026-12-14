
"use strict";
/* ---------- 🧹 Ugens dukse ----------
   Dukse går på omgang hver uge (rækkefølge) – eller følger en uploadet dukseplan.
   En plan kan være pr. uge (fx "Uge 33: Ole, Lise, …", hold 1–6 på skift, én kolonne pr. opgave)
   eller pr. ugedag (Mandag: …, Tirsdag: …, evt. med en "Vikar:"-række).
   Er en dukse fraværende i dag, kan der trækkes en tilfældig vikar. Vikar-historikken gør det
   retfærdigt: dem, der har været vikar færrest gange, kommer først. */
const DUK_TASKS = [
  "Tørre tavlen af",
  "Lufte ud i pauserne",
  "Sætte stole op",
  "Hente og bringe frugt",
  "Tjekke at gulvet er ryddet",
];
const DUK_MAX = 12; // op til 44 elever i klassen – derfor mange dukse ad gangen
const DUK_DAYS = ["", "Mandag", "Tirsdag", "Onsdag", "Torsdag", "Fredag"];
const DUK_DAYS_S = ["", "Man", "Tir", "Ons", "Tor", "Fre"];

function dukCfg() {
  const c = cls();
  // udfyld manglende felter i det samme objekt (så en reference til D aldrig bliver forældet)
  const def = {
    n: 2,
    order: null,
    start: null,
    over: {},
    assign: {},
    img: null,
    tasks: DUK_TASKS.slice(),
    days: {}, // uge-nøgle -> {1: [navne], … 5: [navne]} fra en plan pr. ugedag
    vikar: {}, // uge-nøgle -> {dag: [navne]} – planens egne vikarer (dag 0 = hele ugen)
    dayTasks: {}, // ugedag -> opgaver
    sub: {}, // dato -> {fraværende dukse: vikar}
    subFrom: null, // vikar-historikken tæller fra denne dato
  };
  c.duk = c.duk || {};
  for (const k in def) if (c.duk[k] === undefined || (c.duk[k] === null && def[k] !== null)) c.duk[k] = def[k];
  const S = c.students;
  if (!Array.isArray(c.duk.order)) c.duk.order = shuffle(S.slice());
  // nye elever kommer bagerst i rækken, og elever der er gået ud, fjernes
  c.duk.order = c.duk.order
    .filter((x) => S.includes(x))
    .concat(S.filter((x) => !c.duk.order.includes(x)));
  if (!c.duk.start) c.duk.start = mondayISO(new Date());
  return c.duk;
}
// Ferieuger tæller ikke med i dukseturen. For at ingen skifter tur bagud, regnes der kun
// med ferier fra den uge, hvor ferieplanen kom ind i Klassehjælper (D.holFrom).
function dukHolSkips(D, mon) {
  if (!D.holFrom) {
    D.holFrom = mondayISO(new Date());
    save();
  }
  const from = D.holFrom > D.start ? D.holFrom : D.start;
  if (mon <= from) return 0;
  let n = 0;
  for (let x = isoDate(from); dkey(x) < mon; x.setDate(x.getDate() + 7)) {
    const { y, w } = isoWeek(x);
    const h = holWeekYW(y, w);
    if (h && h.full) n++;
  }
  return n;
}
function mondayISO(d) {
  const m = new Date(d);
  m.setHours(12, 0, 0, 0);
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return m.toISOString().slice(0, 10);
}
const dukOff = { v: 0 }; // bladre frem og tilbage i ugerne
const dukDay = { v: 0 }; // valgt ugedag i en plan pr. dag (0 = i dag)
// I dag som ugedag 1–5 (lørdag og søndag viser mandag)
const dukTodayIdx = () => {
  const g = new Date().getDay();
  return g >= 1 && g <= 5 ? g : 1;
};
function dukWeek(off = 0) {
  const D = dukCfg();
  const d = new Date();
  d.setDate(d.getDate() + off * 7);
  const mon = mondayISO(d);
  let k = Math.round((Date.parse(mon) - Date.parse(D.start)) / (7 * 864e5));
  const L = D.order;
  const { y, w } = isoWeek(d);
  const key = y + "-" + w;
  const base = { key, w, d, mon, days: (D.days || {})[key] || null, vik: (D.vikar || {})[key] || null };
  if (D.over[key]) return Object.assign(base, { names: D.over[key], assign: (D.assign || {})[key] });
  if (!L.length) return Object.assign(base, { names: [] });
  const kk = y * 100 + w;
  if (D.span && kk >= D.span[0] && kk <= D.span[1]) return Object.assign(base, { names: [], gap: true });
  // ferieuge: ingen dukse, og turen går ikke videre
  const hw = holWeekYW(y, w);
  if (hw && hw.full) return Object.assign(base, { names: [], gap: true, hol: hw.n });
  k -= dukHolSkips(D, mon);
  const n = Math.min(D.n, L.length);
  const names = [];
  for (let i = 0; i < n; i++) names.push(L[(((k * n + i) % L.length) + L.length) % L.length]);
  return Object.assign(base, { names });
}
// Dagens dukse (til velkomstskærmen og elevkortet): på arbejde i dag, vikarer i dag og hele ugens dukse
function dukToday() {
  const out = { duty: [], subs: [], week: [] };
  const wd = new Date().getDay();
  if (!cls().students.length || !dukCfg().order.length) return out;
  const W = dukWeek(0);
  out.week = (W.names || []).slice();
  if (wd < 1 || wd > 5 || W.gap) return out;
  const d = dukTodayIdx(),
    subs = (dukCfg().sub || {})[dukDateOf(W, d)] || {},
    ab = absentToday();
  out.duty = dukDuty(W, d).filter((n) => !ab.includes(n) || !subs[n]);
  out.subs = Object.values(subs).filter((n) => typeof n === "string");
  return out;
}
// Den dag, der vises: i dag i denne uge, ellers den valgte dag (mandag som standard)
const dukShownDay = (W, big) =>
  big || (!dukDay.v && dukOff.v === 0) ? dukTodayIdx() : dukDay.v || 1;
// Hvem er på arbejde den dag (plan pr. dag) eller hele ugen
const dukDuty = (W, d) => (W.days ? W.days[d] || [] : W.names);
const dukDateOf = (W, d) => {
  const x = isoDate(W.mon);
  x.setDate(x.getDate() + (d - 1));
  return dkey(x);
};

/* ---------- vikarer ---------- */
// Hvor mange gange har hver elev været vikar (siden historikken blev nulstillet)
function dukSubHistory() {
  const D = dukCfg();
  const H = {};
  Object.entries(D.sub || {}).forEach(([dt, m]) => {
    if (D.subFrom && dt < D.subFrom) return;
    Object.values(m).forEach((n) => {
      if (!n) return;
      H[n] = H[n] || { n: 0, last: "" };
      H[n].n++;
      if (dt > H[n].last) H[n].last = dt;
    });
  });
  return H;
}
// Find en tilfældig vikar – men retfærdigt: planens egne vikarer først, derefter dem,
// der har været vikar færrest gange (og længst siden). Ved lighed trækkes der lod.
function dukPickSub(W, d, absentName) {
  const D = dukCfg();
  const dt = dukDateOf(W, d);
  const used = D.sub[dt] || {};
  const duty = dukDuty(W, d);
  const ab = absentToday();
  const taken = new Set(Object.entries(used).filter(([a]) => a !== absentName).map(([, v]) => v));
  const free = cls().students.filter((n) => !ab.includes(n) && !duty.includes(n) && !taken.has(n));
  if (!free.length) return null;
  const planVik = W.vik ? [...(W.vik[d] || []), ...(W.vik[0] || [])] : [];
  const pref = free.filter((n) => planVik.includes(n));
  const pool = pref.length ? pref : free;
  const H = dukSubHistory();
  const score = (n) => (H[n] ? H[n].n : 0);
  const min = Math.min(...pool.map(score));
  let best = pool.filter((n) => score(n) === min);
  // blandt dem med færrest: helst en, der ikke var vikar for nylig
  const oldest = best.map((n) => (H[n] ? H[n].last : "")).sort()[0];
  best = best.filter((n) => (H[n] ? H[n].last : "") === oldest);
  return best[Math.floor(Math.random() * best.length)];
}
function dukSetSub(W, d, absentName, sub) {
  const D = dukCfg();
  const dt = dukDateOf(W, d);
  checkpoint();
  D.sub[dt] = D.sub[dt] || {};
  if (sub) D.sub[dt][absentName] = sub;
  else delete D.sub[dt][absentName];
  if (!Object.keys(D.sub[dt]).length) delete D.sub[dt];
  save();
  dukRedraw();
}
// Find vikarer til alle fraværende dukse i dag
function dukSubAll(W, d) {
  const ab = absentToday();
  const D = dukCfg();
  const dt = dukDateOf(W, d);
  const miss = dukDuty(W, d).filter((n) => ab.includes(n) && !(D.sub[dt] || {})[n]);
  let got = 0;
  miss.forEach((n) => {
    const s = dukPickSub(W, d, n);
    if (!s) return;
    D.sub[dt] = D.sub[dt] || {};
    D.sub[dt][n] = s;
    got++;
  });
  if (got) {
    save();
    dukRedraw();
  }
  if (got < miss.length) toast("Der er ikke flere elever, der kan være vikar i dag.", "warn");
}

/* ---------- visning ---------- */
function renderDuk(el, big) {
  const D = dukCfg();
  const W = dukWeek(big ? 0 : dukOff.v);
  let h = big ? "" : modHead("duk");
  if (!cls().students.length) {
    el.innerHTML =
      h +
      `<p class="empty-s">Skriv elevernes navne under <a href="#" data-go="elever">Elever</a>.</p>`;
    return;
  }
  const d = dukShownDay(W, big);
  const isToday = (big || dukOff.v === 0) && d === dukTodayIdx() && new Date().getDay() >= 1 && new Date().getDay() <= 5;
  const duty = dukDuty(W, d);
  const ab = isToday ? absentToday() : [];
  const subs = isToday ? (D.sub || {})[dukDateOf(W, d)] || {} : {};
  const many = duty.length > (big ? 3 : 6);
  h += `<div class="duk ${big ? "big" : ""} ${many ? "many" : ""}">`;
  if (!big)
    h += `<div class="row center small" style="margin-bottom:8px"><button class="chip-btn" data-duk="prev" title="Ugen før" aria-label="Ugen før">◀</button><b>Uge ${W.w}${dukOff.v === 0 ? " · denne uge" : ""}</b><button class="chip-btn" data-duk="next" title="Næste uge" aria-label="Næste uge">▶</button></div>`;
  if (W.days) {
    // plan pr. ugedag: vælg dagen
    if (!big)
      h += `<div class="seg duk-days">${[1, 2, 3, 4, 5]
        .map(
          (i) =>
            `<button data-dukday="${i}" class="${i === d ? "on" : ""}" title="${DUK_DAYS[i]}">${DUK_DAYS_S[i]}${(W.days[i] || []).length ? "" : " –"}</button>`,
        )
        .join("")}</div>`;
    else h += `<div class="duk-dayname">${DUK_DAYS[d]}</div>`;
  }
  // ét navn – med vikar, hvis eleven er fraværende i dag
  const nameHtml = (x, i) => {
    if (!ab.includes(x)) return `<span class="duk-n" style="--i:${i}">${esc(x)}</span>`;
    const s = subs[x];
    if (big)
      return s
        ? `<span class="duk-n sub" style="--i:${i}">${esc(s)}<small>vikar for ${esc(x)}</small></span>`
        : `<span class="duk-n away" style="--i:${i}">${esc(x)}</span>`;
    return `<span class="duk-n away" style="--i:${i}" title="Fraværende i dag">${esc(x)}</span>${
      s
        ? `<span class="duk-sub" title="Vikar for ${esc(x)} i dag">→ <b>${esc(s)}</b> <button class="chip-btn" data-duksub="${esc(x)}" title="Træk en anden vikar">🎲</button><button class="chip-btn" data-duksubx="${esc(x)}" title="Ingen vikar">✕</button></span>`
        : `<button class="chip-btn duk-findsub" data-duksub="${esc(x)}">🎲 Find vikar</button>`
    }`;
  };
  const assign = !W.days && W.assign && W.assign.length ? W.assign : null;
  if (assign)
    // fra en uploadet oversigt: hver dukse har sin egen opgave
    h += `<div class="duk-rows">${assign.map(([t, x], i) => `<div class="duk-row">${nameHtml(x, i)}<span class="duk-t">${esc(t)}</span></div>`).join("")}</div>`;
  else if (duty.length)
    h += `<div class="duk-names">${duty.map((x, i) => `<span class="duk-cell">${nameHtml(x, i)}</span>`).join("")}</div>`;
  else
    h += `<div class="duk-names"><span class="muted small">${W.hol ? `🌴 ${esc(W.hol)} – ingen dukse` : W.days ? `Ingen dukse ${DUK_DAYS[d].toLowerCase()}` : W.gap ? "🌴 Ingen dukse i denne uge (ikke med i dukselisten)" : "Ingen dukse i denne uge"}</span></div>`;
  const missing = duty.filter((n) => ab.includes(n) && !subs[n]);
  if (!big && missing.length > 1)
    h += `<div class="row center" style="margin:-2px 0 8px"><button class="b soft sm" data-duk="suball">🎲 Find vikarer til alle ${missing.length}</button></div>`;
  const tasks = W.days && D.dayTasks && D.dayTasks[d] && D.dayTasks[d].length ? D.dayTasks[d] : D.tasks;
  if (tasks.length && !W.gap && !assign) h += `<ul class="duk-tasks">${tasks.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`;
  h += `</div>`;
  if (!big)
    h += `<div class="row center" style="margin-top:8px"><button class="chip-btn" data-duk="swap" title="Vælg andre dukse til ${W.days ? "denne dag" : "denne uge"}">🔁 Byt</button><button class="chip-btn" data-duk="set">⚙️ Indstil</button>
      <label class="chip-btn" title="Upload en dukseplan (Word, Excel, PDF, tekst eller billede)">⬆️ Upload dukseplan<input type="file" data-dukfile accept=".xlsx,.xlsm,.csv,.tsv,.docx,.odt,.pdf,.txt,.md,.html,image/*" hidden></label>
      ${D.img ? `<button class="chip-btn" data-duk="img">📄 Vis oversigten</button>` : ""}</div>`;
  el.innerHTML = h;
}
function dukRedraw() {
  document.querySelectorAll("#wDuk").forEach((e) => renderDuk(e, false));
  if (boardOpen() && bdShow.includes("duk")) renderBoard();
}
function dukSwapModal() {
  const D = dukCfg();
  const W = dukWeek(dukOff.v);
  const d = dukShownDay(W, false);
  const cur = dukDuty(W, d);
  const what = W.days ? `${DUK_DAYS[d].toLowerCase()} i uge ${W.w}` : `uge ${W.w}`;
  modModal(
    `Dukse ${what}`,
    `<p class="small muted">Klik på de elever, der skal være dukse ${what}. De andre ${W.days ? "dage" : "uger"} er uændrede.</p>
     <div class="namechips" id="dukPick">${cls()
       .students.map((x) => `<button class="nc ${cur.includes(x) ? "had" : ""}" data-dp="${esc(x)}">${esc(x)}</button>`)
       .join("")}</div>`,
    [
      ...(W.days
        ? []
        : [
            {
              t: "Følg rækkefølgen igen",
              f: () => {
                delete D.over[W.key];
                if (D.assign) delete D.assign[W.key];
                save();
                dukRedraw();
              },
            },
          ]),
      {
        t: "Gem",
        primary: true,
        f: () => {
          const pick = [...document.querySelectorAll("#dukPick .had")].map((b) => b.dataset.dp);
          checkpoint();
          if (W.days) {
            D.days[W.key][d] = pick;
            D.over[W.key] = [...new Set(Object.values(D.days[W.key]).flat())];
          } else {
            D.over[W.key] = pick;
            if (D.assign) delete D.assign[W.key];
          }
          save();
          dukRedraw();
        },
      },
    ],
  );
}
function dukSetModal() {
  const D = dukCfg();
  const H = dukSubHistory();
  const hist = Object.entries(H).sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0], "da"));
  const planWeeks = Object.keys(D.over || {}).length;
  const dayPlan = Object.keys(D.days || {}).length;
  modModal(
    "Ugens dukse",
    `${planWeeks ? `<div class="infobox small" style="margin-bottom:8px">📄 Der er en uploadet dukseplan for ${planWeeks} uger${dayPlan ? " – med forskellige dukse hver ugedag" : ""}. <button class="chip-btn" data-duk="clearplan">Fjern planen</button></div>` : ""}
     <div class="fields"><label class="field"><span>Antal dukse pr. uge (når der ikke er en plan)</span><input id="dukN" type="number" min="1" max="${DUK_MAX}" value="${D.n}" style="width:80px"></label></div>
     <label class="field"><span>Duksenes opgaver (én pr. linje)</span><textarea id="dukT" rows="5" style="width:100%">${esc(D.tasks.join("\n"))}</textarea></label>
     <label class="field"><span>Rækkefølge (én elev pr. linje – duksene tages oppefra)</span><textarea id="dukO" rows="8" style="width:100%">${esc(D.order.join("\n"))}</textarea></label>
     <button class="chip-btn" data-duk="shuffle">🎲 Bland rækkefølgen</button> <button class="chip-btn" data-duk="alpha">🔤 Alfabetisk</button>
     <h4 style="margin:16px 0 8px">🎲 Vikarer${D.subFrom ? ` <span class="small muted">siden ${esc(D.subFrom)}</span>` : ""}</h4>
     <p class="small muted" style="margin-top:0">Når en dukse er fraværende, trækkes en vikar blandt dem, der har været vikar færrest gange. Står der vikarer i dukseplanen, bruges de først.</p>
     ${hist.length ? `<div class="duk-hist">${hist.map(([n, v]) => `<span class="chip">${esc(n)} <b>${v.n}</b></span>`).join("")}</div><button class="chip-btn" data-duk="subreset" style="margin-top:8px">↺ Nulstil vikar-historikken</button>` : `<p class="small muted">Ingen har været vikar endnu.</p>`}`,
    [
      { t: "Annullér" },
      {
        t: "Gem",
        primary: true,
        f: () => {
          checkpoint();
          D.n = clamp(+$("dukN").value || 2, 1, DUK_MAX);
          D.tasks = $("dukT")
            .value.split("\n")
            .map((x) => x.trim())
            .filter(Boolean);
          const S = cls().students;
          const o = $("dukO")
            .value.split("\n")
            .map((x) => x.trim())
            .filter((x) => S.includes(x));
          const changed = o.join("\n") !== D.order.join("\n");
          D.order = [...new Set(o)];
          if (changed) {
            D.start = mondayISO(new Date()); // den nye rækkefølge begynder i denne uge
            // uger fra en uploadet plan bliver stående
            Object.keys(D.over).forEach((k) => {
              if (!(D.assign || {})[k] && !(D.days || {})[k] && !D.span) delete D.over[k];
            });
          }
          save();
          dukRedraw();
        },
      },
    ],
  );
}
function dukClearPlan() {
  const D = dukCfg();
  checkpoint();
  D.over = {};
  D.assign = {};
  D.days = {};
  D.vikar = {};
  D.dayTasks = {};
  D.span = null;
  D.img = null;
  save();
  closeModal();
  dukRedraw();
  toast("Dukseplanen er fjernet – duksene går på omgang igen.");
}
document.addEventListener("click", (e) => {
  const p = e.target.closest("[data-dp]");
  if (p) return p.classList.toggle("had");
  const dd = e.target.closest("[data-dukday]");
  if (dd) {
    dukDay.v = +dd.dataset.dukday;
    return dukRedraw();
  }
  const ds = e.target.closest("[data-duksub]");
  if (ds) {
    const W = dukWeek(0);
    const d = dukTodayIdx();
    const s = dukPickSub(W, d, ds.dataset.duksub);
    if (!s) return toast("Der er ingen ledige elever, der kan være vikar.", "warn");
    return dukSetSub(W, d, ds.dataset.duksub, s);
  }
  const dx = e.target.closest("[data-duksubx]");
  if (dx) return dukSetSub(dukWeek(0), dukTodayIdx(), dx.dataset.duksubx, null);
  const b = e.target.closest("[data-duk]");
  if (!b) return;
  const v = b.dataset.duk;
  if (v === "prev" || v === "next") {
    dukOff.v += v === "next" ? 1 : -1;
    dukDay.v = 0;
    return dukRedraw();
  }
  if (v === "swap") return dukSwapModal();
  if (v === "set") return dukSetModal();
  if (v === "suball") return dukSubAll(dukWeek(0), dukTodayIdx());
  if (v === "clearplan") return dukClearPlan();
  if (v === "subreset") {
    const D = dukCfg();
    D.subFrom = today();
    // dagens vikarer bliver stående, men tæller ikke med fremover
    save();
    b.closest(".duk-hist, h4, p")?.remove();
    b.replaceWith(document.createTextNode("Historikken er nulstillet."));
    return dukRedraw();
  }
  if (v === "shuffle" || v === "alpha") {
    const L = $("dukO")
      .value.split("\n")
      .map((x) => x.trim())
      .filter(Boolean);
    $("dukO").value = (v === "alpha" ? L.sort((a, b) => a.localeCompare(b, "da")) : shuffle(L)).join("\n");
  }
});

/* ---------- dukseplan fra en fil ----------
   Kendte opbygninger (fra rigtige planer):
   1. Uge + navne ("Uge 33 | Ole, Lise, …"), evt. med holdnummer ("1. Ole, Lise") og en Info-kolonne.
   2. Hold på skift: "Uge 48, 3, 9, 15 | Ole, Lise, …".
   3. Én kolonne pr. opgave (én elev pr. opgave), evt. to tabeller side om side.
   4. Én kolonne pr. ugedag ("Mandag: Lufte ud, Feje …") med uger som "32-41" og en "Vikar:"-række.
   5. Opgaver som en punktopstilling over tabellen ("Opgaver: 1. Feje 2. …").
   Navnene matches mod klassens elever. */
function dukNameRx(s) {
  const t = s.toLowerCase().split(/\s+/);
  const esc2 = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = t.map((x, i) =>
    i === t.length - 1 && t.length > 1 && x.replace(".", "").length <= 2
      ? esc2(x.replace(".", "")) + "\\p{L}*\\.?" // "Kim J" passer på "Kim Jensen"
      : esc2(x),
  );
  return new RegExp("(^|[^\\p{L}])(" + parts.join("[\\s-]+") + ")(?![\\p{L}])", "iu");
}
function dukMatch(text) {
  const S = cls().students;
  const firsts = {};
  S.forEach((x) => {
    const f = x.toLowerCase().split(/[\s-]+/)[0];
    firsts[f] = (firsts[f] || 0) + 1;
  });
  const hits = [];
  S.forEach((x) => {
    let m = text.match(dukNameRx(x));
    const parts = x.split(/[\s-]+/);
    // dobbeltnavn skrevet med forbogstav: "Ole K" = Ole-Kristian
    if (!m && x.includes("-") && parts.length === 2) m = text.match(dukNameRx(parts[0] + " " + parts[1][0]));
    // fornavn alene, hvis kun én elev har det fornavn ("Bo" = Bo-Erik)
    if (!m && parts.length > 1 && firsts[parts[0].toLowerCase()] === 1) m = text.match(dukNameRx(parts[0]));
    if (m) hits.push([m.index + m[1].length, x]);
  });
  // "Ole" må ikke også tælle, når "Ole-Kristian" eller "Ole K" står samme sted
  return hits
    .sort((a, b) => a[0] - b[0])
    .filter((h, i, a) => !a.some((o, j) => j !== i && o[0] === h[0] && o[1].length > h[1].length))
    .map((h) => h[1]);
}
const GENERIC_HEAD =
  /^(dukse?|dukke|navne?|elev(er)?|ugens dukse|hvem|duksene|ansvarlig|uge|week|bemanding|hold|team|gruppe|ugens rengøringshold|rengøringshold|\s*)$/i;
const DUK_SKIP_HEAD = /^(info|note|noter|bemærk\w*|kommentar\w*|ferie)/i;
const DUK_DAY_RX = /^(man|tirs|ons|tors|fre)(dag)?\b\.?:?/i;
const dukDayOf = (s) => {
  const m = (s || "").trim().match(DUK_DAY_RX);
  return m ? ["man", "tirs", "ons", "tors", "fre"].indexOf(m[1].toLowerCase()) + 1 : 0;
};
function dukWeekOf(v, isWeekCol) {
  v = (v || "").trim();
  const m = v.match(WEEK_RX);
  if (m) return +m[1];
  if (isWeekCol && /^\d{1,2}(\s|$)/.test(v) && +v.match(/^\d{1,2}/)[0] <= 53 && +v.match(/^\d{1,2}/)[0] >= 1)
    return +v.match(/^\d{1,2}/)[0];
  return /\d/.test(v) && v.length < 40 ? dateWeek(v) : null;
}
function dukKey(w) {
  // skoleåret: uge 32–53 hører til efteråret, resten til året efter
  const now = new Date();
  const y0 = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
  return (w >= 32 ? y0 : y0 + 1) + "-" + w;
}
// Ord, der er brudt midt i ved linjeskift ("grupperu m", "Kirste n"), sættes sammen igen
const DUK_SMALL = new Set(["og", "i", "er", "en", "et", "af", "på", "at", "de", "du", "vi", "op", "ud", "så", "nu", "om", "jo", "til", "to"]);
const dukFix = (t) =>
  t.replace(/(\p{L}{2,}) (\p{Ll}{1,2})(?=[\s,.;:]|$)/gu, (m, a, b) => (DUK_SMALL.has(b) ? m : a + b));
// Uge-cellen: "33", "Uge 33", "32-41", "Uge 48, 3, 9, 15", "51-2" (hen over nytår) eller en dato
function dukWeeks(v) {
  v = (v || "").trim();
  const t = v.replace(/\b(uger?|week|wk)\b\.?/gi, " ").trim();
  if (t && /^[\d\s,;.&+\-–—]*(og[\d\s,;.&+\-–—]*)*$/i.test(t) && /\d/.test(t)) {
    const out = [];
    t.replace(/\bog\b/gi, ",")
      .split(/[,;&+]|\s{1,}(?=\d)/)
      .map((x) => x.trim().replace(/\.$/, ""))
      .filter(Boolean)
      .forEach((p) => {
        const r = p.match(/^(\d{1,2})\s*[-–—]\s*(\d{1,2})$/);
        if (r) {
          let a = +r[1];
          const b = +r[2];
          for (let i = 0; i < 53 && a !== b; i++) {
            if (a >= 1 && a <= 53) out.push(a);
            a = a >= 52 ? 1 : a + 1;
          }
          out.push(b);
        } else if (/^\d{1,2}$/.test(p)) out.push(+p);
      });
    const ok = out.filter((x) => x >= 1 && x <= 53);
    if (ok.length) return [...new Set(ok)];
  }
  const w = dukWeekOf(v, true);
  return w ? [w] : [];
}
function dukParse(blocks) {
  const R = {}; // uge -> [[opgave, navn]]
  const DAYS = {}; // uge -> {dag: [navne]}
  const VIK = {}; // uge -> {dag: [navne]}
  const dayTasks = {};
  const tasks = [];
  let listTasks = [];
  const miss = new Set();
  const noteMiss = (raw) => {
    raw = (raw || "").trim();
    if (raw && !/^[-–—x?\s]*$/i.test(raw) && raw.length < 40 && !/ferie|påske|jul|vinter|fagdag|motionsdag|lejr|prøve|udgår|aflyst|helligdag|fri\b/i.test(raw)) miss.add(raw);
  };
  const put = (w, task, names, raw) => {
    if (!w || w > 53) return;
    if (!names.length) noteMiss(raw);
    names.forEach((n) => (R[w] = R[w] || []).push([task || "", n]));
    if (task && names.length && !tasks.includes(task)) tasks.push(task);
  };
  const seg = (w, label, text) =>
    text.split(/\n|;|·/).forEach((sg) => {
      const lm = sg.match(/^\s*([^:]{2,30}):\s*(.+)$/);
      if (lm && !dukMatch(lm[1]).length) put(w, lm[1].trim(), dukMatch(lm[2]), lm[2]);
      else put(w, label, dukMatch(sg), sg);
    });
  // en tabel med en kolonne pr. ugedag
  const dayTable = (rows) => {
    const hr = rows.findIndex((r) => r.filter((c) => dukDayOf(c.split("\n")[0])).length >= 3);
    if (hr < 0) return false;
    const head = rows[hr];
    const dcol = {};
    head.forEach((c, ci) => {
      const d = dukDayOf(c.split("\n")[0]);
      if (!d) return;
      dcol[ci] = d;
      const tl = c
        .split("\n")
        .slice(1)
        .map((x) => x.replace(/^[-•*\d.)\s]+/, "").replace(/:$/, "").trim())
        .filter((x) => x && !dukMatch(x).length);
      if (tl.length) dayTasks[d] = tl;
    });
    const wc = head.findIndex((c, ci) => !dcol[ci]);
    const body = rows.slice(hr + 1);
    const anyNames = body.some((r) => Object.keys(dcol).some((ci) => dukMatch(r[ci] || "").length));
    if (!anyNames) {
      // et opgaveskema uden navne: opgaverne står i første kolonne
      body.forEach((r) => {
        const t = (r[wc] || "").trim();
        if (t && !dukWeeks(t).length && !dukMatch(t).length && t.length < 60 && !listTasks.includes(t)) listTasks.push(t);
      });
      return true;
    }
    let cur = [];
    body.forEach((r) => {
      const ws = wc >= 0 ? dukWeeks(r[wc]) : [];
      if (ws.length) cur = ws;
      if (!cur.length) return;
      Object.entries(dcol).forEach(([ci, d]) => {
        const cell = (r[ci] || "").trim();
        if (!cell) return;
        const isVik = /^vikar/i.test(cell);
        const names = dukMatch(isVik ? cell.replace(/^vikar\w*:?/i, "") : cell);
        if (!names.length) return noteMiss(cell.split("\n")[0]);
        cur.forEach((w) => {
          const T = isVik ? VIK : DAYS;
          T[w] = T[w] || {};
          T[w][d] = [...new Set([...(T[w][d] || []), ...names])];
        });
      });
    });
    return true;
  };
  let inTasks = false,
    taskKind = null;
  blocks.forEach((b) => {
    if (b.type === "table") {
      inTasks = false;
      let rows = b.rows.map((r) => r.map((c) => dukFix(String(c || "").trim())));
      if (!rows.length) return;
      if (dayTable(rows)) return;
      const cols = Math.max(...rows.map((r) => r.length));
      const wcount = (ci) => rows.filter((r) => dukWeeks(r[ci]).length).length;
      // flere uge-kolonner = flere tabeller side om side (fx uge 33–3 til venstre og 4–26 til højre)
      let wcs = [];
      for (let ci = 0; ci < cols; ci++) if (wcount(ci) >= Math.max(2, rows.length * 0.4)) wcs.push(ci);
      if (!wcs.length) {
        let best = 0,
          wc = -1;
        for (let ci = 0; ci < cols; ci++) if (wcount(ci) > best) ((best = wcount(ci)), (wc = ci));
        // ugerne står hen ad første række: vend tabellen
        if (rows[0].filter((c) => dukWeekOf(c, true)).length > best) {
          rows = Array.from({ length: cols }, (_, ci) => rows.map((r) => r[ci] || ""));
          wc = 0;
        }
        if (wc < 0) return;
        wcs = [wc];
      }
      const parts = wcs.map((wc, i) => rows.map((r) => r.slice(wc, wcs[i + 1] ?? cols)));
      // overskrifterne: den sidste række med flere udfyldte felter før første uge (ikke en titel)
      const heads = parts.map((P) => {
        const first = P.findIndex((r) => dukWeeks(r[0]).length);
        return (
          P.slice(0, Math.max(0, first))
            .reverse()
            .find((r) => r.filter(Boolean).length >= 2) || []
        );
      });
      const skip = (k) => heads.some((h) => DUK_SKIP_HEAD.test((h[k] || "").trim()));
      // samme opgave står i hver deltabel – brug den udgave, der er brudt pænest
      const label = (k) => {
        const v = heads
          .map((h) =>
            (h[k] || "")
              .replace(/[:*]+$/, "")
              // ombrudt linje (fortsætter med lille bogstav) = mellemrum, ny opgave = " · "
              .replace(/\s*\n\s*(?=\p{Ll})/gu, " ")
              .replace(/\s*\n\s*/g, " · ")
              .trim(),
          )
          .filter((h) => h && !GENERIC_HEAD.test(h) && !dukMatch(h).length);
        const bad = (x) => (x.match(/(^|\s)\p{L}{1,2}(?=\s|$)/gu) || []).length;
        return v.sort((a, b) => bad(a) - bad(b) || a.length - b.length)[0] || "";
      };
      parts.forEach((P) =>
        P.forEach((r) => {
          const ws = dukWeeks(r[0]);
          if (!ws.length) return;
          r.forEach((cell, k) => {
            if (!k || !cell || skip(k)) return;
            const names = dukMatch(cell);
            // to uger i samme række (rækken er brudt over et sideskift): fordel navnene
            if (ws.length === 2 && /^\d{1,2}\s+\d{1,2}$/.test(r[0].trim()) && names.length === 2)
              names.forEach((n, j) => put(ws[j], label(k), [n], n));
            else ws.forEach((w) => seg(w, label(k), cell));
          });
        }),
      );
    } else {
      const text = (b.text || "").trim();
      // opgaver som en liste under "Opgaver:" / "Rengøringsopgaverne er følgende:"
      if (/opgave|tjans|ansvar/i.test(text) && (/:\s*$/.test(text) || /følgende/i.test(text)) && text.length < 120) {
        inTasks = true;
        taskKind = null;
        return;
      }
      if (inTasks) {
        const kind = b.bullet ? "b" : b.type === "h" ? "h" : "p";
        const t = text.replace(/^[-•*\d.)\s]+/, "").replace(/[.:]$/, "").trim();
        if (t && t.length <= 80 && (taskKind === null || kind === taskKind) && (kind !== "p" || taskKind === null) && !dukMatch(t).length) {
          taskKind = kind;
          if (!listTasks.includes(t)) listTasks.push(t);
          return;
        }
        inTasks = false;
      }
      text.split("\n").forEach((line) => {
        const m = line.match(WEEK_RX);
        if (!m) return;
        const rest = line.slice(m[0].length);
        const ws = m[2] ? Array.from({ length: Math.max(0, +m[2] - +m[1]) + 1 }, (_, i) => +m[1] + i) : [+m[1]];
        ws.forEach((w) => seg(w, "", rest.replace(/,\s*(?=[^,:]{2,30}:)/g, ";")));
      });
    }
  });
  // uger fra en plan pr. ugedag: alle ugens dukse
  Object.entries(DAYS).forEach(([w, m]) => {
    Object.values(m).forEach((ns) => ns.forEach((n) => (R[w] = R[w] || []).some((x) => x[1] === n) || R[w].push(["", n])));
  });
  return { R, days: DAYS, vikar: VIK, tasks: tasks.length ? tasks : listTasks, listTasks, dayTasks, miss: [...miss] };
}
async function dukUpload(file) {
  const D = dukCfg();
  const isImg = file.type.startsWith("image/");
  let res = { R: {}, days: {}, vikar: {}, tasks: [], dayTasks: {}, miss: [] },
    err = "";
  if (!isImg) {
    try {
      res = dukParse(await readFileBlocks(file));
    } catch (e) {
      err = e.message || String(e);
    }
  }
  const weeks = Object.keys(res.R)
    .map(Number)
    .sort((a, b) => dukKey(a).localeCompare(dukKey(b), undefined, { numeric: true }));
  const canImg = isImg || /\.pdf$/i.test(file.name);
  if (!weeks.length) {
    if (!canImg) return toast(err || "Der blev ikke fundet uger med elevnavne i filen. Tjek at navnene står ens under Elever.", "warn");
    // billede eller PDF uden læsbare navne: gem oversigten som billede
    const data = await skemaFileToImage(file);
    checkpoint();
    D.img = data;
    save();
    dukRedraw();
    return toast(isImg ? "Oversigten er gemt – tryk på 📄 Vis oversigten" : "Der blev ikke fundet elevnavne i filen, så den er gemt som billede.");
  }
  const hasDays = Object.keys(res.days).length > 0;
  const hasVik = Object.keys(res.vikar).length > 0;
  const rowOf = (w) => {
    if (res.days[w])
      return [1, 2, 3, 4, 5]
        .filter((d) => res.days[w][d])
        .map((d) => `<b>${DUK_DAYS_S[d]}:</b> ${res.days[w][d].map(esc).join(", ")}`)
        .join(" · ");
    return res.R[w].map(([t, n]) => esc(n) + (t ? ` <span class="muted">(${esc(t)})</span>` : "")).join(", ");
  };
  const preview = weeks
    .slice(0, 10)
    .map((w) => `<tr><td><b>Uge ${w}</b></td><td>${rowOf(w)}</td></tr>`)
    .join("");
  const maxN = Math.max(...weeks.map((w) => res.R[w].length));
  const allTasks = hasDays ? [...new Set(Object.values(res.dayTasks).flat())] : res.tasks;
  modModal(
    "Dukseplan fundet",
    `<p>Fandt dukse i <b>${weeks.length} uger</b> (uge ${weeks[0]}–${weeks.at(-1)}), op til <b>${maxN} dukse</b> ad gangen${hasDays ? ", <b>forskellige dukse hver ugedag</b>" : ""}${hasVik ? " og <b>vikarer</b>" : ""}.${allTasks.length ? ` Opgaver: ${allTasks.slice(0, 8).map(esc).join(", ")}${allTasks.length > 8 ? " …" : ""}.` : ""}</p>
     <table class="duk-prev">${preview}</table>${weeks.length > 10 ? `<p class="small muted">… og ${weeks.length - 10} uger mere</p>` : ""}
     ${res.miss.length ? `<div class="warnbox small">Disse navne kunne ikke kobles til en elev i klassen: ${res.miss.slice(0, 8).map(esc).join(", ")}${res.miss.length > 8 ? " …" : ""}. Tjek at navnene står ens under Elever.</div>` : ""}
     <p class="small muted">Ugerne i planen erstatter den automatiske rækkefølge. Uger, der ikke står i planen (fx ferier), har ingen dukse.</p>`,
    [
      { t: "Annullér" },
      {
        t: "Brug planen",
        primary: true,
        f: () => {
          checkpoint();
          D.assign = D.assign || {};
          D.days = D.days || {};
          D.vikar = D.vikar || {};
          weeks.forEach((w) => {
            const k = dukKey(w);
            const a = res.R[w].filter((x, i, arr) => arr.findIndex((y) => y[1] === x[1] && y[0] === x[0]) === i);
            D.over[k] = [...new Set(a.map((x) => x[1]))];
            if (a.some((x) => x[0]) && !res.days[w]) D.assign[k] = a;
            else delete D.assign[k];
            if (res.days[w]) D.days[k] = res.days[w];
            else delete D.days[k];
            if (res.vikar[w]) D.vikar[k] = res.vikar[w];
            else delete D.vikar[k];
          });
          if (hasDays) D.dayTasks = res.dayTasks;
          const tk = res.tasks.length ? res.tasks : res.listTasks;
          if (tk.length) D.tasks = tk.slice();
          // uger inden for planens periode, som ikke står i planen (ferier), har ingen dukse
          const nums = weeks.map((w) => dukKey(w).split("-").map(Number)).map(([y, w]) => y * 100 + w);
          D.span = [Math.min(...nums), Math.max(...nums)];
          if (canImg)
            skemaFileToImage(file)
              .then((d) => {
                D.img = d;
                save();
                dukRedraw();
              })
              .catch(() => {});
          save();
          dukRedraw();
          toast(`Dukseplanen for ${weeks.length} uger er sat ind`);
        },
      },
    ],
  );
}
document.addEventListener("change", (e) => {
  const f = e.target.closest("[data-dukfile]");
  if (!f || !f.files[0]) return;
  dukUpload(f.files[0])
    .catch(() => toast("Filen kunne ikke læses.", "warn"))
    .finally(() => (f.value = ""));
});
document.addEventListener("click", (e) => {
  if (!e.target.closest("[data-duk=img]")) return;
  const D = dukCfg();
  modModal("Dukseoversigt", `<img src="${safeImg(D.img)}" style="width:100%;border-radius:12px">`, [
    {
      t: "🗑 Fjern oversigten",
      f: () => {
        checkpoint();
        D.img = null;
        save();
        dukRedraw();
      },
    },
    { t: "Luk", primary: true },
  ]);
});

