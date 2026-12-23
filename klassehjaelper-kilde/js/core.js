
"use strict";
/* Klassehjælper – fælles kode: data, klasser, elever, navigation og små hjælpere. */

// JSON fra filer og lager: nøgler, der kan ændre JavaScripts egne objekter (__proto__ m.fl.), fjernes
const BAD_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const safeParse = (txt) => JSON.parse(txt, (k, v) => (BAD_KEYS.has(k) ? undefined : v));
// Elevnavne bruges som nøgler i tællinger – navne som "__proto__" eller "toString" kan ikke bruges
const isReservedName = (n) => typeof n !== "string" || n in Object.prototype || BAD_KEYS.has(n);
// Kopi af et importeret objekt med kun egne, ufarlige nøgler – bruges før Object.assign,
// så "__proto__" o.l. aldrig kan sætte en prototype (ekstra sikring oven på safeParse)
const ownObj = (o) => {
  const r = {};
  if (!o || typeof o !== "object" || Array.isArray(o)) return r;
  for (const k of Object.keys(o)) if (!BAD_KEYS.has(k)) r[k] = o[k];
  return r;
};
// elementer findes i hovedvinduet – og i tavlevinduet, når det er åbent (se tavlevindue.js)
const $ = (id) => document.getElementById(id) || (window.__tvDoc ? window.__tvDoc.getElementById(id) : null);
// querySelectorAll i begge vinduer
const qa = (sel) => [...document.querySelectorAll(sel), ...(window.__tvDoc ? window.__tvDoc.querySelectorAll(sel) : [])];
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
// Filer over 25 MB afvises, før de læses: en meget stor (eller ondsindet) fil kan ellers få siden til at gå i stå
const MAX_FILE_MB = 25;
function fileTooBig(f) {
  if (f && f.size > MAX_FILE_MB * 1024 * 1024) {
    alert(
      `Filen “${f.name}” er for stor (${Math.round(f.size / 1048576)} MB). Klassehjælper læser kun filer op til ${MAX_FILE_MB} MB.`,
    );
    return true;
  }
  return false;
}
document.addEventListener(
  "change",
  (e) => {
    const t = e.target;
    if (t && t.type === "file" && [...(t.files || [])].some(fileTooBig)) {
      e.stopImmediatePropagation();
      t.value = "";
    }
  },
  true,
);
// Billeder, Klassehjælper selv har gemt, er altid "data:image/…;base64,…" – alt andet afvises
const safeImg = (u) =>
  /^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(String(u || "")) ? u : "";
