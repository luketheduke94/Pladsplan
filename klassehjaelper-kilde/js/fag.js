
"use strict";
/* ================= 🔤 GLOSER, 🔊 UDTALE OG 🕰️ TIDSLINJE (2.44) =================
   Lister pr. klasse: cls().lister = [{ id, kind: "glos" | "tl", n, cid?, iid?, rows: [[a, b]] }]
     glos: [ord, betydning]   tl: [årstal som skrevet, begivenhed]
   Det, der vises på tavlen nu: cls().glosCur / cls().tlCur = { n, rows, cid?, iid? }.
   Ordkort og tidslinje vises på tavlen (WIDGETS.glos / WIDGETS.tl). Udtale med browserens engelske stemme. */
const LS_MAX = { lists: 200, rows: 200, len: 300 };
const LS_KIND = {
  glos: { ico: "🔤", n: "Gloser", ph: "spaceship = rumskib\nalien = rumvæsen\nplanet = planet", help: "Ét ord pr. linje: <code>ord = betydning</code>. Ordet til venstre læses op på engelsk." },
  tl: {
    ico: "🕰️",
    n: "Tidslinje",
    ph: "1789 = Den franske revolution\n1849 = Grundloven\n1914 = 1. verdenskrig begynder\nca. 1000 f.Kr. = Bronzealderen",
    help: "Én begivenhed pr. linje: <code>årstal = begivenhed</code> (også <code>1789: …</code>). Før vor tidsregning: <code>500 f.Kr.</code>",
  },
};

/* ---------- tekst → rækker ---------- */
const YEAR_RX = /^((?:ca\.?\s*)?(?:år\s*)?-?\d{1,4}(?:\s*[-–]\s*\d{1,4})?(?:\s*(?:f\.?\s*kr\.?|e\.?\s*kr\.?|fvt\.?|evt\.?|bc|ad))?)\s*(?:=|:|–|-|\t)\s*(.+)$/i;
function yearVal(y) {
  const m = String(y).match(/-?\d{1,4}/);
  if (!m) return NaN;
  let v = +m[0];
  if (/f\.?\s*kr|fvt|\bbc\b/i.test(y) && v > 0) v = -v;
  return v;
}
function lsClean(s) {
  return String(s || "")
    .replace(/\*\*|__/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, LS_MAX.len);
}
function lsParse(kind, text) {
  const rows = [],
    bad = [];
  String(text || "")
    .split(/\r?\n/)
    .forEach((raw, n) => {
      const l = raw
        .trim()
        .replace(/^(\d{1,3}[.)]\s+(?=\D)|[-•*]\s+)/, "")
        .replace(/^(gloser?|tidslinje|vocabulary)\s*:\s*/i, "");
      if (!l || l.startsWith("#") || /^(gloser?|tidslinje)\s*:?$/i.test(l)) return;
      if (kind === "tl") {
        const m = l.match(YEAR_RX);
        if (m && !isNaN(yearVal(m[1]))) rows.push([lsClean(m[1]), lsClean(m[2])]);
        else bad.push(n + 1);
        return;
      }
      const m = l.match(/^(.+?)\s*(?:=|\t)\s*(.+)$/);
      if (m && !/^https?:/i.test(l)) rows.push([lsClean(m[1]), lsClean(m[2])]);
      else bad.push(n + 1);
    });
  return { rows: rows.slice(0, LS_MAX.rows), bad };
}
const lsText = (rows) => (rows || []).map((r) => r[0] + " = " + r[1]).join("\n");
function lsRowsClean(R) {
  return (Array.isArray(R) ? R : [])
    .filter((r) => Array.isArray(r) && typeof r[0] === "string" && typeof r[1] === "string" && r[0].trim() && r[1].trim())
    .slice(0, LS_MAX.rows)
    .map((r) => [r[0].slice(0, LS_MAX.len), r[1].slice(0, LS_MAX.len)]);
}
function listsClean(L) {
  return (Array.isArray(L) ? L : [])
    .filter((z) => z && typeof z === "object" && LS_KIND[z.kind])
    .slice(0, LS_MAX.lists)
    .map((z) => {
      const o = { id: String(z.id || uid()).slice(0, 40), kind: z.kind, n: String(z.n || LS_KIND[z.kind].n).slice(0, 200), rows: lsRowsClean(z.rows) };
      if (typeof z.cid === "string") o.cid = z.cid.slice(0, 40);
      if (typeof z.iid === "string") o.iid = z.iid.slice(0, 40);
      return o;
    })
    .filter((z) => z.rows.length);
}
function curClean(o) {
  if (!o || typeof o !== "object") return null;
  const r = lsRowsClean(o.rows);
  return r.length ? { n: String(o.n || "").slice(0, 200), rows: r } : null;
}
const myLists = (kind) => (cls().lister = Array.isArray(cls().lister) ? cls().lister : []).filter((z) => !kind || z.kind === kind);
const myList = (id) => (cls().lister || []).find((z) => z.id === id) || null;

