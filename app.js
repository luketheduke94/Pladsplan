"use strict";
/*
 * Pladsplanlægger – hovedprogram.
 *
 * Opbygning (sektionerne står i denne rækkefølge):
 *   data         klasser, lokaler og lagring i browseren (localStorage)
 *   undo         fortryd-funktion
 *   classes      flere klasser og lokaler
 *   students     elevlisten
 *   layout       bordopstilling i gitter og frie borde, geometri (hvem sidder ved siden af / tæt på)
 *   rules        regler og mærker
 *   weeks        uger og ferier
 *   solver       planlægning: lokal søgning med tilfældige bytninger, hårde og bløde regler
 *   view         2D (SVG), 3D (three.js), liste, grupper, statistik, tavlevisning, print og eksport
 *   save / load  gem og åbn filer, import af elevlister, fælles fil (File System Access API)
 *
 * Indstillinger for den konkrete udgave ligger i config.js.
 */
// Indstillinger kommer fra config.js, så samme kode kan bruges i flere udgaver.
const CFG = window.PLADSPLAN_CONFIG || {};
const STORE_KEY = CFG.storeKey || "pladsplan";
const EXAMPLE_STUDENTS = CFG.exampleStudents || [];
const EXAMPLE_AVOID = CFG.exampleAvoid || [];
const EXAMPLE_NAME = CFG.exampleClassName || "Eksempelklasse";
const IN_ARTIFACT = !!(window.claude && typeof window.claude.use === "function");
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
// Filer over 25 MB afvises, før de læses: en meget stor (eller ondsindet) fil kan ellers få siden til at gå i stå
const MAX_FILE_MB = 25;
function fileTooBig(f) {
  if (f && f.size > MAX_FILE_MB * 1024 * 1024) {
    // (planlæggerens egen besked i stedet for alert – så den lukkede iframe kun behøver udskrift)
    toast(`Filen “${f.name}” er for stor (${Math.round(f.size / 1048576)} MB). Programmet læser kun filer op til ${MAX_FILE_MB} MB.`, "bad");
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

const clone = (o) => JSON.parse(JSON.stringify(o));
// JSON fra filer og Klassehjælper: nøgler, der kan ændre JavaScripts egne objekter, fjernes,
// og elevnavne som "__proto__" eller "toString" (der bruges som nøgler i tællinger) sorteres fra
const BAD_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const safeParse = (txt) => JSON.parse(txt, (k, v) => (BAD_KEYS.has(k) ? undefined : v));
const isReservedName = (n) => typeof n !== "string" || n in Object.prototype || BAD_KEYS.has(n);
// Kopi af et importeret objekt med kun egne, ufarlige nøgler – bruges før Object.assign,
// så "__proto__" o.l. aldrig kan sætte en prototype (ekstra sikring oven på safeParse)
const ownObj = (o) => {
  const r = {};
  if (!o || typeof o !== "object" || Array.isArray(o)) return r;
  for (const k of Object.keys(o)) if (!BAD_KEYS.has(k)) r[k] = o[k];
  return r;
};

// ================= data =================
function presetLayout() {
  const cols = 16,
    rows = 4,
    cells = [];
  for (let r = 0; r < rows; r++) {
    const row = [];
    for (let c = 0; c < cols; c++)
      row.push((r < 3 ? c !== 4 && c !== 11 : c === 13 || c === 14) ? "u" : 0);
    cells.push(row);
  }
  return { rows, cols, cells, tableSize: 2, windows: "left", board: "top", numberFrom: "left" };
}
function emptyClass(name) {
  const L = presetLayout();
  return {
    id: Math.random().toString(36).slice(2),
    className: name || "Ny klasse",
    students: [],
    tags: [],
    presets: [],
    notes: "",
    layout: L,
    rules: {
      newNb: true,
      nbWeeks: 1,
      nbMode: "side",
      newSeat: true,
      mix: false,
      spread: true,
      rotate: true,
      avoid: [],
      together: [],
      place: [],
    },
    weeks: defaultWeeks(),
    plan: null,
    rooms: [{ name: "Klasselokale", layout: L, plan: null }],
    room: 0,
  };
}
function defaultWeeks() {
  const t = isoWeek(new Date());
  let w = t.w + 1,
    y = t.y;
  if (w > isoWeeksInYear(y)) {
    w = 1;
    y++;
  }
  const ey = t.w >= 26 ? t.y + 1 : t.y;
  return { startW: w, startY: y, endW: 25, endY: ey, hol: "42, 52, 53, 7, 12" };
}
function exampleClass() {
  const c = emptyClass(EXAMPLE_NAME);
  c.students = EXAMPLE_STUDENTS.slice();
  c.rules.avoid = clone(EXAMPLE_AVOID);
  if (CFG.exampleWeeks) c.weeks = clone(CFG.exampleWeeks);
  return c;
}
function normLayout(L) {
  L = Object.assign(presetLayout(), ownObj(L));
  L.cells = L.cells.map((r) => r.map((v) => (v === true ? "u" : v || 0)));
  if (L.numberStart !== "back") delete L.numberStart;
  if (Array.isArray(L.order)) L.order = L.order.filter((x) => typeof x === "string" && x.length <= 12).slice(0, 400);
  else delete L.order;
  if (L.order && !L.order.length) delete L.order;
  return L;
}
function normalizeClass(c) {
  const hadRooms = Array.isArray(c.rooms) && c.rooms.length > 0;
  c = Object.assign(emptyClass(c.className), ownObj(c));
  c.rules = Object.assign(emptyClass().rules, ownObj(c.rules));
  c.students = (Array.isArray(c.students) ? c.students : []).filter((n) => !isReservedName(n));
  if (!hadRooms) {
    c.rooms = [{ name: "Klasselokale", layout: c.layout, plan: c.plan }];
    c.room = 0;
  }
  if (!(c.room >= 0 && c.room < c.rooms.length)) c.room = 0;
  c.rooms.forEach((r) => {
    r.layout = normLayout(r.layout);
    if (r.plan && r.plan.weeks)
      r.plan.weeks.forEach((w) => {
        w.layout = w.layout ? normLayout(w.layout) : clone(r.layout);
      });
    else r.plan = null;
  });
  c.layout = c.rooms[c.room].layout;
  c.plan = c.rooms[c.room].plan;
  c.tags = c.tags || [];
  c.gender = c.gender || {};
  c.presets = c.presets || [];
  c.notes = c.notes || "";
  return c;
}
// Inde i Klassehjælper kører planlæggeren i en lukket iframe (sandbox uden samme oprindelse): den kan
// ikke nå Klassehjælpers vindue eller browserens lager. Startdata ligger i <script id="khBoot"
// type="application/json"> = { db: "json" | null, noLocal: true, tok, prefs, dark }, og al kontakt
// går gennem postMessage (se "bro til Klassehjælper" nederst).
const EMBED = document.documentElement.classList.contains("embed");
const PP_BOOT = (() => {
  try {
    const el = document.getElementById("khBoot");
    if (el) return safeParse(el.textContent);
  } catch (e) {}
  try {
    return (window.parent !== window && window.parent.__ppBoot) || null;
  } catch (e) {
    return null;
  }
})();
// browserens lager – eller, i den lukkede iframe, et lager i hukommelsen, hvor små visningsvalg
// (3D-kvalitet, animation, store navne) sendes til Klassehjælper og gemmes dér
const LS = (() => {
  try {
    const s = window.localStorage;
    s.getItem("x");
    return s;
  } catch (e) {
    const m = new Map(Object.entries((PP_BOOT && PP_BOOT.prefs) || {}));
    return {
      getItem: (k) => (m.has(k) ? m.get(k) : null),
      setItem: (k, v) => {
        m.set(k, String(v));
        if (typeof khPost === "function") khPost("pref", { k, v: String(v) });
      },
      removeItem: (k) => m.delete(k),
    };
  }
})();
let LOCAL_SAVE = !(PP_BOOT && PP_BOOT.noLocal);
function loadDB() {
  try {
    const t = PP_BOOT ? PP_BOOT.db : LS.getItem(STORE_KEY);
    if (!t) return null;
    const d = safeParse(t);
    if (d.classes) {
      d.classes = d.classes.map(normalizeClass);
      return d;
    }
    if (d.students) return { version: 2, classes: [normalizeClass(d)], cur: 0 };
  } catch (e) {}
  return null;
}
let DB = loadDB() || {
  version: 2,
  classes: [CFG.startWithExample ? exampleClass() : emptyClass(CFG.startClassName || "Min klasse")],
  cur: 0,
};
if (DB.cur >= DB.classes.length) DB.cur = 0;
let C = DB.classes[DB.cur];
function syncRoom() {
  if (C && C.rooms && C.rooms[C.room]) {
    C.rooms[C.room].layout = C.layout;
    C.rooms[C.room].plan = C.plan;
  }
}
function dbJson() {
  syncRoom();
  return JSON.stringify(DB, function (k, v) {
    return (k === "layout" || k === "plan") && this && Array.isArray(this.rooms) ? undefined : v;
  });
}
function persistLocal() {
  if (!LOCAL_SAVE) return;
  try {
    LS.setItem(STORE_KEY, dbJson());
  } catch (e) {}
}
if (!LOCAL_SAVE)
  try {
    LS.removeItem(STORE_KEY);
  } catch (e) {}
function persist() {
  persistLocal();
  if (typeof shDirty === "function") shDirty();
  // Når planlæggeren ligger inde i Klassehjælper, får Klassehjælper besked om ændringer.
  if (window.PP && window.PP.onChange)
    try {
      window.PP.onChange();
    } catch (e) {}
}
const roomName = () => (C.rooms[C.room] && C.rooms[C.room].name) || "";
const fullTitle = () => (C.className || "") + (C.rooms.length > 1 ? " – " + roomName() : "");

// ================= undo =================
let undoStack = [];
function checkpoint() {
  syncRoom();
  undoStack.push(JSON.stringify(C));
  if (undoStack.length > 40) undoStack.shift();
  $("btnUndo").disabled = false;
}
function undo() {
  if (!undoStack.length) return;
  gsel = null;
  pasteMode = false;
  C = JSON.parse(undoStack.pop());
  C.layout = C.rooms[C.room].layout;
  C.plan = C.rooms[C.room].plan;
  DB.classes[DB.cur] = C;
  persist();
  refreshAll(true);
  toast("Fortrudt.");
  $("btnUndo").disabled = !undoStack.length;
}
$("btnUndo").onclick = undo;
document.addEventListener("keydown", (e) => {
  if (
    (e.ctrlKey || e.metaKey) &&
    e.key.toLowerCase() === "z" &&
    !/INPUT|TEXTAREA/.test(document.activeElement.tagName)
  ) {
    e.preventDefault();
    undo();
  }
  if (e.key === "Escape") {
    if ($("rnd").style.display === "flex") return closeRnd();
    closeBoard();
  }
  if ($("board").style.display === "flex") {
    if (e.key === "ArrowLeft") stepWeek(-1, true);
    if (e.key === "ArrowRight") stepWeek(1, true);
  }
});

// ================= toast & files =================
function toast(msg, kind) {
  const d = document.createElement("div");
  d.className = kind === "bad" ? "warnbox" : kind === "info" ? "infobox" : "okbox";
  d.textContent = msg;
  $("toast").appendChild(d);
  setTimeout(() => d.remove(), 4200);
}
async function saveFile(name, text, mime) {
  if (IN_ARTIFACT) {
    try {
      const dl = await window.claude.use("downloads");
      if (dl) {
        await dl.save({ filename: name, data: text });
        return true;
      }
    } catch (e) {
      toast("Filen blev ikke gemt.", "bad");
      return false;
    }
    toast("Det er ikke muligt at gemme filer her. Brug HTML-filen i stedet.", "bad");
    return false;
  }
  const blob = new Blob([text], { type: mime });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 800);
  return true;
}
const safeName = (s) =>
  (s || "pladsplan")
    .replace(/ – /g, ", ")
    .replace(/[^\wæøåÆØÅ .-]/g, "")
    .trim() || "pladsplan";
function printHtml(title, bodyHtml) {
  const css = `body{font-family:system-ui,Segoe UI,sans-serif;margin:16px;color:#2f2e2b}.pg{page-break-after:always}.pg:last-child{page-break-after:auto}h3{margin:0 0 8px}table{border-collapse:collapse;width:100%;max-width:680px}td,th{border-bottom:1px solid #ccc;padding:4px 8px;text-align:left}svg{width:100%;height:auto}
  .cards{display:grid;grid-template-columns:1fr 1fr;gap:0}.card{border:1px dashed #999;height:66mm;display:flex;flex-direction:column;page-break-inside:avoid}.card .h{flex:1;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:30pt;text-align:center;padding:0 8px}.card .h small{font-size:12pt;font-weight:600;color:#7c6845;display:block}.card .flip{transform:rotate(180deg);border-bottom:1px dotted #bbb}`;
  if (IN_ARTIFACT) {
    const doc = `<!DOCTYPE html><html lang="da"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${css}</style></head><body>${bodyHtml}<script>window.onload=()=>setTimeout(()=>window.print(),300)<\/script></body></html>`;
    saveFile(safeName(title) + ".html", doc, "text/html").then((ok) => {
      if (ok) toast("Åbn den gemte fil – så kommer print-vinduet frem.", "info");
    });
    return;
  }
  $("printArea").innerHTML = `<style>${css}</style>` + bodyHtml;
  setTimeout(() => {
    try {
      window.print();
    } catch (e) {}
  }, 60);
}

// ================= classes =================
function renderClassSel() {
  $("classSel").innerHTML = DB.classes
    .map(
      (c, i) =>
        `<option value="${i}"${i === DB.cur ? " selected" : ""}>${esc(c.className || "(uden navn)")}</option>`,
    )
    .join("");
  $("className").value = C.className || "";
  $("roomSel").innerHTML = C.rooms
    .map(
      (r, i) =>
        `<option value="${i}"${i === C.room ? " selected" : ""}>${esc(r.name || "(uden navn)")}</option>`,
    )
    .join("");
  $("roomName").value = roomName();
  $("notes").value = C.notes || "";
}
function switchRoom(i) {
  syncRoom();
  C.room = i;
  C.layout = C.rooms[i].layout;
  C.plan = C.rooms[i].plan;
  persist();
  refreshAll(true);
}
$("roomSel").onchange = (e) => switchRoom(+e.target.value);
$("roomName").addEventListener("input", (e) => {
  C.rooms[C.room].name = e.target.value;
  persist();
  const o = $("roomSel").options[C.room];
  if (o) o.textContent = e.target.value || "(uden navn)";
});
$("btnAddRoom").onclick = () => {
  checkpoint();
  C.rooms.push({ name: "Lokale " + (C.rooms.length + 1), layout: clone(C.layout), plan: null });
  switchRoom(C.rooms.length - 1);
  showTab("lokale");
  toast("Nyt lokale oprettet med en kopi af bordopstillingen. Ret den til, og lav en plan.");
};
$("btnCopyRoom").onclick = () => {
  syncRoom();
  checkpoint();
  const R = C.rooms[C.room];
  C.rooms.push({ name: R.name + " – kopi", layout: clone(R.layout), plan: R.plan ? clone(R.plan) : null });
  switchRoom(C.rooms.length - 1);
  toast("Lokalet er kopieret med opstilling og plan. Giv kopien et navn under ⋯.");
};
$("btnDelRoom").onclick = () => {
  if (C.rooms.length < 2) {
    toast("Klassen skal have mindst ét lokale.", "bad");
    return;
  }
  checkpoint();
  C.rooms.splice(C.room, 1);
  C.room = 0;
  C.layout = C.rooms[0].layout;
  C.plan = C.rooms[0].plan;
  persist();
  refreshAll(true);
  toast("Lokalet er slettet. Brug Fortryd, hvis det var en fejl.");
};
$("notes").addEventListener("input", (e) => {
  C.notes = e.target.value;
  persist();
});
$("classSel").onchange = (e) => {
  DB.cur = +e.target.value;
  C = DB.classes[DB.cur];
  undoStack = [];
  $("btnUndo").disabled = true;
  persist();
  refreshAll(true);
};
$("className").addEventListener("input", (e) => {
  C.className = e.target.value;
  persist();
  const o = $("classSel").options[DB.cur];
  if (o) o.textContent = C.className || "(uden navn)";
});
$("btnAddClass").onclick = () => {
  const c = emptyClass("Ny klasse " + (DB.classes.length + 1));
  c.layout = clone(C.layout);
  c.rooms[0].layout = c.layout;
  c.weeks = clone(C.weeks);
  DB.classes.push(c);
  DB.cur = DB.classes.length - 1;
  C = c;
  undoStack = [];
  persist();
  refreshAll(true);
  showTab("elever");
  toast("Ny klasse oprettet. Skriv elevernes navne.");
};
$("btnCopyClass").onclick = () => {
  syncRoom();
  const c = clone(C);
  c.id = Math.random().toString(36).slice(2);
  c.className = (C.className || "Klasse") + " (kopi)";
  c.rooms.forEach((r) => (r.plan = null));
  c.layout = c.rooms[c.room].layout;
  c.plan = null;
  DB.classes.push(c);
  DB.cur = DB.classes.length - 1;
  C = c;
  undoStack = [];
  persist();
  refreshAll(true);
  toast("Klassen er kopieret – uden pladsplan.");
};
let delArmed = 0;
$("btnDelClass").onclick = () => {
  const b = $("btnDelClass");
  if (Date.now() - delArmed > 4000) {
    delArmed = Date.now();
    b.textContent = "Klik igen for at slette klassen";
    setTimeout(() => (b.textContent = "Slet klassen"), 4000);
    return;
  }
  delArmed = 0;
  b.textContent = "Slet klassen";
  closeMenus();
  DB.classes.splice(DB.cur, 1);
  if (!DB.classes.length) DB.classes.push(emptyClass("Ny klasse"));
  DB.cur = 0;
  C = DB.classes[0];
  undoStack = [];
  persist();
  refreshAll(true);
  toast("Klassen er slettet.");
};

// ================= tabs =================
document.querySelectorAll("#tabs button").forEach((b) => (b.onclick = () => showTab(b.dataset.t)));
function showTab(t) {
  document
    .querySelectorAll("#tabs button")
    .forEach((b) => b.classList.toggle("on", b.dataset.t === t));
  document
    .querySelectorAll("main section")
    .forEach((s) => s.classList.toggle("on", s.id === "s-" + t));
  if (t === "elever") renderStudents();
  if (t === "regler") renderRules();
  if (t === "vis") renderView();
  if (t === "uger") renderWeeksInfo();
  if (t === "lokale") renderLokale();
}

// ================= students =================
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

function namesShorten() {
  const raw = $("students").value.split(/\r?\n/);
  const r = shortNames(raw);
  const same =
    r.names.join("\n") ===
    raw
      .map((x) => x.trim())
      .filter(Boolean)
      .join("\n");
  if (same) return;
  checkpoint();
  C.students = r.names;
  persist();
  renderStudents();
  const bits = [];
  if (r.cut) bits.push(`efternavne fjernet for ${r.cut} ${r.cut === 1 ? "elev" : "elever"}`);
  if (r.tagged) bits.push(`${r.tagged} med samme fornavn har fået forbogstav`);
  if (bits.length) toast("✂️ " + bits.join(" · ").replace(/^./, (c) => c.toUpperCase()));
  if (r.unknown.length)
    toast(
      `Der er flere, der hedder ${r.unknown.join(", ")}. Skriv selv forbogstavet ved den, der mangler.`,
      "bad",
    );
}
$("students").addEventListener("paste", () => setTimeout(namesShorten, 0));
$("students").addEventListener("change", namesShorten);
function cleanNames() {
  return $("students")
    .value.split(/\r?\n/)
    .map((s) => s.replace(/\t.*/, "").trim())
    .filter((s) => s && !isReservedName(s));
}
function renderStudents() {
  $("students").value = C.students.join("\n");
  updateStudentInfo();
}
function updateStudentInfo() {
  const names = C.students;
  if (!names.length) {
    $("studentCount").textContent = "Ingen elever endnu";
    $("studentWarn").innerHTML =
      `<div class="infobox"><b>Kom i gang</b><br>1. Skriv eller indsæt elevernes navne, eller hent dem fra et regneark.<br>2. Tegn lokalet under <b>Lokale</b>.<br>3. Tilføj regler, og lav planen under <b>Uger og plan</b>.<br><br>Alt gemmes kun i din egen browser. Brug <b>Fil → Gem fil</b> for at tage en kopi.</div>`;
    return;
  }
  const dup = names.filter((n, i) => names.indexOf(n) !== i);
  const seats = geometry(C.layout).n;
  $("studentCount").textContent = names.length + " elever · " + seats + " pladser";
  let h = "";
  if (dup.length)
    h += `<div class="warnbox">Disse navne står flere gange: ${esc([...new Set(dup)].join(", "))}. Giv dem et ekstra bogstav.</div>`;
  if (names.length > seats)
    h += `<div class="warnbox">Der er flere elever (${names.length}) end pladser (${seats}). Tilføj pladser under Lokale.</div>`;
  $("studentWarn").innerHTML = h;
}
let studentCk = false;
$("students").addEventListener("focus", () => {
  studentCk = false;
});
$("students").addEventListener("input", () => {
  if (!studentCk) {
    checkpoint();
    studentCk = true;
  }
  C.students = cleanNames();
  persist();
  updateStudentInfo();
});
$("btnSort").onclick = () => {
  checkpoint();
  C.students = cleanNames().sort((a, b) => a.localeCompare(b, "da"));
  renderStudents();
  persist();
};

// ================= layout & geometry =================
const isSeat = (v) => v === "u" || v === "d" || v === "l" || v === "r";
// Farver til tegningerne. Et design kan overskrive dem med window.PLADSPLAN_THEME.
const THEME = Object.assign(
  {
    room: "#fbfaf8",
    roomLine: "#dcd6cb",
    board: "#4a5a4f",
    boardText: "#ffffff",
    window: "#bfd0dc",
    desk: "#e4d5b7",
    deskByRow: null, // fx ["#ffd6a5", "#caffbf"]: bordene får en farve pr. række
    deskLine: "#c4ae86",
    deskDash: "#cdbb98",
    seatNo: "#7c6845",
    chair: "#5c5a55",
    name: "#2f2e2b",
    halo: "#fbfaf8",
    hit: "#f1ddd4",
    hitLine: "#b0654f",
    pick: "#dde6ee",
    pickLine: "#5b7083",
    furnLabel: "#6c6a64",
    bg3d: "#f3f1ec",
    floor3d: "#b5b0a6",
    wall3d: "#f3efe4",
    chair3d: "#4a4844",
    legs3d: "#9aa0a6",
    groups: [
      "#ead9c2",
      "#d7e3d2",
      "#d6e0ea",
      "#e8d8de",
      "#dfd9ea",
      "#ece5c6",
      "#d3e5e1",
      "#ead4cd",
      "#e0e4cb",
      "#ddd8cf",
    ],
    stats: ["#edf2ec", "#d5e2d4", "#efe3c4", "#e9cfc4"],
    furn: {},
  },
  window.PLADSPLAN_THEME || {},
);
// Print og filer bruger altid lyse farver, også når skærmen bruger et mørkt design.
const THEME_SCREEN = Object.assign({}, THEME);
const THEME_PRINT = Object.assign(
  {},
  THEME,
  {
    room: "#ffffff",
    roomLine: "#cccccc",
    board: "#4a5a4f",
    boardText: "#ffffff",
    window: "#bfd0dc",
    deskLine: "#b9a57f",
    deskDash: "#c9b892",
    seatNo: "#6b5a3a",
    chair: "#666666",
    name: "#222222",
    halo: "#ffffff",
    furnLabel: "#666666",
  },
  THEME.print || {},
);
function printSvg(wk, opt) {
  Object.assign(THEME, THEME_PRINT);
  try {
    // udskrifter viser den faste plan – ikke dagens fravær
    return svg2d(wk, Object.assign({}, opt, { print: true }));
  } finally {
    Object.assign(THEME, THEME_SCREEN);
  }
}
const deskColor = (G, t) =>
  THEME.deskByRow && t.seats.length
    ? THEME.deskByRow[(G.rowIdx[t.seats[0]] - 1) % THEME.deskByRow.length]
    : THEME.desk;
// Inventar: tæller ikke som pladser. w/d/h er standardmål i meter (bredde, dybde, højde).
const FURN = {
  D: { name: "Dør", short: "Dør", label: "DØR", color: "#b39279", w: 0.6, d: 0.76, h: 2.0 },
  T: { name: "Lærerbord", short: "L", label: "LÆRER", color: "#8d97a0", w: 1.1, d: 0.6, h: 0.75 },
  M: {
    name: "Smartboard",
    short: "SB",
    label: "SMARTBOARD",
    color: "#3f4d58",
    w: 1.6,
    d: 0.12,
    h: 1.0,
  },
  B: { name: "Reol", short: "Re", label: "REOL", color: "#a48f70", w: 0.9, d: 0.4, h: 1.6 },
  K: { name: "Skab", short: "Sk", label: "SKAB", color: "#958877", w: 0.8, d: 0.55, h: 1.9 },
  W: { name: "Vask", short: "Va", label: "VASK", color: "#9fb3bf", w: 0.6, d: 0.5, h: 0.9 },
  G: {
    name: "Grupperum / sofa",
    short: "So",
    label: "SOFA",
    color: "#b4a3b8",
    w: 1.6,
    d: 0.8,
    h: 0.8,
  },
  P: { name: "Plante", short: "Pl", label: "PLANTE", color: "#86a07f", w: 0.5, d: 0.5, h: 1.1 },
  R: { name: "Rundt bord", short: "Rb", label: "RUNDT BORD", color: "#c9a77c", w: 1.1, d: 1.1, h: 0.75 },
  C: { name: "Computerbord", short: "PC", label: "COMPUTER", color: "#a7b4c2", w: 1.6, d: 0.7, h: 0.75 },
  H: { name: "Garderobe / knager", short: "Ga", label: "GARDEROBE", color: "#a48f70", w: 1.8, d: 0.4, h: 1.7 },
  L: { name: "Læsehjørne / tæppe", short: "Læ", label: "LÆSEHJØRNE", color: "#c98f7b", w: 2.0, d: 1.6, h: 0.02 },
  F: { name: "Whiteboard / flipover", short: "WB", label: "WHITEBOARD", color: "#8fa3b5", w: 1.2, d: 0.5, h: 1.85 },
  X: { name: "Andet", short: "–", label: "", color: "#bdb6aa", w: 0.7, d: 0.7, h: 0.8 },
};
for (const k in THEME.furn || {}) if (FURN[k]) FURN[k].color = THEME.furn[k];
const isFurn = (v) => !!FURN[v];
const FACE_BOARD = { top: "u", bottom: "d", left: "l", right: "r" };
function distFromBoard(L, r, c) {
  return L.board === "bottom"
    ? L.rows - 1 - r
    : L.board === "left"
      ? c
      : L.board === "right"
        ? L.cols - 1 - c
        : r;
}
function lateral(L, r, c) {
  const v = L.board === "left" || L.board === "right" ? r : c;
  return L.numberFrom === "right" ? -v : v;
}
function layoutSeats(L) {
  const out = [];
  for (let r = 0; r < L.rows; r++)
    for (let c = 0; c < L.cols; c++) {
      const v = L.cells[r] && L.cells[r][c];
      if (isSeat(v)) out.push({ r, c, f: v });
    }
  const sg = L.numberStart === "back" ? -1 : 1;
  out.sort(
    (a, b) =>
      sg * (distFromBoard(L, a.r, a.c) - distFromBoard(L, b.r, b.c)) ||
      lateral(L, a.r, a.c) - lateral(L, b.r, b.c),
  );
  const res = applyOrder(out, L.order, (s) => s.r + "," + s.c);
  res.forEach((s, i) => (s.no = i + 1));
  return res;
}
// Lærerens egen nummerering: pladserne i L.order får numrene 1, 2, 3 …; resten følger efter i den
// automatiske rækkefølge. En plads hedder "række,kolonne" (gitter) eller "bord:plads" (frit).
function applyOrder(list, order, idf) {
  if (!Array.isArray(order) || !order.length) return list;
  const pos = new Map(order.map((id, i) => [id, i]));
  const a = list.filter((s) => pos.has(idf(s))).sort((x, y) => pos.get(idf(x)) - pos.get(idf(y)));
  return a.concat(list.filter((s) => !pos.has(idf(s))));
}
const geoCache = new Map();
const CW = 0.7,
  CH = 1.3,
  ROT = { u: 0, r: 90, d: 180, l: 270 };
function rotv(x, y, deg) {
  const a = (deg * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a);
  return [x * c - y * s, x * s + y * c];
}
function seatWorld(t, k) {
  const lx = (k - (t.n - 1) / 2) * (t.len / t.n),
    co = t.depth / 2 + 0.22;
  const d = rotv(lx, 0, t.rot),
    c = rotv(lx, co, t.rot);
  return { dx: t.cx + d[0], dy: t.cy + d[1], px: t.cx + c[0], py: t.cy + c[1], lx, co };
}
function geometry(L) {
  const sig = JSON.stringify([
    L.mode,
    L.cells,
    L.free,
    L.objs,
    L.roomW,
    L.roomH,
    L.board,
    L.numberFrom,
    L.numberStart,
    L.order,
    L.tableSize,
    L.windows,
  ]);
  if (geoCache.has(sig)) return geoCache.get(sig);
  const g = L.mode === "free" ? geoFree(L) : geoGrid(L);
  if (geoCache.size > 300) geoCache.clear();
  geoCache.set(sig, g);
  return g;
}
function geoGrid(L) {
  const seats = layoutSeats(L),
    n = seats.length;
  const horiz = (f) => f === "u" || f === "d";
  const side = [],
    close = [];
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const a = seats[i],
        b = seats[j],
        dr = Math.abs(a.r - b.r),
        dc = Math.abs(a.c - b.c);
      if (dr <= 1 && dc <= 1) close.push([i, j]);
      if (
        a.f === b.f &&
        ((horiz(a.f) && dr === 0 && dc === 1) || (!horiz(a.f) && dc === 0 && dr === 1))
      )
        side.push([i, j]);
    }
  const adj = Array.from({ length: n }, () => []);
  side.forEach(([i, j]) => {
    adj[i].push(j);
    adj[j].push(i);
  });
  const seen = new Array(n).fill(false),
    tableOf = new Array(n).fill(-1),
    tables = [];
  const ts = +L.tableSize || 1;
  for (let i = 0; i < n; i++) {
    if (seen[i]) continue;
    const chain = [];
    const st = [i];
    seen[i] = true;
    while (st.length) {
      const k = st.pop();
      chain.push(k);
      for (const m of adj[k])
        if (!seen[m]) {
          seen[m] = true;
          st.push(m);
        }
    }
    const h = horiz(seats[i].f);
    chain.sort((a, b) => (h ? seats[a].c - seats[b].c : seats[a].r - seats[b].r));
    if (L.numberFrom === "right") chain.reverse();
    for (let k = 0; k < chain.length; k += ts) {
      const t = chain.slice(k, k + ts);
      t.forEach((x) => (tableOf[x] = tables.length));
      tables.push(t);
    }
  }
  const tablePairs = side.filter(([i, j]) => tableOf[i] === tableOf[j]);
  const dists = [...new Set(seats.map((s) => distFromBoard(L, s.r, s.c)))].sort((a, b) => a - b);
  const rowIdx = seats.map((s) => dists.indexOf(distFromBoard(L, s.r, s.c)) + 1);
  const nRows = dists.length;
  const depth = seats.map((s, i) => (nRows > 1 ? (rowIdx[i] - 1) / (nRows - 1) : 0.5));
  let win = null;
  if (L.windows !== "none") {
    const lat = seats.map((s) =>
      L.windows === "left" ? s.c : L.windows === "right" ? -s.c : L.windows === "top" ? s.r : -s.r,
    );
    const mn = Math.min(...lat),
      mx = Math.max(...lat);
    win = lat.map((v) => (mx > mn ? (v - mn) / (mx - mn) : 0.5));
  }
  // hvor de vandrette borde står i hver række (top og bund i feltet): "u" øverst, "d" nederst
  const rowBand = {};
  seats.forEach((s) => {
    if (s.f === "u") rowBand[s.r] = [0.02, 0.62];
    else if (s.f === "d" && !rowBand[s.r]) rowBand[s.r] = [CH - 0.62, CH - 0.02];
  });
  const placed = tables.map((t) => {
    const f = seats[t[0]].f;
    if (horiz(f)) {
      const cs = t.map((i) => seats[i].c),
        mn = Math.min(...cs),
        mx = Math.max(...cs),
        r = seats[t[0]].r;
      const ord = t.slice().sort((a, b) => seats[a].c - seats[b].c);
      if (f === "d") ord.reverse();
      return {
        cx: ((mn + mx + 1) / 2) * CW,
        cy: r * CH + (f === "u" ? 0.32 : CH - 0.32),
        rot: ROT[f],
        n: t.length,
        len: (mx - mn + 1) * CW - 0.04,
        depth: 0.6,
        seats: ord,
      };
    }
    const rs = t.map((i) => seats[i].r),
      mn = Math.min(...rs),
      mx = Math.max(...rs),
      c = seats[t[0]].c;
    const ord = t.slice().sort((a, b) => seats[a].r - seats[b].r);
    if (f === "l") ord.reverse();
    // Lodrette borde har samme bredde pr. elev som alle andre borde (0,7 m) – ikke rækkens dybde (1,3 m).
    // Bordet flugter med de vandrette borde i samme række: med bunden i sidste række, ellers toppen i første.
    const len = t.length * CW - 0.04,
      top = mn * CH,
      bot = (mx + 1) * CH;
    let cy;
    if (rowBand[mx]) cy = mx * CH + rowBand[mx][1] - len / 2;
    else if (rowBand[mn]) cy = mn * CH + rowBand[mn][0] + len / 2;
    else cy = (top + bot) / 2;
    return {
      cx: c * CW + (f === "r" ? CW - 0.22 : 0.22),
      cy,
      rot: ROT[f],
      n: t.length,
      len,
      depth: 0.42,
      seats: ord,
    };
  });
  const pos = new Array(n);
  placed.forEach((t, ti) => {
    for (let k = 0; k < t.n; k++) pos[t.seats[k]] = Object.assign(seatWorld(t, k), { t: ti, k });
  });
  const objs = gridObjects(L);
  return {
    seats,
    n,
    side,
    close,
    tables,
    tableOf,
    tablePairs,
    rowIdx,
    nRows,
    depth,
    win,
    placed,
    pos,
    objs,
    W: L.cols * CW,
    H: L.rows * CH,
  };
}
// Samler inventar i gitteret: flere felter ved siden af hinanden med samme slags bliver ét stykke.
function gridObjects(L) {
  const used = new Set(),
    objs = [];
  const at = (r, c) => (L.cells[r] ? L.cells[r][c] : 0);
  for (let r = 0; r < L.rows; r++)
    for (let c = 0; c < L.cols; c++) {
      const v = at(r, c);
      if (!isFurn(v) || used.has(r + "," + c)) continue;
      let len = 1;
      while (at(r, c + len) === v && !used.has(r + "," + (c + len))) len++;
      if (len > 1) {
        for (let k = 0; k < len; k++) used.add(r + "," + (c + k));
        objs.push({
          type: v,
          x: (c + len / 2) * CW,
          y: (r + 0.5) * CH,
          w: len * CW - 0.06,
          rot: 0,
        });
        continue;
      }
      let vl = 1;
      while (at(r + vl, c) === v && !used.has(r + vl + "," + c)) vl++;
      for (let k = 0; k < vl; k++) used.add(r + k + "," + c);
      if (vl > 1)
        objs.push({ type: v, x: (c + 0.5) * CW, y: (r + vl / 2) * CH, w: vl * CH - 0.06, rot: 90 });
      else objs.push({ type: v, x: (c + 0.5) * CW, y: (r + 0.5) * CH, rot: 0 });
    }
  return objs;
}
function furnSize(o) {
  const f = FURN[o.type] || FURN.X;
  return { w: o.w || f.w, d: o.d || f.d, h: f.h };
}
function geoFree(L) {
  const W = +L.roomW || 8,
    H = +L.roomH || 6;
  const raw = [];
  const placed = (L.free || []).map((t) => ({
    cx: t.x,
    cy: t.y,
    rot: ((t.rot % 360) + 360) % 360,
    n: t.n,
    len: t.n * CW - 0.04,
    depth: 0.6,
    seats: [],
  }));
  placed.forEach((t, ti) => {
    for (let k = 0; k < t.n; k++) raw.push(Object.assign(seatWorld(t, k), { t: ti, k }));
  });
  const dist = (p) =>
    L.board === "bottom"
      ? H - p.py
      : L.board === "left"
        ? p.px
        : L.board === "right"
          ? W - p.px
          : p.py;
  const lat = (p) => {
    const v = L.board === "left" || L.board === "right" ? p.py : p.px;
    return L.numberFrom === "right" ? -v : v;
  };
  let row = 0,
    prev = null;
  raw
    .slice()
    .sort((a, b) => dist(a) - dist(b))
    .forEach((p) => {
      const d = dist(p);
      if (prev !== null && d - prev > 0.45) row++;
      p.row = row;
      prev = d;
    });
  const sg = L.numberStart === "back" ? -1 : 1;
  raw.sort((a, b) => sg * (a.row - b.row) || lat(a) - lat(b));
  const ord = applyOrder(raw, L.order, (p) => p.t + ":" + p.k).slice();
  raw.length = 0;
  raw.push(...ord);
  const n = raw.length;
  raw.forEach((p, i) => {
    placed[p.t].seats[p.k] = i;
  });
  const fr = (a, b) => rotv(b.px - a.px, b.py - a.py, -placed[a.t].rot);
  const angd = (a, b) => {
    const d = Math.abs(placed[a.t].rot - placed[b.t].rot) % 360;
    return d > 180 ? 360 - d : d;
  };
  const inb = (f) => Math.abs(f[0]) <= 1.0 && Math.abs(f[1]) <= 2.1;
  const side = [],
    close = [];
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const a = raw[i],
        b = raw[j];
      if (a.t === b.t) {
        if (Math.abs(a.k - b.k) === 1) side.push([i, j]);
      } else if (angd(a, b) <= 25) {
        const f = fr(a, b);
        if (Math.abs(f[1]) < 0.35 && Math.abs(f[0]) < 0.95) side.push([i, j]);
      }
      if (Math.hypot(a.px - b.px, a.py - b.py) < 2.3 && (inb(fr(a, b)) || inb(fr(b, a))))
        close.push([i, j]);
    }
  const tables = placed.map((t) => t.seats.slice());
  const tableOf = raw.map((p) => p.t);
  const tablePairs = side.filter(([i, j]) => tableOf[i] === tableOf[j]);
  const nRows = row + 1,
    rowIdx = raw.map((p) => p.row + 1),
    depth = raw.map((p) => (nRows > 1 ? p.row / (nRows - 1) : 0.5));
  let win = null;
  if (L.windows !== "none" && n) {
    const lt = raw.map((p) =>
      L.windows === "left"
        ? p.px
        : L.windows === "right"
          ? -p.px
          : L.windows === "top"
            ? p.py
            : -p.py,
    );
    const mn = Math.min(...lt),
      mx = Math.max(...lt);
    win = lt.map((v) => (mx > mn ? (v - mn) / (mx - mn) : 0.5));
  }
  return {
    seats: raw.map((p, i) => ({ no: i + 1 })),
    n,
    side,
    close,
    tables,
    tableOf,
    tablePairs,
    rowIdx,
    nRows,
    depth,
    win,
    placed,
    pos: raw,
    objs: L.objs || [],
    W,
    H,
  };
}
const layoutSig = (L) =>
  JSON.stringify([
    L.mode,
    L.mode === "free" ? [L.free, L.roomW, L.roomH] : L.cells,
    L.board,
    L.numberFrom,
    L.numberStart,
    L.order,
    L.tableSize,
  ]);