// Kun almindelige web-adresser må blive til links. "javascript:", "data:" o.l. i en delt fil
// eller et nyhedsfeed kunne ellers køre kode, når man klikker.
const safeUrl = (u) => {
  u = String(u || "").trim();
  return /^https?:\/\/[^\s"'<>]+$/i.test(u) ? esc(u) : "#";
};
const uid = () => Math.random().toString(36).slice(2, 10);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const shuffle = (a) => {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const pairKey = (a, b) => (a < b ? a + "|" + b : b + "|" + a);

const CFG = Object.assign(
  {
    storeKey: "klassehjaelper_v1",
    startWithExample: true,
    className: "Eksempelklasse",
    students: [],
  },
  window.KLASSE_CONFIG || {},
);

/* ---------- datoer og uger ---------- */
const pad2 = (n) => String(n).padStart(2, "0");
const dkey = (d = new Date()) =>
  d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
const today = () => dkey();
const MONTHS = ["jan", "feb", "mar", "apr", "maj", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
const MONTHS_LONG = [
  "januar",
  "februar",
  "marts",
  "april",
  "maj",
  "juni",
  "juli",
  "august",
  "september",
  "oktober",
  "november",
  "december",
];
const DAYS = ["søndag", "mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag"];
function isoWeek(d = new Date()) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return { w: Math.ceil(((t - y0) / 864e5 + 1) / 7), y: t.getUTCFullYear() };
}
function mondayOf(w, y) {
  const j4 = new Date(Date.UTC(y, 0, 4));
  const m = new Date(j4);
  m.setUTCDate(j4.getUTCDate() - ((j4.getUTCDay() || 7) - 1) + (w - 1) * 7);
  return new Date(m.getUTCFullYear(), m.getUTCMonth(), m.getUTCDate());
}
// Skoleåret går fra uge 31 til uge 30. En uge >= 31 hører til efteråret.
function schoolYearStart(d = new Date()) {
  const { w, y } = isoWeek(d);
  return w >= 31 ? y : y - 1;
}
function weekYear(w, base = schoolYearStart()) {
  return w >= 31 ? base : base + 1;
}
function weekRange(w, base) {
  const m = mondayOf(w, weekYear(w, base));
  const f = new Date(m);
  f.setDate(m.getDate() + 4);
  return m.getMonth() === f.getMonth()
    ? `${m.getDate()}.–${f.getDate()}. ${MONTHS[f.getMonth()]}`
    : `${m.getDate()}. ${MONTHS[m.getMonth()]} – ${f.getDate()}. ${MONTHS[f.getMonth()]}`;
}
// Uge-nummer i skoleårets rækkefølge (uge 31 = 0), så uge 47 kommer før uge 2.
const weekOrder = (w) => (w >= 31 ? w - 31 : w + 22);
const longDate = (d = new Date()) =>
  DAYS[d.getDay()].replace(/^./, (c) => c.toUpperCase()) +
  " " +
  d.getDate() +
  ". " +
  MONTHS_LONG[d.getMonth()] +
  " · uge " +
  isoWeek(d).w;

/* ---------- data ---------- */
const DEFAULT_ROLES = [
  { i: "🎤", n: "Ordstyrer" },
  { i: "✍️", n: "Skriver" },
  { i: "⏱️", n: "Tidtager" },
  { i: "📦", n: "Materialer" },
];
function newClass(name, students) {
  return normalizeClass({ id: uid(), name, students: students || [] });
}
function normalizeClass(c) {
  c.id = c.id || uid();
  // farver fra en delt fil må kun være farvekoder (de sættes ind i siden som stil)
  (c.courses || []).forEach((co) => {
    if (!/^#[0-9a-f]{3,8}$/i.test(String(co.color || ""))) co.color = "#3d8bff";
  });
  c.students = (Array.isArray(c.students) ? c.students : []).map(String).filter((n) => n && !isReservedName(n));
  c.avoid = c.avoid || [];
  c.together = c.together || [];
  // fælles regler med Pladser (2.37): kun kendte værdier
  c.ruleShare = c.ruleShare === true;
  const rs = ownObj(c.ruleScope);
  c.ruleScope = {};
  for (const k of Object.keys(rs)) if (rs[k] === "grupper" || rs[k] === "pladser") c.ruleScope[k] = rs[k];
  // gloselister og tidslinjer (2.44)
  if (typeof listsClean === "function") {
    if (c.lister !== undefined) c.lister = listsClean(c.lister);
    if (c.glosCur !== undefined) c.glosCur = curClean(c.glosCur);
    if (c.tlCur !== undefined) c.tlCur = curClean(c.tlCur);
  }
  // gloser på lektionerne (2.44): altid en liste
  (c.courses || []).forEach((co) => {
    [co.about, ...(co.items || [])].forEach((it) => {
      if (it && typeof it === "object" && !Array.isArray(it.glos)) it.glos = [];
    });
  });
  // tænkeskema på tavlen (2.43), også gemt på lektioner
  if (typeof thClean === "function")
    (c.courses || []).forEach((co) =>
      (co.items || []).forEach((it) => {
        if (it && it.think !== undefined) {
          const t = thClean(it.think);
          if (t) it.think = t;
          else delete it.think;
        }
      }),
    );
  if (c.think !== undefined && typeof thClean === "function") c.think = thClean(c.think);
  // årshjul og "Når du er færdig" (2.53)
  if (c.events !== undefined && typeof eventsClean === "function") c.events = eventsClean(c.events);
  if (c.evHol !== undefined) c.evHol = c.evHol !== false;
  if (c.fdig !== undefined && typeof fdClean === "function") c.fdig = fdClean(c.fdig);
  // egne quizzer (2.42)
  if (c.quizzes !== undefined) c.quizzes = typeof quizzesClean === "function" ? quizzesClean(c.quizzes) : Array.isArray(c.quizzes) ? c.quizzes : [];
  c.ruleSnap = Array.isArray(c.ruleSnap) ? c.ruleSnap.filter((k) => typeof k === "string" && k.length < 220) : [];
  c.groups = Object.assign(
    {
      mode: "size",
      val: 4,
      roles: DEFAULT_ROLES.map((r) => ({ ...r })),
      sets: null,
      round: 0,
      hist: {},
      saved: [],
      showRoles: true,
    },
    ownObj(c.groups),
  );
  // fastlås i Grupper (2.46.0) er taget ud igen (2.46.1): gamle låse slettes
  delete c.groups.lock;
  c.pairs = Object.assign({ hist: {}, cur: null, round: 0, skipAbsent: true }, ownObj(c.pairs));
  // Ros er taget ud af Klassehjælper: gamle ros-data slettes
  delete c.praise;
  // Klasselærer-fanen (klassemøde og elevsamtaler) er taget ud: gamle data slettes
  delete c.kl;
  c.days = c.days || {};
  c.courses = c.courses || [];
  c.holds = c.holds || []; // fag/hold i klassen, fx "Engelsk", "Dansk – hold 2"
  c.templates = c.templates || [];
  return c;
}
let DB;
/* ---------- version og "Hvad er nyt" ---------- */
const KH_VERSION = "2.62.0";
const KH_NEWS = [
  [
    "2.62.0",
    "december 2026",
    [
      "🪓 Tre nye tavle-temaer: Vikingetid (stormfuldt hav, langskib og runesten), 🏺 Oldtiden (pyramider, tempel og palme) og 🌍 Nutid og globalt (globus, by og vindmøller). Middelalder hedder nu bare Middelalder.",
    ],
  ],
  [
    "2.61.0",
    "december 2026",
    [
      "🎄 To nye tavle-temaer: Jul (grøn nat med sne, rød bjælke, grantræer og gaver) og 🌿 Natur (himmel og eng, træer og blomster).",
      "🎨 Eget tema: vælg et baggrundsbillede, to farver og en overskriftsskrift i forløbets ⋯ → Tavle-tema. Er farverne lyse, gør Klassehjælper selv teksten mørk, så den kan læses.",
    ],
  ],
  [
    "2.60.0",
    "december 2026",
    [
      "🗂 Biblioteket i Forløb er ryddet op: det viser først ti kategorier (fx Opstart og brainstorm, Skriveøvelser, Tale og samarbejde), og ens aktiviteter fra flere forløb står som én med \"varianter\". Kun dit fag som standard – \"Alle fag\" viser resten. Flyt en aktivitet til en anden kategori i klodsens ⋯.",
      "➕ Ny aktivitet: vælg først kategori, så typen.",
      "🎨 Tavle-temaerne er meget tydeligere: ramme om tavlen, farvet bjælke, paneler med kant og en silhuet (ørken, planet, borg) samt temaets farve på knapperne.",
      "📺 Knaprækken øverst på tavlen flugter nu, og den bliver ikke længere klemt i bunden af bjælken.",
    ],
  ],
  [
    "2.59.0",
    "december 2026",
    [
      "📷 Lokale fra et foto: i Pladser → Lokale kan du lægge et foto eller en plantegning af klasselokalet bag gitteret og tegne bordene oven på. Justér gennemsigtighed, størrelse, placering og drejning, og lås billedet, når det passer. Brug et billede uden elever – det vises kun, mens du tegner lokalet.",
    ],
  ],
  [
    "2.58.0",
    "december 2026",
    [
      "🖼️ Tavle-tema til forløbet: under ⋯ i et forløb kan tavlen få temaet Western, Rummet eller Middelalder og vikinger. Temaet kommer af sig selv, når en lektion fra forløbet startes, eller skemaet viser holdet. Kun overskrifterne får temaets skrift – resten er lige så læsbart som før.",
    ],
  ],
  [
    "2.57.0",
    "december 2026",
    [
      "🎬 Video og lyd: et YouTube-link eller en fil fra computeren (mp4, mp3 …) i et programpunkt eller en klods afspilles stort på tavlen med ▶. Skriv fx \"2:10–5:30\", så starter og stopper klippet selv. Pause, spol 10 s og lydstyrke på tavlen, og \"↩ Tilbage til aktiviteten\" bagefter.",
      "\"🎬 Video/lyd\" findes under Dagens program og som ny klods i Forløb. Filer under 50 MB gemmes i browseren, så de virker uden net.",
    ],
  ],
  [
    "2.56.0",
    "december 2026",
    [
      "🤝 Gruppe-makkere: under ⋯ i Grupper sættes grupperne sammen to og to – fx til feedback eller fremlæggelse for hinanden. Grupperne ændres ikke. \"Bland igen\" giver nye makkere (helst nogle, de ikke havde sidst), og 📺 viser dem på tavlen. Ved et ulige antal er tre grupper sammen.",
    ],
  ],
  [
    "2.55.0",
    "december 2026",
    [
      "🧩 Matrixgrupper: under ⋯ i Grupper laver Klassehjælper nye grupper med én fra hver af de nuværende grupper (stamgrupper). Skift mellem 👥 Stamgrupper og 🧩 Matrixgrupper, og vis dem på tavlen – tallet ved navnet viser stamgruppen. Fraværende er ikke med, og \"må ikke være sammen\" overholdes så vidt muligt.",
    ],
  ],
  [
    "2.54.0",
    "december 2026",
    [
      "🧱 Klodser i Forløb: lektionernes aktiviteter står nu som klodser med type, minutter og \"45 af 60 min\". Flyt dem med træk og slip eller ⋯, også til en anden dag.",
      "🧱 Bibliotek: alle aktiviteter fra alle dine forløb og klasser – også quizzer, gloser, tidslinjer, tænkeskemaer og CL-strukturer – samlet ét sted. Søg, filtrér, og træk dem ind i en lektion (det, der hører til, kopieres med).",
      "➕ Ny klods, ✏️ Ret, ⧉ Kopiér og 🧱 Gem i biblioteket på hver klods. ▶ Start lektion lægger dagens lektion i Dagens program.",
      "📺 Tavlen har nu \"Næste: … ▶\", der afslutter punktet og starter det næste.",
    ],
  ],
  [
    "2.53.0",
    "december 2026",
    [
      "🎉 Årshjul: nyt modul i I timen og på tavlen, der tæller ned til klassens begivenheder (fx \"12 dage til lejrskole\") – og til ferierne fra ferieplanen.",
      "✅ Når du er færdig: nyt modul med ekstraopgaver i tre niveauer (basis, middel, udfordring). Skriv dem selv, eller hent dem fra lektionen i Forløb (en linje \"Når du er færdig:\" med \"- Basis: …\", \"- Middel: …\" og \"- Udfordring: …\" under).",
      "Begge moduler slås til under \"Vælg moduler\" i I timen.",
    ],
  ],
  [
    "2.52.0",
    "december 2026",
    [
      "Programpunkter som \"Læs kap. 2 (20 min)\" får nu også deres minutter, selvom der er et punktum i teksten.",
      "Nye grupper ved et programpunkt (👥 ▶) laves også kun af dem, der er her i dag.",
      "Kan Klassehjælper ikke gemme i flere minutter, får du en tydelig besked med en knap til en sikkerhedskopi.",
      "Oprydning bag kulisserne: kode og udseende fra fjernede funktioner er slettet, og skærmlæsere får en bedre overskriftsrækkefølge.",
    ],
  ],
  [
    "2.51.0",
    "december 2026",
    [
      "🔀 Nye grupper laver kun grupper af dem, der er her i dag. Fraværende elever står under grupperne, og de kan sættes ind med \"Ret automatisk\", når de er tilbage.",
      "Det samme gælder nye grupper til et forløb.",
    ],
  ],
  [
    "2.50.0",
    "december 2026",
    [
      "Grupper er ryddet op: én række med 🔀 Nye grupper, 📺 Vis for klassen og 💾 Gem. Resten ligger under ⋯.",
      "Runder er fjernet fra grupperne. Rollerne bliver, hvor de er, til du laver nye grupper.",
    ],
  ],
  [
    "2.49.0",
    "december 2026",
    [
      "Ensartet udseende: faste afstande, færre skriftstørrelser og samme hjørner overalt.",
      "Tre slags knapper: fyldt for hovedhandlingen, hvid med kant for de andre og tekstknapper. Gem og Vis på tavlen har nu fanens farve.",
      "Faste farver: grøn betyder gemt eller i orden, gul betyder pas på, og rød betyder slet eller fejl.",
    ],
  ],
  [
    "2.48.0",
    "december 2026",
    [
      "Ens dialoger: Slet står altid til venstre, Annullér og den vigtigste knap til højre.",
      "Forløb: ved hver lektion står kun 📋 Til … og ✏️ Redigér. Grupper, CL, quiz, tænkeskema, gloser og tidslinje ligger i lektionens ⋯.",
      "Én emoji pr. ting: 🗓️ skema, 🕰️ tidslinje, 📆 årsoverblik, 📅 uger.",
      "Tablet og telefon: alle knapper er mindst 40 × 40 px, og Dagens program giver teksten hele linjen på en smal skærm.",
    ],
  ],
  [
    "2.47.0",
    "december 2026",
    [
      "📋 Dagens program: hvert punkt kan få en arbejdsform – 👤 individuelt, 👥 par eller 👪 grupper. Appen foreslår den ud fra teksten, og ▶ viser makkerne eller grupperne på tavlen sammen med timeren.",
      "▶ ved et punkt fra en lektion med en quiz starter netop den quiz. Et punkt med \"Brain break\" starter en brain break med dens egen tid. \"↩ Tilbage til aktiviteten\" viser tavlen, som den var før. ➕ Brain break ligger i programmets ⋯.",
      "🗓️ \"Nu: …\" i I timen viser dagens lektion i forløbet – klik for at åbne den, eller tryk 📋 Hent lektionen.",
      "📝 Når dagens sidste punkt er krydset af, kan du skrive en kort note til lektionen. Den vises øverst, når du henter næste lektion. Punkter, I ikke nåede, kan tages med til næste gang.",
      "👥 Nyt modul i I timen: Grupper – de grupper, der gælder nu. Slå det til under Vælg moduler.",
    ],
  ],
  [
    "2.46.1",
    "december 2026",
    ["👥 Grupper: låsen fra 2.46.0 er taget ud igen, så Grupper ser ud som før."],
  ],
  [
    "2.45.1",
    "december 2026",
    [
      "🪑 Pladser: borde, der står på langs (fx i siderne af en hestesko), har nu samme størrelse pr. elev som alle andre borde.",
      "De flugter med bordene i samme række – som de gør, når du tegner dem i Lokale.",
    ],
  ],
  [
    "2.45.0",
    "december 2026",
    [
      "🪑 Pladser: navnene på lodrette borde (fx i en hestesko) ligger ikke længere ind over stolene – de står på bordet og går ud mod gangen.",
      "🔢 Pladser → Lokale → “🔢 Numre”: klik på pladserne i den rækkefølge, de skal have numre – fx hele vejen rundt i hesteskoen. “⇅ Vend numrene” vender rækkefølgen, og “Automatisk” går tilbage.",
      "Under ⚙️ Indstillinger kan du også vælge, om nr. 1 sidder ved tavlen eller længst fra den. Eleverne bliver siddende, når numrene skifter, og faste pladser følger med.",
    ],
  ],
  [
    "2.44.2",
    "december 2026",
    ["🛠 Rettet: i store klasser med mange grupper kunne datafilen ikke åbnes (“roleSeen har en ugyldig nøgle”). Filen åbnes nu igen uden tab, og fejlen kan ikke opstå igen."],
  ],
  [
    "2.44.1",
    "december 2026",
    ["👥 Grupper på tavlen: lange navne og “Gruppe 10” stikker ikke længere ud af kortene, når der er mange små grupper. Skriften tilpasser sig kortets bredde, og rollerne kommer under navnet i smalle kort."],
  ],
  [
    "2.44.0",
    "december 2026",
    [
      "🔤 Gloser: ordkort på tavlen med “Vis betydning”, bland og dansk/engelsk først. Fra Forløb (🔤 ved lektionen), fra en ny Gloser-kolonne i skabelonen eller skrevet direkte. Kan også blive til en quiz.",
      "🔊 Udtale: ordet læses op med computerens engelske stemme – britisk eller amerikansk. Virker uden internet.",
      "📅 Tidslinje: begivenheder med årstal som kort på tavlen. Træk dem på plads, og tryk Tjek (grøn = rigtigt).",
      "📆 Årsoverblik over alle forløb i skoleåret, 📤 Del et forløb med en kollega (uden elevdata) og 📝 Gem et forløb som Word i skabelonen.",
      "🪧 Bordkort: navneskilte til bordene ud fra denne uges pladsplan – fire pr. A4, til at folde.",
    ],
  ],
  [
    "2.43.0",
    "december 2026",
    [
      "✏️ Tegn på tavlen: pen eller finger oven på det, der vises – 4 farver, 2 tykkelser, viskelæder, fortryd og ryd alt. Tegningen forsvinder, når tavlen viser noget andet. Genvej: D.",
      "🔦 Lyskegle: resten af tavlen mørklægges, og lyset følger musen – musehjulet ændrer størrelsen (L). 🪟 Afdæk: et gardin, der trækkes ned linje for linje med ↓ (G).",
      "🖼️ Billede/tekst på tavlen: vælg et billede, skriv en tekst eller tryk Ctrl+V. Gemmes ikke.",
      "🧩 Tænkeskemaer på tavlen: Venn-diagram, T-skema, før/under/efter, KWL, fiskeben og tankekort. Skriv direkte i felterne, udskriv tomt som elevark, og gem skemaet på en lektion i Forløb.",
      "Dialoger kan nu ses, når tavlen er i fuld skærm.",
    ],
  ],
  [
    "2.42.0",
    "december 2026",
    [
      "🧠 Quizbygger: lav dine egne quizzer – skriv “Spørgsmål = rigtigt svar | forkert | forkert”, ét pr. linje. Uden forkerte svar bliver det et åbent spørgsmål (godt til gloser).",
      "Vælg quizzen i Quiz-modulet og spil den på tavlen ét spørgsmål ad gangen med “Vis svaret” – også med holdpoint og en slutskærm med vinderen.",
      "Hent spørgsmål fra et forløb (linjer som “spaceship = rumskib”) eller tryk 🧠 Quiz ved en lektion. Quizzen kan også udskrives som elevark med facit.",
    ],
  ],
  [
    "2.41.0",
    "december 2026",
    [
      "📷 Mit skema kan nu læse skemaerne direkte fra skærmbilleder: tryk “🖼️ Vælg billeder” eller Ctrl+V. Klassehjælper finder dage, tider, fag og initialer selv – billederne bliver på din computer.",
      "⚠ Timer, der var svære at læse, markeres, så du kan rette dem i teksten.",
      "🌐 Første gang hentes tekstgenkendelsen (ca. 6 MB) fra internettet – derefter virker det uden net.",
    ],
  ],
  [
    "2.40.1",
    "december 2026",
    [
      "🐞 Rettet: “👥 Lav grupper” fra en lektion i Forløb gav en fejl, når klassen ikke selv havde grupper – og tavlen kunne vise klassens grupper i stedet for forløbets. Nu vises altid forløbets grupper.",
    ],
  ],
  [
    "2.40.0",
    "december 2026",
    [
      "🤝 CL-strukturer med timer: Møde på midten, Ordet rundt, Tænk-par-del, Mix-par-del, Quiz og byt og Par på tid. Tavlen viser opgaven, trinet, nedtællingen og hvem der taler – og skifter selv trin, når tiden er gået.",
      "👥 Vælg klassens grupper, forløbets faste grupper, makkere, sidemakkere fra pladsplanen eller nye grupper. Fraværende tages ud, og hvem der er person 1 skifter fra gang til gang.",
      "🗺️ Står der fx “Møde på midten” i en lektion, får den en 🤝-knap, og strukturen og opgaven kan gemmes på lektionen. ▶ ved et punkt i Dagens program starter strukturen direkte.",
    ],
  ],
  [
    "2.39.0",
    "december 2026",
    [
      "📅 Mit skema: sæt klassernes skemaer ind (én linje pr. time) og læs skolens blokkalender ind fra Excel. Klassehjælper finder selv dine timer ud fra dine initialer – også BLOK i de uger, hvor du har den.",
      "🕐 I timen viser “Nu” og “Næste”, og Klassehjælper kan skifte klasse efter skemaet fra 5 minutter før timen. Den skifter aldrig midt i noget (timer, tavle, en dialog eller mens du skriver) – så spørger den i stedet. Du kan altid fortryde.",
      "📋 Dagens program → ⋯ → “Hent fra mit skema”: dagens timer i klassen med tid og indholdet fra forløbsplanen. Vikarsedlen viser dagens timer.",
      "🗓️ Du finder Mit skema i Skema-modulet og under ⋯ i Dagens program.",
    ],
  ],
  [
    "2.38.0",
    "december 2026",
    [
      "📊 Gruppehistorik (Grupper → ⋯, og 📊 Historik under Makkere): et skema over, hvor mange gange eleverne har været i gruppe eller makkere sammen. Klik på en elev for at se, hvem eleven har været mest sammen med – og hvem aldrig.",
      "ℹ️ Hvorfor? ved grupperne: hvor mange par der er nye, hvilke regler der er overholdt, hvem der er fraværende, og hvordan grupperne bliver lavet.",
      "📋 Indsat tekst i Forløb: “- …” under “1. …” bliver nu som underpunkt i samme punkt – også i Dagens program.",
    ],
  ],
  [
    "2.37.2",
    "december 2026",
    [
      "📋 Fra Forløb til Dagens program: underpunkter bliver under deres punkt. “Opstart (5 min): …” bliver til punktet Opstart med 5 minutter og beskrivelsen med lille skrift nedenunder – også på tavlen og vikarsedlen.",
      "✂️ Lange celler deles ikke længere efter forkortelser som “inkl.”, “fx.” og “ca.”.",
    ],
  ],
  [
    "2.37.1",
    "december 2026",
    [
      "⏱️ Dagens program: skriv tiden i feltet “min” ved siden af det nye punkt. Tiden på et punkt kan rettes ved at klikke på den (eller på ＋ tid).",
    ],
  ],
  [
    "2.37.0",
    "december 2026",
    [
      "🔗 Fælles regler: “Må ikke / skal være sammen” kan være én liste for både Grupper og Pladser. Ved hver regel vælger du, om den gælder begge steder, kun grupper eller kun pladser.",
      "🪑 Grupper fra pladsplanen (dem ved samme bord) og 🪑 Sidemakkere som makkere.",
      "▶ Programmet på tavlen styrer timen: tryk ▶ ved et punkt, så starter timeren, og tavlen viser det, punktet skal bruge (fx Gruppearbejde → grupper, Stillelæsning → arbejdsro). Når tiden er gået, krydses punktet af.",
      "🎤 Hvem fremlægger? Træk en gruppe – alle grupper kommer op, før nogen kommer igen.",
      "🔳 Links i forløbene kan vises som QR-kode på tavlen med ét tryk.",
      "📇 Elevkort: plads, gruppe, makker, duks og fravær samlet ét sted (tryk på et navn under Elever → Overblik).",
      "🔍 Søg i hele Klassehjælper med Ctrl+F eller 🔍. Tryk Ctrl+F igen for browserens egen søgning.",
      "🚪 Tryk på et navn på tavlen for at melde eleven fraværende i dag. 🧹 Dagens dukse står på velkomstskærmen.",
    ],
  ],
  [
    "2.36.0",
    "december 2026",
    [
      "🥚 Endnu et par overraskelser er gemt rundt omkring – nogle af dem dukker først op på helt bestemte dage …",
    ],
  ],
  [
    "2.35.0",
    "december 2026",
    [
      "🥚 Der er gemt en håndfuld små overraskelser rundt omkring i Klassehjælper. Kan du finde dem? (De kan slås fra under ⚙️ → ✨.)",
    ],
  ],
  [
    "2.34.0",
    "december 2026",
    [
      "⏳ Timeren kan nu se ud som et timeglas, en raket der flyver mod månen, eller et lys der brænder ned (⚙️ → ✨). Ringen er stadig standard.",
      "🎧 Nyt modul: Arbejdsro – rolig regn, bølger eller brun støj under stillearbejde. Lydene laves i filen, og de kan spille af sig selv, mens timeren kører.",
    ],
  ],
  [
    "2.33.0",
    "december 2026",
    [
      "✨ Nyt under ⚙️ → ✨ Lyd, udseende og sjov – alt er slået fra, indtil du selv slår det til:",
      "🔔 Vælg timerens lyd (klokke, gongong, fuglefløjt, blød ding), lydstyrke og 🤫 Stille time, der slår alle lyde fra.",
      "🎨 Årstid på tavlen (sne, blomster, sol eller blade), ikon og farve for hver klasse, og læsevenlig skrift på tavlen.",
      "👋 Velkomstskærm om morgenen med dato, vejr og dagens program.",
      "🎡 Lykkehjul eller kort, der vendes, når nogen trækkes – og 🎊 konfetti, når timeren er færdig eller der laves nye grupper.",
    ],
  ],
  [
    "2.32.2",
    "december 2026",
    [
      "⏱ Rettet: timeren kunne stå stille i tavlevinduet på den anden skærm, hvis Klassehjælpers eget vindue var minimeret eller dækket. Nu holder tavlevinduet selv timeren, uret og støjmåleren i gang.",
    ],
  ],
  [
    "2.32.1",
    "december 2026",
    [
      "🪑 Pladser → Lokale: du kan nu også fjerne en række eller kolonne med − (til højre for rækken og under kolonnen). Fortryd giver den tilbage.",
    ],
  ],
  [
    "2.32.0",
    "december 2026",
    [
      "🔀 Grupper: står en elev alene, fordi resten af gruppen er fraværende, kan du trykke \"Genfordel fraværende\". Eleven kommer med i en anden gruppe – kun i dag. De faste grupper ændres ikke.",
      "🔳 Nyt modul: QR-kode. Indsæt et link (Forms, Classroom, Padlet …), og vis det som en stor QR-kode på tavlen. Laves i filen – intet sendes ud.",
      "🟡 Timeren kan pulsere gult de sidste 30 sekunder (\"Puls\" under timeren).",
      "👆 På smartboard og tablet kan håndtagene til at flytte og ændre størrelse på moduler nu ses.",
      "🐞 Fejllog under ⚙️: går noget galt, noteres det her i browseren, så du kan sende det med en fejlmelding.",
    ],
  ],
  [
    "2.31.0",
    "december 2026",
    [
      "📺 Smartboardet går ikke i dvale, mens tavlen er åben (også i tavlevinduet).",
      "♿ Bedre for skærmlæsere og tastatur: fanerne kan skiftes med piletasterne, og støjmåleren læses op.",
      "👓 Den grå hjælpetekst er lidt mørkere og lettere at læse.",
      "🌀 Er computeren sat til at reducere bevægelse, slås animationer fra – også i Pladser.",
    ],
  ],
  [
    "2.30.0",
    "december 2026",
    [
      "🔒 En sikkerhedskopi kan nu få en kode (mindst 4 tegn), når du downloader den. Så kan den ikke åbnes uden koden – den er krypteret med AES-256. Glemmer du koden, kan kopien ikke åbnes.",
      "📂 Kopier med kode åbnes som altid under 📁 Fil – Klassehjælper beder om koden. Kopier uden kode virker som før.",
    ],
  ],
  [
    "2.29.0",
    "december 2026",
    [
      "🛡️ Mere robust indlæsning af sikkerhedskopier og datafiler: hele indholdet tjekkes felt for felt, og nye data prøvevises i alle faner, før de gemmes. Kan de ikke vises, er alt som før.",
      "🔢 Dataene har nu deres eget versionsnummer, så fremtidige ændringer kan opgradere dine data sikkert. Der gemmes en kopi fra før en opgradering, og data fra en nyere Klassehjælper overskrives aldrig.",
      "🧹 Grupperoller tælles nu pr. dag og slettes efter 60 dage som resten af historikken.",
      "🪟 Åbner du Klassehjælper i to vinduer, gemmer kun det første – det andet siger tydeligt, at intet gemmes dér. Så kan ændringer ikke overskrive hinanden.",
      "💾 Kan noget ikke gemmes, vises en fast advarsel, og Klassehjælper prøver selv igen.",
    ],
  ],
  [
    "2.28.0",
    "december 2026",
    [
      "🧱 Pladser kører nu helt adskilt fra resten af Klassehjælper (en lukket ramme): Pladsplanlæggeren kan ikke selv nå Klassehjælpers data eller browserens lager, og al kontakt går gennem en kontrolleret forbindelse. Du skal ikke gøre noget – alt virker som før.",
    ],
  ],
  [
    "2.27.0",
    "december 2026",
    [
      "🛡️ Sikker indlæsning af sikkerhedskopier: hele filen tjekkes først, og en ugyldig fil afvises med en forklaring, uden at noget ændres. Før en indlæsning gemmes en kopi af dine nuværende data – fortryd under 📁 Fil → Avanceret → ↶ Fortryd indlæsningen.",
      "🔒 Privatlivsteksterne er gjort mere præcise: elevoplysninger sendes ikke til nogen, men moduler som nyheder og vejr henter data udefra (det afslører IP-adressen og, for vejret, byen). Nye råd om diskkryptering og om, hvor kopier må ligge.",
      "🧹 Fjerner eller omdøber du en elev, rettes navnet også i grupper, gemte grupper, makkere, regler, fravær, dukse og forløbenes grupper.",
      "💾 En ændring lige før du lukker vinduet går ikke tabt, og påmindelsen om at gemme en kopi har fået sin knap igen.",
      "🛡️ Strammere sikkerhed (CSP): kun Klassehjælpers egne scripts kan køre – godkendt med en fingeraftryk-kode (sha256) hver for sig.",
      "♿ Beskeder læses op af skærmlæsere, og der er en tydelig fokusramme, når du bruger tastaturet.",
    ],
  ],
  [
    "2.26.0",
    "december 2026",
    [
      "🖥️ Tavlevindue: åbn tavlen i et ekstra vindue, som du lægger på smartboardet, og styr den herfra, mens du arbejder videre på din egen skærm. Tryk ⛶ på et modul, \"Send til tavlen\", \"Vis for klassen\" i Grupper eller \"Vis denne uges pladsplan på tavlen\" i Pladser – eller træk et modul hen på feltet \"📺 Til tavlen\", så kommer det op ved siden af det, der allerede er der (op til fire). Kan Edge se dine skærme, lægger vinduet sig selv på smartboardet.",
      "💾 Dine data gemmes nu i browserens database (IndexedDB) i stedet for localStorage – der er plads til langt mere end de ca. 5 MB, fx mange billeder af skemaer og dukseplaner. Dine data flyttes automatisk første gang. Under 🔒 Privatliv kan du se, hvor meget de fylder.",
    ],
  ],
  [
    "2.25.0",
    "december 2026",
    [
      "⌨️ Genveje på tavlen: Mellemrum starter/pauser timeren, N vælger næste (elev, brain break eller grupperunde), R nulstiller timeren, ↑/↓ giver et minut mere/mindre, 1–9 sætter minutter, + og − ændrer tekststørrelsen, K er projektor-kontrast, F er fuld skærm. Tryk ? (eller ⌨️) for at se dem alle.",
      "🔄 \"Ny time\" i I timen: ny runde i Hvem tager ordet, fluebenene i Dagens program fjernes, og timeren nulstilles – med ét klik. Kan fortrydes, og historikken til fair trækning bliver.",
      "⎋ Esc lukker altid det øverste først: dialog, så menu, så tavlen. Dialoger får fokus, og Tab bliver i dialogen.",
      "📰 Nyhederne fra DR og BBC hentes nu fra Klassehjælpers egen GitHub-side i stedet for gennem fremmede mellemled. Egne RSS-adresser kan derfor ikke længere vælges.",
      "♿ Knapper med kun et ikon har fået navne til skærmlæsere.",
    ],
  ],
  [
    "2.24.0",
    "december 2026",
    ["🎄 Brain break er en bevægelsesjulekalender i december: der kommer en ny låge hver dag, og man kan kun få dagens og de tidligere låger. Dagens låge vises først. Nye låger tilføjes med ➕ Egen → \"Julekalender, låge\"."],
  ],
  [
    "2.24.0",
    "december 2026",
    ["💃 Brain break i december: ud over julekalenderens låger kan man nu få julesange som Just Dance (fx All I Want for Christmas, Jingle Bells og Feliz Navidad). Vælg 🎄 Alle, 🤸 Julekalender eller 💃 Julesange øverst i modulet."],
  ],
  [
    "2.23.1",
    "december 2026",
    ["🪑 Lange navne stikker ikke længere ud over pladsen: navne med bindestreg eller mellemrum (fx Maria-Louise) står på to linjer, og andre lange navne bliver lidt mindre."],
  ],
  [
    "2.23.0",
    "december 2026",
    ["🪑 Pladser → Uger og plan: skriv de uger, hvor eleverne skal have nye pladser (fx 5, 18, 22). De sidder så sammen indtil næste uge på listen. Tomt felt = nye pladser hver uge."],
  ],
  [
    "2.22.2",
    "december 2026",
    ["🪑 Pladser → Regler: man kan nu igen vælge elev i \"Placering af enkelte elever\" og \"Skal sidde sammen\" med musen."],
  ],
  [
    "2.22.1",
    "december 2026",
    [
      "🪟 Appen har fået en almindelig, lys titellinje, så knapperne til at minimere og lukke ikke længere ligger oven i siden.",
    ],
  ],
  [
    "2.22.0",
    "december 2026",
    [
      "🧭 Fanen Klasselærer (klassemøde og elevsamtaler) er taget ud af Klassehjælper. De gemte klassemøder og elevsamtaler er slettet.",
      "🖥️ På lave skærme (fx appen i fuld skærm) kan fanerne i menuen rulles, så Fortryd, ⚙️ og Fil altid kan ses nederst. \"Installér som app\" vises ikke længere inde i appen.",
    ],
  ],
  [
    "2.21.0",
    "december 2026",
    [
      "🧩 I timen kan du nu lægge modulerne præcis, hvor du vil: tag fat i overskriften og træk modulet hen i en hvilken som helst kolonne – fx Word of the day ved siden af Ugens dukse. De andre moduler glider til side, mens du trækker, og placeringen bliver husket. Fortryd virker også.",
    ],
  ],
  [
    "2.20.0",
    "december 2026",
    [
      "📲 Klassehjælper kan nu installeres som en app fra Klassehjælpers side (Edge/Chrome): eget ikon og vindue, virker uden internet og opdaterer sig selv. Se ⚙️ → 📲 Klassehjælper som app.",
      "📱 Bedre på telefonen: menuen er blevet en smal topbjælke med fanerne på én linje, modulerne i I timen kan rulles sidelæns, og pladsplanen kan rulles, så navnene kan læses.",
    ],
  ],
  [
    "2.19.0",
    "december 2026",
    [
      "🔒 Ny side om privatliv under ⚙️ Indstillinger: hvor dine data gemmes, hvilke moduler der bruger internettet (ingen sender elevdata), og hvordan du sletter.",
      "🧽 Automatisk oprydning: fravær og vikarbeskeder slettes efter 14 dage, og hvem der har haft ordet, dagens programmer og dukse-vikarer efter 60 dage.",
      "🧹 \"Afslut skoleåret\" sletter al historik for en klasse, og \"Slet alle mine data\" fjerner alt fra browseren.",
      "🛡️ Sikkerhed: tekst fra nyhedsfeeds, indlæste planer og navne kan ikke længere køre som kode på siden.",
    ],
  ],
  [
    "2.18.0",
    "december 2026",
    [
      "🧭 Ny fane: Klasselærer (kan slås fra under ⚙️ Indstillinger).",
      "🗣️ Klassemøde: dagsorden fra en skabelon, elevernes punkter fra postkassen, ordstyrer og referent (🎲 fair), aftaler pr. punkt, vis på tavlen punkt for punkt og referat til udskrift. Det, der ikke blev nået, kommer med næste gang.",
      "💬 Elevsamtaler: tjekliste over, hvem der har haft samtale i runden (kun datoen – ingen noter), \"Hvem er den næste?\" og en spørgeguide, du kan rette og udskrive.",
    ],
  ],
  [
    "2.17.0",
    "december 2026",
    [
      "👥 Forløb kan have faste grupper: \"Forløbets grupper\" i hvert forløb, og knappen \"👥 Grupper\" på lektioner med gruppearbejde. Står der fx \"grupper á 4\" i planen, bliver grupperne på 4.",
      "🔄 Rollerne går på skift fra lektion til lektion i forløbet – og gemte grupper skifter roller af sig selv, når de bruges igen en anden dag.",
      "🗺️ Grupper viser forløbets grupper, når forløbet er i gang, og vikarsedlen bruger dem.",
      "⚖️ Hvem tager ordet: fair trækning – elever, der ikke er trukket længe, har større chance (kan slås fra).",
      "📊 Elever → Overblik pr. elev: hvor tit hver elev er trukket, hvilke grupperoller de har haft, og dukse-vikartjanser. Kun tal, ingen noter.",
    ],
  ],
  [
    "2.16.0",
    "december 2026",
    [
      "🏫 Pladser → 3D er blevet meget mere detaljeret: trægulv, vinduer med karme og dagslys, skygger, tavle med ramme, rigtige skoleborde og -stole, og pænere inventar. Væggen foran kameraet skjules af sig selv.",
      "👁 Se fra elevens plads: vælg en elev øverst i 3D (eller i elevkortet), så ser du klassen fra elevens stol mod tavlen. ◀ ▶ skifter elev.",
      "🎬 Når du skifter uge, glider eleverne fra deres gamle til deres nye pladser – i 3D og på 📺 Tavle, hvor \"🎬 Afslør\" viser det igen for klassen.",
      "🪑 Nyt inventar i Lokale: rundt bord, computerbord, garderobe, læsehjørne og whiteboard.",
      "📷 Gem 3D som billede, og 📺 3D på tavlen viser rummet i fuld skærm, mens det langsomt drejer.",
      "⚙ På en langsom computer skifter 3D selv til en lettere udgave (kan også vælges med knappen).",
    ],
  ],
  [
    "2.15.0",
    "december 2026",
    [
      "🔤 Pladser → 3D: større og tydeligere navneskilte, og rummet vises tættere på og mere oppefra, så navnene ikke ligger oven i hinanden.",
      "🔠 Knappen \"Store navne\" i 3D gør skiltene ekstra store – godt på tavlen. Hver anden løftes, så de kan læses.",
    ],
  ],
  [
    "2.14.0",
    "december 2026",
    [
      "📋 Dagens program: bladr frem med ◀ ▶ og læg programmet ind for i morgen eller en anden dag – fx til en vikar. Tavlen viser altid i dag.",
      "🖨 Vikarseddel (under ⋯ i Dagens program): én side med program, besked til vikaren, lektier fra forløbsplanen, dukse, grupper og pladsplan.",
      "🗺️ Knapperne \"Til i dag\" i Forløb lægger punkterne på den dag, du har valgt i Dagens program.",
    ],
  ],
  [
    "2.13.0",
    "december 2026",
    [
      "🎯 Forløb: mærk ugerne med Fælles Mål – fagets kompetenceområder (fx Kildearbejde eller Mundtlig kommunikation). Under ✏️ Redigér på et punkt sætter du flueben.",
      "📊 Hvert forløb viser, hvilke områder der er dækket, og knappen 🎯 Fælles Mål i Forløb viser overblikket for hele året pr. hold.",
      "📄 Skabelonen til forløbsplaner har fået kolonnen \"Fælles Mål\". Du kan også skrive \"FM: Kildearbejde\" i en celle.",
      "🔧 Rettet: navne kunne havne i den forkerte klasse, hvis man skiftede klasse lige efter at have skrevet dem. Pladser foreslår nu en opstilling, når lokalet ikke passer til klassen.",
    ],
  ],
  [
    "2.12.0",
    "december 2026",
    [
      "🪪 Pladser → Se plan: klik på en elev for at se elevkortet – sidekammerater, regler, mærker, \"Hvorfor her?\" og de sidste fire ugers pladser.",
      "⚖️ Regler kan nu være \"skal\" (brydes aldrig) eller \"bør\" (brydes kun, hvis det er nødvendigt). Klik på mærket ved reglen for at skifte.",
      "🧩 Regeltjek: Klassehjælper siger til, hvis to regler ikke kan overholdes samtidig – fx for mange elever forrest eller to elever låst til samme plads.",
      "🤝 Statistik → Makkerskema: hvem har siddet ved siden af hvem og hvor tit, med farver, fremhævning af én elev og en liste over dem, der aldrig har siddet sammen.",
    ],
  ],
  [
    "2.11.0",
    "december 2026",
    [
      "🗂 Pladser → Lokale → Opstillinger: 17 færdige opstillinger med tegning – rækker, toer- og treerborde, midtergang, grupper af 3, 4, 6 og 8, U-form, hestesko, firkant, langborde, debat og prøveopstilling.",
      "➕ Læg en opstilling i et nyt lokale med ét klik (fx \"Klasselokale – prøveopstilling\"), og ⧉ kopiér et lokale med opstilling og plan.",
    ],
  ],
  [
    "2.10.0",
    "december 2026",
    [
      "✋ Pladser: træk en elev hen på en anden plads – også med fingeren. Mens du trækker, viser grønne og røde pladser, om reglerne bliver overholdt.",
      "🔒 Klik på en elev og lås den til sin plads. Eleven bliver siddende, når planen laves om.",
    ],
  ],
  [
    "2.9.0",
    "december 2026",
    [
      "🧹 Ugens dukse kan nu have op til 12 dukse ad gangen og vises i et gitter, så store klasser kan være med.",
      "📄 Upload jeres dukseplan fra Word, Excel eller PDF: hold på skift, én elev pr. opgave, eller forskellige dukse hver ugedag – opgaverne læses med.",
      "🎲 Er en dukse fraværende, trækker Klassehjælper en vikar. Det er retfærdigt: planens egne vikarer først, og ellers dem, der har været vikar færrest gange.",
    ],
  ],
  [
    "2.8.2",
    "december 2026",
    ["📊 Statistik i Pladser er gjort enklere: venskabsnettet er fjernet. Oversigt, Elevens rejse og Varmekort er der stadig."],
  ],
  [
    "2.8.1",
    "december 2026",
    ["🚪 Knappen \"Fravær i dag\" under klassen kan nu ses med det samme, når Klassehjælper åbnes."],
  ],
  [
    "2.8.0",
    "december 2026",
    [
      "🚪 Fravær i dag: tryk på knappen under klassen i menuen og markér, hvem der ikke er her. Det gælder i hele Klassehjælper og nulstilles af sig selv i morgen.",
      "🪑 I Pladser får elever, hvis sidekammerat er væk, en midlertidig makker – den faste plan ændres ikke, og udskrifter viser den faste plan.",
      "👥 I Grupper er fraværende streget over, og deres roller går videre til de andre. Nye makkere og Hvem tager ordet springer dem over.",
    ],
  ],
  [
    "2.7.0",
    "december 2026",
    [
      "🎨 Nye farver: hver fane har sin egen farve hele vejen igennem – I timen koral, Pladser rav, Grupper blå, Forløb indigo og Elever lilla.",
      "🟢🔵🔴 Knapperne betyder det samme overalt: grøn gemmer, blå viser på tavlen, deler eller udskriver, og rød sletter.",
      "🌙 Mørkt tema: vælg Lyst, Mørkt eller Følg computeren under ⚙️ Indstillinger. Udskrifter er altid lyse.",
    ],
  ],
  [
    "2.6.4",
    "december 2026",
    [
      "🔎 Forløbsplaner læses bedre: »Tal + LIM« og lignende i Tema-kolonnen bliver ikke længere taget for lærerinitialer, og en uge med både tema og besked får temaet som overskrift.",
    ],
  ],
  [
    "2.6.3",
    "december 2026",
    [
      "📄 Ny skabelon til forløbsplaner: Fag, mål og en tabel med Uge, Tema, dage, Lektier, Materialer og Besked. Vejledningen i skabelonen bliver ikke læst med, og trin med minutter kommer direkte i dagens program.",
    ],
  ],
  [
    "2.6.2",
    "december 2026",
    [
      "📝 Lektionsplaner med trin (fx “Intro (10 min).”) bliver lagt ind under den rigtige uge og dag – og i dagens program får hvert trin sine minutter.",
      "✂️ Lange celler bliver delt op i sætninger, “Lektie:” kommer under lektier, og “timen udgår” og beskeder som “BU: 8. kl. teater” bliver vist som 📌-beskeder.",
    ],
  ],
  [
    "2.6.1",
    "december 2026",
    [
      "📋 Fra Forløb til Dagens program: hver linje bliver sit eget punkt, og intet bliver skåret af.",
      "📄 Forløbsplan-skabelonen: lærerinitialer i sidehovedet bliver læst som forfatter, og ferier i Tema-kolonnen bliver vist som ferie og ikke som et emne.",
    ],
  ],
  [
    "2.6",
    "december 2026",
    [
      "🧭 Startguide første gang: klasse → elever → moduler. Kan springes over og startes igen under ⚙️ Indstillinger.",
      "⚙️ Indstillinger: vælg hvilke faner og moduler der vises. Valget huskes.",
      "🧪 Eksempelklasse med ét klik: elever, pladsplan, grupper, dagens program og et forløb – perfekt til at vise værktøjet frem.",
      "💾 Påmindelsen om at gemme kommer ikke de første dage, man bruger værktøjet.",
    ],
  ],
  [
    "2.5",
    "december 2026",
    [
      "💾 Påmindelse om at gemme en kopi, når dine data kun ligger i browseren – om fredagen, eller hvis det er mere end en uge siden.",
      "✂️ Kortere titler i ugeplaner med en aktivitet for hver dag.",
      "🧩 Forløbsplaner, der overlapper i en årsplan, kan nu tages ud i vilkårlig rækkefølge, uden at årsplanens linjer kommer med to gange.",
    ],
  ],
  [
    "2.4",
    "december 2026",
    [
      "👥 Hold/fag i hver klasse, fx Engelsk, Historie og Kristendomskundskab. Årsplaner og forløb ligger under deres hold, og du kan vise ét hold ad gangen.",
      "🧭 Når du indlæser en plan, foreslår Klassehjælper holdet ud fra navnet, og forløbsplaner kan kun lægges i årsplaner for samme hold.",
    ],
  ],
  [
    "2.3",
    "december 2026",
    [
      "📅 Årsplan: Gem en plan som årsplan, og læg forløbsplaner ind løbende. En forløbsplan erstatter årsplanens linjer i sine uger, og årsplanens emne bliver stående som overskrift.",
      "🔁 Lægger du en ny udgave af en forløbsplan ind, erstatter den den gamle. Du kan også tage en forløbsplan ud igen, så kommer årsplanen tilbage i de uger.",
      "✍️ Under Redigér kan du rette forfatter, lærere, kilde og link til originalen.",
    ],
  ],
  [
    "2.2",
    "december 2026",
    [
      "📝 Forløb viser planerne pænere: fed og kursiv fra Word, overskrifter for hver dag, nummererede punkter og underpunkter. Titler i anførselstegn står i kursiv, og korte etiketter som “1. lektion:” står med fed.",
      "📋 Læg én dag ad gangen i dagens program (Man, Tir, Ons …) – eller hele ugen.",
      "📌 Beskeder ved ugenummeret, fx “JK skiferie” eller “konfirmation 18/4”, bliver vist som en besked og ikke som et nyt emne.",
    ],
  ],
  [
    "2.1",
    "december 2026",
    [
      "🌴 Skolens ferieplan fra Th. Langs' hjemmeside: ferierne vises i Forløb, Ugens dukse og I timen, og Pladser kan springe ferieugerne over. Planen kan rettes under Forløb → 🌴 Ferieplan.",
      "🎨 Roligere grupper i Pladser: tallet på pladsen viser gruppen, og farven kommer frem, når du peger på en gruppe.",
    ],
  ],
  [
    "2.0",
    "december 2026",
    [
      "💾 Én knap til at gemme: Klassehjælper vælger selv den bedste måde i din browser. Kopier rummer nu også Pladser.",
      "📺 Tavletilstand: fuld skærm, større eller mindre tekst (A− / A+) og projektor-kontrast. Værktøjslinjen forsvinder, når musen står stille.",
      "🔢 Grupperne har et nummer – også på pladserne – så man ikke kun skal kende dem på farven.",
      "🧩 Nye brugere starter med fire moduler. ↺ Enkel opsætning viser kun dem igen.",
      "📰 Dagens nyheder har 3 spørgsmål til overskrifterne.",
      "🔀 Hurtigt skift mellem klasser (også med Alt+1, Alt+2 …).",
      "🔒 Sikrere links, grænse på 25 MB for filer og faste sikkerhedsregler.",
    ],
  ],
  [
    "1.0",
    "november 2026",
    [
      "Pladser, Grupper, Forløb og I timen med moduler: timer, dagens program, dukse, skema, quiz, brain breaks, Word of the day og vejret.",
    ],
  ],
];
// "2.10" er nyere end "2.9"
function verNewer(a, b) {
  const x = String(a || "0").split(".").map(Number),
    y = String(b || "0").split(".").map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++)
    if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}
function showWhatsNew() {
  openModal(
    `<h2 style="margin-top:0">Hvad er nyt i Klassehjælper</h2>${KH_NEWS.map(
      ([v, when, l]) =>
        `<h3 class="wn-h">Version ${v} <small class="muted">· ${when}</small></h3><ul class="wn">${l.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`,
    ).join("")}<div class="row" style="justify-content:flex-end"><button class="b primary" data-x>OK</button></div>`,
  ).onclick = (e) => e.target.closest("[data-x]") && closeModal();
  DB.seenVer = KH_VERSION;
  save();
}
// En fil fra en nyere Klassehjælper: advar, så man ikke mister noget
function versionCheck(app) {
  if (app && verNewer(app, KH_VERSION))
    toast(
      `Dataene er gemt med en nyere Klassehjælper (version ${esc(app)}). Du har version ${KH_VERSION}. Hent den nyeste, så intet går tabt.`,
      "warn",
      9000,
    );
}
function freshDB() {
  return {
    v: 1,
    cur: 0,
    classes: [
      CFG.startWithExample && CFG.students.length
        ? newClass(CFG.className, CFG.students.slice())
        : newClass("Min klasse", []),
    ],
    sound: true,
    noise: { limit: 65, sens: 0, beep: false },
    seenVer: KH_VERSION,
    since: today(),
    schemaVersion: SCHEMA,
  };
}
/* ---------- datastrukturens version (schemaVersion) ----------
   Uafhængig af appens versionsnummer. Når strukturen ændres, lægges en migrering i MIGRATIONS,
   og SCHEMA tælles én op. Migreringerne køres ét sted (migrateDB) for alle kilder: browserens
   database, localStorage, en fil og en sikkerhedskopi – før dataene valideres og bruges.
   Hver migrering skal kunne køres igen uden skade. Data fra en nyere version åbnes aldrig. */
const SCHEMA = 2;
const MIGRATIONS = [
  {
    // 1 → 2: grupperoller tælles pr. dag (roleDays), så de kan ryddes op efter 60 dage.
    // De gamle samlede tællinger lægges under i dag og forsvinder derfor om 60 dage.
    from: 1,
    run(db) {
      (db.classes || []).forEach((c) => {
        const G = c && c.groups;
        if (!G || typeof G !== "object") return;
        const RL = G.roleLog;
        if (RL && typeof RL === "object" && Object.keys(RL).length) {
          G.roleDays = G.roleDays && typeof G.roleDays === "object" ? G.roleDays : {};
          const d = (G.roleDays[today()] = G.roleDays[today()] || {});
          for (const n of Object.keys(RL)) {
            if (isReservedName(n) || !RL[n] || typeof RL[n] !== "object") continue;
            d[n] = d[n] || {};
            for (const r of Object.keys(RL[n])) if (!isReservedName(r)) d[n][r] = (d[n][r] || 0) + (+RL[n][r] || 0);
          }
        }
        delete G.roleLog;
      });
    },
  },
];
// Kort, fast nøgle for en lang tekst (fx alle navnene i et gruppesæt)
function shortHash(s) {
  let h1 = 0x811c9dc5,
    h2 = 0x1b873593;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
    h2 = Math.imul(h2 ^ c, 2246822519) >>> 0;
  }
  return h1.toString(36) + h2.toString(36);
}
// Rettelser, der altid køres (uden ny schemaVersion, så ældre versioner stadig kan åbne dataene).
// 2.44.2: grupperollernes "set"-nøgler (roleSeen) indeholdt alle navnene i gruppesættet og kunne blive
// over 300 tegn i store klasser – så kunne datafilen ikke åbnes. Lange nøgler gøres korte.
function repairDB(db) {
  (db.classes || []).forEach((c) => {
    const S = c && c.groups && c.groups.roleSeen;
    if (!S || typeof S !== "object" || Array.isArray(S)) return;
    for (const k of Object.keys(S)) {
      if (k.length <= 200) continue;
      const p = k.split("|");
      const nk = p.slice(0, 3).join("|") + "|#" + shortHash(p.slice(3).join("|"));
      S[nk] = S[k];
      delete S[k];
    }
  });
}
// Kører de migreringer, der mangler. Returnerer "newer", hvis dataene er fra en nyere Klassehjælper.
function migrateDB(db) {
  if (!db || typeof db !== "object" || !Array.isArray(db.classes)) return "ok";
  let v = typeof db.schemaVersion === "number" ? db.schemaVersion | 0 : 1;
  if (v > SCHEMA) return "newer";
  const from = v;
  for (const m of MIGRATIONS) if (m.from === v) (m.run(db), (v = m.from + 1));
  repairDB(db);
  db.schemaVersion = SCHEMA;
  return from < SCHEMA ? "migrated" : "ok";
}
const NEWER_MSG =
  "Dataene er gemt med en nyere version af Klassehjælper end denne. Hent den nyeste version (luketheduke94.github.io/Pladsplan/kh/), så intet går tabt.";
// Data ligger i browserens database (IndexedDB), når de er flyttet dertil (se idblager.js).
// Så startes med tomme data, og de rigtige hentes et øjeblik efter – intet gemmes imens.
const IDB_MARK = CFG.storeKey + "_idb";
function loadDB() {
  let marked = false;
  try {
    marked = localStorage.getItem(IDB_MARK) === "1";
    DB = marked ? null : safeParse(localStorage.getItem(CFG.storeKey));
  } catch (e) {
    DB = null;
  }
  if (!marked && DB && migrateDB(DB) === "newer") {
    // nyere data end denne app: åbn tomt, og gem intet (så de nyere data ikke overskrives)
    DB = null;
    window.__khIdbWait = true;
    window.__khNewer = true;
  }
  if (marked || window.__khNewer) {
    window.__khIdbWait = true;
    DB = freshDB();
  } else if (!DB || !Array.isArray(DB.classes) || !DB.classes.length) {
    DB = freshDB();
    window.__khFresh = true; // første gang i denne browser → startguiden
  }
  DB.classes.forEach(normalizeClass);
  DB.cur = clamp(DB.cur | 0, 0, DB.classes.length - 1);
  DB.noise = Object.assign({ limit: 65, sens: 0, beep: false }, ownObj(DB.noise));
  if (DB.sound === undefined) DB.sound = true;
  if (!DB.since) DB.since = today();
}
loadDB();
const cls = () => DB.classes[DB.cur];
// FILE.mode = true: alt gemmes i en fil på computeren, og intet ligger i browseren
const FILE = { mode: false, handle: null, timer: null, busy: false, again: false, open: false };
// IDBS.on = true: alt gemmes i browserens database (IndexedDB) – plads til langt mere end localStorage
const IDBS = { on: false, timer: 0, busy: false, again: false, err: false, at: 0, rev: 0, tries: 0, conflict: false, readonly: false };
function save() {
  if (window.__khWiped) return; // alt er slettet – intet gemmes igen før genindlæsning
  if (window.__khIdbWait) return; // dataene er ved at blive hentet – intet må overskrives
  if (window.__khTrial) return; // nye data prøvevises – de gemmes først, når de virker
  if (IDBS.readonly) return; // Klassehjælper er åben i et andet vindue – kun det gemmer
  if (FILE.mode) return fileSaveSoon();
  if (IDBS.on && typeof idbSaveSoon === "function") return idbSaveSoon();
  try {
    localStorage.setItem(CFG.storeKey, JSON.stringify(DB));
  } catch (e) {
    toast("Kunne ikke gemme i browseren. Gem en sikkerhedskopi under Fil.", "warn");
  }
}
function day(d = today()) {
  const c = cls();
  // samme objekt hver gang (manglende felter udfyldes), så ændringer ikke går tabt
  const o = c.days[d] || (c.days[d] = {});
  for (const k of ["program", "spoke", "absent", "exits"]) if (!Array.isArray(o[k])) o[k] = [];
  return o;
}

/* ---------- fortryd ---------- */
const undoStack = [];
function checkpoint() {
  // modulernes placering i "I timen" kan også fortrydes
  undoStack.push(JSON.stringify({ cur: DB.cur, c: cls(), mods: DB.dash && DB.dash.mods }));
  if (undoStack.length > 60) undoStack.shift();
  $("btnUndo").disabled = false;
}
function undo() {
  const s = undoStack.pop();
  if (!s) return toast("Der er ikke mere at fortryde.");
  const o = JSON.parse(s);
  DB.classes[o.cur] = o.c;
  DB.cur = o.cur;
  if (o.mods && DB.dash) DB.dash.mods = o.mods;
  save();
  renderAll();
  if (o.mods && typeof renderDash === "function" && curTab === "timen") renderDash();
  toast("Fortrudt.");
  $("btnUndo").disabled = !undoStack.length;
}

/* ---------- beskeder og vinduer ---------- */
// Beskeder må kun indeholde lidt formatering (<b>, <i>, <br>, <small>) – alt andet bliver til ren tekst,
// så navne eller tekst udefra (fx fra en indlæst plan) aldrig kan køre som kode.
function safeMsg(html) {
  const doc = new DOMParser().parseFromString(`<div>${html == null ? "" : html}</div>`, "text/html");
  const OK = new Set(["B", "STRONG", "I", "EM", "BR", "SMALL"]);
  const walk = (n) =>
    [...n.childNodes]
      .map((c) => {
        if (c.nodeType === 3) return esc(c.nodeValue);
        if (c.nodeType !== 1) return "";
        const tag = c.tagName;
        if (tag === "BR") return "<br>";
        const inner = walk(c);
        return OK.has(tag) ? `<${tag.toLowerCase()}>${inner}</${tag.toLowerCase()}>` : inner;
      })
      .join("");
  return walk(doc.body.firstChild || doc.body);
}
// act = { label, fn }: en knap i beskeden (bygges her, så teksten stadig kan renses for HTML)
function toast(msg, kind = "ok", ms = 3200, act) {
  const d = document.createElement("div");
  d.className = kind === "warn" ? "warnbox" : kind === "info" ? "infobox" : "okbox";
  // advarsler læses op med det samme af skærmlæsere, andre beskeder når der er en pause
  d.setAttribute("role", kind === "warn" ? "alert" : "status");
  d.innerHTML = safeMsg(msg);
  if (act) {
    const b = document.createElement("button");
    b.className = "b save soft sm";
    b.textContent = act.label;
    b.style.marginLeft = "8px";
    b.onclick = () => {
      d.remove();
      act.fn();
    };
    d.appendChild(b);
  }
  $("toast").appendChild(d);
  while ($("toast").children.length > 2) $("toast").firstChild.remove();
  setTimeout(() => d.remove(), ms);
}
// Dialoger: fokus flyttes ind i dialogen, Tab bliver i dialogen, og fokus kommer tilbage, når den lukkes
let modalReturn = null;
const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
function openModal(html, cls = "") {
  // tavlen i fuld skærm: kun tavlen kan ses, så dialogen lægges ind i tavlen, mens den er åben
  const B = $("board"),
    M = $("modal");
  if (B && M && B.ownerDocument === document && document.fullscreenElement === B && M.parentNode !== B) B.appendChild(M);
  const card = $("modalCard");
  if (!$("modal").classList.contains("on")) modalReturn = document.activeElement;
  card.className = "modal-card " + cls;
  card.innerHTML = html;
  modalFootFix(card);
  // tegnes dialogen om (fx et valg i dialogen), får bunden samme orden igen
  if (!card._mfo && typeof MutationObserver === "function") {
    card._mfo = new MutationObserver(() => modalFootFix(card));
    card._mfo.observe(card, { childList: true });
  }
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "true");
  card.tabIndex = -1;
  const h = card.querySelector("h2, h3");
  if (h) {
    h.id = h.id || "modalTitle";
    card.setAttribute("aria-labelledby", h.id);
  } else card.removeAttribute("aria-labelledby");
  $("modal").classList.add("on");
  // først et tekstfelt, ellers selve dialogen (så Enter ikke trykker på en knap ved et uheld)
  setTimeout(() => {
    if (!$("modal").classList.contains("on") || card.contains(document.activeElement)) return;
    const f = card.querySelector('input[type="text"]:not([disabled]), input:not([type]):not([disabled]), textarea:not([disabled])');
    (f || card).focus({ preventScroll: true });
  }, 0);
  return card;
}
function closeModal() {
  $("modal").classList.remove("on");
  if ($("modal").parentNode === $("board")) document.body.insertBefore($("modal"), $("board").nextSibling);
  $("modalCard").innerHTML = "";
  const r = modalReturn;
  modalReturn = null;
  if (r && r.isConnected && typeof r.focus === "function") r.focus({ preventScroll: true });
}
document.addEventListener("keydown", (e) => {
  if (e.key !== "Tab" || !$("modal").classList.contains("on")) return;
  const card = $("modalCard"),
    els = [...card.querySelectorAll(FOCUSABLE)].filter((x) => x.offsetParent !== null);
  if (!els.length) return e.preventDefault();
  const first = els[0],
    last = els[els.length - 1];
  if (!card.contains(document.activeElement)) {
    e.preventDefault();
    (e.shiftKey ? last : first).focus();
  } else if (e.shiftKey && (document.activeElement === first || document.activeElement === card)) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
});
$("modal").addEventListener("mousedown", (e) => {
  if (e.target === $("modal")) closeModal();
});
// Spørg efter en kort tekst (fx navnet på et nyt hold)
function textBox(msg, val = "", okText = "OK", ph = "") {
  return new Promise((res) => {
    const m = openModal(
      `<p style="font-size:16px;margin:4px 0 8px">${msg}</p><input type="text" id="tbIn" value="${esc(val)}" placeholder="${esc(ph)}" style="width:100%;margin-bottom:16px"><div class="row" style="justify-content:flex-end"><button class="b ghost" data-x="0">Annullér</button><button class="b primary" data-x="1">${okText}</button></div>`,
      "small",
    );
    const inp = $("tbIn");
    inp.focus();
    inp.select();
    inp.addEventListener("keydown", (e) => e.key === "Enter" && m.querySelector('[data-x="1"]').click());
    m.onclick = (e) => {
      const b = e.target.closest("[data-x]");
      if (!b) return;
      const v = inp.value.trim();
      closeModal();
      res(b.dataset.x === "1" && v ? v : null);
    };
  });
}
function confirmBox(msg, okText = "OK") {
  return new Promise((res) => {
    const m = openModal(
      `<p style="font-size:16px;margin:4px 0 16px">${safeMsg(msg)}</p><div class="row" style="justify-content:flex-end"><button class="b ghost" data-x="0">Annullér</button><button class="b primary" data-x="1">${okText}</button></div>`,
      "small",
    );
    m.onclick = (e) => {
      const b = e.target.closest("[data-x]");
      if (!b) return;
      closeModal();
      res(b.dataset.x === "1");
    };
  });
}
/* ---------- fælles byggeklodser til brugerfladen (2.48, idé 7) ----------
   Én slags ⋯-menu og én fast bund i dialogerne (emojierne følger samme liste: ⏳ timer, 📋 program, 🧠 quiz,
   🔤 gloser, 🕰️ tidslinje, 🗓️ skema, 📆 årsoverblik, 📅 uger, 👥 grupper/par, 👤 individuelt, 🤝 CL, 🧩 tænkeskema). */
// ⋯-menu: items = [{ h: "<button …>…</button>" } | "sep"] eller færdig HTML; altid øverst til højre, lukker ved klik udenfor og Esc
function menuHtml(items, o = {}) {
  const body = (Array.isArray(items) ? items : [items])
    .filter(Boolean)
    .map((x) => (x === "sep" ? `<div class="sep"></div>` : typeof x === "string" ? x : x.h))
    .join("");
  return body
    ? `<details class="menu ${o.cls || ""}"><summary class="icon-btn ${o.size || "sm"}" title="${esc(o.title || "Mere")}" aria-label="${esc(o.title || "Mere")}">⋯</summary><div class="menu-pop">${body}</div></details>`
    : "";
}
// Alle dialoger får samme rækkefølge: knapperne i bunden ordnes, når dialogen vises
const MF_CANCEL = /^(annullér|annuller|luk|fortryd|nej|tilbage)$/i,
  MF_DEL = /^(🗑|slet|fjern)/i;
function modalFootFix(card) {
  const rows = [...card.children].filter((r) => r.classList.contains("row") && r.querySelector(":scope > button"));
  const f = rows.at(-1);
  if (!f || f.nextElementSibling || [...f.children].some((x) => !/^(BUTTON|SPAN)$/.test(x.tagName))) return;
  const btns = [...f.children].filter((x) => x.tagName === "BUTTON");
  if (btns.length < 2) return;
  const txt = (b) => b.textContent.trim().replace(/\s+/g, " ");
  const isDel = (b) => b.classList.contains("danger") || MF_DEL.test(txt(b));
  const isPrim = (b) => b.classList.contains("primary") || b.classList.contains("save");
  const isCancel = (b) => !isPrim(b) && MF_CANCEL.test(txt(b));
  const del = btns.filter(isDel),
    cancel = btns.filter((b) => !isDel(b) && isCancel(b)),
    prim = btns.filter((b) => !isDel(b) && !isCancel(b) && isPrim(b)),
    rest = btns.filter((b) => !del.includes(b) && !cancel.includes(b) && !prim.includes(b));
  // kun én primær knap: den sidste; de andre bliver bløde
  prim.slice(0, -1).forEach((b) => {
    b.classList.remove("primary", "save");
    b.classList.add("soft");
  });
  // tomme mellemrum (fx <span class="sp"> eller <span style="flex:1">) fjernes – bunden har sin egen orden
  f.querySelectorAll(":scope > span").forEach(
    (x) => !x.textContent.trim() && (x.classList.contains("sp") || /flex:\s*1/.test(x.getAttribute("style") || "")) && x.remove(),
  );
  f.classList.add("mfoot");
  f.removeAttribute("style");
  del.forEach((b) => b.classList.add("mf-del"));
  [...del, ...rest, ...cancel, ...prim.slice(0, -1), ...prim.slice(-1)].forEach((b) => f.appendChild(b));
}
function closeMenus(except) {
  document.querySelectorAll("details.menu[open]").forEach((d) => d !== except && (d.open = false));
}
document.addEventListener("click", (e) => {
  const d = e.target.closest("details.menu");
  closeMenus(d);
  if (d && e.target.closest(".menu-pop button")) d.open = false;
});

/* ---------- lyd ---------- */
let AC = null;
function audio() {
  if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
  if (AC.state === "suspended") AC.resume();
  return AC;
}
// ✨ Lyd, udseende og sjov (2.33): standardværdier – alt det nye er slået fra, så intet ændrer sig af sig selv
const FX_DEF = {
  snd: "klokke", vol: 100, mute: false, season: "fra", read: false, welcome: false, pick: "roll", confetti: false,
  tmStyle: "ring", calm: "regn", calmVol: 50, calmAuto: false, // 2.34: timerens stil og arbejdsro
  eggs: true, // 2.35: easter eggs (én kontakt slår dem alle fra)-lyde
};
function fxCfg() {
  if (!DB.fx || typeof DB.fx !== "object" || Array.isArray(DB.fx)) DB.fx = {};
  for (const k in FX_DEF) if (DB.fx[k] === undefined) DB.fx[k] = FX_DEF[k];
  return DB.fx;
}
// f2: glid op/ned til denne frekvens (fx fuglefløjt)
function tone(freq, start, dur, vol = 0.18, type = "sine", f2 = 0) {
  const F = fxCfg();
  const lv = Math.max(0, Math.min(100, +F.vol || 0)) / 100;
  if (F.mute || lv <= 0) return; // "Stille time" eller lydstyrke 0
  vol = Math.max(0.0005, vol * lv);
  const ac = audio(),
    o = ac.createOscillator(),
    g = ac.createGain();
  o.type = type;
  o.frequency.value = freq;
  if (f2) {
    o.frequency.setValueAtTime(freq, ac.currentTime + start);
    o.frequency.exponentialRampToValueAtTime(f2, ac.currentTime + start + dur * 0.8);
  }
  g.gain.setValueAtTime(0.0001, ac.currentTime + start);
  g.gain.exponentialRampToValueAtTime(vol, ac.currentTime + start + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + start + dur);
  o.connect(g).connect(ac.destination);
  o.start(ac.currentTime + start);
  o.stop(ac.currentTime + start + dur + 0.05);
}
// Klassens ikon og farve (⚙️ → ✨) – kun disse værdier bruges, så importerede data ikke kan sprøjte noget ind

const CLS_ICONS = ["🦊", "🐳", "🦉", "🐝", "🦁", "🐢", "🐙", "🦋", "🚀", "⭐", "🌈", "🍀", "⚽", "🎨", "📚", "🎵"];
const CLS_COLORS = ["#e8590c", "#2b8a3e", "#1971c2", "#9c36b5", "#c2255c", "#0c8599", "#e67700", "#495057"];
function clsIcon(c) {
  return c && CLS_ICONS.includes(c.icon) ? c.icon + " " : "";
}
function clsColor(c) {
  return c && typeof c.color === "string" && /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : "";
}
// Timerens lyd, når tiden er gået (vælges under ⚙️ → ✨)
const CHIMES = {
  klokke: { n: "🔔 Klokke", f: () => [1046.5, 1318.5, 1568, 2093].forEach((f, i) => tone(f, i * 0.16, 1.4, 0.16)) },
  gong: {
    n: "🥁 Gongong",
    f: () => {
      tone(98, 0, 3.4, 0.32);
      tone(196, 0, 2.6, 0.12);
      tone(147, 0.02, 3, 0.1, "triangle");
      tone(294.5, 0.01, 1.8, 0.05);
    },
  },
  fugl: {
    n: "🐦 Fuglefløjt",
    f: () => [0, 0.17, 0.34, 0.8, 0.97].forEach((t, i) => tone(2500 + i * 110, t, 0.13, 0.09, "sine", 3500 + i * 140)),
  },
  ding: {
    n: "✨ Blød ding",
    f: () => {
      tone(880, 0, 1.8, 0.14);
      tone(1760, 0, 0.9, 0.035);
    },
  },
};
function chime(kind) {
  if (!DB.sound) return;
  try {
    (CHIMES[kind || fxCfg().snd] || CHIMES.klokke).f();
  } catch (e) {}
}
function blip(f = 880) {
  if (!DB.sound) return;
  try {
    tone(f, 0, 0.12, 0.08, "triangle");
  } catch (e) {}
}

/* ---------- klasser og elever ---------- */
function renderClassSel() {
  $("classSel").innerHTML = DB.classes
    .map((c, i) => `<option value="${i}"${i === DB.cur ? " selected" : ""}>${clsIcon(c)}${esc(c.name)}</option>`)
    .join("");
  $("className").value = cls().name;
  // hurtigt skift: en knap pr. klasse (Alt+1, Alt+2 …)
  const n = DB.classes.length;
  $("classChips").innerHTML =
    n > 1 && n <= 8
      ? DB.classes
          .map(
            (c, i) =>
              `<button class="cls-chip ${i === DB.cur ? "on" : ""}" data-cls="${i}" title="${esc(c.name)}${i < 9 ? ` (Alt+${i + 1})` : ""}"${clsColor(c) ? ` data-cc="${clsColor(c)}"` : ""}>${clsIcon(c)}${esc(c.name)}</button>`,
          )
          .join("")
      : "";
  if (typeof clsPaint === "function") clsPaint();
}
function switchClass(i) {
  if (i < 0 || i >= DB.classes.length || i === DB.cur) return;
  flushNames();
  DB.cur = i;
  if (typeof skemaOnManualSwitch === "function") skemaOnManualSwitch();
  save();
  renderAll();
  toast(`Skiftet til ${esc(cls().name)}`, "info", 1500);
}
$("classSel").onchange = () => switchClass(+$("classSel").value);
$("classChips").onclick = (e) => {
  const b = e.target.closest("[data-cls]");
  if (b) switchClass(+b.dataset.cls);
};
document.addEventListener("keydown", (e) => {
  // ikke i tekstfelter: på en Mac giver Alt+tal tegn som | [ ]
  if (
    e.altKey &&
    !e.ctrlKey &&
    !e.metaKey &&
    /^Digit[1-9]$/.test(e.code) &&
    !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) &&
    !document.activeElement.isContentEditable
  ) {
    e.preventDefault();
    switchClass(+e.code.slice(5) - 1);
  }
});
$("className").oninput = () => {
  cls().name = $("className").value || "Klasse";
  save();
  if (typeof ppPush === "function") ppPush();
  [...$("classSel").options][DB.cur].textContent = cls().name;
  const ch = $("classChips").querySelector(`[data-cls="${DB.cur}"]`);
  if (ch) ch.textContent = cls().name;
};
$("btnAddClass").onclick = () => {
  flushNames();
  DB.classes.push(newClass("Ny klasse", []));
  DB.cur = DB.classes.length - 1;
  save();
  renderAll();
  showTab("elever");
  toast("Ny klasse oprettet. Skriv elevernes navne.");
};
$("btnDelClass").onclick = async () => {
  if (!(await confirmBox(`Slet klassen <b>${esc(cls().name)}</b> med alt indhold?`, "Slet")))
    return;
  DB.classes.splice(DB.cur, 1);
  if (!DB.classes.length) DB.classes.push(newClass("Min klasse", []));
  DB.cur = 0;
  save();
  renderAll();
};
function renderNames() {
  // feltet opdateres, når man ikke skriver i det – og altid, når klassen er skiftet
  if (document.activeElement !== $("names") || $("names").dataset.cid !== cls().id)
    $("names").value = cls().students.join("\n");
  $("names").dataset.cid = cls().id;
  if (typeof renderOverblik === "function" && typeof spkHistory === "function") renderOverblik();
  const n = cls().students.length;
  $("nameCount").textContent = n + (n === 1 ? " elev" : " elever");
}
function setStudents(list) {
  const seen = new Set();
  const old = cls().students.slice();
  const bad = [];
  cls().students = list
    .map((s) => s.trim())
    .filter((s) => {
      if (s && isReservedName(s)) return bad.push(s), false;
      return s && !seen.has(s.toLowerCase()) && seen.add(s.toLowerCase());
    });
  if (bad.length) toast(`“${esc(bad[0])}” kan ikke bruges som navn i Klassehjælper. Skriv navnet lidt anderledes.`, "warn", 6000);
  studentsChanged(old, cls().students);
  save();
  if (typeof ppPush === "function") ppPush();
}
// En elev er fjernet eller omdøbt: ret navnet i grupper, makkere, regler, fravær og dukse,
// så den gamle elev ikke dukker op igen (historikken bag fair trækning bliver, til den ryddes op).
function studentsChanged(old, nw, c = cls()) {
  const inNew = new Set(nw),
    inOld = new Set(old);
  const map = new Map();
  // samme antal elever, og navnet på samme plads er skiftet: et nyt navn til den samme elev
  if (old.length === nw.length)
    old.forEach((o, i) => {
      if (o !== nw[i] && !inNew.has(o) && !inOld.has(nw[i])) map.set(o, nw[i]);
    });
  old.forEach((o) => !inNew.has(o) && !map.has(o) && map.set(o, null));
  if (!map.size) return;
  const f = (n) => (typeof n === "string" && map.has(n) ? map.get(n) : n);
  const list = (a) => (Array.isArray(a) ? a.map(f).filter((x) => x != null) : a);
  const sets = (ss) => (Array.isArray(ss) ? ss.map(list).filter((x) => Array.isArray(x) && x.length) : ss);
  const pairs = (ps) => (Array.isArray(ps) ? ps.map((p) => (Array.isArray(p) ? p.map(f) : p)).filter((p) => !Array.isArray(p) || p.every((x) => x != null)) : ps);
  if (c.groups) {
    if (c.groups.sets) c.groups.sets = sets(c.groups.sets);
    (c.groups.saved || []).forEach((g) => (g.sets = sets(g.sets)));
  }
  (c.courses || []).forEach((co) => co.groups && co.groups.sets && (co.groups.sets = sets(co.groups.sets)));
  if (c.pairs && c.pairs.cur) c.pairs.cur = sets(c.pairs.cur);
  c.avoid = pairs(c.avoid);
  c.together = pairs(c.together);
  if (c.days) for (const d of Object.values(c.days)) if (d && Array.isArray(d.absent)) d.absent = list(d.absent);
  const D = c.duk;
  if (D) {
    if (D.order) D.order = list(D.order);
    for (const k of ["assign", "days", "vikar"]) {
      const o = D[k];
      if (o && typeof o === "object")
        for (const w of Object.keys(o)) {
          const v = o[w];
          if (Array.isArray(v)) o[w] = v.map((x) => (Array.isArray(x) ? x.map(f) : f(x)));
          else if (v && typeof v === "object") for (const dd of Object.keys(v)) Array.isArray(v[dd]) && (v[dd] = v[dd].map(f).filter((x) => x != null));
        }
    }
  }
}
// ---------- korte elevnavne ----------
// Efternavne fjernes automatisk. Har flere elever samme fornavn, får de forbogstavet fra
// efternavnet ("Anna B", "Anna K"); er det også ens, bruges flere bogstaver ("Ole VJ", "Anna Ka").
// "Larsen, Ole" (efternavn først, som i mange udtræk) vendes om. Navne, der allerede har et
// forbogstav ("Anna B", "Ole VJ"), bliver stående.
function shortNames(lines) {
  const isTag = (x) => /^\p{L}\.?$/u.test(x) || /^\p{Lu}{2,3}$/u.test(x);
  const capF = (f) => f.replace(/(^|-)(\p{Ll})/gu, (m, a, b) => a + b.toUpperCase());
  let cut = 0;
  const ents = lines
    .map((raw) => {
      let s = String(raw || "")
        .replace(/\t.*/, "")
        .replace(/\s+/g, " ")
        .trim();
      if (!s) return null;
      if (s.includes(",")) {
        const i = s.indexOf(",");
        const a = s.slice(0, i).trim(),
          b = s.slice(i + 1).trim();
        if (a && b) s = b + " " + a;
      }
      const t = s.split(" ");
      const first = capF(t[0]);
      const rest = t.slice(1);
      if (rest.length && rest.every(isTag))
        return { first, tag: rest.map((x) => x.replace(".", "").toUpperCase()).join(""), sur: [] };
      if (rest.length) cut++;
      return { first, tag: "", sur: rest };
    })
    .filter(Boolean);
  const low = (x) => x.toLowerCase();
  const cnt = {};
  ents.forEach((e) => (cnt[low(e.first)] = (cnt[low(e.first)] || 0) + 1));
  ents.forEach((e) => {
    e.name = e.tag ? e.first + " " + e.tag : e.first;
    if (!e.tag && e.sur.length && cnt[low(e.first)] > 1)
      e.name = e.first + " " + e.sur.at(-1)[0].toUpperCase();
  });
  // stadig ens? prøv forbogstaverne fra alle efternavne, derefter to bogstaver, til sidst et tal
  const steps = [
    (e) => e.first + " " + e.sur.map((x) => x[0].toUpperCase()).join(""),
    (e) => e.first + " " + capF(e.sur.at(-1).slice(0, 2).toLowerCase()),
  ];
  steps.forEach((f) => {
    const c = {};
    ents.forEach((e) => (c[low(e.name)] = (c[low(e.name)] || 0) + 1));
    ents.forEach((e) => {
      if (c[low(e.name)] > 1 && e.sur.length) e.name = f(e);
    });
  });
  const seen = {};
  let tagged = 0;
  const names = ents.map((e) => {
    const k = low(e.name);
    seen[k] = (seen[k] || 0) + 1;
    if (e.name !== e.first && !e.tag) tagged++;
    return seen[k] > 1 ? e.name + " " + seen[k] : e.name;
  });
  // elever med samme fornavn, hvor efternavnet ikke kendes (de står uden forbogstav)
  const unknown = [
    ...new Set(
      ents.filter((e) => !e.tag && !e.sur.length && cnt[low(e.first)] > 1).map((e) => e.first),
    ),
  ];
  return { names, cut, tagged, unknown };
}