// fra en lektion (eller hele forløbet): gloser-feltet + linjer "ord = betydning" / "1789 = …"
function lsFromItem(kind, it) {
  if (!it) return [];
  const lines = [...(kind === "glos" ? it.glos || [] : []), ...(it.acts || []).flatMap((a) => String(a).split("\n")), ...(it.notes || [])].map((l) =>
    l.replace(/^\s*(- |\d+\.\s)/, "").replace(/\*\*(.+?)\*\*/g, "$1"),
  );
  const ok = (l) => (kind === "tl" ? YEAR_RX.test(l.replace(/^tidslinje\s*:\s*/i, "")) : /=/.test(l) && !/https?:/i.test(l) && !YEAR_RX.test(l));
  const rows = lsParse(
    kind,
    lines
      .flatMap((l) => (kind === "glos" && /^gloser?\s*:/i.test(l) ? l.replace(/^gloser?\s*:\s*/i, "").split(/;|,(?=[^=,]*=)/) : [l]))
      .filter((l) => ok(l.trim()))
      .join("\n"),
  ).rows;
  const seen = new Set();
  return rows.filter((r) => {
    const k = r.join("=").toLowerCase();
    return !seen.has(k) && seen.add(k);
  });
}
const lsFromCourse = (kind, c) => {
  const all = (c.items || []).flatMap((it) => lsFromItem(kind, it));
  const seen = new Set();
  return all.filter((r) => {
    const k = r.join("=").toLowerCase();
    return !seen.has(k) && seen.add(k);
  });
};

