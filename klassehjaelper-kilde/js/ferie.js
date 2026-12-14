
"use strict";
/* ================= FERIEPLAN =================
   Skolens ferier bruges i Forløb, Ugens dukse, I timen og Pladser.
   Udgangspunktet er Th. Langs Skoles ferieplan fra thlang.dk/diverse-info/ferieplan
   (hentet 25. november 2026). Man kan rette den eller indsætte en ny plan selv. */

const THL_FERIE_URL = "https://thlang.dk/diverse-info/ferieplan/";
const THL_FERIE = {
  src: "Th. Langs Skoles hjemmeside",
  at: "2026-11-25",
  list: [
    ["Sommerferie", "2026-06-27", "2026-08-09"],
    ["Efterårsferie", "2026-10-10", "2026-10-18"],
    ["Juleferie", "2026-12-19", "2027-01-03"],
    ["Vinterferie", "2027-02-13", "2027-02-21"],
    ["Påskeferie", "2027-03-20", "2027-03-29"],
    ["Kr. Himmelfart", "2027-05-06", "2027-05-09"],
    ["2. pinsedag", "2027-05-17", "2027-05-17"],
    ["Sommerferie", "2027-06-26", "2027-08-08"],
  ],
};
const holCfg = () => (DB.ferie && Array.isArray(DB.ferie.list) ? DB.ferie : THL_FERIE);
const isoDate = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
};
const WEEKDAY = ["man", "tir", "ons", "tor", "fre"];

