"use strict";
/* ================= 🎨 TAVLE-TEMA TIL FORLØBET (2.58) =================
   Et forløb kan få et tema, som KUN gælder tavlen (tavlevisning og tavlevindue).
   course.theme = { k: "western" | "space" | "medieval" | "neutral" }.
   Temaet følger det forløb, timen kommer fra: dagens program fra en lektion (day().src),
   ellers lektionen i skemaet lige nu – ellers Neutral. Temaets skrift bruges kun i overskrifter;
   panelerne beholder deres egen flade, så tekst, timer og navne er lige så læsbare som før.
   Ingen animationer. Udseendet står i css/bt.css (skrifterne ligger i filen og virker uden net). */

const BTEMA = {
  neutral: { i: "⬜", n: "Neutral", d: "Tavlen som altid" },
  western: { i: "🤠", n: "Western", d: "Fx Wild West" },
  space: { i: "🚀", n: "Rummet", d: "Fx sci-fi og rumfart" },
  medieval: { i: "🏰", n: "Middelalder og vikinger", s: "Middelalder", d: "Fx historie" },
};
let btPreview = null; // et forløbs id, mens læreren ser temaet på tavlen fra dialogen

const btKey = (c) => (c && c.theme && BTEMA[c.theme.k] && c.theme.k !== "neutral" ? c.theme.k : "");
function btCourse() {
  const c = cls();
  if (btPreview) {
    const p = c.courses.find((x) => x.id === btPreview);
    if (p) return p;
  }
  const src = day(today()).src;
  let co = src && c.courses.find((x) => x.id === src.cid);
  if (!co && typeof skemaNow === "function" && typeof skLessonFor === "function") {
    try {
      const { cur } = skemaNow();
      const L = cur ? skLessonFor(cur) : null;
      if (L && L.ci === DB.cur) co = L.c;
    } catch (e) {
      /* intet skema */
    }
  }
  return co || null;
}
function btApply() {
  const b = $("board");
  if (!b) return;
  const k = btKey(btCourse());
  if (k) b.dataset.bt = k;
  else delete b.dataset.bt;
}
function btModal(c) {
  const cur = (c.theme && BTEMA[c.theme.k] && c.theme.k) || "neutral";
  const m = openModal(
    `<h3>🎨 Tavle-tema – ${esc(c.title)}</h3>
    <p class="small muted">Gælder kun tavlen. Temaet kommer af sig selv, når en lektion fra forløbet startes, eller når skemaet viser holdet. Overskrifter får temaets skrift – resten er lige så læsbart som før.</p>
    <div class="bt-opts">${Object.entries(BTEMA)
      .map(([k, t]) => `<button class="bt-opt ${k === cur ? "on" : ""}" data-btk="${k}" aria-pressed="${k === cur}"><div class="bt-sw" data-bt="${k}"><span>${t.i} ${esc(t.s || t.n)}</span></div><b>${esc(t.n)}</b><small>${esc(t.d)}</small></button>`)
      .join("")}</div>
    <div class="row"><button class="b soft" data-btx="board">📺 Se det på tavlen</button><span class="sp"></span><button class="b primary" data-btx="ok">Færdig</button></div>`,
  );
  m.onclick = (e) => {
    const o = e.target.closest("[data-btk]");
    if (o) {
      checkpoint();
      c.theme = { k: o.dataset.btk };
      save();
      m.querySelectorAll("[data-btk]").forEach((x) => {
        x.classList.toggle("on", x === o);
        x.setAttribute("aria-pressed", x === o);
      });
      return;
    }
    const x = e.target.closest("[data-btx]");
    if (!x) return;
    closeModal();
    if (x.dataset.btx === "board") {
      btPreview = c.id;
      if (!bdShow.length) bdShow = ["timer", "prog"];
      openBoard();
    }
    if (curTab === "forloeb") renderCourse();
  };
}
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest('[data-fl="theme"]');
  if (!b) return;
  const d = b.closest("details");
  if (d) d.open = false;
  const c = course();
  if (c) btModal(c);
});
