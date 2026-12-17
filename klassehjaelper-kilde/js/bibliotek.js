"use strict";
/* ================= 🧱 AKTIVITETSBIBLIOTEK (2.54) =================
   Lektionerne i Forløb vises som klodser. En klods er ét punkt i lektionens aktiviteter
   (som det bliver i Dagens program): "1. Titel (10 min): tekst" med underpunkter under.
   Der er ét system: klodserne ER aktiviteterne (it.acts). At flytte, rette eller sætte en klods ind
   skriver aktiviteterne om, så Dagens program, vikarsedlen, Word og "Del forløb" virker som før.
   Biblioteket samles af sig selv fra ALLE forløb i ALLE klasser (+ quizzer, gloser, tidslinjer,
   tænkeskemaer og CL-strukturer gemt på lektioner) og fra klodser, læreren selv har gemt (DB.lib).
   Intet om eleverne. */

const KL_T = {
  ins: { i: "📝", n: "Instruks" },
  tim: { i: "⏳", n: "Arbejdstid" },
  cl: { i: "🤝", n: "CL-struktur" },
  quiz: { i: "🧠", n: "Quiz" },
  glos: { i: "🔤", n: "Gloser" },
  think: { i: "🧩", n: "Tænkeskema" },
  tl: { i: "🕰️", n: "Tidslinje" },
  grp: { i: "👥", n: "Grupper/makkere" },
  spk: { i: "🎲", n: "Hvem tager ordet" },
  fd: { i: "✅", n: "Når du er færdig" },
  img: { i: "🖼️", n: "Billede/tekst" },
  bb: { i: "🤸", n: "Brain break" },
  vid: { i: "🎬", n: "Video/lyd" },
};
const KL_NEW = ["ins", "tim", "cl", "quiz", "glos", "think", "tl", "grp", "spk", "fd", "img", "bb", "vid"];
const KL_DESC = {
  ins: "Tekst og trin",
  tim: "Timer + evt. arbejdsro",
  cl: "Trin, tid, hvem taler",
  quiz: "Egne spørgsmål",
  glos: "Ordkort med udtale",
  think: "Venn, KWL, T-skema …",
  tl: "Kort med årstal",
  grp: "Vis eller lav nye",
  spk: "Trækning",
  fd: "Tre niveauer",
  img: "Vis på tavlen",
  bb: "Bevægelse",
  vid: "YouTube eller fil",
};
const KL = { open: false, q: "", cat: "", all: false, exp: "", n: 60, act: null, list: [] };
/* kategorier (2.60): biblioteket viser først ti overordnede kategorier i stedet for alle klodser.
   [id, ikon, navn, klodstyper til "Ny aktivitet", standardnavn, standardminutter] */