/* ---------- dialogen ---------- */
let lsDraft = null;
function lsHtml() {
  const D = lsDraft,
    K = LS_KIND[D.kind],
    P = lsParse(D.kind, D.text),
    courses = cls().courses || [],
    saved = myLists(D.kind);
  return `<h2>${K.ico} ${K.n}</h2>
  ${
    saved.length
      ? `<div class="row small" style="gap:8px;flex-wrap:wrap;margin-bottom:8px"><span class="muted">Gemte lister:</span>${saved
          .map((z) => `<button class="chip-btn ${z.id === D.id ? "on" : ""}" data-ls="open" data-id="${esc(z.id)}">${esc(z.n)} (${z.rows.length})</button>`)
          .join("")}<button class="chip-btn" data-ls="new">＋ Ny</button></div>`
      : ""
  }
  <div class="row" style="gap:8px;align-items:end;flex-wrap:wrap">
    <label class="small" style="flex:1;min-width:200px"><b>Navn</b><br><input id="lsName" maxlength="200" value="${esc(D.n)}" placeholder="${D.kind === "tl" ? "Fx Danmark 1800-tallet" : "Fx Space words – uge 50"}" style="width:100%"></label>
    ${
      courses.length
        ? `<label class="small"><b>Forløb</b><br><select id="lsCourse"><option value="">– intet –</option>${courses
            .map((c) => `<option value="${esc(c.id)}" ${D.cid === c.id ? "selected" : ""}>${esc(c.title || "Forløb")}</option>`)
            .join("")}</select></label><button class="b soft" data-ls="fetch">📥 Hent fra forløbet</button>`
        : ""
    }
  </div>
  <textarea id="lsText" rows="11" spellcheck="false" style="width:100%;margin-top:8px;font-family:ui-monospace,Consolas,monospace;font-size:14px" placeholder="${esc(K.ph)}">${esc(D.text)}</textarea>
  <p class="small muted" style="margin:4px 0">${K.help}</p>
  <div id="lsInfo" class="small" aria-live="polite">${P.rows.length ? `✓ <b>${P.rows.length} ${D.kind === "tl" ? "begivenheder" : "ord"}</b>` : `<span class="muted">Ingen ${D.kind === "tl" ? "begivenheder" : "ord"} endnu.</span>`}${
    P.bad.length ? ` · ⚠ Kunne ikke læses: linje ${P.bad.slice(0, 6).join(", ")}${P.bad.length > 6 ? " …" : ""}` : ""
  }</div>
  <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px">
    <button class="b primary" data-ls="show" ${P.rows.length ? "" : "disabled"}>▶ Vis på tavlen</button>
    <button class="b" data-ls="save" ${P.rows.length ? "" : "disabled"}>💾 Gem listen</button>
    ${D.kind === "glos" ? `<button class="b soft" data-ls="quiz" ${P.rows.length ? "" : "disabled"} title="Lav en quiz af gloserne">🧠 Lav quiz</button>` : ""}
    <span style="flex:1"></span>
    ${D.id && myList(D.id) ? `<button class="b soft" data-ls="del">🗑 Slet</button>` : ""}
    <button class="b soft" data-ls="close">Luk</button>
  </div>`;
}
function lsInfo() {
  const tmp = document.createElement("div");
  tmp.innerHTML = lsHtml();
  $("lsInfo").replaceWith(tmp.querySelector("#lsInfo"));
  const n = lsParse(lsDraft.kind, lsDraft.text).rows.length;
  qa('#modalCard [data-ls="show"], #modalCard [data-ls="save"], #modalCard [data-ls="quiz"]').forEach((b) => (b.disabled = !n));
}
function listBuilder(kind, o = {}) {
  const z = o.id ? myList(o.id) : null;
  const cur = cls()[kind === "tl" ? "tlCur" : "glosCur"];
  lsDraft = {
    kind,
    id: z ? z.id : null,
    n: z ? z.n : o.n !== undefined ? o.n : (cur && cur.n) || "",
    cid: z ? z.cid || "" : o.cid || "",
    iid: z ? z.iid || "" : o.iid || "",
    text: z ? lsText(z.rows) : o.text !== undefined ? o.text : cur ? lsText(cur.rows) : "",
  };
  const m = openModal(lsHtml(), "wide ls-modal");
  m.oninput = (e) => {
    if (e.target.id === "lsName") lsDraft.n = e.target.value;
    if (e.target.id === "lsText") {
      lsDraft.text = e.target.value;
      lsInfo();
    }
  };
  m.onchange = (e) => {
    if (e.target.id === "lsCourse") lsDraft.cid = e.target.value;
  };
  m.onclick = (e) => {
    const b = e.target.closest("[data-ls]");
    if (!b || b.disabled) return;
    const a = b.dataset.ls;
    if (a === "close") return closeModal();
    if (a === "open") {
      closeModal();
      return listBuilder(kind, { id: b.dataset.id });
    }
    if (a === "new") {
      closeModal();
      return listBuilder(kind, { n: "", text: "" });
    }
    if (a === "fetch") {
      const c = (cls().courses || []).find((x) => x.id === lsDraft.cid) || (cls().courses || [])[0];
      if (!c) return;
      lsDraft.cid = c.id;
      const R = lsFromCourse(kind, c);
      if (!R.length) return toast(kind === "tl" ? `Ingen linjer som “1789 = …” i ${c.title || "forløbet"}.` : `Ingen gloser i ${c.title || "forløbet"}.`, "warn");
      lsDraft.text = (lsDraft.text.trim() ? lsDraft.text.trim() + "\n" : "") + lsText(R);
      if (!lsDraft.n) lsDraft.n = (c.title || "").slice(0, 200);
      m.innerHTML = lsHtml();
      return toast(`${R.length} ${kind === "tl" ? "begivenheder" : "ord"} hentet.`);
    }
    if (a === "del")
      return confirmBox(`Slet listen <b>${esc(lsDraft.n || LS_KIND[kind].n)}</b>?`, "Slet").then((ok) => {
        if (!ok) return;
        checkpoint();
        cls().lister = myLists().filter((z) => z.id !== lsDraft.id);
        save();
        closeModal();
      });
    const P = lsParse(kind, lsDraft.text);
    if (!P.rows.length) return;
    const name = lsDraft.n.trim() || LS_KIND[kind].n;
    if (a === "quiz") {
      closeModal();
      return quizBuilder({ n: name, cid: lsDraft.cid, text: lsText(P.rows) });
    }
    if (a === "save") {
      checkpoint();
      let z = lsDraft.id && myList(lsDraft.id);
      if (!z) {
        z = { id: uid(), kind };
        myLists();
        cls().lister.unshift(z);
        lsDraft.id = z.id;
      }
      z.n = name.slice(0, 200);
      z.rows = P.rows;
      if (lsDraft.cid) z.cid = lsDraft.cid;
      else delete z.cid;
      if (lsDraft.iid) z.iid = lsDraft.iid;
      cls().lister = listsClean(cls().lister);
      save();
      m.innerHTML = lsHtml();
      return toast(`💾 ${z.n} er gemt.`);
    }
    if (a === "show") {
      closeModal();
      lsShow(kind, { n: name, rows: P.rows });
    }
  };
}
function lsShow(kind, cur) {
  cls()[kind === "tl" ? "tlCur" : "glosCur"] = { n: String(cur.n || "").slice(0, 200), rows: lsRowsClean(cur.rows) };
  save();
  if (kind === "tl") tlReset();
  else glReset();
  if (boardOpen() && bdShow.includes(kind)) renderBoard();
  else openBoard(kind);
}