// lokalet uden nummereringen – til at se, om en uges plan står i det samme lokale
const physSig = (L) => JSON.stringify([L.mode, L.mode === "free" ? [L.free, L.roomW, L.roomH] : L.cells, L.tableSize]);
function seatIds(L) {
  const G = geometry(L);
  return L.mode === "free" ? G.pos.map((p) => p.t + ":" + p.k) : G.seats.map((s) => s.r + "," + s.c);
}
// Ny nummerering (change ændrer C.layout). Eleverne bliver på deres pladser: planens uger i samme
// lokale og "fast plads"-regler får de nye numre.
function renumber(change) {
  const old = clone(C.layout),
    oldIds = seatIds(old);
  change(C.layout);
  const newIds = seatIds(C.layout);
  const to = (no) => {
    const k = newIds.indexOf(oldIds[no - 1]);
    return k >= 0 ? k + 1 : no;
  };
  (C.rules.place || []).forEach((p) => {
    if (p.type === "fixed" && p.val >= 1 && p.val <= oldIds.length) p.val = to(p.val);
  });
  const ps = physSig(old);
  ((C.plan && C.plan.weeks) || []).forEach((w) => {
    if (!w || !w.layout || physSig(w.layout) !== ps || !w.seats) return;
    const wIds = seatIds(w.layout),
      s = {};
    for (const k of Object.keys(w.seats)) {
      const nn = newIds.indexOf(wIds[+k - 1]) + 1;
      s[nn > 0 ? nn : k] = w.seats[k];
    }
    w.seats = s;
    w.layout = clone(C.layout);
  });
}

// ---------- 🔢 nummerér selv ----------
let numPick = null;
function openNumDlg() {
  if (!geometry(C.layout).n) return toast("Lav først nogle pladser i lokalet.", "bad");
  numPick = [];
  $("numDlg").style.display = "flex";
  renderNumDlg();
}
function closeNumDlg() {
  numPick = null;
  $("numDlg").style.display = "none";
}
function renderNumDlg() {
  const G = geometry(C.layout),
    P = numPick;
  $("numSvg").innerHTML = svg2d(
    { layout: C.layout, seats: {} },
    { hits: true, seatLabel: (i) => (P.includes(i) ? P.indexOf(i) + 1 : "·"), seatFill: (i) => (P.includes(i) ? THEME.pick : null) },
  );
  $("numInfo").innerHTML = P.length
    ? `<b>${P.length} af ${G.n}</b> pladser har fået et nummer. Klik på den plads, der skal være nr. <b>${P.length + 1}</b>${P.length < G.n ? "" : " – alle har et nummer"}. Klik på en nummereret plads for at fjerne den.`
    : `Klik på pladserne i den rækkefølge, de skal have numre – først nr. 1, så nr. 2 osv. Pladser, du ikke klikker på, får numrene bagefter i den automatiske rækkefølge. Eleverne bliver siddende, hvor de sidder.`;
  $("numUndo").disabled = !P.length;
  $("numReset").disabled = !P.length;
  $("numSave").disabled = !P.length;
}
$("numSvg").onclick = (e) => {
  const h = e.target.closest("[data-s]");
  if (!h || !numPick) return;
  const i = +h.dataset.s,
    k = numPick.indexOf(i);
  if (k >= 0) numPick.splice(k, 1);
  else numPick.push(i);
  renderNumDlg();
};
$("numUndo").onclick = () => (numPick.pop(), renderNumDlg());
$("numReset").onclick = () => ((numPick = []), renderNumDlg());
$("numRev").onclick = () => {
  numPick = [...Array(geometry(C.layout).n).keys()].reverse();
  renderNumDlg();
};
$("numClose").onclick = closeNumDlg;
$("numDlg").onclick = (e) => {
  if (e.target.id === "numDlg") closeNumDlg();
};
function numApply(order) {
  checkpoint();
  renumber((L) => {
    if (order) L.order = order;
    else delete L.order;
  });
  closeNumDlg();
  layoutChanged();
  renderView();
}
$("numSave").onclick = () => {
  const ids = seatIds(C.layout),
    rest = ids.filter((_, i) => !numPick.includes(i));
  numApply(numPick.map((i) => ids[i]).concat(rest));
  toast("Pladserne har fået dine numre. Eleverne sidder samme sted.");
};
$("numAuto").onclick = () => {
  numApply(null);
  toast("Pladserne nummereres automatisk igen. Eleverne sidder samme sted.");
};
$("btnNumOwn").onclick = $("btnNumTop").onclick = openNumDlg;

const ARROW = { u: "↑", d: "↓", l: "←", r: "→" };
let tool = "u",
  painting = null;
function updateToolLabels() {
  const fb = FACE_BOARD[C.layout.board];
  const base = { u: "↑ Op", d: "↓ Ned", l: "← Venstre", r: "→ Højre" };
  document.querySelectorAll(".tool").forEach((b) => {
    const f = b.dataset.f;
    if (!base[f]) return;
    // Knapper med data-icon viser kun pilen; teksten står i værktøjstippet.
    if (b.dataset.icon !== undefined) {
      b.title = base[f] + (f === fb ? " (mod tavlen)" : "");
      b.classList.toggle("toboard", f === fb);
    } else b.textContent = base[f] + (f === fb ? " (mod tavlen)" : "");
  });
}
function setTool(t) {
  tool = t;
  document.querySelectorAll(".tool").forEach((x) => x.classList.toggle("on", x.dataset.f === t));
  $("mFurn").classList.toggle("on", isFurn(t));
  const fs = $("furnSum");
  if (fs.dataset.icon !== undefined)
    fs.innerHTML = "🪴<small>" + esc(isFurn(t) ? FURN[t].name : "Inventar") + "</small>";
  else fs.textContent = isFurn(t) ? "Inventar: " + FURN[t].name : "Inventar";
  if (t !== "SEL") {
    gsel = null;
    pasteMode = false;
  }
  paintSelection();
}
document.querySelectorAll(".tool").forEach((b) => (b.onclick = () => setTool(b.dataset.f)));
const furnMenu = (attr) =>
  Object.entries(FURN)
    .map(
      ([k, f]) =>
        `<button ${attr}="${k}"><span class="furnitem" style="background:${f.color}"></span>${f.name}</button>`,
    )
    .join("");
$("furnPop").innerHTML = furnMenu("data-furn");
$("furnPop").addEventListener("click", (e) => {
  const b = e.target.closest("[data-furn]");
  if (b) setTool(b.dataset.furn);
});

// ----- markering i gitteret -----
let gsel = null, // {r0,c0,r1,c1}
  selDrag = null,
  clip = null,
  pasteMode = false;
const inSel = (r, c) => gsel && r >= gsel.r0 && r <= gsel.r1 && c >= gsel.c0 && c <= gsel.c1;
function normSel(a, b) {
  return {
    r0: Math.min(a.r, b.r),
    r1: Math.max(a.r, b.r),
    c0: Math.min(a.c, b.c),
    c1: Math.max(a.c, b.c),
  };
}
function paintSelection(target) {
  const g = $("grid");
  const hasSel = !!gsel && tool === "SEL";
  $("selSlot").style.display = tool === "SEL" ? "" : "none";
  $("selBar").style.display = hasSel && !pasteMode ? "flex" : "none";
  $("pasteBar").style.display = pasteMode ? "flex" : "none";
  $("selHint").style.display = tool === "SEL" && !hasSel && !pasteMode ? "flex" : "none";
  if (!g) return;
  g.querySelectorAll(".cell").forEach((d) => {
    const r = +d.dataset.r,
      c = +d.dataset.c;
    d.classList.toggle("sel", hasSel && inSel(r, c));
    d.classList.toggle(
      "target",
      !!target && r >= target.r0 && r <= target.r1 && c >= target.c0 && c <= target.c1,
    );
  });
  if (hasSel) {
    let n = 0;
    for (let r = gsel.r0; r <= gsel.r1; r++)
      for (let c = gsel.c0; c <= gsel.c1; c++) if (isSeat(C.layout.cells[r][c])) n++;
    $("selInfo").textContent =
      `Markeret: ${gsel.r1 - gsel.r0 + 1} × ${gsel.c1 - gsel.c0 + 1} felter, ${n} pladser`;
  }
}
// Flytter/ændrer indholdet af markeringen. place(r, c, v) -> [nr, nc, nv]. Overskriver aldrig noget uden for markeringen.
function transformSel(place, newSel) {
  const L = C.layout,
    items = [];
  for (let r = gsel.r0; r <= gsel.r1; r++)
    for (let c = gsel.c0; c <= gsel.c1; c++) if (L.cells[r][c]) items.push([r, c, L.cells[r][c]]);
  const moved = items.map(([r, c, v]) => place(r, c, v));
  for (const [r, c] of moved)
    if (r < 0 || c < 0 || r >= L.rows || c >= L.cols) {
      toast("Det er der ikke plads til i gitteret. Tilføj en række eller kolonne først.", "bad");
      return false;
    }
  for (const [r, c] of moved)
    if (L.cells[r][c] && !inSel(r, c)) {
      toast("Der står allerede noget dér. Flyt eller slet det først.", "bad");
      return false;
    }
  checkpoint();
  for (const [r, c] of items) L.cells[r][c] = 0;
  for (const [r, c, v] of moved) L.cells[r][c] = v;
  gsel = newSel;
  layoutChanged();
  return true;
}
const TURN = { u: "d", d: "u", l: "r", r: "l" },
  CW90 = { u: "r", r: "d", d: "l", l: "u" },
  MIRROR = { l: "r", r: "l", u: "u", d: "d" };
function selAction(a) {
  if (!gsel) return;
  const L = C.layout,
    s = gsel,
    h = s.r1 - s.r0,
    w = s.c1 - s.c0;
  const shift = (dr, dc) =>
    transformSel((r, c, v) => [r + dr, c + dc, v], {
      r0: s.r0 + dr,
      r1: s.r1 + dr,
      c0: s.c0 + dc,
      c1: s.c1 + dc,
    });
  if (a === "left") shift(0, -1);
  if (a === "right") shift(0, 1);
  if (a === "up") shift(-1, 0);
  if (a === "down") shift(1, 0);
  if (a === "turn") transformSel((r, c, v) => [s.r0 + s.r1 - r, s.c0 + s.c1 - c, TURN[v] || v], s);
  if (a === "mirror") transformSel((r, c, v) => [r, s.c0 + s.c1 - c, MIRROR[v] || v], s);
  if (a === "rot")
    transformSel((r, c, v) => [s.r0 + (c - s.c0), s.c0 + (h - (r - s.r0)), CW90[v] || v], {
      r0: s.r0,
      r1: s.r0 + w,
      c0: s.c0,
      c1: s.c0 + h,
    });
  if (a === "del") {
    checkpoint();
    for (let r = s.r0; r <= s.r1; r++) for (let c = s.c0; c <= s.c1; c++) L.cells[r][c] = 0;
    layoutChanged();
  }
  if (a === "copy") {
    clip = [];
    for (let r = s.r0; r <= s.r1; r++) clip.push(L.cells[r].slice(s.c0, s.c1 + 1));
    pasteMode = true;
    paintSelection();
  }
  if (a === "delrows") {
    if (h + 1 >= L.rows) return toast("Lokalet skal have mindst én række.", "bad");
    checkpoint();
    L.cells.splice(s.r0, h + 1);
    L.rows -= h + 1;
    gsel = null;
    layoutChanged();
  }
  if (a === "delcols") {
    if (w + 1 >= L.cols) return toast("Lokalet skal have mindst én kolonne.", "bad");
    checkpoint();
    L.cells.forEach((row) => row.splice(s.c0, w + 1));
    L.cols -= w + 1;
    gsel = null;
    layoutChanged();
  }
  if (a === "none") {
    gsel = null;
    paintSelection();
  }
}
$("selBar").addEventListener("click", (e) => {
  const b = e.target.closest("[data-sa]");
  if (!b) return;
  closeMenus();
  selAction(b.dataset.sa);
});
$("pasteCancel").onclick = () => {
  pasteMode = false;
  paintSelection();
};
function pasteAt(r0, c0) {
  const L = C.layout,
    hh = clip.length,
    ww = clip[0].length;
  if (r0 + hh > L.rows || c0 + ww > L.cols)
    return toast(
      "Kopien kan ikke være der. Vælg et felt længere oppe eller til venstre, eller tilføj rækker/kolonner.",
      "bad",
    );
  for (let i = 0; i < hh; i++)
    for (let j = 0; j < ww; j++)
      if (clip[i][j] && L.cells[r0 + i][c0 + j])
        return toast("Der står allerede noget, hvor kopien skal ligge.", "bad");
  checkpoint();
  for (let i = 0; i < hh; i++)
    for (let j = 0; j < ww; j++) if (clip[i][j]) L.cells[r0 + i][c0 + j] = clip[i][j];
  pasteMode = false;
  gsel = { r0, c0, r1: r0 + hh - 1, c1: c0 + ww - 1 };
  layoutChanged();
  toast("Kopien er indsat.");
}
function selDown(r, c) {
  if (pasteMode) return pasteAt(r, c);
  if (inSel(r, c)) selDrag = { mode: "move", from: { r, c }, to: { r, c } };
  else {
    selDrag = { mode: "new", from: { r, c } };
    gsel = normSel({ r, c }, { r, c });
  }
  paintSelection();
}
function selOver(r, c) {
  if (!selDrag) return;
  if (selDrag.mode === "new") {
    gsel = normSel(selDrag.from, { r, c });
    paintSelection();
  } else {
    selDrag.to = { r, c };
    const dr = r - selDrag.from.r,
      dc = c - selDrag.from.c;
    paintSelection({ r0: gsel.r0 + dr, r1: gsel.r1 + dr, c0: gsel.c0 + dc, c1: gsel.c1 + dc });
  }
}
function selUp() {
  if (!selDrag) return;
  const d = selDrag;
  selDrag = null;
  if (d.mode === "move") {
    const dr = d.to.r - d.from.r,
      dc = d.to.c - d.from.c;
    if (dr || dc) {
      const s = gsel;
      if (
        !transformSel((r, c, v) => [r + dr, c + dc, v], {
          r0: s.r0 + dr,
          r1: s.r1 + dr,
          c0: s.c0 + dc,
          c1: s.c1 + dc,
        })
      )
        paintSelection();
    } else paintSelection();
  }
}
document.addEventListener("keydown", (e) => {
  if (tool !== "SEL" || !gsel || !$("s-lokale").classList.contains("on")) return;
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
  const k = {
    ArrowLeft: "left",
    ArrowRight: "right",
    ArrowUp: "up",
    ArrowDown: "down",
    Delete: "del",
    Backspace: "del",
  }[e.key];
  if (k) {
    e.preventDefault();
    selAction(k);
  }
  if (e.key === "Escape") selAction("none");
});
// ----- fjern en række/kolonne (−) -----
$("gridBox").addEventListener("click", (e) => {
  const b = e.target.closest("[data-del]");
  if (!b) return;
  const L = C.layout,
    k = +b.dataset.k;
  const row = b.dataset.del === "r";
  if (row ? L.rows <= 1 : L.cols <= 1)
    return toast(row ? "Lokalet skal have mindst én række." : "Lokalet skal have mindst én kolonne.", "bad");
  const cells = row ? L.cells[k] || [] : L.cells.map((r) => r[k]);
  const nSeat = cells.filter((v) => isSeat(v)).length,
    nFurn = cells.filter((v) => isFurn(v)).length;
  checkpoint();
  if (row) {
    L.cells.splice(k, 1);
    L.rows--;
  } else {
    L.cells.forEach((r) => r.splice(k, 1));
    L.cols--;
  }
  // markeringen flytter med eller forsvinder, hvis den lå i det fjernede
  if (gsel) {
    const a = row ? "r0" : "c0",
      z = row ? "r1" : "c1";
    if (gsel[a] <= k && gsel[z] >= k) gsel = null;
    else if (gsel[a] > k) (gsel[a]--, gsel[z]--);
  }
  layoutChanged();
  toast(
    `${row ? "Rækken" : "Kolonnen"} er fjernet${nSeat || nFurn ? ` (${[nSeat ? nSeat + (nSeat === 1 ? " plads" : " pladser") : "", nFurn ? nFurn + " inventar" : ""].filter(Boolean).join(" og ")})` : ""}. Tryk ↶ Fortryd for at få den tilbage.`,
    "info",
  );
});
// ----- indsæt række/kolonne -----
$("gridBox").addEventListener("click", (e) => {
  const b = e.target.closest("[data-ins]");
  if (!b) return;
  const L = C.layout,
    k = +b.dataset.k;
  if (b.dataset.ins === "r") {
    if (L.rows >= 24) return toast("Der kan højst være 24 rækker.", "bad");
    checkpoint();
    L.cells.splice(k, 0, new Array(L.cols).fill(0));
    L.rows++;
    if (gsel && gsel.r0 >= k) (gsel.r0++, gsel.r1++);
  } else {
    if (L.cols >= 40) return toast("Der kan højst være 40 kolonner.", "bad");
    checkpoint();
    L.cells.forEach((row) => row.splice(k, 0, 0));
    L.cols++;
    if (gsel && gsel.c0 >= k) (gsel.c0++, gsel.c1++);
  }
  layoutChanged();
});
function renderGrid() {
  const L = C.layout;
  $("gRows").value = L.rows;
  $("gCols").value = L.cols;
  $("tableSize").value = L.tableSize;
  updateToolLabels();
  const seats = layoutSeats(L);
  const num = {};
  seats.forEach((s) => (num[s.r + "," + s.c] = s.no));
  let cells = "";
  for (let r = 0; r < L.rows; r++)
    for (let c = 0; c < L.cols; c++) {
      const v = L.cells[r][c];
      if (isSeat(v))
        cells += `<div class="cell seat" data-r="${r}" data-c="${c}"><span>${num[r + "," + c]}</span><span class="ar">${ARROW[v]}</span></div>`;
      else if (isFurn(v))
        cells += `<div class="cell furn" data-r="${r}" data-c="${c}" style="background:${FURN[v].color}" title="${FURN[v].name}">${FURN[v].short}</div>`;
      else cells += `<div class="cell" data-r="${r}" data-c="${c}"></div>`;
    }
  const W = L.cols * 33 - 3,
    H = L.rows * 33 - 3;
  const bar = `<div class="boardbar" style="${L.board === "left" || L.board === "right" ? `writing-mode:vertical-rl;height:${H}px;width:22px;margin-top:22px` : `width:${W}px;margin-left:18px`}">TAVLE</div>`;
  let ins = "";
  for (let k = 0; k <= L.cols; k++)
    ins += `<button class="ins" data-ins="c" data-k="${k}" style="left:${k * 33 - 9}px;top:-17px" title="Indsæt en kolonne her">+</button>`;
  for (let k = 0; k <= L.rows; k++)
    ins += `<button class="ins" data-ins="r" data-k="${k}" style="top:${k * 33 - 9}px;left:-18px" title="Indsæt en række her">+</button>`;
  // − fjerner en række (til højre for rækken) eller en kolonne (under kolonnen)
  for (let r = 0; r < L.rows; r++)
    ins += `<button class="ins del" data-del="r" data-k="${r}" style="top:${r * 33 + 7}px;left:${W + 5}px" title="Fjern række ${r + 1}" aria-label="Fjern række ${r + 1}">−</button>`;
  for (let c = 0; c < L.cols; c++)
    ins += `<button class="ins del" data-del="c" data-k="${c}" style="left:${c * 33 + 7}px;top:${H + 5}px" title="Fjern kolonne ${c + 1}" aria-label="Fjern kolonne ${c + 1}">−</button>`;
  const grid = `<div class="gwrap"><div id="grid" class="grid" style="grid-template-columns:repeat(${L.cols},30px)">${cells}</div>${ins}</div>`;
  let h;
  if (L.board === "top") h = bar + grid;
  else if (L.board === "bottom") h = grid + `<div style="margin-top:4px">${bar}</div>`;
  else
    h = `<div style="display:flex;gap:6px;align-items:flex-start">${L.board === "left" ? bar + grid : grid + bar}</div>`;
  $("gridBox").innerHTML = h;
  $("seatCount").textContent = seats.length + " pladser · " + C.students.length + " elever";
  paintSelection();
}
function paintValue(r, c) {
  const cur = C.layout.cells[r][c] || 0;
  return tool && cur === tool ? 0 : tool;
}
function cellAt(e) {
  const t = e.touches
    ? document.elementFromPoint(e.touches[0].clientX, e.touches[0].clientY)
    : e.target;
  return t && t.closest ? t.closest("#grid .cell") : null;
}
$("gridBox").addEventListener("mousedown", (e) => {
  const d = cellAt(e);
  if (!d) return;
  if (tool === "SEL") return selDown(+d.dataset.r, +d.dataset.c);
  checkpoint();
  const r = +d.dataset.r,
    c = +d.dataset.c;
  painting = paintValue(r, c);
  C.layout.cells[r][c] = painting;
  layoutChanged();
});
$("gridBox").addEventListener("mouseover", (e) => {
  if (selDrag) {
    const d = cellAt(e);
    if (d) selOver(+d.dataset.r, +d.dataset.c);
    return;
  }
  if (painting === null) return;
  const d = cellAt(e);
  if (!d) return;
  const r = +d.dataset.r,
    c = +d.dataset.c;
  if ((C.layout.cells[r][c] || 0) !== painting) {
    C.layout.cells[r][c] = painting;
    layoutChanged();
  }
});
$("gridBox").addEventListener(
  "touchstart",
  (e) => {
    const d = cellAt(e);
    if (!d) return;
    e.preventDefault();
    if (tool === "SEL") return selDown(+d.dataset.r, +d.dataset.c);
    checkpoint();
    const r = +d.dataset.r,
      c = +d.dataset.c;
    painting = paintValue(r, c);
    C.layout.cells[r][c] = painting;
    layoutChanged();
  },
  { passive: false },
);
$("gridBox").addEventListener(
  "touchmove",
  (e) => {
    if (selDrag) {
      const d = cellAt(e);
      if (d) {
        e.preventDefault();
        selOver(+d.dataset.r, +d.dataset.c);
      }
      return;
    }
    if (painting === null) return;
    const d = cellAt(e);
    if (!d) return;
    e.preventDefault();
    const r = +d.dataset.r,
      c = +d.dataset.c;
    if ((C.layout.cells[r][c] || 0) !== painting) {
      C.layout.cells[r][c] = painting;
      layoutChanged();
    }
  },
  { passive: false },
);
window.addEventListener("mouseup", () => {
  painting = null;
  selUp();
});
window.addEventListener("touchend", () => {
  painting = null;
  selUp();
});
function layoutChanged() {
  persist();
  renderLokale();
}
function renderLokale() {
  const L = C.layout,
    free = L.mode === "free";
  document
    .querySelectorAll("#modeSeg button")
    .forEach((b) => b.classList.toggle("on", (b.dataset.mode === "free") === free));
  document.querySelectorAll(".gridOnly").forEach((e) => (e.style.display = free ? "none" : ""));
  document.querySelectorAll(".freeOnly").forEach((e) => (e.style.display = free ? "" : "none"));
  $("gridPart").style.display = free ? "none" : "";
  $("freePart").style.display = free ? "" : "none";
  $("windows").value = L.windows;
  $("numberFrom").value = L.numberFrom;
  $("numberStart").value = L.numberStart === "back" ? "back" : "board";
  $("numOwn").hidden = !(Array.isArray(L.order) && L.order.length);
  $("boardSide").value = L.board;
  $("lokHelp").innerHTML = free
    ? "Træk bordene derhen, hvor de står. Klik på et bord for at dreje det, ændre antal pladser, kopiere eller slette det."
    : "Vælg et værktøj og klik på felterne, eller træk hen over dem. Klik på en plads, der allerede vender samme vej, for at fjerne den, og træk videre for at fjerne flere. Klikker du på en plads med en anden retning, bliver den vendt. Med <b>Markér</b> kan du flytte, kopiere, vende eller slette mange felter på én gang. Pilen viser, hvilken vej eleven kigger. Et tomt felt mellem pladser er en gang.";
  $("lokFoot").innerHTML = free
    ? "Pladserne nummereres fra tavlen. <b>Sidekammerater</b> er dem ved samme bord og dem ved et bord lige ved siden af, der vender samme vej. <b>Tæt på</b> er pladser inden for cirka én plads til siden og ét bord foran eller bagved."
    : "Pladserne nummereres række for række fra tavlen. Pladser ved siden af hinanden, der vender samme vej, er <b>sidekammerater</b>. Alle felter lige omkring en plads, også foran, bagved og skråt, tæller som <b>tæt på</b>.";
  renderPresetPop();
  if (free) renderFree();
  else renderGrid();
  renderRoomFit();
}
// Passer lokalet ikke til klassen (fx et lokale til 44 og en klasse på 20), foreslås en opstilling.
function renderRoomFit() {
  let el = $("roomFit");
  if (!el) {
    const top = document.querySelector(".studio-top");
    if (!top) return;
    el = document.createElement("div");
    el.id = "roomFit";
    top.after(el);
  }
  const N = C.students.length,
    n = geometry(C.layout).n;
  let msg = "";
  if (N && n < N)
    msg = `Lokalet har kun <b>${n} pladser</b> til <b>${N} elever</b>. Tilføj flere pladser, eller vælg en opstilling, der passer.`;
  else if (N && n - N >= 10 && n >= N * 1.5)
    msg = `Lokalet har <b>${n} pladser</b> til <b>${N} elever</b>, så mange pladser bliver tomme. Vælg evt. en opstilling, der passer til klassen.`;
  el.innerHTML = msg
    ? `<div class="infobox small" style="margin:10px 0;display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span>🪑 ${msg}</span><button class="b soft" id="btnRoomFit">🗂 Vælg opstilling til ${N} elever</button></div>`
    : "";
  if (msg)
    $("btnRoomFit").onclick = (e) => {
      e.stopPropagation();
      const m = $("mPreset");
      if (!m) return;
      // åbnes efter klikket, så "klik udenfor lukker menuen" ikke lukker den igen
      setTimeout(() => {
        renderPresetPop();
        m.open = true;
        m.scrollIntoView({ block: "nearest" });
      }, 0);
    };
}
// ----- free tables -----
let selT = -1,
  selO = -1,
  drag = null;
