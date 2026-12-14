
/* ---------- 🥚 easter eggs (version 2.35) ----------
   Små, harmløse overraskelser. Alle kan slås fra med én kontakt (⚙️ → ✨ → Easter eggs).
   Ingen hurtige blink. Med "reducér bevægelse" springes animationerne over. Intet sendes ud.
   1. Konami-koden (↑ ↑ ↓ ↓ ← → ← → B A) på tavlen → arkade-tavle i 20 sekunder.
   2. 7 klik på 🎒-logoet → rygsækken springer op, og skoleting drysser ned.
   3. 5 klik på versionsnummeret (knappen eller overskrifterne i "Hvad er nyt") → rulletekster.
   4. Lykkehjulet lander én gang ud af 500 på "🦄 Læreren!" (laekkert.js → spkWheel).
   5. Helt stille i 60 sekunder (støjmåleren) → "Hørte I en knappenål falde? 📌".
   6. Timeren på 3:14 → "π-tid! 🥧" (timen.js → timerPaint).
   7. Fredag efter kl. 13 → "God weekend! 🎉", når tavlen lukkes.
   8. 1. april → navnene på tavlen vises bagfra i 5 sekunder.
   9. Sidste skoledag før jul → en kane flyver hen over tavlen (én gang).
   2.36:
   10. Klassen kaldes "Hogwarts" → knapperne får husfarver et øjeblik: "10 point til …!"
   11. Fredag den 13. → en sort kat går forbi nederst på tavlen (én gang om dagen).
   12. Fastelavn (fredag før til mandag efter fastelavnssøndag) → en tønde på tavlen: slå katten af tønden!
   13. Sidste skoledag før sommerferien → "God sommer! 🏖️" og solbriller på timeren. */
const eggsOn = () => !!(typeof fxCfg === "function" && fxCfg().eggs);
const eggBoardIsOpen = () => (typeof tvOn === "function" && tvOn()) || (typeof boardOpen === "function" && boardOpen());

// en lille boble på tavlen (hvis den er åben) – ellers en almindelig besked
function eggBubble(text, ms = 4000) {
  if (!eggBoardIsOpen()) return toast(esc(text), "ok", ms);
  const b = $("board");
  if (!b) return;
  const d = b.ownerDocument;
  const el = d.createElement("div");
  el.className = "egg-bubble";
  el.setAttribute("role", "status");
  el.textContent = text;
  b.appendChild(el);
  setTimeout(() => el.remove(), ms);
}
// en lille melodi (respekterer lydstyrke og Stille time via tone())
function eggTune(notes, type = "square", step = 0.12, vol = 0.06) {
  try {
    notes.forEach((f, i) => f && tone(f, i * step, step * 0.9, vol, type));
  } catch (e) {}
}
// emojis, der drysser ned (som konfetti)
function eggRain(items, d = document, n = 40) {
  if (reduceMotion()) return;
  const box = d.createElement("div");
  box.className = "confetti egg-rain";
  box.setAttribute("aria-hidden", "true");
  box.innerHTML = Array.from({ length: n }, () => {
    const x = Math.random() * 100,
      dl = Math.random() * 0.8,
      du = 2.2 + Math.random() * 1.6,
      r = Math.floor(Math.random() * 360);
    return `<i style="left:${x.toFixed(1)}%;--d:${du.toFixed(2)}s;--dl:${dl.toFixed(2)}s;--r:${r}deg">${items[Math.floor(Math.random() * items.length)]}</i>`;
  }).join("");
  d.body.appendChild(box);
  setTimeout(() => box.remove(), 5000);
}

/* 1. Konami-koden på tavlen */
const KONAMI = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
let konamiAt = 0;
document.addEventListener("keydown", (e) => {
  if (!eggsOn() || !eggBoardIsOpen()) return (konamiAt = 0);
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  konamiAt = k === KONAMI[konamiAt] ? konamiAt + 1 : k === KONAMI[0] ? 1 : 0;
  if (konamiAt === KONAMI.length) {
    konamiAt = 0;
    eggArcade();
  }
});
function eggArcade() {
  const b = $("board");
  if (!b || b.classList.contains("egg-arcade")) return;
  const d = b.ownerDocument;
  b.classList.add("egg-arcade");
  const ic = d.createElement("div");
  ic.className = "egg-coin";
  ic.setAttribute("aria-hidden", "true");
  ic.innerHTML = `<b>★ HIGH SCORE ★</b><span>INSERT COIN</span>`;
  b.appendChild(ic);
  eggTune([523, 659, 784, 1047, 0, 784, 1047]);
  setTimeout(() => {
    b.classList.remove("egg-arcade");
    ic.remove();
  }, 20000);
}

