
"use strict";
/* Fravær i dag – ét sted for hele klassen.
   Fraværet gemmes pr. dag (cls().days[dato].absent), så det nulstilles af sig selv næste dag.
   Det bruges i Pladser (midlertidige makkere), Grupper, Makkere, Hvem tager ordet, Ugens dukse og på tavlen. */

// Dagens fraværende i den valgte klasse (kun elever, der stadig står på listen)
function absentToday() {
  const S = cls().students;
  return (day().absent || []).filter((n) => S.includes(n));
}
const isAbsent = (n) => absentToday().includes(n);
function setAbsent(list) {
  day().absent = [...new Set(list)];
  save();
  absentChanged();
}
function toggleAbsent(n) {
  const a = absentToday();
  setAbsent(a.includes(n) ? a.filter((x) => x !== n) : [...a, n]);
}
// Alt, der viser elever, tegnes igen
function absentChanged() {
  renderAbsentBtn();
  if (typeof ppAbsentSync === "function") ppAbsentSync();
  RENDER[curTab] && RENDER[curTab]();
  if (typeof boardOpen === "function" && (boardOpen() || (typeof tvOn === "function" && tvOn()))) renderBoard();
}
function renderAbsentBtn() {
  const b = $("btnAbsent");
  if (!b) return;
  const a = absentToday();
  b.classList.toggle("has", a.length > 0);
  b.hidden = !cls().students.length;
  b.innerHTML = a.length
    ? `<span class="ab-i">🚪</span><span class="ab-t"><b>${a.length} fraværende i dag</b><small>${esc(a.join(", "))}</small></span>`
    : `<span class="ab-i">🚪</span><span class="ab-t"><b>Fravær i dag</b><small>Alle er her</small></span>`;
  b.title = a.length ? "Fraværende i dag: " + a.join(", ") : "Markér elever, der ikke er her i dag";
}
function absentModal() {
  const S = cls().students;
  if (!S.length) return toast("Skriv elevernes navne under Elever først.", "warn");
  const paint = () => {
    const a = absentToday();
    m.querySelector(".ab-grid").innerHTML = S.map(
      (n) => `<button class="ab-n ${a.includes(n) ? "on" : ""}" data-abn="${esc(n)}" aria-pressed="${a.includes(n)}">${a.includes(n) ? "🚪 " : ""}${esc(n)}</button>`,
    ).join("");
    m.querySelector(".ab-sum").textContent = a.length
      ? `${a.length} fraværende · ${S.length - a.length} til stede`
      : `Alle ${S.length} er her`;
  };
  const m = openModal(
    `<h2 style="margin-top:0">🚪 Fravær i dag</h2>
    <p class="small muted" style="margin-top:-6px">Tryk på de elever, der ikke er her i dag. Det gælder i hele Klassehjælper – Pladser, Grupper, Makkere, Hvem tager ordet og tavlen – og nulstilles af sig selv i morgen.</p>
    <div class="ab-grid"></div>
    <div class="row" style="margin-top:12px"><span class="ab-sum small muted"></span><span class="sp"></span>
      <button class="b ghost" data-ab="clear">↺ Alle er her</button><button class="b save" data-ab="close">✓ Færdig</button></div>`,
    "wide",
  );
  paint();
  m.onclick = (e) => {
    const n = e.target.closest("[data-abn]");
    if (n) {
      toggleAbsent(n.dataset.abn);
      return paint();
    }
    const b = e.target.closest("[data-ab]");
    if (!b) return;
    if (b.dataset.ab === "clear") {
      setAbsent([]);
      return paint();
    }
    closeModal();
  };
}
$("btnAbsent").onclick = absentModal;
// Står programmet åbent hen over midnat, skal knappen vise den nye dag
let absDay = today();
setInterval(() => {
  if (today() !== absDay) {
    absDay = today();
    absentChanged();
  }
}, 60000);
// "Ret fravær" kan stå mange steder (Grupper, Makkere, Pladser, Hvem tager ordet)
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-absedit]")) absentModal();
});
// Knappen skal kunne ses fra start
renderAbsentBtn();
// …og opdateres, når elevlisten ændres
if (typeof renderNames === "function") {
  const _renderNames = renderNames;
  // eslint-disable-next-line no-func-assign -- med vilje: fravær-knappen opdateres sammen med elevlisten
  renderNames = function () {
    const r = _renderNames.apply(this, arguments);
    renderAbsentBtn();
    return r;
  };
}