const r05 = (v) => Math.round(v * 20) / 20;
function gridToFree(L) {
  const G = geoGrid(L);
  L.free = G.placed.map((t) => ({ x: r05(t.cx), y: r05(t.cy), rot: t.rot, n: t.n }));
  L.objs = G.objs.map((o) => ({ type: o.type, x: r05(o.x), y: r05(o.y), rot: o.rot || 0, w: o.w }));
  L.roomW = Math.max(4, Math.ceil(G.W * 2) / 2);
  L.roomH = Math.max(4, Math.ceil(G.H * 2) / 2);
}
document.querySelectorAll("#modeSeg button").forEach(
  (b) =>
    (b.onclick = () => {
      const m = b.dataset.mode;
      if ((C.layout.mode || "grid") === m) return;
      checkpoint();
      if (m === "free" && !C.layout.free) {
        gridToFree(C.layout);
        toast("Bordene er hentet fra gitteret. Nu kan du trække og dreje dem frit.", "info");
      }
      C.layout.mode = m;
      selT = selO = -1;
      layoutChanged();
    }),
);
function renderFree(dragging) {
  const L = C.layout;
  if (!L.free) L.free = [];
  if (!L.objs) L.objs = [];
  $("roomW").value = L.roomW;
  $("roomH").value = L.roomH;
  $("freeBox").innerHTML = svg2d({ layout: L, seats: {} }, { edit: true });
  const G = geometry(L);
  $("seatCount2").textContent = G.n + " pladser · " + C.students.length + " elever";
  const hasT = selT >= 0 && L.free[selT],
    hasO = selO >= 0 && L.objs[selO];
  $("fDel").style.display = hasT || hasO ? "" : "none";
  $("fNone").style.display = hasT || hasO ? "none" : "";
  $("fSel").querySelector(".tOnly").style.display = hasT || hasO ? "flex" : "none";
  $("fN").parentElement.style.display = hasT ? "" : "none";
  $("fSelName").textContent = hasT
    ? "Valgt bord"
    : hasO
      ? "Valgt: " + (FURN[L.objs[selO].type] || FURN.X).name.toLowerCase()
      : "";
  $("fSelName").style.display = hasT || hasO ? "" : "none";
  if (hasO && !dragging) $("fRot").value = L.objs[selO].rot || 0;
  if (hasT && !dragging) {
    $("fRot").value = L.free[selT].rot;
    $("fN").value = L.free[selT].n;
  }
}
function svgPt(e) {
  const svg = $("freeBox").querySelector("svg");
  const pt = svg.createSVGPoint();
  pt.x = e.clientX;
  pt.y = e.clientY;
  const p = pt.matrixTransform(svg.getScreenCTM().inverse());
  return { x: (p.x - 62) / 100, y: (p.y - 62) / 100 };
}
$("freeBox").addEventListener("pointerdown", (e) => {
  const g = e.target.closest("[data-t],[data-o]");
  if (!g) {
    selT = selO = -1;
    renderFree();
    return;
  }
  e.preventDefault();
  const p = svgPt(e);
  if (g.dataset.t !== undefined) {
    selT = +g.dataset.t;
    selO = -1;
    const t = C.layout.free[selT];
    drag = { o: t, ox: t.x - p.x, oy: t.y - p.y, ck: false };
  } else {
    selO = +g.dataset.o;
    selT = -1;
    const o = C.layout.objs[selO];
    drag = { o, ox: o.x - p.x, oy: o.y - p.y, ck: false };
  }
  renderFree();
});
window.addEventListener("pointermove", (e) => {
  if (!drag || !$("freeBox").querySelector("svg")) return;
  const p = svgPt(e),
    L = C.layout;
  const nx = Math.min(L.roomW, Math.max(0, r05(p.x + drag.ox))),
    ny = Math.min(L.roomH, Math.max(0, r05(p.y + drag.oy)));
  if (nx === drag.o.x && ny === drag.o.y) return;
  if (!drag.ck) {
    const o = drag.o,
      ox = o.x,
      oy = o.y;
    checkpoint();
    drag.ck = true;
  }
  drag.o.x = nx;
  drag.o.y = ny;
  renderFree(true);
});
window.addEventListener("pointerup", () => {
  if (drag) {
    const moved = drag.ck;
    drag = null;
    if (moved) {
      persist();
      renderFree();
    }
  }
});
function selObj() {
  return selT >= 0 ? C.layout.free[selT] : selO >= 0 ? C.layout.objs[selO] : null;
}
function selTable() {
  return selT >= 0 ? C.layout.free[selT] : null;
}
function rotSel(d) {
  const t = selObj();
  if (!t) return;
  checkpoint();
  t.rot = ((((t.rot || 0) + d) % 360) + 360) % 360;
  persist();
  renderFree();
}
$("fRotL").onclick = () => rotSel(-15);
$("fRotR").onclick = () => rotSel(15);
$("fRot").onchange = (e) => {
  const t = selObj();
  if (!t) return;
  checkpoint();
  t.rot = (((+e.target.value || 0) % 360) + 360) % 360;
  persist();
  renderFree();
};
$("fN").onchange = (e) => {
  const t = selTable();
  if (!t) return;
  checkpoint();
  t.n = +e.target.value;
  persist();
  renderFree();
};
$("fCopy").onclick = () => {
  if (selO >= 0) {
    const o = C.layout.objs[selO];
    checkpoint();
    C.layout.objs.push(
      Object.assign({}, o, {
        x: Math.min(C.layout.roomW, o.x + 0.3),
        y: Math.min(C.layout.roomH, o.y + 0.3),
      }),
    );
    selO = C.layout.objs.length - 1;
    persist();
    renderFree();
    return;
  }
  const t = selTable();
  if (!t) return;
  checkpoint();
  C.layout.free.push({
    x: Math.min(C.layout.roomW, t.x + 0.3),
    y: Math.min(C.layout.roomH, t.y + 0.3),
    rot: t.rot,
    n: t.n,
  });
  selT = C.layout.free.length - 1;
  persist();
  renderFree();
};
$("fDel").onclick = () => {
  checkpoint();
  if (selT >= 0) C.layout.free.splice(selT, 1);
  else if (selO >= 0) C.layout.objs.splice(selO, 1);
  selT = selO = -1;
  persist();
  renderFree();
};
$("fAdd").onclick = () => {
  checkpoint();
  const L = C.layout;
  L.free.push({
    x: r05(L.roomW / 2),
    y: r05(L.roomH / 2),
    rot: ROT[FACE_BOARD[L.board]],
    n: +L.tableSize || 2,
  });
  selT = L.free.length - 1;
  selO = -1;
  persist();
  renderFree();
};
$("fFurnPop").innerHTML = furnMenu("data-ffurn");
$("fFurnPop").addEventListener("click", (e) => {
  const b = e.target.closest("[data-ffurn]");
  if (!b) return;
  closeMenus();
  checkpoint();
  const L = C.layout,
    type = b.dataset.ffurn;
  const pos = { D: [0.4, L.roomH - 0.5], T: [1.2, 0.5], M: [L.roomW / 2, 0.15] }[type] || [
    L.roomW - 0.6,
    L.roomH / 2,
  ];
  L.objs.push({ type, x: r05(pos[0]), y: r05(pos[1]), rot: 0 });
  selO = L.objs.length - 1;
  selT = -1;
  persist();
  renderFree();
});
$("fFromGrid").onclick = () => {
  checkpoint();
  gridToFree(C.layout);
  selT = selO = -1;
  persist();
  renderFree();
  toast("Bordene er hentet fra gitteret igen.");
};
["roomW", "roomH"].forEach(
  (id) =>
    ($(id).onchange = (e) => {
      checkpoint();
      C.layout[id] = Math.max(3, Math.min(30, +e.target.value || 6));
      persist();
      renderFree();
    }),
);
// ----- presets -----
function genRows(N) {
  const cols = 14,
    rows = Math.max(1, Math.ceil(N / 12)),
    cells = [];
  let k = 0;
  for (let r = 0; r < rows; r++) {
    const row = [];
    for (let c = 0; c < cols; c++) {
      const s = c !== 4 && c !== 9 && k < N;
      if (s) k++;
      row.push(s ? "u" : 0);
    }
    cells.push(row);
  }
  return cells;
}
function genGroups(N) {
  const cols = 11,
    g = Math.max(1, Math.ceil(N / 16)),
    rows = 3 * g - 1,
    cells = Array.from({ length: rows }, () => new Array(cols).fill(0));
  let k = 0;
  for (let gr = 0; gr < g; gr++)
    for (let gc = 0; gc < 4; gc++) {
      const r = gr * 3,
        c = gc * 3;
      for (const [dr, dc, f] of [
        [0, 0, "d"],
        [0, 1, "d"],
        [1, 0, "u"],
        [1, 1, "u"],
      ]) {
        if (k < N) {
          cells[r + dr][c + dc] = f;
          k++;
        }
      }
    }
  return cells;
}
function genHorse(N) {
  const W = 14,
    H = 8,
    cells = Array.from({ length: H }, () => new Array(W).fill(0));
  let k = 0;
  const put = (r, c, f) => {
    if (k < N && r >= 0 && c >= 0) {
      cells[r][c] = f;
      k++;
    }
  };
  for (let q = 0; q < 3 && k < N; q++) {
    const br = H - 1 - 2 * q,
      lc = 2 * q,
      rc = W - 1 - 2 * q;
    for (let c = lc + 1; c < rc; c++) put(br, c, "u");
    for (let r = br - 1; r >= 0; r--) {
      put(r, lc, "r");
      put(r, rc, "l");
    }
  }
  return cells;
}
// Flere færdige opstillinger. Hver laver et gitter med plads til mindst N elever.
// "u" = vender mod tavlen, "d" = vender væk, "l"/"r" = vender mod venstre/højre. ts = elever pr. bord.
function gridOf(H, W) {
  return Array.from({ length: H }, () => new Array(W).fill(0));
}
// lægger blokke (fx grupper) ud i et gitter: bw × bh pr. blok, gap felter imellem
function genBlocks(N, block, perRow, gapC = 1, gapR = 1) {
  const bh = block.length,
    bw = block[0].length,
    per = block.flat().filter(Boolean).length,
    nb = Math.max(1, Math.ceil(N / per)),
    rowsB = Math.ceil(nb / perRow),
    cols = Math.min(nb, perRow);
  const cells = gridOf(rowsB * (bh + gapR) - gapR, cols * (bw + gapC) - gapC);
  let k = 0;
  for (let b = 0; b < nb; b++) {
    const r0 = Math.floor(b / perRow) * (bh + gapR),
      c0 = (b % perRow) * (bw + gapC);
    block.forEach((row, dr) =>
      row.forEach((f, dc) => {
        if (f && k < N) {
          cells[r0 + dr][c0 + dc] = f;
          k++;
        }
      }),
    );
  }
  return cells;
}
// rækker ud fra et mønster for én række (fx "uu.uu.uu"), evt. med en tom række imellem
function genPattern(N, pat, blankRows) {
  const per = pat.split("").filter((x) => x !== ".").length,
    nr = Math.max(1, Math.ceil(N / per));
  const cells = [];
  let k = 0;
  for (let r = 0; r < nr; r++) {
    if (r && blankRows) cells.push(new Array(pat.length).fill(0));
    cells.push(
      pat.split("").map((x) => {
        if (x === "." || k >= N) return 0;
        k++;
        return x;
      }),
    );
  }
  return cells;
}
function genU(N) {
  // én stor U: bagerste række vender mod tavlen, siderne vender ind mod midten
  const W = Math.max(8, Math.min(16, Math.ceil(N / 2.2))),
    H = Math.max(3, Math.ceil((N - (W - 2)) / 2) + 1),
    cells = gridOf(H, W);
  let k = 0;
  const put = (r, c, f) => {
    if (k < N) {
      cells[r][c] = f;
      k++;
    }
  };
  for (let c = 1; c < W - 1; c++) put(H - 1, c, "u");
  for (let r = H - 1; r >= 0; r--) {
    put(r, 0, "r");
    put(r, W - 1, "l");
  }
  return cells;
}
function genSquare(N) {
  // firkant: alle kan se hinanden
  const side = Math.max(4, Math.ceil(N / 4) + 2),
    W = side + 1,
    H = side,
    cells = gridOf(H, W);
  let k = 0;
  const put = (r, c, f) => {
    if (k < N && !cells[r][c]) {
      cells[r][c] = f;
      k++;
    }
  };
  for (let c = 1; c < W - 1; c++) put(0, c, "d");
  for (let c = 1; c < W - 1; c++) put(H - 1, c, "u");
  for (let r = 1; r < H - 1; r++) {
    put(r, 0, "r");
    put(r, W - 1, "l");
  }
  // flere elever end der er plads til rundt om: en række mere indenfor
  for (let r = 2; r < H - 2 && k < N; r++) for (let c = 2; c < W - 2 && k < N; c++) put(r, c, "u");
  return cells;
}
function genDebate(N) {
  // to sider vender mod hinanden med en gang i midten
  const H = Math.max(2, Math.ceil(N / 4)),
    cells = gridOf(H, 7);
  let k = 0;
  for (let r = 0; r < H; r++)
    for (const [c, f] of [
      [0, "r"],
      [1, "r"],
      [5, "l"],
      [6, "l"],
    ])
      if (k < N) {
        cells[r][c] = f;
        k++;
      }
  return cells;
}
function genConference(N) {
  // lange borde, hvor man sidder over for hinanden
  const len = Math.min(8, Math.max(3, Math.ceil(N / 4))),
    nt = Math.max(1, Math.ceil(N / (2 * len))),
    perRow = nt > 2 ? 2 : nt;
  return genBlocks(N, [Array(len).fill("d"), Array(len).fill("u")], perRow, 2, 1);
}
const TEMPLATES = [
  { id: "rows", cat: "Rækker", name: "Rækker med to gange", ts: 2, gen: genRows },
  { id: "pairs", cat: "Rækker", name: "Toerborde", ts: 2, gen: (N) => genPattern(N, "uu.uu.uu.uu", true) },
  { id: "threes", cat: "Rækker", name: "Treerborde", ts: 3, gen: (N) => genPattern(N, "uuu.uuu.uuu", true) },
  { id: "aisle", cat: "Rækker", name: "Midtergang", ts: 2, gen: (N) => genPattern(N, "uuuu..uuuu", false) },
  { id: "long", cat: "Rækker", name: "Lange rækker", ts: 4, gen: (N) => genPattern(N, "uuuuuuuu", true) },
  { id: "groups", cat: "Grupper", name: "Grupper af fire", ts: 2, gen: genGroups },
  { id: "g6", cat: "Grupper", name: "Grupper af seks", ts: 3, gen: (N) => genBlocks(N, [["d", "d", "d"], ["u", "u", "u"]], 3) },
  { id: "g8", cat: "Grupper", name: "Værkstedsborde (8)", ts: 4, gen: (N) => genBlocks(N, [["d", "d", "d", "d"], ["u", "u", "u", "u"]], 2, 2) },
  { id: "g3", cat: "Grupper", name: "Øer af tre", ts: 3, gen: (N) => genBlocks(N, [["u", "u", "u"]], 4, 1, 1) },
  { id: "face2", cat: "Grupper", name: "Makkere over for hinanden", ts: 1, gen: (N) => genBlocks(N, [["d"], ["u"]], 7, 1, 1) },
  { id: "u", cat: "Rundt om", name: "Stor U-form", ts: 2, gen: genU },
  { id: "horse", cat: "Rundt om", name: "Hestesko i flere ringe", ts: 2, gen: genHorse },
  { id: "square", cat: "Rundt om", name: "Firkant – alle ser hinanden", ts: 2, gen: genSquare },
  { id: "conf", cat: "Rundt om", name: "Langborde", ts: 4, gen: genConference },
  { id: "debate", cat: "Rundt om", name: "Debat – to sider", ts: 2, gen: genDebate },
  { id: "exam", cat: "Prøve", name: "Prøveopstilling med afstand", ts: 1, gen: (N) => genPattern(N, "u.u.u.u.u.u", true) },
  { id: "single", cat: "Prøve", name: "Enkeltborde i rækker", ts: 1, gen: (N) => genPattern(N, "u.u.u.u.u.u.u", false) },
];
// lille tegning af en opstilling til menuen
function templateThumb(cells) {
  const H = cells.length,
    W = cells[0].length,
    u = Math.max(3, Math.min(8, Math.floor(Math.min(96 / W, 64 / H))));
  let s = `<svg viewBox="0 0 ${W * u + 4} ${H * u + 10}" width="${W * u + 4}" height="${H * u + 10}" aria-hidden="true"><rect x="${(W * u) / 2 - 10}" y="0" width="24" height="3" rx="1.5" fill="currentColor" opacity=".45"/>`;
  cells.forEach((row, r) =>
    row.forEach((f, c) => {
      if (!f) return;
      s += `<rect x="${2 + c * u + 0.5}" y="${8 + r * u + 0.5}" width="${u - 1}" height="${u - 1}" rx="1" fill="currentColor"/>`;
    }),
  );
  return s + `</svg>`;
}
function renderPresetPop() {
  const N = C.students.length || 24;
  let h = `<div class="hint">Færdige opstillinger til ${N} elever – klik for at bruge i dette lokale, ➕ for et nyt lokale</div>`;
  let cat = "";
  h += `<div class="tpl-grid">`;
  TEMPLATES.forEach((t) => {
    if (t.cat !== cat) {
      cat = t.cat;
      h += `<div class="tpl-cat">${esc(cat)}</div>`;
    }
    h += `<div class="tpl"><button class="tpl-use" data-b="${t.id}" title="Brug ${esc(t.name)} i dette lokale">${templateThumb(t.gen(N))}<span>${esc(t.name)}</span></button><button class="tpl-new" data-nb="${t.id}" title="Læg ${esc(t.name)} i et nyt lokale">➕</button></div>`;
  });
  h += `</div><button data-b="example">Eksempel: 3 rækker med to gange</button>`;
  if (C.presets.length)
    h +=
      `<div class="sep"></div><div class="hint">Dine gemte opstillinger</div>` +
      C.presets
        .map(
          (p, i) =>
            `<div style="display:flex"><button data-p="${i}" style="flex:1">${esc(p.name)}</button><button data-x="${i}" style="width:auto;color:var(--muted)" title="Slet">×</button></div>`,
        )
        .join("");
  h += `<div class="sep"></div><div class="hint">Gem den nuværende opstilling</div><div style="padding:0 8px 6px;display:flex;gap:6px"><input type="text" id="presetName" placeholder="Navn" style="flex:1;min-width:0"><button id="btnSavePreset" class="b" style="width:auto">Gem</button></div>`;
  $("presetPop").innerHTML = h;
}
function templateLayout(id, N) {
  const t = TEMPLATES.find((x) => x.id === id);
  const cells = t.gen(N);
  return Object.assign(presetLayout(), { windows: C.layout.windows }, { rows: cells.length, cols: cells[0].length, cells, tableSize: t.ts, mode: "grid", free: null });
}
$("presetPop").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.id === "btnSavePreset") {
    const name = $("presetName").value.trim();
    if (!name) {
      toast("Giv opstillingen et navn.", "bad");
      return;
    }
    checkpoint();
    C.presets.push({ name, layout: clone(C.layout) });
    persist();
    renderPresetPop();
    toast(`Opstillingen "${name}" er gemt.`);
    return;
  }
  if (b.dataset.x !== undefined) {
    checkpoint();
    C.presets.splice(+b.dataset.x, 1);
    persist();
    renderPresetPop();
    return;
  }
  const N = C.students.length || 24;
  if (b.dataset.nb) {
    // ny skabelon i et nyt lokale, fx "Klasselokale – prøve"
    const t = TEMPLATES.find((x) => x.id === b.dataset.nb);
    checkpoint();
    C.rooms.push({ name: `${C.rooms[C.room].name} – ${t.name.toLowerCase()}`, layout: templateLayout(t.id, N), plan: null });
    switchRoom(C.rooms.length - 1);
    $("presetPop").closest("details").open = false;
    toast(`Nyt lokale med ${t.name.toLowerCase()}. Skift mellem lokalerne oppe til højre.`);
    return;
  }
  checkpoint();
  const keep = { windows: C.layout.windows };
  if (b.dataset.p !== undefined) C.layout = clone(C.presets[+b.dataset.p].layout);
  else if (b.dataset.b === "example") C.layout = Object.assign(presetLayout(), keep);
  else C.layout = templateLayout(b.dataset.b, N);
  selT = selO = -1;
  layoutChanged();
  toast("Opstillingen er skiftet. Uger, der allerede har en plan, beholder deres gamle opstilling.", "info");
});
function resizeGrid(rows, cols) {
  const L = C.layout;
  const cells = [];
  for (let r = 0; r < rows; r++) {
    const row = [];
    for (let c = 0; c < cols; c++) row.push(L.cells[r] ? L.cells[r][c] || 0 : 0);
    cells.push(row);
  }
  L.rows = rows;
  L.cols = cols;
  L.cells = cells;
}
$("gRows").onchange = (e) => {
  checkpoint();
  resizeGrid(Math.max(1, Math.min(24, +e.target.value || 1)), C.layout.cols);
  layoutChanged();
};
$("gCols").onchange = (e) => {
  checkpoint();
  resizeGrid(C.layout.rows, Math.max(1, Math.min(40, +e.target.value || 1)));
  layoutChanged();
};
["tableSize", "windows", "boardSide"].forEach(
  (id) =>
    ($(id).onchange = (e) => {
      checkpoint();
      const k = id === "boardSide" ? "board" : id;
      C.layout[k] = id === "tableSize" ? +e.target.value : e.target.value;
      layoutChanged();
    }),
);
// nummereringens retning: eleverne bliver siddende, kun numrene skifter
["numberFrom", "numberStart"].forEach(
  (id) =>
    ($(id).onchange = (e) => {
      checkpoint();
      renumber((L) => {
        L[id] = e.target.value;
        delete L.order;
      });
      layoutChanged();
      renderView();
      toast("Pladserne har fået nye numre. Eleverne sidder samme sted.");
    }),
);
$("btnFill").onclick = () => {
  checkpoint();
  const f = isSeat(tool) || isFurn(tool) ? tool : FACE_BOARD[C.layout.board];
  C.layout.cells = C.layout.cells.map((r) => r.map(() => f));
  layoutChanged();
};
$("btnAllBoard").onclick = () => {
  checkpoint();
  const f = FACE_BOARD[C.layout.board];
  C.layout.cells = C.layout.cells.map((r) => r.map((v) => (isSeat(v) ? f : v)));
  layoutChanged();
};
$("btnClearGrid").onclick = () => {
  checkpoint();
  C.layout.cells = C.layout.cells.map((r) => r.map(() => 0));
  layoutChanged();
};

// ================= rules =================
function fillSelect(sel) {
  const v = sel.value;
  sel.innerHTML = C.students
    .map((n) => `<option${n === v ? " selected" : ""}>${esc(n)}</option>`)
    .join("");
}
let editingTag = -1;
function exportRulesBtn() {
  if (!document.documentElement.classList.contains("embed") || $("btnRulesToGroups")) return;
  const card = $("avoidList").closest(".card");
  card.insertAdjacentHTML(
    "beforebegin",
    `<div class="card embed-only" style="display:flex;align-items:center;gap:12px;flex-wrap:wrap"><div style="flex:1;min-width:200px"><b>👥 Brug reglerne til grupper</b><div class="help" style="margin:2px 0 0">Send “må ikke sidde sammen”, “skal sidde sammen” og mærker, der skal spredes, over til fanen Grupper.</div></div><button class="b primary" id="btnRulesToGroups">Send til Grupper</button></div>`,
  );
  $("btnRulesToGroups").onclick = () =>
    window.PP.onExportRules && window.PP.onExportRules(window.PP.rules(C.id));
}
function renderRules() {
  exportRulesBtn();
  const R = C.rules;
  $("rNewNb").checked = R.newNb;
  $("nbMode").value = R.nbMode;
  nbWeeksUi();
  $("nbWeeks").value = String(R.nbWeeks ?? 1);
  const nbTxt = $("rNewNb").closest("label").querySelector("small");
  if (nbTxt)
    nbTxt.textContent =
      +R.nbWeeks === 0
        ? "Ingen sidder ved siden af den samme to gange i hele perioden."
        : +R.nbWeeks > 1
          ? `Ikke ved siden af den samme i ${R.nbWeeks} uger.`
          : "Ikke ved siden af den samme to uger i træk.";
  $("rNewSeat").checked = R.newSeat;
  $("rSpread").checked = R.spread;
  $("rRotate").checked = R.rotate;
  ["avA", "avB", "tgA", "tgB", "plName"].forEach((id) => fillSelect($(id)));
  const known = (n) => C.students.includes(n);
  // skal/bør: klik for at skifte
  const st = (p, k, i) =>
    `<button class="strength ${isWeak(p) ? "weak" : ""}" data-sk="${k}" data-si="${i}" title="${isWeak(p) ? "Bør: brydes kun, hvis det er nødvendigt. Klik for at gøre den til en skal-regel." : "Skal: må aldrig brydes. Klik for at gøre den til en bør-regel."}">${isWeak(p) ? "bør" : "skal"}</button>`;
  const flag = (...ns) =>
    ns.some((n) => !known(n))
      ? ` <span class="small" style="color:var(--warn)">(navnet findes ikke)</span>`
      : "";
  $("avoidList").innerHTML =
    R.avoid
      .map(
        (p, i) =>
          `<span class="pill">${st(p, "avoid", i)}${esc(p.a)} – ${esc(p.b)} <span class="muted small">(${p.level === "close" ? "ikke tæt på" : "ikke ved siden af"})</span>${flag(p.a, p.b)}<button data-i="${i}" data-k="avoid" title="Fjern">×</button></span>`,
      )
      .join("") || `<span class="empty">Ingen endnu.</span>`;
  $("togetherList").innerHTML =
    R.together
      .map(
        (p, i) =>
          `<span class="pill">${st(p, "together", i)}${esc(p.a)} + ${esc(p.b)}${flag(p.a, p.b)}<button data-i="${i}" data-k="together" title="Fjern">×</button></span>`,
      )
      .join("") || `<span class="empty">Ingen endnu.</span>`;
  $("placeList").innerHTML =
    R.place
      .map(
        (p, i) =>
          `<span class="pill">${st(p, "place", i)}${esc(p.name)}: ${p.type === "front" ? "forreste " + p.val + " række" + (p.val > 1 ? "r" : "") : p.type === "board" ? "tæt på tavlen (" + p.val + " nærmeste)" : "fast plads " + p.val}${flag(p.name)}<button data-i="${i}" data-k="place" title="Fjern">×</button></span>`,
      )
      .join("") || `<span class="empty">Ingen endnu.</span>`;
  renderTagEditor();
  renderMix();
  if ($("ruleCheck")) $("ruleCheck").innerHTML = ruleCheckHtml();
}
function renderTagEditor() {
  const t = editingTag >= 0 ? C.tags[editingTag] : null;
  const members = new Set(t ? t.members : []);
  $("tagMembers").innerHTML =
    C.students
      .map(
        (n) =>
          `<label><input type="checkbox" value="${esc(n)}"${members.has(n) ? " checked" : ""}> ${esc(n)}</label>`,
      )
      .join("") || `<span class="muted">Skriv elevernes navne først.</span>`;
  if (t) {
    $("tagName").value = t.name;
    $("tagRule").value = t.rule;
    $("tagVal").value = t.val || 2;
  }
  tagValUi();
  $("btnAddTag").textContent = t ? "Gem ændringer" : "Gem mærke";
  const ruleTxt = (t) =>
    t.rule === "spread"
      ? "spredes"
      : t.rule === "front"
        ? "forreste " + t.val + " rækker"
        : t.rule === "board"
          ? "tæt på tavlen"
          : "kun mærke";
  $("tagList").innerHTML =
    C.tags
      .map(
        (t, i) =>
          `<span class="pill" style="${i === editingTag ? "outline:2px solid var(--accent)" : ""}">${t.rule && t.rule !== "none" ? `<button class="strength ${isWeak(t) ? "weak" : ""}" data-sk="tags" data-si="${i}" title="Skal eller bør – klik for at skifte">${isWeak(t) ? "bør" : "skal"}</button>` : ""}<a href="#" data-e="${i}" style="color:inherit">${esc(t.name)} <span class="muted small">(${t.members.length} elever, ${ruleTxt(t)})</span></a><button data-i="${i}" data-k="tags" title="Fjern">×</button></span>`,
      )
      .join("") || `<span class="empty">Ingen mærker endnu.</span>`;
}
function tagValUi() {
  const r = $("tagRule").value;
  $("tagValWrap").style.display = r === "front" || r === "board" ? "flex" : "none";
  const lbl = $("tagValWrap").querySelector("span");
  if (lbl) lbl.textContent = r === "board" ? "Antal nærmeste pladser" : "Antal rækker";
}
$("tagRule").onchange = () => {
  tagValUi();
  if ($("tagRule").value === "board" && +$("tagVal").value < 3) $("tagVal").value = 6;
};
$("tagList").addEventListener("click", (e) => {
  const a = e.target.closest("a[data-e]");
  if (!a) return;
  e.preventDefault();
  editingTag = +a.dataset.e;
  renderTagEditor();
});
$("btnAddTag").onclick = () => {
  const name = $("tagName").value.trim();
  if (!name) {
    toast("Giv mærket et navn.", "bad");
    return;
  }
  const members = [...$("tagMembers").querySelectorAll("input:checked")].map((i) => i.value);
  checkpoint();
  const t = { name, members, rule: $("tagRule").value, val: Math.max(1, +$("tagVal").value || 1) };
  if (editingTag >= 0) C.tags[editingTag] = t;
  else C.tags.push(t);
  editingTag = -1;
  $("tagName").value = "";
  persist();
  renderTagEditor();
  toast("Mærket er gemt.");
};
["avoidList", "togetherList", "placeList", "tagList"].forEach((id) =>
  $(id).addEventListener("click", (e) => {
    const sb = e.target.closest("button[data-sk]");
    if (sb) {
      checkpoint();
      const list = sb.dataset.sk === "tags" ? C.tags : C.rules[sb.dataset.sk];
      const r = list[+sb.dataset.si];
      if (isWeak(r)) delete r.s;
      else r.s = "bør";
      persist();
      return renderRules();
    }
    const b = e.target.closest("button[data-k]");
    if (!b) return;
    checkpoint();
    C.rules[b.dataset.k]
      ? C.rules[b.dataset.k].splice(+b.dataset.i, 1)
      : C[b.dataset.k].splice(+b.dataset.i, 1);
    if (b.dataset.k === "tags") editingTag = -1;
    persist();
    renderRules();
  }),
);
[
  ["rNewNb", "newNb"],
  ["rNewSeat", "newSeat"],
  ["rSpread", "spread"],
  ["rRotate", "rotate"],
].forEach(
  ([id, k]) =>
    ($(id).onchange = (e) => {
      checkpoint();
      C.rules[k] = e.target.checked;
      persist();
    }),
);
// Vælg hvor mange uger der skal gå, før to elever må sidde ved siden af hinanden igen
function nbWeeksUi() {
  if ($("nbWeeks")) return;
  const sel = document.createElement("select");
  sel.id = "nbWeeks";
  sel.className = "mini";
  sel.title = "Hvor mange uger skal der gå, før de må sidde ved siden af hinanden igen?";
  sel.innerHTML = [1, 2, 3, 4, 5, 6, 8, 10]
    .map((w) => `<option value="${w}">${w === 1 ? "i 1 uge" : "i " + w + " uger"}</option>`)
    .concat(`<option value="0">i hele perioden</option>`)
    .join("");
  $("nbMode").before(sel);
  sel.onchange = (e) => {
    checkpoint();
    C.rules.nbWeeks = +e.target.value;
    if (!C.rules.newNb) {
      C.rules.newNb = true;
      $("rNewNb").checked = true;
    }
    persist();
    renderRules();
  };
}
$("nbMode").onchange = (e) => {
  checkpoint();
  C.rules.nbMode = e.target.value;
  persist();
};
$("btnAddAvoid").onclick = () => {
  const a = $("avA").value,
    b = $("avB").value;
  if (!a || !b || a === b) return;
  checkpoint();
  C.rules.avoid = C.rules.avoid.filter(
    (p) => !((p.a === a && p.b === b) || (p.a === b && p.b === a)),
  );
  C.rules.avoid.push({ a, b, level: $("avLevel").value });
  persist();
  renderRules();
};
$("btnAddTogether").onclick = () => {
  const a = $("tgA").value,
    b = $("tgB").value;
  if (!a || !b || a === b) return;
  checkpoint();
  C.rules.together.push({ a, b });
  persist();
  renderRules();
};
$("plType").onchange = () => {
  const t = $("plType").value;
  $("plUnit").textContent = t === "front" ? "rækker" : t === "board" ? "nærmeste pladser" : "";
  if (t === "board" && +$("plVal").value < 3) $("plVal").value = 6;
};
// nye valgmuligheder sættes ind, så alle designs får dem
(function addRuleOptions() {
  if (!$("plType").querySelector('[value="board"]'))
    $("plType").insertAdjacentHTML("beforeend", `<option value="board">Tæt på tavlen</option>`);
  if (!$("tagRule").querySelector('[value="board"]'))
    $("tagRule")
      .querySelector('[value="none"]')
      .insertAdjacentHTML("beforebegin", `<option value="board">Sidder tæt på tavlen</option>`);
  // drenge og piger blandet
  const host = $("rNewSeat").closest("label");
  host.insertAdjacentHTML(
    "afterend",
    `<label class="switch"><input type="checkbox" id="rMix" /><i></i><span><b>Drenge og piger blandet</b><small>Sidekammeraterne er helst en dreng og en pige.</small>
      <details id="mixBox" class="mixbox"><summary id="mixSum">Vælg hvem der er drenge og piger</summary><div id="mixList" class="mixlist"></div>
      <div class="small muted" style="margin-top:4px">Klik på et navn for at skifte: 👦 dreng → 👧 pige → ingen.</div></details></span></label>`,
  );
  $("rMix").onchange = (e) => {
    checkpoint();
    C.rules.mix = e.target.checked;
    persist();
    renderRules();
  };
  // klik i listen må ikke slå reglen til og fra
  $("mixBox").addEventListener("click", (e) => {
    if (e.target.closest("summary")) {
      e.preventDefault();
      $("mixBox").open = !$("mixBox").open;
    }
    const b = e.target.closest("[data-g]");
    if (b) {
      e.preventDefault();
      checkpoint();
      C.gender = C.gender || {};
      const n = b.dataset.g,
        g = C.gender[n];
      if (!g) C.gender[n] = "d";
      else if (g === "d") C.gender[n] = "p";
      else delete C.gender[n];
      persist();
      renderMix();
    }
    if (e.target.closest(".mixbox")) e.preventDefault();
  });
  setTimeout(renderMix, 0);
})();
function renderMix() {
  if (!$("mixList")) return;
  C.gender = C.gender || {};
  $("rMix").checked = !!C.rules.mix;
  const d = C.students.filter((n) => C.gender[n] === "d").length,
    p = C.students.filter((n) => C.gender[n] === "p").length;
  $("mixSum").textContent =
    `Vælg hvem der er drenge og piger (${d} 👦 · ${p} 👧${d + p < C.students.length ? " · " + (C.students.length - d - p) + " mangler" : ""})`;
  $("mixList").innerHTML =
    C.students
      .map((n) => {
        const g = C.gender[n];
        return `<button type="button" class="mixc ${g || ""}" data-g="${esc(n)}">${g === "d" ? "👦" : g === "p" ? "👧" : "·"} ${esc(n)}</button>`;
      })
      .join("") || `<span class="muted small">Skriv elevernes navne først.</span>`;
}
$("btnAddPlace").onclick = () => {
  const name = $("plName").value;
  if (!name) return;
  checkpoint();
  C.rules.place = C.rules.place.filter((p) => p.name !== name);
  C.rules.place.push({ name, type: $("plType").value, val: Math.max(1, +$("plVal").value || 1) });
  persist();
  renderRules();
};

