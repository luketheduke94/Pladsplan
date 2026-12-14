
"use strict";
/* 🗓️ Mit skema (Pakke 3, version 2.39)
   Lærerens eget skema bygges af klassernes skemaer (én linje pr. time med lærernes initialer)
   og skolens blokkalender (Excel, fanen "Blok"). Klassehjælper finder selv lærerens timer ud fra initialerne,
   viser "Nu/Næste" i I timen og kan skifte klasse efter skemaet.
   Data: DB.myskema = { lessons: [{ d, s, e, k, f, t, r }], me, blok: [{ k, w1, w2, t, f }], blokSY, map: { "6KL": klasse-id }, auto, at }
   Alt bliver på computeren. */

const SK_DAYS = ["søndag", "mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag"];
const SK_DAY_RX = /^(man|tir|ons|tor|fre)[a-zæøå]*\.?$/i;
function mySkema() {
  const S = (DB.myskema = DB.myskema && typeof DB.myskema === "object" ? DB.myskema : {});
  // kun timer i den form, Klassehjælper selv laver (data kan komme fra en fil)
  const T = /^\d\d:\d\d$/,
    str = (x, n) => typeof x === "string" && x.length <= n;
  S.lessons = (Array.isArray(S.lessons) ? S.lessons : []).filter(
    (l) => l && [1, 2, 3, 4, 5].includes(l.d) && T.test(l.s) && T.test(l.e) && /^\d{1,2}KL$/.test(l.k) && str(l.f, 20) && str(l.t || "", 60) && str(l.r || "", 40),
  );
  S.blok = (Array.isArray(S.blok) ? S.blok : []).filter(
    (b) => b && /^\d{1,2}KL$/.test(b.k) && Number.isInteger(b.w1) && Number.isInteger(b.w2) && str(b.t, 60) && str(b.f, 20),
  );
  S.map = S.map && typeof S.map === "object" && !Array.isArray(S.map) ? S.map : {};
  S.me = typeof S.me === "string" ? S.me : "";
  S.staff = (Array.isArray(S.staff) ? S.staff : []).filter((x) => typeof x === "string" && /^[A-ZÆØÅ]{2,3}$/.test(x)).slice(0, 400);
  if (typeof S.auto !== "boolean") S.auto = false;
  // holdets valgte forløb (2.47): { "6KL|ENG": forløbs-id }
  const co = S.course && typeof S.course === "object" && !Array.isArray(S.course) ? S.course : {};
  S.course = {};
  Object.keys(co).forEach((k) => {
    if (/^\d{1,2}KL\|[^|]{1,20}$/.test(k) && typeof co[k] === "string" && co[k].length <= 40) S.course[k] = co[k];
  });
  return S;
}
const skHasLessons = () => !!DB.myskema && mySkema().lessons.length > 0;
// "6KL", "6. kl.", "6.A", "9.b", "6 klasse" → "6KL"
function skClassKey(s) {
  const m = String(s || "")
    .trim()
    .match(/^(\d{1,2})\s*(?:\.?\s*(?:kl(?:asse)?\.?|[a-dA-D]\b)|$)/i);
  return m ? m[1] + "KL" : "";
}
const skTime = (h, m) => String(+h).padStart(2, "0") + ":" + m;
const skMin = (t) => {
  const [h, m] = t.split(":");
  return +h * 60 + +m;
};
const skInitials = (t) =>
  String(t || "")
    .toUpperCase()
    .split(/[/,\s]+/)
    .map((x) => x.trim())
    .filter(Boolean);
const skDayIdx = (s) => {
  const m = String(s || "")
    .trim()
    .match(SK_DAY_RX);
  return m ? ["man", "tir", "ons", "tor", "fre"].indexOf(m[1].toLowerCase()) + 1 : 0;
};

