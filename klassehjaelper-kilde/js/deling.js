
"use strict";
/* ================= PLANLÆGNING OG KOLLEGER (2.44) =================
   📆 Årsoverblik over forløb · 📤 Del et forløb (.kh-forloeb, uden elevdata) · 📝 Forløb til Word (.docx i skabelonen)
   + 🪧 Bordkort til udskrift (Pladser). */

/* ---------- 📆 årsoverblik ---------- */
const YO_W0 = 32,
  YO_N = 47; // uge 32 – uge 26 (skoleåret i rækkefølge: weekOrder 1 … 47)
const yoPos = (w) => clamp(weekOrder(w) - weekOrder(YO_W0), 0, YO_N - 1);
function yoRows() {
  const C = cls().courses || [];
  const H = holds();
  const groups = H.map((h) => ({ n: h.name, color: h.color, cs: C.filter((c) => c.hold === h.id) })).filter((g) => g.cs.length);
  const none = C.filter((c) => !holdOf(c));
  if (none.length) groups.push({ n: "Uden hold", color: "#9aa0b4", cs: none });
  // forløb, der overlapper, lægges i hver sin bane
  return groups.map((g) => {
    const lanes = [],
      loose = [];
    g.cs.forEach((c) => {
      const r = courseWeeks(c);
      if (!r) return loose.push(c);
      const a = yoPos(r[0]),
        b = Math.max(a, yoPos(r[1]));
      let L = lanes.find((l) => l.every((x) => x.b < a || x.a > b));
      if (!L) lanes.push((L = []));
      L.push({ c, a, b, r });
    });
    return { ...g, lanes: lanes.length ? lanes : [[]], loose };
  });
}
function yoHtml(print) {
  const base = schoolYearStart(),
    rows = yoRows();
  const col = (p) => ((p / YO_N) * 100).toFixed(3) + "%";
  // måneder: første uge i hver måned
  const months = [];
  let last = -1;
  for (let p = 0; p < YO_N; p++) {
    const w = p + YO_W0 > weeksInYearY(base) ? ((p + YO_W0 - 1) % weeksInYearY(base)) + 1 : p + YO_W0;
    const m = mondayOf(w, weekYear(w, base)).getMonth();
    if (m !== last) months.push({ p, n: MONTHS[m] });
    last = m;
  }
  const wkOf = (p) => {
    const n = weeksInYearY(base);
    return p + YO_W0 > n ? p + YO_W0 - n : p + YO_W0;
  };
  const hol = [];
  for (let p = 0; p < YO_N; p++) {
    const h = holWeek(wkOf(p), base);
    if (h && h.full) hol.push({ p, n: h.n });
  }
  const now = isoWeek().w,
    nowP = schoolYearStart() === base ? yoPos(now) : -1;
  const grid = `<div class="yo-bg">${hol.map((h) => `<i class="yo-hol" style="left:${col(h.p)};width:${col(1)}" title="${esc(h.n)} (uge ${wkOf(h.p)})"></i>`).join("")}${
    nowP >= 0 && !print ? `<i class="yo-now" style="left:${col(nowP + 0.5)}" title="Denne uge (uge ${now})"></i>` : ""
  }</div>`;
  const head = `<div class="yo-row yo-head"><div class="yo-lbl"></div><div class="yo-track">${months
    .map((m) => `<span class="yo-m" style="left:${col(m.p)}">${esc(m.n)}</span>`)
    .join("")}${[...Array(YO_N).keys()]
    .filter((p) => wkOf(p) % 4 === 0 || p === 0)
    .map((p) => `<span class="yo-w" style="left:${col(p)}">${wkOf(p)}</span>`)
    .join("")}</div></div>`;
  const body = rows.length
    ? rows
        .map(
          (g) =>
            `<div class="yo-row"><div class="yo-lbl"><i style="background:${esc(g.color || "#9aa0b4")}"></i><b>${esc(g.n)}</b>${
              g.loose.length ? `<span class="small muted" title="${esc(g.loose.map((c) => c.title).join(", "))}">+ ${g.loose.length} uden uger</span>` : ""
            }</div><div class="yo-track" style="--lanes:${g.lanes.length}">${grid}${g.lanes
              .map((L, li) =>
                L.map(
                  (x) =>
                    `<${print ? "div" : "button"} class="yo-bar ${x.c.year ? "year" : ""}" ${print ? "" : `data-yo="${esc(x.c.id)}"`} style="left:${col(x.a)};width:${col(x.b - x.a + 1)};top:calc(${li} * var(--lh));--bc:${esc(x.c.color || g.color || "#3d8bff")}" title="${esc(x.c.title)} · uge ${x.r[0]}${x.r[1] !== x.r[0] ? "–" + x.r[1] : ""}"><span>${esc(x.c.title)}</span></${print ? "div" : "button"}>`,
                ).join(""),
              )
              .join("")}</div></div>`,
        )
        .join("")
    : `<p class="empty-s">Ingen forløb endnu.</p>`;
  return `<div class="yo ${print ? "print" : ""}">${head}${body}</div>
    <p class="small muted yo-leg"><i class="yo-key hol"></i> Ferie (fra ferieplanen)${print ? "" : ` · <i class="yo-key now"></i> Denne uge`} · Skoleåret ${base}/${String(base + 1).slice(2)}</p>`;
}
function yearOverview() {
  const m = openModal(
    `<div class="row" style="align-items:center;gap:8px"><h2 style="margin:0">📆 Årsoverblik – ${esc(cls().name)}</h2><span style="flex:1"></span><button class="b soft" data-yox="print">🖨 Udskriv</button><button class="b soft" data-yox="close">Luk</button></div>
    <p class="small muted">Alle forløb i skoleåret – én række pr. hold. Klik på et forløb for at åbne det.</p>${yoHtml(false)}`,
    "wide yo-modal",
  );
  m.onclick = (e) => {
    const b = e.target.closest("[data-yo], [data-yox]");
    if (!b) return;
    if (b.dataset.yox === "close") return closeModal();
    if (b.dataset.yox === "print")
      return printHtml(`<h1 style="font:700 16pt system-ui;margin:0 0 4mm">Årsoverblik – ${esc(cls().name)}</h1>${yoHtml(true)}`, "Årsoverblik");
    closeModal();
    flSel = b.dataset.yo;
    showTab("forloeb");
    renderForloeb();
  };
}

/* ---------- 📤 del et forløb ---------- */
const SHARE_V = 1;
// elevnavne i teksten erstattes, så filen kan deles
function shareScrub(text, names) {
  let s = String(text),
    n = 0;
  names.forEach((nm) => {
    const rx = new RegExp("(^|[^\\p{L}])" + nm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![\\p{L}])", "gu");
    s = s.replace(rx, (m0, a) => (n++, a + "(elev)"));
  });
  return { s, n };
}
function shareData(c) {
  const names = [...new Set((cls().students || []).map((n) => n.trim()).filter((n) => n.length >= 2))];
  let hits = 0;
  const scrub = (v) => {
    if (typeof v === "string") {
      const r = shareScrub(v, names);
      hits += r.n;
      return r.s;
    }
    if (Array.isArray(v)) return v.map(scrub);
    if (v && typeof v === "object") {
      const o = {};
      for (const [k, x] of Object.entries(v)) if (!["groups", "_fx"].includes(k)) o[k] = scrub(x);
      return o;
    }
    return v;
  };
  const course = scrub(JSON.parse(JSON.stringify(c)));
  delete course.hold;
  course.holdName = holdName(c);
  const quizzes = scrub((cls().quizzes || []).filter((z) => z.cid === c.id));
  const lister = scrub((cls().lister || []).filter((z) => z.cid === c.id));
  return { data: { klassehjaelper_forloeb: SHARE_V, app: KH_VERSION, at: new Date().toISOString(), course, quizzes, lister }, hits };
}
function shareExport(c) {
  const { data, hits } = shareData(c);
  const name = (c.title || "Forløb").replace(/[\\/:*?"<>|]+/g, "").slice(0, 80) + ".kh-forloeb";
  const m = openModal(
    `<h3>📤 Del forløbet med en kollega</h3>
    <p>Filen <b>${esc(name)}</b> rummer planen, lektionerne, Fælles Mål, CL-strukturer, tænkeskemaer, quizzer (${data.quizzes.length}) og gloser/tidslinjer (${data.lister.length}).</p>
    <p class="small">🔒 <b>Uden elevdata:</b> ingen grupper, pladser eller fravær.${hits ? ` ${hits} ${hits === 1 ? "elevnavn" : "elevnavne"} i teksten er skiftet ud med “(elev)”.` : ""}</p>
    <p class="small muted">Kollegaen åbner filen under Forløb → 📥 Åbn delt forløb og vælger, hvilket hold det skal ligge under.</p>
    <div class="row" style="justify-content:flex-end"><button class="b ghost" data-x="0">Annullér</button><button class="b primary" data-x="1">⬇ Gem filen</button></div>`,
  );
  m.onclick = (e) => {
    const x = e.target.closest("[data-x]");
    if (!x) return;
    if (x.dataset.x === "1") {
      download(name, JSON.stringify(data, null, 1));
      toast("📤 Forløbet er gemt som fil – send den til din kollega.");
    }
    closeModal();
  };
}
function shareParse(text) {
  const d = safeParse(text);
  if (!d || d.klassehjaelper_forloeb !== SHARE_V || !d.course || typeof d.course !== "object") throw Error("Filen er ikke et delt forløb fra Klassehjælper");
  const errs = [];
  vCheck(VCOURSE, d.course, "forløb", (m) => errs.push(m));
  if (errs.length) throw Error("Forløbet i filen er ødelagt (" + errs[0] + ")");
  if (!Array.isArray(d.course.items)) throw Error("Forløbet i filen har ingen lektioner");
  return d;
}
async function shareImportFile(f) {
  let d;
  try {
    if (f.size > 20e6) throw Error("Filen er for stor");
    d = shareParse(await f.text());
  } catch (e) {
    return toast("Filen kunne ikke åbnes: " + e.message, "warn", 6000);
  }
  const c0 = d.course;
  const guess = (holds().find((h) => h.name.toLowerCase() === String(c0.holdName || "").toLowerCase()) || {}).id || "";
  const m = openModal(
    `<h3>📥 Åbn delt forløb</h3><p><b>${esc(c0.title || "Forløb")}</b> · ${c0.items.length} punkter${c0.holdName ? ` · fra holdet “${esc(c0.holdName)}”` : ""}</p>
    <label class="field"><span>👥 Læg forløbet under holdet</span>${holdSelect("shHold", guess)}</label>
    <div class="row" style="justify-content:flex-end;margin-top:8px"><button class="b ghost" data-x="0">Annullér</button><button class="b primary" data-x="1">Læg ind</button></div>`,
  );
  m.onclick = (e) => {
    const x = e.target.closest("[data-x]");
    if (!x) return;
    if (x.dataset.x === "1") shareAdd(d, $("shHold") ? $("shHold").value : "");
    closeModal();
  };
}
function shareAdd(d, hold) {
  checkpoint();
  const c = JSON.parse(JSON.stringify(d.course));
  const map = {};
  c.id = uid();
  delete c.holdName;
  delete c.groups;
  c.hold = hold && holds().some((h) => h.id === hold) ? hold : "";
  if ((cls().courses || []).some((x) => x.title === c.title)) c.title = (c.title || "Forløb") + " (delt)";
  c.items.forEach((it) => {
    const n = uid();
    map[it.id] = n;
    it.id = n;
  });
  if (c.about && typeof c.about === "object") c.about.id = uid();
  c.source = { name: "Delt forløb", at: new Date().toISOString().slice(0, 10) };
  cls().courses.push(c);
  normalizeClass(cls());
  const fix = (z) => {
    z = JSON.parse(JSON.stringify(z));
    z.id = uid();
    z.cid = c.id;
    if (z.iid) z.iid = map[z.iid] || undefined;
    return z;
  };
  if (Array.isArray(d.quizzes) && d.quizzes.length) cls().quizzes = quizzesClean([...(cls().quizzes || []), ...d.quizzes.map(fix)]);
  if (Array.isArray(d.lister) && d.lister.length) cls().lister = listsClean([...(cls().lister || []), ...d.lister.map(fix)]);
  normalizeClass(cls());
  save();
  flSel = c.id;
  showTab("forloeb");
  renderForloeb();
  toast(`📥 ${c.title} er lagt ind.`);
}
document.addEventListener("change", (e) => {
  const f = e.target.closest("#shFile");
  if (f && f.files && f.files[0]) {
    shareImportFile(f.files[0]);
    f.value = "";
  }
});

/* ---------- 📝 forløb til Word (.docx i den faste skabelon) ---------- */
const CRC_T = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(b) {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_T[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
// en simpel zip-fil uden komprimering (Word læser den fint)
function zipStore(files) {
  const enc = new TextEncoder();
  const parts = [],
    cen = [];
  let off = 0;
  const u16 = (v) => [v & 255, (v >>> 8) & 255],
    u32 = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
  files.forEach(({ name, data }) => {
    const nm = enc.encode(name),
      d = typeof data === "string" ? enc.encode(data) : data,
      crc = crc32(d);
    const loc = [...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(d.length), ...u32(d.length), ...u16(nm.length), ...u16(0)];
    parts.push(new Uint8Array(loc), nm, d);
    cen.push([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(d.length), ...u32(d.length), ...u16(nm.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)], nm);
    off += loc.length + nm.length + d.length;
  });
  let csz = 0;
  const cparts = [];
  for (let i = 0; i < cen.length; i += 2) {
    const h = new Uint8Array(cen[i]);
    cparts.push(h, cen[i + 1]);
    csz += h.length + cen[i + 1].length;
  }
  const end = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(csz), ...u32(off), ...u16(0)]);
  const all = [...parts, ...cparts, end];
  const out = new Uint8Array(all.reduce((n, a) => n + a.length, 0));
  let p = 0;
  all.forEach((a) => (out.set(a, p), (p += a.length)));
  return out;
}
const xe = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    // tegn, Word ikke tåler i XML
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, "");
// **fed** og _kursiv_ → løb med formatering
function docxRuns(t, bold) {
  const out = [];
  const rx = /\*\*(.+?)\*\*|(^|[^\p{L}\d])_(.+?)_(?![\p{L}\d])/gu;
  let i = 0,
    m;
  const run = (s, b, it) => s && out.push(`<w:r>${b || it ? `<w:rPr>${b ? "<w:b/>" : ""}${it ? "<w:i/>" : ""}</w:rPr>` : ""}<w:t xml:space="preserve">${xe(s)}</w:t></w:r>`);
  while ((m = rx.exec(t))) {
    if (m[1] !== undefined) {
      run(t.slice(i, m.index), bold);
      run(m[1], true);
    } else {
      run(t.slice(i, m.index) + m[2], bold);
      run(m[3], bold, true);
    }
    i = m.index + m[0].length;
  }
  run(t.slice(i), bold);
  return out.join("");
}
function docxBuild(c) {
  const NUMS = []; // [abstractId] pr. liste – hver liste får sit eget nummer, så den starter forfra
  const P = (t, o = {}) => {
    const pp = [];
    if (o.style) pp.push(`<w:pStyle w:val="${o.style}"/>`);
    if (o.num) pp.push(`<w:numPr><w:ilvl w:val="${o.num.lvl}"/><w:numId w:val="${o.num.id}"/></w:numPr>`);
    if (o.sp !== undefined) pp.push(`<w:spacing w:before="0" w:after="${o.sp}"/>`);
    return `<w:p>${pp.length ? `<w:pPr>${pp.join("")}</w:pPr>` : ""}${docxRuns(t, o.b)}</w:p>`;
  };
  const newList = (kind, start = 1) => (NUMS.push({ a: kind === "dec" ? 1 : 0, s: start }), NUMS.length);
  // linjer: "1. " og "- " skrives som tekst (så tallene står præcis som i planen).
  // Indrykkede punkter (" - …", " 1. …") bliver Word-punkter på niveau 2, ligesom da planen blev læst ind.
  const linesXml = (lines) => {
    let run = null;
    const out = lines.map((ln) => {
      const m = String(ln).match(/^(\s*)(- |(\d+)\. )?(.*)$/);
      if (m[1].length && m[2]) {
        const kind = m[3] ? "dec" : "bul";
        if (!run || run.kind !== kind) run = { kind, id: newList(kind, m[3] ? +m[3] : 1) };
        return P(m[4], { num: { id: run.id, lvl: 1 }, sp: 20 });
      }
      run = null;
      return P(m[1].length ? m[2] ? m[2] + m[4] : m[4] : (m[2] || "") + m[4], { sp: 30 });
    });
    return out.join("") || "<w:p/>";
  };
  const it0 = c.about || {};
  // links: "(url)" efter linkets navn, der hvor navnet står – ellers i Materialer
  const placeLinks = (it) => {
    const L = (it.links || []).slice(),
      ln = it.ln || {},
      used = new Set();
    const put = (t) => {
      let x = String(t);
      L.forEach((u) => {
        const lb = ln[u];
        if (!lb || used.has(u)) return;
        const k = x.indexOf(lb);
        if (k < 0) return;
        used.add(u);
        x = x.slice(0, k + lb.length) + " (" + u + ")" + x.slice(k + lb.length);
      });
      return x;
    };
    const o = {};
    ["mats", "acts", "hw", "goals", "notes", "glos"].forEach((k) => (o[k] = (it[k] || []).map(put)));
    // links, hvis navn ikke står nogen steder: navnet foran, hvis det er kort og pænt – ellers kun adressen
    L.filter((u) => !used.has(u)).forEach((u) => o.mats.push(ln[u] && ln[u].length <= 60 && !/[:;]$/.test(ln[u]) ? ln[u] + " (" + u + ")" : u));
    return o;
  };
  const links = (it) => placeLinks(it).mats;
  const items = (c.items || []).filter((it) => it && (it.title || it.week || (it.acts || []).length));
  // kolonner: ugedagene som i skabelonen, ellers "Aktiviteter"
  const DAYN = ["Mandag", "Tirsdag", "Onsdag", "Torsdag", "Fredag"];
  const PL = new Map(items.map((it) => [it, placeLinks(it)]));
  const F = (it, k) => PL.get(it)[k];
  const days = DAYN.filter((d) => items.some((it) => (it.acts || []).some((a) => (dayHead(a) || {}).lbl && dayHead(a).lbl.toLowerCase().startsWith(d.toLowerCase()))));
  const loose = items.some((it) => (it.acts || []).some((a) => !dayHead(a) || !days.some((d) => dayHead(a).lbl.toLowerCase().startsWith(d.toLowerCase()))));
  const any = (k) => items.some((it) => (it[k] || []).length);
  const cols = [
    ["Uge", 900, (it) => [it.week ? it.week + (it.week2 ? "–" + it.week2 : "") + (it.date ? " (" + it.date + ")" : "") : it.lesson ? "Lektion " + it.lesson : ""]],
    ["Tema", 1300, (it) => [it.topic || ""]],
    // titlen skrives for sig (ellers gætter indlæsningen den ud fra dagene)
    ["Titel", 1500, (it) => [it.title || ""]],
  ];
  if (items.some((it) => (it.fm || []).length)) cols.push(["Fælles Mål", 1300, (it) => [(it.fm || []).join(", ")]]);
  days.forEach((d) => {
    // kolonnens navn: den hyppigste udgave af dagen, fx "Mandag (dobbelt-lektion)"
    const cnt = {};
    items.forEach((it) => (it.acts || []).forEach((a) => {
      const h = dayHead(a);
      if (h && h.lbl.toLowerCase().startsWith(d.toLowerCase())) cnt[h.lbl] = (cnt[h.lbl] || 0) + 1;
    }));
    const lbl = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0] || d;
    cols.push([
      lbl,
      0,
      (it) =>
        F(it, "acts")
          .filter((a) => dayHead(a) && dayHead(a).lbl.toLowerCase().startsWith(d.toLowerCase()))
          .flatMap((a) => {
            const h = dayHead(a);
            return h.nl ? h.body : h.body[0].split(" · ");
          }),
    ]);
  });
  if (loose || !days.length)
    cols.push([
      "Aktiviteter",
      0,
      (it) =>
        F(it, "acts")
          .filter((a) => !dayHead(a) || !days.some((d) => dayHead(a).lbl.toLowerCase().startsWith(d.toLowerCase())))
          .flatMap((a) => String(a).split("\n")),
    ]);
  if (any("goals")) cols.push(["Mål", 1500, (it) => F(it, "goals")]);
  if (any("glos")) cols.push(["Gloser", 1500, (it) => F(it, "glos")]);
  cols.push(["Lektier", 1500, (it) => F(it, "hw")]);
  cols.push(["Materialer", 1600, (it) => F(it, "mats")]);
  if (any("notes")) cols.push(["Noter", 1400, (it) => F(it, "notes")]);
  cols.push(["Besked", 1300, (it) => [it.info || ""]]);
  const TOT = 15398,
    fixed = cols.reduce((n, x) => n + x[1], 0),
    flex = cols.filter((x) => !x[1]).length;
  const W = cols.map((x) => x[1] || Math.max(1400, Math.floor((TOT - fixed) / Math.max(1, flex))));
  const cell = (w, inner, head) =>
    `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${head ? '<w:shd w:val="clear" w:color="auto" w:fill="F3E7E1"/>' : ""}</w:tcPr>${inner}</w:tc>`;
  const tbl = `<w:tbl><w:tblPr><w:tblStyle w:val="Tabelgitter"/><w:tblW w:w="${W.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"]
    .map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="BFBFBF"/>`)
    .join("")}</w:tblBorders><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="90" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${W.map((w) => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>
    <w:tr><w:trPr><w:tblHeader/></w:trPr>${cols.map((x, i) => cell(W[i], P(x[0], { b: true, sp: 0 }), true)).join("")}</w:tr>
    ${items.map((it) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${cols.map((x, i) => cell(W[i], linesXml((x[2](it) || []).filter((l) => String(l).trim())))).join("")}</w:tr>`).join("")}</w:tbl>`;
  const r = courseWeeks(c);
  const fag = holdName(c) || c.fag || "";
  const body = [
    P("Forløbsplan – " + (c.title || "Forløb"), { style: "Titel" }),
    P(`Fag: ${fag || "–"}     Klasse: ${cls().name}     Periode: ${r ? "uge " + r[0] + (r[1] !== r[0] ? "–" + r[1] : "") : "–"}`),
  ];
  if ((it0.goals || []).length) {
    body.push(P("Mål – eleverne kan:", { b: true }));
    const L = newList("bul");
    it0.goals.forEach((g) => body.push(P(g, { num: { id: L, lvl: 0 } })));
  }
  if ((c.fm || []).length) body.push(P("Fælles Mål: " + c.fm.join(", ")));
  const am = links(it0);
  if (am.length) body.push(P("Materialer til hele forløbet: " + am.join(" · ")));
  (it0.acts || []).forEach((a) => body.push(P(String(a).replace(/\n/g, " "))));
  body.push(tbl, P(""));
  const W_NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W_NS}><w:body>${body.join("")}<w:sectPr><w:headerReference w:type="default" r:id="rIdH"/><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720" w:header="360" w:footer="360" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const author = c.author || (c.teachers || []).join(" / ");
  const header = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ${W_NS}><w:p><w:pPr><w:jc w:val="right"/></w:pPr>${author ? docxRuns(author) : ""}</w:p></w:hdr>`;
  const lvls = (fmt) =>
    [0, 1, 2, 3, 4]
      .map(
        (l) =>
          `<w:lvl w:ilvl="${l}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${fmt === "decimal" ? "%" + (l + 1) + "." : ["•", "◦", "▪", "•", "◦"][l]}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${360 * (l + 1)}" w:hanging="270"/></w:pPr></w:lvl>`,
      )
      .join("");
  const numbering = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering ${W_NS}><w:abstractNum w:abstractNumId="0">${lvls("bullet")}</w:abstractNum><w:abstractNum w:abstractNumId="1">${lvls("decimal")}</w:abstractNum>${NUMS.map(
    (n, i) => `<w:num w:numId="${i + 1}"><w:abstractNumId w:val="${n.a}"/>${n.a === 1 ? [0, 1].map((l) => `<w:lvlOverride w:ilvl="${l}"><w:startOverride w:val="${n.s}"/></w:lvlOverride>`).join("") : ""}</w:num>`,
  ).join("")}</w:numbering>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${W_NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="20"/><w:lang w:val="da-DK"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="80"/></w:pPr></w:pPrDefault></w:docDefaults>
    <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
    <w:style w:type="paragraph" w:styleId="Titel"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="120"/></w:pPr><w:rPr><w:b/><w:sz w:val="40"/><w:color w:val="8F2E16"/></w:rPr></w:style>
    <w:style w:type="table" w:styleId="Tabelgitter"><w:name w:val="Table Grid"/></w:style></w:styles>`;
  const files = [
    {
      name: "[Content_Types].xml",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
    },
    {
      name: "_rels/.rels",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
    },
    {
      name: "docProps/core.xml",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xe(c.title || "Forløb")}</dc:title><dc:creator>Klassehjælper</dc:creator></cp:coreProperties>`,
    },
    {
      name: "word/_rels/document.xml.rels",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdS" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdN" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/><Relationship Id="rIdH" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/></Relationships>`,
    },
    { name: "word/document.xml", data: doc },
    { name: "word/styles.xml", data: styles },
    { name: "word/numbering.xml", data: numbering },
    { name: "word/header1.xml", data: header },
  ];
  return zipStore(files);
}
function courseToWord(c) {
  const bytes = docxBuild(c);
  const name = ("Forløbsplan – " + (c.title || "Forløb")).replace(/[\\/:*?"<>|]+/g, "").slice(0, 90) + ".docx";
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => (URL.revokeObjectURL(a.href), a.remove()), 800);
  toast("📝 " + name + " er gemt. Den kan rettes i Word eller Google Docs og læses ind igen.");
}

/* ---------- knapper i Forløb ---------- */
document.addEventListener(
  "click",
  (e) => {
    const b = e.target.closest("[data-fl]");
    if (!b) return;
    const a = b.dataset.fl;
    if (!["yearov", "share", "word", "shopen"].includes(a)) return;
    e.stopImmediatePropagation();
    const det = b.closest("details");
    if (det) det.open = false;
    const c = course();
    if (a === "yearov") return yearOverview();
    if (a === "shopen") return $("shFile") && $("shFile").click();
    if (!c) return;
    if (a === "share") return shareExport(c);
    if (a === "word") return courseToWord(c);
  },
  true,
);

/* ---------- 🪧 bordkort (Pladser) ---------- */
async function bordkortNames() {
  const c = cls();
  let S = null;
  try {
    if (c.ppId) {
      await ppSync(false);
      S = await PPX.weekSeats(c.ppId);
    }
  } catch (e) {
    S = null;
  }
  const absent = new Set(day().absent || []);
  if (S && Object.keys(S).length)
    return Object.entries(S)
      .filter(([, n]) => c.students.includes(n))
      .sort((a, b) => +a[0] - +b[0])
      .map(([k, n]) => ({ n, s: +k, a: absent.has(n) }));
  return c.students.map((n) => ({ n, s: null, a: absent.has(n) }));
}
function bordkortHtml(L, withNo) {
  const card = (x) => {
    const fs = clamp(Math.round(46 - Math.max(0, x.n.length - 6) * 2.6), 20, 46);
    const face = `<div class="bk-face"><b style="font-size:${fs}pt">${esc(x.n)}</b>${withNo && x.s ? `<span>Plads ${x.s}</span>` : ""}</div>`;
    return `<div class="bk-card"><div class="bk-top">${face}</div><div class="bk-fold"></div><div class="bk-bot">${face}</div></div>`;
  };
  const pages = [];
  for (let i = 0; i < L.length; i += 4) pages.push(`<div class="bk-page">${L.slice(i, i + 4).map(card).join("")}</div>`);
  return `<style>@page{size:A4 landscape;margin:8mm}</style><div class="bk">${pages.join("")}</div>`;
}
async function bordkortModal() {
  const L = await bordkortNames();
  const fromPlan = L.some((x) => x.s);
  const m = openModal(
    `<h3>🪧 Bordkort til udskrift</h3>
    <p class="small">${fromPlan ? `Navnene kommer fra <b>denne uges pladsplan</b> (${L.length} elever) i pladsernes rækkefølge.` : `Der er ingen pladsplan for denne uge, så alle ${L.length} elever kommer med i alfabetisk rækkefølge.`} Fire kort pr. A4 (liggende). Klip langs kanten, og fold på midten, så navnet kan ses fra begge sider.</p>
    <label class="chk"><input type="radio" name="bkMode" value="n" checked> Kun navn</label>
    <label class="chk"><input type="radio" name="bkMode" value="s" ${fromPlan ? "" : "disabled"}> Navn og pladsnummer</label>
    <label class="chk small"><input type="checkbox" id="bkAbs"> Spring dagens fraværende over</label>
    <div class="row" style="justify-content:flex-end;margin-top:8px"><button class="b ghost" data-x="0">Annullér</button><button class="b primary" data-x="1">🖨 Udskriv</button></div>`,
  );
  m.onclick = (e) => {
    const x = e.target.closest("[data-x]");
    if (!x) return;
    if (x.dataset.x === "1") {
      const withNo = (m.querySelector('[name="bkMode"]:checked') || {}).value === "s";
      const list = $("bkAbs").checked ? L.filter((y) => !y.a) : L;
      closeModal();
      if (!list.length) return toast("Ingen navne at udskrive.", "warn");
      return printHtml(bordkortHtml(list, withNo), "Bordkort – " + cls().name);
    }
    closeModal();
  };
}
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-bordkort]")) bordkortModal();
});