// ================= weeks =================
function isoWeeksInYear(y) {
  return isoWeek(new Date(Date.UTC(y, 11, 28))).w;
}
function isoWeek(d) {
  const t = new Date(
    Date.UTC(d.getFullYear ? d.getFullYear() : d.getUTCFullYear(), d.getMonth(), d.getDate()),
  );
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  const y0 = new Date(Date.UTC(y, 0, 1));
  return { y, w: Math.ceil(((t - y0) / 864e5 + 1) / 7) };
}
function mondayOf(y, w) {
  const jan4 = new Date(Date.UTC(y, 0, 4));
  const day = jan4.getUTCDay() || 7;
  const m = new Date(jan4);
  m.setUTCDate(jan4.getUTCDate() - day + 1 + (w - 1) * 7);
  return m;
}
const MDN = ["jan", "feb", "mar", "apr", "maj", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
function weekLabel(y, w) {
  const m = mondayOf(y, w),
    f = new Date(m.getTime() + 4 * 864e5);
  return `Uge ${w} (${m.getUTCDate()}. ${MDN[m.getUTCMonth()]} – ${f.getUTCDate()}. ${MDN[f.getUTCMonth()]})`;
}
const wkKey = (y, w) => y * 100 + w;
function weekList() {
  const W = C.weeks,
    hol = new Set(
      String(W.hol || "")
        .split(/[ ,;]+/)
        .map((x) => parseInt(x))
        .filter((x) => x > 0),
    );
  const out = [];
  let y = +W.startY,
    w = +W.startW,
    guard = 0;
  if (!y || !w) return out;
  while (guard++ < 220) {
    if (w > isoWeeksInYear(y)) {
      y++;
      w = 1;
      continue;
    }
    if (wkKey(y, w) > wkKey(+W.endY, +W.endW)) break;
    if (!hol.has(w)) out.push({ y, w });
    w++;
  }
  return out;
}
// Klassehjælper kan give skolens ferieuger med (fra skolens ferieplan)
let schoolHol = null;
const holNorm = (s) =>
  String(s || "")
    .split(/[ ,;]+/)
    .map((x) => parseInt(x))
    .filter((x) => x > 0)
    .sort((a, b) => a - b)
    .join(",");
function holSchoolUi() {
  let el = $("wHolSchool");
  if (!schoolHol) return el && el.remove();
  if (!el) {
    el = document.createElement("div");
    el.id = "wHolSchool";
    el.className = "small";
    el.style.marginTop = "6px";
    $("wHol").closest("label").after(el);
  }
  const same = holNorm(schoolHol.weeks) === holNorm(C.weeks.hol);
  el.innerHTML = same
    ? `<span class="muted">🌴 Ferieugerne følger ${esc(schoolHol.label)}.</span>`
    : `<button class="b" id="btnHolSchool">🌴 Brug ${esc(schoolHol.label)}: ${esc(schoolHol.weeks)}</button>`;
  const b = $("btnHolSchool");
  if (b)
    b.onclick = () => {
      checkpoint();
      C.weeks.hol = schoolHol.weeks;
      persist();
      renderWeeksInfo();
    };
}
function renderWeeksInfo() {
  const W = C.weeks;
  $("wStartW").value = W.startW;
  $("wStartY").value = W.startY;
  $("wEndW").value = W.endW;
  $("wEndY").value = W.endY;
  $("wHol").value = W.hol;
  $("wChange").value = W.change || "";
  holSchoolUi();
  const wl = weekList();
  let sum = wl.length
    ? `${wl.length} skoleuger: ${wl.map((x) => x.w).join(", ")}`
    : "Ingen uger i perioden.";
  const ch = changeWeeks();
  if (ch.size && wl.length) {
    const segs = weekSegments(wl);
    sum += `. Nye pladser i uge ${segs.map((g) => g.w).join(", ")} – de sidder sammen i ${segs.map((g) => g.n).join(", ")} uger.`;
    const miss = [...ch].filter((w) => !wl.some((x) => x.w === w));
    if (miss.length) sum += ` Uge ${miss.join(", ")} er ikke en skoleuge i perioden og bliver sprunget over.`;
  }
  $("weekSummary").textContent = sum;
  $("fromWeek").innerHTML = wl
    .map((x) => `<option value="${wkKey(x.y, x.w)}">${weekLabel(x.y, x.w)}</option>`)
    .join("");
  const cur = curWeekObj();
  const today = isoWeek(new Date());
  let pick = wl.find((x) => wkKey(x.y, x.w) >= wkKey(today.y, today.w));
  if (pick) $("fromWeek").value = wkKey(pick.y, pick.w);
  $("btnGenFrom").disabled = !(C.plan && C.plan.weeks && C.plan.weeks.length);
}
// uger, hvor eleverne får nye pladser (tom = hver uge)
function changeWeeks() {
  return new Set(
    String(C.weeks.change || "")
      .split(/[ ,;]+/)
      .map((x) => parseInt(x))
      .filter((x) => x > 0 && x < 54),
  );
}
// del ugerne op i perioder: hver periode starter i en skifte-uge (eller i første uge)
function weekSegments(wl) {
  const ch = changeWeeks(),
    out = [];
  wl.forEach((x, k) => {
    if (!k || !ch.size || ch.has(x.w)) out.push({ w: x.w, n: 1 });
    else out[out.length - 1].n++;
  });
  return out;
}
["wStartW", "wStartY", "wEndW", "wEndY", "wHol", "wChange"].forEach((id) =>
  $(id).addEventListener("change", () => {
    checkpoint();
    const W = C.weeks;
    W.startW = +$("wStartW").value;
    W.startY = +$("wStartY").value;
    W.endW = +$("wEndW").value;
    W.endY = +$("wEndY").value;
    W.hol = $("wHol").value;
    W.change = $("wChange").value;
    persist();
    renderWeeksInfo();
  }),
);

// ================= solver =================
function buildModel(L) {
  const G = geometry(L),
    names = C.students.slice(),
    N = names.length,
    idx = {};
  names.forEach((n, i) => (idx[n] = i));
  const R = C.rules;
  const key = (a, b) => (a < b ? a * N + b : b * N + a);
  const avoidClose = new Uint8Array(N * N),
    avoidSide = new Uint8Array(N * N),
    tog = new Uint8Array(N * N),
    tagClose = new Uint8Array(N * N);
  for (const p of R.avoid) {
    if (!(p.a in idx) || !(p.b in idx)) continue;
    const k = key(idx[p.a], idx[p.b]);
    // 1 = skal (hård regel), 2 = bør (blød regel)
    if (p.level === "close") avoidClose[k] = isWeak(p) ? 2 : 1;
    else avoidSide[k] = isWeak(p) ? 2 : 1;
  }
  const together = [];
  for (const p of R.together) {
    if (p.a in idx && p.b in idx) {
      together.push([idx[p.a], idx[p.b], isWeak(p)]);
      tog[key(idx[p.a], idx[p.b])] = 1;
    }
  }
  const fixed = {},
    fixedSoft = {},
    front = {};
  for (const p of R.place) {
    if (!(p.name in idx)) continue;
    // en "bør"-plads låser ikke eleven i løseren – den trækker bare i den retning
    if (p.type === "fixed" && p.val >= 1 && p.val <= G.n) (isWeak(p) ? fixedSoft : fixed)[idx[p.name]] = p.val - 1;
    else if (p.type === "front")
      front[idx[p.name]] = { v: p.val, weak: isWeak(p), why: (isWeak(p) ? "bør" : "skal") + " sidde i de forreste " + p.val + " række(r)" };
  }
  const tagName = {};
  for (const t of C.tags) {
    const ms = t.members.filter((n) => n in idx).map((n) => idx[n]);
    if (t.rule === "spread")
      for (let i = 0; i < ms.length; i++)
        for (let j = i + 1; j < ms.length; j++) {
          const k = key(ms[i], ms[j]);
          tagClose[k] = isWeak(t) ? 2 : 1;
          tagName[k] = t.name;
        }
    if (t.rule === "front")
      for (const a of ms) {
        if (!front[a] || front[a].v > t.val)
          front[a] = {
            v: t.val,
            weak: isWeak(t),
            why: `har mærket "${t.name}" og ${isWeak(t) ? "bør" : "skal"} sidde i de forreste ${t.val} rækker`,
          };
      }
  }
  // pladsernes afstand til midten af tavlen (rang 0 = nærmest)
  const bx = L.board === "left" ? 0 : L.board === "right" ? G.W : G.W / 2,
    by = L.board === "top" || !L.board ? 0 : L.board === "bottom" ? G.H : G.H / 2;
  const bd = G.pos.map((q, s) => [s, q ? Math.hypot((q.px ?? 0) - bx, (q.py ?? 0) - by) : 1e9]);
  bd.sort((a, b) => a[1] - b[1]);
  const boardRank = new Int32Array(G.n);
  bd.forEach(([s], i) => (boardRank[s] = i));
  const nearBoard = {};
  for (const p of R.place)
    if (p.type === "board" && p.name in idx)
      nearBoard[idx[p.name]] = {
        v: p.val,
        weak: isWeak(p),
        why: `${isWeak(p) ? "bør" : "skal"} sidde tæt på tavlen (en af de ${p.val} nærmeste pladser)`,
      };
  for (const t of C.tags)
    if (t.rule === "board")
      for (const n of t.members)
        if (n in idx && (!nearBoard[idx[n]] || nearBoard[idx[n]].v > t.val))
          nearBoard[idx[n]] = {
            v: t.val,
            weak: isWeak(t),
            why: `har mærket "${t.name}" og ${isWeak(t) ? "bør" : "skal"} sidde tæt på tavlen (en af de ${t.val} nærmeste pladser)`,
          };
  const gender = new Int8Array(N);
  if (R.mix)
    names.forEach((n, i) => (gender[i] = C.gender[n] === "d" ? 1 : C.gender[n] === "p" ? 2 : 0));
  const nbPairs = R.nbMode === "table" ? G.tablePairs : G.side;
  const togSame = G.tables.some((t) => t.length > 1);
  return {
    L,
    G,
    names,
    N,
    idx,
    key,
    avoidClose,
    avoidSide,
    tog,
    tagClose,
    tagName,
    together,
    fixed,
    fixedSoft,
    front,
    nbPairs,
    togSame,
    boardRank,
    nearBoard,
    gender,
  };
}
// Regler kan være "skal" (hårde: må ikke brydes) eller "bør" (bløde: brydes kun, hvis det er nødvendigt)
const isWeak = (r) => !!r && r.s === "bør";
const WEAK_COST = 600; // under prisen for et hårdt regelbrud (1000), men over almindelige ønsker
function evaluate(M, p, ctx, detail) {
  const { G, N, key } = M;
  const seatOf = new Int32Array(N).fill(-1);
  for (let s = 0; s < p.length; s++) if (p[s] >= 0) seatOf[p[s]] = s;
  let hard = 0,
    soft = 0;
  const msgs = detail ? [] : null,
    weakMsgs = detail ? [] : null;
  // et regelbrud: hårdt eller blødt
  const brk = (weak, m) => {
    if (weak) {
      soft += WEAK_COST;
      if (weakMsgs) weakMsgs.push(m);
    } else {
      hard++;
      if (msgs) msgs.push(m);
    }
  };
  const nm = (i) => M.names[i];
  for (const [i, j] of G.close) {
    const a = p[i],
      b = p[j];
    if (a < 0 || b < 0) continue;
    const k = key(a, b);
    if (M.avoidClose[k]) brk(M.avoidClose[k] === 2, detail && `${nm(a)} og ${nm(b)} sidder for tæt (plads ${i + 1} og ${j + 1})`);
    if (M.tagClose[k])
      brk(M.tagClose[k] === 2, detail && `${nm(a)} og ${nm(b)} har begge mærket "${M.tagName[k]}" og sidder tæt (plads ${i + 1} og ${j + 1})`);
  }
  for (const [i, j] of G.side) {
    const a = p[i],
      b = p[j];
    if (a < 0 || b < 0) continue;
    const v = M.avoidSide[key(a, b)];
    if (v) brk(v === 2, detail && `${nm(a)} og ${nm(b)} sidder ved siden af hinanden`);
  }
  for (const [a, b, weak] of M.together) {
    const sa = seatOf[a],
      sb = seatOf[b];
    let ok = false;
    if (sa >= 0 && sb >= 0) {
      ok = M.togSame
        ? G.tableOf[sa] === G.tableOf[sb]
        : G.side.some(([i, j]) => (i === sa && j === sb) || (i === sb && j === sa));
    }
    if (!ok) brk(weak, detail && `${nm(a)} og ${nm(b)} ${weak ? "bør" : "skal"} sidde sammen`);
  }
  for (const a in M.front) {
    const s = seatOf[a];
    if (s >= 0 && G.rowIdx[s] > M.front[a].v) brk(M.front[a].weak, detail && `${nm(a)} ${M.front[a].why}`);
  }
  for (const a in M.nearBoard) {
    const s = seatOf[a];
    if (s >= 0 && M.boardRank[s] >= M.nearBoard[a].v) brk(M.nearBoard[a].weak, detail && `${nm(a)} ${M.nearBoard[a].why}`);
  }
  for (const a in M.fixed) {
    if (seatOf[a] !== M.fixed[a]) brk(false, detail && `${nm(a)} skal have plads ${M.fixed[a] + 1}`);
  }
  for (const a in M.fixedSoft || {}) {
    if (seatOf[a] !== M.fixedSoft[a]) brk(true, detail && `${nm(a)} bør have plads ${M.fixedSoft[a] + 1}`);
  }
  if (ctx.lastSeat && C.rules.newSeat)
    for (let a = 0; a < N; a++) {
      if (M.fixed[a] !== undefined) continue;
      if (seatOf[a] >= 0 && seatOf[a] === ctx.lastSeat[a]) brk(false, detail && `${nm(a)} har samme plads som ugen før`);
    }
  for (const [i, j] of M.nbPairs) {
    const a = p[i],
      b = p[j];
    if (a < 0 || b < 0) continue;
    const k = key(a, b);
    if (M.tog[k]) continue;
    // drenge og piger blandet: sidekammerater af samme køn koster (blød regel)
    if (M.gender[a] && M.gender[a] === M.gender[b]) soft += 260;
    if (C.rules.newNb && ctx.blocked && ctx.blocked.has(k)) {
      const ago = ctx.blocked.get(k);
      brk(false, detail && `${nm(a)} og ${nm(b)} sad også ved siden af hinanden ${ago === 1 ? "ugen før" : "for " + ago + " uger siden"}`);
    }
    if (C.rules.spread) {
      const h = ctx.hist[k] || 0;
      soft += h * h * 3;
      for (const rs of ctx.recent) if (rs.has(k)) soft += 30;
    }
  }
  if (C.rules.rotate && ctx.weeks > 0) {
    for (let a = 0; a < N; a++) {
      const s = seatOf[a];
      if (s < 0 || M.fixed[a] !== undefined || M.front[a]) continue;
      const d = (ctx.depthSum[a] || 0) + G.depth[s] - 0.5 * (ctx.weeks + 1);
      soft += d * d * 40;
      if (G.win) {
        const w = (ctx.winSum[a] || 0) + G.win[s] - 0.5 * (ctx.weeks + 1);
        soft += w * w * 15;
      }
    }
  }
  return { hard, soft, msgs, weakMsgs };
}
function weekModel(wk) {
  return buildModel(wk.layout || C.layout);
}
function planToArr(M, wk) {
  const p = new Int32Array(M.G.n).fill(-1);
  for (const no in wk.seats) {
    const a = M.idx[wk.seats[no]];
    if (a !== undefined && +no - 1 < M.G.n) p[+no - 1] = a;
  }
  return p;
}
function arrToSeats(M, p) {
  const o = {};
  for (let s = 0; s < p.length; s++) if (p[s] >= 0) o[s + 1] = M.names[p[s]];
  return o;
}
function pairSetOf(M, p) {
  const s = new Set();
  for (const [i, j] of M.nbPairs) {
    const a = p[i],
      b = p[j];
    if (a >= 0 && b >= 0) s.add(M.key(a, b));
  }
  return s;
}
function ctxFrom(prevWeeks) {
  const names = C.students,
    N = names.length;
  const ctx = {
    hist: {},
    recent: [],
    lastSeat: null,
    lastPairs: null,
    depthSum: {},
    winSum: {},
    weeks: prevWeeks.length,
  };
  const sets = [];
  for (const wk of prevWeeks) {
    const M = weekModel(wk);
    const p = planToArr(M, wk);
    const ps = pairSetOf(M, p);
    ps.forEach((k) => (ctx.hist[k] = (ctx.hist[k] || 0) + 1));
    sets.push(ps);
    for (let s = 0; s < p.length; s++) {
      const a = p[s];
      if (a < 0) continue;
      ctx.depthSum[a] = (ctx.depthSum[a] || 0) + M.G.depth[s];
      if (M.G.win) ctx.winSum[a] = (ctx.winSum[a] || 0) + M.G.win[s];
      else ctx.winSum[a] = (ctx.winSum[a] || 0) + 0.5;
    }
  }
  ctx.recent = sets.slice(-4, -1);
  // makkere fra de sidste X uger må ikke sidde ved siden af hinanden igen (0 = hele perioden)
  const W = +C.rules.nbWeeks || 0;
  ctx.blocked = new Map();
  const from = W > 0 ? Math.max(0, sets.length - W) : 0;
  for (let i = sets.length - 1; i >= from; i--)
    sets[i].forEach((k) => ctx.blocked.has(k) || ctx.blocked.set(k, sets.length - i));
  if (prevWeeks.length) {
    const last = prevWeeks[prevWeeks.length - 1];
    const M = weekModel(last);
    const p = planToArr(M, last);
    ctx.lastPairs = pairSetOf(M, p);
    ctx.lastSeat = new Int32Array(N).fill(-1);
    for (let s = 0; s < p.length; s++) if (p[s] >= 0) ctx.lastSeat[p[s]] = s;
  }
  return ctx;
}
function solveWeek(M, ctx) {
  const n = M.G.n,
    N = M.N;
  let best = null;
  const locked = new Set(Object.values(M.fixed));
  const movable = [];
  for (let s = 0; s < n; s++) if (!locked.has(s)) movable.push(s);
  if (movable.length < 2) {
    const p = new Int32Array(n).fill(-1);
    for (const a in M.fixed) p[M.fixed[a]] = +a;
    let k = 0;
    for (let a = 0; a < N; a++)
      if (M.fixed[a] === undefined && k < movable.length) p[movable[k++]] = a;
    const e = evaluate(M, p, ctx);
    return { cost: e.hard * 1000 + e.soft, hard: e.hard, p };
  }
  for (let restart = 0; restart < 14; restart++) {
    const p = new Int32Array(n).fill(-1);
    for (const a in M.fixed) p[M.fixed[a]] = +a;
    const pool = [];
    for (let a = 0; a < N; a++) if (M.fixed[a] === undefined) pool.push(a);
    while (pool.length < movable.length) pool.push(-1);
    for (let k = pool.length - 1; k > 0; k--) {
      const r = Math.floor(Math.random() * (k + 1));
      [pool[k], pool[r]] = [pool[r], pool[k]];
    }
    movable.forEach((s, k) => (p[s] = pool[k]));
    let e = evaluate(M, p, ctx),
      cur = e.hard * 1000 + e.soft;
    for (let it = 0; it < 4500; it++) {
      const x = movable[Math.floor(Math.random() * movable.length)],
        y = movable[Math.floor(Math.random() * movable.length)];
      if (x === y || p[x] === p[y]) continue;
      let t = p[x];
      p[x] = p[y];
      p[y] = t;
      const e2 = evaluate(M, p, ctx),
        c2 = e2.hard * 1000 + e2.soft;
      if (c2 <= cur || Math.random() < 0.002) {
        cur = c2;
        e = e2;
      } else {
        t = p[x];
        p[x] = p[y];
        p[y] = t;
      }
    }
    if (!best || cur < best.cost) best = { cost: cur, hard: e.hard, p: Int32Array.from(p) };
    if (best.hard === 0 && restart >= 3) break;
  }
  return best;
}
let generating = false;
async function generate(fromKey) {
  if (generating) return;
  const names = C.students;
  const dup = names.filter((n, i) => names.indexOf(n) !== i);
  const M = buildModel(C.layout);
  const fail = (m) => {
    $("genResult").innerHTML = `<div class="warnbox">${m}</div>`;
  };
  if (!names.length) return fail(`Skriv elevernes navne under Elever.`);
  if (dup.length) return fail(`To elever har samme navn: ${esc(dup.join(", "))}.`);
  if (M.G.n < names.length)
    return fail(`Der er ${M.G.n} pladser til ${names.length} elever. Tilføj pladser under Lokale.`);
  const wl = weekList().filter((x) => fromKey == null || wkKey(x.y, x.w) >= fromKey);
  if (!wl.length) return fail("Der er ingen uger i perioden.");
  const conflicts = ruleCheck();
  checkpoint();
  generating = true;
  $("btnGen").disabled = true;
  $("btnGenFrom").disabled = true;
  $("genResult").innerHTML = "";
  const kept =
    fromKey == null
      ? []
      : ((C.plan && C.plan.weeks) || []).filter((w) => wkKey(w.y, w.w) < fromKey);
  const plan = kept.slice(),
    problems = [];
  for (let k = 0; k < wl.length; k++) {
    $("genStatus").textContent = `Laver ${weekLabel(wl[k].y, wl[k].w)} …`;
    $("prog").style.width = (100 * k) / wl.length + "%";
    await new Promise((r) => setTimeout(r, 0));
    // kun nye pladser i de valgte uger – ellers sidder de som ugen før
    const ch = changeWeeks();
    if (k && ch.size && !ch.has(wl[k].w)) {
      const prev = plan[plan.length - 1];
      plan.push({ y: wl[k].y, w: wl[k].w, seats: clone(prev.seats), layout: clone(prev.layout), same: prev.same || prev.w });
      continue;
    }
    const best = solveWeek(M, ctxFrom(plan));
    plan.push({ y: wl[k].y, w: wl[k].w, seats: arrToSeats(M, best.p), layout: clone(C.layout) });
    if (best.hard > 0) problems.push(wl[k].w);
  }
  $("prog").style.width = "100%";
  C.plan = { weeks: plan, made: new Date().toISOString() };
  persist();
  generating = false;
  $("btnGen").disabled = false;
  $("btnGenFrom").disabled = false;
  $("genStatus").textContent = "";
  const what =
    fromKey == null
      ? `${wl.length} uger`
      : `${wl.length} uger fra ${weekLabel(wl[0].y, wl[0].w)} (${kept.length} tidligere uger er uændrede)`;
  $("genResult").innerHTML = (conflicts.length ? ruleCheckHtml() : "") + (problems.length
    ? `<div class="warnbox">Planen er lavet for ${what}, men i uge ${problems.join(", ")} kunne ikke alle regler overholdes. Se detaljerne under Se plan. Prøv at lave planen igen, eller løsn en regel.</div>`
    : `<div class="okbox">Planen er klar: ${what}, og alle regler er overholdt. <button class="b" id="goView">Se planen</button></div>`);
  const g = $("goView");
  if (g) g.onclick = () => showTab("vis");
  $("weekSel").innerHTML = "";
  fillWeekSel();
}
$("btnGen").onclick = () => generate(null);
$("btnGenFrom").onclick = () => generate(+$("fromWeek").value);

// ================= view =================
let viewMode = "2d",
  search = "",
  selSeat = null;
function planWeeks() {
  return (C.plan && C.plan.weeks) || [];
}
function fillWeekSel() {
  const sel = $("weekSel"),
    P = planWeeks(),
    prev = sel.value;
  sel.innerHTML = P.map((p, i) => `<option value="${i}">${weekLabel(p.y, p.w)}${p.same ? ` · som uge ${p.same}` : ""}</option>`).join("");
  if (prev !== "" && +prev < P.length) sel.value = prev;
  else {
    const today = new Date();
    let k = 0;
    for (let i = 0; i < P.length; i++) {
      const f = new Date(mondayOf(P[i].y, P[i].w).getTime() + 5 * 864e5);
      k = i;
      if (today < f) break;
    }
    sel.value = k;
  }
}
function curIdx() {
  return +$("weekSel").value || 0;
}
function curWeekObj() {
  const P = planWeeks();
  return P.length ? P[curIdx()] : null;
}
function stepWeek(d, onBoard) {
  const s = $("weekSel");
  const v = +s.value + d;
  if (v < 0 || v >= s.options.length) return;
  s.value = v;
  selSeat = null;
  renderView();
  if (onBoard) renderBoard();
}
$("weekSel").onchange = () => {
  selSeat = null;
  renderView();
};
$("prev").onclick = () => stepWeek(-1);
$("next").onclick = () => stepWeek(1);
$("search").oninput = (e) => {
  search = e.target.value.trim().toLowerCase();
  renderView();
};
document.querySelectorAll("#modes [data-m]").forEach(
  (b) =>
    (b.onclick = () => {
      viewMode = b.dataset.m;
      document
        .querySelectorAll("#modes [data-m]")
        .forEach((x) => x.classList.toggle("on", x === b));
      renderView();
    }),
);

function weekViolations(i) {
  const P = planWeeks(),
    wk = P[i],
    M = weekModel(wk);
  return evaluate(M, planToArr(M, wk), ctxFrom(P.slice(0, segStart(P, i))), true).msgs;
}
// ---------- regeltjek: kan reglerne overholdes samtidig? ----------
// Finder modsigelser, før planen laves. Kun "skal"-regler kan gøre en plan umulig.
function ruleCheck() {
  const out = [];
  const M = buildModel(C.layout),
    G = M.G,
    nm = (i) => M.names[i];
  if (!M.N) return out;
  if (G.n < M.N) out.push(`Der er ${G.n} pladser til ${M.N} elever.`);
  // forreste rækker
  const fr = Object.entries(M.front).filter(([, f]) => !f.weak);
  [...new Set(fr.map(([, f]) => f.v))].forEach((v) => {
    const need = fr.filter(([, f]) => f.v <= v).map(([a]) => nm(a));
    const have = G.rowIdx.filter((r) => r <= v).length;
    if (need.length > have)
      out.push(`${need.length} elever skal sidde ${v > 1 ? `i de forreste ${v} rækker` : "på forreste række"}, men der er kun ${have} pladser dér (${need.join(", ")}).`);
  });
  // tæt på tavlen
  const nb = Object.entries(M.nearBoard).filter(([, f]) => !f.weak);
  [...new Set(nb.map(([, f]) => f.v))].forEach((v) => {
    const need = nb.filter(([, f]) => f.v <= v).map(([a]) => nm(a));
    if (need.length > Math.min(v, G.n))
      out.push(`${need.length} elever skal have en af de ${v} pladser nærmest tavlen (${need.join(", ")}).`);
  });
  // faste pladser
  const bySeat = {};
  (C.rules.place || [])
    .filter((p) => p.type === "fixed" && !isWeak(p) && C.students.includes(p.name))
    .forEach((p) => {
      if (p.val > G.n) out.push(`${p.name} skal have plads ${p.val}, men lokalet har kun ${G.n} pladser.`);
      (bySeat[p.val] = bySeat[p.val] || []).push(p.name);
    });
  Object.entries(bySeat).forEach(([v, ns]) => ns.length > 1 && out.push(`${ns.join(" og ")} er begge låst til plads ${v}.`));
  for (const a in M.fixed) {
    const f = M.front[a];
    if (f && !f.weak && G.rowIdx[M.fixed[a]] > f.v) out.push(`${nm(a)} er låst til plads ${M.fixed[a] + 1}, men ${f.why}.`);
  }
  // sammen og ikke sammen
  const pk = (a, b) => [a, b].sort().join("|");
  const tog = new Map((C.rules.together || []).filter((p) => !isWeak(p)).map((p) => [pk(p.a, p.b), p]));
  (C.rules.avoid || [])
    .filter((p) => !isWeak(p) && tog.has(pk(p.a, p.b)))
    .forEach((p) => out.push(`${p.a} og ${p.b} skal både sidde sammen og ikke sidde sammen.`));
  // for mange "sammen med"
  const maxMates = M.togSame ? Math.max(...G.tables.map((t) => t.length)) - 1 : 2;
  const deg = {};
  M.together.filter(([, , w]) => !w).forEach(([a, b]) => ((deg[a] = (deg[a] || 0) + 1), (deg[b] = (deg[b] || 0) + 1)));
  Object.entries(deg).forEach(([a, d]) => d > maxMates && out.push(`${nm(a)} skal sidde sammen med ${d} elever, men kan højst have ${maxMates} ved sit bord.`));
  // mærker, der skal spredes
  (C.tags || [])
    .filter((t) => t.rule === "spread" && !isWeak(t))
    .forEach((t) => {
      const n = t.members.filter((x) => C.students.includes(x)).length;
      if (n > G.tables.length) out.push(`${n} elever med mærket "${t.name}" skal spredes, men der er kun ${G.tables.length} borde.`);
    });
  return out;
}
function ruleCheckHtml() {
  const c = ruleCheck();
  return c.length
    ? `<div class="warnbox"><b>🧩 Regeltjek – disse regler kan ikke overholdes samtidig:</b><ul style="margin:6px 0 0;padding-left:20px">${c.map((x) => `<li>${esc(x)}</li>`).join("")}</ul><div class="small" style="margin-top:6px">Ret reglerne, eller gør en af dem til en <b>bør</b>-regel (klik på "skal").</div></div>`
    : C.students.length
      ? `<div class="okbox small">🧩 Regeltjek: reglerne kan overholdes samtidig.</div>`
      : "";
}
function weekWeak(i) {
  const P = planWeeks(),
    wk = P[i],
    M = weekModel(wk);
  return evaluate(M, planToArr(M, wk), ctxFrom(P.slice(0, segStart(P, i))), true).weakMsgs;
}
// Hvilke elever nævnes i beskederne om brudte regler? (længste navne først, så "Anna" ikke tager "Anna B")
function badNamesFrom(msgs) {
  const names = C.students.slice().sort((a, b) => b.length - a.length);
  const bad = new Set();
  msgs.forEach((m) => {
    let t = " " + m + " ";
    names.forEach((n) => {
      const re = new RegExp(
        "(^|[^\\p{L}])" + n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![\\p{L}])",
        "u",
      );
      if (re.test(t)) {
        bad.add(n);
        t = t.replace(re, "$1#");
      }
    });
  });
  return bad;
}
function markBad(text, bad) {
  let t = esc(text);
  [...bad]
    .sort((a, b) => b.length - a.length)
    .forEach((n) => (t = t.split(esc(n)).join(`<b class="badname">${esc(n)}</b>`)));
  return t;
}
function renderView() {
  const has = planWeeks().length > 0;
  $("noPlan").style.display = has ? "none" : "block";
  if (has && !$("weekSel").options.length) fillWeekSel();
  const show = (id, on) => ($(id).style.display = on ? "block" : "none");
  show("v2d", has && viewMode === "2d");
  show("swapTip", has && viewMode === "2d");
  if (has && viewMode === "2d") renderSwapTip();
  if (typeof renderSeatCard === "function") renderSeatCard();
  show("v3d", has && viewMode === "3d");
  show("vList", has && viewMode === "list");
  show("vGroups", has && viewMode === "groups");
  show("vStats", has && viewMode === "stats");
  $("weekCheck").innerHTML = "";
  if (!has) return;
  const wk = curWeekObj();
  let bad = new Set();
  if (viewMode !== "stats") {
    const v = weekViolations(curIdx());
    bad = badNamesFrom(v);
    const changed = layoutSig(wk.layout) !== layoutSig(C.layout);
    $("weekCheck").innerHTML =
      (v.length
        ? `<div class="warnbox"><b>Regler der ikke er overholdt i denne uge:</b> <span class="small">(eleverne er markeret med rødt)</span><br>${v.map((x) => markBad(x, bad)).join("<br>")}</div>`
        : `<div class="okbox small">Alle regler er overholdt i denne uge.</div>`) +
      ((w) =>
        w.length
          ? `<div class="infobox small"><b>"Bør"-regler, der ikke kunne opfyldes i denne uge:</b> ${w.map(esc).join(" · ")}</div>`
          : "")(weekWeak(curIdx())) +
      (changed && curIdx() === planWeeks().length - 1
        ? `<div class="infobox small">Bordopstillingen er ændret siden planen blev lavet. Brug <b>Lav planen om fra en bestemt uge</b> under Uger og plan for at bruge den nye opstilling.</div>`
        : "");
  }
  $("weekCheck").innerHTML += absentBox(wk);
  if (viewMode === "2d") $("v2d").innerHTML = svg2d(wk, { interactive: true, bad });
  if (viewMode === "list") $("vList").innerHTML = listHtml(wk, bad);
  if (viewMode === "3d") show3d(wk);
  if (viewMode === "groups") renderGroups(wk);
  if (viewMode === "stats") renderStats();
}