/* ---------- 🔊 udtale (browserens egen stemme – ingen net) ---------- */
const glosLang = () => (DB.glosLang === "en-US" ? "en-US" : "en-GB");
function glVoice() {
  const S = window.speechSynthesis;
  if (!S) return null;
  const V = S.getVoices() || [],
    L = glosLang();
  const pick = (f) => V.find(f);
  return (
    pick((v) => v.lang === L && v.localService) ||
    pick((v) => v.lang === L) ||
    pick((v) => v.lang.replace("_", "-") === L) ||
    pick((v) => /^en[-_]/i.test(v.lang) && v.localService) ||
    pick((v) => /^en[-_]/i.test(v.lang)) ||
    null
  );
}
function glSpeak(text) {
  const S = window.speechSynthesis;
  if (!S || typeof SpeechSynthesisUtterance === "undefined") return toast("Denne browser kan ikke læse op.", "warn"), false;
  const v = glVoice();
  if (!v && (S.getVoices() || []).length) return toast("Der er ingen engelsk stemme på computeren. Den kan hentes under Windows-indstillinger → Tid og sprog → Tale.", "warn", 6000), false;
  S.cancel();
  const u = new SpeechSynthesisUtterance(String(text).replace(/\(.*?\)/g, "").trim());
  u.lang = glosLang();
  if (v) u.voice = v;
  u.rate = 0.85;
  S.speak(u);
  return true;
}
if (window.speechSynthesis && window.speechSynthesis.getVoices) window.speechSynthesis.getVoices();