// Alle hverdage med fri: "2026-10-12" → "Efterårsferie"
let holCache = null;
function holDays() {
  const L = holCfg().list;
  const key = JSON.stringify(L);
  if (holCache && holCache.key === key) return holCache.map;
  const map = new Map();
  L.forEach(([n, a, b]) => {
    for (let d = isoDate(a); d <= isoDate(b); d.setDate(d.getDate() + 1))
      if (d.getDay() % 6) map.set(dkey(d), n);
  });
  holCache = { key, map };
  return map;
}
// Ferie i en bestemt uge: { n, full, days: ["tor", "fre"] } eller null
function holWeekYW(y, w) {
  const m = mondayOf(w, y),
    map = holDays(),
    days = [],
    names = [];
  for (let i = 0; i < 5; i++) {
    const d = new Date(m);
    d.setDate(m.getDate() + i);
    const n = map.get(dkey(d));
    if (n) {
      days.push(WEEKDAY[i]);
      if (!names.includes(n)) names.push(n);
    }
  }
  return days.length ? { n: names.join(" / "), full: days.length === 5, days } : null;
}
// Uge uden år: året findes ud fra skoleåret (uge 31–53 er efteråret)
const holWeek = (w, base = schoolYearStart()) => holWeekYW(weekYear(w, base), w);
// "tor–fre" / "man"
const holDaysTxt = (h) => (h.days.length > 1 ? h.days[0] + "–" + h.days.at(-1) : h.days[0]);
// Hele ferieuger i skoleåret uden sommerferien, fx "42, 52, 53, 7, 12"
function holWeeksStr(base = schoolYearStart()) {
  const out = [];
  for (let w = 33; w <= weeksInYearY(base); w++) if ((holWeekYW(base, w) || {}).full) out.push(w);
  for (let w = 1; w <= 25; w++) if ((holWeekYW(base + 1, w) || {}).full) out.push(w);
  return out.join(", ");
}
function weeksInYearY(y) {
  return isoWeek(new Date(y, 11, 28)).w;
}
// Er det ferie i dag – eller hvornår er den næste?
function holNow(d = new Date()) {
  const t = dkey(d);
  const cur = holCfg().list.find(([, a, b]) => a <= t && t <= b);
  if (cur) return { now: true, n: cur[0], to: cur[2] };
  const next = holCfg()
    .list.filter(([, a]) => a > t)
    .sort((x, y) => (x[1] < y[1] ? -1 : 1))[0];
  if (!next) return null;
  // ferien begynder reelt den første hverdag med fri
  let s = isoDate(next[1]);
  while (!(s.getDay() % 6) && dkey(s) < next[2]) s.setDate(s.getDate() + 1);
  const days = Math.round((s - new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12)) / 864e5);
  return { now: false, n: next[0], from: dkey(s), days };
}
function holLabel() {
  const h = holNow();
  if (!h) return "";
  if (h.now) return `🌴 ${h.n}`;
  if (h.days > 60) return "";
  return `🌴 ${h.n} om ${h.days === 1 ? "1 dag" : h.days + " dage"}`;
}
const holFmt = (s) => {
  const d = isoDate(s);
  return `${d.getDate()}. ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

/* ---------- læs en ferieplan fra tekst ---------- */
// Forstår fx "Efterårsferie: 10.10.26 – 18.10.26", "Juleferie 19. december – 3. januar"
// og en tekst kopieret fra skolens hjemmeside, hvor navn og dato står på hver sin linje.
const MON_RX =
  "(jan(?:uar)?|feb(?:ruar)?|mar(?:ts)?|apr(?:il)?|maj|jun(?:i)?|jul(?:i)?|aug(?:ust)?|sep(?:t(?:ember)?)?|okt(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
// samme tegn mellem dag, måned og år, så "13/2-21/2" ikke bliver til året 2021
const D_NUM = "(\\d{1,2})([./-])(\\d{1,2})(?:\\5(\\d{2,4}))?(?!\\d)";
const D_TXT = `(\\d{1,2})\\.?\\s*${MON_RX}(?:\\s+(\\d{4}))?`;
const monIdx = (s) =>
  ["jan", "feb", "mar", "apr", "maj", "jun", "jul", "aug", "sep", "okt", "nov", "dec"].indexOf(
    s.toLowerCase().slice(0, 3),
  );
function holParse(text, base) {
  const lines = String(text || "")
    .replace(/ /g, " ")
    .split(/\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  // skoleåret står måske i teksten: "2026-2027", "2026/27"
  const ym = String(text).match(/\b(20\d\d)\s*[-/–]\s*(20)?(\d\d)\b/);
  if (base == null) base = ym ? +ym[1] : schoolYearStart();
  const out = [];
  let lastName = "";
  const year = (m, y) => (y ? (y < 100 ? 2000 + y : y) : m >= 7 ? base : base + 1); // aug–dec: efteråret
  const dateRx = new RegExp(`${D_TXT}|${D_NUM}`, "gi");
  for (const raw of lines) {
    if (/ferieplan for sfo|^sfo\b/i.test(raw)) break; // SFO's åbningsdage er ikke elevernes ferie
    if (/sfo\s*(åben|lukket)|ferielukket|skolestart|^uge\s|lukket i uge/i.test(raw)) continue;
    const ds = [];
    let m;
    dateRx.lastIndex = 0;
    while ((m = dateRx.exec(raw))) {
      if (m[1]) ds.push({ d: +m[1], m: monIdx(m[2]), y: m[3] ? +m[3] : 0 });
      else ds.push({ d: +m[4], m: +m[6] - 1, y: m[7] ? +m[7] : 0 });
    }
    const name = raw
      .replace(dateRx, "")
      .replace(/\b(mandag|tirsdag|onsdag|torsdag|fredag|lørdag|søndag)\b|\bd\.\s*/gi, "")
      .replace(/[:–—\-()]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!ds.length) {
      if (/[a-zæøå]{3}/i.test(name)) lastName = name;
      continue;
    }
    const n = /[a-zæøå]{3}/i.test(name) ? name : lastName;
    if (!n || ds.some((x) => x.m < 0 || x.m > 11 || x.d < 1 || x.d > 31)) continue;
    const a = ds[0],
      b = ds[1] || ds[0];
    // en dato uden år får sit år fra den anden dato eller fra skoleåret
    const ya = a.y ? year(a.m, a.y) : b.y && b.m >= a.m ? year(b.m, b.y) : year(a.m, 0);
    let yb = b.y ? year(b.m, b.y) : ya;
    if (!b.y && b.m < a.m) yb = ya + 1;
    const fa = `${ya}-${pad2(a.m + 1)}-${pad2(a.d)}`,
      fb = `${yb}-${pad2(b.m + 1)}-${pad2(b.d)}`;
    if (fb < fa) continue;
    if (!out.some((x) => x[1] === fa && x[2] === fb)) out.push([n.replace(/\s*\.$/, ""), fa, fb]);
    lastName = "";
  }
  return out.sort((x, y) => (x[1] < y[1] ? -1 : 1));
}
const holText = (L) =>
  L.map(([n, a, b]) => {
    const f = (s) => s.slice(8, 10) + "." + s.slice(5, 7) + "." + s.slice(0, 4);
    return `${n}: ${f(a)}${a === b ? "" : " – " + f(b)}`;
  }).join("\n");

/* ---------- vinduet med ferieplanen ---------- */
function holModal() {
  const C = holCfg();
  const own = C !== THL_FERIE;
  const rows = C.list
    .map(([n, a, b]) => {
      const ws = [];
      for (let d = isoDate(a); d <= isoDate(b); d.setDate(d.getDate() + 1))
        if (d.getDay() % 6) {
          const { w, y } = isoWeek(d);
          if (!ws.some((x) => x.w === w)) ws.push({ w, y });
        }
      const wf = ws.map(({ w, y }) => {
        const h = holWeekYW(y, w);
        return h && !h.full ? `${w} (${holDaysTxt(h)})` : w;
      });
      return `<tr><td><b>${esc(n)}</b></td><td>${holFmt(a)}${a === b ? "" : " – " + holFmt(b)}</td><td class="muted">${wf.length ? "uge " + wf.join(", ") : ""}</td></tr>`;
    })
    .join("");
  const m = openModal(
    `<h2 style="margin-top:0">🌴 Ferieplan</h2>
    <p class="small muted" style="margin-top:-6px">${own ? `Din egen ferieplan (rettet ${holFmt(C.at)}).` : `Fra ${C.src} (hentet ${holFmt(C.at)}).`} <a href="${safeUrl(THL_FERIE_URL)}" target="_blank" rel="noopener">Se skolens ferieplan ↗</a></p>
    <table class="hol-tbl"><tbody>${rows}</tbody></table>
    <p class="small muted">Ferierne vises i Forløb, Ugens dukse og I timen, og Pladser kan springe ferieugerne over.</p>
    <div id="holEdit" hidden>
      <label class="field"><span>Én ferie pr. linje – eller indsæt teksten fra skolens hjemmeside</span>
      <textarea id="holTxt" rows="9" style="width:100%" spellcheck="false">${esc(holText(C.list))}</textarea></label>
      <div id="holPrev" class="small muted"></div>
    </div>
    <div class="row" style="margin-top:12px">
      <button class="b ghost" data-h="edit">✏️ Ret ferieplanen</button>
      ${own ? `<button class="b ghost" data-h="reset">↺ Brug skolens plan</button>` : ""}
      <span class="sp"></span>
      <button class="b ghost" data-h="close">Luk</button>
      <button class="b save" data-h="save" hidden>Gem</button>
    </div>`,
    "wide",
  );
  const prev = () => {
    const L = holParse($("holTxt").value);
    $("holPrev").innerHTML = L.length
      ? `Læst: ${L.map(([n, a, b]) => `${esc(n)} (${holFmt(a)}${a === b ? "" : " – " + holFmt(b)})`).join(" · ")}`
      : `<span style="color:var(--dangerTx)">Ingen ferier fundet endnu.</span>`;
  };
  m.onclick = async (e) => {
    const b = e.target.closest("[data-h]");
    if (!b) return;
    const a = b.dataset.h;
    if (a === "close") return closeModal();
    if (a === "edit") {
      $("holEdit").hidden = false;
      b.hidden = true;
      m.querySelector('[data-h="save"]').hidden = false;
      $("holTxt").oninput = prev;
      prev();
      $("holTxt").focus();
    }
    if (a === "save") {
      const L = holParse($("holTxt").value);
      if (!L.length) return toast("Der blev ikke fundet nogen ferier i teksten.", "warn");
      checkpoint();
      DB.ferie = { src: "dig", at: today(), list: L };
      save();
      closeModal();
      holChanged();
      toast(`🌴 Ferieplanen er gemt (${L.length} ferier).`);
    }
    if (a === "reset") {
      if (!(await confirmBox("Brug Th. Langs Skoles ferieplan igen i stedet for din egen?", "Brug skolens")))
        return;
      checkpoint();
      delete DB.ferie;
      save();
      holChanged();
      holModal();
    }
  };
}
function holChanged() {
  holCache = null;
  if (typeof ppHolidays === "function") ppHolidays();
  renderAll();
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-holplan]");
  if (b) {
    e.preventDefault();
    holModal();
  }
});