function shortToast(r) {
  const bits = [];
  if (r.cut) bits.push(`efternavne fjernet for ${r.cut} ${r.cut === 1 ? "elev" : "elever"}`);
  if (r.tagged) bits.push(`${r.tagged} med samme fornavn har fået forbogstav`);
  if (bits.length) toast("✂️ " + bits.join(" · ").replace(/^./, (c) => c.toUpperCase()));
  if (r.unknown && r.unknown.length)
    toast(
      `Der er flere, der hedder ${r.unknown.join(", ")}, og de har fået et tal (fx "${esc(r.unknown[0])} 2"). Skriv gerne forbogstavet fra efternavnet i stedet, fx "${esc(r.unknown[0])} B", så du kan kende dem fra hinanden.`,
      "warn",
      6000,
    );
}
// når navne indsættes, eller man forlader feltet, gøres navnene korte
function namesShorten() {
  clearTimeout(nameTimer);
  if (namePending && namePending !== cls()) return (namePending = null);
  namePending = null;
  const raw = $("names").value.split(/\n/);
  const r = shortNames(raw);
  const same =
    r.names.join("\n") ===
    raw
      .map((x) => x.trim())
      .filter(Boolean)
      .join("\n");
  if (!same) checkpoint();
  setStudents(r.names);
  $("names").value = cls().students.join("\n");
  renderNames();
  if (!same) shortToast(r);
}
$("names").addEventListener("paste", () => setTimeout(namesShorten, 0));
$("names").addEventListener("change", namesShorten);
let nameTimer, namePending = null;
$("names").oninput = () => {
  clearTimeout(nameTimer);
  namePending = cls();
  nameTimer = setTimeout(() => {
    namePending = null;
    checkpoint();
    setStudents($("names").value.split(/\n/));
    renderNames();
  }, 400);
};
// Gem det, der er skrevet i navnefeltet, i den klasse det blev skrevet i – før der skiftes klasse.
function flushNames() {
  if (!namePending) return;
  clearTimeout(nameTimer);
  const c = namePending;
  namePending = null;
  if (c !== cls()) return;
  setStudents(shortNames($("names").value.split(/\n/)).names);
}
$("btnSort").onclick = () => {
  checkpoint();
  setStudents(
    cls()
      .students.slice()
      .sort((a, b) => a.localeCompare(b, "da")),
  );
  renderNames();
};
$("fileNames").onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  try {
    let names = [];
    if (/\.json$/i.test(f.name)) {
      const d = safeParse(await f.text());
      const list = d.classes || (d.students ? [d] : []);
      if (!list.length) throw Error("Ingen klasser i filen");
      let pick = list[0];
      if (list.length > 1) {
        pick = await new Promise((res) => {
          const m = openModal(
            `<h3>Hvilken klasse?</h3><div class="pick-list">${list.map((c, i) => `<button class="b soft" data-i="${i}">${esc(c.name || "Klasse " + (i + 1))} <span class="muted">(${(c.students || []).length})</span></button>`).join("")}</div>`,
            "small",
          );
          m.onclick = (ev) => {
            const b = ev.target.closest("[data-i]");
            if (b) {
              closeModal();
              res(list[+b.dataset.i]);
            }
          };
        });
      }
      names = (pick.students || []).map((s) => (typeof s === "string" ? s : s.name || ""));
      if (pick.name && /^(Min klasse|Ny klasse|Eksempelklasse)$/.test(cls().name))
        cls().name = pick.name;
    } else {
      const blocks = await readFileBlocks(f);
      for (const b of blocks) {
        if (b.type === "table") {
          // kolonner med fornavn og efternavn sættes sammen, så efternavnet kan bruges til forbogstav
          const h = b.rows[0].map((x) => String(x || "").toLowerCase());
          const fi = h.findIndex((x) => /^(fornavn|first ?name)/.test(x)),
            li = h.findIndex((x) => /^(efternavn|last ?name|surname)/.test(x)),
            ni = h.findIndex((x) => /(navn|name|elev)/.test(x));
          if (fi >= 0)
            b.rows
              .slice(1)
              .forEach((r) => r[fi] && names.push(r[fi] + (li >= 0 && r[li] ? " " + r[li] : "")));
          else
            b.rows
              .slice(ni >= 0 ? 1 : 0)
              .forEach((r) => r[Math.max(ni, 0)] && names.push(r[Math.max(ni, 0)]));
        } else if (b.text) b.text.split("\n").forEach((l) => names.push(l));
      }
      names = names.map((s) => s.trim()).filter((s) => s && s.length < 40);
      if (names.length && /^(navn|elev|name|fornavn|student)/i.test(names[0])) names.shift();
    }
    if (!names.length) throw Error("Ingen navne fundet");
    checkpoint();
    const sr = /\.json$/i.test(f.name) ? { names, cut: 0, tagged: 0 } : shortNames(names);
    setStudents(sr.names);
    renderAll();
    toast(`Hentede ${cls().students.length} navne.`);
    shortToast(sr);
  } catch (err) {
    toast("Kunne ikke læse filen: " + esc(err.message), "warn", 5000);
  }
};