/* ---------- indlæsning af tekst ---------- */
// Én linje pr. time: "Mandag | 10:15–11:15 | 6KL | ENG | BU/LDH/TH | Lokale 12" (| eller tabulator eller ;)
// Linjer, der ikke kan læses, kommer tilbage, så læreren kan se dem.
function skemaParse(text) {
  const out = [],
    bad = [];
  let lastDay = 0;
  String(text || "")
    .replace(/\r/g, "")
    .split("\n")
    .forEach((raw, i) => {
      const line = raw.trim();
      if (!line || /^#/.test(line)) return;
      let p = line.split(/\s*[|\t;]\s*/).filter((x, j, a) => x !== "" || j < a.length - 1);
      if (p.length < 3) {
        // "Mandag 10:15-11:15 6KL ENG BU/LDH/TH"
        const m = line.match(/^(\S+)?\s*(\d{1,2}[.:]\d{2}\s*[-–]\s*\d{1,2}[.:]\d{2})\s+(\S+(?:\s*kl\.?)?)\s+(\S+)\s*(\S+)?\s*(.*)$/i);
        if (m) p = [m[1] || "", m[2], m[3], m[4], m[5] || "", m[6] || ""];
      }
      const dIdx = skDayIdx(p[0]);
      if (dIdx) lastDay = dIdx;
      else if (p[0] && !/^\d/.test(p[0])) return bad.push([i + 1, raw]);
      else p = ["", ...p];
      const tm = (p[1] || "").match(/(\d{1,2})[.:](\d{2})\s*[-–]\s*(\d{1,2})[.:](\d{2})/);
      const k = skClassKey(p[2]);
      const f = String(p[3] || "")
        .trim()
        .toUpperCase()
        .slice(0, 20);
      if (!lastDay || !tm || !k || !f) return bad.push([i + 1, raw]);
      out.push({
        d: lastDay,
        s: skTime(tm[1], tm[2]),
        e: skTime(tm[3], tm[4]),
        k,
        f,
        t: skInitials(p[4]).join("/").slice(0, 60),
        r: String(p[5] || "")
          .trim()
          .slice(0, 40),
      });
    });
  // samme klasse, dag og tid to gange (fx 9.A og 9.B) → én time
  const seen = new Set();
  const lessons = out.filter((l) => {
    const key = [l.d, l.s, l.k, l.f].join("|");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { lessons, bad };
}
const skemaText = (L) =>
  L.slice()
    .sort((a, b) => a.k.localeCompare(b.k) || a.d - b.d || skMin(a.s) - skMin(b.s))
    .map((l) => [SK_DAYS[l.d].replace(/^./, (c) => c.toUpperCase()), l.s + "–" + l.e, l.k, l.f, l.t, l.r].filter((x, j) => j < 5 || x).join(" | "))
    .join("\n");

/* ---------- blokkalender fra Excel (fanen "Blok") ---------- */
// Rækkerne: "Periode | B1 | B2 …", "Ugenr. | 33 - 34 | …", så for hver klasse en række med initialer og en række med fag.
function blokFromRows(rows) {
  const r0 = rows.findIndex((r) => /^uge/i.test(String(r[0] || "").trim()) && r.slice(1).some((c) => /\d{1,2}\s*[-–]\s*\d{1,2}/.test(c || "")));
  if (r0 < 0) return null;
  const W = rows[r0].map((c) => {
    const m = String(c || "").match(/(\d{1,2})\s*(?:[-–]\s*(\d{1,2}))?/);
    return m ? [+m[1], +(m[2] || m[1])] : null;
  });
  const out = [];
  for (let i = r0 + 1; i < rows.length; i++) {
    const k = skClassKey(rows[i][0]);
    if (!k) continue;
    const subj = rows[i + 1] && !skClassKey(rows[i + 1][0]) ? rows[i + 1] : [];
    for (let j = 1; j < rows[i].length; j++) {
      const t = skInitials(rows[i][j]).join("/");
      if (!t || !W[j]) continue;
      out.push({
        k,
        w1: W[j][0],
        w2: W[j][1],
        t: t.slice(0, 60),
        f: String(subj[j] || "BLOK")
          .trim()
          .toUpperCase()
          .slice(0, 20),
      });
    }
  }
  return out.length ? out : null;
}
async function blokFromFile(file) {
  const bl = await readFileBlocks(file);
  const all = Array.isArray(bl) ? bl : (bl && bl.blocks) || [];
  // helst fanen, der hedder "Blok" – ellers den første tabel, der ligner en blokkalender
  const tables = [];
  all.forEach((b, i) => {
    if (b.type !== "table") return;
    const h = all[i - 1] && all[i - 1].type === "h" ? all[i - 1].text : "";
    tables[/^\s*blok\s*$/i.test(h) ? "unshift" : "push"](b);
  });
  // alle initialer i filen (lærerne) – hjælper tekstgenkendelsen med at læse initialerne i skemaerne
  const subj = new Set();
  let res = null;
  for (const t of tables) {
    const r = blokFromRows(t.rows);
    if (r) {
      res = r;
      r.forEach((b) => subj.add(b.f));
      break;
    }
  }
  if (!res) return null;
  const staff = new Set();
  tables.forEach((t) =>
    t.rows.forEach((row) =>
      row.forEach((c) =>
        String(c || "")
          .split(/[/,\s]+/)
          .forEach((x) => /^[A-ZÆØÅ]{2,3}$/.test(x) && !subj.has(x) && !SK_NOT_STAFF.test(x) && staff.add(x)),
      ),
    ),
  );
  res.staff = [...staff].sort().slice(0, 400);
  return res;
}
// fag og ord, der ikke er initialer
const SK_NOT_STAFF = /^(DAN|ENG|MAT|TYS|KUL|SCI|MUS|IDR|BIL|TEA|TRI|TLF|STU|UGE|NR|KL|OG|PÅ|DE|ER|EN|ET|AF|TIL|FRA|MED|FAG)$/;
function blokFor(k, w, sy) {
  const S = mySkema();
  if (S.blokSY && sy !== undefined && sy !== S.blokSY) return null;
  return S.blok.find((b) => b.k === k && (b.w1 <= b.w2 ? b.w1 <= w && w <= b.w2 : w >= b.w1 || w <= b.w2)) || null;
}

/* ---------- mine timer ---------- */
// Lærerens timer en bestemt dag: timer med lærerens initialer + BLOK i de uger, hvor blokkalenderen siger det
function skemaDay(d = new Date()) {
  if (!skHasLessons()) return [];
  const S = mySkema();
  const wd = d.getDay();
  if (!S.lessons.length || wd < 1 || wd > 5) return [];
  if (typeof holNow === "function") {
    const h = holNow(d);
    if (h && h.now) return [];
  }
  const me = S.me.toUpperCase(),
    w = isoWeek(d).w,
    sy = schoolYearStart(d);
  const out = [];
  S.lessons
    .filter((l) => l.d === wd)
    .forEach((l) => {
      const T = skInitials(l.t);
      if (/^BLOK/.test(l.f)) {
        const b = blokFor(l.k, w, sy);
        if (!b) return;
        const BT = skInitials(b.t);
        if (me && !BT.includes(me)) return;
        out.push(Object.assign({}, l, { f: b.f, blok: true, with: BT.filter((x) => x !== me) }));
      } else if (!me || T.includes(me)) out.push(Object.assign({}, l, { with: T.filter((x) => x !== me) }));
    });
  return out.sort((a, b) => skMin(a.s) - skMin(b.s));
}
// Nu og næste (fra 5 minutter før en time)
function skemaNow(now = new Date()) {
  const L = skemaDay(now),
    t = now.getHours() * 60 + now.getMinutes();
  const cur = L.find((l) => skMin(l.s) - 5 <= t && t < skMin(l.e)) || null;
  const next = L.find((l) => skMin(l.s) > t && l !== cur) || null;
  return { cur, next, all: L };
}
// Klassen i Klassehjælper for en klasse i skemaet ("6KL"): valgt af læreren, ellers gættet ud fra tallet i navnet
function skemaClassIdx(k) {
  const S = mySkema();
  const id = S.map[k];
  let i = id ? DB.classes.findIndex((c) => c.id === id) : -1;
  if (i < 0 && id !== "none") i = DB.classes.findIndex((c) => skClassKey(c.name) === k);
  return i;
}
const skLabel = (l) => `${l.k.replace("KL", ". kl.")} ${l.f}${l.blok ? " (blok)" : ""}`;

/* ---------- Nu/Næste i I timen ---------- */
function skemaStrip() {
  const el = $("skemaNow");
  if (!el) return;
  if (!skHasLessons()) {
    el.hidden = true;
    return;
  }
  const { cur, next } = skemaNow();
  el.hidden = !cur && !next;
  el.innerHTML =
    (cur ? `<span class="skn-cur"><b>Nu:</b> ${esc(skLabel(cur))} <span class="muted">(til ${cur.e})</span>${typeof skLessonHtml === "function" ? skLessonHtml(cur) : ""}</span>` : "") +
    (next ? `<span class="skn-next"><b>Næste:</b> ${esc(skLabel(next))} kl. ${next.s}${next.r ? ", " + esc(next.r) : ""}</span>` : "") +
    `<button class="chip-btn" data-skopen title="Mit skema">🗓️</button>`;
}

/* ---------- skift klasse efter skemaet ---------- */
let skAuto = false, // sand, mens Klassehjælper selv skifter (så det ikke tæller som lærerens eget valg)
  skManual = "", // lærerens eget skift i en time: respekteres til næste time
  skBanner = "";
const skLessonKey = (l) => dkey() + "|" + l.s + "|" + l.k;
function skemaOnManualSwitch() {
  if (skAuto) return;
  if (!skHasLessons()) return;
  const { cur } = skemaNow();
  skManual = cur ? skLessonKey(cur) : "";
}
function skemaBusy() {
  const a = document.activeElement;
  return (
    (typeof TM === "object" && TM.run) ||
    (typeof boardOpen === "function" && boardOpen()) ||
    (typeof tvOn === "function" && tvOn()) ||
    $("modal").classList.contains("on") ||
    !!(a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)))
  );
}
function skemaTick(force) {
  skemaStrip();
  const bn = $("skemaBanner");
  if (!skHasLessons() || !mySkema().auto) {
    if (bn) bn.hidden = true;
    return;
  }
  const { cur } = skemaNow();
  if (!cur) {
    if (bn) bn.hidden = true;
    return;
  }
  const key = skLessonKey(cur);
  const i = skemaClassIdx(cur.k);
  if (i < 0 || i === DB.cur || skManual === key) {
    if (bn) bn.hidden = true;
    return;
  }
  if (skemaBusy() && !force) {
    // midt i noget: spørg i stedet for at skifte
    if (bn && skBanner !== key + "|x") {
      bn.hidden = false;
      bn.innerHTML = `🗓️ <b>${esc(skLabel(cur))}</b> har time nu – <button class="b soft sm" data-skgo="${i}">Skift til ${esc(DB.classes[i].name)}</button><button class="icon-btn xs" data-skno aria-label="Ikke nu">✕</button>`;
      bn.dataset.key = key;
    }
    return;
  }
  if (bn) bn.hidden = true;
  const from = DB.cur;
  skAuto = true;
  switchClass(i);
  skAuto = false;
  toast(`🗓️ Skiftet til ${esc(DB.classes[i].name)} – ${esc(cur.f)}${cur.blok ? " (blok)" : ""}`, "info", 6000, {
    label: "Fortryd",
    fn: () => {
      skManual = key;
      skAuto = true;
      switchClass(from);
      skAuto = false;
    },
  });
}
document.addEventListener("click", (e) => {
  const g = e.target.closest && e.target.closest("[data-skgo]");
  if (g && g.ownerDocument === document) {
    $("skemaBanner").hidden = true;
    skAuto = true;
    switchClass(+g.dataset.skgo);
    skAuto = false;
    return;
  }
  const n = e.target.closest && e.target.closest("[data-skno]");
  if (n && n.ownerDocument === document) {
    const bn = $("skemaBanner");
    skManual = bn.dataset.key || "";
    bn.hidden = true;
    return;
  }
  const o = e.target.closest && e.target.closest("[data-skopen]");
  if (o && o.ownerDocument === document) skemaModal();
});
setInterval(() => skemaTick(), 30000);
document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && skemaTick());

