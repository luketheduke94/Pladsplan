"use strict";
/* ================= 🎉 ÅRSHJUL MED NEDTÆLLING (2.53) =================
   Klassens begivenheder (lejrskole, emneuge, juleklip …) med dato. I timen og på tavlen vises
   "12 dage til lejrskole". Ferierne fra ferieplanen kan tælles med (slået til fra start).
   cls().events = [{ id, n (navn), d ("YYYY-MM-DD"), e? (slutdato) }], cls().evHol = false slår ferier fra.
   Kun navne på begivenheder – ingen elevdata. Begivenheder, der sluttede for over 30 dage siden, slettes. */

const EV_MAX = 60;
const EV_ICONS = [
  [/lejrskole|lejr|overnat/i, "🏕️"],
  [/jul|klip|lucia/i, "🎄"],
  [/fødselsdag|fødsel/i, "🎂"],
  [/emneuge|tema|projekt/i, "📚"],
  [/tur|udflugt|ekskursion|museum|bus/i, "🚌"],
  [/prøve|test|eksamen|terminsprøve/i, "📝"],
  [/motionsdag|idræt|sport|løb/i, "🏃"],
  [/fastelavn|teater|forestilling|skuespil/i, "🎭"],
  [/fest|bal|disko|cafe|café/i, "🎉"],
  [/forældre|skole-hjem|møde/i, "🤝"],
  [/sommer/i, "☀️"],
  [/ferie|fri\b/i, "🌴"],
  [/påske/i, "🐣"],
];
// navnet må selv starte med en emoji; ellers gættes en ud fra ordene
function evIcon(n) {
  const m = String(n || "").match(/^\p{Extended_Pictographic}️?/u);
  if (m) return "";
  for (const [rx, i] of EV_ICONS) if (rx.test(n)) return i;
  return "⭐";
}
const EV_DATE = /^\d{4}-\d\d-\d\d$/;
function eventsClean(L) {
  return (Array.isArray(L) ? L : [])
    .filter((x) => x && typeof x === "object" && typeof x.n === "string" && x.n.trim() && EV_DATE.test(x.d))
    .slice(0, EV_MAX)
    .map((x) => {
      const o = { id: typeof x.id === "string" && x.id.length < 40 ? x.id : uid(), n: x.n.trim().slice(0, 80), d: x.d };
      if (EV_DATE.test(x.e || "") && x.e > x.d) o.e = x.e;
      return o;
    });
}
// dage mellem i dag og en dato (heltal, kan være negativ)
const evDays = (k, from = today()) => Math.round((keyDate(k) - keyDate(from)) / 864e5);
// skoledage fra i morgen til og med dagen før (hverdage uden ferie)
function evSchoolDays(k) {
  const H = holDays();
  let n = 0;
  for (let d = keyDate(today()), end = keyDate(k); ; ) {
    d.setDate(d.getDate() + 1);
    if (d >= end) break;
    if (d.getDay() % 6 && !H.has(dkey(d))) n++;
  }
  return n;
}
// alle kommende (og igangværende) begivenheder, sorteret – med ferierne fra ferieplanen
function evUpcoming(c = cls()) {
  const t = today();
  const out = eventsClean(c.events).map((x) => ({ ...x, i: evIcon(x.n) }));
  if (c.evHol !== false)
    holCfg().list.forEach(([n, a, b]) => {
      // ferien begynder reelt den første hverdag med fri (som "🌴 … om N dage" i overskriften)
      let s = isoDate(a);
      while (!(s.getDay() % 6) && dkey(s) < b) s.setDate(s.getDate() + 1);
      out.push({ id: "hol:" + a, n, d: dkey(s), e: b > dkey(s) ? b : undefined, i: "🌴", hol: true });
    });
  return out
    .filter((x) => (x.hol ? x.d : x.e || x.d) >= t) // en ferie forsvinder, når den begynder
    .sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.hol ? 1 : -1));
}
// "12 dage til" / "I morgen" / "I dag" / "Dag 2 af 3"
function evWhen(x) {
  const n = evDays(x.d);
  if (n > 1) return { big: n, unit: "dage til", txt: `${n} dage til` };
  if (n === 1) return { big: "I morgen", txt: "I morgen:" };
  if (n === 0 || !x.e) return { big: "I dag", txt: "I dag:" };
  const all = evDays(x.e, x.d) + 1,
    k = -n + 1;
  return { big: `Dag ${k} af ${all}`, txt: `Dag ${k} af ${all}:` };
}
function evDateTxt(x) {
  const f = (k) => {
    const d = keyDate(k);
    return `${DAYS[d.getDay()].slice(0, 3)} ${d.getDate()}. ${MONTHS[d.getMonth()]}`;
  };
  return f(x.d) + (x.e ? " – " + f(x.e) : "");
}
const evName = (x) => (x.i ? x.i + " " : "") + x.n;