// ---------- 2D ----------
const GROUP_COLORS = THEME.groups;
// Lille mærke med gruppens nummer i gruppens farve – står der, hvor pladsens nummer plejer at stå
function groupPill(x, y, g, opt) {
  const f1 = (v) => (+v).toFixed(1);
  return `<g class="gpill" data-g="${g}"><rect x="${f1(x - 12)}" y="${f1(y - 8)}" width="24" height="16" rx="8" fill="${opt.groupColor(g)}" stroke="#2d2f3a" stroke-opacity=".35"/><text x="${f1(x)}" y="${f1(y + 4)}" text-anchor="middle" font-size="11" font-weight="800" fill="#1f2330">${g + 1}</text></g>`;
}
// ---------- fravær i dag ----------
// Klassehjælper sender dagens fraværende (PP.setAbsent). Den faste plan ændres ikke:
// elever, hvis sidekammerater alle er væk, får en midlertidig makker i dag.
let absentNames = [];
function isTodayWeek(wk) {
  const t = isoWeek(new Date());
  return !!wk && wk.y === t.y && wk.w === t.w;
}
function absentInfo(wk) {
  if (!absentNames.length || !wk || !wk.seats || !isTodayWeek(wk)) return null;
  const M = weekModel(wk),
    G = M.G,
    ab = new Set(absentNames),
    name = (i) => wk.seats[i + 1] || "";
  const nb = Array.from({ length: G.n }, () => []);
  for (const [i, j] of M.nbPairs) {
    nb[i].push(j);
    nb[j].push(i);
  }
  const awaySeats = [];
  const lone = [];
  for (let i = 0; i < G.n; i++) {
    const n = name(i);
    if (!n) continue;
    if (ab.has(n)) {
      awaySeats.push(i);
      continue;
    }
    const mates = nb[i].filter((j) => name(j));
    if (mates.length && mates.every((j) => ab.has(name(j)))) lone.push(i);
  }
  if (!awaySeats.length) return null;
  // par de ensomme elever med den nærmeste anden ensomme elev
  const d2 = (a, b) => (G.pos[a].dx - G.pos[b].dx) ** 2 + (G.pos[a].dy - G.pos[b].dy) ** 2;
  const left = lone.slice(),
    moves = [];
  while (left.length > 1) {
    const a = left.shift();
    let bi = 0;
    left.forEach((b, k) => d2(a, b) < d2(a, left[bi]) && (bi = k));
    const b = left.splice(bi, 1)[0];
    // b flytter hen på en tom plads (en fraværendes) ved siden af a
    const to = nb[a].find((j) => ab.has(name(j)));
    moves.push({ who: name(b), from: b, to, mate: name(a), seat: a });
  }
  const single = left.length ? name(left[0]) : null;
  return { away: awaySeats.map(name), awaySeats, lone: lone.map(name), moves, single };
}
function absentBox(wk) {
  const A = absentInfo(wk);
  if (!A) return "";
  const mv = A.moves.map(
    (m) =>
      `<li><b>${esc(m.who)}</b> sidder i dag sammen med <b>${esc(m.mate)}</b>${m.to != null ? ` – på pladsen ved siden af (nr. ${m.to + 1})` : ""}</li>`,
  );
  if (A.single)
    mv.push(`<li><b>${esc(A.single)}</b> mangler sin sidekammerat i dag – sæt eleven sammen med et par i nærheden.</li>`);
  return `<div class="absbox"><b>🚪 Fravær i dag (${A.away.length}):</b> ${A.away.map(esc).join(", ")}. Den faste plan er ikke ændret.${
    mv.length ? `<div class="small" style="margin-top:4px">Midlertidige makkere:</div><ul>${mv.join("")}</ul>` : ` <span class="small">Ingen står alene.</span>`
  }</div>`;
}
function svg2d(wk, opt) {
  opt = opt || {};
  const L = wk.layout || C.layout,
    G = geometry(L);
  const S = 100,
    M = 62;
  const W = G.W * S + 2 * M,
    H = G.H * S + 2 * M;
  const X = (x) => M + x * S,
    Y = (y) => M + y * S;
  const f1 = (v) => Math.round(v * 10) / 10;
  let s = `<svg viewBox="0 0 ${f1(W)} ${f1(H)}" xmlns="http://www.w3.org/2000/svg" font-family="Segoe UI,system-ui,sans-serif"${opt.edit ? ' style="touch-action:none"' : ""}>`;
  s += `<rect x="6" y="6" width="${f1(W - 12)}" height="${f1(H - 12)}" rx="14" fill="${THEME.room}" stroke="${THEME.roomLine}" stroke-width="2"/>`;
  const bl = Math.min(320, (L.board === "left" || L.board === "right" ? H : W) * 0.5);
  if (L.board === "top")
    s += `<rect x="${W / 2 - bl / 2}" y="18" width="${bl}" height="22" rx="5" fill="${THEME.board}"/><text x="${W / 2}" y="34" text-anchor="middle" font-size="13" fill="${THEME.boardText}" font-weight="700">TAVLE</text>`;
  if (L.board === "bottom")
    s += `<rect x="${W / 2 - bl / 2}" y="${H - 40}" width="${bl}" height="22" rx="5" fill="${THEME.board}"/><text x="${W / 2}" y="${H - 24}" text-anchor="middle" font-size="13" fill="${THEME.boardText}" font-weight="700">TAVLE</text>`;
  if (L.board === "left")
    s += `<rect x="18" y="${H / 2 - bl / 2}" width="22" height="${bl}" rx="5" fill="${THEME.board}"/><text x="33" y="${H / 2}" text-anchor="middle" font-size="13" fill="${THEME.boardText}" font-weight="700" transform="rotate(-90 33 ${H / 2})">TAVLE</text>`;
  if (L.board === "right")
    s += `<rect x="${W - 40}" y="${H / 2 - bl / 2}" width="22" height="${bl}" rx="5" fill="${THEME.board}"/><text x="${W - 25}" y="${H / 2}" text-anchor="middle" font-size="13" fill="${THEME.boardText}" font-weight="700" transform="rotate(90 ${W - 25} ${H / 2})">TAVLE</text>`;
  const wn = L.windows;
  if (wn === "left" || wn === "right") {
    const wx = wn === "left" ? 6 : W - 14;
    for (let y = 0; y < G.H - 0.3; y += 1.3)
      s += `<rect x="${wx}" y="${f1(Y(y))}" width="8" height="78" fill="${THEME.window}"/>`;
  }
  if (wn === "top" || wn === "bottom") {
    const wy = wn === "top" ? 6 : H - 14;
    for (let x = 0; x < G.W - 0.5; x += 1.4)
      s += `<rect x="${f1(X(x))}" y="${wy}" width="100" height="8" fill="${THEME.window}"/>`;
  }
  G.objs.forEach((o, oi) => {
    const sel = opt.edit && oi === selO;
    const a = opt.edit ? ` data-o="${oi}" style="cursor:move"` : "";
    const f = FURN[o.type] || FURN.X,
      sz = furnSize(o);
    const w = sz.w * S,
      d = Math.max(sz.d * S, o.type === "M" ? 14 : 0);
    const rot = o.rot || 0,
      upright = rot % 180 === 0;
    s += `<g transform="translate(${f1(X(o.x))},${f1(Y(o.y))}) rotate(${rot})"${a}>`;
    s += `<rect x="${f1(-w / 2)}" y="${f1(-d / 2)}" width="${f1(w)}" height="${f1(d)}" rx="${o.type === "P" || o.type === "R" ? f1(Math.min(w, d) / 2) : o.type === "L" ? 10 : 4}" fill="${f.color}"${sel ? ` stroke="${THEME.pickLine}" stroke-width="3"` : ""}/>`;
    const fs = Math.min(12, d > 20 ? 12 : 9);
    if (f.label && (w > 34 || !upright)) {
      if (d >= 16)
        s += `<text x="0" y="${f1(fs / 2 - 1)}" text-anchor="middle" font-size="${fs}" fill="#fff" font-weight="700"${upright ? "" : ` transform="rotate(${-rot})"`}>${f.label}</text>`;
      else
        s += `<text x="0" y="${f1(-d / 2 - 4)}" text-anchor="middle" font-size="10" fill="${THEME.furnLabel}" font-weight="700">${f.label}</text>`;
    }
    s += `</g>`;
  });
  G.placed.forEach((t, ti) => {
    const fill = opt.deskFill
      ? opt.deskFill
      : opt.groupOf
        ? GROUP_COLORS[opt.groupOf[ti] % GROUP_COLORS.length]
        : deskColor(G, t);
    const sel = opt.edit && ti === selT;
    const lw = t.len * S,
      dw = t.depth * S,
      pitch = lw / t.n;
    s += `<g transform="translate(${f1(X(t.cx))},${f1(Y(t.cy))}) rotate(${t.rot})"${opt.edit ? ` data-t="${ti}" style="cursor:move"` : ""}>`;
    for (let k = 0; k < t.n; k++) {
      const lx = (k - (t.n - 1) / 2) * pitch;
      s += `<rect x="${f1(lx - 15)}" y="${f1(dw / 2 + 7)}" width="30" height="24" rx="9" fill="${THEME.chair}"/>`;
    }
    s += `<rect x="${f1(-lw / 2)}" y="${f1(-dw / 2)}" width="${f1(lw)}" height="${f1(dw)}" rx="5" fill="${fill}" stroke="${sel ? THEME.pickLine : THEME.deskLine}" stroke-width="${sel ? 3 : 1.5}"/>`;
    for (let k = 0; k < t.n; k++) {
      const lx = (k - (t.n - 1) / 2) * pitch,
        si = t.seats[k],
        name = wk.seats ? wk.seats[si + 1] || "" : "";
      if (k > 0)
        s += `<line x1="${f1(lx - pitch / 2)}" y1="${f1(-dw / 2 + 8)}" x2="${f1(lx - pitch / 2)}" y2="${f1(dw / 2 - 8)}" stroke="${THEME.deskDash}" stroke-dasharray="3 3"/>`;
      const sf = opt.seatFill && opt.seatFill(si);
      if (sf)
        s += `<rect x="${f1(lx - pitch / 2 + 3)}" y="${f1(-dw / 2 + 3)}" width="${f1(pitch - 6)}" height="${f1(dw - 6)}" rx="4" fill="${sf}"/>`;
      // gruppevisning: farven vises kun, når man peger på gruppen (ellers bliver det for uroligt)
      const sg = opt.seatGroup ? opt.seatGroup(si) : null;
      if (sg != null)
        s += `<rect class="gfill" data-g="${sg}" x="${f1(lx - pitch / 2 + 3)}" y="${f1(-dw / 2 + 3)}" width="${f1(pitch - 6)}" height="${f1(dw - 6)}" rx="4" fill="${opt.groupColor(sg)}" opacity="0"/>`;
      const hit =
          !opt.big && !opt.edit && !opt.seatFill && search && name.toLowerCase().includes(search),
        sl = opt.interactive && selSeat === si;
      if (hit || sl)
        s += `<rect x="${f1(lx - pitch / 2 + 3)}" y="${f1(-dw / 2 + 3)}" width="${f1(pitch - 6)}" height="${f1(dw - 6)}" rx="4" fill="${sl ? THEME.pick : THEME.hit}" stroke="${sl ? THEME.pickLine : THEME.hitLine}" stroke-width="3"/>`;
      // eleven her bryder en regel: rød stiplet ramme
      else if (opt.bad && name && opt.bad.has(name))
        s += `<rect x="${f1(lx - pitch / 2 + 3)}" y="${f1(-dw / 2 + 3)}" width="${f1(pitch - 6)}" height="${f1(dw - 6)}" rx="4" fill="rgba(229,72,77,.16)" stroke="#e5484d" stroke-width="3" stroke-dasharray="7 4"><title>${esc(name)} er med i en regel, der ikke er overholdt</title></rect>`;
    }
    s += `</g>`;
  });
  const AB = opt.print ? null : absentInfo(wk);
  for (let i = 0; i < G.n; i++) {
    const p = G.pos[i],
      t = G.placed[p.t];
    let name = wk.seats ? wk.seats[i + 1] || "" : "";
    if (AB) {
      const mv = AB.moves.find((m) => m.to === i);
      if (AB.awaySeats.includes(i)) {
        s += `<g class="abs-seat"><rect x="${f1(X(p.dx) - 30)}" y="${f1(Y(p.dy) - 24)}" width="60" height="48" rx="6" fill="${THEME.room}" fill-opacity=".72" stroke="${THEME.hitLine}" stroke-width="2" stroke-dasharray="4 3"><title>${esc(name)} er fraværende i dag</title></rect></g>`;
        s += `<text x="${f1(X(p.dx))}" y="${f1(Y(p.dy) + 28)}" text-anchor="middle" font-size="10" font-weight="700" fill="${THEME.hitLine}">${mv ? "→ " + esc(mv.who) : "fraværende"}</text>`;
      }
      if (AB.moves.some((m) => m.from === i))
        s += `<text x="${f1(X(p.dx))}" y="${f1(Y(p.dy) + 28)}" text-anchor="middle" font-size="10" font-weight="700" fill="${THEME.pickLine}">flytter i dag</text>`;
    }
    const fs = (name.length > 11 ? 10 : name.length > 8 ? 11.5 : 13) * (opt.big ? 1.15 : 1);
    const upright = t.rot % 180 === 0 && t.depth >= 0.5;
    const dn = ` data-n="${esc(name.toLowerCase())}"`;
    if (upright) {
      const pg = opt.seatGroup ? opt.seatGroup(i) : null;
      if (pg != null) s += groupPill(X(p.dx), Y(p.dy) - 13, pg, opt);
      else
        s += `<text x="${f1(X(p.dx))}" y="${f1(Y(p.dy) - 9)}" text-anchor="middle" font-size="12" fill="${THEME.seatNo}" font-weight="700">${opt.seatLabel ? opt.seatLabel(i) : i + 1}</text>`;
      if (name)
        s += nameText(name, X(p.dx), Y(p.dy) + 13, fs, (t.len * S) / t.n - 8, `${dn} font-weight="700" fill="${THEME.name}"`);
    } else if (t.rot % 180 === 90) {
      // lodret bord (fx i en hestesko): navnet står på bordet og går ud mod gangen – aldrig ind over stolen
      const cs = p.px < t.cx ? 1 : -1,
        dw = t.depth * S,
        x0 = X(t.cx) - (cs * dw) / 2 + cs * 4,
        anc = cs > 0 ? "start" : "end";
      const pg = opt.seatGroup ? opt.seatGroup(i) : null;
      if (pg != null) s += groupPill(X(t.cx), Y(p.dy) - (name ? 14 : 0), pg, opt);
      else
        s += `<text x="${f1(X(t.cx))}" y="${f1(Y(p.dy) - (name ? 10 : -4))}" text-anchor="middle" font-size="12" fill="${THEME.seatNo}" font-weight="700" stroke="${opt.groupOf ? "none" : deskColor(G, t)}" stroke-width="3" paint-order="stroke">${opt.seatLabel ? opt.seatLabel(i) : i + 1}</text>`;
      if (name && nameW(name, fs) <= dw - 6) s += nameText(name, X(t.cx), Y(p.dy) + 12, fs, dw - 6, `${dn} font-weight="700" fill="${THEME.name}" stroke="${THEME.halo}" stroke-width="4" paint-order="stroke"`);
      else if (name) s += nameSide(name, x0, Y(p.dy) + 12, fs, dw + 34, anc, `${dn} font-weight="700" fill="${THEME.name}" stroke="${THEME.halo}" stroke-width="4" paint-order="stroke"`);
    } else {
      const mx = (p.dx * 2 + p.px) / 3,
        my = (p.dy * 2 + p.py) / 3;
      const pg = opt.seatGroup ? opt.seatGroup(i) : null;
      if (pg != null) s += groupPill(X(p.dx), Y(p.dy) - (name ? 14 : 0), pg, opt);
      else
        s += `<text x="${f1(X(p.dx))}" y="${f1(Y(p.dy) - (name ? 10 : -4))}" text-anchor="middle" font-size="12" fill="${THEME.seatNo}" font-weight="700" stroke="${opt.groupOf ? "none" : deskColor(G, t)}" stroke-width="3" paint-order="stroke">${opt.seatLabel ? opt.seatLabel(i) : i + 1}</text>`;
      if (name)
        s += nameText(name, X(mx), Y(my) + 12, fs, Math.max(t.depth * S, (t.len * S) / t.n) + 10, `${dn} font-weight="700" fill="${THEME.name}" stroke="${THEME.halo}" stroke-width="4" paint-order="stroke"`);
    }
    if (opt.interactive && name && lockedSeatOf(name) === i)
      s += `<text class="lockmark" x="${f1(X(p.dx) + 22)}" y="${f1(Y(p.dy) - 12)}" text-anchor="middle" font-size="13"><title>${esc(name)} er låst til plads ${i + 1}</title>🔒</text>`;
    if (opt.interactive || opt.hits) {
      const mx = (p.dx + p.px) / 2,
        my = (p.dy + p.py) / 2;
      s += `<rect class="hit" data-s="${i}" x="${f1(X(mx) - 33)}" y="${f1(Y(my) - 45)}" width="66" height="90" fill="transparent" style="cursor:pointer"/>`;
    }
  }
  if (opt.path && opt.path.length) {
    // Elevens rejse: linjer mellem pladserne i ugernes rækkefølge. Ældre ture er svagere.
    const seen = {},
      n = opt.path.length;
    const pts = opt.path.map((i) => {
      const p = G.pos[i];
      const k = (seen[i] = (seen[i] || 0) + 1) - 1;
      return [X(p.dx) + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 22, Y(p.dy) + 2];
    });
    for (let k = 1; k < n; k++) {
      const a = pts[k - 1],
        b = pts[k],
        last = k === n - 1;
      s += `<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}" stroke="${THEME.pickLine}" stroke-width="${last ? 4 : 2.5}" stroke-linecap="round"${last ? "" : ' stroke-dasharray="6 6"'} opacity="${f1(0.12 + 0.75 * (k / (n - 1)) ** 2)}"/>`;
    }
    pts.forEach((q, k) => {
      const last = k === n - 1,
        op = f1(0.35 + 0.65 * (n > 1 ? k / (n - 1) : 1));
      s += `<g opacity="${last ? 1 : op}"><circle cx="${f1(q[0])}" cy="${f1(q[1])}" r="${last ? 15 : 11}" fill="${last ? THEME.pickLine : "#fff"}" stroke="${THEME.pickLine}" stroke-width="2.5"/><text x="${f1(q[0])}" y="${f1(q[1] + 4)}" text-anchor="middle" font-size="${last ? 12 : 11}" font-weight="800" fill="${last ? "#fff" : THEME.pickLine}">${opt.pathLabels ? opt.pathLabels[k] : k + 1}</text></g>`;
    });
  }
  return s + `</svg>`;
}
// ---------- byt pladser: klik på to pladser eller træk en elev ----------
// En elev kan låses til en plads. Låsen er en regel ("Fast plads nr."), så den gælder,
// når planen laves igen – og eleven kan ikke trækkes væk fra pladsen.
function lockedSeatOf(name) {
  const r = (C.rules.place || []).find((p) => p.type === "fixed" && p.name === name);
  return r ? r.val - 1 : null;
}
function toggleLock(seat) {
  const wk = curWeekObj();
  const n = wk && wk.seats[seat + 1];
  if (!n) return;
  checkpoint();
  if (lockedSeatOf(n) === seat) C.rules.place = C.rules.place.filter((p) => p.name !== n);
  else {
    // én plads-regel pr. elev, og ingen anden elev må være låst til samme plads
    C.rules.place = C.rules.place.filter((p) => p.name !== n && !(p.type === "fixed" && p.val === seat + 1));
    C.rules.place.push({ name: n, type: "fixed", val: seat + 1 });
  }
  persist();
  renderView();
}
// første uge i den periode, hvor eleverne sidder sådan (når der kun er nye pladser i bestemte uger)
function segStart(P, i) {
  while (i > 0 && P[i] && P[i].same) i--;
  return i;
}
function swapSeats(a, b) {
  const P = planWeeks(),
    i = curIdx(),
    wk = P[i];
  const x = wk.seats[a + 1],
    y = wk.seats[b + 1];
  checkpoint();
  // et bytte gælder hele perioden, hvor de sidder sådan
  let j = segStart(P, i);
  const swap1 = (w) => {
    if (y === undefined) delete w.seats[a + 1];
    else w.seats[a + 1] = y;
    if (x === undefined) delete w.seats[b + 1];
    else w.seats[b + 1] = x;
  };
  swap1(P[j]);
  for (j++; j < P.length && P[j].same; j++) swap1(P[j]);
  persist();
}
// Kan to pladser byttes? Låste elever må ikke flytte. Ellers: bliver der flere regelbrud?
function swapVerdicts(from) {
  const P = planWeeks(),
    i = curIdx(),
    wk = P[i],
    M = weekModel(wk),
    p = planToArr(M, wk),
    ctx = ctxFrom(P.slice(0, segStart(P, i)));
  const base = evaluate(M, p, ctx).hard;
  const nameAt = (s) => wk.seats[s + 1];
  const out = {};
  for (let t = 0; t < M.G.n; t++) {
    if (t === from) continue;
    const a = nameAt(from),
      b = nameAt(t);
    if ((a && lockedSeatOf(a) === from) || (b && lockedSeatOf(b) === t)) {
      out[t] = "lock";
      continue;
    }
    [p[from], p[t]] = [p[t], p[from]];
    const h = evaluate(M, p, ctx).hard;
    [p[from], p[t]] = [p[t], p[from]];
    out[t] = h <= base ? "ok" : "bad";
  }
  return out;
}
let dragJustEnded = false;
$("v2d").addEventListener("click", (e) => {
  if (dragJustEnded) return;
  if (e.target.closest("[data-lock]")) return;
  const r = e.target.closest(".hit");
  if (!r) return;
  const i = +r.dataset.s;
  if (selSeat === null) {
    selSeat = i;
  } else if (selSeat === i) {
    selSeat = null;
  } else {
    const wk = curWeekObj();
    const a = wk.seats[selSeat + 1],
      b = wk.seats[i + 1];
    if ((a && lockedSeatOf(a) === selSeat) || (b && lockedSeatOf(b) === i)) {
      toast("En låst elev kan ikke flyttes. Lås eleven op først.", "warn");
      selSeat = null;
      return renderView();
    }
    swapSeats(selSeat, i);
    selSeat = null;
  }
  renderView();
});
// træk og slip (mus, pen og finger)
(() => {
  let drag = null;
  const host = $("v2d");
  const hitAt = (x, y) => {
    const el = document.elementFromPoint(x, y);
    return el && el.closest && el.closest("#v2d .hit");
  };
  const paint = (V, over) =>
    host.querySelectorAll(".hit").forEach((h) => {
      const t = +h.dataset.s;
      const v = V[t];
      h.classList.toggle("dz-ok", v === "ok");
      h.classList.toggle("dz-bad", v === "bad" || v === "lock");
      h.classList.toggle("dz-over", over === t);
    });
  host.addEventListener("pointerdown", (e) => {
    const r = e.target.closest(".hit");
    if (!r || e.button > 0) return;
    const s = +r.dataset.s;
    const wk = curWeekObj();
    if (!wk || !wk.seats[s + 1]) return;
    drag = { s, x: e.clientX, y: e.clientY, on: false, id: e.pointerId, name: wk.seats[s + 1] };
  });
  window.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.on) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7) return;
      if (lockedSeatOf(drag.name) === drag.s) {
        toast(`${drag.name} er låst til plads ${drag.s + 1}.`, "warn");
        drag = null;
        return;
      }
      drag.on = true;
      drag.V = swapVerdicts(drag.s);
      drag.ghost = document.createElement("div");
      drag.ghost.className = "drag-ghost";
      drag.ghost.textContent = drag.name;
      document.body.appendChild(drag.ghost);
      host.classList.add("dragging");
    }
    e.preventDefault();
    drag.ghost.style.left = e.clientX + "px";
    drag.ghost.style.top = e.clientY + "px";
    const h = hitAt(e.clientX, e.clientY);
    drag.over = h ? +h.dataset.s : null;
    paint(drag.V, drag.over);
  });
  const end = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const d = drag;
    drag = null;
    if (!d.on) return;
    d.ghost.remove();
    host.classList.remove("dragging");
    paint({}, null);
    dragJustEnded = true;
    setTimeout(() => (dragJustEnded = false), 50);
    if (e && e.type === "pointercancel") return;
    const t = d.over;
    if (t == null || t === d.s) return;
    if (d.V[t] === "lock") {
      toast("En låst elev kan ikke flyttes. Lås eleven op først.", "warn");
      return;
    }
    swapSeats(d.s, t);
    selSeat = null;
    renderView();
    if (d.V[t] === "bad") toast("Byttet – men nu bliver en regel brudt (se den røde markering).", "warn");
  };
  window.addEventListener("pointerup", end);
  window.addEventListener("pointercancel", end);
})();
// låse-knappen under planen
$("swapTip").addEventListener("click", (e) => {
  const b = e.target.closest("[data-lock]");
  if (!b) return;
  toggleLock(+b.dataset.lock);
  selSeat = +b.dataset.lock;
  renderView();
});
// ---------- elevkort: hvorfor sidder eleven her? ----------
function seatCardHtml(si) {
  const P = planWeeks(),
    ci = curIdx(),
    wk = P[ci];
  const n = wk && wk.seats[si + 1];
  if (!n) return "";
  const M = weekModel(wk),
    p = planToArr(M, wk);
  const nameOf = (s) => wk.seats[s + 1];
  const mates = M.nbPairs.filter(([a, b]) => a === si || b === si).map(([a, b]) => nameOf(a === si ? b : a)).filter(Boolean);
  const R = C.rules;
  const rules = [];
  (R.place || []).filter((x) => x.name === n).forEach((x) =>
    rules.push(x.type === "fixed" ? `🔒 Fast plads ${x.val}` : x.type === "front" ? `⬆️ Skal sidde i de forreste ${x.val} række${x.val > 1 ? "r" : ""}` : `📋 Tæt på tavlen (${x.val} nærmeste)`),
  );
  (R.avoid || []).filter((x) => x.a === n || x.b === n).forEach((x) =>
    rules.push(`🚫 Ikke ${x.level === "close" ? "tæt på" : "ved siden af"} ${esc(x.a === n ? x.b : x.a)}`),
  );
  (R.together || []).filter((x) => x.a === n || x.b === n).forEach((x) => rules.push(`🤝 Sammen med ${esc(x.a === n ? x.b : x.a)}`));
  (C.tags || []).filter((t) => (t.members || []).includes(n)).forEach((t) =>
    rules.push(`🏷 ${esc(t.name)}${t.rule === "spread" ? " (spredes)" : t.rule === "front" ? " (forrest)" : ""}`),
  );
  // regelbrud, der handler om eleven
  const msgs = weekViolations(ci).filter((m) => (" " + m + " ").includes(" " + n + " ") || m.startsWith(n + " "));
  // de sidste uger: plads og sidekammerater
  const hist = [];
  for (let k = ci - 1; k >= 0 && hist.length < 4; k--) {
    const w = P[k];
    const s2 = Object.entries(w.seats).find(([, x]) => x === n);
    if (!s2) continue;
    const M2 = weekModel(w);
    const i2 = +s2[0] - 1;
    const m2 = M2.nbPairs.filter(([a, b]) => a === i2 || b === i2).map(([a, b]) => w.seats[(a === i2 ? b : a) + 1]).filter(Boolean);
    hist.push(`<li><b>Uge ${w.w}:</b> plads ${i2 + 1}${m2.length ? " ved " + m2.map(esc).join(" og ") : ""}</li>`);
  }
  const tog = (R.together || []).filter((x) => x.a === n || x.b === n).map((x) => (x.a === n ? x.b : x.a));
  const togNow = mates.filter((m) => tog.includes(m));
  const again = mates.filter((m) => !tog.includes(m) && hist.some((h) => h.includes(" " + esc(m))));
  const locked = lockedSeatOf(n) === si;
  return `<div class="sc-head"><b>${esc(n)}</b><span class="chip">Plads ${si + 1}</span>${locked ? `<span class="chip">🔒 låst</span>` : ""}<span class="sp"></span>
      ${viewMode === "3d" ? `<button class="b soft sm" data-eyeseat="${si}" title="Stil kameraet på elevens plads og kig mod tavlen">👁 Se fra pladsen</button>` : ""}<button class="b soft sm" data-lock="${si}">${locked ? "🔓 Lås op" : "🔒 Lås til pladsen"}</button><button class="icon-btn sm" data-sc="close" title="Luk">×</button></div>
    <div class="sc-grid">
      <div><div class="sc-h">Sidder ved</div>${mates.length ? mates.map((m) => `<span class="chip">${esc(m)}</span>`).join(" ") : `<span class="muted small">Ingen sidekammerat</span>`}</div>
      <div><div class="sc-h">Regler og mærker</div>${rules.length ? `<ul class="sc-l">${rules.map((r) => `<li>${r}</li>`).join("")}</ul>` : `<span class="muted small">Ingen regler for ${esc(n)}</span>`}</div>
      <div><div class="sc-h">Hvorfor her?</div>${
        msgs.length
          ? `<ul class="sc-l bad">${msgs.map((m) => `<li>⚠ ${esc(m)}</li>`).join("")}</ul>`
          : `<span class="small">✅ Alle regler for ${esc(n)} er overholdt.${locked ? " Eleven er låst til pladsen." : (R.place || []).some((x) => x.name === n && x.type === "front") ? " Pladsen er forrest, som reglen siger." : ""}${togNow.length ? ` Sidder ved ${togNow.map(esc).join(" og ")}, som reglen siger.` : ""} Planen giver nye sidekammerater fra uge til uge${again.length ? ` – men ${again.map(esc).join(" og ")} har siddet ved ${esc(n)} for nylig` : ""}.</span>`
      }</div>
      <div><div class="sc-h">De sidste uger</div>${hist.length ? `<ul class="sc-l">${hist.join("")}</ul>` : `<span class="muted small">Første uge i planen</span>`}</div>
    </div>
    <div class="small muted" style="margin-top:6px">${viewMode === "2d" ? "Klik på en anden plads for at bytte, eller træk eleven derhen." : "Klik på en anden elev for at se dens kort."}</div>`;
}
function renderSeatCard() {
  const el = $("seatCard");
  if (!el) return;
  const html = selSeat !== null && (viewMode === "2d" || viewMode === "3d") ? seatCardHtml(selSeat) : "";
  el.hidden = !html;
  el.innerHTML = html;
}
$("seatCard").addEventListener("click", (e) => {
  const ey = e.target.closest("[data-eyeseat]");
  if (ey) return eyeView(+ey.dataset.eyeseat);
  const b = e.target.closest("[data-lock],[data-sc]");
  if (!b) return;
  if (b.dataset.sc === "close") selSeat = null;
  else {
    toggleLock(+b.dataset.lock);
    selSeat = +b.dataset.lock;
  }
  renderView();
});
function renderSwapTip() {
  const L = (C.rules.place || []).filter((p) => p.type === "fixed").length;
  $("swapTip").innerHTML = `Træk en elev hen på en anden plads – eller klik på to pladser for at bytte dem. Klik på en elev for at se elevkortet og låse eleven.${L ? ` <span class="chip">🔒 ${L} låst</span>` : ""}`;
}
function listHtml(wk, bad) {
  bad = bad || new Set();
  const away = isTodayWeek(wk) ? new Set(absentNames) : new Set();
  const td = (n) =>
    bad.has(n)
      ? `<span class="badname">⚠ ${esc(n)}</span>`
      : away.has(n)
        ? `<s title="Fraværende i dag">${esc(n)}</s> <small>🚪</small>`
        : esc(n);
  const rows = Object.entries(wk.seats)
    .map(([no, n]) => [n, +no])
    .sort((a, b) => a[0].localeCompare(b[0], "da"));
  const half = Math.ceil(rows.length / 2);
  let h = `<table class="list" style="width:100%;max-width:640px"><tr><th>Elev</th><th>Plads</th><th>Elev</th><th>Plads</th></tr>`;
  for (let i = 0; i < half; i++) {
    const a = rows[i],
      b = rows[i + half];
    h += `<tr><td>${td(a[0])}</td><td>${a[1]}</td><td>${b ? td(b[0]) : ""}</td><td>${b ? b[1] : ""}</td></tr>`;
  }
  return h + `</table>`;
}

// ---------- groups ----------
let groupSize = 4;
// Inde i Klassehjælper kommer grupperne fra fanen Grupper (null = brug bordgrupperne)
let extGroups = null;
function renderExtGroups(wk) {
  const E = extGroups;
  const editBtn = `<button class="b fun" id="btnEditGroups">👥 ${E.sets ? "Ret grupperne" : "Gå til Grupper"}</button>`;
  if (!E.sets || !E.sets.length) {
    $("vGroups").innerHTML =
      `<div class="hint" style="padding:30px;text-align:center"><b>Der er ingen grupper endnu.</b><br>Lav grupperne under fanen <b>Grupper</b>, så kan du se her, hvor gruppernes elever sidder.<br><br>${editBtn}</div>`;
  } else {
    const gOf = {};
    E.sets.forEach((g, gi) => g.forEach((n) => (gOf[n] = gi)));
    const col = (gi) => GROUP_COLORS[gi % GROUP_COLORS.length];
    const seatOfName = {};
    Object.entries(wk.seats || {}).forEach(([no, n]) => (seatOfName[n] = +no));
    const gName = (gi) => (E.names && E.names[gi]) || "Gruppe " + (gi + 1);
    let h = `<div class="toolbar"><span class="small" style="font-weight:700">${esc(E.title || "Grupperne fra fanen Grupper")}</span><span class="muted small">Tallet på pladsen er elevens gruppe. Peg på en gruppe for at se dens pladser.</span><span class="sp"></span>${editBtn}<button class="b" id="btnPrintGroups">🖨 Udskriv grupper</button></div>`;
    const grp = (si) => {
      const n = wk.seats ? wk.seats[si + 1] : null;
      return n && n in gOf ? gOf[n] : null;
    };
    const gopt = { seatGroup: grp, groupColor: col, deskFill: "#f4f2ee" };
    h += `<div class="svgw" id="grpSvg">${svg2d(wk, gopt)}</div>`;
    h +=
      `<div class="groupcards">` +
      E.sets
        .map(
          (g, gi) =>
            `<div class="gcardx" data-g="${gi}" style="--gc:${col(gi)}" title="Peg eller klik for at se gruppens pladser"><b><span class="gno">${gi + 1}</span> ${esc(gName(gi))}</b><br>${g
              .map(
                (n) =>
                  esc(n) +
                  (seatOfName[n]
                    ? ` <span class="muted small">· plads ${seatOfName[n]}</span>`
                    : ""),
              )
              .join("<br>")}</div>`,
        )
        .join("") +
      `</div>`;
    $("vGroups").innerHTML = h;
    $("btnPrintGroups").onclick = () => {
      const body = `<div class="pg"><h3>${esc(C.className)} – grupper – ${weekLabel(wk.y, wk.w)}</h3>${printSvg(wk, { ...gopt, deskFill: "#ffffff" })}<table>${E.sets
        .map(
          (g, gi) => `<tr><td><b>${gi + 1}. ${esc(gName(gi))}</b></td><td>${g.map(esc).join(", ")}</td></tr>`,
        )
        .join("")}</table></div>`;
      printHtml(C.className + " grupper uge " + wk.w, body);
    };
  }
  $("btnEditGroups").onclick = () => window.PP.onEditGroups && window.PP.onEditGroups();
  // peg på en gruppe: dens pladser får farve, resten bliver neutrale
  let pinned = null;
  const hl = (g) => {
    const svg = $("grpSvg");
    if (!svg) return;
    svg.classList.toggle("hl", g != null);
    svg.querySelectorAll(".gfill").forEach((r) => r.setAttribute("opacity", g != null && +r.dataset.g === g ? ".75" : "0"));
    svg.querySelectorAll(".gpill").forEach((p) => p.classList.toggle("dim", g != null && +p.dataset.g !== g));
    document.querySelectorAll("#vGroups .gcardx").forEach((c) => c.classList.toggle("on", +c.dataset.g === g));
  };
  document.querySelectorAll("#vGroups .gcardx").forEach((c) => {
    c.onmouseenter = () => hl(+c.dataset.g);
    c.onmouseleave = () => hl(pinned);
    c.onclick = () => {
      pinned = pinned === +c.dataset.g ? null : +c.dataset.g;
      hl(pinned);
    };
  });
  const svg = $("grpSvg");
  if (svg)
    svg.onmouseover = (e) => {
      const p = e.target.closest(".gpill");
      if (p) hl(+p.dataset.g);
    };
  if (svg) svg.onmouseleave = () => hl(pinned);
}
function makeGroups(L, size) {
  const G = geometry(L);
  const tc = G.placed.map((t) => ({ x: t.cx, y: t.cy, n: t.n }));
  const groupOfTable = new Array(tc.length).fill(-1);
  const groups = [];
  for (let t = 0; t < tc.length; t++) {
    if (groupOfTable[t] >= 0) continue;
    const g = [t];
    groupOfTable[t] = groups.length;
    let count = tc[t].n;
    while (count < size) {
      let best = -1,
        bd = 1e9;
      for (let u = 0; u < tc.length; u++) {
        if (groupOfTable[u] >= 0 || count + tc[u].n > size) continue;
        let d = 1e9;
        for (const v of g)
          d = Math.min(
            d,
            Math.abs(tc[u].y - tc[v].y) / CH + (Math.abs(tc[u].x - tc[v].x) / CW) * 0.9,
          );
        if (d < bd) {
          bd = d;
          best = u;
        }
      }
      if (best < 0 || bd > 3.2) break;
      g.push(best);
      groupOfTable[best] = groups.length;
      count += tc[best].n;
    }
    groups.push(g);
  }
  return { groups: groups.map((g) => g.flatMap((t) => G.tables[t])), groupOfTable };
}
function renderGroups(wk) {
  if (extGroups) return renderExtGroups(wk);
  const L = wk.layout || C.layout;
  const { groups, groupOfTable } = makeGroups(L, groupSize);
  let h = `<div class="toolbar"><span class="small" style="font-weight:600">Gruppestørrelse</span><select id="gSize">${[2, 3, 4, 5, 6, 8].map((n) => `<option${n === groupSize ? " selected" : ""}>${n}</option>`).join("")}</select><span class="muted small">Grupperne laves af borde, der står tæt sammen.</span><span class="sp"></span><button class="b" id="btnPrintGroups">🖨 Udskriv grupper</button></div>`;
  h += `<div class="svgw">${svg2d(wk, { groupOf: groupOfTable })}</div>`;
  h +=
    `<div class="groupcards">` +
    groups
      .map((g, i) => {
        const ns = g.map((s) => wk.seats[s + 1]).filter(Boolean);
        if (!ns.length) return "";
        return `<div style="background:${GROUP_COLORS[i % GROUP_COLORS.length]}"><b>Gruppe ${i + 1}</b><br>${ns.map(esc).join("<br>")}</div>`;
      })
      .join("") +
    `</div>`;
  $("vGroups").innerHTML = h;
  $("gSize").onchange = (e) => {
    groupSize = +e.target.value;
    renderGroups(wk);
  };
  $("btnPrintGroups").onclick = () => {
    const body = `<div class="pg"><h3>${esc(C.className)} – grupper – ${weekLabel(wk.y, wk.w)}</h3>${printSvg(wk, { groupOf: groupOfTable })}<table>${groups
      .map((g, i) => {
        const ns = g.map((s) => wk.seats[s + 1]).filter(Boolean);
        return ns.length
          ? `<tr><td><b>Gruppe ${i + 1}</b></td><td>${ns.map(esc).join(", ")}</td></tr>`
          : "";
      })
      .join("")}</table></div>`;
    printHtml(C.className + " grupper uge " + wk.w, body);
  };
}

// ---------- stats ----------
let statTab = "over",
  statWho = null;
const STAT_TABS = [
  ["over", "📊 Oversigt"],
  ["trip", "🧭 Elevens rejse"],
  ["heat", "🔥 Varmekort"],
  ["pairs", "🤝 Makkerskema"],
];
$("vStats").addEventListener("click", (e) => {
  const t = e.target.closest("[data-st]");
  if (t) {
    statTab = t.dataset.st;
    return renderStats();
  }
  const w = e.target.closest("[data-who]");
  if (w) {
    e.preventDefault();
    statWho = w.dataset.who;
    tripUpto = null;
    return renderStats();
  }
});
$("vStats").addEventListener("change", (e) => {
  if (e.target.id === "statWhoSel") {
    statWho = e.target.value;
    tripUpto = null;
    renderStats();
  }
});
// Fælles optælling for hele planen: hvem har siddet ved siden af hvem, og hvem sad hvor.
function statData() {
  const P = planWeeks(),
    names = C.students,
    N = names.length,
    idx = {};
  names.forEach((n, i) => (idx[n] = i));
  const cnt = Array.from({ length: N }, () => new Array(N).fill(0));
  const trips = names.map(() => []);
  const seatHist = {};
  for (const wk of P) {
    const M = weekModel(wk),
      p = planToArr(M, wk);
    const nb = {};
    for (const [i, j] of M.nbPairs) {
      const a = p[i],
        b = p[j];
      if (a >= 0 && b >= 0) {
        cnt[a][b]++;
        cnt[b][a]++;
        (nb[a] = nb[a] || []).push(b);
        (nb[b] = nb[b] || []).push(a);
      }
    }
    for (let s = 0; s < p.length; s++) {
      if (p[s] < 0) continue;
      const a = idx[M.names[p[s]]];
      if (a === undefined) continue;
      trips[a].push({ wk, seat: s, nb: (nb[p[s]] || []).map((b) => M.names[b]) });
      (seatHist[s] = seatHist[s] || []).push(names[a]);
    }
  }
  return { P, names, N, idx, cnt, trips, seatHist };
}
function renderStats() {
  const tabs = `<div class="seg statTabs" style="margin-bottom:14px">${STAT_TABS.map(([k, l]) => `<button data-st="${k}"${statTab === k ? ' class="on"' : ""}>${l}</button>`).join("")}</div>`;
  if (!C.students.length || !planWeeks().length) {
    $("vStats").innerHTML = tabs + `<p class="help">Lav en plan først.</p>`;
    return;
  }
  const D = statData();
  const body =
    statTab === "trip"
      ? statTrip(D)
      : statTab === "heat"
        ? statHeat(D)
        : statTab === "pairs"
          ? statPairs(D)
          : null;
  if (body === null) return renderStatsOverview(tabs);
  $("vStats").innerHTML = tabs + body;
}
// Elevens rejse: alle pladser eleven har haft, nummereret i ugernes rækkefølge.
let tripUpto = null;
function statTrip(D) {
  if (!statWho || D.idx[statWho] === undefined) statWho = D.names[0];
  const a = D.idx[statWho],
    all = D.trips[a];
  const upto = tripUpto === null || tripUpto > all.length ? all.length : Math.max(1, tripUpto);
  const T = all.slice(0, upto),
    cur = T[T.length - 1];
  const n = geometry(C.layout).n;
  const visited = new Set(T.map((t) => t.seat));
  const opts = D.names
    .slice()
    .sort((x, y) => x.localeCompare(y, "da"))
    .map((nm) => `<option${nm === statWho ? " selected" : ""}>${esc(nm)}</option>`)
    .join("");
  const mates = new Set();
  all.forEach((t) => t.nb.forEach((nm) => mates.add(nm)));
  let h = `<div class="row" style="margin-bottom:10px"><label class="small strong">Elev <select id="statWhoSel">${opts}</select></label>
    <span class="chip">🪑 ${new Set(all.map((t) => t.seat)).size} forskellige pladser</span><span class="chip">🤝 ${mates.size} forskellige sidekammerater</span><span class="chip">📅 ${all.length} uger</span></div>`;
  h += `<div class="tripBar"><button class="icon-btn" id="tripPrev" title="Uge før">◀</button><input type="range" id="tripRange" min="1" max="${all.length}" value="${upto}"><button class="icon-btn" id="tripNext" title="Uge efter">▶</button>
    <span class="tripNow">${cur ? `<b>Uge ${cur.wk.w}</b> · plads ${cur.seat + 1}${cur.nb.length ? " · ved " + cur.nb.map(esc).join(" og ") : ""}` : ""}</span>
    <button class="b ghost" id="tripPlay">▶ Afspil</button></div>`;
  h += `<p class="help">Træk i skyderen for at følge rejsen uge for uge. Cirklerne viser ugenumrene; den fyldte er den valgte uge.</p>`;
  h += `<div class="statSvg">${svg2d(
    { layout: C.layout, seats: {} },
    {
      deskFill: THEME.statDim || "#eeebf3",
      seatFill: (si) => (visited.has(si) ? THEME.pick : null),
      path: T.map((t) => t.seat).filter((s) => s < n),
      pathLabels: T.filter((t) => t.seat < n).map((t) => t.wk.w),
    },
  )}</div>`;
  h += `<details class="tripList"><summary class="small strong">Se alle uger som liste</summary><table class="list" style="margin-top:8px"><tr><th>Uge</th><th>Plads</th><th>Sad ved siden af</th></tr>${all
    .map(
      (t) =>
        `<tr><td>${t.wk.w}</td><td>${t.seat + 1}</td><td>${t.nb.map((nm) => `<a href="#" data-who="${esc(nm)}">${esc(nm)}</a>`).join(", ") || "–"}</td></tr>`,
    )
    .join("")}</table></details>`;
  return h;
}
let tripTimer = null;
function tripSet(v) {
  tripUpto = v;
  renderStats();
}
$("vStats").addEventListener("input", (e) => {
  if (e.target.id === "tripRange") tripSet(+e.target.value);
});
$("vStats").addEventListener("click", (e) => {
  const id = e.target.id;
  if (id !== "tripPrev" && id !== "tripNext" && id !== "tripPlay") return;
  const max = +$("tripRange").max,
    v = +$("tripRange").value;
  if (id === "tripPrev") tripSet(Math.max(1, v - 1));
  if (id === "tripNext") tripSet(Math.min(max, v + 1));
  if (id === "tripPlay") {
    clearInterval(tripTimer);
    let k = v >= max ? 1 : v;
    tripSet(k);
    tripTimer = setInterval(() => {
      if (statTab !== "trip" || !$("tripRange") || k >= max) return clearInterval(tripTimer);
      tripSet(++k);
    }, 700);
  }
});
// Makkerskema: hvem har siddet ved siden af hvem, og hvem har aldrig gjort det.
let pairsWho = "";
function statPairs(D) {
  const { names, N, cnt } = D;
  if (pairsWho && D.idx[pairsWho] === undefined) pairsWho = "";
  const shade = (v) => (v ? THEME.stats[Math.min(v, 4) - 1] : "");
  let total = 0,
    never = 0;
  const nev = names.map(() => []);
  for (let a = 0; a < N; a++)
    for (let b = a + 1; b < N; b++) {
      total++;
      if (!cnt[a][b]) (never++, nev[a].push(names[b]), nev[b].push(names[a]));
    }
  const opts = [`<option value="">Alle elever</option>`]
    .concat(
      names
        .slice()
        .sort((x, y) => x.localeCompare(y, "da"))
        .map((nm) => `<option${nm === pairsWho ? " selected" : ""}>${esc(nm)}</option>`),
    )
    .join("");
  let h = `<div class="row" style="margin-bottom:10px"><label class="small strong">Fremhæv <select id="pairsWhoSel">${opts}</select></label>
    <span class="chip">🤝 ${total - never} af ${total} par har siddet sammen</span><span class="chip">🚫 ${never} par aldrig</span><span class="chip">📅 ${D.P.length} uger</span></div>`;
  if (pairsWho) {
    const a = D.idx[pairsWho];
    const often = names
      .map((m, b) => [m, cnt[a][b]])
      .filter(([, v], b) => b !== a && v > 0)
      .sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], "da"));
    h += `<div class="pairs-who"><b>${esc(pairsWho)}</b> har siddet ved ${often.length} af ${N - 1} klassekammerater.
      <div class="small" style="margin-top:4px">${often.length ? "Oftest: " + often.slice(0, 5).map(([m, v]) => `${esc(m)} (${v} ${v === 1 ? "uge" : "uger"})`).join(", ") : "Har ikke siddet ved nogen endnu."}</div>
      <div class="small" style="margin-top:4px">Aldrig: ${nev[a].length ? nev[a].map((m) => `<a href="#" data-pw="${esc(m)}">${esc(m)}</a>`).join(", ") : "ingen – har siddet ved alle 🎉"}</div></div>`;
  }
  h += `<p class="help">Tallet viser, hvor mange uger to elever har siddet ved siden af hinanden. Tomme felter: aldrig. Klik på et navn for at fremhæve eleven.</p>`;
  h += `<div class="row small muted" style="margin-bottom:6px">Antal uger: ${[1, 2, 3, 4].map((v) => `<span style="display:inline-flex;align-items:center;gap:3px"><i style="width:16px;height:12px;border-radius:3px;background:${shade(v)};display:inline-block"></i>${v === 4 ? "4+" : v}</span>`).join(" ")} <span style="display:inline-flex;align-items:center;gap:3px"><i style="width:16px;height:12px;border-radius:3px;border:1px solid var(--line,#ddd);display:inline-block"></i>aldrig</span></div>`;
  const wi = pairsWho ? D.idx[pairsWho] : -1;
  h += `<div class="matrix${wi >= 0 ? " has-pick" : ""}"><table><thead><tr><th class="rn"></th>${names.map((n, b) => `<th${b === wi ? ' class="pick"' : ""}><div><a href="#" data-pw="${esc(n)}">${esc(n)}</a></div></th>`).join("")}</tr></thead><tbody>`;
  names.forEach((n, a) => {
    h +=
      `<tr${a === wi ? ' class="pick"' : ""}><th class="rn"><a href="#" data-pw="${esc(n)}">${esc(n)}</a></th>` +
      names
        .map((m, b) =>
          a === b
            ? `<td class="self"></td>`
            : `<td${b === wi ? ' class="pick"' : ""} style="background:${shade(cnt[a][b])}" title="${esc(n)} og ${esc(m)}: ${cnt[a][b] ? cnt[a][b] + (cnt[a][b] === 1 ? " uge" : " uger") : "aldrig"}">${cnt[a][b] || ""}</td>`,
        )
        .join("") +
      `</tr>`;
  });
  h += `</tbody></table></div>`;
  const order = names.map((n, a) => a).sort((x, y) => nev[y].length - nev[x].length || names[x].localeCompare(names[y], "da"));
  h += `<h3 style="margin-top:18px">Aldrig siddet sammen</h3>`;
  h += never
    ? `<p class="help">Eleverne med flest klassekammerater, de endnu ikke har siddet ved, står øverst. Brug listen, hvis du vil sætte nye par sammen, fx med en "sammen med"-regel.</p><table class="list pairs-never"><tr><th>Elev</th><th>Antal</th><th>Har aldrig siddet ved</th></tr>${order
        .filter((a) => nev[a].length)
        .map((a) => `<tr><td><a href="#" data-pw="${esc(names[a])}">${esc(names[a])}</a></td><td>${nev[a].length}</td><td class="small">${nev[a].map(esc).join(", ")}</td></tr>`)
        .join("")}</table>`
    : `<p class="help">Alle elever har siddet ved siden af hinanden mindst én gang. 🎉</p>`;
  return h;
}
$("vStats").addEventListener("click", (e) => {
  const a = e.target.closest("[data-pw]");
  if (!a) return;
  e.preventDefault();
  pairsWho = pairsWho === a.dataset.pw ? "" : a.dataset.pw;
  renderStats();
});
$("vStats").addEventListener("change", (e) => {
  if (e.target.id === "pairsWhoSel") {
    pairsWho = e.target.value;
    renderStats();
  }
});
// Varmekort: hvor mange forskellige elever har haft hver plads.
function statHeat(D) {
  const G = geometry(C.layout),
    weeks = D.P.length;
  const distinct = [];
  for (let s = 0; s < G.n; s++) distinct[s] = new Set(D.seatHist[s] || []).size;
  const used = distinct.filter((v) => v > 0);
  const max = Math.max(1, ...used),
    min = used.length ? Math.min(...used) : 0;
  const avg = used.length ? used.reduce((x, y) => x + y, 0) / used.length : 0;
  const HEAT = THEME.heat || ["#ff8a8a", "#ffc46b", "#ffe66d", "#b6ec7c", "#5fd49a"];
  const col = (v) => {
    if (!v) return null;
    const r = max === min ? 1 : (v - min) / (max - min);
    return HEAT[Math.round(r * (HEAT.length - 1))];
  };
  const seats = {};
  for (let s = 0; s < G.n; s++) if (distinct[s]) seats[s + 1] = distinct[s] + " elever";
  let h = `<div class="row" style="margin-bottom:10px"><span class="chip">📅 ${weeks} uger</span><span class="chip">⌀ ${avg.toFixed(1).replace(".", ",")} forskellige elever pr. plads</span><span class="chip">↕ fra ${min} til ${max}</span></div>`;
  h += `<p class="help">Hver plads viser, hvor mange <b>forskellige</b> elever der har siddet der i løbet af planen. Grøn betyder, at pladsen er gået på omgang hos mange; rød, at den er gået til færre. Jo mere ens farverne er, jo mere retfærdigt er pladserne fordelt.</p>`;
  h += `<div class="statSvg">${svg2d({ layout: C.layout, seats }, { deskFill: THEME.statDim || "#eeebf3", seatFill: (si) => col(distinct[si]) })}</div>`;
  h += `<div class="row small muted" style="margin-top:8px">Færre <span style="display:inline-flex;gap:2px">${HEAT.map((c) => `<i style="width:26px;height:12px;border-radius:3px;background:${c};display:inline-block"></i>`).join("")}</span> Flere</div>`;
  return h;
}
function renderStatsOverview(tabs) {
  const P = planWeeks(),
    names = C.students,
    N = names.length,
    idx = {};
  names.forEach((n, i) => (idx[n] = i));
  const cnt = Array.from({ length: N }, () => new Array(N).fill(0));
  const front = new Array(N).fill(0),
    back = new Array(N).fill(0),
    win = new Array(N).fill(0);
  for (const wk of P) {
    const M = weekModel(wk);
    const p = planToArr(M, wk);
    for (const [i, j] of M.nbPairs) {
      const a = p[i],
        b = p[j];
      if (a >= 0 && b >= 0) {
        cnt[a][b]++;
        cnt[b][a]++;
      }
    }
    for (let s = 0; s < p.length; s++) {
      const a = p[s];
      if (a < 0) continue;
      if (M.G.rowIdx[s] === 1) front[a]++;
      if (M.G.rowIdx[s] === M.G.nRows) back[a]++;
      if (M.G.win && M.G.win[s] <= 0.15) win[a]++;
    }
  }
  let never = 0,
    total = 0;
  for (let a = 0; a < N; a++)
    for (let b = a + 1; b < N; b++) {
      total++;
      if (!cnt[a][b]) never++;
    }
  const distinct = names.map((n, a) => cnt[a].filter((x) => x > 0).length);
  let h = `<p class="help">Tallene gælder hele planen (${P.length} uger). "Sidekammerat" er dem, der sidder lige ved siden af hinanden. ${total - never} af ${total} mulige par har siddet ved siden af hinanden mindst én gang.</p>`;
  h += `<h3>Pr. elev</h3><div style="overflow-x:auto"><table class="list"><tr><th>Elev</th><th>Forskellige sidekammerater</th><th>Uger forrest</th><th>Uger bagerst</th>${C.layout.windows !== "none" ? "<th>Uger ved vinduet</th>" : ""}</tr>`;
  names.forEach((n, a) => {
    h += `<tr><td>${esc(n)}</td><td>${distinct[a]}</td><td>${front[a]}</td><td>${back[a]}</td>${C.layout.windows !== "none" ? `<td>${win[a]}</td>` : ""}</tr>`;
  });
  h += `</table></div><p class="help" style="margin-top:14px">Se hvem der har siddet ved siden af hvem i <button class="b show" data-st="pairs">🤝 Makkerskema</button></p>`;
  $("vStats").innerHTML = tabs + h;
}

