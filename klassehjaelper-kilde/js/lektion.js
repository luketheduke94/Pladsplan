
/* ---------- Skemaet åbner dagens lektion (idé 3) og noter efter lektionen (idé 5) – 2.47 ----------
   day().src = { cid, iid }: lektionen (forløb + punkt), programmet blev hentet fra.
   Noter om lektionen gemmes i lektionens "📝 Noter" som "📝 dd/mm: tekst" – kun om lektionen, aldrig om elever. */

// forløb, der passer til et fag i skemaet i en klasse i den uge
function skCoursesFor(f, d, C = cls()) {
  const rx = SK_SUBJ[f] || new RegExp("^" + f.replace(/[^\wæøå]/gi, "") + "$", "i");
  const w = isoWeek(d).w;
  return C.courses.filter((c) => {
    const h = typeof holdOf === "function" ? holdOf(c) : null;
    return c.items.some((it) => inWeek(it, w)) && rx.test([h && h.name, c.fag, c.title].filter(Boolean).join(" "));
  });
}
// dagens lektion for en time i skemaet: { ci, c, its, it, list, key, w } eller null
function skLessonFor(l, d = new Date()) {
  const ci = skemaClassIdx(l.k);
  if (ci < 0) return null;
  const list = skCoursesFor(l.f, d, DB.classes[ci]);
  if (!list.length) return null;
  const key = l.k + "|" + l.f;
  const pick = mySkema().course[key];
  const c = list.find((x) => x.id === pick) || list[0];
  const w = isoWeek(d).w;
  const its = c.items.filter((it) => inWeek(it, w));
  return { ci, c, its, it: its[0], list, key, w };
}
const LN_DAYS = ["søndag", "mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag"];
// tilføjelsen til "Nu: …" i I timen
function skLessonHtml(cur) {
  const L = skLessonFor(cur);
  if (!L) return "";
  const empty = L.ci === DB.cur && !day(today()).program.length;
  return ` <span class="skn-les">· <a href="#" data-sklesson title="Åbn dagens lektion i forløbet">📚 ${esc(L.c.title)}, uge ${L.w} ${LN_DAYS[new Date().getDay()]}</a>${
    L.list.length > 1 ? `<button class="icon-btn xs" data-skcpick title="Vælg et andet forløb til ${esc(skLabel(cur))}" aria-label="Vælg forløb">▾</button>` : ""
  }${empty ? `<button class="chip-btn" data-skfetch title="Læg dagens lektion i Dagens program">📋 Hent lektionen</button>` : ""}</span>`;
}
function lessonOpen(cid, iid, ci) {
  if (ci !== undefined && ci !== DB.cur) switchClass(ci);
  flSel = cid;
  flEdit = false;
  showTab("forloeb");
  setTimeout(() => {
    const el = document.querySelector(`#flBody [data-it="${CSS.escape(iid || "")}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.add("it-hl");
    setTimeout(() => el.classList.remove("it-hl"), 3000);
  }, 80);
}
document.addEventListener("click", (e) => {
  const t = e.target.closest && e.target.closest("[data-sklesson],[data-skfetch],[data-skcpick]");
  if (!t) return;
  e.preventDefault();
  const { cur } = skemaNow();
  const L = cur && skLessonFor(cur);
  if (!L) return;
  if (t.matches("[data-sklesson]")) return lessonOpen(L.c.id, L.it && L.it.id, L.ci);
  if (t.matches("[data-skfetch]")) {
    courseToProgram(L.c, L.its, true);
    return skemaStrip();
  }
  const m = openModal(
    `<h3>Hvilket forløb hører til ${esc(skLabel(cur))}?</h3><p class="small muted" style="margin-top:-4px">Valget huskes for holdet.</p><div class="pick-list">${L.list
      .map((c) => `<button class="b ${c.id === L.c.id ? "primary" : "soft"}" data-skc="${esc(c.id)}">📚 ${esc(c.title)}</button>`)
      .join("")}</div>`,
    "small",
  );
  m.onclick = (ev) => {
    const b = ev.target.closest("[data-skc]");
    if (!b) return;
    mySkema().course[L.key] = b.dataset.skc;
    save();
    closeModal();
    skemaStrip();
  };
});

/* ---------- noter efter lektionen ---------- */
const lnDate = (k = today()) => {
  const [, m, d] = k.split("-");
  return `${+d}/${+m}`;
};
function lessonSrc(k = progKey()) {
  const s = day(k).src;
  if (!s || typeof s !== "object") return null;
  const c = cls().courses.find((x) => x.id === s.cid);
  const it = c && c.items.find((x) => x.id === s.iid);
  return it ? { c, it } : null;
}
// lektionerne i forløbet i rækkefølge (uge, så rækkefølgen i forløbet)
function lessonOrder(c) {
  return c.items
    .map((it, i) => [it, i])
    .sort((a, b) => (a[0].week || 99) - (b[0].week || 99) || a[1] - b[1])
    .map((x) => x[0]);
}
function lessonNext(c, it) {
  const L = lessonOrder(c);
  return L[L.indexOf(it) + 1] || null;
}
function lessonNoteOffer(msg) {
  toast(msg, "ok", 12000, { label: "📝 Skriv en note til lektionen", fn: lessonNoteModal });
}
function lessonNoteModal() {
  const k = today(),
    D = day(k),
    S = lessonSrc(k);
  const left = D.program.filter((p) => !p.done);
  const nx = S && lessonNext(S.c, S.it);
  const m = openModal(
    `<h3>📝 Note til lektionen</h3>
    <p class="small muted" style="margin-top:-4px">${S ? `Gemmes i <b>${esc(S.c.title)}</b> · ${esc(S.it.title || "lektionen")} under 📝 Noter.` : "Gemmes på dagen i Dagens program."} Noter om lektionen, ikke om enkelte elever.</p>
    <textarea id="lnText" rows="3" style="width:100%" maxlength="500" placeholder="Fx Nåede ikke kapitel 3 – start der"></textarea>
    ${
      left.length && nx
        ? `<div class="ln-left"><b class="small">Ikke nået:</b>${left.map((p, i) => `<label class="wf-o"><input type="checkbox" data-lnleft="${i}" checked> ${esc(p.t)}</label>`).join("")}<p class="small muted" style="margin:4px 0 0">➡ De afkrydsede punkter lægges i næste lektion (${esc(nx.title || "uge " + (nx.week || "?"))}).</p></div>`
        : ""
    }
    <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="b ghost" data-x="0">Annullér</button>${left.length && nx ? `<button class="b soft" data-x="2">➡ Tag med til næste gang</button>` : ""}<button class="b save" data-x="1">Gem</button></div>`,
    "small",
  );
  m.onclick = (e) => {
    const x = e.target.closest("[data-x]");
    if (!x) return;
    if (x.dataset.x === "0") return closeModal();
    const txt = $("lnText").value.trim().replace(/\s+/g, " ").slice(0, 500);
    const take = left.filter((p, i) => {
      const cb = m.querySelector(`[data-lnleft="${i}"]`);
      return cb && cb.checked;
    });
    if (!txt && !(x.dataset.x === "2" && take.length)) return $("lnText").focus();
    checkpoint();
    if (txt) {
      if (S) {
        S.it.notes = Array.isArray(S.it.notes) ? S.it.notes : [];
        S.it.notes.push(`📝 ${lnDate(k)}: ${txt}`);
      } else D.note = txt;
    }
    let moved = 0;
    if (x.dataset.x === "2" && nx && take.length) {
      nx.acts = Array.isArray(nx.acts) ? nx.acts : [];
      take.forEach((p) => {
        const line = p.t + (p.min ? ` (${p.min} min)` : "") + (p.d && p.d.length ? "\n" + p.d.map((y) => "  - " + y).join("\n") : "");
        nx.acts.push(line);
        moved++;
      });
    }
    save();
    closeModal();
    rerenderTimen();
    toast((txt ? "📝 Noten er gemt" : "") + (moved ? `${txt ? ", og " : "➡ "}${moved} ${moved === 1 ? "punkt er lagt" : "punkter er lagt"} i næste lektion` : "") + ".");
  };
}
// Den seneste note fra en tidligere lektion i samme forløb – vises øverst i programmet, når næste lektion er hentet
function lessonLastNote(k = progKey()) {
  const S = lessonSrc(k);
  if (!S) return null;
  const L = lessonOrder(S.c);
  const idx = L.indexOf(S.it);
  const mine = (it) => (Array.isArray(it.notes) ? it.notes : []).filter((n) => typeof n === "string" && /^📝 \d{1,2}\/\d{1,2}: /.test(n));
  // først noter i samme lektion fra en anden dag, så den forrige lektion
  const own = mine(S.it).filter((n) => !n.startsWith(`📝 ${lnDate(k)}: `));
  if (own.length) return { n: own.at(-1), it: S.it, c: S.c };
  const prev = idx > 0 ? L[idx - 1] : null;
  const m = prev ? mine(prev) : [];
  return m.length ? { n: m.at(-1), it: prev, c: S.c } : null;
}
function lessonNoteBox() {
  const D = day(progKey());
  if (D.noteHide) return "";
  const N = lessonLastNote();
  if (!N) return "";
  return `<div class="lnote-box" role="note"><span>📝</span><span><b>Sidst:</b> ${esc(N.n.replace(/^📝 /, ""))}</span><span class="sp"></span><button class="icon-btn xs" data-lnhide title="Luk noten" aria-label="Luk noten">✕</button></div>`;
}
document.addEventListener("click", (e) => {
  if (!(e.target.closest && e.target.closest("[data-lnhide]"))) return;
  day(progKey()).noteHide = true;
  save();
  rerenderTimen();
});