/* ---------- sikkerhedskopi ---------- */
function download(name, text, type = "application/json") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => (URL.revokeObjectURL(a.href), a.remove()), 500);
}
// En sikkerhedskopi rummer alt – også Pladser – så den kan bruges i alle browsere
async function backupText() {
  try {
    await ppLoad();
  } catch (e) {}
  return JSON.stringify({
    klassehjaelper: 2,
    schemaVersion: SCHEMA,
    app: KH_VERSION,
    savedAt: new Date().toISOString(),
    kh: DB,
    pp: ppDump(),
  });
}
// Spørger, om kopien skal have en kode (js/krypto.js). Svarer false, hvis man annullerer.
async function downloadBackup() {
  const code = await backupCodeBox();
  if (code == null) return false;
  let txt = await backupText();
  if (code) {
    try {
      txt = await encryptBackup(txt, code);
    } catch (e) {
      toast("Kopien kunne ikke krypteres: " + esc(e.message), "warn", 8000);
      return false;
    }
  }
  download(`Klassehjælper data ${today()}${code ? " (med kode)" : ""}.json`, txt);
  DB.lastBackup = today();
  save();
  return true;
}
$("btnSave").onclick = () => downloadBackup().then((ok) => ok && toast("⬇️ Sikkerhedskopien ligger i din mappe Overførsler."));
// Læs en sikkerhedskopi (ny med Pladser eller gammel uden)
function backupParse(txt) {
  const d = safeParse(txt);
  if (d && d.klassehjaelper === 2 && d.kh) {
    versionCheck(d.app);
    return validateBackup({ kh: d.kh, pp: d.pp || null });
  }
  if (d && d.klassehjaelper && d.classes) {
    delete d.klassehjaelper;
    return validateBackup({ kh: d, pp: null });
  }
  throw Error("Det er ikke en sikkerhedskopi fra Klassehjælper");
}
async function backupRestore(f) {
  try {
    // en kopi med kode fylder ca. en tredjedel mere (base64)
    if (f.size > MAX_FILE_MB * 1024 * 1024 * 1.4) throw Error(`Filen er for stor (højst ${MAX_FILE_MB} MB).`);
    let d;
    try {
      const raw = await f.text();
      if (f.size > MAX_FILE_MB * 1024 * 1024 && !fileIsEncrypted(raw)) throw Error(`Filen er for stor (højst ${MAX_FILE_MB} MB).`);
      const txt = await backupPlainText(raw, f.name);
      if (txt == null) return;
      d = backupParse(txt);
    } catch (e) {
      if (e instanceof SyntaxError) throw Error("Filen kan ikke læses – den er ikke en gyldig sikkerhedskopi.");
      throw e;
    }
    if (!(await confirmBox(`Erstat alt, du ser nu, med dataene i “${esc(f.name)}”?<br><small>Der gemmes en kopi af dine nuværende data, så du kan fortryde under 📁 Fil.</small>`, "Erstat"))) return;
    await keepBefore();
    if (FILE.mode) {
      fileUse(d);
      fileSaveSoon();
    } else {
      trialUse(d.kh);
      save();
      if (d.pp) ppRestart(d.pp);
      renderClassSel();
      renderNames();
      renderAll();
    }
    toast("Dine data er indlæst. Fortryd under 📁 Fil → ↶ Fortryd indlæsningen.", "ok", 6000);
  } catch (err) {
    toast("Kunne ikke åbne filen: " + (err.html ? err.message : esc(err.message)), "warn", 12000);
  }
}
$("fileOpen").onchange = (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (f) backupRestore(f);
};