/* ---------- dialogen "🗓️ Mit skema" ---------- */
let skDraft = null,
  skWeekOff = 0;
function skemaModal() {
  const S = DB.myskema ? mySkema() : { lessons: [], me: "", blok: [], map: {}, auto: true };
  skDraft = {
    text: skemaText(S.lessons),
    me: S.me,
    blok: S.blok.slice(),
    blokSY: S.blokSY,
    map: Object.assign({}, S.map),
    auto: S.lessons.length ? S.auto : true,
    staff: (S.staff || []).slice(),
    unsure: new Set(),
  };
  skWeekOff = 0;
  const m = openModal(skemaModalHtml(), "wide sk-modal");
  m.oninput = (e) => {
    if (e.target.id === "skText") skDraft.text = e.target.value;
    if (e.target.id === "skMe") skDraft.me = e.target.value.trim().toUpperCase().slice(0, 8);
    if (e.target.id === "skText" || e.target.id === "skMe") skemaPreview();
  };
  m.onchange = async (e) => {
    if (e.target.dataset.skmap !== undefined) {
      skDraft.map[e.target.dataset.skmap] = e.target.value;
      return;
    }
    if (e.target.id === "skAuto") skDraft.auto = e.target.checked;
    if (e.target.id === "skImg" && e.target.files.length) {
      const files = [...e.target.files];
      e.target.value = "";
      return skemaOcrFiles(files);
    }
    if (e.target.id === "skBlokFile" && e.target.files[0]) {
      let r = null;
      try {
        r = await blokFromFile(e.target.files[0]);
      } catch (err) {
        r = null;
      }
      if (!r) return toast("Der var ingen blokkalender i filen. Den skal have en række med “Ugenr.” og en række pr. klasse.", "warn", 6000);
      skDraft.blok = r;
      skDraft.staff = r.staff || [];
      skDraft.blokSY = schoolYearStart();
      $("skBlokInfo").innerHTML = skBlokInfo();
      skemaPreview();
      toast(`Blokkalenderen er læst: ${r.length} perioder.`);
    }
  };
  m.onclick = (e) => {
    const b = e.target.closest("[data-sk]");
    if (!b) return;
    const a = b.dataset.sk;
    if (a === "prev" || a === "next" || a === "now") {
      skWeekOff = a === "now" ? 0 : skWeekOff + (a === "prev" ? -1 : 1);
      return skemaPreview();
    }
    if (a === "close") return closeModal();
    if (a === "del") {
      return confirmBox("Slet dit skema og blokkalenderen fra Klassehjælper?", "Slet").then((ok) => {
        if (!ok) return;
        checkpoint();
        delete DB.myskema;
        save();
        closeModal();
        skemaTick();
        toast("Dit skema er slettet.");
      });
    }
    if (a === "save") {
      const { lessons, bad } = skemaParse(skDraft.text);
      if (!lessons.length) return toast("Der er ingen timer at gemme. Sæt dit skema ind – én linje pr. time.", "warn");
      checkpoint();
      const S2 = mySkema();
      S2.lessons = lessons.slice(0, 600);
      S2.me = skDraft.me;
      S2.blok = skDraft.blok.slice(0, 2000);
      S2.staff = (skDraft.staff || []).slice(0, 400);
      if (skDraft.blokSY) S2.blokSY = skDraft.blokSY;
      S2.map = skDraft.map;
      S2.auto = skDraft.auto;
      S2.at = dkey();
      save();
      closeModal();
      skemaTick();
      toast(`🗓️ Dit skema er gemt${bad.length ? ` – ${bad.length} linjer kunne ikke læses` : ""}.`, bad.length ? "warn" : "ok");
    }
  };
  skemaPreview();
}
function skBlokInfo() {
  const B = skDraft.blok,
    me = skDraft.me;
  if (!B.length) return `<span class="muted">Ingen blokkalender endnu.</span>`;
  const mine = me ? B.filter((b) => skInitials(b.t).includes(me)) : [];
  return `✓ ${B.length} perioder${me ? ` · ${mine.length} med ${esc(me)}: ${mine.map((b) => `${esc(b.k.replace("KL", ". kl."))} uge ${b.w1}${b.w2 !== b.w1 ? "–" + b.w2 : ""} ${esc(b.f)}`).join(", ") || "ingen"}` : ""}`;
}
function skemaModalHtml() {
  const S = skDraft;
  return `<h2 style="margin-top:0">🗓️ Mit skema</h2>
  <p class="small muted" style="margin-top:-4px">Sæt klassernes skemaer ind – én linje pr. time – og læs skolens blokkalender ind. Klassehjælper finder selv dine timer ud fra dine initialer. Alt bliver på din computer.</p>
  <div class="sk-grid2">
    <div>
      <label class="field"><span>Dine initialer</span><input id="skMe" value="${esc(S.me)}" maxlength="8" style="width:7em;text-transform:uppercase" placeholder="fx ABC"></label>
      <div class="card inset sk-ocr"><b>📷 Læs skemaerne fra billeder</b>
        <p class="small muted" style="margin:4px 0">Vælg skærmbilleder af klassernes skemaer – eller tryk <b>Ctrl+V</b> her for at sætte et billede ind. Klassehjælper læser dem selv, og billederne bliver på din computer. Læs gerne blokkalenderen ind først – så læses initialerne bedre.</p>
        <label class="chip-btn">🖼️ Vælg billeder<input type="file" id="skImg" accept="image/*" multiple hidden></label>
        <div id="skOcrInfo" class="small" style="margin-top:8px"></div></div>
      <label class="field"><span>Skemaet – én linje pr. time</span>
      <textarea id="skText" class="short" spellcheck="false" style="height:230px;font-family:ui-monospace,monospace;font-size:12px" placeholder="Mandag | 10:15–11:15 | 6KL | ENG | ABC/DEF | Lokale 12&#10;Mandag | 11:30–12:30 | 7KL | DAN | ABC&#10;Fredag | 09:00–10:00 | 6KL | BLOK">${esc(S.text)}</textarea></label>
      <p class="small muted" style="margin:4px 0 8px">Billederne bliver til linjer her, som du kan rette. Format: <code>Dag | start–slut | klasse | fag | initialer | lokale</code>. Lokale kan udelades. 9.A og 9.B bliver til 9. kl. Timer med <b>BLOK</b> bliver dine i de uger, hvor blokkalenderen siger det.</p>
      <div class="card inset"><b>🧩 Blokkalender</b>
        <p class="small muted" style="margin:4px 0">Excel-filen fra skolen (fanen “Blok”: uger, klasser, initialer og fag).</p>
        <label class="chip-btn">📂 Vælg Excel-fil<input type="file" id="skBlokFile" accept=".xlsx,.xls,.csv" hidden></label>
        <div id="skBlokInfo" class="small" style="margin-top:8px">${skBlokInfo()}</div></div>
      <label class="chk" style="margin-top:8px"><input type="checkbox" id="skAuto" ${S.auto ? "checked" : ""}> Skift klasse efter skemaet (fra 5 minutter før timen – aldrig midt i noget)</label>
      <div id="skMap"></div>
    </div>
    <div>
      <div class="row" style="gap:8px"><b id="skWeekLbl"></b><span class="sp"></span><button class="icon-btn sm" data-sk="prev" aria-label="Forrige uge">◀</button><button class="chip-btn" data-sk="now">Denne uge</button><button class="icon-btn sm" data-sk="next" aria-label="Næste uge">▶</button></div>
      <div id="skPrev" class="sk-prev"></div>
      <div id="skBad"></div>
    </div>
  </div>
  <div class="row" style="margin-top:12px">${skHasLessons() ? `<button class="b ghost danger" data-sk="del">🗑 Slet skemaet</button>` : ""}<span class="sp"></span><button class="b ghost" data-sk="close">Annullér</button><button class="b save" data-sk="save">💾 Gem skemaet</button></div>`;
}
// "Tjek dit skema": ugen med dine timer, som de bliver med det, der står nu
function skemaPreview() {
  if (!$("skPrev")) return;
  const { lessons, bad } = skemaParse(skDraft.text);
  // forhåndsvisningen bruger kladden uden at gemme den
  const keep = DB.myskema;
  DB.myskema = { lessons, me: skDraft.me, blok: skDraft.blok, blokSY: skDraft.blokSY, map: skDraft.map, auto: false };
  const mon = new Date();
  mon.setHours(12, 0, 0, 0);
  mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7) + skWeekOff * 7);
  const days = [1, 2, 3, 4, 5].map((i) => {
    const d = new Date(mon);
    d.setDate(mon.getDate() + i - 1);
    return [d, skemaDay(d)];
  });
  DB.myskema = keep;
  const times = [...new Set(days.flatMap(([, L]) => L.map((l) => l.s + "–" + l.e)))].sort((a, b) => skMin(a.split("–")[0]) - skMin(b.split("–")[0]));
  const w = isoWeek(mon).w;
  $("skWeekLbl").textContent = `Uge ${w}${skWeekOff === 0 ? " (denne uge)" : ""}`;
  const hol = days.every(([, L]) => !L.length) && typeof holNow === "function" && days.some(([d]) => (holNow(d) || {}).now);
  $("skPrev").innerHTML = !lessons.length
    ? `<p class="empty-s">Sæt skemaet ind til venstre for at se dine timer her.</p>`
    : hol
      ? `<p class="empty-s">🌴 Ferie i uge ${w}.</p>`
      : !times.length
        ? `<p class="empty-s">Ingen timer${skDraft.me ? ` med ${esc(skDraft.me)}` : ""} i uge ${w}.</p>`
        : `<table class="sk-tbl"><thead><tr><th></th>${days.map(([d]) => `<th>${SK_DAYS[d.getDay()].slice(0, 3)} ${d.getDate()}/${d.getMonth() + 1}</th>`).join("")}</tr></thead><tbody>${times
            .map(
              (t) =>
                `<tr><th>${t.replace("–", "<br>")}</th>${days
                  .map(([, L]) => {
                    const x = L.filter((l) => l.s + "–" + l.e === t);
                    return `<td>${x.map((l) => `<div class="sk-l ${l.blok ? "blok" : ""} ${skDraft.unsure.has(l.k + "|" + l.d + "|" + l.s) ? "unsure" : ""}"><b>${esc(l.f)}</b> <span class="nw">${esc(l.k.replace("KL", ". kl."))}</span>${l.blok ? " · blok" : ""}${l.with && l.with.length ? `<small>${esc(l.with.join("/"))}</small>` : ""}</div>`).join("")}</td>`;
                  })
                  .join("")}</tr>`,
            )
            .join("")}</tbody></table>`;
  $("skBad").innerHTML = bad.length
    ? `<div class="infobox small" style="margin-top:8px"><b>${bad.length} ${bad.length === 1 ? "linje" : "linjer"} kunne ikke læses</b> og kommer ikke med:<br>${bad
        .slice(0, 8)
        .map(([n, t]) => `Linje ${n}: <code>${esc(t.slice(0, 80))}</code>`)
        .join("<br>")}</div>`
    : "";
  // klasser i skemaet → klasser i Klassehjælper
  const keys = [...new Set(lessons.filter((l) => !skDraft.me || skInitials(l.t).includes(skDraft.me) || /^BLOK/.test(l.f)).map((l) => l.k))].sort((a, b) => parseInt(a) - parseInt(b));
  $("skMap").innerHTML = keys.length
    ? `<div class="card inset" style="margin-top:8px"><b>🏫 Klasserne</b><p class="small muted" style="margin:4px 0">Hvilken klasse i Klassehjælper hører til hvert hold i skemaet?</p>${keys
        .map((k) => {
          const cur = skDraft.map[k] || (DB.classes.find((c) => skClassKey(c.name) === k) || {}).id || "none";
          return `<label class="row small" style="gap:8px;margin:4px 0"><span style="min-width:4.5em">${esc(k.replace("KL", ". kl."))}</span><select data-skmap="${esc(k)}">${DB.classes.map((c) => `<option value="${esc(c.id)}" ${c.id === cur ? "selected" : ""}>${esc(c.name)}</option>`).join("")}<option value="none" ${cur === "none" ? "selected" : ""}>– ingen (skift ikke)</option></select></label>`;
        })
        .join("")}</div>`
    : "";
}

