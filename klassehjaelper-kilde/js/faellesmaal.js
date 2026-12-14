
"use strict";
/* Fælles Mål-mærker: hver lektion/uge i et forløb kan mærkes med fagets kompetenceområder,
   og man kan se, hvad der er dækket. Kompetenceområderne er fra Fælles Mål 2019, som stadig
   gælder (de nye fagplaner afløser dem fra skoleåret 2027/28). Et hold kan få sin egen liste. */

const FM_AREAS = {
  Dansk: ["Læsning", "Fremstilling", "Fortolkning", "Kommunikation"],
  Matematik: ["Matematiske kompetencer", "Tal og algebra", "Geometri og måling", "Statistik og sandsynlighed"],
  Engelsk: ["Mundtlig kommunikation", "Skriftlig kommunikation", "Kultur og samfund"],
  Tysk: ["Mundtlig kommunikation", "Skriftlig kommunikation", "Kultur og samfund"],
  Fransk: ["Mundtlig kommunikation", "Skriftlig kommunikation", "Kultur og samfund"],
  Historie: ["Kronologi og sammenhæng", "Kildearbejde", "Historiebrug"],
  Kristendomskundskab: ["Livsfilosofi og etik", "Bibelske fortællinger", "Kristendom", "Ikke-kristne religioner og andre livsopfattelser"],
  Samfundsfag: ["Politik", "Økonomi", "Sociale og kulturelle forhold", "Samfundsfaglige metoder"],
  "Natur/teknologi": ["Undersøgelse", "Modellering", "Perspektivering", "Kommunikation"],
  Biologi: ["Undersøgelse", "Modellering", "Perspektivering", "Kommunikation"],
  "Fysik/kemi": ["Undersøgelse", "Modellering", "Perspektivering", "Kommunikation"],
  Geografi: ["Undersøgelse", "Modellering", "Perspektivering", "Kommunikation"],
  Idræt: ["Alsidig idrætsudøvelse", "Idrætskultur og relationer", "Krop, træning og trivsel"],
  Billedkunst: ["Billedfremstilling", "Billedanalyse", "Billedkommunikation"],
  Musik: ["Musikudøvelse", "Musikalsk skaben", "Musikforståelse"],
  "Håndværk og design": ["Håndværk – forarbejdning", "Håndværk – materialer", "Design"],
  Madkundskab: ["Mad og sundhed", "Fødevarebevidsthed", "Madlavning", "Måltid og madkultur"],
};
// holdnavn → fag ("Engelsk 6", "ENG", "Kristendom", "N/T" …)
const FM_SUBJ = [
  [/kristendom|religion|\bkrist\b|\bkr\b/i, "Kristendomskundskab"],
  [/samfund|\bsam\b/i, "Samfundsfag"],
  [/historie|\bhis\b|\bhi\b/i, "Historie"],
  [/engelsk|english|\beng?\b/i, "Engelsk"],
  [/tysk|german|\bty\b/i, "Tysk"],
  [/fransk|french|\bfr\b/i, "Fransk"],
  [/natur\s*\/?\s*tek|\bn\/?t\b|natek/i, "Natur/teknologi"],
  [/biologi|\bbio\b/i, "Biologi"],
  [/fysik|kemi|\bfy\b/i, "Fysik/kemi"],
  [/geografi|\bgeo\b/i, "Geografi"],
  [/matematik|\bmat\b|\bma\b/i, "Matematik"],
  [/idræt|\bidr\b/i, "Idræt"],
  [/billedkunst|\bbil\b/i, "Billedkunst"],
  [/musik|\bmu\b/i, "Musik"],
  [/håndværk|sløjd|\bh&d\b|\bhd\b/i, "Håndværk og design"],
  [/madkundskab|hjemkundskab|\bmad\b/i, "Madkundskab"],
  [/dansk|\bda\b/i, "Dansk"],
];
function fmSubject(name) {
  const n = String(name || "");
  const hit = FM_SUBJ.find(([rx]) => rx.test(n));
  return hit ? hit[1] : null;
}
// Kompetenceområderne for et forløb: holdets egen liste, ellers fagets, ellers fra forløbets titel.
function fmAreasFor(c) {
  const h = c && holdOf(c);
  if (h && h.fm && h.fm.length) return h.fm.slice();
  const s = fmSubjectFor(c);
  return s ? FM_AREAS[s].slice() : [];
}
// faget: holdets navn, ellers "Fag:" fra planen, ellers forløbets titel
function fmSubjectFor(c) {
  const h = c && holdOf(c);
  return fmSubject(h ? h.name : "") || fmSubject(c && c.fag) || fmSubject(c && c.title);
}
const fmNorm = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/[–—-]/g, " ")
    .replace(/[^\p{L}\d ]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
// "mundtlig" → "Mundtlig kommunikation", "kildekritik" → "Kildearbejde"; ukendte beholdes som skrevet
const FM_ALIAS = {
  kildekritik: "Kildearbejde",
  kilder: "Kildearbejde",
  kronologi: "Kronologi og sammenhæng",
  sammenhæng: "Kronologi og sammenhæng",
  historiebevidsthed: "Historiebrug",
  etik: "Livsfilosofi og etik",
  livsfilosofi: "Livsfilosofi og etik",
  bibel: "Bibelske fortællinger",
  bibelen: "Bibelske fortællinger",
  "andre religioner": "Ikke-kristne religioner og andre livsopfattelser",
  "ikke kristne religioner": "Ikke-kristne religioner og andre livsopfattelser",
  religioner: "Ikke-kristne religioner og andre livsopfattelser",
  mundtlig: "Mundtlig kommunikation",
  tale: "Mundtlig kommunikation",
  lytning: "Mundtlig kommunikation",
  skriftlig: "Skriftlig kommunikation",
  skrivning: "Skriftlig kommunikation",
  kultur: "Kultur og samfund",
  metode: "Samfundsfaglige metoder",
  metoder: "Samfundsfaglige metoder",
  sociale: "Sociale og kulturelle forhold",
};
function fmCanon(txt, areas) {
  const t = fmNorm(txt);
  if (!t) return "";
  const A = areas || [];
  let hit = A.find((a) => fmNorm(a) === t);
  if (!hit) hit = A.find((a) => fmNorm(a).startsWith(t) || t.startsWith(fmNorm(a)));
  if (!hit && FM_ALIAS[t] && (!A.length || A.includes(FM_ALIAS[t]))) hit = FM_ALIAS[t];
  if (!hit) hit = A.find((a) => fmNorm(a).split(" ")[0] === t.split(" ")[0] && t.length >= 4);
  return hit || String(txt).trim().replace(/^./, (x) => x.toUpperCase());
}
function fmSplit(v) {
  return String(v || "")
    .split(/[,;\n·•]|\s+og\s+(?=[A-ZÆØÅ])/)
    .map((x) => x.replace(/^[\s\-–*]+|[\s.]+$/g, ""))
    .filter((x) => x && x.length <= 60 && !/^\[.*\]$/.test(x));
}
// Mærkerne lægges på plads, når et forløb indlæses: "FM: …" i en celle og kolonnen "Fælles Mål".
function fmTidyCourse(c) {
  const A = fmAreasFor(c);
  const canon = (arr) => [...new Set((arr || []).map((x) => fmCanon(x, A)).filter(Boolean))];
  c.items.forEach((it) => (it.fm = canon(it.fm)));
  c.fm = canon(c.fm);
}
// alle mærker i forløbet: { område: [uger] }
function fmCoverage(c) {
  const out = {};
  (c.fm || []).forEach((a) => (out[a] = out[a] || { weeks: new Set(), items: 0, whole: true }));
  c.items.forEach((it) =>
    (it.fm || []).forEach((a) => {
      const o = (out[a] = out[a] || { weeks: new Set(), items: 0 });
      o.items++;
      if (it.week) o.weeks.add(it.week);
    }),
  );
  return out;
}
function fmChips(list, cls2 = "") {
  return (list || []).map((a) => `<span class="fm-chip ${cls2}" title="Fælles Mål: ${esc(a)}">🎯 ${esc(a)}</span>`).join("");
}
// kort over dækningen i ét forløb
function fmCourseCard(c) {
  const A = fmAreasFor(c);
  const cov = fmCoverage(c);
  const names = [...new Set([...A, ...Object.keys(cov)])];
  if (!names.length) return "";
  const tagged = c.items.filter((it) => it.fm && it.fm.length).length;
  const subj = fmSubjectFor(c);
  const max = Math.max(1, ...names.map((a) => (cov[a] ? cov[a].items : 0)));
  const rows = names
    .map((a) => {
      const o = cov[a];
      const n = o ? o.items : 0;
      const ws = o ? [...o.weeks].sort((x, y) => weekOrder(x) - weekOrder(y)) : [];
      const st = !o ? "none" : "ok";
      return `<div class="fm-row ${st}"><span class="fm-name">${esc(a)}${A.includes(a) ? "" : ' <small class="muted">(eget)</small>'}</span>
        <span class="fm-bar"><i style="width:${o ? Math.max(8, (n / max) * 100) : 0}%"></i></span>
        <span class="fm-n">${o ? (o.whole && !n ? "hele forløbet" : `${n} ${n === 1 ? "punkt" : "punkter"}${ws.length ? ` · uge ${ws.slice(0, 6).join(", ")}${ws.length > 6 ? " …" : ""}` : ""}`) : "ikke dækket endnu"}</span></div>`;
    })
    .join("");
  const missing = A.filter((a) => !cov[a]);
  return `<details class="card fm-card" ${flEdit || tagged ? "open" : ""}><summary><h3>🎯 Fælles Mål${subj ? ` <small class="muted">– ${esc(subj)}</small>` : ""}</h3><span class="small muted">${tagged} af ${c.items.length} punkter er mærket${missing.length && A.length ? ` · ${missing.length} ${missing.length === 1 ? "område mangler" : "områder mangler"}` : A.length ? " · alle områder er med 🎉" : ""}</span></summary>
    <div class="fm-rows">${rows}</div>
    <p class="small muted" style="margin:8px 0 0">Mærk et punkt under <b>✏️ Redigér</b> på punktet, eller skriv <b>FM: Kildearbejde</b> i planen. ${A.length ? "" : "Vælg et hold/fag for forløbet for at få fagets kompetenceområder."}</p></details>`;
}
// felt i "Redigér punkt"
function fmEditHtml(it, c) {
  const A = fmAreasFor(c);
  const cur = it.fm || [];
  const extra = cur.filter((a) => !A.includes(a));
  return `<div class="field fm-edit"><span>🎯 Fælles Mål – kompetenceområder${fmSubjectFor(c) ? ` i ${esc(fmSubjectFor(c))}` : ""}</span>
    ${A.length ? `<div class="fm-picks">${A.map((a) => `<label class="fm-pick"><input type="checkbox" data-fm="${esc(a)}" ${cur.includes(a) ? "checked" : ""}><span>${esc(a)}</span></label>`).join("")}</div>` : `<p class="small muted" style="margin:2px 0 8px">Forløbet har intet fag, så skriv selv områderne. Giv forløbet et hold (fx Engelsk), så kommer fagets kompetenceområder frem.</p>`}
    <input type="text" id="eFmOther" value="${esc(extra.join(", "))}" placeholder="${A.length ? "Andet (adskilt med komma)" : "fx Kildearbejde, Historiebrug"}" style="width:100%;margin-top:8px"></div>`;
}
function fmEditRead(m, c) {
  const A = fmAreasFor(c);
  const picked = [...m.querySelectorAll("[data-fm]:checked")].map((x) => x.dataset.fm);
  const other = fmSplit($("eFmOther").value).map((x) => fmCanon(x, A));
  return [...new Set([...picked, ...other])];
}
// overblik over et helt hold (alle forløb og årsplaner)
function fmOverviewModal() {
  const C = cls();
  const groups = holds().length
    ? holds().map((h) => [h, C.courses.filter((c) => c.hold === h.id)])
    : [[null, C.courses]];
  const none = C.courses.filter((c) => !holdOf(c));
  if (holds().length && none.length) groups.push([null, none]);
  let h = `<h2 style="margin-top:0">🎯 Fælles Mål – hvad er dækket?</h2><p class="small muted" style="margin-top:-6px">Optalt fra mærkerne på punkterne i alle forløb. Kompetenceområderne er fra Fælles Mål 2019, som gælder indtil de nye fagplaner (fra 2027/28).</p>`;
  let any = false;
  groups.forEach(([hd, cs]) => {
    if (!cs.length) return;
    const A = [...new Set(cs.flatMap(fmAreasFor))];
    const per = {};
    cs.forEach((c) => {
      const cov = fmCoverage(c);
      Object.entries(cov).forEach(([a, o]) => {
        const p = (per[a] = per[a] || { n: 0, courses: [] });
        p.n += o.items || 0;
        p.courses.push(c.title);
      });
    });
    const names = [...new Set([...A, ...Object.keys(per)])];
    if (!names.length) return;
    any = true;
    h += `<h3 class="hold-h" style="--hc:${hd ? hd.color : "#9aa0b4"}"><i></i>${hd ? esc(hd.name) : "Uden hold"}${(() => {
      const ss = [...new Set(cs.map(fmSubjectFor).filter(Boolean))];
      return ss.length && !(hd && ss.length === 1 && hd.name === ss[0]) ? ` <small class="muted">(${ss.map(esc).join(", ")})</small>` : "";
    })()}</h3>
      <table class="list fm-table"><tr><th>Kompetenceområde</th><th>Punkter</th><th>Forløb</th></tr>${names
        .map((a) => {
          const p = per[a];
          return `<tr class="${p ? "" : "fm-miss"}"><td>${esc(a)}</td><td>${p ? p.n || "hele forløbet" : "–"}</td><td class="small">${p ? [...new Set(p.courses)].map(esc).join(", ") : '<span class="fm-gap">Ikke dækket endnu</span>'}</td></tr>`;
        })
        .join("")}</table>`;
  });
  if (!any)
    h += `<p class="help">Ingen forløb er mærket endnu. Åbn et forløb, klik <b>✏️ Redigér</b> på et punkt, og sæt flueben ved kompetenceområderne – eller skriv <b>FM: Kildearbejde</b> i planen, før du indlæser den.</p>`;
  h += `<div class="row" style="justify-content:flex-end;margin-top:12px"><button class="b primary" data-x="close">Luk</button></div>`;
  const m = openModal(h, "wide");
  m.onclick = (e) => e.target.closest("[data-x=close]") && closeModal();
}