// ---------- smartboard ----------
$("btnBoard").onclick = () => {
  if (!curWeekObj()) return;
  $("board").style.display = "flex";
  renderBoard();
  try {
    const el = document.documentElement;
    el.requestFullscreen && el.requestFullscreen().catch(() => {});
  } catch (e) {}
};
// Tavlen: skifter man uge, glider navnene fra deres gamle pladser til de nye ("🎬 Afslør" viser det igen).
let boardKey = null;
// lange navne skal blive på pladsen: del ved bindestreg/mellemrum over to linjer, ellers mindre skrift
const r1 = (v) => Math.round(v * 10) / 10;
let nameCtx = null;
function nameW(str, fs) {
  try {
    if (!nameCtx) nameCtx = document.createElement("canvas").getContext("2d");
    nameCtx.font = `700 ${fs}px Segoe UI,system-ui,sans-serif`;
    return nameCtx.measureText(str).width;
  } catch (e) {
    return str.length * fs * 0.6;
  }
}
function nameText(name, x, y, fs, avail, attrs) {
  const one = (f, extra = "") =>
    `<text${attrs} x="${r1(x)}" y="${r1(y)}" text-anchor="middle" font-size="${r1(f)}"${extra}>${esc(name)}</text>`;
  if (!(avail > 0) || nameW(name, fs) <= avail) return one(fs);
  const cut = name.search(/[-\s](?=\S)/);
  if (cut > 0) {
    const a = name.slice(0, cut + 1).trim(),
      b = name.slice(cut + 1).trim();
    const f = Math.max(8, Math.min(fs, (fs * avail) / Math.max(nameW(a, fs), nameW(b, fs))));
    const lh = f * 1.05,
      y1 = y - lh / 2 + 1;
    const fitL = (t) => (nameW(t, f) > avail ? ` textLength="${r1(avail)}" lengthAdjust="spacingAndGlyphs"` : "");
    return `<text${attrs} x="${r1(x)}" y="${r1(y1)}" text-anchor="middle" font-size="${r1(f)}"><tspan x="${r1(x)}"${fitL(a)}>${esc(a)}</tspan><tspan x="${r1(x)}" dy="${r1(lh)}"${fitL(b)}>${esc(b)}</tspan></text>`;
  }
  const f = Math.max(8, (fs * avail) / nameW(name, fs));
  return one(f, nameW(name, f) > avail ? ` textLength="${r1(avail)}" lengthAdjust="spacingAndGlyphs"` : "");
}
// navn med fast venstre- eller højrekant (lodrette borde); deles i to linjer eller gøres mindre, hvis det er for bredt
function nameSide(name, x, y, fs, avail, anchor, attrs) {
  const one = (f, extra = "") => `<text${attrs} x="${r1(x)}" y="${r1(y)}" text-anchor="${anchor}" font-size="${r1(f)}"${extra}>${esc(name)}</text>`;
  if (nameW(name, fs) <= avail) return one(fs);
  const cut = name.search(/[-\s](?=\S)/);
  if (cut > 0) {
    const a = name.slice(0, cut + 1).trim(),
      b = name.slice(cut + 1).trim();
    const f = Math.max(8, Math.min(fs, (fs * avail) / Math.max(nameW(a, fs), nameW(b, fs))));
    const lh = f * 1.05;
    return `<text${attrs} x="${r1(x)}" y="${r1(y - lh / 2 + 1)}" text-anchor="${anchor}" font-size="${r1(f)}"><tspan x="${r1(x)}">${esc(a)}</tspan><tspan x="${r1(x)}" dy="${r1(lh)}">${esc(b)}</tspan></text>`;
  }
  const f = Math.max(8, (fs * avail) / nameW(name, fs));
  return one(f, nameW(name, f) > avail ? ` textLength="${r1(avail)}" lengthAdjust="spacingAndGlyphs"` : "");
}
function boardNamePos(svg) {
  const m = {};
  if (svg)
    svg.querySelectorAll("text[data-n]").forEach((t) => {
      const b = t.getBBox();
      m[t.dataset.n] = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    });
  return m;
}
function boardAnimate(svg, old) {
  const ts = [...svg.querySelectorAll("text[data-n]")];
  let k = 0;
  ts.forEach((t) => {
    const o = old[t.dataset.n];
    if (!o || !t.animate) return;
    const b = t.getBBox();
    const dx = o.x - (b.x + b.width / 2),
      dy = o.y - (b.y + b.height / 2);
    if (Math.abs(dx) + Math.abs(dy) < 2) return;
    t.style.transformBox = "fill-box";
    t.style.transformOrigin = "center";
    t.animate(
      [
        { transform: `translate(${dx}px,${dy}px) scale(1.15)`, offset: 0 },
        { transform: `translate(${dx * 0.5}px,${dy * 0.5 - 30}px) scale(1.25)`, offset: 0.5 },
        { transform: "translate(0px,0px) scale(1)", offset: 1 },
      ],
      { duration: 1500, delay: Math.min(900, k++ * 18), easing: "cubic-bezier(.65,0,.35,1)", fill: "backwards" },
    );
  });
}
function renderBoard(fromWk) {
  const wk = curWeekObj();
  if (!wk) return;
  const box = $("boardSvg");
  const key = wk.y + "-" + wk.w;
  let old = null;
  if (fromWk) {
    box.innerHTML = svg2d(fromWk, { big: true });
    old = boardNamePos(box.querySelector("svg"));
  } else if (anim3dOn && boardKey && boardKey !== key && box.querySelector("svg")) old = boardNamePos(box.querySelector("svg"));
  $("boardTitle").textContent = (fullTitle() ? fullTitle() + " – " : "") + weekLabel(wk.y, wk.w);
  box.innerHTML = svg2d(wk, { big: true });
  boardKey = key;
  if (old) boardAnimate(box.querySelector("svg"), old);
}
// "🎬 Afslør": vis, hvordan eleverne flytter fra sidste uge til denne uge
function boardReveal() {
  const wk = curWeekObj();
  const P = planWeeks();
  const i = P.findIndex((p) => p.w === wk.w && p.y === wk.y);
  if (i <= 0) return toast("Der er ingen uge før denne i planen.", "info");
  renderBoard(P[i - 1]);
}
function closeBoard() {
  if ($("board").style.display !== "flex") return;
  $("board").style.display = "none";
  try {
    document.fullscreenElement && document.exitFullscreen();
  } catch (e) {}
}
$("bClose").onclick = closeBoard;
if ($("bReveal")) $("bReveal").onclick = boardReveal;
$("bPrev").onclick = () => stepWeek(-1, true);
$("bNext").onclick = () => stepWeek(1, true);

// ---------- tilfældig elev, par og grupper ----------
const rndOut = {}; // klasse-id -> elever der ikke er med i dag (kun i denne session)
let rndTab = "one",
  rndPool = [],
  rndDrawn = [],
  rndLast = null;
const rndOutSet = () => (rndOut[C.id] = rndOut[C.id] || new Set());
const rndPresent = () => C.students.filter((n) => !rndOutSet().has(n));
function shuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function openRnd() {
  if (!C.students.length) return toast("Skriv elevernes navne under Elever først.", "bad");
  rndPool = [];
  rndDrawn = [];
  $("rnd").style.display = "flex";
  renderRndWho();
  setRndTab(rndTab);
}
function closeRnd() {
  $("rnd").style.display = "none";
}
$("btnRnd").onclick = openRnd;
$("bRnd").onclick = openRnd;
$("rndClose").onclick = closeRnd;
$("rnd").addEventListener("click", (e) => {
  if (e.target === $("rnd")) closeRnd();
});
function renderRndWho() {
  const out = rndOutSet();
  $("rndList").innerHTML = C.students
    .map(
      (n) =>
        `<label><input type="checkbox" value="${esc(n)}"${out.has(n) ? "" : " checked"}> ${esc(n)}</label>`,
    )
    .join("");
  const p = rndPresent().length;
  $("rndWhoSum").textContent =
    p === C.students.length ? `Alle ${p} er med` : `${p} af ${C.students.length} er med`;
  updateGroupInfo();
}
$("rndList").addEventListener("change", (e) => {
  const out = rndOutSet();
  if (e.target.checked) out.delete(e.target.value);
  else out.add(e.target.value);
  rndPool = rndPool.filter((n) => !out.has(n));
  renderRndWho();
});
$("rndAll").onclick = () => {
  rndOutSet().clear();
  renderRndWho();
};
$("rndNone").onclick = () => {
  C.students.forEach((n) => rndOutSet().add(n));
  renderRndWho();
};
function setRndTab(t) {
  rndTab = t;
  document
    .querySelectorAll("#rndTabs [data-rt]")
    .forEach((b) => b.classList.toggle("on", b.dataset.rt === t));
  document
    .querySelectorAll("#rnd [data-rp]")
    .forEach((d) => (d.style.display = d.dataset.rp === t ? "" : "none"));
  $("rndOpts").style.display = t === "one" ? "none" : "";
  $("rndOut").innerHTML = "";
  $("rndCopy").style.display = "none";
  rndLast = null;
  updateGroupInfo();
}
document
  .querySelectorAll("#rndTabs [data-rt]")
  .forEach((b) => (b.onclick = () => setRndTab(b.dataset.rt)));
// --- tilfældig elev ---
let spinning = false;
$("rndPick").onclick = () => {
  const present = rndPresent();
  if (!present.length) return toast("Ingen elever er med. Vælg dem under Hvem er med.", "bad");
  if (spinning) return;
  const noRep = $("rndNoRepeat").checked;
  if (noRep) {
    rndPool = rndPool.filter((n) => present.includes(n));
    if (!rndPool.length) {
      rndPool = shuffle(present);
      if (rndDrawn.length) toast("Alle har været trukket. Der startes forfra.", "info");
      rndDrawn = [];
    }
  }
  const pick = noRep ? rndPool.pop() : present[Math.floor(Math.random() * present.length)];
  spinning = true;
  const el = $("rndName");
  el.classList.add("spin");
  let k = 0;
  const steps = 14;
  (function tick() {
    if (k++ < steps) {
      el.textContent = present[Math.floor(Math.random() * present.length)];
      setTimeout(tick, 40 + k * 8);
      return;
    }
    el.classList.remove("spin");
    el.textContent = pick;
    spinning = false;
    if (noRep) {
      rndDrawn.push(pick);
      $("rndDrawn").textContent = `Trukket: ${rndDrawn.join(", ")} · ${rndPool.length} tilbage`;
    } else $("rndDrawn").textContent = "";
  })();
};
$("rndNoRepeat").onchange = () => {
  rndPool = [];
  rndDrawn = [];
  $("rndDrawn").textContent = "";
};
// --- par og grupper ---
function groupSizes(n, mode, val) {
  val = Math.max(1, Math.floor(val) || 1);
  let g = mode === "count" ? Math.min(val, n) : Math.max(1, Math.round(n / val));
  if (mode === "size" && val >= 2 && n / g > val + 0.5) g++;
  g = Math.max(1, Math.min(g, n));
  const base = Math.floor(n / g),
    extra = n % g;
  return Array.from({ length: g }, (_, i) => base + (i < extra ? 1 : 0));
}
function updateGroupInfo() {
  if (rndTab !== "groups") return;
  const n = rndPresent().length,
    mode = document.querySelector('input[name="rndMode"]:checked').value;
  const sizes = groupSizes(n, mode, +$("rndN").value);
  const cnt = {};
  sizes.forEach((s) => (cnt[s] = (cnt[s] || 0) + 1));
  $("rndGroupInfo").textContent =
    `${n} elever → ${sizes.length} grupper: ` +
    Object.keys(cnt)
      .sort((a, b) => b - a)
      .map((s) => `${cnt[s]} × ${s}`)
      .join(", ");
}
$("rndN").oninput = updateGroupInfo;
document.querySelectorAll('input[name="rndMode"]').forEach((r) => (r.onchange = updateGroupInfo));
function makeGroups2(sizes) {
  const present = rndPresent();
  const avoid = new Set(C.rules.avoid.map((p) => [p.a, p.b].sort().join("|")));
  const useRules = $("rndRules").checked && avoid.size;
  const conflicts = (groups) => {
    let k = 0;
    for (const g of groups)
      for (let i = 0; i < g.length; i++)
        for (let j = i + 1; j < g.length; j++) if (avoid.has([g[i], g[j]].sort().join("|"))) k++;
    return k;
  };
  let best = null;
  for (let t = 0; t < (useRules ? 400 : 1); t++) {
    const s = shuffle(present);
    let i = 0;
    const groups = sizes.map((z) => s.slice(i, (i += z)));
    const c = useRules ? conflicts(groups) : 0;
    if (!best || c < best.c) best = { groups, c };
    if (c === 0) break;
  }
  return best;
}
function showGroups(res, title) {
  rndLast = { title, groups: res.groups };
  $("rndOut").innerHTML = res.groups
    .map(
      (g, i) =>
        `<div style="background:${GROUP_COLORS[i % GROUP_COLORS.length]}"><b>${title} ${i + 1}</b>${g.map(esc).join("<br>")}</div>`,
    )
    .join("");
  if (res.c > 0)
    toast(
      `${res.c} par, der ikke må være sammen, kunne ikke undgås. Prøv igen, eller lav flere grupper.`,
      "bad",
    );
  $("rndCopy").style.display = "";
}
$("rndMakePairs").onclick = () => {
  const n = rndPresent().length;
  if (n < 2) return toast("Der skal være mindst to elever med.", "bad");
  const sizes = Array(Math.floor(n / 2)).fill(2);
  if (n % 2) sizes[sizes.length - 1] = 3;
  showGroups(makeGroups2(sizes), "Par");
};
$("rndMakeGroups").onclick = () => {
  const n = rndPresent().length;
  if (!n) return toast("Ingen elever er med.", "bad");
  const mode = document.querySelector('input[name="rndMode"]:checked').value;
  showGroups(makeGroups2(groupSizes(n, mode, +$("rndN").value)), "Gruppe");
};
$("rndCopy").onclick = async () => {
  if (!rndLast) return;
  const txt = rndLast.groups.map((g, i) => `${rndLast.title} ${i + 1}: ${g.join(", ")}`).join("\n");
  try {
    await navigator.clipboard.writeText(txt);
    toast("Resultatet er kopieret. Sæt det ind, hvor du vil.");
  } catch (e) {
    toast("Kunne ikke kopiere her. Markér teksten og kopiér den selv.", "bad");
  }
};

// ---------- print, cards, csv ----------
function weekPage(wk) {
  return `<div class="pg"><h3>${esc(fullTitle())} – ${weekLabel(wk.y, wk.w)}</h3>${printSvg(wk, {})}<div style="height:10px"></div>${listHtml(wk)}</div>`;
}
$("btnPrintWeek").onclick = () => {
  const wk = curWeekObj();
  if (wk) printHtml(C.className + " uge " + wk.w, weekPage(wk));
};
$("btnPrintAll").onclick = () => {
  const P = planWeeks();
  if (P.length) printHtml(C.className + " pladsplan", P.map(weekPage).join(""));
};
$("btnCards").onclick = () => {
  const wk = curWeekObj();
  if (!wk) return;
  const items = Object.entries(wk.seats)
    .map(([no, n]) => [+no, n])
    .sort((a, b) => a[0] - b[0]);
  const card = ([no, n]) =>
    `<div class="card"><div class="h flip">${esc(n)}<small>&nbsp;plads ${no}</small></div><div class="h"><span>${esc(n)}<small>plads ${no}</small></span></div></div>`;
  let body = "";
  for (let i = 0; i < items.length; i += 8)
    body += `<div class="pg"><div class="cards">${items
      .slice(i, i + 8)
      .map(card)
      .join("")}</div></div>`;
  printHtml(
    C.className + " bordkort uge " + wk.w,
    `<p style="font-size:10pt;color:#777">Klip ud langs de stiplede linjer og fold på midten. ${esc(weekLabel(wk.y, wk.w))}</p>` +
      body,
  );
};
$("btnCsv").onclick = () => {
  const P = planWeeks();
  if (!P.length) return;
  const names = C.students.slice().sort((a, b) => a.localeCompare(b, "da"));
  let csv = "Elev;" + P.map((p) => "Uge " + p.w).join(";") + "\n";
  for (const n of names) {
    csv +=
      n +
      ";" +
      P.map((p) => {
        const e = Object.entries(p.seats).find(([no, x]) => x === n);
        return e ? e[0] : "";
      }).join(";") +
      "\n";
  }
  saveFile(safeName(C.className) + " pladsplan.csv", "﻿" + csv, "text/csv;charset=utf-8");
};

// ---------- download som billede og PDF (til fx Drev) ----------
// En side i A4 liggende: titel, tegningen af lokalet og navnelisten
function weekSheetSvg(wk) {
  const W = 1123,
    H = 794;
  const ps = search;
  search = "";
  let plan = svg2d(wk, {});
  search = ps;
  const rows = Object.entries(wk.seats)
    .map(([no, n]) => [n, +no])
    .sort((a, b) => a[0].localeCompare(b[0], "da"));
  const cols = rows.length > 30 ? 2 : 1;
  const listW = cols * 170;
  const planW = W - 60 - listW - 30;
  plan = plan.replace(
    "<svg ",
    `<svg x="30" y="96" width="${planW}" height="${H - 140}" preserveAspectRatio="xMidYMin meet" `,
  );
  const per = Math.ceil(rows.length / cols);
  const lh = Math.min(22, (H - 150) / Math.max(per, 1));
  let list = "";
  rows.forEach(([n, no], i) => {
    const c = Math.floor(i / per),
      r = i % per;
    const x = W - 30 - listW + c * 170,
      y = 120 + r * lh;
    list += `<text x="${x}" y="${y}" font-size="${Math.min(15, lh * 0.72)}" fill="#2f2e2b">${esc(n)}</text><text x="${x + 160}" y="${y}" font-size="${Math.min(15, lh * 0.72)}" text-anchor="end" fill="#8a8578" font-weight="700">${no}</text>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Segoe UI,system-ui,Arial,sans-serif">
    <rect width="${W}" height="${H}" fill="#ffffff"/>
    <text x="30" y="52" font-size="26" font-weight="800" fill="#2f2e2b">${esc(fullTitle())}</text>
    <text x="30" y="80" font-size="16" fill="#8a8578">${esc(weekLabel(wk.y, wk.w))}</text>
    <text x="${W - 30 - listW}" y="90" font-size="13" font-weight="800" fill="#8a8578" letter-spacing="1">ELEV · PLADS</text>
    ${plan}${list}
    <text x="${W - 30}" y="${H - 18}" font-size="11" text-anchor="end" fill="#b5b0a5">Lavet med Pladsplanlæggeren</text>
  </svg>`;
}
function svgToCanvas(svg, scale) {
  return new Promise((ok, bad) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.width * scale;
      c.height = img.height * scale;
      const g = c.getContext("2d");
      g.fillStyle = "#fff";
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      ok(c);
    };
    img.onerror = bad;
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  });
}
const canvasBytes = (c, type, q) =>
  new Promise((ok) => c.toBlob((b) => b.arrayBuffer().then((a) => ok(new Uint8Array(a))), type, q));
// En lille PDF-skriver: én JPEG-side pr. uge i A4 liggende
function makePdf(pages) {
  const enc = new TextEncoder();
  const parts = [];
  let len = 0;
  const offs = [];
  const put = (x) => {
    const b = typeof x === "string" ? enc.encode(x) : x;
    parts.push(b);
    len += b.length;
  };
  const obj = (n, body) => {
    offs[n] = len;
    put(`${n} 0 obj\n`);
    body();
    put("\nendobj\n");
  };
  put("%PDF-1.4\n%\xE2\xE3\n");
  const n = pages.length;
  const kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ");
  obj(1, () => put("<< /Type /Catalog /Pages 2 0 R >>"));
  obj(2, () => put(`<< /Type /Pages /Kids [${kids}] /Count ${n} >>`));
  pages.forEach((p, i) => {
    const pg = 3 + i * 3;
    const draw = "q 842 0 0 595 0 0 cm /Im0 Do Q";
    obj(pg, () =>
      put(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /XObject << /Im0 ${pg + 2} 0 R >> >> /Contents ${pg + 1} 0 R >>`,
      ),
    );
    obj(pg + 1, () => put(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`));
    obj(pg + 2, () => {
      put(
        `<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpg.length} >>\nstream\n`,
      );
      put(p.jpg);
      put("\nendstream");
    });
  });
  const total = 3 + n * 3;
  const xref = len;
  let x = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let i = 1; i < total; i++) x += String(offs[i]).padStart(10, "0") + " 00000 n \n";
  put(x + `trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  const out = new Uint8Array(len);
  let o = 0;
  parts.forEach((b) => {
    out.set(b, o);
    o += b.length;
  });
  return out;
}
async function downloadPdf(weeks, name) {
  if (!weeks.length) return;
  toast("Laver PDF …", "info");
  const pages = [];
  for (const wk of weeks) {
    const c = await svgToCanvas(weekSheetSvg(wk), 2);
    pages.push({ w: c.width, h: c.height, jpg: await canvasBytes(c, "image/jpeg", 0.92) });
  }
  if (await saveFile(safeName(name) + ".pdf", makePdf(pages), "application/pdf"))
    toast("PDF'en er hentet – læg den i Drev, så kan kollegerne se den.");
}
$("btnPdfWeek").onclick = () => {
  const wk = curWeekObj();
  if (wk) downloadPdf([wk], `${fullTitle()} pladser uge ${wk.w}`);
};
$("btnPdfAll").onclick = () => {
  const P = planWeeks();
  if (P.length) downloadPdf(P, `${fullTitle()} pladsplan`);
};
$("btnPngWeek").onclick = async () => {
  const wk = curWeekObj();
  if (!wk) return;
  const c = await svgToCanvas(weekSheetSvg(wk), 2);
  if (
    await saveFile(
      safeName(`${fullTitle()} pladser uge ${wk.w}`) + ".png",
      await canvasBytes(c, "image/png"),
      "image/png",
    )
  )
    toast("Billedet er hentet.");
};
$("btnVikar").onclick = () => {
  const wk = curWeekObj();
  if (!wk) return;
  const notes = (C.notes || "").trim();
  const body = `<div class="pg"><h3>Vikarark – ${esc(fullTitle())} – ${weekLabel(wk.y, wk.w)}</h3>
    <p style="font-size:10pt;color:#666;margin:0 0 6px">Eleverne sidder som vist. Tavlen er markeret på tegningen.</p>${printSvg(wk, {})}
    ${notes ? `<h3 style="margin-top:12px">Noter fra læreren</h3><p style="white-space:pre-wrap;font-size:11pt;margin:0">${esc(notes)}</p>` : ""}
    <h3 style="margin-top:12px">Fravær og bemærkninger</h3><div style="border-bottom:1px solid #999;height:26px"></div><div style="border-bottom:1px solid #999;height:26px"></div><div style="border-bottom:1px solid #999;height:26px"></div>
    </div><div class="pg"><h3>${esc(fullTitle())} – navneliste</h3>${listHtml(wk)}</div>`;
  printHtml(C.className + " vikarark uge " + wk.w, body);
};
$("btnStudentView").onclick = () => {
  const P = planWeeks();
  if (!P.length) return;
  const ps = search;
  search = "";
  const data = P.map((w) => ({
    l: weekLabel(w.y, w.w),
    m: mondayOf(w.y, w.w).toISOString().slice(0, 10),
    s: printSvg(w, {}),
    t: listHtml(w),
  }));
  search = ps;
  const css = `body{margin:0;font-family:Segoe UI,system-ui,sans-serif;background:#f3f1ec;color:#2f2e2b;font-size:14px}header{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:10px 16px;background:#fff;border-bottom:1px solid #e3ded5}h1{font-size:16px;margin:0 10px 0 0}button,select,input{font:inherit;border:1px solid #d3ccc0;border-radius:8px;padding:6px 10px;background:#fff}main{padding:14px;max-width:1200px;margin:auto}.c{background:#fff;border:1px solid #e3ded5;border-radius:12px;padding:8px;overflow-x:auto;margin-bottom:12px}svg{width:100%;min-width:720px;height:auto;display:block}table{border-collapse:collapse;width:100%;max-width:640px}td,th{border-bottom:1px solid #e3ded5;padding:5px 10px;text-align:left}text.hit{fill:#b0654f}text.dim{opacity:.3}`;
  const js = `const W=${JSON.stringify(data).replace(/</g, "\\u003c")};const $=i=>document.getElementById(i);let q="";
$("w").innerHTML=W.map((w,i)=>'<option value="'+i+'">'+w.l+'</option>').join("");
let k=0;const now=new Date();for(let i=0;i<W.length;i++){k=i;if(now<new Date(new Date(W[i].m).getTime()+5*864e5))break;}$("w").value=k;
function show(){const w=W[+$("w").value];$("p").innerHTML=w.s;$("t").innerHTML=w.t;document.querySelectorAll("text[data-n]").forEach(e=>{const h=q&&e.dataset.n.includes(q);e.classList.toggle("hit",!!h);e.classList.toggle("dim",!!q&&!h);});}
$("w").onchange=show;$("a").onclick=()=>{if(+$("w").value>0){$("w").value=+$("w").value-1;show();}};$("b").onclick=()=>{if(+$("w").value<W.length-1){$("w").value=+$("w").value+1;show();}};
$("q").oninput=e=>{q=e.target.value.trim().toLowerCase();show();};show();`;
  const doc = `<!DOCTYPE html><html lang="da"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(fullTitle())} – pladser</title><style>${css}</style></head><body><header><h1>${esc(fullTitle())}</h1><button id="a">◀</button><select id="w"></select><button id="b">▶</button><input id="q" placeholder="Find dit navn…" style="width:150px"></header><main><div class="c" id="p"></div><div class="c" id="t"></div></main><script>${js}<\/script></body></html>`;
  saveFile(safeName(fullTitle()) + " elevvisning.html", doc, "text/html").then((ok) => {
    if (ok)
      toast(
        "Elevvisningen er gemt som en fil. Den indeholder kun pladserne – ingen regler, mærker eller noter.",
        "info",
      );
  });
};
// ---------- import names ----------
async function unzip(buf) {
  const dv = new DataView(buf),
    u8 = new Uint8Array(buf);
  let eo = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--)
    if (dv.getUint32(i, true) === 0x06054b50) {
      eo = i;
      break;
    }
  if (eo < 0) throw new Error("zip");
  const n = dv.getUint16(eo + 10, true);
  let p = dv.getUint32(eo + 16, true);
  const ent = {},
    td = new TextDecoder();
  for (let k = 0; k < n; k++) {
    const method = dv.getUint16(p + 10, true),
      cs = dv.getUint32(p + 20, true),
      nl = dv.getUint16(p + 28, true),
      el = dv.getUint16(p + 30, true),
      cl = dv.getUint16(p + 32, true),
      lo = dv.getUint32(p + 42, true);
    ent[td.decode(u8.subarray(p + 46, p + 46 + nl))] = { method, cs, lo };
    p += 46 + nl + el + cl;
  }
  return {
    names: Object.keys(ent),
    get: async (name) => {
      const e = ent[name];
      if (!e) return null;
      const st = e.lo + 30 + dv.getUint16(e.lo + 26, true) + dv.getUint16(e.lo + 28, true);
      const data = u8.slice(st, st + e.cs);
      if (e.method === 0) return td.decode(data);
      return await new Response(
        new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw")),
      ).text();
    },
  };
}
async function xlsxRows(buf) {
  const z = await unzip(buf),
    P = new DOMParser();
  let shared = [];
  const ss = await z.get("xl/sharedStrings.xml");
  if (ss)
    shared = [...P.parseFromString(ss, "application/xml").getElementsByTagName("si")].map((si) =>
      [...si.getElementsByTagName("t")].map((x) => x.textContent).join(""),
    );
  const sn = z.names
    .filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n))
    .sort((a, b) => a.length - b.length || a.localeCompare(b))[0];
  if (!sn) throw new Error("sheet");
  const d = P.parseFromString(await z.get(sn), "application/xml"),
    rows = [];
  for (const r of d.getElementsByTagName("row")) {
    const row = [];
    for (const c of r.getElementsByTagName("c")) {
      const ref = (c.getAttribute("r") || "").replace(/\d+/g, "");
      let col = 0;
      for (const ch of ref) col = col * 26 + (ch.charCodeAt(0) - 64);
      col = ref ? col - 1 : row.length;
      const ty = c.getAttribute("t"),
        ve = c.getElementsByTagName("v")[0];
      let v = "";
      if (ty === "s" && ve) v = shared[+ve.textContent] || "";
      else if (ty === "inlineStr")
        v = [...c.getElementsByTagName("t")].map((x) => x.textContent).join("");
      else if (ve) v = ve.textContent;
      row[col] = v;
    }
    rows.push(Array.from(row, (x) => (x || "").trim()));
  }
  return rows;
}
function csvRows(text) {
  const lines = text
    .replace(/^\ufeff/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim());
  if (!lines.length) return [];
  const first = lines[0];
  const delim = [";", "\t", ","]
    .map((d) => [d, first.split(d).length])
    .sort((a, b) => b[1] - a[1])[0];
  const d = delim[1] > 1 ? delim[0] : "\u0000";
  return lines.map((l) => {
    const out = [];
    let cur = "",
      q = false;
    for (let i = 0; i < l.length; i++) {
      const ch = l[i];
      if (q) {
        if (ch === '"') {
          if (l[i + 1] === '"') {
            cur += '"';
            i++;
          } else q = false;
        } else cur += ch;
      } else if (ch === '"') q = true;
      else if (ch === d) {
        out.push(cur.trim());
        cur = "";
      } else cur += ch;
    }
    out.push(cur.trim());
    return out;
  });
}
function namesFromRows(rows) {
  rows = rows.filter((r) => r.some((x) => x));
  if (!rows.length) return [];
  const head = rows[0].map((x) => String(x).toLowerCase());
  const fi = head.findIndex((h) => /^(fornavn|first ?name)/.test(h)),
    li = head.findIndex((h) => /^(efternavn|last ?name|surname)/.test(h));
  let full;
  if (fi >= 0) full = rows.slice(1).map((r) => [r[fi] || "", li >= 0 ? r[li] || "" : ""]);
  else {
    let ni = head.findIndex((h) => /(navn|name|elev)/.test(h));
    const hasHead = ni >= 0;
    if (ni < 0) {
      ni = 0;
      let best = -1;
      for (let c = 0; c < rows[0].length; c++) {
        const sc = rows.filter((r) => r[c] && /[a-zæøå]/i.test(r[c]) && !/\d/.test(r[c])).length;
        if (sc > best) {
          best = sc;
          ni = c;
        }
      }
    }
    full = (hasHead ? rows.slice(1) : rows).map((r) => {
      let v = String(r[ni] || "").trim();
      if (v.includes(",")) {
        const p = v.split(",");
        v = (p[1] || "").trim() + " " + p[0].trim();
      }
      const w = v.split(/\s+/).filter(Boolean);
      return [w[0] || "", w.length > 1 ? w[w.length - 1] : ""];
    });
  }
  full = full.filter((x) => x[0]);
  return shortNames(full.map((x) => (x[0] + " " + (x[1] || "")).trim())).names;
}
$("fileNames").onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  try {
    const buf = await f.arrayBuffer();
    let rows;
    if (/\.xlsx$/i.test(f.name) || new DataView(buf).getUint32(0, true) === 0x04034b50)
      rows = await xlsxRows(buf);
    else {
      let txt = new TextDecoder("utf-8").decode(buf);
      if (txt.includes("\ufffd")) txt = new TextDecoder("windows-1252").decode(buf);
      rows = csvRows(txt);
    }
    const names = namesFromRows(rows);
    if (!names.length) throw new Error("empty");
    checkpoint();
    C.students = names;
    persist();
    renderStudents();
    toast(
      `${names.length} navne er hentet. Se listen igennem, og ret den til. Brug Fortryd for at få den gamle liste tilbage.`,
    );
  } catch (err) {
    toast(
      "Filen kunne ikke læses. Prøv at gemme den som .xlsx eller .csv, eller kopiér navnene ind.",
      "bad",
    );
  }
};