/* ---------- navigation ---------- */
let curTab = "timen";
const RENDER = {};
function showTab(t) {
  curTab = t;
  document.body.dataset.tab = t;
  document.querySelectorAll("#tabs button").forEach((b) => {
    const on = b.dataset.t === t;
    b.classList.toggle("on", on);
    // skærmlæsere: fanerne er rigtige faner (role="tab"), kun den valgte kan nås med Tab
    b.setAttribute("aria-selected", on ? "true" : "false");
    b.tabIndex = on ? 0 : -1;
  });
  document
    .querySelectorAll("main section")
    .forEach((s) => s.classList.toggle("on", s.id === "s-" + t));
  RENDER[t] && RENDER[t]();
  window.scrollTo(0, 0);
}
$("tabs").onclick = (e) => {
  const b = e.target.closest("button[data-t]");
  if (b) showTab(b.dataset.t);
};
// Fanerne som rigtige faner for skærmlæsere (WAI-ARIA tabs) – udseendet er uændret
(function tabsA11y() {
  const nav = $("tabs");
  nav.setAttribute("role", "tablist");
  nav.setAttribute("aria-label", "Faner");
  nav.setAttribute("aria-orientation", "vertical");
  nav.querySelectorAll("button[data-t]").forEach((b) => {
    const t = b.dataset.t;
    b.id = b.id || "tab-" + t;
    b.setAttribute("role", "tab");
    b.setAttribute("aria-controls", "s-" + t);
    b.setAttribute("aria-selected", b.classList.contains("on") ? "true" : "false");
    b.tabIndex = b.classList.contains("on") ? 0 : -1;
    const sec = $("s-" + t);
    if (sec) {
      sec.setAttribute("role", "tabpanel");
      sec.setAttribute("aria-labelledby", b.id);
    }
  });
  // på telefonen ruller fanerne vandret: vis en blød kant, hvor der er flere faner
  const fade = () => {
    const r = nav.scrollWidth - nav.clientWidth - nav.scrollLeft;
    nav.classList.toggle("more-r", nav.scrollWidth > nav.clientWidth + 4 && r > 4);
    nav.classList.toggle("more-l", nav.scrollLeft > 4);
  };
  nav.addEventListener("scroll", fade, { passive: true });
  addEventListener("resize", fade);
  setTimeout(fade, 0);
  // piletaster (op/ned og venstre/højre, da fanerne står vandret på telefonen), Home og End
  nav.addEventListener("keydown", (e) => {
    const keys = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, Home: "first", End: "last" };
    if (!(e.key in keys) || e.altKey || e.ctrlKey || e.metaKey) return;
    const list = [...nav.querySelectorAll("button[data-t]")].filter((b) => !b.hidden);
    if (!list.length) return;
    const i = Math.max(0, list.indexOf(document.activeElement));
    const k = keys[e.key];
    const nb = k === "first" ? list[0] : k === "last" ? list[list.length - 1] : list[(i + k + list.length) % list.length];
    e.preventDefault();
    showTab(nb.dataset.t);
    nb.focus();
  });
})();
RENDER.elever = renderNames;
function renderAll() {
  if (typeof applyTabs === "function") applyTabs();
  if (typeof ppClassChanged === "function") ppClassChanged();
  renderClassSel();
  renderNames();
  if (typeof renderAbsentBtn === "function") renderAbsentBtn();
  RENDER[curTab] && RENDER[curTab]();
  if (typeof skemaStrip === "function") skemaStrip();
  if (typeof boardOpen === "function" && (boardOpen() || (typeof tvOn === "function" && tvOn()))) renderBoard();
}
$("btnUndo").onclick = undo;
$("btnUndo").disabled = true;
document.addEventListener("keydown", (e) => {
  if (
    (e.ctrlKey || e.metaKey) &&
    e.key === "z" &&
    !/INPUT|TEXTAREA/.test(document.activeElement.tagName)
  ) {
    e.preventDefault();
    undo();
  }
});