/* ---------- 🔤 ordkort på tavlen ---------- */
const GL = { order: null, i: 0, show: false, rev: false, sig: "" };
function glReset() {
  const g = cls().glosCur;
  GL.order = g ? g.rows.map((_, i) => i) : [];
  GL.i = 0;
  GL.show = false;
  GL.sig = g ? JSON.stringify(g.rows) : "";
}
function glState() {
  const g = (cls().glosCur = curClean(cls().glosCur));
  if (!g) return null;
  if (!GL.order || GL.sig !== JSON.stringify(g.rows) || GL.order.length !== g.rows.length) glReset();
  return g;
}
function renderGlos(el) {
  const g = glState();
  if (!g) {
    const L = myLists("glos");
    el.innerHTML = `<div class="sh-empty"><div class="sh-big">🔤</div><b>Ingen gloser på tavlen endnu</b>
      <div class="row center" style="gap:8px;flex-wrap:wrap"><button class="b primary big" data-gl="edit">✍️ Skriv gloser</button>${L.map((z) => `<button class="b soft" data-gl="list" data-id="${esc(z.id)}">${esc(z.n)} (${z.rows.length})</button>`).join("")}</div>
      <p class="muted small">Gloser fra forløbet: tryk 🔤 ved lektionen i Forløb.</p></div>`;
    return;
  }
  const r = g.rows[GL.order[GL.i]],
    front = GL.rev ? r[1] : r[0],
    back = GL.rev ? r[0] : r[1];
  el.innerHTML = `<div class="gl">
    <div class="gl-top"><span class="chip">🔤 ${esc(g.n || "Gloser")} · ${GL.i + 1} af ${g.rows.length}</span><span style="flex:1"></span>
      <button class="chip-btn" data-gl="lang" title="Skift mellem britisk og amerikansk udtale">${glosLang() === "en-US" ? "🇺🇸 Amerikansk" : "🇬🇧 Britisk"}</button>
      <button class="chip-btn ${GL.rev ? "on" : ""}" data-gl="rev" title="Vis den danske betydning først">⇄ ${GL.rev ? "Dansk først" : "Engelsk først"}</button>
      <button class="chip-btn" data-gl="mix" title="Bland kortene">🔀 Bland</button>
      <button class="chip-btn" data-gl="edit" title="Ret eller vælg gloser">✏️</button></div>
    <div class="gl-card ${GL.show ? "show" : ""}">
      <div class="gl-w">${esc(front)}</div>
      <button class="gl-say" data-gl="say" title="Læs ordet op (U)" aria-label="Læs ${esc(r[0])} op">🔊</button>
      <div class="gl-m ${GL.show ? "" : "hide"}">${GL.show ? esc(back) : "?"}</div>
    </div>
    <div class="row center gl-ctl"><button class="b soft big" data-gl="prev" ${GL.i ? "" : "disabled"} title="Forrige (←)">◀</button>
      <button class="b fun big" data-gl="flip" title="Vis betydning (V)">${GL.show ? "Skjul" : "Vis betydning"}</button>
      <button class="b soft big" data-gl="next" ${GL.i + 1 < g.rows.length ? "" : "disabled"} title="Næste (→)">▶</button></div></div>`;
}
function glDo(a, b) {
  const g = glState();
  if (a === "edit") return listBuilder("glos");
  if (a === "list") {
    const z = myList(b && b.dataset.id);
    return z && lsShow("glos", z);
  }
  if (a === "lang") {
    DB.glosLang = glosLang() === "en-GB" ? "en-US" : "en-GB";
    save();
  }
  if (!g) return renderBoard();
  if (a === "say") return glSpeak(g.rows[GL.order[GL.i]][0]);
  if (a === "rev") {
    GL.rev = !GL.rev;
    GL.show = false;
  }
  if (a === "mix") {
    GL.order = shuffle(GL.order.slice());
    GL.i = 0;
    GL.show = false;
  }
  if (a === "flip") GL.show = !GL.show;
  if (a === "next" && GL.i + 1 < g.rows.length) {
    GL.i++;
    GL.show = false;
  }
  if (a === "prev" && GL.i > 0) {
    GL.i--;
    GL.show = false;
  }
  renderBoard();
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-gl]");
  if (b && !b.disabled) glDo(b.dataset.gl, b);
});
WIDGETS.glos = { n: "🔤 Gloser", f: renderGlos };