// ---------- 3D ----------
let T3 = null;
function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
// Navneskilt i 3D: navnet fylder hele skiltet (skrumper kun ved lange navne); pladsnummeret står lille i hjørnet.
const LBL_W = 512,
  LBL_H = 150;
function labelTex(num, name, hit) {
  const c = document.createElement("canvas");
  c.width = LBL_W;
  c.height = LBL_H;
  const g = c.getContext("2d");
  g.shadowColor = "rgba(0,0,0,0.3)";
  g.shadowBlur = 8;
  g.shadowOffsetY = 3;
  g.fillStyle = hit ? THEME.hitLine : "rgba(255,255,255,0.97)";
  roundRect(g, 6, 6, LBL_W - 12, LBL_H - 16, 34);
  g.fill();
  g.shadowColor = "transparent";
  g.textBaseline = "middle";
  g.textAlign = "left";
  g.fillStyle = hit ? "rgba(255,255,255,0.8)" : "#7a7f8c";
  g.font = "700 26px system-ui,sans-serif";
  g.fillText(num, 26, 34);
  g.textAlign = "center";
  g.fillStyle = hit ? "#fff" : "#1f2430"; // skiltet er altid lyst, også i mørkt tema
  let fs = 100;
  const maxW = LBL_W - 70;
  do g.font = `800 ${fs}px system-ui,sans-serif`;
  while (g.measureText(name).width > maxW && (fs -= 4) > 36);
  g.fillText(name || "–", LBL_W / 2 + 10, LBL_H / 2 + 2);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
let LBL_BIG = false;
let LBL_SX = 0.62; // skiltets bredde i meter tæt på (\"Store navne\" gør dem større)
// Skiltene vokser, når man zoomer ud, så navnene stadig kan læses (men ikke uendeligt).
function labelScale(me) {
  const d = me.cam.position.distanceTo(me.ctl.target);
  // i "Se fra elevens plads" er skiltene små, og de nærmeste skjules, så man kan se tavlen
  if (eyeSeat != null) {
    me.lblK = null;
    me.labels.forEach((sp) => {
      const dd = sp.position.distanceTo(me.cam.position);
      sp.visible = dd > 1.4 && !!(me.names && me.names[me.labels.indexOf(sp)]);
      const kk = Math.min(0.75, 0.25 + dd * 0.06);
      sp.scale.set(LBL_SX * kk, LBL_SX * kk * (LBL_H / LBL_W), 1);
    });
    return;
  }
  const k = Math.round(Math.min(1.3, Math.max(1, d / 10)) * 20) / 20 * (LBL_BIG ? 1.4 : 1);
  if (k === me.lblK) return;
  me.lblK = k;
  me.labels.forEach((sp, i) => {
    sp.visible = !me.names || !!me.names[i];
    sp.scale.set(LBL_SX * k, LBL_SX * k * (LBL_H / LBL_W), 1);
    sp.position.y = 1.3 + (LBL_BIG && sp.userData.odd ? 0.85 : 0);
    sp.renderOrder = 10 + (sp.userData.odd ? 1 : 0);
  });
}
// ================= 3D-viseren 2.0 =================
// Detaljeret lokale (trægulv, vægge med vinduer og fodlister, tavle med ramme, rigtige borde og stole,
// inventar), skjuler den væg, der står mellem kameraet og rummet, "Se fra elevens plads", elever der
// glider til nye pladser, billede (PNG) og 3D på tavlen. En let udgave bruges på langsomme computere.
let Q3 = "auto"; // "auto" | "hi" | "lo"
try {
  Q3 = LS.getItem("pp_q3d") || "auto";
} catch (e) {}
let Q3_EFF = Q3 === "lo" ? "lo" : "hi"; // den udgave, der faktisk vises
const isDark3d = () => {
  const c = new THREE.Color(THEME.bg3d);
  return c.r * 0.3 + c.g * 0.59 + c.b * 0.11 < 0.4;
};
function webglOk() {
  try {
    const c = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (c.getContext("webgl") || c.getContext("experimental-webgl")));
  } catch (e) {
    return false;
  }
}
// ---- små tegnede teksturer ----
function texWood() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d");
  const rows = 8,
    h = 512 / rows;
  let seed = 7;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  for (let r = 0; r < rows; r++) {
    let x = -rnd() * 300;
    while (x < 512) {
      const len = 180 + rnd() * 220;
      const l = 70 + rnd() * 9;
      g.fillStyle = `hsl(${32 + rnd() * 6},${20 + rnd() * 8}%,${l}%)`;
      g.fillRect(x, r * h, len, h);
      // årer
      g.strokeStyle = `rgba(90,60,30,${0.06 + rnd() * 0.06})`;
      g.lineWidth = 1;
      for (let k = 0; k < 5; k++) {
        const y = r * h + 6 + rnd() * (h - 12);
        g.beginPath();
        g.moveTo(x, y);
        g.bezierCurveTo(x + len * 0.3, y + rnd() * 6 - 3, x + len * 0.6, y + rnd() * 6 - 3, x + len, y);
        g.stroke();
      }
      g.fillStyle = "rgba(60,40,20,0.35)";
      g.fillRect(x, r * h, 2, h);
      x += len;
    }
    g.fillStyle = "rgba(60,40,20,0.3)";
    g.fillRect(0, r * h, 512, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
function texPaint() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = "#fff";
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1400; i++) {
    g.fillStyle = `rgba(0,0,0,${Math.random() * 0.035})`;
    g.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function texBoard() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 160;
  const g = c.getContext("2d");
  g.fillStyle = "#2f4a3e";
  g.fillRect(0, 0, 512, 160);
  for (let i = 0; i < 40; i++) {
    g.strokeStyle = `rgba(255,255,255,${0.02 + Math.random() * 0.04})`;
    g.lineWidth = 6 + Math.random() * 18;
    g.beginPath();
    const y = Math.random() * 160;
    g.moveTo(Math.random() * 200, y);
    g.lineTo(200 + Math.random() * 312, y + Math.random() * 30 - 15);
    g.stroke();
  }
  return new THREE.CanvasTexture(c);
}
// ---- byggeklodser ----
function m3(color, o = {}) {
  return new THREE.MeshStandardMaterial(Object.assign({ color: new THREE.Color(color), roughness: 0.75, metalness: 0 }, o));
}
function box(w, h, d, mat, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = Q3_EFF === "hi";
  if (parent) parent.add(m);
  return m;
}
function cyl(rt, rb, h, mat, x = 0, y = 0, z = 0, parent, seg = 10) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  m.castShadow = Q3_EFF === "hi";
  if (parent) parent.add(m);
  return m;
}
const tint = (hex, f) => {
  const c = new THREE.Color(hex);
  return c.multiplyScalar(f);
};
// skolestol med stålben, sæde og ryg (vender væk fra bordet langs +z)
function chair3d(parent, x, z, mats, hi) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  parent.add(g);
  box(0.4, 0.035, 0.38, mats.chair, 0, 0.46, 0, g);
  const back = box(0.38, 0.24, 0.025, mats.chair, 0, 0.72, 0.19, g);
  back.rotation.x = -0.12;
  if (hi) {
    for (const sx of [-0.17, 0.17]) {
      for (const sz of [-0.16, 0.16]) cyl(0.011, 0.011, 0.45, mats.metal, sx, 0.225, sz, g, 6);
      cyl(0.01, 0.01, 0.34, mats.metal, sx, 0.62, 0.18, g, 6);
    }
  } else cyl(0.02, 0.02, 0.44, mats.metal, 0, 0.22, 0, g, 6);
  return g;
}
// møbler fra Lokale – pænere end kasser
function furn3d(o, sz, f, mats, hi) {
  const g = new THREE.Group();
  const col = m3(f.color);
  const wood = m3("#b08a62", { roughness: 0.6 });
  const dark = m3("#3b3f46", { roughness: 0.5 });
  switch (o.type) {
    case "D": {
      // dør med karm og håndtag
      box(sz.w + 0.12, 2.12, 0.08, m3("#f4f1ea"), 0, 1.06, 0, g);
      box(sz.w, 2.04, 0.06, m3(f.color, { roughness: 0.55 }), 0, 1.02, 0.02, g);
      if (hi) {
        cyl(0.015, 0.015, 0.14, mats.metal, sz.w / 2 - 0.1, 1.0, 0.08, g, 8).rotation.z = Math.PI / 2;
        box(sz.w - 0.2, 0.7, 0.01, m3(tint(f.color, 0.92)), 0, 1.45, 0.055, g);
        box(sz.w - 0.2, 0.7, 0.01, m3(tint(f.color, 0.92)), 0, 0.55, 0.055, g);
      }
      break;
    }
    case "T": {
      // lærerbord med skuffesektion
      box(sz.w, 0.04, sz.d, wood, 0, 0.74, 0, g);
      box(0.4, 0.66, sz.d - 0.04, col, sz.w / 2 - 0.22, 0.36, 0, g);
      if (hi) for (let k = 0; k < 3; k++) box(0.06, 0.012, 0.012, mats.metal, sz.w / 2 - 0.22, 0.6 - k * 0.2, sz.d / 2 - 0.01, g);
      for (const sx of [-1]) for (const sz2 of [-1, 1]) box(0.04, 0.72, 0.04, mats.metal, sx * (sz.w / 2 - 0.04), 0.36, sz2 * (sz.d / 2 - 0.04), g);
      if (hi) box(0.36, 0.24, 0.02, dark, -0.15, 0.9, -0.1, g); // skærm
      break;
    }
    case "M": {
      // smartboard: ramme, skærm og bakke
      box(sz.w + 0.08, sz.h + 0.08, 0.05, dark, 0, 1.45, 0, g);
      box(sz.w, sz.h, 0.01, m3("#4b7bb8", { emissive: new THREE.Color("#1d3d66"), roughness: 0.3 }), 0, 1.45, 0.03, g);
      box(sz.w * 0.7, 0.03, 0.1, dark, 0, 0.93, 0.04, g);
      break;
    }
    case "B": {
      // reol med hylder og bøger
      const sides = m3(f.color, { roughness: 0.6 });
      box(0.03, sz.h, sz.d, sides, -sz.w / 2, sz.h / 2, 0, g);
      box(0.03, sz.h, sz.d, sides, sz.w / 2, sz.h / 2, 0, g);
      box(sz.w, sz.h, 0.02, m3(tint(f.color, 0.85)), 0, sz.h / 2, -sz.d / 2 + 0.01, g);
      const shelves = 4;
      for (let s = 0; s <= shelves; s++) box(sz.w, 0.025, sz.d, sides, 0, (s * sz.h) / shelves + 0.01, 0, g);
      if (hi) {
        const cols = ["#c0504d", "#4f81bd", "#9bbb59", "#f2c14e", "#8064a2", "#4bacc6", "#e46c0a"];
        for (let s = 0; s < shelves; s++) {
          let x = -sz.w / 2 + 0.05;
          let k = s * 3;
          while (x < sz.w / 2 - 0.08) {
            const bw = 0.03 + ((k * 37) % 5) * 0.008,
              bh = 0.2 + ((k * 13) % 4) * 0.025;
            box(bw, bh, sz.d * 0.7, m3(cols[k % cols.length]), x + bw / 2, (s * sz.h) / shelves + 0.025 + bh / 2, 0.02, g);
            x += bw + 0.006;
            k++;
          }
        }
      }
      break;
    }
    case "K": {
      // skab med to låger og greb
      box(sz.w, sz.h, sz.d, col, 0, sz.h / 2, 0, g);
      if (hi) {
        box(0.006, sz.h - 0.1, 0.01, m3(tint(f.color, 0.7)), 0, sz.h / 2, sz.d / 2 + 0.003, g);
        for (const sx of [-0.05, 0.05]) box(0.015, 0.16, 0.02, mats.metal, sx, sz.h * 0.55, sz.d / 2 + 0.01, g);
      }
      break;
    }
    case "W": {
      // vask: underskab, bordplade, kumme og hane
      box(sz.w, 0.82, sz.d, m3("#e9edf0"), 0, 0.41, 0, g);
      box(sz.w + 0.02, 0.04, sz.d + 0.02, m3("#cfd6db", { roughness: 0.35 }), 0, 0.84, 0, g);
      if (hi) {
        box(sz.w * 0.6, 0.02, sz.d * 0.55, m3("#9aa4ab", { metalness: 0.5, roughness: 0.3 }), 0, 0.855, 0.02, g);
        const hane = cyl(0.012, 0.012, 0.22, mats.metal, 0, 0.96, -sz.d / 2 + 0.08, g, 8);
        box(0.02, 0.02, 0.12, mats.metal, 0, 1.06, -sz.d / 2 + 0.13, g);
        hane.castShadow = false;
      }
      break;
    }
    case "G": {
      // sofa med armlæn, ryg og hynder
      box(sz.w, 0.38, sz.d, col, 0, 0.19, 0, g);
      box(sz.w, 0.42, 0.18, col, 0, 0.55, -sz.d / 2 + 0.09, g);
      for (const sx of [-1, 1]) box(0.16, 0.58, sz.d, col, sx * (sz.w / 2 - 0.08), 0.29, 0, g);
      if (hi) {
        const n = Math.max(2, Math.round((sz.w - 0.32) / 0.6));
        const cw = (sz.w - 0.32) / n;
        for (let k = 0; k < n; k++) box(cw - 0.03, 0.1, sz.d - 0.22, m3(tint(f.color, 1.08)), -sz.w / 2 + 0.16 + cw * (k + 0.5), 0.43, 0.06, g);
      }
      break;
    }
    case "P": {
      // plante i potte
      cyl(sz.w * 0.28, sz.w * 0.2, 0.36, m3("#a9714e"), 0, 0.18, 0, g, 14);
      const leaf = m3(f.color, { roughness: 0.8 });
      const k = hi ? 7 : 1;
      for (let i = 0; i < k; i++) {
        const a = (i / k) * Math.PI * 2,
          r = i ? sz.w * 0.2 : 0;
        const s = new THREE.Mesh(new THREE.SphereGeometry(sz.w * (i ? 0.24 : 0.32), 10, 8), leaf);
        s.position.set(Math.cos(a) * r, 0.7 + (i % 3) * 0.12, Math.sin(a) * r);
        s.castShadow = hi;
        g.add(s);
      }
      break;
    }
    case "R": {
      // rundt bord på én fod
      cyl(sz.w / 2, sz.w / 2, 0.04, m3(f.color, { roughness: 0.55 }), 0, 0.73, 0, g, 28);
      cyl(0.04, 0.04, 0.7, mats.metal, 0, 0.37, 0, g, 10);
      cyl(0.25, 0.28, 0.03, mats.metal, 0, 0.015, 0, g, 18);
      break;
    }
    case "C": {
      // computerbord med skærm og tastatur
      box(sz.w, 0.04, sz.d, m3(f.color), 0, 0.74, 0, g);
      for (const sx of [-1, 1]) box(0.04, 0.72, sz.d - 0.06, mats.metal, sx * (sz.w / 2 - 0.04), 0.36, 0, g);
      const n = Math.max(1, Math.round(sz.w / 0.8));
      for (let k = 0; k < n; k++) {
        const x = -sz.w / 2 + (sz.w / n) * (k + 0.5);
        box(0.5, 0.3, 0.025, dark, x, 0.98, -sz.d / 2 + 0.12, g);
        box(0.46, 0.26, 0.005, m3("#6c9bd2", { emissive: new THREE.Color("#203a5a") }), x, 0.98, -sz.d / 2 + 0.135, g);
        box(0.04, 0.1, 0.04, dark, x, 0.81, -sz.d / 2 + 0.1, g);
        if (hi) box(0.36, 0.015, 0.12, dark, x, 0.765, 0.05, g);
      }
      break;
    }
    case "H": {
      // garderobe: bænk, knagerække og jakker
      box(sz.w, 0.04, 0.35, wood, 0, 0.45, 0.05, g);
      for (const sx of [-1, 1]) box(0.04, 0.45, 0.32, mats.metal, sx * (sz.w / 2 - 0.05), 0.22, 0.05, g);
      box(sz.w, 0.08, 0.03, wood, 0, 1.6, -sz.d / 2 + 0.02, g);
      if (hi) {
        const cols = ["#c0504d", "#4f81bd", "#e3b23c", "#5b8c5a", "#7b6aa6"];
        const n = Math.max(2, Math.floor(sz.w / 0.3));
        for (let k = 0; k < n; k++) {
          const x = -sz.w / 2 + (sz.w / n) * (k + 0.5);
          cyl(0.01, 0.01, 0.08, mats.metal, x, 1.58, -sz.d / 2 + 0.07, g, 6).rotation.x = Math.PI / 2;
          if (k % 2 === 0) box(0.22, 0.55, 0.1, m3(cols[k % cols.length]), x, 1.27, -sz.d / 2 + 0.1, g);
        }
      }
      break;
    }
    case "L": {
      // læsehjørne: tæppe og sækkestole
      const rug = box(sz.w, 0.015, sz.d, m3(f.color, { roughness: 1 }), 0, 0.008, 0, g);
      rug.castShadow = false;
      if (hi) {
        box(sz.w - 0.16, 0.017, sz.d - 0.16, m3(tint(f.color, 1.12), { roughness: 1 }), 0, 0.01, 0, g).castShadow = false;
        const cols = ["#e07a5f", "#3d405b", "#81b29a"];
        const n = Math.max(1, Math.min(3, Math.floor(sz.w / 0.7)));
        for (let k = 0; k < n; k++) {
          const s = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), m3(cols[k % 3], { roughness: 0.9 }));
          s.scale.set(1, 0.65, 1);
          s.position.set(-sz.w / 2 + (sz.w / n) * (k + 0.5), 0.2, sz.d * 0.15);
          s.castShadow = true;
          g.add(s);
        }
      }
      break;
    }
    case "F": {
      // whiteboard på hjul / flipover
      box(sz.w, 0.9, 0.03, m3("#fbfbf8", { roughness: 0.3 }), 0, 1.35, 0, g);
      box(sz.w + 0.04, 0.03, 0.05, mats.metal, 0, 1.81, 0, g);
      box(sz.w + 0.04, 0.03, 0.08, mats.metal, 0, 0.89, 0.02, g);
      for (const sx of [-1, 1]) {
        box(0.03, 1.8, 0.03, mats.metal, sx * (sz.w / 2 + 0.02), 0.9, 0, g);
        box(0.03, 0.03, 0.5, mats.metal, sx * (sz.w / 2 + 0.02), 0.05, 0, g);
      }
      if (hi) {
        const pen = ["#c0504d", "#4f81bd", "#2e2e2e"];
        pen.forEach((c, k) => box(0.1, 0.012, 0.012, m3(c), -0.2 + k * 0.15, 0.91, 0.05, g));
        box(sz.w * 0.5, 0.01, 0.002, m3("#4f81bd"), -0.05, 1.5, 0.017, g);
        box(sz.w * 0.35, 0.01, 0.002, m3("#c0504d"), -0.1, 1.42, 0.017, g);
      }
      break;
    }
    default:
      box(sz.w, sz.h, sz.d, col, 0, sz.h / 2, 0, g);
  }
  return g;
}
function build3d(L) {
  const el = $("v3d");
  if (T3) {
    T3.dispose = true;
    window.removeEventListener("resize", T3.resize);
    T3.renderer.domElement.remove();
    T3.renderer.dispose();
  }
  const hi = Q3_EFF === "hi";
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false });
  } catch (e) {
    T3 = null;
    el.querySelectorAll(".fail3d").forEach((x) => x.remove());
    el.insertAdjacentHTML(
      "afterbegin",
      `<div class="fail3d">🧊 3D kan ikke vises på denne computer (grafikkortet eller browseren understøtter det ikke). Brug 2D-visningen – den kan det samme.</div>`,
    );
    return false;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, hi ? 2 : 1));
  renderer.shadowMap.enabled = hi;
  if (hi) renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const dark = isDark3d();
  scene.background = new THREE.Color(THEME.bg3d);
  const cam = new THREE.PerspectiveCamera(45, 1, 0.05, 300);
  const ctl = new THREE.OrbitControls(cam, renderer.domElement);
  ctl.enableDamping = true;
  ctl.maxPolarAngle = Math.PI / 2.05;
  ctl.autoRotateSpeed = 0.7;
  const G = geometry(L);
  const W = G.W,
    D = G.H;
  const wx = (x) => x - W / 2,
    wz = (y) => y - D / 2;
  const RW = W + 2.4,
    RD = D + 2.4,
    WH = 2.6; // vægge og loftshøjde
  // lys: dagslys fra vinduerne, blødt himmellys og lidt loftslys
  scene.add(new THREE.HemisphereLight(0xffffff, dark ? 0x30324a : 0x9c8f7c, dark ? 0.45 : 0.5));
  scene.add(new THREE.AmbientLight(0xffffff, dark ? 0.1 : 0.1));
  const winDir = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] }[L.windows] || [-0.6, -0.3];
  const sun = new THREE.DirectionalLight(dark ? 0xc9d4ff : 0xfff3df, dark ? 0.32 : 0.5);
  sun.position.set(winDir[0] * 14 + 3, 13, winDir[1] * 14 + 2);
  if (hi) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const s = Math.max(RW, RD) * 0.75;
    Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 60 });
    sun.shadow.bias = -0.0005;
    sun.shadow.radius = 3;
  }
  scene.add(sun);
  // gulv
  const floorMat = hi
    ? m3(dark ? "#7a7f99" : "#ffffff", { map: texWood(), roughness: 0.65 })
    : m3(dark ? THEME.floor3d : "#c8a98a");
  if (hi) floorMat.map.repeat.set(RW / 2.2, RD / 2.2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(RW, RD), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = hi;
  scene.add(floor);
  // vægge: fire, hver med fodliste; vinduesvæggen får vinduer med karme; tavlevæggen får tavlen
  const paint = hi ? texPaint() : null;
  const wallMat = m3(THEME.wall3d, { map: paint, roughness: 0.95 });
  const skirt = m3(dark ? "#555a70" : "#ffffff", { roughness: 0.5 });
  const frameMat = m3(dark ? "#c9cbd6" : "#ffffff", { roughness: 0.4 });
  const glass = new THREE.MeshStandardMaterial({
    color: new THREE.Color(THEME.window),
    transparent: true,
    opacity: 0.35,
    roughness: 0.1,
    metalness: 0.1,
  });
  const mats = {
    metal: m3(THEME.legs3d, { metalness: 0.55, roughness: 0.35 }),
    chair: m3(THEME.chair3d, { roughness: 0.55 }),
  };
  const sides = {
    top: { x: 0, z: -RD / 2, len: RW, rot: 0, n: [0, -1] },
    bottom: { x: 0, z: RD / 2, len: RW, rot: 0, n: [0, 1] },
    left: { x: -RW / 2, z: 0, len: RD, rot: 1, n: [-1, 0] },
    right: { x: RW / 2, z: 0, len: RD, rot: 1, n: [1, 0] },
  };
  const walls = [];
  const T = 0.12; // vægtykkelse
  for (const k in sides) {
    const sd = sides[k];
    const g = new THREE.Group();
    g.position.set(sd.x, 0, sd.z);
    if (sd.rot) g.rotation.y = Math.PI / 2;
    scene.add(g);
    // inde i gruppen løber væggen langs x, og rummet ligger mod -n (indad)
    const inward = k === "top" || k === "right" ? 1 : -1;
    const seg = (x0, x1, y0, y1) => {
      if (x1 - x0 < 0.01 || y1 - y0 < 0.01) return;
      const m = box(x1 - x0, y1 - y0, T, wallMat, (x0 + x1) / 2, (y0 + y1) / 2, 0, g);
      if (paint) {
        m.material = wallMat;
      }
    };
    const half = sd.len / 2;
    if (L.windows === k) {
      // vinduer ca. hver 1,8 m
      const n = Math.max(1, Math.floor((sd.len - 0.8) / 1.8));
      const ww = 1.2,
        gap = (sd.len - n * ww) / (n + 1);
      seg(-half, half, 0, 0.9);
      seg(-half, half, 2.25, WH);
      let x = -half;
      for (let i = 0; i < n; i++) {
        seg(x, x + gap, 0.9, 2.25);
        const cx = x + gap + ww / 2;
        // glas, karm, sprosse og vindueskarm
        const gl = box(ww, 1.35, 0.02, glass, cx, 1.575, 0, g);
        gl.castShadow = false;
        gl.renderOrder = 2;
        if (hi) {
          for (const yy of [0.9, 2.25]) box(ww + 0.06, 0.06, T + 0.02, frameMat, cx, yy, 0, g);
          for (const xx of [-ww / 2, 0, ww / 2]) box(0.05, 1.35, T + 0.02, frameMat, cx + xx, 1.575, 0, g);
          box(ww, 0.04, 0.05, frameMat, cx, 1.8, 0, g);
          box(ww + 0.2, 0.03, 0.24, frameMat, cx, 0.9, (inward * T) / 2 + inward * 0.06, g);
        }
        x += gap + ww;
      }
      seg(x, half, 0.9, 2.25);
    } else seg(-half, half, 0, WH);
    // fodliste
    const sk = box(sd.len, 0.09, 0.02, skirt, 0, 0.045, (inward * T) / 2 + inward * 0.01, g);
    sk.castShadow = false;
    // tavle
    if (k === L.board) {
      // tavlen hører ikke til væggen, så den stadig ses, når væggen er skjult
      const g = new THREE.Group();
      g.position.set(sd.x, 0, sd.z);
      if (sd.rot) g.rotation.y = Math.PI / 2;
      scene.add(g);
      const bl = Math.min(4, sd.len * 0.5);
      const zf = (inward * T) / 2 + inward * 0.03;
      box(bl + 0.1, 1.3, 0.03, m3("#b9bdc4", { metalness: 0.6, roughness: 0.3 }), 0, 1.5, zf, g);
      const bm = hi ? m3("#ffffff", { map: texBoard(), roughness: 0.9 }) : m3(THEME.board);
      const b = box(bl, 1.2, 0.02, bm, 0, 1.5, zf + inward * 0.012, g);
      if (inward < 0) b.rotation.y = Math.PI;
      box(bl * 0.8, 0.03, 0.09, m3("#b9bdc4", { metalness: 0.6, roughness: 0.3 }), 0, 0.88, zf + inward * 0.05, g);
    }
    walls.push({ g, n: sd.n, x: sd.x, z: sd.z });
  }
  // loftslamper (kun synlige, når man ser indefra)
  const lamps = new THREE.Group();
  if (hi) {
    const lm = m3("#ffffff", { emissive: new THREE.Color(dark ? "#d8dcff" : "#fffbe8"), emissiveIntensity: 0.9 });
    for (let x = -RW / 2 + 1.6; x < RW / 2 - 0.8; x += 2.6)
      for (let z = -RD / 2 + 1.6; z < RD / 2 - 0.8; z += 2.4) box(1.2, 0.04, 0.3, lm, x, WH - 0.05, z, lamps).castShadow = false;
    lamps.visible = false;
    scene.add(lamps);
  }
  // inventar
  for (const o of G.objs) {
    const f = FURN[o.type] || FURN.X,
      sz = furnSize(o);
    const g = furn3d(o, sz, f, mats, hi);
    g.position.set(wx(o.x), 0, wz(o.y));
    g.rotation.y = (-(o.rot || 0) * Math.PI) / 180;
    scene.add(g);
  }
  // borde, stole, markeringer og navneskilte
  const deskMats = {},
    deskMat = (c) => (deskMats[c] = deskMats[c] || m3(c, { roughness: 0.55 }));
  const edgeMat = m3(dark ? "#2a2c38" : "#6b6258", { roughness: 0.5 });
  const labels = new Array(G.n),
    hls = new Array(G.n),
    seatPos = new Array(G.n);
  scene.updateMatrixWorld(true);
  G.placed.forEach((t) => {
    const g = new THREE.Group();
    g.position.set(wx(t.cx), 0, wz(t.cy));
    g.rotation.y = (-t.rot * Math.PI) / 180;
    scene.add(g);
    // bordplade med kant og stålstel
    box(t.len, 0.03, t.depth, deskMat(deskColor(G, t)), 0, 0.735, 0, g);
    if (hi) box(t.len + 0.012, 0.018, t.depth + 0.012, edgeMat, 0, 0.711, 0, g).castShadow = false;
    const lx0 = t.len / 2 - 0.04,
      lz0 = t.depth / 2 - 0.04;
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) box(0.03, 0.7, 0.03, mats.metal, sx * lx0, 0.35, sz * lz0, g);
    if (hi) {
      for (const sx of [-1, 1]) box(0.025, 0.025, t.depth - 0.08, mats.metal, sx * lx0, 0.12, 0, g);
      if (t.depth > 0.45) box(t.len - 0.08, 0.1, 0.012, m3(tint(deskColor(G, t), 0.82)), 0, 0.64, -t.depth / 2 + 0.05, g);
    }
    const pitch = t.len / t.n,
      co = t.depth / 2 + 0.24;
    g.updateMatrixWorld(true);
    for (let k = 0; k < t.n; k++) {
      const lx = (k - (t.n - 1) / 2) * pitch,
        si = t.seats[k];
      chair3d(g, lx, co, mats, hi);
      seatPos[si] = new THREE.Vector3(lx, 0, co).applyMatrix4(g.matrixWorld);
      const hl = new THREE.Mesh(
        new THREE.BoxGeometry(pitch - 0.08, 0.005, t.depth - 0.1),
        new THREE.MeshStandardMaterial({ color: new THREE.Color(THEME.hitLine), emissive: new THREE.Color(THEME.hitLine), emissiveIntensity: 0.25 }),
      );
      hl.position.set(lx, 0.753, 0);
      hl.visible = false;
      g.add(hl);
      hls[si] = hl;
      const lp = rotv(lx, t.depth < 0.5 ? co * 0.5 : 0, t.rot);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false }));
      sp.scale.set(LBL_SX, LBL_SX * (LBL_H / LBL_W), 1);
      sp.position.set(wx(t.cx + lp[0]), 1.3, wz(t.cy + lp[1]));
      sp.userData.odd = k % 2; // hver anden ved bordet løftes, når navnene er store
      sp.userData.home = sp.position.clone();
      sp.renderOrder = 10;
      scene.add(sp);
      labels[si] = sp;
    }
  });
  // tavlens midte (til "Se fra elevens plads")
  const bs = sides[L.board];
  const boardPos = new THREE.Vector3(bs.x * 0.97, 1.4, bs.z * 0.97);
  // kamera bag tavlen, højt oppe, kigger ind i rummet
  const dist = Math.max(W, D) * 0.68 + 2.5;
  const dir = bs.n;
  const lat = [-dir[1], dir[0]];
  const home = new THREE.Vector3(dir[0] * dist * 0.5 + lat[0] * dist * 0.08, dist * 1.15, dir[1] * dist * 0.5 + lat[1] * dist * 0.08);
  cam.position.copy(home);
  ctl.target.set(0, 0, 0);
  const me = { renderer, scene, cam, ctl, labels, hls, seatPos, boardPos, home, walls, lamps, sig: JSON.stringify(L) + Q3_EFF + dark, frames: 0, ft: 0 };
  me.resize = () => {
    const w = el.clientWidth,
      h = el.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  };
  window.addEventListener("resize", me.resize);
  // væggen mellem kameraet og rummet skjules (indefra vises alle vægge og loftslamperne)
  me.cutaway = () => {
    const p = cam.position;
    const inside = Math.abs(p.x) < RW / 2 && Math.abs(p.z) < RD / 2 && p.y < WH;
    walls.forEach((w) => {
      const out = (p.x - w.x) * w.n[0] + (p.z - w.z) * w.n[1] > 0;
      w.g.visible = inside || !out;
    });
    lamps.visible = inside;
  };
  let last = performance.now();
  (function loop() {
    if (me.dispose) return;
    requestAnimationFrame(loop);
    if (el.style.display === "none") return;
    const now = performance.now();
    const dt = now - last;
    last = now;
    if (me.fly) flyStep(me, now);
    if (me.anim) animStep(me, now);
    ctl.update();
    me.cutaway();
    labelScale(me);
    renderer.render(scene, cam);
    // automatisk let udgave på en langsom computer (måles på de første sekunder)
    if (Q3 === "auto" && Q3_EFF === "hi" && me.frames < 90) {
      me.frames++;
      if (me.frames > 10) me.ft += dt;
      if (me.frames === 90 && me.ft / 80 > 45) {
        Q3_EFF = "lo";
        toast("3D kører i en lettere udgave, så det går hurtigere på denne computer. Skift under ⚙ i 3D.", "info", 6000);
        setTimeout(() => (curWeekObj() ? show3d(curWeekObj()) : 0), 0);
      }
    }
  })();
  T3 = me;
  q3dBtn();
  return true;
}
// ---- kamera-flyvning (Se fra elevens plads / tilbage til oversigt) ----
function flyTo(me, pos, target, ms = 900) {
  me.fly = { t0: performance.now(), ms, p0: me.cam.position.clone(), t0v: me.ctl.target.clone(), p1: pos.clone(), t1v: target.clone() };
}
function flyStep(me, now) {
  const f = me.fly;
  let k = Math.min(1, (now - f.t0) / f.ms);
  k = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
  me.cam.position.lerpVectors(f.p0, f.p1, k);
  me.ctl.target.lerpVectors(f.t0v, f.t1v, k);
  if (k >= 1) me.fly = null;
}
let eyeSeat = null; // plads (0-baseret), der ses fra
function eyeView(si) {
  if (!T3 || !T3.seatPos[si]) return;
  eyeSeat = si;
  const p = T3.seatPos[si].clone();
  p.y = 1.15; // øjenhøjde, siddende
  const dirv = T3.boardPos.clone().sub(p).setY(0).normalize();
  p.add(dirv.clone().multiplyScalar(-0.05));
  flyTo(T3, p, T3.boardPos);
  T3.ctl.minDistance = 0.01;
  T3.ctl.maxPolarAngle = Math.PI * 0.95; // man må kigge lidt op mod tavlen
  T3.labels.forEach((sp) => (sp.material.depthTest = true));
  renderEyeBar();
}
function eyeExit() {
  if (!T3) return;
  eyeSeat = null;
  T3.ctl.maxPolarAngle = Math.PI / 2.05;
  flyTo(T3, T3.home, new THREE.Vector3(0, 0, 0));
  T3.labels.forEach((sp) => (sp.material.depthTest = false));
  renderEyeBar();
}
function eyeStep(d) {
  const wk = curWeekObj();
  if (!wk || eyeSeat == null) return;
  const n = T3.labels.length;
  let i = eyeSeat;
  for (let k = 0; k < n; k++) {
    i = (i + d + n) % n;
    if (wk.seats[i + 1]) return eyeView(i);
  }
}
function renderEyeBar() {
  const el = $("eyeBar");
  if (!el) return;
  const wk = curWeekObj();
  const opts = wk
    ? C.students
        .slice()
        .sort((a, b) => a.localeCompare(b, "da"))
        .map((n) => {
          const hit = Object.entries(wk.seats).find(([, x]) => x === n);
          const i = hit ? +hit[0] : 0;
          return i > 0 ? `<option value="${i - 1}"${eyeSeat === i - 1 ? " selected" : ""}>${esc(n)}</option>` : "";
        })
        .join("")
    : "";
  el.innerHTML =
    eyeSeat == null
      ? `<label class="eye-pick">👁 <select id="eyeSel"><option value="">Se fra en elevs plads …</option>${opts}</select></label>`
      : `<button class="b soft sm" data-eye="-1" title="Forrige elev">◀</button><span class="eye-now">👁 ${esc(wk.seats[eyeSeat + 1] || "")} <small>plads ${eyeSeat + 1}</small></span><button class="b soft sm" data-eye="1" title="Næste elev">▶</button><button class="b soft sm" data-eye="x">⤺ Oversigt</button>`;
}
// ---- elever glider til nye pladser ----
function animStep(me, now) {
  const a = me.anim;
  let k = Math.min(1, (now - a.t0) / a.ms);
  const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  a.moves.forEach(([sp, from, to]) => {
    sp.position.lerpVectors(from, to, e);
    sp.position.y = to.y + Math.sin(Math.PI * e) * 0.9; // lille bue op over bordene
  });
  if (k >= 1) {
    a.moves.forEach(([sp, , to]) => sp.position.copy(to));
    me.anim = null;
    me.lblK = null;
  }
}
let anim3dOn = true;
try {
  // "Reducér bevægelse" på computeren: animationerne starter slået fra (kan slås til med 🎬)
  const reduceMotion = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  anim3dOn = LS.getItem("pp_anim") == null ? !reduceMotion : LS.getItem("pp_anim") !== "0";
} catch (e) {}
function show3d(wk) {
  if (typeof THREE === "undefined" || !webglOk()) {
    $("v3d").querySelectorAll(".fail3d").forEach((x) => x.remove());
    $("v3d").insertAdjacentHTML(
      "afterbegin",
      `<div class="fail3d">🧊 3D kan ikke vises på denne computer (grafikkortet eller browseren understøtter det ikke). Brug 2D-visningen – den kan det samme.</div>`,
    );
    return;
  }
  const L = wk.layout || C.layout;
  const sig = JSON.stringify(L) + Q3_EFF + isDark3d();
  let rebuilt = false;
  if (!T3 || T3.sig !== sig) {
    if (!build3d(L)) return;
    rebuilt = true;
    if (eyeSeat != null && !T3.seatPos[eyeSeat]) eyeSeat = null;
  }
  T3.resize();
  // hvem sad hvor før? (til animationen)
  const prev = T3.names || null;
  const names = T3.labels.map((_, i) => wk.seats[i + 1] || "");
  const key = wk.y + "-" + wk.w;
  const changed = prev && T3.wkKey !== key && !rebuilt;
  T3.labels.forEach((sp, i) => {
    const name = names[i];
    const hit = !!(search && name.toLowerCase().includes(search)) || selSeat === i;
    const m = sp.material;
    if (m.map) m.map.dispose();
    m.map = labelTex(i + 1, name, hit);
    m.needsUpdate = true;
    sp.visible = !!name;
    T3.hls[i].visible = hit;
  });
  if (changed && anim3dOn) {
    const moves = [];
    T3.labels.forEach((sp, i) => {
      const n = names[i];
      if (!n) return;
      const j = prev.indexOf(n);
      const to = sp.userData.home.clone();
      to.y = sp.position.y;
      if (j >= 0 && j !== i) moves.push([sp, T3.labels[j].userData.home.clone().setY(to.y), to]);
    });
    if (moves.length) {
      T3.anim = { t0: performance.now(), ms: 1600, moves };
      moves.forEach(([sp, from]) => sp.position.copy(from));
    }
  }
  T3.names = names;
  T3.wkKey = key;
  if (eyeSeat != null && rebuilt) eyeView(eyeSeat);
  renderEyeBar();
}
// ---- billede, kvalitet og 3D på tavlen ----
function shot3d() {
  if (!T3) return;
  const wk = curWeekObj();
  const r = T3.renderer,
    cv = r.domElement;
  const w = cv.width,
    h = cv.height;
  // tegnes i dobbelt størrelse for et skarpt billede
  const pr = r.getPixelRatio();
  r.setPixelRatio(Math.min(3, pr * 2));
  r.setSize(cv.clientWidth, cv.clientHeight);
  T3.cutaway();
  r.render(T3.scene, T3.cam);
  const url = cv.toDataURL("image/png");
  r.setPixelRatio(pr);
  r.setSize(cv.clientWidth, cv.clientHeight);
  const name = safeName((fullTitle() || C.className) + (wk ? " uge " + wk.w : "")) + " 3D.png";
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => a.remove(), 500);
  toast("Billedet er gemt i din overførselsmappe.");
  return { w, h };
}
function q3dBtn() {
  const b = $("btnQ3d");
  if (b) b.textContent = Q3_EFF === "lo" ? "⚙ Let" : "⚙ Detaljeret";
  const a = $("btnAnim3d");
  if (a) a.classList.toggle("on", anim3dOn);
}
function boardMode3d(on) {
  const el = $("v3d");
  if (on) {
    el.classList.add("tavle3d");
    T3 && (T3.ctl.autoRotate = true);
    T3 && (T3.prevBig = LBL_BIG);
    LBL_BIG = true;
    T3 && (T3.lblK = null);
    try {
      el.requestFullscreen && el.requestFullscreen().catch(() => {});
    } catch (e) {}
  } else {
    el.classList.remove("tavle3d");
    if (T3) {
      T3.ctl.autoRotate = false;
      LBL_BIG = !!T3.prevBig;
      T3.lblK = null;
    }
    try {
      document.fullscreenElement === el && document.exitFullscreen();
    } catch (e) {}
  }
  setTimeout(() => T3 && T3.resize(), 150);
  big3dBtn();
}
document.addEventListener("fullscreenchange", () => {
  if (!document.fullscreenElement && $("v3d").classList.contains("tavle3d")) boardMode3d(false);
  setTimeout(() => T3 && T3.resize(), 150);
});