/* 2. 7 klik på 🎒-logoet */
let logoClicks = [];
document.addEventListener("click", (e) => {
  if (!e.target.closest || !e.target.closest(".logo-mark") || !eggsOn()) return;
  const now = Date.now();
  logoClicks = [...logoClicks.filter((t) => now - t < 3000), now];
  if (logoClicks.length >= 7) {
    logoClicks = [];
    const m = e.target.closest(".logo-mark");
    m.classList.remove("egg-pop");
    void m.offsetWidth;
    m.classList.add("egg-pop");
    eggTune([392, 523, 659], "triangle", 0.09, 0.08);
    eggRain(["✏️", "📏", "🧽", "📎", "🖍️", "📐", "✂️", "📒"]);
  }
});

/* 3. 5 klik på versionsnummeret → rulletekster */
let verClicks = [];
document.addEventListener("click", (e) => {
  if (!e.target.closest || !e.target.closest("#btnWhatsNew, .wn-h") || !eggsOn()) return;
  const now = Date.now();
  verClicks = [...verClicks.filter((t) => now - t < 5000), now];
  if (verClicks.length >= 5) {
    verClicks = [];
    setTimeout(() => {
      closeModal();
      eggCredits();
    }, 0);
  }
});
function eggCredits() {
  const n = KH_NEWS.length;
  const roles = [
    ["Instruktør", "Læreren"],
    ["Hovedrolle", esc(cls().name || "Klassen")],
    ["Kaffe", "Lærerværelset"],
    ["Stunts", "Lykkehjulet"],
    ["Specialeffekter", "Konfettikanonen"],
    ["Musik", "Timerens klokke"],
    ["Pladsplaner", "17 opstillinger og en masse regler"],
    ["Rekvisitter", "Viskelæderet, der altid forsvinder"],
    ["Catering", "Madpakkerne"],
    ["Lyd", "Støjmåleren (som hørte alt)"],
  ];
  const ov = document.createElement("div");
  ov.className = "egg-credits";
  ov.setAttribute("role", "dialog");
  ov.setAttribute("aria-label", "Rulletekster");
  ov.innerHTML = `<div class="egg-roll${reduceMotion() ? " still" : ""}">
    <h1>🎬 Klassehjælper</h1><p class="egg-sub">– en film i ${n} versioner –</p>
    ${roles.map(([a, b]) => `<p><span>${a}</span><b>${b}</b></p>`).join("")}
    <p class="egg-sub">Ingen elever kom til skade under optagelserne.</p>
    <p class="egg-sub">Version ${esc(KH_VERSION)}</p><h2>SLUT</h2></div><div class="egg-x">Tryk for at lukke</div>`;
  document.body.appendChild(ov);
  eggTune([392, 392, 523, 659, 0, 587, 523], "sine", 0.22, 0.07);
  const off = () => {
    ov.remove();
    document.removeEventListener("keydown", off, true);
  };
  ov.addEventListener("click", off);
  document.addEventListener("keydown", off, true);
  setTimeout(off, 32000);
}

/* 5. Helt stille i 60 sekunder */
let quietMs = 0,
  quietAt = 0;
function eggQuiet(dt) {
  if (!eggsOn() || !NZ.on || !(dt > 0) || dt > 2) return (quietMs = 0);
  if (NZ.lvl < DB.noise.limit * 0.2) quietMs += dt * 1000;
  else quietMs = 0;
  if (quietMs >= 60000 && Date.now() - quietAt > 10 * 60000) {
    quietAt = Date.now();
    quietMs = 0;
    eggBubble("Hørte I en knappenål falde? 📌", 6000);
  }
}

/* 7. Fredag efter kl. 13 */
function eggWeekend() {
  const n = new Date();
  if (!eggsOn() || n.getDay() !== 5 || n.getHours() < 13 || fxCfg().wkDay === today()) return;
  fxCfg().wkDay = today();
  save();
  toast("God weekend! 🎉", "ok", 5000);
  eggTune([523, 659, 784, 1047], "triangle", 0.1, 0.07);
}