/* ---------- 🕰️ tidslinje på tavlen ---------- */
const TL = { order: null, checked: false, years: false, sig: "" };
function tlReset() {
  const t = cls().tlCur;
  const n = t ? t.rows.length : 0;
  let o = shuffle([...Array(n).keys()]);
  // aldrig i rigtig rækkefølge fra start
  if (n > 2 && tlRight(o, t).every(Boolean)) o = o.reverse();
  TL.order = o;
  TL.checked = false;
  TL.years = false;
  TL.sig = t ? JSON.stringify(t.rows) : "";
}
function tlState() {
  const t = (cls().tlCur = curClean(cls().tlCur));
  if (!t) return null;
  if (!TL.order || TL.sig !== JSON.stringify(t.rows) || TL.order.length !== t.rows.length) tlReset();
  return t;
}
// en placering er rigtig, når kortets år passer med det år, der skal stå på den plads (samme år tæller som rigtigt)
function tlRight(order, t) {
  const sorted = order.map((i) => yearVal(t.rows[i][0])).sort((a, b) => a - b);
  return order.map((i, p) => yearVal(t.rows[i][0]) === sorted[p]);
}
function renderTl(el) {
  const t = tlState();
  if (!t) {
    const L = myLists("tl");
    el.innerHTML = `<div class="sh-empty"><div class="sh-big">🕰️</div><b>Ingen tidslinje på tavlen endnu</b>
      <div class="row center" style="gap:8px;flex-wrap:wrap"><button class="b primary big" data-tl="edit">✍️ Skriv begivenheder</button>${L.map((z) => `<button class="b soft" data-tl="list" data-id="${esc(z.id)}">${esc(z.n)} (${z.rows.length})</button>`).join("")}</div>
      <p class="muted small">Fra forløbet: tryk 🕰️ ved en lektion med linjer som “1789 = Den franske revolution”.</p></div>`;
    return;
  }
  const R = TL.checked ? tlRight(TL.order, t) : null;
  const nOk = R ? R.filter(Boolean).length : 0;
  el.innerHTML = `<div class="tl">
    <div class="gl-top"><span class="chip">🕰️ ${esc(t.n || "Tidslinje")} · ${t.rows.length} kort</span><span style="flex:1"></span>
      <button class="chip-btn ${TL.years ? "on" : ""}" data-tl="years" title="Vis årstallene på kortene">🔢 Årstal</button>
      <button class="chip-btn" data-tl="mix" title="Bland kortene igen">🔀 Bland</button>
      <button class="chip-btn" data-tl="key" title="Læg kortene i rigtig rækkefølge">✅ Facit</button>
      <button class="chip-btn" data-tl="edit" title="Ret eller vælg begivenheder">✏️</button></div>
    <div class="tl-axis"><span>Tidligst</span><span class="tl-arrow"></span><span>Senest</span></div>
    <ol class="tl-cards" data-tlbox>${TL.order
      .map(
        (i, p) =>
          `<li class="tl-c ${R ? (R[p] ? "ok" : "no") : ""}" data-tli="${i}" tabindex="0" aria-label="${esc(t.rows[i][1])}"><span class="tl-n">${p + 1}</span><span class="tl-t">${esc(t.rows[i][1])}</span>${
            TL.years || (R && R[p]) ? `<span class="tl-y">${esc(t.rows[i][0])}</span>` : ""
          }</li>`,
      )
      .join("")}</ol>
    <div class="row center gl-ctl"><button class="b fun big" data-tl="check">✔ Tjek</button>${
      R ? `<span class="tl-res" aria-live="polite">${nOk === t.rows.length ? "🎉 Alle kort ligger rigtigt!" : `${nOk} af ${t.rows.length} ligger rigtigt`}</span>` : `<span class="muted small">Træk kortene på plads – fra det tidligste til det seneste.</span>`
    }</div></div>`;
}
function tlDo(a, b) {
  if (a === "edit") return listBuilder("tl");
  if (a === "list") {
    const z = myList(b && b.dataset.id);
    return z && lsShow("tl", z);
  }
  const t = tlState();
  if (!t) return;
  if (a === "check") TL.checked = true;
  if (a === "years") TL.years = !TL.years;
  if (a === "mix") tlReset();
  if (a === "key") {
    TL.order = TL.order.slice().sort((x, y) => yearVal(t.rows[x][0]) - yearVal(t.rows[y][0]));
    TL.checked = true;
  }
  renderBoard();
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-tl]");
  if (b) tlDo(b.dataset.tl, b);
});
// træk et kort til en ny plads (mus, pen og finger)
let tlDrag = null;
document.addEventListener("pointerdown", (e) => {
  const c = e.target.closest(".tl-c");
  if (!c || (e.pointerType === "mouse" && e.button !== 0)) return;
  const box = c.closest("[data-tlbox]");
  e.preventDefault();
  c.setPointerCapture(e.pointerId);
  const r = c.getBoundingClientRect();
  tlDrag = { c, box, dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false, x0: e.clientX, y0: e.clientY };
});
document.addEventListener("pointermove", (e) => {
  if (!tlDrag) return;
  const D = tlDrag;
  if (!D.moved && Math.hypot(e.clientX - D.x0, e.clientY - D.y0) < 6) return;
  if (!D.moved) {
    D.moved = true;
    D.c.classList.add("drag");
  }
  D.c.style.transform = `translate(${e.clientX - D.x0}px, ${e.clientY - D.y0}px)`;
  // find kortet under fingeren og byt plads i listen
  const others = [...D.box.children].filter((x) => x !== D.c);
  let tgt = null;
  for (const o of others) {
    const r = o.getBoundingClientRect();
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) tgt = o;
  }
  if (tgt) {
    const r0 = D.c.getBoundingClientRect();
    const before = [...D.box.children].indexOf(tgt) < [...D.box.children].indexOf(D.c);
    D.box.insertBefore(D.c, before ? tgt : tgt.nextSibling);
    const r1 = D.c.getBoundingClientRect();
    // kortet bliver under fingeren, selv om det har fået en ny plads
    D.x0 += r1.left - r0.left;
    D.y0 += r1.top - r0.top;
    D.c.style.transform = `translate(${e.clientX - D.x0}px, ${e.clientY - D.y0}px)`;
  }
});
function tlDrop() {
  if (!tlDrag) return;
  const D = tlDrag;
  tlDrag = null;
  D.c.classList.remove("drag");
  D.c.style.transform = "";
  if (!D.moved) return;
  TL.order = [...D.box.children].map((x) => +x.dataset.tli);
  TL.checked = false;
  renderBoard();
}
document.addEventListener("pointerup", tlDrop);
document.addEventListener("pointercancel", tlDrop);
// tastatur: et kort med fokus flyttes med ← / →
document.addEventListener(
  "keydown",
  (e) => {
    const c = e.target.closest && e.target.closest(".tl-c");
    if (c && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      const p = TL.order.indexOf(+c.dataset.tli),
        q = p + (e.key === "ArrowLeft" ? -1 : 1);
      if (q < 0 || q >= TL.order.length) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const o = TL.order.slice();
      [o[p], o[q]] = [o[q], o[p]];
      TL.order = o;
      TL.checked = false;
      renderBoard();
      const n = ($("board").ownerDocument || document).querySelector(`.tl-c[data-tli="${c.dataset.tli}"]`);
      if (n) n.focus();
      return;
    }
    // gloser: ← / → bladrer, V vender kortet, U læser op
    if (!bdShow.includes("glos") || !cls().glosCur || typing(e.target) || $("modal").classList.contains("on")) return;
    if (!boardOpen() && !(typeof tvOn === "function" && tvOn() && e.view === tvWin)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const a = { ArrowRight: "next", ArrowLeft: "prev", v: "flip", V: "flip", u: "say", U: "say" }[e.key];
    if (!a) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    glDo(a);
  },
  true,
);
WIDGETS.tl = { n: "🕰️ Tidslinje", f: renderTl };
BD_KEYS.splice(BD_KEYS.length - 2, 0, ["← / → · V · U", "Gloser: forrige/næste kort · vis betydning · læs op"]);

/* ---------- knapper ved lektionerne i Forløb ---------- */
function itemFagBtns(it) {
  let h = "";
  const g = lsFromItem("glos", it).length,
    t = lsFromItem("tl", it).length;
  if (g) h += `<button class="chip-btn" data-ia="glos" title="Vis lektionens ${g} gloser som ordkort på tavlen">🔤 Gloser (${g})</button>`;
  if (t >= 2) h += `<button class="chip-btn" data-ia="tl" title="Vis lektionens ${t} begivenheder som tidslinje på tavlen">🕰️ Tidslinje (${t})</button>`;
  return h;
}
function itemFag(kind, c, it) {
  const rows = lsFromItem(kind, it);
  if (!rows.length) return;
  lsShow(kind, { n: (richPlain(it.title || "") || c.title || LS_KIND[kind].n).slice(0, 120), rows });
}

// data, der blev læst, før denne fil var indlæst, renses nu
(DB.classes || []).forEach((c) => normalizeClass(c));