/* ---------- udskrift ---------- */
function printHtml(html, title = "Klassehjælper") {
  $("printArea").innerHTML = html;
  const t = document.title;
  document.title = title;
  setTimeout(() => {
    window.print();
    document.title = t;
  }, 50);
}

// Farver til grupper, makkere og forløb
const COLORS = [
  "#ff8a65",
  "#ffb84d",
  "#ffd84d",
  "#9be36a",
  "#4fd1a5",
  "#4cc3f0",
  "#6aa8ff",
  "#9d8bff",
  "#d68bff",
  "#ff8bc8",
  "#ff9e9e",
  "#a5d6a7",
];
const SOFT = (c) => `color-mix(in srgb, ${c} 22%, var(--card))`;

/* ---------- formateret tekst i forløb ----------
   Et punkt kan have flere linjer: første linje er en lille overskrift (fx "Mandag"), resten er
   linjer og underpunkter ("- " eller "1. ", to mellemrum pr. niveau). **fed** og _kursiv_ virker. */
const DAY_RX = /^(mandag|tirsdag|onsdag|torsdag|fredag|lørdag|søndag)\b/i;
// Stort forbogstav først på linjen og efter en kort etiket ("1. lektion: samme …" → "1. Lektion: Samme …").
// Ord med store bogstaver inde i (iPad, eTwinning) og links røres ikke.
function capFirst(t) {
  t = String(t || "");
  if (/^\s*https?:/i.test(t)) return t;
  const up = (s) =>
    s.replace(/^([\s*_“"'(»]*)(\p{Ll})(\p{Ll}*)(?=[^\p{L}]|$)/u, (m, a, b, c) =>
      /https?$|www$/.test(b + c) ? m : a + b.toUpperCase() + c,
    );
  t = up(t);
  return t.replace(/^([^:]{1,32}:\**\s+)(.*)$/s, (m, a, b) => (/https?:?$/i.test(a.trim()) ? m : a + up(b)));
}
function inlineFmt(t) {
  let h = esc(capFirst(t));
  h = h.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
  h = h.replace(/(^|[\s(“>])_(.+?)_(?=$|[\s.,:;!?)”<])/g, "$1<i>$2</i>");
  // titler i anførselstegn står i kursiv
  h = h.replace(/“([^”<>]{2,90})”/g, "<i>“$1”</i>");
  h = h.replace(/&quot;([^&<>]{2,90})&quot;/g, "<i>&quot;$1&quot;</i>");
  // et trin med tid først på linjen: "Intro (10 min)."
  if (!/^<b>/.test(h)) h = h.replace(/^([^()<]{2,60}?\s*\(\d{1,3}\s*min\.?\)[.:]?)/i, "<b>$1</b>");
  // en kort etiket med kolon først på linjen: "1. lektion:", "Podcast:", "Mandag:"
  if (!/^<b>/.test(h))
    h = h.replace(
      /^((?:\d+\.\s*)?[\p{L}\d][\p{L}\d .\-/()+&;]{0,30}?):(\s|$)/u,
      (m, a, sp) => (/https?$|&amp$/i.test(a) ? m : `<b>${a}:</b>${sp}`),
    );
  return h;
}
const lineHtml = (t) =>
  /^\(.*\)$/.test(String(t).trim()) ? `<span class="rt-note">${inlineFmt(t)}</span>` : inlineFmt(t);
// Linjerne i et punkt – også gamle punkter som "Tirsdag: a · b · c" og "a; b; c"
function richParts(s) {
  s = String(s || "");
  let lines = s.split("\n");
  if (lines.length === 1) {
    const m = s.match(/^((?:mandag|tirsdag|onsdag|torsdag|fredag|lørdag|søndag)[^:]{0,30}):\s*(.+)$/i);
    if (m && m[2].includes(" · ")) lines = [m[1], ...m[2].split(" · ")];
    else if (s.includes(" · ") && s.split(" · ").length >= 3) lines = ["", ...s.split(" · ").map((x) => "- " + x)];
    else if ((s.match(/;\s/g) || []).length >= 2 && s.split(/;\s+/).every((x) => x.length <= 90))
      lines = ["", ...s.split(/;\s+/).map((x) => "- " + x.replace(/;$/, ""))];
  }
  return lines;
}
function richHtml(s) {
  const lines = richParts(s);
  if (lines.length === 1) return lineHtml(lines[0]);
  const [head, ...rest] = lines;
  return `<div class="rt">${head ? `<div class="rt-h">${inlineFmt(head)}</div>` : ""}${rest
    .map((l) => {
      const m = l.match(/^(\s*)(- |• |\d+\. )?(.*)$/);
      const lv = Math.min(4, Math.floor(m[1].length / 2));
      // hvert punkt får en bindestreg (nummererede punkter beholder deres nummer)
      const note = /^\(.*\)$/.test(m[3].trim());
      const mk = m[2] && /\d/.test(m[2]) ? m[2].trim() : note ? "" : "-";
      return `<div class="rt-l ${mk ? "li" : ""}" style="--lv:${lv}">${mk ? `<span class="rt-m">${esc(mk)}</span>` : `<span class="rt-m"></span>`}<span>${lineHtml(m[3])}</span></div>`;
    })
    .join("")}</div>`;
}
// Ren tekst (fx til dagens program)
const richPlain = (t) =>
  capFirst(String(t || ""))
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/(^|[\s(“])_(.+?)_(?=$|[\s.,:;!?)”])/g, "$1$2")
    .trim();
// Punkter, der er en ugedag: [{ d: "Mandag (dobbelt-lektion)", day: 1, lines: [...] }]
function dayEntries(acts) {
  return (acts || [])
    .map((a) => {
      const L = richParts(a);
      const h = richPlain(L[0] || "");
      const m = h.match(DAY_RX);
      if (!m || L.length < 2) return null;
      return {
        d: h,
        day: DAYS.indexOf(m[1].toLowerCase()),
        lines: L.slice(1).map((x) => richPlain(x.replace(/^\s*(- |• )/, "").trim())),
        raw: L.slice(1), // med "1." og "- ", så underpunkter kan blive under deres punkt
      };
    })
    .filter(Boolean);
}