/* 8 + 9. Når tavlen åbnes */
function eggBoardOpen() {
  if (!eggsOn()) return;
  // vent, til en evt. velkomstskærm er lukket
  const wait = (fn, tries = 120) => {
    const b = $("board");
    if (b && b.querySelector(".bd-welcome") && tries > 0) return setTimeout(() => wait(fn, tries - 1), 500);
    fn();
  };
  const n = new Date();
  if (n.getMonth() === 3 && n.getDate() === 1 && cls().aprDay !== today()) wait(eggApril);
  else if (today() === lastSchoolDayBeforeXmas() && fxCfg().sleighY !== n.getFullYear()) wait(eggSleigh);
  if (n.getDay() === 5 && n.getDate() === 13 && fxCfg().catDay !== today()) wait(eggCat);
  if (isFastelavn() && cls().tonDay !== today()) wait(eggBarrel);
  // sommerferie: solbriller på timeren hele dagen, beskeden én gang
  const b = $("board");
  const summer = today() === lastSchoolDayBeforeSummer();
  if (b) b.classList.toggle("egg-summer", summer);
  if (summer && fxCfg().sumY !== n.getFullYear()) wait(eggSummer);
}
function eggApril() {
  const b = $("board");
  if (!b) return;
  cls().aprDay = today();
  save();
  const names = [...cls().students].filter(Boolean).sort((x, y) => y.length - x.length);
  if (!names.length) return;
  const rev = (s) => {
    const r = [...s.toLowerCase()].reverse().join("");
    return r.charAt(0).toUpperCase() + r.slice(1);
  };
  const re = new RegExp("(" + names.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")", "g");
  const grid = b.querySelector("#bdGrid") || b;
  const w = b.ownerDocument.createTreeWalker(grid, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (w.nextNode()) nodes.push(w.currentNode);
  nodes.forEach((t) => {
    if (re.test(t.nodeValue)) t.nodeValue = t.nodeValue.replace(re, (m) => rev(m));
    re.lastIndex = 0;
  });
  setTimeout(() => {
    if (typeof renderBoard === "function") renderBoard();
    eggBubble("April, april! 🐟", 5000);
  }, 5000);
}
// sidste hverdag før juleferien (fra skolens ferieplan; ellers sidste hverdag før 23. december)
function lastSchoolDayBeforeXmas(y = new Date().getFullYear()) {
  let start = null;
  try {
    const L = (typeof holCfg === "function" ? holCfg().list : []) || [];
    const j = L.find((h) => /jul/i.test(h[0]) && String(h[1]).startsWith(String(y) + "-12"));
    if (j) start = new Date(j[1] + "T12:00:00");
  } catch (e) {}
  const d = start || new Date(y, 11, 23, 12);
  do d.setDate(d.getDate() - 1);
  while (d.getDay() === 0 || d.getDay() === 6);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function eggSleigh() {
  fxCfg().sleighY = new Date().getFullYear();
  save();
  eggBubble("God jul! 🎄", 6000);
  if (reduceMotion()) return;
  const b = $("board");
  if (!b) return;
  const s = b.ownerDocument.createElement("div");
  s.className = "egg-sleigh";
  s.setAttribute("aria-hidden", "true");
  s.textContent = "🦌🦌🦌🛷🎅";
  b.appendChild(s);
  eggTune([659, 659, 659, 0, 659, 659, 659, 0, 659, 784, 523, 587, 659], "sine", 0.18, 0.06);
  setTimeout(() => s.remove(), 9000);
}

/* 10. Hogwarts */
const HOUSES = [
  ["Gryffindor", "🦁", "#ae0001"],
  ["Slytherin", "🐍", "#1a472a"],
  ["Ravenclaw", "🦅", "#222f5b"],
  ["Hufflepuff", "🦡", "#ecb939"],
];
let hogT = null;
document.addEventListener("input", (e) => {
  if (e.target.id !== "className" || !eggsOn()) return;
  clearTimeout(hogT);
  // først når man er holdt op med at skrive
  hogT = setTimeout(() => /hogwarts/i.test(e.target.value) && eggHogwarts(), 700);
});
function eggHogwarts() {
  const [h, ic] = HOUSES[Math.floor(Math.random() * HOUSES.length)];
  document.body.classList.add("egg-hog");
  toast(`10 point til ${h}! ${ic}`, "ok", 5000);
  eggTune([494, 659, 784, 740, 659, 988, 880, 740], "sine", 0.22, 0.06);
  setTimeout(() => document.body.classList.remove("egg-hog"), 6000);
}

/* 11. Fredag den 13. */
function eggCat() {
  fxCfg().catDay = today();
  save();
  const b = $("board");
  if (!b) return;
  if (reduceMotion()) return eggBubble("Fredag den 13. 🐈‍⬛", 4000);
  const c = b.ownerDocument.createElement("div");
  c.className = "egg-cat";
  c.setAttribute("aria-hidden", "true");
  c.textContent = "🐈‍⬛";
  b.appendChild(c);
  setTimeout(() => c.remove(), 13000);
}

/* 12. Fastelavn: søndag 7 uger før påske. Vises fra fredagen før til mandagen efter. */
function easterSunday(y) {
  const a = y % 19,
    b = Math.floor(y / 100),
    c = y % 100,
    d = Math.floor(b / 4),
    e = b % 4,
    f = Math.floor((b + 8) / 25),
    g = Math.floor((b - f + 1) / 3),
    h = (19 * a + b - d - g + 15) % 30,
    i = Math.floor(c / 4),
    k = c % 4,
    l = (32 + 2 * e + 2 * i - h - k) % 7,
    m = Math.floor((a + 11 * h + 22 * l) / 451),
    mo = Math.floor((h + l - 7 * m + 114) / 31),
    da = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, mo - 1, da, 12);
}
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
function fastelavn(y = new Date().getFullYear()) {
  const d = easterSunday(y);
  d.setDate(d.getDate() - 49);
  return d;
}
function isFastelavn() {
  const f = fastelavn(),
    t = today();
  const fri = new Date(f),
    mon = new Date(f);
  fri.setDate(f.getDate() - 2);
  mon.setDate(f.getDate() + 1);
  return t >= ymd(fri) && t <= ymd(mon);
}
function eggBarrel() {
  cls().tonDay = today();
  save();
  const b = $("board");
  if (!b) return;
  const d = b.ownerDocument;
  const t = d.createElement("button");
  t.className = "egg-barrel";
  t.type = "button";
  t.setAttribute("aria-label", "Tønde – slå katten af tønden!");
  t.innerHTML = `<span class="eb-ic">🛢️</span><span class="eb-t">Slå katten af tønden!</span>`;
  b.appendChild(t);
  let hits = 0;
  const need = 5 + Math.floor(Math.random() * 4);
  t.addEventListener("click", (e) => {
    e.stopPropagation();
    hits++;
    t.classList.remove("hit");
    void t.offsetWidth;
    t.classList.add("hit");
    blip(220 + hits * 30);
    if (hits >= need) {
      t.remove();
      eggTune([523, 659, 784, 1047, 784, 1047], "triangle", 0.1, 0.08);
      eggRain(["🍬", "🍭", "🍫", "🐈", "🎉"], d, 50);
      eggBubble("Tønden er slået! 👑 Kattekonge eller kattedronning!", 6000);
    }
  });
  setTimeout(() => t.isConnected && t.remove(), 10 * 60000);
}

/* 13. Sidste skoledag før sommerferien */
function lastSchoolDayBeforeSummer(y = new Date().getFullYear()) {
  let start = null;
  try {
    const L = (typeof holCfg === "function" ? holCfg().list : []) || [];
    const j = L.find((h) => /sommer/i.test(h[0]) && String(h[1]).startsWith(String(y) + "-0"));
    if (j) start = new Date(j[1] + "T12:00:00");
  } catch (e) {}
  const d = start || new Date(y, 5, 27, 12); // uden ferieplan: lørdag omkring 27. juni
  do d.setDate(d.getDate() - 1);
  while (d.getDay() === 0 || d.getDay() === 6);
  return ymd(d);
}
function eggSummer() {
  fxCfg().sumY = new Date().getFullYear();
  save();
  eggBubble("God sommer! 🏖️", 6000);
  eggTune([523, 659, 784, 659, 880, 784], "sine", 0.16, 0.06);
}