function renderAar(el, big) {
  const L = evUpcoming();
  if (!L.length) {
    el.innerHTML =
      (big ? "" : modHead("aar")) +
      `<div class="ev-empty"><p class="empty-s">Ingen begivenheder endnu – fx lejrskole, emneuge eller juleklip.</p>
        <button class="b primary" data-ev="edit">➕ Tilføj begivenhed</button></div>`;
    return;
  }
  const [a, ...rest] = L,
    w = evWhen(a),
    sd = typeof w.big === "number" && !a.hol ? evSchoolDays(a.d) : null;
  const first = `<div class="ev-first">
      <div class="ev-num">${esc(String(w.big))}${w.unit ? `<small>${w.unit}</small>` : ""}</div>
      <div class="ev-what"><b>${esc(evName(a))}</b>
        <span class="ev-date">${esc(evDateTxt(a))}${sd !== null && sd !== w.big ? ` · ${sd} ${sd === 1 ? "skoledag" : "skoledage"}` : ""}</span></div></div>`;
  const more = rest
    .slice(0, big ? (bdShow.length > 2 ? 2 : 4) : 3)
    .map((x) => `<li><span class="ev-n">${esc(evWhen(x).txt)}</span> ${esc(evName(x))} <span class="ev-date">${esc(evDateTxt(x))}</span></li>`)
    .join("");
  el.innerHTML =
    (big ? (bdShow.length > 2 ? "" : `<h2 class="bd-h">🎉 Det glæder vi os til</h2>`) : modHead("aar", `<button class="icon-btn sm" data-ev="edit" title="Ret klassens begivenheder" aria-label="Ret begivenheder">✏️</button>`)) +
    `<div class="ev ${big ? "big" : ""}">${first}${more ? `<ul class="ev-more">${more}</ul>` : ""}</div>`;
}

// dialogen: én linje pr. begivenhed med navn, dato og evt. slutdato
function evModal() {
  const c = cls();
  let rows = eventsClean(c.events)
    .filter((x) => (x.e || x.d) >= today())
    .sort((a, b) => (a.d < b.d ? -1 : 1));
  const old = eventsClean(c.events).filter((x) => (x.e || x.d) < today());
  if (!rows.length) rows = [{ id: uid(), n: "", d: "" }];
  const row = (x) => `<div class="ev-row" data-evid="${esc(x.id)}">
      <input type="text" class="ev-in-n" maxlength="80" placeholder="Fx Lejrskole" value="${esc(x.n)}" aria-label="Navn">
      <input type="date" class="ev-in-d" value="${esc(x.d)}" aria-label="Dato">
      <input type="date" class="ev-in-e" value="${esc(x.e || "")}" aria-label="Slutdato (valgfri)" title="Slutdato – kun hvis det varer flere dage">
      <button class="icon-btn sm" data-evdel title="Fjern" aria-label="Fjern">✕</button></div>`;
  const m = openModal(
    `<h3>🎉 Klassens årshjul – ${esc(c.name)}</h3>
    <p class="small muted">Navn og dato. Slutdato kun, hvis det varer flere dage (fx lejrskole). Tavlen viser "12 dage til …".</p>
    <div class="ev-head small muted"><span>Hvad</span><span>Dato</span><span>Til (valgfri)</span><span></span></div>
    <div id="evRows">${rows.map(row).join("")}</div>
    <div class="row" style="margin-top:8px"><button class="b ghost" data-evadd>➕ Én mere</button><span class="sp"></span>
      <label class="small"><input type="checkbox" id="evHol" ${c.evHol !== false ? "checked" : ""}> Tæl også ned til ferierne fra ferieplanen</label></div>
    <div class="row"><button class="b" data-evx="cancel">Annullér</button><button class="b primary" data-evx="ok">Gem</button></div>`,
  );
  m.onclick = (e) => {
    if (e.target.closest("[data-evadd]")) {
      $("evRows").insertAdjacentHTML("beforeend", row({ id: uid(), n: "", d: "" }));
      $("evRows").lastElementChild.querySelector(".ev-in-n").focus();
      return;
    }
    const d = e.target.closest("[data-evdel]");
    if (d) return d.closest(".ev-row").remove();
    const x = e.target.closest("[data-evx]");
    if (!x) return;
    if (x.dataset.evx === "cancel") return closeModal();
    const list = [...m.querySelectorAll(".ev-row")].map((r) => ({
      id: r.dataset.evid,
      n: r.querySelector(".ev-in-n").value,
      d: r.querySelector(".ev-in-d").value,
      e: r.querySelector(".ev-in-e").value,
    }));
    const half = list.filter((r) => r.n.trim() && !EV_DATE.test(r.d));
    if (half.length) return toast(`Skriv en dato ved "${half[0].n.trim().slice(0, 30)}"`, "warn");
    checkpoint();
    c.events = eventsClean([...old, ...list]);
    c.evHol = $("evHol").checked;
    save();
    closeModal();
    evRerender();
    toast("Årshjulet er gemt");
  };
}
function evRerender() {
  qa("#wAar").forEach((x) => renderAar(x, false));
  if (typeof boardOpen === "function" && boardOpen() && bdShow.includes("aar")) renderBoard();
}
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest('[data-ev="edit"]');
  if (b) evModal();
});
WIDGETS.aar = { n: "🎉 Årshjul", f: renderAar };
// datoen skifter ved midnat – modulet tegnes igen, når siden vises igen
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && $("wAar")) renderAar($("wAar"), false);
});
