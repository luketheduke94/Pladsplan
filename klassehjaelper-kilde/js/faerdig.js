"use strict";
/* ================= ✅ NÅR DU ER FÆRDIG (2.53) =================
   Ekstraopgaver til dem, der bliver hurtigt færdige, i tre niveauer: basis, middel og udfordring.
   cls().fdig = { b: [opgaver], m: [...], u: [...], at: "YYYY-MM-DD", src?: "lektionens navn" }.
   Kan hentes fra forløbet: en linje "Når du er færdig:" (eller "Ekstra:") i lektionen, med
   "- Basis: …", "- Middel: …", "- Udfordring: …" under (eller i samme linje, delt med ";").
   Opgaver uden niveau kommer under basis. Kun opgavetekst – ingen elevdata. */

const FD_LV = [
  ["b", "★", "Basis"],
  ["m", "★★", "Middel"],
  ["u", "★★★", "Udfordring"],
];
const FD_MAX = 20;
const FD_HEAD = /^(?:(?:når du er (?:hurtigt )?færdig|hurtigt færdig)\s*[?!.]?\s*(?:[:–-]|$)|(?:ekstraopgaver?|ekstra)\s*(?:[:–-]|$))\s*(.*)$/i;
const FD_LEVEL = /^(basis|let|middel|mellem|udfordring|svær)\s*[:–-]\s*(.+)$/i;
const FD_KEY = { basis: "b", let: "b", middel: "m", mellem: "m", udfordring: "u", svær: "u" };

function fdClean(x) {
  const o = x && typeof x === "object" && !Array.isArray(x) ? x : {};
  const out = {};
  FD_LV.forEach(([k]) => {
    out[k] = (Array.isArray(o[k]) ? o[k] : [])
      .filter((t) => typeof t === "string" && t.trim())
      .map((t) => t.trim().slice(0, 300))
      .slice(0, FD_MAX);
  });
  if (typeof o.at === "string" && /^\d{4}-\d\d-\d\d$/.test(o.at)) out.at = o.at;
  if (typeof o.src === "string" && o.src.trim()) out.src = o.src.trim().slice(0, 120);
  return out;
}
const fdState = () => fdClean(cls().fdig);
const fdCount = (f) => FD_LV.reduce((s, [k]) => s + f[k].length, 0);
const fdHas = () => fdCount(fdState()) > 0;

// opgaverne i en lektion: { b, m, u } (tomme lister, hvis lektionen ikke har nogen)
function fdFromItem(it) {
  const out = { b: [], m: [], u: [] };
  if (!it) return out;
  const lines = [...(it.acts || []), ...(it.notes || [])].flatMap((a) => String(a).split("\n"));
  let ctx = false;
  const add = (t) => {
    t = t.replace(/\*\*(.+?)\*\*/g, "$1").trim();
    if (!t) return;
    const m = t.match(FD_LEVEL);
    const k = m ? FD_KEY[m[1].toLowerCase()] : "b";
    const txt = (m ? m[2] : t).trim().slice(0, 300);
    if (txt && out[k].length < FD_MAX && !out[k].includes(txt)) out[k].push(txt);
  };
  lines.forEach((raw) => {
    const sub = /^\s*([-•*]|\d+[.)])\s+/.test(raw) && /^\s+|^\s*[-•*]/.test(raw);
    const l = raw.replace(/^\s*([-•*]|\d+[.)])\s+/, "").trim();
    const h = l.match(FD_HEAD);
    if (h) {
      ctx = true;
      h[1].split(/\s*;\s*/).forEach(add);
      return;
    }
    if (ctx && (sub || FD_LEVEL.test(l))) return add(l);
    ctx = false;
  });
  return out;
}
// lektioner med opgaver: først dagens lektion (fra programmet eller skemaet), så ugens lektioner
function fdLessons() {
  const c = cls(),
    out = [],
    seen = new Set();
  const push = (co, it) => {
    if (!co || !it || seen.has(it.id)) return;
    seen.add(it.id);
    const f = fdFromItem(it);
    if (fdCount(f)) out.push({ c: co, it, f });
  };
  const src = day(today()).src;
  if (src) {
    const co = c.courses.find((x) => x.id === src.cid);
    push(co, co && co.items.find((x) => x.id === src.iid));
  }
  try {
    const { cur } = typeof skemaNow === "function" ? skemaNow() : {};
    const L = cur && typeof skLessonFor === "function" ? skLessonFor(cur) : null;
    if (L && L.ci === DB.cur) L.its.forEach((it) => push(L.c, it));
  } catch (e) {
    /* intet skema */
  }
  const w = isoWeek().w;
  c.courses.forEach((co) => co.items.filter((it) => inWeek(it, w)).forEach((it) => push(co, it)));
  return out;
}
const fdSrcName = (co, it) => [co && co.title, it && richPlain(it.title || "")].filter(Boolean).join(" – ").slice(0, 120);
function fdUse(f, src) {
  checkpoint();
  cls().fdig = fdClean({ ...f, at: today(), src });
  save();
  fdRerender();
}