// "Store navne" i 3D (huskes i browseren)
try {
  LBL_BIG = LS.getItem("pp_big3d") === "1";
} catch (e) {}
function big3dBtn() {
  const b = $("btnBig3d");
  if (b) b.classList.toggle("on", LBL_BIG);
}
big3dBtn();
if ($("btnBig3d"))
  $("btnBig3d").onclick = () => {
    LBL_BIG = !LBL_BIG;
    try {
      LS.setItem("pp_big3d", LBL_BIG ? "1" : "0");
    } catch (e) {}
    if (T3) T3.lblK = null;
    big3dBtn();
  };
// knapperne i 3D
if ($("btnShot3d")) $("btnShot3d").onclick = () => shot3d();
if ($("btnQ3d"))
  $("btnQ3d").onclick = () => {
    Q3_EFF = Q3_EFF === "lo" ? "hi" : "lo";
    Q3 = Q3_EFF;
    try {
      LS.setItem("pp_q3d", Q3);
    } catch (e) {}
    const wk = curWeekObj();
    if (wk) show3d(wk);
    toast(Q3_EFF === "lo" ? "3D vises nu i den lette udgave." : "3D vises nu detaljeret.", "info");
  };
if ($("btnAnim3d"))
  $("btnAnim3d").onclick = () => {
    anim3dOn = !anim3dOn;
    try {
      LS.setItem("pp_anim", anim3dOn ? "1" : "0");
    } catch (e) {}
    q3dBtn();
  };
if ($("btnTavle3d")) $("btnTavle3d").onclick = () => boardMode3d(true);
if ($("btnTavle3dX")) $("btnTavle3dX").onclick = () => boardMode3d(false);
$("v3d").addEventListener("change", (e) => {
  if (e.target.id === "eyeSel" && e.target.value !== "") eyeView(+e.target.value);
});
$("v3d").addEventListener("click", (e) => {
  const b = e.target.closest("[data-eye]");
  if (!b) return;
  e.stopPropagation();
  if (b.dataset.eye === "x") eyeExit();
  else eyeStep(+b.dataset.eye);
});
// klik på en elev i 3D åbner elevkortet (et træk drejer stadig rummet)
(() => {
  let down = null;
  $("v3d").addEventListener("pointerdown", (e) => (down = { x: e.clientX, y: e.clientY }));
  $("v3d").addEventListener("pointerup", (e) => {
    if (!down || !T3 || typeof THREE === "undefined") return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved > 6) return;
    const cv = T3.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((e.clientX - cv.left) / cv.width) * 2 - 1, -((e.clientY - cv.top) / cv.height) * 2 + 1);
    const rc = new THREE.Raycaster();
    rc.setFromCamera(v, T3.cam);
    const hits = rc.intersectObjects(T3.labels.filter(Boolean));
    const wk = curWeekObj();
    if (!hits.length || !wk) return;
    const i = T3.labels.indexOf(hits[0].object);
    if (i < 0 || !wk.seats[i + 1]) return;
    selSeat = selSeat === i ? null : i;
    renderView();
  });
})();

// ================= save / load =================
$("btnSave").onclick = () => {
  const name = DB.classes.length > 1 ? "pladsplaner" : safeName(C.className);
  saveFile(name + ".json", dbJson(), "application/json").then((ok) => {
    if (ok && !IN_ARTIFACT) toast("Filen er gemt i din overførselsmappe.");
  });
};
$("fileOpen").onchange = (e) => {
  const f = e.target.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const d = safeParse(r.result);
      let list;
      if (d.classes) list = d.classes;
      else if (d.students && d.layout) list = [d];
      else throw 0;
      const existing = new Set(DB.classes.map((c) => c.className));
      list = list.map(normalizeClass).map((c) => {
        let n = c.className || "Klasse",
          k = 2;
        while (existing.has(n)) n = (c.className || "Klasse") + " (" + k++ + ")";
        existing.add(n);
        c.className = n;
        c.id = Math.random().toString(36).slice(2);
        return c;
      });
      // drop untouched example class
      if (
        DB.classes.length === 1 &&
        DB.classes[0].className === EXAMPLE_NAME &&
        !DB.classes[0].plan &&
        !undoStack.length
      )
        DB.classes = [];
      DB.classes.push(...list);
      DB.cur = DB.classes.length - list.length;
      C = DB.classes[DB.cur];
      undoStack = [];
      persist();
      refreshAll(true);
      toast(
        list.length === 1
          ? `Klassen "${list[0].className}" er indlæst.`
          : `${list.length} klasser er indlæst.`,
      );
    } catch (err) {
      toast("Filen kunne ikke læses. Er det en fil gemt fra Pladsplanlæggeren?", "bad");
    }
  };
  r.readAsText(f);
  e.target.value = "";
};

function refreshAll(resetView) {
  renderClassSel();
  renderStudents();
  renderLokale();
  renderRules();
  renderWeeksInfo();
  if (resetView) {
    $("weekSel").innerHTML = "";
    selSeat = null;
    if (T3) {
      T3.dispose = true;
      T3.renderer.domElement.remove();
      T3 = null;
    }
  }
  if (planWeeks().length) fillWeekSel();
  if ($("s-vis").classList.contains("on")) renderView();
}
function closeMenus(except) {
  document.querySelectorAll("details.menu[open]").forEach((d) => {
    if (d !== except) d.open = false;
  });
}
document.addEventListener("click", (e) => {
  const m = e.target.closest("details.menu");
  closeMenus(m);
  if (m && e.target.closest(".menu-pop button") && e.target.id !== "btnDelClass") m.open = false;
});
$("fileOpen").addEventListener("change", () => closeMenus());
// ================= shared file =================
let SH = null;
const FS_OK = !IN_ARTIFACT && !EMBED && typeof window.showOpenFilePicker === "function";
const FS_TYPES = [{ description: "Pladsplan", accept: { "application/json": [".json"] } }];
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open("pladsplan_fs", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("h");
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function idbDo(mode, fn) {
  const d = await idb();
  return new Promise((res, rej) => {
    const tx = d.transaction("h", mode);
    const rq = fn(tx.objectStore("h"));
    tx.oncomplete = () => res(rq && rq.result);
    tx.onerror = () => rej(tx.error);
  });
}
const hhmm = (d) =>
  String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
function shUI() {
  const p = $("shPill");
  $("btnShOff").style.display = SH ? "" : "none";
  if (!SH) {
    p.style.display = "none";
    if (!$("shBar").dataset.keep) $("shBar").innerHTML = "";
    return;
  }
  p.style.display = "";
  p.textContent =
    "Fælles fil: " +
    SH.name +
    (SH.error
      ? " · kunne ikke gemme"
      : SH.conflict
        ? " · venter på dit valg"
        : SH.dirty
          ? " · gemmer…"
          : SH.saved
            ? " · gemt " + hhmm(SH.saved)
            : " · forbundet");
  p.style.background = SH.error || SH.conflict ? "var(--warnBg)" : "var(--okBg)";
  p.style.color = SH.error || SH.conflict ? "var(--warn)" : "var(--ok)";
  p.style.borderColor = SH.error || SH.conflict ? "var(--warnLine)" : "var(--okLine)";
  if (SH.conflict) {
    $("shBar").innerHTML =
      `<div class="warnbox"><b>Den fælles fil er ændret af en anden, mens du også har ændret noget.</b> Vælg hvilken version der skal gælde. <span class="row" style="margin:6px 0 0"><button class="b" id="shTheirs">Hent den andens version</button><button class="b" id="shMine">Behold min version</button></span></div>`;
    $("shTheirs").onclick = async () => {
      try {
        const f = await SH.handle.getFile();
        shApply(await f.text(), f.lastModified);
        SH.conflict = false;
        SH.dirty = false;
        shUI();
        toast("Den andens version er hentet.");
      } catch (e) {
        toast("Filen kunne ikke læses.", "bad");
      }
    };
    $("shMine").onclick = () => {
      SH.conflict = false;
      SH.dirty = true;
      shFlush(true);
    };
  } else if (SH.error) {
    $("shBar").innerHTML =
      `<div class="warnbox">Der kunne ikke gemmes i den fælles fil. Dine ændringer ligger stadig i browseren. <button class="b" id="shRetry">Prøv igen</button></div>`;
    $("shRetry").onclick = () => {
      SH.error = false;
      SH.dirty = true;
      shFlush();
    };
  } else $("shBar").innerHTML = "";
}
function parseDB(txt) {
  const d = safeParse(txt);
  const list = d.classes ? d.classes : d.students && d.layout ? [d] : null;
  if (!list || !list.length) throw new Error("format");
  return list.map(normalizeClass);
}
function shApply(txt, mtime) {
  const list = parseDB(txt);
  const curId = C && C.id,
    curName = C && C.className,
    curRoom = C ? C.room : 0;
  DB = { version: 2, classes: list, cur: 0 };
  let i = list.findIndex((c) => c.id === curId);
  if (i < 0) i = list.findIndex((c) => c.className === curName);
  DB.cur = Math.max(0, i);
  C = DB.classes[DB.cur];
  if (i >= 0 && curRoom < C.rooms.length && curRoom !== C.room) {
    C.room = curRoom;
    C.layout = C.rooms[curRoom].layout;
    C.plan = C.rooms[curRoom].plan;
  }
  undoStack = [];
  $("btnUndo").disabled = true;
  SH.lastText = txt;
  SH.mtime = mtime;
  persistLocal();
  const keepWeek = $("weekSel").value;
  refreshAll(true);
  if (keepWeek !== "" && +keepWeek < $("weekSel").options.length) {
    $("weekSel").value = keepWeek;
    if ($("s-vis").classList.contains("on")) renderView();
  }
}
function shDirty() {
  if (!SH || SH.applying) return;
  SH.dirty = true;
  clearTimeout(SH.timer);
  SH.timer = setTimeout(() => shFlush(), 1200);
  shUI();
}
async function shFlush(force) {
  if (!SH || !SH.dirty || SH.busy || (SH.conflict && !force)) return;
  SH.busy = true;
  try {
    if (!force) {
      const f = await SH.handle.getFile();
      if (f.lastModified !== SH.mtime) {
        const cur = await f.text();
        if (cur.trim() && cur !== SH.lastText) {
          SH.conflict = true;
          return;
        }
        SH.mtime = f.lastModified;
      }
    }
    const txt = dbJson();
    const w = await SH.handle.createWritable();
    await w.write(txt);
    await w.close();
    const f2 = await SH.handle.getFile();
    SH.mtime = f2.lastModified;
    SH.lastText = txt;
    SH.dirty = false;
    SH.conflict = false;
    SH.error = false;
    SH.saved = new Date();
  } catch (e) {
    SH.error = true;
  } finally {
    SH.busy = false;
    shUI();
  }
}
async function shPoll() {
  if (!SH || SH.busy || SH.conflict || SH.error || generating || drag || painting !== null) return;
  try {
    const f = await SH.handle.getFile();
    if (f.lastModified === SH.mtime) return;
    const txt = await f.text();
    if (!txt.trim()) return;
    if (txt === SH.lastText) {
      SH.mtime = f.lastModified;
      return;
    }
    try {
      parseDB(txt);
    } catch (e) {
      return;
    }
    if (SH.dirty) {
      SH.conflict = true;
      shUI();
      return;
    }
    shApply(txt, f.lastModified);
    toast("Opdateret fra den fælles fil.", "info");
    shUI();
  } catch (e) {}
}
setInterval(shPoll, 15000);
window.addEventListener("focus", shPoll);
async function shConnect(handle, create) {
  SH = { handle, name: handle.name, mtime: 0, lastText: "", dirty: false };
  if (create) {
    SH.dirty = true;
    await shFlush(true);
  } else {
    const f = await handle.getFile();
    const txt = await f.text();
    if (txt.trim()) {
      try {
        if (!LS.getItem(STORE_KEY + "_local"))
          LS.setItem(STORE_KEY + "_local", dbJson());
      } catch (e) {}
      shApply(txt, f.lastModified);
    } else {
      SH.dirty = true;
      await shFlush(true);
    }
  }
  try {
    await idbDo("readwrite", (s) => s.put(handle, STORE_KEY));
  } catch (e) {}
  $("shBar").dataset.keep = "";
  shUI();
}
function fsUnsupported() {
  toast(
    IN_ARTIFACT
      ? "Fælles fil virker kun i HTML-filen, ikke i linket. Åbn Pladsplanlægger.html i Edge eller Chrome på en computer."
      : "Fælles fil kræver Edge eller Chrome på en computer.",
    "bad",
  );
}
$("btnShNew").onclick = async () => {
  if (!FS_OK) return fsUnsupported();
  try {
    const h = await window.showSaveFilePicker({
      suggestedName: "pladsplaner fælles.json",
      types: FS_TYPES,
    });
    await shConnect(h, true);
    if (!SH.error)
      toast("Den fælles fil er oprettet. Din kollega vælger den med Forbind til fælles fil.");
  } catch (e) {
    if (e && e.name !== "AbortError") toast("Filen kunne ikke oprettes.", "bad");
  }
};
$("btnShOpen").onclick = async () => {
  if (!FS_OK) return fsUnsupported();
  try {
    const [h] = await window.showOpenFilePicker({ types: FS_TYPES });
    if (h.requestPermission && (await h.requestPermission({ mode: "readwrite" })) !== "granted") {
      toast("Programmet fik ikke lov til at gemme i filen.", "bad");
      return;
    }
    await shConnect(h, false);
    toast("Forbundet til den fælles fil. Klasserne i filen vises nu.");
  } catch (e) {
    if (e && e.name !== "AbortError") {
      SH = null;
      shUI();
      toast("Filen kunne ikke læses. Er det en fil fra Pladsplanlæggeren?", "bad");
    }
  }
};
$("btnShOff").onclick = async () => {
  if (!SH) return;
  if (SH.dirty && !SH.conflict) await shFlush();
  clearTimeout(SH.timer);
  SH = null;
  try {
    await idbDo("readwrite", (s) => s.delete(STORE_KEY));
  } catch (e) {}
  let msg = "Forbindelsen er afbrudt. Klasserne ligger stadig i den fælles fil.";
  try {
    const b = LS.getItem(STORE_KEY + "_local");
    if (b) {
      LS.removeItem(STORE_KEY + "_local");
      DB = { version: 2, classes: parseDB(b), cur: 0 };
      C = DB.classes[0];
      undoStack = [];
      persistLocal();
      refreshAll(true);
      msg += " Dine egne klasser fra før er hentet frem igen.";
    }
  } catch (e) {}
  shUI();
  toast(msg, "info");
};
(async () => {
  if (!FS_OK) return;
  let h = null;
  try {
    h = await idbDo("readonly", (s) => s.get(STORE_KEY));
  } catch (e) {}
  if (!h) return;
  const go = async () => {
    try {
      await shConnect(h, false);
      toast("Forbundet til den fælles fil igen.", "info");
    } catch (e) {
      toast("Den fælles fil kunne ikke åbnes. Forbind til den igen under Fil.", "bad");
      SH = null;
      shUI();
    }
  };
  let perm = "prompt";
  try {
    perm = await h.queryPermission({ mode: "readwrite" });
  } catch (e) {}
  if (perm === "granted") return go();
  $("shBar").dataset.keep = "1";
  $("shBar").innerHTML =
    `<div class="infobox">Du arbejdede sidst i den fælles fil <b>${esc(h.name)}</b>. <button class="b" id="shRe">Forbind igen</button> <span class="muted small">Indtil da ser du den kopi, der ligger i browseren.</span></div>`;
  $("shRe").onclick = async () => {
    try {
      if ((await h.requestPermission({ mode: "readwrite" })) === "granted") {
        $("shBar").dataset.keep = "";
        await go();
      }
    } catch (e) {}
  };
})();
$("btnExample").onclick = () => {
  const c = exampleClass();
  const ex = DB.classes.findIndex((x) => x.className === EXAMPLE_NAME);
  if (ex >= 0) {
    DB.cur = ex;
  } else {
    DB.classes.push(c);
    DB.cur = DB.classes.length - 1;
  }
  C = DB.classes[DB.cur];
  undoStack = [];
  persist();
  refreshAll(true);
  toast(
    "Eksempelklassen med opdigtede navne er oprettet. Skift tilbage til din egen klasse øverst.",
  );
};
// ================= Klassehjælper =================
// Når Pladsplanlæggeren er bygget ind i Klassehjælper, styrer Klassehjælper hvilken klasse der
// vises, og elevlisten deles mellem de to. Klasser kendes på deres id.
const ppFind = (id, name) =>
  DB.classes.find((c) => c.id === id) ||
  (name ? DB.classes.find((c) => c.className === name) : null);
// Mørke farver til tegningerne, når Klassehjælper kører med mørkt tema (print er altid lyst)
const mixHex = (a, b, t) => {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  if (!/^#[0-9a-f]{6}$/i.test(a)) return a;
  const x = p(a),
    y = p(b);
  return "#" + x.map((v, i) => Math.round(v * t + y[i] * (1 - t)).toString(16).padStart(2, "0")).join("");
};
const THEME_DARK = {
  room: "#23263a",
  roomLine: "#3d4160",
  board: "#3f5a4a",
  window: "#4d7ea3",
  desk: "#5b4c35",
  deskByRow: THEME.deskByRow
    ? THEME.deskByRow.map((c) => mixHex(c, "#23263a", 0.42))
    : null,
  deskLine: "#8c7652",
  deskDash: "#7a6748",
  seatNo: "#d8c9a6",
  chair: "#a7a9bb",
  name: "#f1eff8",
  halo: "#23263a",
  hit: "#5a2c3c",
  hitLine: "#ff7aa3",
  pick: "#3a3270",
  pickLine: "#a594ff",
  furnLabel: "#b3afc8",
  bg3d: "#171824",
  floor3d: "#3a3d52",
  wall3d: "#2b2e42",
  chair3d: "#8b8ea3",
  legs3d: "#6c7088",
  groups: (THEME.groups || []).map((c) => mixHex(c, "#23263a", 0.4)),
  stats: ["#1e3a2c", "#24513a", "#5a4a1e", "#5a2f26"],
};
const THEME_LIGHT = Object.assign({}, THEME_SCREEN);
let ppDark = false;
window.PP = {
  onChange: null,
  // Klassehjælper sender dagens fraværende for den valgte klasse
  setAbsent(names) {
    absentNames = (names || []).slice();
    const on = document.querySelector("#tabs button.on");
    if (on && on.dataset.t === "vis") renderView();
    if (typeof renderBoard === "function" && $("board") && $("board").classList.contains("on")) renderBoard();
  },
  // Klassehjælper skifter mellem lyst og mørkt tema
  setDark(dark) {
    dark = !!dark;
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    if (dark === ppDark) return;
    ppDark = dark;
    const t = Object.assign({}, THEME_LIGHT, dark ? THEME_DARK : {});
    Object.assign(THEME, t);
    Object.assign(THEME_SCREEN, t);
    const on = document.querySelector("#tabs button.on");
    if (on) showTab(on.dataset.t);
  },
  onEditGroups: null,
  // Klassehjælper sender grupperne fra fanen Grupper: { sets, names, title }
  setGroups(g) {
    extGroups = g || { sets: null };
    if (viewMode === "groups" && typeof renderView === "function") renderView();
  },
  current: () => ({ id: C.id, name: C.className, students: C.students.slice() }),
  // Find eller opret klassen og returnér dens id
  ensure(id, name, students) {
    let c = ppFind(id, name);
    if (!c) {
      c = emptyClass(name);
      c.students = students.slice();
      DB.classes.push(c);
      persistLocal();
    } else if (!c.students.length && students.length) c.students = students.slice();
    return c.id;
  },
  select(id) {
    const i = DB.classes.findIndex((c) => c.id === id);
    if (i < 0) return false;
    if (i !== DB.cur || !this._shown) {
      syncRoom();
      DB.cur = i;
      C = DB.classes[i];
      undoStack = [];
      $("btnUndo").disabled = true;
      persistLocal();
      refreshAll(true);
      showTab(
        C.plan && C.plan.weeks && C.plan.weeks.length
          ? "vis"
          : C.students.length
            ? "lokale"
            : "elever",
      );
      this._shown = true;
    }
    return true;
  },
  students(id) {
    const c = ppFind(id);
    return c ? c.students.slice() : null;
  },
  // Lav en plan for klassen (bruges af Klassehjælpers eksempelklasse). Svarer med en fejltekst eller "".
  async generate(id, opt) {
    if (id && !this.select(id)) return "Klassen findes ikke";
    // eksempelklassen: planen starter i denne uge, så der er noget at vise med det samme
    if (opt && opt.thisWeek) {
      const t = isoWeek(new Date());
      C.weeks.startW = t.w;
      C.weeks.startY = t.y;
    }
    await generate(null);
    const w = $("genResult").querySelector(".warnbox");
    if (w) return w.textContent;
    showTab("vis");
    return "";
  },
  // pladsplanen for ugen med en bestemt dato (til vikarsedlen) – som lys, udskrivbar SVG
  planSvg(dkey) {
    const d = dkey ? new Date(dkey + "T12:00:00") : new Date();
    const { y, w } = isoWeekOf(d);
    const wk = planWeeks().find((p) => p.w === w && (!p.y || p.y === y));
    if (!wk) return null;
    return { svg: printSvg(wk, {}), title: weekLabel(wk.y, wk.w) };
  },
  // antal pladser i lokalet
  seats(id) {
    const c = ppFind(id) || C;
    return buildModel(c.layout).G.n;
  },
  // alle planlæggerens data som tekst (Klassehjælper gemmer dem i sin fil)
  dump: () => dbJson(),
  // slå gemning i browseren til eller fra; fra = data fjernes fra browseren
  setLocal(on) {
    LOCAL_SAVE = !!on;
    try {
      if (on) LS.setItem(STORE_KEY, dbJson());
      else LS.removeItem(STORE_KEY);
    } catch (e) {}
  },
  onExportRules: null,
  // skolens ferieuger, fx "42, 52, 53, 7, 12"
  setSchoolHolidays(weeks, label) {
    schoolHol = weeks ? { weeks, label: label || "skolens ferieplan" } : null;
    try {
      renderWeeksInfo();
    } catch (e) {}
  },
  // Reglerne for pladserne, så Klassehjælper kan bruge dem til grupper
  rules(id) {
    const c = ppFind(id);
    if (!c) return null;
    const R = c.rules || {};
    return {
      avoid: (R.avoid || []).map((p) => ({ a: p.a, b: p.b, level: p.level })),
      together: (R.together || []).map((p) => ({ a: p.a, b: p.b })),
      spread: (c.tags || [])
        .filter((t) => t.rule === "spread")
        .map((t) => ({ name: t.name, members: t.members.slice() })),
    };
  },
  setStudents(id, list) {
    const c = ppFind(id);
    list = (Array.isArray(list) ? list : []).filter((n) => !isReservedName(n));
    if (!c || c.students.join("\n") === list.join("\n")) return;
    c.students = list.slice();
    persistLocal();
    if (c === C) refreshAll(false);
  },
  rename(id, name) {
    const c = ppFind(id);
    if (!c || c.className === name) return;
    c.className = name;
    persistLocal();
    if (c === C) renderClassSel();
  },
  // Ugens pladsplan som tegning, så man kan klikke på en plads (bruges til ros)
  weekPlan(id) {
    const c = ppFind(id);
    if (!c) return null;
    syncRoom();
    const wk = ppWeekNow(c);
    if (!wk) return null;
    const keep = C;
    C = c;
    const keepSearch = search;
    search = "";
    let svg;
    try {
      svg = svg2d(Object.assign({}, wk, { layout: wk.layout || c.layout }), { interactive: true });
    } finally {
      C = keep;
      search = keepSearch;
    }
    return { svg, seats: Object.assign({}, wk.seats), w: wk.w };
  },
  // Bordene i denne uges plan: hvem sidder ved samme bord (til grupper)
  tableGroups(id) {
    const c = ppFind(id);
    if (!c) return null;
    syncRoom();
    const wk = ppWeekNow(c);
    if (!wk) return null;
    const G = geometry(wk.layout || c.layout);
    return G.tables.map((t) => t.map((s) => wk.seats[s + 1]).filter((n) => typeof n === "string" && n)).filter((g) => g.length);
  },
  // Sidemakkere i denne uges plan (to og to ved siden af hinanden)
  neighborPairs(id) {
    const c = ppFind(id);
    if (!c) return null;
    syncRoom();
    const wk = ppWeekNow(c);
    if (!wk) return null;
    const G = geometry(wk.layout || c.layout);
    return G.side.map(([i, j]) => [wk.seats[i + 1], wk.seats[j + 1]]).filter((p) => p[0] && p[1]);
  },
  // Fælles regler fra Klassehjælper: par-reglerne erstattes, men "skal/bør" og afstand bevares for par, der findes i forvejen
  setPairRules(id, r) {
    const c = ppFind(id);
    if (!c || !r) return false;
    c.rules = c.rules || {};
    const S = new Set(c.students || []);
    const k = (a, b) => (a < b ? a + "|" + b : b + "|" + a);
    const ok = (p) => p && typeof p.a === "string" && typeof p.b === "string" && p.a !== p.b && S.has(p.a) && S.has(p.b);
    const oldAv = new Map((c.rules.avoid || []).map((p) => [k(p.a, p.b), p]));
    const oldTg = new Map((c.rules.together || []).map((p) => [k(p.a, p.b), p]));
    c.rules.avoid = (Array.isArray(r.avoid) ? r.avoid : []).filter(ok).map((p) => oldAv.get(k(p.a, p.b)) || { a: p.a, b: p.b, level: "side" });
    c.rules.together = (Array.isArray(r.together) ? r.together : []).filter(ok).map((p) => oldTg.get(k(p.a, p.b)) || { a: p.a, b: p.b });
    if (c === C) refreshAll(true);
    persist();
    return true;
  },
};
function ppWeekNow(c) {
  const weeks = c.plan && c.plan.weeks;
  if (!weeks || !weeks.length) return null;
  const now = isoWeekOf(new Date());
  let wk = weeks.find((w) => w.w === now.w && (!w.y || w.y === now.y));
  if (!wk) {
    const t = Date.now();
    wk = weeks.filter((w) => mondayTime(w) <= t).pop() || weeks[0];
  }
  return wk;
}
function isoWeekOf(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return { w: Math.ceil(((t - y0) / 864e5 + 1) / 7), y: t.getUTCFullYear() };
}
function mondayTime(w) {
  const y = w.y || new Date().getFullYear();
  const j4 = new Date(Date.UTC(y, 0, 4));
  return j4.getTime() + ((w.w - 1) * 7 - ((j4.getUTCDay() || 7) - 1)) * 864e5;
}
if (document.documentElement.classList.contains("embed")) {
  document.body.classList.add("embed");
}
$("btnUndo").disabled = true;
refreshAll(true);

/* ================= bro til Klassehjælper =================
   Kun i Klassehjælper (EMBED). Beskeder skal komme fra vinduet ovenover og have den nøgle, Klassehjælper
   gav ved start. Kun funktionerne i PP_ALLOW kan kaldes udefra. */
const PP_ALLOW = new Set([
  "setAbsent", "setDark", "setGroups", "current", "ensure", "select", "students", "planSvg",
  "seats", "dump", "setSchoolHolidays", "rules", "setStudents", "rename", "generate",
  "weekPlan", "tableGroups", "neighborPairs", "setPairRules",
]);
const KH_TOK = PP_BOOT && typeof PP_BOOT.tok === "string" ? PP_BOOT.tok : null;
function khPost(ev, data) {
  if (!EMBED || !KH_TOK || window.parent === window) return;
  try {
    window.parent.postMessage({ ch: "kh-pp", tok: KH_TOK, ev, data }, "*");
  } catch (e) {}
}
if (EMBED && KH_TOK) {
  // fejl i Pladser noteres i Klassehjælpers fejllog (kun teknisk tekst)
  window.addEventListener("error", (e) => {
    const er = e.error || {};
    if (e.message || er.message) khPost("err", { m: String(er.message || e.message).slice(0, 300), s: String(er.stack || "").slice(0, 700) });
  });
  window.addEventListener("unhandledrejection", (e) => {
    const r = e.reason || {};
    khPost("err", { m: String(r.message || r).slice(0, 300), s: String(r.stack || "").slice(0, 700) });
  });
  window.addEventListener("message", async (e) => {
    const d = e.data;
    if (e.source !== window.parent || !d || d.ch !== "kh-pp" || d.tok !== KH_TOK || typeof d.m !== "string") return;
    const reply = (o) => window.parent.postMessage(Object.assign({ ch: "kh-pp", tok: KH_TOK, id: d.id }, o), "*");
    if (!PP_ALLOW.has(d.m) || typeof window.PP[d.m] !== "function") return reply({ err: "Ukendt kald: " + d.m });
    try {
      const r = await window.PP[d.m](...(Array.isArray(d.a) ? d.a : []));
      reply({ r: r === undefined ? null : r });
    } catch (err) {
      reply({ err: String((err && err.message) || err) });
    }
  });
  window.PP.onChange = () => khPost("change", { dump: dbJson(), cur: window.PP.current() });
  window.PP.onEditGroups = () => khPost("editGroups");
  window.PP.onExportRules = (data) => khPost("exportRules", data);
  if (PP_BOOT && PP_BOOT.dark) window.PP.setDark(true);
  khPost("ready", { dump: dbJson(), cur: window.PP.current() });
}