/* ---------- Dagens program fra skemaet ---------- */
// Fag i skemaet → ord i holdets eller forløbets navn
const SK_SUBJ = {
  ENG: /engelsk|english/i,
  DAN: /dansk/i,
  MAT: /matemat/i,
  KUL: /kultur|histor|kristendom|samfund|religion/i,
  TYS: /tysk/i,
  "N/T": /natur|teknolog/i,
  SCI: /science|fysik|kemi|biologi|geografi|natur/i,
  MUS: /musik/i,
  BIL: /billed/i,
  IDR: /idræt/i,
  TEA: /teater|drama/i,
};
// forløbet til et fag i skemaet; har læreren valgt et forløb for holdet (k = klassen i skemaet), bruges det
function skCourseFor(f, d, k) {
  const list = skCoursesFor(f, d);
  const pick = k ? mySkema().course[k + "|" + f] : null;
  return list.find((c) => c.id === pick) || list[0];
}
function skemaToProgram() {
  const d = keyDate(progKey());
  const i = DB.cur;
  const L = skemaDay(d).filter((l) => skemaClassIdx(l.k) === i);
  if (!L.length) return toast(`Du har ingen timer i ${esc(cls().name)} ${progKey() === today() ? "i dag" : "den dag"} i dit skema.`, "info", 4500);
  checkpoint();
  let n = 0;
  L.forEach((l) => {
    const min = skMin(l.e) - skMin(l.s);
    if (progAddPlain(`${l.s}–${l.e} · ${l.f}${l.blok ? " (blok)" : ""}`, l.with && l.with.length ? ["Sammen med " + l.with.join("/")] : [])) {
      progItems()[progItems().length - 1].min = Math.min(240, min);
      n++;
    }
    const c = skCourseFor(l.f, d, l.k);
    if (c) courseToProgram(c, c.items.filter((it) => inWeek(it, isoWeek(d).w)), true);
  });
  save();
  rerenderTimen();
  toast(`🗓️ ${L.length} ${L.length === 1 ? "time" : "timer"} fra dit skema${n < L.length ? " (nogle stod der allerede)" : ""}.`);
}