const KL_CAT = [
  ["start", "💡", "Opstart og brainstorm", ["ins", "img", "tim"], "Opstart", 5],
  ["read", "📖", "Læsning", ["tim", "ins"], "Læs", 20],
  ["write", "✍️", "Skriveøvelser", ["tim", "ins"], "Skriv", 20],
  ["talk", "🗣️", "Tale og samarbejde", ["cl", "spk", "grp", "ins"], "", 10],
  ["words", "🔤", "Ord og gloser", ["glos", "quiz"], "", 5],
  ["quiz", "🧠", "Quiz og repetition", ["quiz", "ins"], "", 5],
  ["think", "🧩", "Overblik og tænkeskemaer", ["think", "tl"], "", 10],
  ["media", "🎬", "Video og lyd", ["vid", "img"], "", 10],
  ["move", "🤸", "Pauser og bevægelse", ["bb", "ins"], "", 3],
  ["end", "✅", "Afslutning", ["fd", "ins"], "Opsamling", 5],
];
const klCatDef = (id) => KL_CAT.find((c) => c[0] === id) || null;
// nøglen for "samme aktivitet": navnet uden anførselstegn, store/små bogstaver og ekstra mellemrum
const klCatKey = (t) =>
  "t:" +
  richPlain(String(t))
    .toLowerCase()
    .replace(/["“”'‘’]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
// kategorien findes ud fra klodstypen og ordene i navn og tekst (læreren kan flytte en aktivitet – DB.libCat)
function klCatAuto(e) {
  const s = (e.t + " " + (e.d || []).join(" ")).toLowerCase(),
    k = e.k;
  if (k === "vid" || /\b(video|film|klip|lydfil|podcast)/.test(s)) return "media";
  if (k === "bb" || /brain ?break|\bsang\b|synge|bevæg|\bleg\b|dans/.test(s)) return "move";
  if (k === "fd" || /exit ?ticket|opsamling|evaluering|når du er færdig|afrunding/.test(s)) return "end";
  if (k === "quiz" || /quiz|bingo|\btest\b|kahoot|repetition/.test(s)) return "quiz";
  if (k === "glos" || /glose|\bwords?\b|ordforråd|vocabulary/.test(s)) return "words";
  if (k === "think" || k === "tl" || /tænkeskema|tidslinje|venn|tankekort|mindmap|kildekritik|t-skema|kwl/.test(s)) return "think";
  if (k === "cl" || k === "spk" || k === "grp" || /debat|fremlæg|ordet rundt|samtale|diskut|tænk-par|mix-par|møde på midten|rollespil|interview/.test(s)) return "talk";
  if (/brainstorm|opstart|padlet|hvad ved i|hvad ser i|forforståelse|intro/.test(s)) return "start";
  if (/skriv|dagbog|\bbrev|plakat|digt|essay|stil\b|tegn og skriv|indlæg/.test(s)) return "write";
  if (/læs|lytte|read/.test(s)) return "read";
  return "start";
}
const klCatMap = () => (DB.libCat = DB.libCat && typeof DB.libCat === "object" && !Array.isArray(DB.libCat) ? DB.libCat : {});
const klCatOf = (e) => {
  const o = klCatMap()[klCatKey(e.t)];
  return klCatDef(o) ? o : klCatAuto(e);
};
const LIB_MAX = 500;

/* ---------- en lektions klodser ---------- */
const klLvl = (x) => {
  const m = x.match(/^(\s*)(- |• |\d+\.\s)?/);
  return (m[2] && !/\d/.test(m[2]) ? 1 : 0) + Math.floor(m[1].replace(/\t/g, "  ").length / 2);
};
// rå linjer → grupper (som progGroups, men linjerne beholder deres formatering)
function klGroups(raw) {
  const L = raw.filter((x) => richPlain(String(x).trim()));
  if (!L.length) return [];
  const top = Math.min(...L.map(klLvl));
  const out = [];
  L.forEach((x) => {
    if (klLvl(x) > top && out.length) out[out.length - 1].push(x);
    else out.push([x]);
  });
  return out;
}
const KL_MIN = /^([^()]{2,60}?)\s*\((\d{1,3})\s*min\.?\)\s*[.:]?\s*(.*)$/i;
const klStrip = (x) => String(x).replace(/^\s*(- |• |\d{1,2}\.\s+(?=\D))/, "").trim();
function klInfo(lines) {
  const plain = lines.map((x) => richPlain(klStrip(x)));
  let t = plain[0] || "",
    min = 0;
  const d = plain.slice(1).filter(Boolean);
  const m = t.match(KL_MIN);
  if (m) {
    t = m[1].trim();
    min = +m[2];
    if (m[3]) d.unshift(m[3]);
  }
  t = t.replace(/\s*:\s*$/, "");
  return { t, min, d, k: klType(t, d) };
}
function klType(t, d) {
  const all = t + " " + d.join(" ");
  if (typeof FD_HEAD !== "undefined" && FD_HEAD.test(t)) return "fd";
  if (typeof BB_RX !== "undefined" && BB_RX.test(t)) return "bb";
  if (typeof clDetect === "function" && clDetect(all)) return "cl";
  if (/quiz|kahoot/i.test(all)) return "quiz";
  if (/^gloser?\b|glose/i.test(t)) return "glos";
  if (/tidslinje/i.test(all)) return "tl";
  if (/venn|\bkwl\b|t-skema|tankekort|fiskeben|tænkeskema/i.test(all)) return "think";
  if (/video|\bfilm|\bklip\b|youtube|youtu\.be|lydfil|\bfil:\S+\.(mp4|webm|mp3|m4a)/i.test(all)) return "vid";
  if (/hvem tager ordet|lykkehjul|træk en elev/i.test(all)) return "spk";
  if (/^(lav |nye |find )?(grupper|makkere|makkerpar)\b/i.test(t)) return "grp";
  if (/billede|plakat|vis på tavlen/i.test(t)) return "img";
  if (/læs|skriv|arbejd|opgave|løs|øv/i.test(t)) return "tim";
  return "ins";
}
// lektionerne i et punkt: én pr. ugedag ("Tirsdag" + linjer) og resten samlet ("Ugen")
function klLessons(it) {
  const out = [],
    rest = { key: "_rest", ai: [], blocks: [], day: -1, lbl: "", head: null },
    seen = {};
  let restAt = -1,
    di = 0;
  (it.acts || []).forEach((a, ai) => {
    const L = richParts(a);
    const h = richPlain(L[0] || "");
    const m = h.match(DAY_RX);
    if (m && L.length >= 2) {
      const n = (seen[h] = (seen[h] || 0) + 1);
      out.push({ key: "d:" + h + "#" + n, ai: [ai], head: L[0], lbl: h, day: DAYS.indexOf(m[1].toLowerCase()), di: di++, blocks: klGroups(L.slice(1)) });
    } else {
      if (restAt < 0) restAt = out.length;
      rest.ai.push(ai);
      rest.blocks.push(...klGroups(L));
    }
  });
  if (!out.length) return [rest];
  if (rest.blocks.length) {
    rest.lbl = "Hele ugen";
    out.splice(restAt, 0, rest);
  }
  return out;
}
const klLes = (it, key) => klLessons(it).find((l) => l.key === key) || null;
// numre ("1.", "2." …) følger rækkefølgen; underpunkter i nye klodser rykkes ind
function klRenum(groups) {
  const numbered = groups.some((g) => /^\s*\d{1,2}\.\s+/.test(g[0]));
  let n = 1;
  return groups.map((g) => {
    let f = String(g[0]).replace(/^\s+/, "");
    if (numbered) f = `${n++}. ` + f.replace(/^(\d{1,2}\.\s+|- |• )/, "");
    else f = f.replace(/^\d{1,2}\.\s+/, "");
    return [f, ...g.slice(1)];
  });
}
function klWrite(it, les, groups) {
  const lines = klRenum(groups);
  if (les.head !== null) {
    // en tom dag beholder sin overskrift (og en tom linje, så den stadig er en dag)
    it.acts[les.ai[0]] = [les.head, ...(lines.length ? lines.flat() : [""])].join("\n");
    return;
  }
  const at = les.ai.length ? les.ai[0] : it.acts.length;
  const keep = it.acts.filter((_, i) => !les.ai.includes(i));
  const before = it.acts.slice(0, at).filter((_, i) => !les.ai.includes(i)).length;
  keep.splice(before, 0, ...lines.map((g) => g.join("\n")));
  it.acts = keep;
}
// en klods, der skrives ind et nyt sted: øverste linje uden indrykning, underpunkter rykket ind
const klNorm = (lines) => [String(lines[0]).replace(/^\s+/, ""), ...lines.slice(1).map((x) => "  - " + klStrip(x))];
function klMake(t, min, d) {
  t = String(t || "").trim().replace(/[()]/g, "") || "Klods";
  d = (d || []).map((x) => String(x).trim()).filter(Boolean);
  let top = t + (min ? ` (${min} min)` : "");
  if (min && d.length) top += ": " + d.shift();
  return [top, ...d.map((x) => "  - " + x)];
}

/* ---------- lektionens længde ---------- */
function klLen(it, les, c) {
  if (/dobbelt/i.test(les.lbl)) return 120;
  if (les.day >= 1 && les.day <= 5 && it.week && typeof skemaDay === "function" && typeof skHasLessons === "function" && skHasLessons()) {
    const d = mondayOf(it.week, weekYear(it.week, schoolYearStart()));
    d.setDate(d.getDate() + les.day - 1);
    const L = skemaDay(d).filter((l) => skemaClassIdx(l.k) === DB.cur);
    const subj = [c && holdName(c), c && c.fag, c && c.title].filter(Boolean).join(" ");
    const mine = L.filter((l) => SK_SUBJ[l.f] && SK_SUBJ[l.f].test(subj));
    const use = mine.length ? mine : L;
    const sum = use.reduce((s, l) => s + Math.max(0, skMin(l.e) - skMin(l.s)), 0);
    if (sum) return sum;
  }
  return 60; // skolens lektioner er 60 minutter
}

/* ---------- visning i Forløb ---------- */
const klIsToday = (it, les) => les.day === new Date().getDay() && inWeek(it, curW());
function klBlockHtml(it, les, g, bi) {
  const f = klInfo(g),
    T = KL_T[f.k];
  const prev = f.d.join(" · ");
  return `<div class="kl t-${f.k}" data-kit="${esc(it.id)}" data-kles="${esc(les.key)}" data-kb="${bi}">
    <span class="kl-h" data-kdrag title="Træk for at flytte" aria-hidden="true">⠿</span>
    <span class="kl-ti" title="${esc(T.n)}">${T.i}</span>
    <div class="kl-txt"><b>${esc(f.t)}</b>${prev ? `<span class="kl-p">${esc(prev)}</span>` : ""}</div>
    ${f.min ? `<span class="kl-min">${f.min} min</span>` : ""}
    ${menuHtml(
      [
        `<button data-kop="edit">✏️ Ret</button>`,
        bi > 0 ? `<button data-kop="up">↑ Flyt op</button>` : "",
        bi < les.blocks.length - 1 ? `<button data-kop="down">↓ Flyt ned</button>` : "",
        `<button data-kop="dup">⧉ Kopiér</button>`,
        `<button data-kop="save">🧱 Gem i biblioteket</button>`,
        `<button data-kop="cat">🗂 Kategori i biblioteket…</button>`,
        "sep",
        `<button data-kop="del" class="danger">🗑 Fjern</button>`,
      ],
      { cls: "kl-menu", title: "Mere om klodsen", size: "xs" },
    )}</div>`;
}
function klHtml(it, c) {
  const L = klLessons(it);
  const multi = L.length > 1 || L[0].head !== null;
  if (!KL.open && L.every((l) => !l.blocks.length)) return "";
  return `<div class="it-f f-acts kl-wrap"><span class="it-l">🧱 Aktiviteter</span>${L.map((les) => {
    const sum = les.blocks.reduce((s, g) => s + klInfo(g).min, 0);
    const len = les.head !== null ? klLen(it, les, c) : 0;
    const act = KL.open && KL.act && KL.act.iid === it.id && KL.act.key === les.key;
    const today = les.head !== null && klIsToday(it, les);
    const head =
      multi || sum
        ? `<div class="kl-lh">${les.lbl ? `<b>${esc(les.lbl)}</b>` : ""}${
            sum ? `<span class="kl-sum ${len && sum > len ? "over" : ""}">${len ? `${sum} af ${len} min${sum > len ? ` · ${sum - len} min for meget` : ""}` : `${sum} min`}</span>` : ""
          }<span class="sp"></span>${act ? `<span class="kl-here">📍 Klodser sættes ind her</span>` : ""}${
            today ? `<button class="b primary sm" data-kstart="${les.di}" title="Læg lektionen i Dagens program og gå til I timen">▶ Start lektion</button>` : ""
          }</div>`
        : "";
    return `<div class="kl-les ${act ? "act" : ""}" data-kit="${esc(it.id)}" data-kles="${esc(les.key)}">${head}<div class="kl-list">${les.blocks.map((g, bi) => klBlockHtml(it, les, g, bi)).join("")}${
      !les.blocks.length ? `<div class="kl-empty">Træk en klods hertil fra 🧱 Bibliotek</div>` : ""
    }</div>${KL.open ? `<button class="b ghost sm kl-new" data-knew>➕ Ny klods</button>` : ""}</div>`;
  }).join("")}</div>`;
}

/* ---------- handlinger på en klods ---------- */
function klFind(el) {
  const b = el.closest("[data-kles]");
  if (!b) return null;
  const c = course();
  const it = c && c.items.find((x) => x.id === b.dataset.kit);
  if (!it) return null;
  const les = klLes(it, b.dataset.kles);
  if (!les) return null;
  const bi = b.dataset.kb !== undefined ? +b.dataset.kb : -1;
  return { c, it, les, bi };
}
function klDone(msg, act) {
  save();
  renderCourse();
  if (msg) toast(msg, "ok", act ? 6000 : 3200, act);
}
function klOp(op, F) {
  const { it, les, bi } = F;
  const G = les.blocks.slice();
  const g = G[bi];
  if (!g) return;
  if (op === "edit") return klEdit({ it: F.it, key: les.key, bi, lines: g });
  if (op === "save") return klSave(g, F.c);
  if (op === "cat") return klCatModal(klInfo(g).t);
  checkpoint();
  if (op === "up" && bi > 0) [G[bi - 1], G[bi]] = [G[bi], G[bi - 1]];
  else if (op === "down" && bi < G.length - 1) [G[bi + 1], G[bi]] = [G[bi], G[bi + 1]];
  else if (op === "dup") G.splice(bi + 1, 0, g.slice());
  else if (op === "del") G.splice(bi, 1);
  klWrite(it, les, G);
  if (op === "del")
    klDone("🗑 Klodsen er fjernet", {
      label: "Fortryd",
      fn: () => {
        undo();
        if (curTab === "forloeb") renderCourse();
      },
    });
  else klDone();
}
// gem en klods i biblioteket (ingen elevdata – kun aktivitetens tekst)
const myLib = () => (DB.lib = libClean(DB.lib));
function libClean(L) {
  return (Array.isArray(L) ? L : [])
    .filter((x) => x && typeof x === "object" && Array.isArray(x.lines) && x.lines.length && x.lines.every((l) => typeof l === "string"))
    .slice(0, LIB_MAX)
    .map((x) => ({
      id: typeof x.id === "string" && x.id.length < 40 ? x.id : uid(),
      lines: x.lines.slice(0, 40).map((l) => l.slice(0, 400)),
      src: typeof x.src === "string" ? x.src.slice(0, 120) : "",
      at: typeof x.at === "string" && /^\d{4}-\d\d-\d\d$/.test(x.at) ? x.at : today(),
    }));
}
function klSave(g, c) {
  const lines = klNorm(g.map((x) => String(x)));
  const key = lines.join("\n").toLowerCase();
  if (myLib().some((x) => x.lines.join("\n").toLowerCase() === key)) return toast("Klodsen ligger allerede i biblioteket.", "info");
  checkpoint();
  DB.lib.unshift({ id: uid(), lines, src: c ? c.title : "", at: today() });
  DB.lib = DB.lib.slice(0, LIB_MAX);
  save();
  if (KL.open) klLibRender();
  toast("🧱 Gemt i biblioteket");
}

/* ---------- ny klods og ret klods ---------- */
function klNewModal(F, cat) {
  const C = cat && klCatDef(cat);
  const m = openModal(
    C
      ? `<h3>${C[1]} Ny aktivitet: ${esc(C[2])}</h3><p class="small muted">Vælg, hvordan den skal vises.</p>
    <div class="kl-types">${C[3].map((k) => `<button class="kl-type t-${k}" data-ktype="${k}"><span class="kl-ti">${KL_T[k].i}</span><b>${KL_T[k].n}</b><small>${KL_DESC[k]}</small></button>`).join("")}</div>
    <div class="row"><button class="b" data-kx="back">← Kategorier</button><span class="sp"></span><button class="b" data-kx="cancel">Annullér</button></div>`
      : `<h3>➕ Ny aktivitet</h3><p class="small muted">Hvad slags aktivitet er det?</p>
    <div class="kl-types">${KL_CAT.map((c) => `<button class="kl-type" data-kcatnew="${c[0]}"><span class="kl-ti">${c[1]}</span><b>${esc(c[2])}</b><small>${c[3].map((k) => KL_T[k].n).join(", ")}</small></button>`).join("")}</div>
    <div class="row"><button class="b" data-kx="cancel">Annullér</button></div>`,
    "wide",
  );
  m.onclick = (e) => {
    if (e.target.closest('[data-kx="cancel"]')) return closeModal();
    if (e.target.closest('[data-kx="back"]')) return klNewModal(F);
    const nc = e.target.closest("[data-kcatnew]");
    if (nc) return klNewModal(F, nc.dataset.kcatnew);
    const t = e.target.closest("[data-ktype]");
    if (!t) return;
    closeModal();
    if (t.dataset.ktype === "vid" && typeof vidModal === "function")
      return vidModal((n, min, src) => {
        const c = course(),
          it = c.items.find((y) => y.id === F.it.id),
          les = it && klLes(it, F.les.key);
        if (!les) return;
        checkpoint();
        klWrite(it, les, [...les.blocks, klMake(n, min, [src])]);
        klDone("🎬 Klodsen er sat ind");
      });
    const k = t.dataset.ktype;
    const o = { it: F.it, key: F.les.key, bi: -1, type: k };
    // navn og minutter fra kategorien, når klodstypen er en almindelig tekst- eller arbejdsklods
    if (C && C[4] && (k === "ins" || k === "tim")) Object.assign(o, { t: C[4], min: C[5] });
    o.cat = C ? C[0] : "";
    klEdit(o);
  };
}
// flyt en aktivitet til en anden kategori i biblioteket (gælder alle aktiviteter med samme navn)
function klCatModal(t) {
  const key = klCatKey(t),
    cur = klCatMap()[key] || "";
  const auto = klCatAuto({ t, d: [], k: "" });
  const m = openModal(
    `<h3>🗂 Kategori i biblioteket</h3><p class="small muted">"${esc(t)}" står i den kategori, du vælger – også i andre forløb.</p>
    <div class="kl-types">${KL_CAT.map((c) => `<button class="kl-type ${(cur || "") === c[0] ? "on" : ""}" data-kcatset="${c[0]}" aria-pressed="${cur === c[0]}"><span class="kl-ti">${c[1]}</span><b>${esc(c[2])}</b></button>`).join("")}</div>
    <div class="row"><button class="b" data-kcatset="">↺ Automatisk (${esc(klCatDef(auto)[2])})</button><span class="sp"></span><button class="b" data-kx="cancel">Annullér</button></div>`,
    "wide",
  );
  m.onclick = (e) => {
    if (e.target.closest('[data-kx="cancel"]')) return closeModal();
    const b = e.target.closest("[data-kcatset]");
    if (!b) return;
    checkpoint();
    const M = klCatMap();
    if (b.dataset.kcatset) M[key] = b.dataset.kcatset;
    else delete M[key];
    save();
    closeModal();
    if (KL.open) klLibRender();
    toast(b.dataset.kcatset ? `🗂 Flyttet til ${klCatDef(b.dataset.kcatset)[2]}` : "🗂 Kategorien vælges automatisk igen");
  };
}
const KL_DEF = { ins: ["Opstart", 5], tim: ["Arbejd selv", 15], cl: ["", 10], quiz: ["Quiz", 5], glos: ["Gloser", 5], think: ["", 10], tl: ["Tidslinje", 10], grp: ["Grupper", 2], spk: ["Hvem tager ordet", 5], fd: ["Når du er færdig", 0], img: ["Billede på tavlen", 5], bb: ["Brain break", 3] };
function klEdit(o) {
  const isNew = o.bi < 0,
    k = isNew ? o.type : klInfo(o.lines).k;
  const f = isNew ? { t: o.t || KL_DEF[k][0], min: o.min !== undefined ? o.min : KL_DEF[k][1], d: [] } : klInfo(o.lines);
  const extra = !isNew
    ? ""
    : k === "cl"
    ? `<label class="field"><span>Struktur</span><select id="klCl">${Object.entries(CL_STRUCTS).map(([s, S]) => `<option value="${s}">${esc(S.n)}</option>`).join("")}</select></label>`
    : k === "think"
    ? `<label class="field"><span>Skema</span><select id="klTh">${Object.entries(TH_T).map(([s, S]) => `<option value="${s}">${esc(S.n)}</option>`).join("")}</select></label>`
    : k === "glos"
    ? `<label class="field"><span>Gloser – én pr. linje (ord = betydning)</span><textarea id="klRows" rows="5" placeholder="spaceship = rumskib"></textarea></label>`
    : k === "tl"
    ? `<label class="field"><span>Begivenheder – én pr. linje (årstal = begivenhed)</span><textarea id="klRows" rows="5" placeholder="1969 = Månelandingen"></textarea></label>`
    : k === "fd"
    ? FD_LV.map(([x, s, n]) => `<label class="field"><span>${s} ${n}</span><input type="text" id="klFd_${x}" maxlength="300"></label>`).join("")
    : "";
  const m = openModal(
    `<h3>${KL_T[k].i} ${isNew ? "Ny klods: " + KL_T[k].n : "Ret klods"}</h3>
    ${extra}
    ${k === "fd" && isNew ? "" : `<label class="field"><span>Navn</span><input type="text" id="klN" maxlength="60" value="${esc(f.t)}"></label>
    <div class="field"><span>Minutter</span><div class="kl-mins"><button class="icon-btn" data-kmin="-5" aria-label="5 minutter mindre">−</button><input type="number" id="klMin" min="0" max="240" value="${f.min}" aria-label="Minutter"><button class="icon-btn" data-kmin="5" aria-label="5 minutter mere">+</button></div></div>
    <label class="field"><span>${k === "cl" || k === "think" ? "Spørgsmål eller opgave" : "Beskrivelse – én linje pr. punkt"}</span><textarea id="klD" rows="4">${esc(f.d.join("\n"))}</textarea></label>`}
    ${k === "quiz" && isNew ? `<p class="small muted">Når du gemmer, åbner quizbyggeren, så du kan skrive spørgsmålene.</p>` : ""}
    <div class="row"><button class="b" data-kx="cancel">Annullér</button><button class="b primary" data-kx="ok">${isNew ? "Sæt ind" : "Gem"}</button></div>`,
  );
  if ($("klCl")) $("klCl").onchange = () => ($("klN").value = CL_STRUCTS[$("klCl").value].n);
  if ($("klTh")) $("klTh").onchange = () => ($("klN").value = "Tænkeskema: " + TH_T[$("klTh").value].n);
  if (isNew && k === "cl") $("klN").value = CL_STRUCTS[$("klCl").value].n;
  if (isNew && k === "think") $("klN").value = "Tænkeskema: " + TH_T[$("klTh").value].n;
  m.onclick = (e) => {
    const mm = e.target.closest("[data-kmin]");
    if (mm) return ($("klMin").value = clamp((+$("klMin").value || 0) + +mm.dataset.kmin, 0, 240));
    const x = e.target.closest("[data-kx]");
    if (!x) return;
    if (x.dataset.kx === "cancel") return closeModal();
    const c = course(),
      it = c.items.find((y) => y.id === o.it.id),
      les = it && klLes(it, o.key);
    if (!les) return closeModal();
    let lines;
    if (k === "fd" && isNew) {
      const parts = FD_LV.map(([z, , n]) => [n, $("klFd_" + z).value.trim()]).filter((p) => p[1]);
      if (!parts.length) return toast("Skriv mindst én opgave.", "warn");
      lines = ["Når du er færdig:", ...parts.map(([n, v]) => `  - ${n}: ${v}`)];
    } else {
      const name = $("klN").value.trim();
      if (!name) return toast("Klodsen skal have et navn.", "warn");
      lines = klMake(name, clamp(+$("klMin").value || 0, 0, 240), $("klD").value.split("\n"));
    }
    checkpoint();
    const G = les.blocks.slice();
    if (isNew) G.push(lines);
    else G[o.bi] = lines;
    // nye klodser med indhold, der hører til lektionen
    if (isNew && k === "glos" && $("klRows").value.trim()) {
      const rows = lsParse("glos", $("klRows").value);
      rows.forEach(([a, b]) => {
        const s = `${a} = ${b}`;
        if (!it.glos.includes(s)) it.glos.push(s);
      });
    }
    if (isNew && k === "tl" && $("klRows").value.trim()) {
      const rows = lsParse("tl", $("klRows").value);
      if (rows.length) klLists().push({ id: uid(), kind: "tl", n: $("klN").value.trim().slice(0, 120), cid: c.id, iid: it.id, rows });
    }
    if (isNew && k === "think") {
      if (!it.think) it.think = thClean({ k: $("klTh").value, q: $("klD").value.trim(), f: [] });
      else toast("Lektionen har allerede et tænkeskema – den nye klods står som tekst.", "info");
    }
    const qn = isNew && k === "quiz" ? (klStrip(($("klD").value.split("\n")[0] || "")) || "") : "";
    // lavet fra en kategori: aktiviteten står i den kategori i biblioteket, også hvis ordene peger et andet sted hen
    if (isNew && o.cat && klCatDef(o.cat)) {
      const f2 = klInfo(lines);
      if (klCatAuto(f2) !== o.cat) klCatMap()[klCatKey(f2.t)] = o.cat;
    }
    klWrite(it, les, G);
    closeModal();
    klDone(isNew ? "Klodsen er sat ind" : "");
    // en ny quiz-klods: quizbyggeren åbner, og quizzen hører til lektionen (▶ starter den)
    if (isNew && k === "quiz" && typeof quizBuilder === "function") quizBuilder({ n: qn || c.title + " – quiz", cid: c.id, iid: it.id });
  };
}
const klLists = () => (cls().lister = Array.isArray(cls().lister) ? cls().lister : []);

/* ---------- biblioteket ---------- */
const klHoldName = (C, co) => ((C.holds || []).find((h) => h.id === co.hold) || {}).name || co.fag || "";
function klLibAll() {
  const out = [],
    seen = new Set();
  const add = (e) => {
    const key = e.k + "|" + e.lines.map((x) => richPlain(klStrip(x)).toLowerCase()).join("|");
    if (seen.has(key)) return;
    seen.add(key);
    out.push(e);
  };
  const ordered = DB.classes.map((C, ci) => ({ C, ci })).sort((a, b) => (b.ci === DB.cur) - (a.ci === DB.cur));
  // gemte klodser
  myLib().forEach((x) => {
    const f = klInfo(x.lines);
    add({ ...f, lines: x.lines, grp: "mine", lid: x.id, meta: x.src ? "Gemt fra " + x.src : "Gemt", hold: "", cls: "" });
  });
  ordered.forEach(({ C, ci }) => {
    const cos = C.courses.slice().sort((a, b) => (ci === DB.cur && b.id === flSel) - (ci === DB.cur && a.id === flSel));
    cos.forEach((co) => {
      const here = ci === DB.cur && co.id === flSel;
      const hold = klHoldName(C, co);
      const base = { ci, cid: co.id, grp: here ? "this" : "other", hold, cls: C.name };
      const where = (it) => (here ? "" : `${co.title}${DB.classes.length > 1 ? " · " + C.name : ""}`) + (it.week ? `${here ? "" : " · "}uge ${it.week}` : "");
      co.items.forEach((it) => {
        klLessons(it).forEach((les) =>
          les.blocks.forEach((g) => {
            const f = klInfo(g);
            if (f.t.length < 2) return;
            add({ ...f, ...base, iid: it.id, lines: g, meta: where(it) });
          }),
        );
        if (it.glos && it.glos.length) add({ k: "glos", t: "Gloser – " + richPlain(it.title).slice(0, 50), min: 5, d: it.glos.slice(0, 6), ...base, iid: it.id, lines: ["Gloser (5 min)"], glos: it.glos.slice(), meta: where(it) });
        if (it.think && TH_T[it.think.k]) add({ k: "think", t: "Tænkeskema: " + TH_T[it.think.k].n, min: 10, d: it.think.q ? [it.think.q] : [], ...base, iid: it.id, lines: klMake("Tænkeskema: " + TH_T[it.think.k].n, 10, it.think.q ? [it.think.q] : []), think: it.think, meta: where(it) });
        if (it.cl && CL_STRUCTS[it.cl.s]) {
          const min = Math.round((it.cl.steps || []).reduce((s, x) => s + (+x[1] || 0), 0)) || 10;
          add({ k: "cl", t: CL_STRUCTS[it.cl.s].n, min, d: it.cl.q ? [it.cl.q] : [], ...base, iid: it.id, lines: klMake(CL_STRUCTS[it.cl.s].n, min, it.cl.q ? [it.cl.q] : []), cl: it.cl, meta: where(it) });
        }
      });
    });
    (Array.isArray(C.quizzes) ? C.quizzes : []).forEach((z) => {
      if (!z || !Array.isArray(z.qs)) return;
      const co = C.courses.find((x) => x.id === z.cid);
      add({ k: "quiz", t: z.n || "Quiz", min: 5, d: [`${z.qs.length} spørgsmål`], ci, cid: z.cid, grp: ci === DB.cur && z.cid === flSel ? "this" : "other", hold: co ? klHoldName(C, co) : "", cls: C.name, lines: klMake("Quiz", 5, [z.n || ""]), quiz: z, meta: co ? co.title : C.name });
    });
    (Array.isArray(C.lister) ? C.lister : []).forEach((l) => {
      if (!l || !Array.isArray(l.rows)) return;
      const co = C.courses.find((x) => x.id === l.cid);
      const k = l.kind === "tl" ? "tl" : "glos";
      add({ k, t: l.n || KL_T[k].n, min: k === "tl" ? 10 : 5, d: [`${l.rows.length} ${k === "tl" ? "begivenheder" : "ord"}`], ci, cid: l.cid, grp: ci === DB.cur && l.cid === flSel ? "this" : "other", hold: co ? klHoldName(C, co) : "", cls: C.name, lines: klMake(k === "tl" ? "Tidslinje" : "Gloser", k === "tl" ? 10 : 5, [l.n || ""]), list: l, meta: co ? co.title : C.name });
    });
  });
  return out;
}
// fag: som standard kun forløbets eget fag (fx Engelsk) – "Alle fag" viser resten
const klMyHold = () => {
  const co = course();
  return co ? klHoldName(cls(), co) : "";
};
function klFilter(L) {
  const q = KL.q.trim().toLowerCase(),
    h = klMyHold();
  return L.filter((e) => (KL.all || !h || !e.hold || e.hold === h) && (!q || (e.t + " " + e.d.join(" ") + " " + (e.meta || "") + " " + (klCatDef(e.cat) || ["", "", ""])[2]).toLowerCase().includes(q)));
}
// ens aktiviteter (samme navn) fra flere forløb bliver til én med varianter; dette forløb først
function klGroupsOf(L) {
  const G = new Map();
  L.forEach((e) => {
    const k = klCatKey(e.t);
    if (!G.has(k)) G.set(k, []);
    G.get(k).push(e);
  });
  const rank = { this: 0, mine: 1, other: 2 };
  return [...G.entries()]
    .map(([key, X]) => ({ key, X: X.sort((a, b) => rank[a.grp] - rank[b.grp]) }))
    .sort((a, b) => b.X.length - a.X.length || rank[a.X[0].grp] - rank[b.X[0].grp] || a.X[0].t.localeCompare(b.X[0].t, "da"));
}
function klLibRender() {
  const el = $("klLib");
  if (!el) return;
  KL.list = klLibAll();
  KL.list.forEach((e) => (e.cat = klCatOf(e)));
  const L = klFilter(KL.list);
  const h = klMyHold();
  const q = KL.q.trim();
  const C = !q && klCatDef(KL.cat);
  const where = (e) => [e.cls && e.ci !== DB.cur ? e.cls : "", e.grp === "this" ? "dette forløb" : e.meta].filter(Boolean).join(" · ");
  const item = (e, small) => {
    const i = KL.list.indexOf(e);
    return `<div class="klb t-${e.k}${small ? " klb-var" : ""}" data-klb="${i}" title="Træk ind i en lektion">
      <span class="kl-ti">${KL_T[e.k].i}</span><div class="kl-txt"><b>${esc(e.t)}</b><small>${esc([e.min ? e.min + " min" : "", e.d[0] ? e.d[0].slice(0, 50) : "", where(e)].filter(Boolean).join(" · "))}</small></div>
      <span></span><button class="icon-btn sm" data-kladd="${i}" title="Sæt ind i den valgte lektion" aria-label="Sæt ${esc(e.t)} ind i den valgte lektion">➕</button>${e.lid ? `<button class="icon-btn sm" data-kldel="${esc(e.lid)}" title="Fjern fra biblioteket" aria-label="Fjern ${esc(e.t)} fra biblioteket">✕</button>` : ""}</div>`;
  };
  const group = (g) => {
    if (g.X.length === 1) return item(g.X[0]);
    const e = g.X[0],
      i = KL.list.indexOf(e),
      open = KL.exp === g.key;
    const mins = [...new Set(g.X.map((x) => x.min).filter(Boolean))].sort((a, b) => a - b);
    const m = mins.length > 1 ? mins[0] + "–" + mins[mins.length - 1] : mins[0];
    const from = [...new Set(g.X.map((x) => (x.grp === "this" ? "dette forløb" : x.meta.replace(/ · uge \d+$/, ""))))].slice(0, 3).join(", ");
    return `<div class="klb t-${e.k}" data-klb="${i}" title="Træk ind i en lektion">
      <span class="kl-ti">${KL_T[e.k].i}</span><div class="kl-txt"><b>${esc(e.t)}</b><small>${esc([m ? m + " min" : "", from].filter(Boolean).join(" · "))}</small></div>
      <button class="kl-var" data-klvar="${esc(g.key)}" aria-expanded="${open}" title="Se alle varianter">${g.X.length} varianter ${open ? "▴" : "▾"}</button><button class="icon-btn sm" data-kladd="${i}" title="Sæt ind i den valgte lektion" aria-label="Sæt ${esc(e.t)} ind i den valgte lektion">➕</button></div>${open ? `<div class="kl-vars">${g.X.map((x) => item(x, true)).join("")}</div>` : ""}`;
  };
  const seg = h ? `<div class="kc-seg" role="group" aria-label="Fag"><button data-klall="0" aria-pressed="${!KL.all}" class="${KL.all ? "" : "on"}">${esc(h)}</button><button data-klall="1" aria-pressed="${KL.all}" class="${KL.all ? "on" : ""}">Alle fag</button></div>` : "";
  let nav, body;
  if (q || C) {
    const X = q ? L : L.filter((e) => e.cat === C[0]);
    const G = klGroupsOf(X);
    nav = `<div class="kc-nav"><button class="icon-btn sm" data-klcat="" title="Alle kategorier" aria-label="Tilbage til alle kategorier">←</button><h4>${q ? "🔍 Søgning" : C[1] + " " + esc(C[2])}</h4><span class="small muted">${G.length} ${G.length === 1 ? "aktivitet" : "aktiviteter"}</span></div>${seg}`;
    body = G.length
      ? G.slice(0, KL.n).map(group).join("") +
        (G.length > KL.n ? `<button class="b ghost sm" data-klmore>Vis flere (${G.length - KL.n} mere)</button>` : "") +
        (G.some((g) => g.X.length > 1) ? `<p class="small muted kl-tip">Ens aktiviteter fra flere forløb står som én. Tryk på "varianter" for at vælge en bestemt.</p>` : "")
      : `<p class="empty-s">${q ? "Ingen aktiviteter passer." : "Ingen aktiviteter i denne kategori endnu."}</p>`;
  } else {
    const cnt = {};
    KL_CAT.forEach((c) => (cnt[c[0]] = klGroupsOf(L.filter((e) => e.cat === c[0])).length));
    nav = seg;
    body = `<div class="kc-grid">${KL_CAT.map((c) => `<button class="kc" data-klcat="${c[0]}"><i aria-hidden="true">${c[1]}</i><b>${esc(c[2])}</b><small>${cnt[c[0]]} ${cnt[c[0]] === 1 ? "aktivitet" : "aktiviteter"}</small></button>`).join("")}
      <button class="kc kc-new" data-klnew><i aria-hidden="true">➕</i><b>Ny aktivitet</b><small>Vælg kategori – resten udfyldes som før</small></button></div>`;
  }
  el.innerHTML = `<div class="kl-libh"><h3>🧱 Bibliotek</h3><button class="icon-btn sm" data-kl="lib" title="Luk biblioteket" aria-label="Luk biblioteket">✕</button></div>
    <input type="search" id="klQ" placeholder="🔍 Søg, fx dagbog, quiz, Padlet …" value="${esc(KL.q)}" aria-label="Søg i biblioteket">
    <div class="kc-top">${nav}</div>
    <p class="small muted kl-tip">${C || q ? "Træk en aktivitet ind i en lektion – eller klik på lektionen og tryk ➕." : "Vælg en kategori."}</p>
    <div class="kl-libl">${body}</div>`;
}
function klAfterCourse() {
  const body = $("flBody");
  if (!body) return;
  const top = body.querySelector(".fl-top");
  if (top && !top.querySelector("[data-kl]")) {
    const sp = top.querySelector(".sp");
    if (sp) sp.insertAdjacentHTML("afterend", `<button class="b soft ${KL.open ? "on" : ""}" data-kl="lib" aria-pressed="${KL.open}">🧱 Bibliotek</button>`);
  }
  body.classList.toggle("kl-open", KL.open);
  if (!KL.open) return;
  if (!KL.act || !klActIt()) {
    klActDefault();
    klMark();
  }
  const main = document.createElement("div");
  main.className = "kl-main";
  while (body.firstChild) main.appendChild(body.firstChild);
  const aside = document.createElement("aside");
  aside.className = "kl-lib";
  aside.id = "klLib";
  body.append(main, aside);
  klLibRender();
}
const klActIt = () => {
  const c = course();
  const it = c && KL.act && c.items.find((x) => x.id === KL.act.iid);
  return it && klLes(it, KL.act.key) ? it : null;
};
// den valgte lektion: dagens lektion, ellers den første i denne uge, ellers den første
function klActDefault() {
  const c = course();
  if (!c || !c.items.length) return (KL.act = null);
  const w = curW();
  const it = c.items.find((x) => inWeek(x, w)) || c.items[0];
  const L = klLessons(it);
  const les = L.find((l) => klIsToday(it, l)) || L[0];
  KL.act = { iid: it.id, key: les.key };
}
function klToggle() {
  KL.open = !KL.open;
  if (KL.open) klActDefault();
  renderCourse();
}
// sæt en klods fra biblioteket ind i en lektion
function klInsert(e, it, key, pos) {
  const c = course(),
    les = klLes(it, key);
  if (!les) return;
  checkpoint();
  const G = les.blocks.slice();
  G.splice(pos === undefined || pos < 0 ? G.length : pos, 0, klNorm(e.lines));
  // det, der hører til klodsen, følger med (som kopi)
  const src = e.ci !== undefined ? DB.classes[e.ci] : null;
  const srcIt = src && e.iid ? (src.courses.find((x) => x.id === e.cid) || { items: [] }).items.find((x) => x.id === e.iid) : null;
  const copy = (o) => JSON.parse(JSON.stringify(o));
  const quiz = e.quiz || (e.k === "quiz" && src ? (src.quizzes || []).find((z) => z.cid === e.cid && z.iid === e.iid) : null);
  if (quiz && !(quiz.cid === c.id && quiz.iid === it.id && src === cls())) myQuizzes().push({ ...copy(quiz), id: uid(), cid: c.id, iid: it.id });
  const glos = e.glos || (e.k === "glos" && srcIt && srcIt !== it ? srcIt.glos : null);
  if (glos) glos.forEach((s) => !it.glos.includes(s) && it.glos.push(s));
  if (e.list) klLists().push({ ...copy(e.list), id: uid(), cid: c.id, iid: it.id });
  const think = e.think || (e.k === "think" && srcIt ? srcIt.think : null);
  if (think && !it.think) it.think = copy(think);
  const cl = e.cl || (e.k === "cl" && srcIt ? srcIt.cl : null);
  if (cl && !it.cl) it.cl = copy(cl);
  klWrite(it, les, G);
  KL.act = { iid: it.id, key };
  klDone(`${KL_T[e.k].i} ${esc(e.t)} er sat ind`);
}
// flyt en klods (også til en anden lektion eller en anden uge)
function klMove(from, to, pos) {
  const c = course();
  const fi = c.items.find((x) => x.id === from.iid),
    ti = c.items.find((x) => x.id === to.iid);
  if (!fi || !ti) return;
  const fl = klLes(fi, from.key);
  if (!fl || !fl.blocks[from.bi]) return;
  checkpoint();
  const g = fl.blocks[from.bi];
  if (fi === ti && from.key === to.key) {
    const G = fl.blocks.slice();
    G.splice(from.bi, 1);
    G.splice(pos > from.bi ? pos - 1 : pos, 0, g);
    klWrite(fi, fl, G);
  } else {
    const G = fl.blocks.slice();
    G.splice(from.bi, 1);
    klWrite(fi, fl, G);
    const tl = klLes(ti, to.key);
    if (!tl) return klDone();
    const T = tl.blocks.slice();
    T.splice(pos, 0, klNorm(g));
    klWrite(ti, tl, T);
  }
  KL.act = { iid: to.iid, key: to.key };
  klDone();
}

/* ---------- træk og slip (mus, pen og finger) ---------- */
let klDrag = null;
function klDropTarget(x, y) {
  const el = document.elementFromPoint(x, y);
  const les = el && el.closest(".kl-les");
  if (!les) return null;
  const blocks = [...les.querySelectorAll(".kl-list > .kl")];
  let pos = blocks.length;
  for (let i = 0; i < blocks.length; i++) {
    const r = blocks[i].getBoundingClientRect();
    if (y < r.top + r.height / 2) {
      pos = i;
      break;
    }
  }
  return { les, iid: les.dataset.kit, key: les.dataset.kles, pos, blocks };
}
function klDragMove(e) {
  const D = klDrag;
  if (!D) return;
  if (!D.on) {
    if (Math.hypot(e.clientX - D.x, e.clientY - D.y) < 6) return;
    D.on = true;
    D.ghost = document.createElement("div");
    D.ghost.className = "kl-ghost";
    D.ghost.textContent = D.label;
    document.body.appendChild(D.ghost);
    D.line = document.createElement("div");
    D.line.className = "kl-drop";
    document.body.classList.add("kl-dragging");
  }
  e.preventDefault();
  D.ghost.style.left = e.clientX + 12 + "px";
  D.ghost.style.top = e.clientY + 8 + "px";
  const T = klDropTarget(e.clientX, e.clientY);
  D.t = T;
  if (!T) return D.line.remove();
  const list = T.les.querySelector(".kl-list");
  const ref = T.blocks[T.pos] || null;
  if (D.line.parentNode !== list || D.line.nextSibling !== ref) list.insertBefore(D.line, ref);
}
function klDragEnd(e) {
  const D = klDrag;
  klDrag = null;
  document.removeEventListener("pointermove", klDragMove);
  document.removeEventListener("pointerup", klDragEnd);
  document.removeEventListener("pointercancel", klDragEnd);
  if (!D || !D.on) return;
  D.ghost.remove();
  D.line.remove();
  document.body.classList.remove("kl-dragging");
  if (e.type === "pointercancel" || !D.t) return;
  const it = course().items.find((x) => x.id === D.t.iid);
  if (!it) return;
  if (D.lib !== undefined) klInsert(KL.list[D.lib], it, D.t.key, D.t.pos);
  else klMove(D.from, { iid: D.t.iid, key: D.t.key }, D.t.pos);
}
document.addEventListener("pointerdown", (e) => {
  if (e.button > 0 || !e.target.closest) return;
  const h = e.target.closest("[data-kdrag]");
  const lb = !h && e.target.closest(".klb");
  if ((!h && !lb) || e.target.closest("button, a, input, select, summary")) return;
  if (h) {
    const F = klFind(h);
    if (!F) return;
    klDrag = { x: e.clientX, y: e.clientY, from: { iid: F.it.id, key: F.les.key, bi: F.bi }, label: "⠿ " + klInfo(F.les.blocks[F.bi]).t };
  } else {
    const en = KL.list[+lb.dataset.klb];
    if (!en) return;
    klDrag = { x: e.clientX, y: e.clientY, lib: +lb.dataset.klb, label: KL_T[en.k].i + " " + en.t };
  }
  document.addEventListener("pointermove", klDragMove, { passive: false });
  document.addEventListener("pointerup", klDragEnd);
  document.addEventListener("pointercancel", klDragEnd);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && klDrag && klDrag.on) klDragEnd({ type: "pointercancel" });
});

/* ---------- klik ---------- */
document.addEventListener("click", (e) => {
  if (!e.target.closest || curTab !== "forloeb") return;
  const t = e.target;
  if (t.closest('[data-kl="lib"]')) return klToggle();
  const op = t.closest("[data-kop]");
  if (op) {
    const F = klFind(op);
    const d = op.closest("details");
    if (d) d.open = false;
    if (F) klOp(op.dataset.kop, F);
    return;
  }
  const st = t.closest("[data-kstart]");
  if (st) {
    const F = klFind(st);
    if (!F) return;
    const d = dayEntries(F.it.acts)[+st.dataset.kstart];
    if (!d) return;
    progDate = null; // "Start lektion" er altid i dag
    dayToProgram(d, F.c, F.it);
    showTab("timen");
    return;
  }
  if (t.closest("[data-knew]")) {
    const F = klFind(t.closest("[data-knew]"));
    if (F) klNewModal(F);
    return;
  }
  const add = t.closest("[data-kladd]");
  if (add) {
    const en = KL.list[+add.dataset.kladd];
    const it = klActIt();
    if (!en) return;
    if (!it) return toast("Klik først på den lektion, klodsen skal ind i.", "info");
    return klInsert(en, it, KL.act.key);
  }
  const del = t.closest("[data-kldel]");
  if (del) {
    checkpoint();
    DB.lib = myLib().filter((x) => x.id !== del.dataset.kldel);
    save();
    return klLibRender();
  }
  const cat = t.closest("[data-klcat]");
  if (cat) {
    KL.cat = cat.dataset.klcat;
    KL.exp = "";
    KL.n = 60;
    if (!KL.cat) KL.q = "";
    return klLibRender();
  }
  const all = t.closest("[data-klall]");
  if (all) {
    KL.all = all.dataset.klall === "1";
    return klLibRender();
  }
  const v = t.closest("[data-klvar]");
  if (v) {
    KL.exp = KL.exp === v.dataset.klvar ? "" : v.dataset.klvar;
    return klLibRender();
  }
  if (t.closest("[data-klnew]")) {
    const it = klActIt();
    if (!it) return toast("Klik først på den lektion, aktiviteten skal ind i.", "info");
    return klNewModal({ c: course(), it, les: klLes(it, KL.act.key) });
  }
  if (t.closest("[data-klmore]")) {
    KL.n += 100;
    return klLibRender();
  }
  // klik i en lektion vælger den (klodser fra biblioteket sættes ind her)
  const les = KL.open && t.closest(".kl-les");
  if (les && !t.closest("button, a, summary, details")) {
    KL.act = { iid: les.dataset.kit, key: les.dataset.kles };
    klMark();
  }
});
function klMark() {
  document.querySelectorAll(".kl-les").forEach((x) => {
    const on = !!KL.act && x.dataset.kit === KL.act.iid && x.dataset.kles === KL.act.key;
    x.classList.toggle("act", on);
    const h = x.querySelector(".kl-here");
    if (!on && h) h.remove();
    const lh = x.querySelector(".kl-lh");
    if (on && lh && !h) lh.querySelector(".sp").insertAdjacentHTML("afterend", `<span class="kl-here">📍 Klodser sættes ind her</span>`);
  });
}
document.addEventListener("input", (e) => {
  if (e.target.id !== "klQ") return;
  KL.q = e.target.value;
  KL.n = 60;
  const pos = e.target.selectionStart;
  klLibRender();
  const q = $("klQ");
  q.focus();
  q.setSelectionRange(pos, pos);
});
/* ---------- tavlen: Næste ▶ (næste punkt i programmet) ---------- */
function bdNextBtn(g) {
  const P = day(today()).program;
  let cur = -1;
  if (typeof progBorrow !== "undefined" && progBorrow && progBorrow.k === today()) cur = progBorrow.i;
  else if (TM.prog && TM.prog.k === today()) cur = TM.prog.i;
  if (cur < 0) return;
  // punkter uden tid (fx "Når du er færdig") hører til punktet før og springes over
  const nx = P.findIndex((x, j) => j > cur && !x.done && (x.min > 0 || x.quiz || BB_RX.test(x.t)));
  if (nx < 0) return;
  const back = g.querySelector(".bd-back");
  g.insertAdjacentHTML("beforeend", `<button class="b ${back ? "soft" : "primary"} bd-next" data-bdnext="${nx}" title="Afslut dette punkt og start det næste">Næste: ${esc(P[nx].t.slice(0, 40))} ▶</button>`);
  if (back) back.classList.add("with-next");
}
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("[data-bdnext]");
  if (!b) return;
  const nx = +b.dataset.bdnext,
    P = day(today()).program;
  if (typeof progBorrow !== "undefined" && progBorrow) progBack(true);
  else if (TM.prog) {
    const i = TM.prog.i;
    timerSet(TM.total);
    if (P[i]) P[i].done = true;
    save();
  }
  if (P[nx]) progPlay(nx);
});