function fdCols(f, big) {
  return `<div class="fd ${big ? "big" : ""}">${FD_LV.filter(([k]) => f[k].length)
    .map(
      ([k, s, n]) => `<div class="fd-col fd-${k}"><div class="fd-lv"><span class="fd-st" aria-hidden="true">${s}</span> ${n}</div>
        <ul>${f[k].map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>`,
    )
    .join("")}</div>`;
}
function renderFdig(el, big) {
  const f = fdState(),
    n = fdCount(f);
  if (big) {
    el.innerHTML =
      (bdShow.length > 2 ? `<div class="gmod-src gmb-src">✅ Når du er færdig</div>` : `<h2 class="bd-h">✅ Når du er færdig</h2>`) +
      (n ? fdCols(f, true) : `<div class="sh-empty"><p class="empty-s">Ingen opgaver endnu.</p><button class="b primary big" data-fd="edit">✍️ Skriv opgaver</button></div>`);
    return;
  }
  const L = fdLessons();
  const head = modHead("fdig", `<button class="icon-btn sm" data-fd="edit" title="Skriv eller ret opgaverne" aria-label="Ret opgaver">✏️</button>`);
  if (!n) {
    el.innerHTML =
      head +
      `<p class="empty-s">Opgaver til dem, der bliver hurtigt færdige – i tre niveauer.</p>
      <div class="row">${L.length ? `<button class="b primary" data-fd="get">📥 Hent fra lektionen</button><button class="b soft" data-fd="edit">✍️ Skriv selv</button>` : `<button class="b primary" data-fd="edit">✍️ Skriv opgaver</button>`}</div>`;
    return;
  }
  // står der andre opgaver i dagens lektion end dem, der vises, kan de hentes med ét klik
  const newer = L.find((x) => JSON.stringify(FD_LV.map(([k]) => x.f[k])) !== JSON.stringify(FD_LV.map(([k]) => f[k])));
  const when = f.at && f.at !== today() ? ` · ${keyDate(f.at).getDate()}/${keyDate(f.at).getMonth() + 1}` : "";
  el.innerHTML =
    head +
    fdCols(f, false) +
    `<div class="row fd-foot"><span class="small muted">${f.src ? "📚 " + esc(f.src) : "Egne opgaver"}${when}</span><span class="sp"></span>
      ${newer && f.at !== today() ? `<button class="chip-btn" data-fd="get" title="${esc(fdSrcName(newer.c, newer.it))}">📥 Hent fra dagens lektion</button>` : ""}</div>`;
}
function fdRerender() {
  qa("#wFdig").forEach((x) => renderFdig(x, false));
  if (typeof boardOpen === "function" && boardOpen() && bdShow.includes("fdig")) renderBoard();
}

function fdModal(pre) {
  const f = pre ? fdClean(pre.f) : fdState();
  let src = pre ? pre.src : f.src || "";
  const L = fdLessons();
  const m = openModal(
    `<h3>✅ Når du er færdig – ${esc(cls().name)}</h3>
    <p class="small muted">Én opgave pr. linje. Tomme niveauer vises ikke.</p>
    <div class="fd-ed">${FD_LV.map(
      ([k, s, n]) => `<label class="fd-ed-c"><b><span aria-hidden="true">${s}</span> ${n}</b>
        <textarea id="fdT_${k}" rows="5" maxlength="4000" placeholder="${k === "b" ? "Fx Læs videre i din bog" : k === "m" ? "Fx Skriv 5 nye gloser i din glosebog" : "Fx Skriv et alternativ slut på historien"}">${esc(f[k].join("\n"))}</textarea></label>`,
    ).join("")}</div>
    ${L.length ? `<div class="row small" style="margin-top:8px"><span class="muted">Hent fra:</span>${L.slice(0, 4)
      .map((x, i) => `<button class="chip-btn" data-fdget="${i}">📥 ${esc(fdSrcName(x.c, x.it).slice(0, 50))}</button>`)
      .join("")}</div>` : ""}
    <div class="row"><button class="b" data-fdx="cancel">Annullér</button><button class="b soft" data-fdx="board">📺 Gem og vis på tavlen</button><button class="b primary" data-fdx="ok">Gem</button></div>`,
  );
  m.onclick = (e) => {
    const g = e.target.closest("[data-fdget]");
    if (g) {
      const x = L[+g.dataset.fdget];
      FD_LV.forEach(([k]) => ($("fdT_" + k).value = x.f[k].join("\n")));
      src = fdSrcName(x.c, x.it);
      return;
    }
    const b = e.target.closest("[data-fdx]");
    if (!b) return;
    if (b.dataset.fdx === "cancel") return closeModal();
    const nf = {};
    FD_LV.forEach(([k]) => (nf[k] = $("fdT_" + k).value.split("\n")));
    const same = FD_LV.every(([k]) => fdClean(nf)[k].join("\n") === fdState()[k].join("\n"));
    closeModal();
    fdUse(nf, same ? fdState().src : src || undefined);
    if (b.dataset.fdx === "board") openBoard("fdig");
    else toast("Opgaverne er gemt");
  };
}
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("[data-fd]");
  if (!b) return;
  if (b.dataset.fd === "edit") return fdModal();
  if (b.dataset.fd === "get") {
    const L = fdLessons();
    if (!L.length) return toast("Dagens lektion har ingen \"Når du er færdig\"-opgaver.", "warn");
    if (L.length > 1) return fdModal({ f: L[0].f, src: fdSrcName(L[0].c, L[0].it) });
    fdUse(L[0].f, fdSrcName(L[0].c, L[0].it));
    toast("Opgaverne er hentet fra " + fdSrcName(L[0].c, L[0].it));
  }
});
// i Forløb: lektionens ⋯ får "✅ Når du er færdig", når lektionen har opgaver
function itemFdBtn(it) {
  const n = fdCount(fdFromItem(it));
  return n ? `<button class="chip-btn" data-ia="fdig" title="Vis lektionens ${n} ekstraopgaver på tavlen">✅ Når du er færdig (${n})</button>` : "";
}
function itemFdig(c, it) {
  const f = fdFromItem(it);
  if (!fdCount(f)) return;
  fdUse(f, fdSrcName(c, it));
  openBoard("fdig");
}
WIDGETS.fdig = { n: "✅ Når du er færdig", f: renderFdig };