/* ---------- vikarsedlen: dagens timer i klassen ---------- */
function skemaVikarHtml(d) {
  const L = skemaDay(d).filter((l) => skemaClassIdx(l.k) === DB.cur);
  if (!L.length) return "";
  return `<h2>🗓️ Mine timer i ${esc(cls().name)}</h2><ul class="vk-list">${L.map((l) => `<li><b>${l.s}–${l.e}</b> ${esc(l.f)}${l.blok ? " (blok)" : ""}${l.r ? " · " + esc(l.r) : ""}${l.with && l.with.length ? ` <span class="vk-sub">sammen med ${esc(l.with.join("/"))}</span>` : ""}</li>`).join("")}</ul>`;
}

// første tegning og skift ved opstart
setTimeout(() => skemaTick(), 1500);

/* ---------- billeder af skemaerne → linjer (tekstgenkendelse i js/ocr.js) ---------- */
let skOcrBusy = false;
async function skemaOcrFiles(files) {
  if (skOcrBusy) return;
  const info = () => $("skOcrInfo");
  const set = (h) => info() && (info().innerHTML = h);
  skOcrBusy = true;
  const known = new Set([...(skDraft.staff || []), ...skemaParse(skDraft.text).lessons.flatMap((l) => skInitials(l.t)), skDraft.me].filter((x) => /^[A-ZÆØÅ]{2,3}$/.test(x)));
  const done = [];
  try {
    for (let i = 0; i < files.length; i++) {
      const name = files.length > 1 ? `Billede ${i + 1} af ${files.length}: ` : "";
      const r = await ocrSchedule(files[i], known, (m) => set(`⏳ ${name}${esc(m)}`));
      if (!r || !r.lessons.length) {
        done.push(`⚠️ ${esc(files[i].name || "Billedet")}: fandt ikke et skema (ugedage og tider). Prøv et skarpere skærmbillede af hele skemaet.`);
        continue;
      }
      // klassen: fra skemaets overskrift, ellers fra filnavnet, ellers spørg
      let k = r.k || skClassKey((files[i].name || "").replace(/[_-]/g, " ")),
        guessed = false;
      if (!k) {
        // klassen kunne ikke læses: brug den valgte klasse – læreren kan rette det i teksten
        k = skClassKey(cls().name) || "0KL";
        guessed = true;
        r.lessons.forEach((l) => (l.unsure = true));
      }
      r.lessons.forEach((l) => (l.k = k));
      skemaMergeClass(k, r.lessons);
      const un = r.lessons.filter((l) => l.unsure).length;
      done.push(
        `✓ ${esc(k.replace("KL", ". kl."))}: ${r.lessons.length} timer${un ? ` – <b>${un} skal tjekkes</b> (markeret med ⚠)` : ""}${guessed ? ` <b>Klassen kunne ikke læses på billedet – ret “${esc(k)}” i teksten, hvis det er forkert.</b>` : ""}`,
      );
      set(done.join("<br>"));
    }
  } catch (e) {
    done.push(`⚠️ ${esc(String((e && e.message) || e))}`);
    if (!(e && e.known) && typeof khLog === "function") khLog("ocr: " + ((e && e.message) || e));
  }
  skOcrBusy = false;
  set(done.join("<br>") + skemaUnsureList());
  if ($("skText")) $("skText").value = skDraft.text;
  skemaPreview();
}
// en klasses linjer erstattes af det, der er læst
function skemaMergeClass(k, lessons) {
  const keep = skemaParse(skDraft.text).lessons.filter((l) => l.k !== k);
  skDraft.text = skemaText(keep.concat(lessons));
  [...skDraft.unsure].filter((x) => x.startsWith(k + "|")).forEach((x) => skDraft.unsure.delete(x));
  lessons.filter((l) => l.unsure).forEach((l) => skDraft.unsure.add(l.k + "|" + l.d + "|" + l.s));
}
function skemaUnsureList() {
  if (!skDraft.unsure.size) return "";
  const L = skemaParse(skDraft.text).lessons.filter((l) => skDraft.unsure.has(l.k + "|" + l.d + "|" + l.s));
  if (!L.length) return "";
  return `<div class="infobox small" style="margin-top:8px"><b>⚠ Tjek disse timer</b> – de var svære at læse. Ret dem i teksten herunder, hvis de er forkerte:<br>${L.map(
    (l) => `<code>${esc(SK_DAYS[l.d].replace(/^./, (c) => c.toUpperCase()))} ${l.s} ${esc(l.k)} ${esc(l.f)}${l.t ? " " + esc(l.t) : ""}</code>`,
  ).join(" · ")}</div>`;
}
// Ctrl+V med et billede, mens dialogen er åben
document.addEventListener("paste", (e) => {
  if (!skDraft || !$("skImg") || !$("modal").classList.contains("on")) return;
  const files = [...((e.clipboardData && e.clipboardData.items) || [])].filter((it) => it.kind === "file" && /^image\//.test(it.type)).map((it) => it.getAsFile());
  if (!files.length) return;
  e.preventDefault();
  skemaOcrFiles(files);
});

