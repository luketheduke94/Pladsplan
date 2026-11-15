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
const clone = (o) => JSON.parse(JSON.stringify(o));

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
      nbMode: "side",
      newSeat: true,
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
  L = Object.assign(presetLayout(), L || {});
  L.cells = L.cells.map((r) => r.map((v) => (v === true ? "u" : v || 0)));
  return L;
}
function normalizeClass(c) {
  const hadRooms = Array.isArray(c.rooms) && c.rooms.length > 0;
  c = Object.assign(emptyClass(c.className), c);
  c.rules = Object.assign(emptyClass().rules, c.rules || {});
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
  c.presets = c.presets || [];
  c.notes = c.notes || "";
  return c;
}
function loadDB() {
  try {
    const t = localStorage.getItem(STORE_KEY);
    if (!t) return null;
    const d = JSON.parse(t);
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
  try {
    localStorage.setItem(STORE_KEY, dbJson());
  } catch (e) {}
}
function persist() {
  persistLocal();
  if (typeof shDirty === "function") shDirty();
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
  if (e.key === "Escape") closeBoard();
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
function cleanNames() {
  return $("students")
    .value.split(/\r?\n/)
    .map((s) => s.replace(/\t.*/, "").trim())
    .filter(Boolean);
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
  out.sort(
    (a, b) =>
      distFromBoard(L, a.r, a.c) - distFromBoard(L, b.r, b.c) ||
      lateral(L, a.r, a.c) - lateral(L, b.r, b.c),
  );
  out.forEach((s, i) => (s.no = i + 1));
  return out;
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
    return {
      cx: c * CW + (f === "r" ? CW - 0.22 : 0.22),
      cy: ((mn + mx + 1) / 2) * CH,
      rot: ROT[f],
      n: t.length,
      len: (mx - mn + 1) * CH - 0.12,
      depth: 0.42,
      seats: ord,
    };
  });
  const pos = new Array(n);
  placed.forEach((t, ti) => {
    for (let k = 0; k < t.n; k++) pos[t.seats[k]] = Object.assign(seatWorld(t, k), { t: ti, k });
  });
  const objs = [];
  for (let r = 0; r < L.rows; r++)
    for (let c = 0; c < L.cols; c++) {
      const v = L.cells[r][c];
      if (v === "D" || v === "T") objs.push({ type: v, x: (c + 0.5) * CW, y: (r + 0.5) * CH });
    }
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
  raw.sort((a, b) => a.row - b.row || lat(a) - lat(b));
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
    L.tableSize,
  ]);

const ARROW = { u: "↑", d: "↓", l: "←", r: "→" };
let tool = "u",
  painting = null;
function updateToolLabels() {
  const fb = FACE_BOARD[C.layout.board];
  const base = { u: "↑ Op", d: "↓ Ned", l: "← Venstre", r: "→ Højre" };
  document.querySelectorAll(".tool").forEach((b) => {
    const f = b.dataset.f;
    if (base[f]) b.textContent = base[f] + (f === fb ? " (mod tavlen)" : "");
  });
}
document.querySelectorAll(".tool").forEach(
  (b) =>
    (b.onclick = () => {
      tool = b.dataset.f === "0" ? 0 : b.dataset.f;
      document.querySelectorAll(".tool").forEach((x) => x.classList.toggle("on", x === b));
    }),
);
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
      else if (v === "D") cells += `<div class="cell door" data-r="${r}" data-c="${c}">Dør</div>`;
      else if (v === "T") cells += `<div class="cell teach" data-r="${r}" data-c="${c}">L</div>`;
      else cells += `<div class="cell" data-r="${r}" data-c="${c}"></div>`;
    }
  const W = L.cols * 33 - 3,
    H = L.rows * 33 - 3;
  const bar = `<div class="boardbar" style="${L.board === "left" || L.board === "right" ? `writing-mode:vertical-rl;height:${H}px;width:22px;margin-top:6px` : `width:${W}px`}">TAVLE</div>`;
  const grid = `<div id="grid" class="grid" style="grid-template-columns:repeat(${L.cols},30px)">${cells}</div>`;
  let h;
  if (L.board === "top") h = bar + grid;
  else if (L.board === "bottom") h = grid + `<div style="margin-top:4px">${bar}</div>`;
  else
    h = `<div style="display:flex;gap:6px;align-items:flex-start">${L.board === "left" ? bar + grid : grid + bar}</div>`;
  $("gridBox").innerHTML = h;
  $("seatCount").textContent = seats.length + " pladser · " + C.students.length + " elever";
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
  checkpoint();
  const r = +d.dataset.r,
    c = +d.dataset.c;
  painting = paintValue(r, c);
  C.layout.cells[r][c] = painting;
  layoutChanged();
});
$("gridBox").addEventListener("mouseover", (e) => {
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
window.addEventListener("mouseup", () => (painting = null));
window.addEventListener("touchend", () => (painting = null));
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
  $("boardSide").value = L.board;
  $("lokHelp").innerHTML = free
    ? "Træk bordene derhen, hvor de står. Klik på et bord for at dreje det, ændre antal pladser, kopiere eller slette det."
    : "Vælg et værktøj og klik på felterne, eller træk hen over dem. Klik igen med samme værktøj for at fjerne. Pilen viser, hvilken vej eleven kigger. Et tomt felt mellem pladser er en gang.";
  $("lokFoot").innerHTML = free
    ? "Pladserne nummereres fra tavlen. <b>Sidekammerater</b> er dem ved samme bord og dem ved et bord lige ved siden af, der vender samme vej. <b>Tæt på</b> er pladser inden for cirka én plads til siden og ét bord foran eller bagved."
    : "Pladserne nummereres række for række fra tavlen. Pladser ved siden af hinanden, der vender samme vej, er <b>sidekammerater</b>. Alle felter lige omkring en plads, også foran, bagved og skråt, tæller som <b>tæt på</b>.";
  renderPresetPop();
  if (free) renderFree();
  else renderGrid();
}
// ----- free tables -----
let selT = -1,
  selO = -1,
  drag = null;
const r05 = (v) => Math.round(v * 20) / 20;
function gridToFree(L) {
  const G = geoGrid(L);
  L.free = G.placed.map((t) => ({ x: r05(t.cx), y: r05(t.cy), rot: t.rot, n: t.n }));
  L.objs = G.objs.map((o) => ({ type: o.type, x: r05(o.x), y: r05(o.y) }));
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
  $("fSel").querySelector(".tOnly").style.display = hasT ? "flex" : "none";
  $("fSelName").textContent = hasT
    ? "Valgt bord"
    : hasO
      ? L.objs[selO].type === "D"
        ? "Valgt: dør"
        : "Valgt: lærerbord"
      : "";
  $("fSelName").style.display = hasT || hasO ? "" : "none";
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
function selTable() {
  return selT >= 0 ? C.layout.free[selT] : null;
}
function rotSel(d) {
  const t = selTable();
  if (!t) return;
  checkpoint();
  t.rot = (((t.rot + d) % 360) + 360) % 360;
  persist();
  renderFree();
}
$("fRotL").onclick = () => rotSel(-15);
$("fRotR").onclick = () => rotSel(15);
$("fRot").onchange = (e) => {
  const t = selTable();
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
$("fAddD").onclick = () => {
  checkpoint();
  C.layout.objs.push({ type: "D", x: 0.4, y: C.layout.roomH - 0.5 });
  selO = C.layout.objs.length - 1;
  selT = -1;
  persist();
  renderFree();
};
$("fAddT").onclick = () => {
  checkpoint();
  C.layout.objs.push({ type: "T", x: 1.2, y: 0.5 });
  selO = C.layout.objs.length - 1;
  selT = -1;
  persist();
  renderFree();
};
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
function renderPresetPop() {
  const N = C.students.length || 24;
  let h = `<div class="hint">Færdige opstillinger til ${N} elever</div><button data-b="rows">Rækker</button><button data-b="groups">Grupper af fire</button><button data-b="horse">Hestesko</button><button data-b="example">Eksempel: 3 rækker med to gange</button>`;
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
  checkpoint();
  const N = C.students.length || 24;
  const keep = { windows: C.layout.windows };
  if (b.dataset.p !== undefined) C.layout = clone(C.presets[+b.dataset.p].layout);
  else if (b.dataset.b === "example") C.layout = Object.assign(presetLayout(), keep);
  else {
    const cells =
      b.dataset.b === "rows" ? genRows(N) : b.dataset.b === "groups" ? genGroups(N) : genHorse(N);
    C.layout = Object.assign(presetLayout(), keep, {
      rows: cells.length,
      cols: cells[0].length,
      cells,
    });
  }
  selT = selO = -1;
  layoutChanged();
  toast(
    "Opstillingen er skiftet. Uger, der allerede har en plan, beholder deres gamle opstilling.",
    "info",
  );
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
["tableSize", "windows", "numberFrom", "boardSide"].forEach(
  (id) =>
    ($(id).onchange = (e) => {
      checkpoint();
      const k = id === "boardSide" ? "board" : id;
      C.layout[k] = id === "tableSize" ? +e.target.value : e.target.value;
      layoutChanged();
    }),
);
$("btnFill").onclick = () => {
  checkpoint();
  const f = isSeat(tool) ? tool : FACE_BOARD[C.layout.board];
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
function renderRules() {
  const R = C.rules;
  $("rNewNb").checked = R.newNb;
  $("nbMode").value = R.nbMode;
  $("rNewSeat").checked = R.newSeat;
  $("rSpread").checked = R.spread;
  $("rRotate").checked = R.rotate;
  ["avA", "avB", "tgA", "tgB", "plName"].forEach((id) => fillSelect($(id)));
  const known = (n) => C.students.includes(n);
  const flag = (...ns) =>
    ns.some((n) => !known(n))
      ? ` <span class="small" style="color:var(--warn)">(navnet findes ikke)</span>`
      : "";
  $("avoidList").innerHTML =
    R.avoid
      .map(
        (p, i) =>
          `<span class="pill">${esc(p.a)} – ${esc(p.b)} <span class="muted small">(${p.level === "close" ? "ikke tæt på" : "ikke ved siden af"})</span>${flag(p.a, p.b)}<button data-i="${i}" data-k="avoid" title="Fjern">×</button></span>`,
      )
      .join("") || `<span class="empty">Ingen endnu.</span>`;
  $("togetherList").innerHTML =
    R.together
      .map(
        (p, i) =>
          `<span class="pill">${esc(p.a)} + ${esc(p.b)}${flag(p.a, p.b)}<button data-i="${i}" data-k="together" title="Fjern">×</button></span>`,
      )
      .join("") || `<span class="empty">Ingen endnu.</span>`;
  $("placeList").innerHTML =
    R.place
      .map(
        (p, i) =>
          `<span class="pill">${esc(p.name)}: ${p.type === "front" ? "forreste " + p.val + " række" + (p.val > 1 ? "r" : "") : "fast plads " + p.val}${flag(p.name)}<button data-i="${i}" data-k="place" title="Fjern">×</button></span>`,
      )
      .join("") || `<span class="empty">Ingen endnu.</span>`;
  renderTagEditor();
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
  $("tagValWrap").style.display = $("tagRule").value === "front" ? "flex" : "none";
  $("btnAddTag").textContent = t ? "Gem ændringer" : "Gem mærke";
  const ruleTxt = (t) =>
    t.rule === "spread"
      ? "spredes"
      : t.rule === "front"
        ? "forreste " + t.val + " rækker"
        : "kun mærke";
  $("tagList").innerHTML =
    C.tags
      .map(
        (t, i) =>
          `<span class="pill" style="${i === editingTag ? "outline:2px solid var(--accent)" : ""}"><a href="#" data-e="${i}" style="color:inherit">${esc(t.name)} <span class="muted small">(${t.members.length} elever, ${ruleTxt(t)})</span></a><button data-i="${i}" data-k="tags" title="Fjern">×</button></span>`,
      )
      .join("") || `<span class="empty">Ingen mærker endnu.</span>`;
}
$("tagRule").onchange = () => {
  $("tagValWrap").style.display = $("tagRule").value === "front" ? "flex" : "none";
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
  $("plUnit").textContent = $("plType").value === "front" ? "rækker" : "";
};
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
function renderWeeksInfo() {
  const W = C.weeks;
  $("wStartW").value = W.startW;
  $("wStartY").value = W.startY;
  $("wEndW").value = W.endW;
  $("wEndY").value = W.endY;
  $("wHol").value = W.hol;
  const wl = weekList();
  $("weekSummary").textContent = wl.length
    ? `${wl.length} skoleuger: ${wl.map((x) => x.w).join(", ")}`
    : "Ingen uger i perioden.";
  $("fromWeek").innerHTML = wl
    .map((x) => `<option value="${wkKey(x.y, x.w)}">${weekLabel(x.y, x.w)}</option>`)
    .join("");
  const cur = curWeekObj();
  const today = isoWeek(new Date());
  let pick = wl.find((x) => wkKey(x.y, x.w) >= wkKey(today.y, today.w));
  if (pick) $("fromWeek").value = wkKey(pick.y, pick.w);
  $("btnGenFrom").disabled = !(C.plan && C.plan.weeks && C.plan.weeks.length);
}
["wStartW", "wStartY", "wEndW", "wEndY", "wHol"].forEach((id) =>
  $(id).addEventListener("change", () => {
    checkpoint();
    const W = C.weeks;
    W.startW = +$("wStartW").value;
    W.startY = +$("wStartY").value;
    W.endW = +$("wEndW").value;
    W.endY = +$("wEndY").value;
    W.hol = $("wHol").value;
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
    if (p.level === "close") avoidClose[k] = 1;
    else avoidSide[k] = 1;
  }
  const together = [];
  for (const p of R.together) {
    if (p.a in idx && p.b in idx) {
      together.push([idx[p.a], idx[p.b]]);
      tog[key(idx[p.a], idx[p.b])] = 1;
    }
  }
  const fixed = {},
    front = {};
  for (const p of R.place) {
    if (!(p.name in idx)) continue;
    if (p.type === "fixed" && p.val >= 1 && p.val <= G.n) fixed[idx[p.name]] = p.val - 1;
    else if (p.type === "front")
      front[idx[p.name]] = { v: p.val, why: "skal sidde i de forreste " + p.val + " række(r)" };
  }
  const tagName = {};
  for (const t of C.tags) {
    const ms = t.members.filter((n) => n in idx).map((n) => idx[n]);
    if (t.rule === "spread")
      for (let i = 0; i < ms.length; i++)
        for (let j = i + 1; j < ms.length; j++) {
          const k = key(ms[i], ms[j]);
          tagClose[k] = 1;
          tagName[k] = t.name;
        }
    if (t.rule === "front")
      for (const a of ms) {
        if (!front[a] || front[a].v > t.val)
          front[a] = {
            v: t.val,
            why: `har mærket "${t.name}" og skal sidde i de forreste ${t.val} rækker`,
          };
      }
  }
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
    front,
    nbPairs,
    togSame,
  };
}
function evaluate(M, p, ctx, detail) {
  const { G, N, key } = M;
  const seatOf = new Int32Array(N).fill(-1);
  for (let s = 0; s < p.length; s++) if (p[s] >= 0) seatOf[p[s]] = s;
  let hard = 0,
    soft = 0;
  const msgs = detail ? [] : null;
  const nm = (i) => M.names[i];
  for (const [i, j] of G.close) {
    const a = p[i],
      b = p[j];
    if (a < 0 || b < 0) continue;
    const k = key(a, b);
    if (M.avoidClose[k]) {
      hard++;
      if (msgs) msgs.push(`${nm(a)} og ${nm(b)} sidder for tæt (plads ${i + 1} og ${j + 1})`);
    }
    if (M.tagClose[k]) {
      hard++;
      if (msgs)
        msgs.push(
          `${nm(a)} og ${nm(b)} har begge mærket "${M.tagName[k]}" og sidder tæt (plads ${i + 1} og ${j + 1})`,
        );
    }
  }
  for (const [i, j] of G.side) {
    const a = p[i],
      b = p[j];
    if (a < 0 || b < 0) continue;
    if (M.avoidSide[key(a, b)]) {
      hard++;
      if (msgs) msgs.push(`${nm(a)} og ${nm(b)} sidder ved siden af hinanden`);
    }
  }
  for (const [a, b] of M.together) {
    const sa = seatOf[a],
      sb = seatOf[b];
    let ok = false;
    if (sa >= 0 && sb >= 0) {
      ok = M.togSame
        ? G.tableOf[sa] === G.tableOf[sb]
        : G.side.some(([i, j]) => (i === sa && j === sb) || (i === sb && j === sa));
    }
    if (!ok) {
      hard++;
      if (msgs) msgs.push(`${nm(a)} og ${nm(b)} skal sidde sammen`);
    }
  }
  for (const a in M.front) {
    const s = seatOf[a];
    if (s >= 0 && G.rowIdx[s] > M.front[a].v) {
      hard++;
      if (msgs) msgs.push(`${nm(a)} ${M.front[a].why}`);
    }
  }
  for (const a in M.fixed) {
    if (seatOf[a] !== M.fixed[a]) {
      hard++;
      if (msgs) msgs.push(`${nm(a)} skal have plads ${M.fixed[a] + 1}`);
    }
  }
  if (ctx.lastSeat && C.rules.newSeat)
    for (let a = 0; a < N; a++) {
      if (M.fixed[a] !== undefined) continue;
      if (seatOf[a] >= 0 && seatOf[a] === ctx.lastSeat[a]) {
        hard++;
        if (msgs) msgs.push(`${nm(a)} har samme plads som ugen før`);
      }
    }
  for (const [i, j] of M.nbPairs) {
    const a = p[i],
      b = p[j];
    if (a < 0 || b < 0) continue;
    const k = key(a, b);
    if (M.tog[k]) continue;
    if (C.rules.newNb && ctx.lastPairs && ctx.lastPairs.has(k)) {
      hard++;
      if (msgs) msgs.push(`${nm(a)} og ${nm(b)} sad også ved siden af hinanden ugen før`);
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
  return { hard, soft, msgs };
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
  $("genResult").innerHTML = problems.length
    ? `<div class="warnbox">Planen er lavet for ${what}, men i uge ${problems.join(", ")} kunne ikke alle regler overholdes. Se detaljerne under Se plan. Prøv at lave planen igen, eller løsn en regel.</div>`
    : `<div class="okbox">Planen er klar: ${what}, og alle regler er overholdt. <button class="b" id="goView">Se planen</button></div>`;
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
  sel.innerHTML = P.map((p, i) => `<option value="${i}">${weekLabel(p.y, p.w)}</option>`).join("");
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
  return evaluate(M, planToArr(M, wk), ctxFrom(P.slice(0, i)), true).msgs;
}
function renderView() {
  const has = planWeeks().length > 0;
  $("noPlan").style.display = has ? "none" : "block";
  if (has && !$("weekSel").options.length) fillWeekSel();
  const show = (id, on) => ($(id).style.display = on ? "block" : "none");
  show("v2d", has && viewMode === "2d");
  show("swapTip", has && viewMode === "2d");
  show("v3d", has && viewMode === "3d");
  show("vList", has && viewMode === "list");
  show("vGroups", has && viewMode === "groups");
  show("vStats", has && viewMode === "stats");
  $("weekCheck").innerHTML = "";
  if (!has) return;
  const wk = curWeekObj();
  if (viewMode !== "stats") {
    const v = weekViolations(curIdx());
    const changed = layoutSig(wk.layout) !== layoutSig(C.layout);
    $("weekCheck").innerHTML =
      (v.length
        ? `<div class="warnbox"><b>Regler der ikke er overholdt i denne uge:</b><br>${v.map(esc).join("<br>")}</div>`
        : `<div class="okbox small">Alle regler er overholdt i denne uge.</div>`) +
      (changed && curIdx() === planWeeks().length - 1
        ? `<div class="infobox small">Bordopstillingen er ændret siden planen blev lavet. Brug <b>Lav planen om fra en bestemt uge</b> under Uger og plan for at bruge den nye opstilling.</div>`
        : "");
  }
  if (viewMode === "2d") $("v2d").innerHTML = svg2d(wk, { interactive: true });
  if (viewMode === "list") $("vList").innerHTML = listHtml(wk);
  if (viewMode === "3d") show3d(wk);
  if (viewMode === "groups") renderGroups(wk);
  if (viewMode === "stats") renderStats();
}

// ---------- 2D ----------
const GROUP_COLORS = [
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
];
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
  s += `<rect x="6" y="6" width="${f1(W - 12)}" height="${f1(H - 12)}" rx="14" fill="#fbfaf8" stroke="#dcd6cb" stroke-width="2"/>`;
  const bl = Math.min(320, (L.board === "left" || L.board === "right" ? H : W) * 0.5);
  if (L.board === "top")
    s += `<rect x="${W / 2 - bl / 2}" y="18" width="${bl}" height="22" rx="5" fill="#4a5a4f"/><text x="${W / 2}" y="34" text-anchor="middle" font-size="13" fill="#fff" font-weight="700">TAVLE</text>`;
  if (L.board === "bottom")
    s += `<rect x="${W / 2 - bl / 2}" y="${H - 40}" width="${bl}" height="22" rx="5" fill="#4a5a4f"/><text x="${W / 2}" y="${H - 24}" text-anchor="middle" font-size="13" fill="#fff" font-weight="700">TAVLE</text>`;
  if (L.board === "left")
    s += `<rect x="18" y="${H / 2 - bl / 2}" width="22" height="${bl}" rx="5" fill="#4a5a4f"/><text x="33" y="${H / 2}" text-anchor="middle" font-size="13" fill="#fff" font-weight="700" transform="rotate(-90 33 ${H / 2})">TAVLE</text>`;
  if (L.board === "right")
    s += `<rect x="${W - 40}" y="${H / 2 - bl / 2}" width="22" height="${bl}" rx="5" fill="#4a5a4f"/><text x="${W - 25}" y="${H / 2}" text-anchor="middle" font-size="13" fill="#fff" font-weight="700" transform="rotate(90 ${W - 25} ${H / 2})">TAVLE</text>`;
  const wn = L.windows;
  if (wn === "left" || wn === "right") {
    const wx = wn === "left" ? 6 : W - 14;
    for (let y = 0; y < G.H - 0.3; y += 1.3)
      s += `<rect x="${wx}" y="${f1(Y(y))}" width="8" height="78" fill="#bfd0dc"/>`;
  }
  if (wn === "top" || wn === "bottom") {
    const wy = wn === "top" ? 6 : H - 14;
    for (let x = 0; x < G.W - 0.5; x += 1.4)
      s += `<rect x="${f1(X(x))}" y="${wy}" width="100" height="8" fill="#bfd0dc"/>`;
  }
  G.objs.forEach((o, oi) => {
    const sel = opt.edit && oi === selO;
    const a = opt.edit ? ` data-o="${oi}" style="cursor:move"` : "";
    const st = sel ? ` stroke="#5b7083" stroke-width="3"` : "";
    if (o.type === "D")
      s += `<g${a}><rect x="${f1(X(o.x) - 30)}" y="${f1(Y(o.y) - 38)}" width="60" height="76" rx="4" fill="#b39279"${st}/><text x="${f1(X(o.x))}" y="${f1(Y(o.y) + 4)}" text-anchor="middle" font-size="12" fill="#fff" font-weight="700">DØR</text></g>`;
    else
      s += `<g${a}><rect x="${f1(X(o.x) - 55)}" y="${f1(Y(o.y) - 30)}" width="110" height="60" rx="5" fill="#8d97a0"${st}/><text x="${f1(X(o.x))}" y="${f1(Y(o.y) + 4)}" text-anchor="middle" font-size="12" fill="#fff" font-weight="700">LÆRER</text></g>`;
  });
  G.placed.forEach((t, ti) => {
    const fill = opt.groupOf ? GROUP_COLORS[opt.groupOf[ti] % GROUP_COLORS.length] : "#e4d5b7";
    const sel = opt.edit && ti === selT;
    const lw = t.len * S,
      dw = t.depth * S,
      pitch = lw / t.n;
    s += `<g transform="translate(${f1(X(t.cx))},${f1(Y(t.cy))}) rotate(${t.rot})"${opt.edit ? ` data-t="${ti}" style="cursor:move"` : ""}>`;
    for (let k = 0; k < t.n; k++) {
      const lx = (k - (t.n - 1) / 2) * pitch;
      s += `<rect x="${f1(lx - 15)}" y="${f1(dw / 2 + 7)}" width="30" height="24" rx="9" fill="#5c5a55"/>`;
    }
    s += `<rect x="${f1(-lw / 2)}" y="${f1(-dw / 2)}" width="${f1(lw)}" height="${f1(dw)}" rx="5" fill="${fill}" stroke="${sel ? "#5b7083" : "#c4ae86"}" stroke-width="${sel ? 3 : 1.5}"/>`;
    for (let k = 0; k < t.n; k++) {
      const lx = (k - (t.n - 1) / 2) * pitch,
        si = t.seats[k],
        name = wk.seats ? wk.seats[si + 1] || "" : "";
      if (k > 0)
        s += `<line x1="${f1(lx - pitch / 2)}" y1="${f1(-dw / 2 + 8)}" x2="${f1(lx - pitch / 2)}" y2="${f1(dw / 2 - 8)}" stroke="#cdbb98" stroke-dasharray="3 3"/>`;
      const hit = !opt.big && !opt.edit && search && name.toLowerCase().includes(search),
        sl = opt.interactive && selSeat === si;
      if (hit || sl)
        s += `<rect x="${f1(lx - pitch / 2 + 3)}" y="${f1(-dw / 2 + 3)}" width="${f1(pitch - 6)}" height="${f1(dw - 6)}" rx="4" fill="${sl ? "#dde6ee" : "#f1ddd4"}" stroke="${sl ? "#5b7083" : "#b0654f"}" stroke-width="3"/>`;
    }
    s += `</g>`;
  });
  for (let i = 0; i < G.n; i++) {
    const p = G.pos[i],
      t = G.placed[p.t];
    const name = wk.seats ? wk.seats[i + 1] || "" : "";
    const fs = (name.length > 11 ? 10 : name.length > 8 ? 11.5 : 13) * (opt.big ? 1.15 : 1);
    const upright = t.rot % 180 === 0 && t.depth >= 0.5;
    const dn = ` data-n="${esc(name.toLowerCase())}"`;
    if (upright) {
      s += `<text x="${f1(X(p.dx))}" y="${f1(Y(p.dy) - 9)}" text-anchor="middle" font-size="12" fill="#7c6845" font-weight="700">${i + 1}</text>`;
      if (name)
        s += `<text${dn} x="${f1(X(p.dx))}" y="${f1(Y(p.dy) + 13)}" text-anchor="middle" font-size="${fs}" font-weight="700" fill="#2f2e2b">${esc(name)}</text>`;
    } else {
      const mx = (p.dx * 2 + p.px) / 3,
        my = (p.dy * 2 + p.py) / 3;
      s += `<text x="${f1(X(p.dx))}" y="${f1(Y(p.dy) - (name ? 10 : -4))}" text-anchor="middle" font-size="12" fill="#7c6845" font-weight="700" stroke="${opt.groupOf ? "none" : "#e4d5b7"}" stroke-width="3" paint-order="stroke">${i + 1}</text>`;
      if (name)
        s += `<text${dn} x="${f1(X(mx))}" y="${f1(Y(my) + 12)}" text-anchor="middle" font-size="${fs}" font-weight="700" fill="#2f2e2b" stroke="#fbfaf8" stroke-width="4" paint-order="stroke">${esc(name)}</text>`;
    }
    if (opt.interactive) {
      const mx = (p.dx + p.px) / 2,
        my = (p.dy + p.py) / 2;
      s += `<rect class="hit" data-s="${i}" x="${f1(X(mx) - 33)}" y="${f1(Y(my) - 45)}" width="66" height="90" fill="transparent" style="cursor:pointer"/>`;
    }
  }
  return s + `</svg>`;
}
$("v2d").addEventListener("click", (e) => {
  const r = e.target.closest(".hit");
  if (!r) return;
  const i = +r.dataset.s;
  if (selSeat === null) {
    selSeat = i;
  } else if (selSeat === i) {
    selSeat = null;
  } else {
    checkpoint();
    const wk = curWeekObj();
    const a = wk.seats[selSeat + 1],
      b = wk.seats[i + 1];
    if (b === undefined) delete wk.seats[selSeat + 1];
    else wk.seats[selSeat + 1] = b;
    if (a === undefined) delete wk.seats[i + 1];
    else wk.seats[i + 1] = a;
    selSeat = null;
    persist();
  }
  renderView();
});
function listHtml(wk) {
  const rows = Object.entries(wk.seats)
    .map(([no, n]) => [n, +no])
    .sort((a, b) => a[0].localeCompare(b[0], "da"));
  const half = Math.ceil(rows.length / 2);
  let h = `<table class="list" style="width:100%;max-width:640px"><tr><th>Elev</th><th>Plads</th><th>Elev</th><th>Plads</th></tr>`;
  for (let i = 0; i < half; i++) {
    const a = rows[i],
      b = rows[i + half];
    h += `<tr><td>${esc(a[0])}</td><td>${a[1]}</td><td>${b ? esc(b[0]) : ""}</td><td>${b ? b[1] : ""}</td></tr>`;
  }
  return h + `</table>`;
}

// ---------- groups ----------
let groupSize = 4;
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
  const L = wk.layout || C.layout;
  const { groups, groupOfTable } = makeGroups(L, groupSize);
  let h = `<div class="toolbar"><span class="small" style="font-weight:600">Gruppestørrelse</span><select id="gSize">${[2, 3, 4, 5, 6, 8].map((n) => `<option${n === groupSize ? " selected" : ""}>${n}</option>`).join("")}</select><span class="muted small">Grupperne laves af borde, der står tæt sammen.</span><span class="sp"></span><button class="b" id="btnPrintGroups">Print grupper</button></div>`;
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
    const body = `<div class="pg"><h3>${esc(C.className)} – grupper – ${weekLabel(wk.y, wk.w)}</h3>${svg2d(wk, { groupOf: groupOfTable })}<table>${groups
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
function renderStats() {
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
  h += `</table></div><h3 style="margin-top:18px">Hvem har siddet ved siden af hvem</h3><p class="help">Tallet viser, hvor mange uger to elever har siddet ved siden af hinanden. Tomme felter: aldrig.</p><div class="matrix"><table><thead><tr><th class="rn"></th>${names.map((n) => `<th><div>${esc(n)}</div></th>`).join("")}</tr></thead><tbody>`;
  const shade = (v) =>
    v === 0 ? "" : v === 1 ? "#edf2ec" : v === 2 ? "#d5e2d4" : v === 3 ? "#efe3c4" : "#e9cfc4";
  names.forEach((n, a) => {
    h +=
      `<tr><th class="rn">${esc(n)}</th>` +
      names
        .map((m, b) =>
          a === b
            ? `<td style="background:#f3f1ec"></td>`
            : `<td style="background:${shade(cnt[a][b])}" title="${esc(n)} og ${esc(m)}: ${cnt[a][b]} uger">${cnt[a][b] || ""}</td>`,
        )
        .join("") +
      `</tr>`;
  });
  h += `</tbody></table></div>`;
  $("vStats").innerHTML = h;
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
function renderBoard() {
  const wk = curWeekObj();
  if (!wk) return;
  $("boardTitle").textContent = (fullTitle() ? fullTitle() + " – " : "") + weekLabel(wk.y, wk.w);
  $("boardSvg").innerHTML = svg2d(wk, { big: true });
}
function closeBoard() {
  if ($("board").style.display !== "flex") return;
  $("board").style.display = "none";
  try {
    document.fullscreenElement && document.exitFullscreen();
  } catch (e) {}
}
$("bClose").onclick = closeBoard;
$("bPrev").onclick = () => stepWeek(-1, true);
$("bNext").onclick = () => stepWeek(1, true);

// ---------- print, cards, csv ----------
function weekPage(wk) {
  return `<div class="pg"><h3>${esc(fullTitle())} – ${weekLabel(wk.y, wk.w)}</h3>${svg2d(wk, {})}<div style="height:10px"></div>${listHtml(wk)}</div>`;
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

$("btnVikar").onclick = () => {
  const wk = curWeekObj();
  if (!wk) return;
  const notes = (C.notes || "").trim();
  const body = `<div class="pg"><h3>Vikarark – ${esc(fullTitle())} – ${weekLabel(wk.y, wk.w)}</h3>
    <p style="font-size:10pt;color:#666;margin:0 0 6px">Eleverne sidder som vist. Tavlen er markeret på tegningen.</p>${svg2d(wk, {})}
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
    s: svg2d(w, {}),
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
  const firsts = full.map((x) => x[0].trim().split(/\s+/)[0]);
  const cnt = {};
  firsts.forEach((f) => (cnt[f.toLowerCase()] = (cnt[f.toLowerCase()] || 0) + 1));
  const out = full.map((x, i) =>
    cnt[firsts[i].toLowerCase()] > 1 && x[1]
      ? firsts[i] + " " + x[1].trim()[0].toUpperCase()
      : firsts[i],
  );
  const seen = {};
  return out.map((n) => {
    seen[n] = (seen[n] || 0) + 1;
    return seen[n] > 1 ? n + " " + seen[n] : n;
  });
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
function labelTex(num, name, hit) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = hit ? "#b0654f" : "rgba(255,255,255,0.95)";
  roundRect(g, 4, 4, 248, 120, 22);
  g.fill();
  g.textAlign = "center";
  g.fillStyle = hit ? "#fff" : "#7c6845";
  g.font = "700 30px system-ui,sans-serif";
  g.fillText(num, 128, 44);
  g.fillStyle = hit ? "#fff" : "#2f2e2b";
  g.font = `800 ${name.length > 9 ? 32 : 42}px system-ui,sans-serif`;
  g.fillText(name, 128, 98);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}
function build3d(L) {
  const el = $("v3d");
  if (T3) {
    T3.dispose = true;
    T3.renderer.domElement.remove();
    T3.renderer.dispose();
  }
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf3f1ec);
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 300);
  const ctl = new THREE.OrbitControls(cam, renderer.domElement);
  ctl.enableDamping = true;
  ctl.maxPolarAngle = Math.PI / 2.05;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8174, 0.55));
  const sun = new THREE.DirectionalLight(0xffffff, 0.45);
  sun.position.set(-8, 14, -4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -25, right: 25, top: 25, bottom: -25 });
  scene.add(sun);
  const G = geometry(L);
  const W = G.W,
    D = G.H;
  const wx = (x) => x - W / 2,
    wz = (y) => y - D / 2;
  const RW = W + 2.4,
    RD = D + 2.4;
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(RW, RD),
    new THREE.MeshStandardMaterial({ color: 0xb5b0a6 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf3efe4 }),
    glass = new THREE.MeshStandardMaterial({ color: 0xbfd0dc, transparent: true, opacity: 0.6 });
  const sides = {
    top: { x: 0, z: -RD / 2, len: RW, rot: 0 },
    bottom: { x: 0, z: RD / 2, len: RW, rot: 0 },
    left: { x: -RW / 2, z: 0, len: RD, rot: 1 },
    right: { x: RW / 2, z: 0, len: RD, rot: 1 },
  };
  for (const k in sides) {
    const sd = sides[k];
    if (k === L.board) continue;
    const isWin = L.windows === k;
    const h = isWin ? 0.5 : 1.2;
    const geo = sd.rot
      ? new THREE.BoxGeometry(0.1, h, sd.len)
      : new THREE.BoxGeometry(sd.len, h, 0.1);
    const m = new THREE.Mesh(geo, wallMat);
    m.position.set(sd.x, h / 2, sd.z);
    scene.add(m);
    if (isWin) {
      const g2 = sd.rot
        ? new THREE.BoxGeometry(0.06, 0.7, sd.len - 0.6)
        : new THREE.BoxGeometry(sd.len - 0.6, 0.7, 0.06);
      const gm = new THREE.Mesh(g2, glass);
      gm.position.set(sd.x, 0.85, sd.z);
      scene.add(gm);
    }
  }
  {
    const sd = sides[L.board];
    const bl = Math.min(4, sd.len * 0.5);
    const geo = sd.rot
      ? new THREE.BoxGeometry(0.08, 1.0, bl)
      : new THREE.BoxGeometry(bl, 1.0, 0.08);
    const b = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x4a5a4f }));
    b.position.set(sd.x * (sd.rot ? 0.98 : 1), 1.0, sd.z * (sd.rot ? 1 : 0.98));
    scene.add(b);
  }
  const deskMat = new THREE.MeshStandardMaterial({ color: 0xe4d5b7, roughness: 0.7 }),
    legMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.4 }),
    chairMat = new THREE.MeshStandardMaterial({ color: 0x4a4844, roughness: 0.6 });
  for (const o of G.objs) {
    if (o.type === "T") {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.75, 0.6),
        new THREE.MeshStandardMaterial({ color: 0x8d97a0 }),
      );
      m.position.set(wx(o.x), 0.375, wz(o.y));
      m.castShadow = true;
      scene.add(m);
    } else {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.6, 2.0, 0.76),
        new THREE.MeshStandardMaterial({ color: 0xb39279, transparent: true, opacity: 0.85 }),
      );
      m.position.set(wx(o.x), 1.0, wz(o.y));
      scene.add(m);
    }
  }
  const labels = new Array(G.n),
    hls = new Array(G.n);
  G.placed.forEach((t) => {
    const g = new THREE.Group();
    g.position.set(wx(t.cx), 0, wz(t.cy));
    g.rotation.y = (-t.rot * Math.PI) / 180;
    scene.add(g);
    const top = new THREE.Mesh(new THREE.BoxGeometry(t.len, 0.04, t.depth), deskMat);
    top.position.set(0, 0.72, 0);
    top.castShadow = true;
    top.receiveShadow = true;
    g.add(top);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.7), legMat);
        leg.position.set(sx * (t.len / 2 - 0.05), 0.35, sz * (t.depth / 2 - 0.05));
        g.add(leg);
      }
    const pitch = t.len / t.n,
      co = t.depth / 2 + 0.22;
    for (let k = 0; k < t.n; k++) {
      const lx = (k - (t.n - 1) / 2) * pitch,
        si = t.seats[k];
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.4), chairMat);
      seat.position.set(lx, 0.46, co + 0.03);
      seat.castShadow = true;
      g.add(seat);
      const br = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.4, 0.04), chairMat);
      br.position.set(lx, 0.72, co + 0.22);
      br.castShadow = true;
      g.add(br);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.44), legMat);
      post.position.set(lx, 0.22, co + 0.03);
      g.add(post);
      const hl = new THREE.Mesh(
        new THREE.BoxGeometry(pitch - 0.08, 0.005, t.depth - 0.1),
        new THREE.MeshStandardMaterial({ color: 0xb0654f }),
      );
      hl.position.set(lx, 0.743, 0);
      hl.visible = false;
      g.add(hl);
      hls[si] = hl;
      const lp = rotv(lx, t.depth < 0.5 ? co * 0.5 : 0, t.rot);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false }));
      sp.scale.set(0.64, 0.32, 1);
      sp.position.set(wx(t.cx + lp[0]), 1.25, wz(t.cy + lp[1]));
      sp.renderOrder = 10;
      scene.add(sp);
      labels[si] = sp;
    }
  });
  // camera behind the board, looking into the room
  const dist = Math.max(W, D) * 0.95 + 4;
  const dir = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] }[L.board];
  const lat = [-dir[1], dir[0]];
  cam.position.set(
    dir[0] * dist * 0.6 + lat[0] * dist * 0.15,
    dist * 0.95,
    dir[1] * dist * 0.6 + lat[1] * dist * 0.15,
  );
  ctl.target.set(0, 0, 0);
  const me = { renderer, scene, cam, ctl, labels, hls, sig: JSON.stringify(L) };
  me.resize = () => {
    const w = el.clientWidth,
      h = el.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  };
  window.addEventListener("resize", me.resize);
  (function loop() {
    if (me.dispose) return;
    requestAnimationFrame(loop);
    if (el.style.display !== "none") {
      ctl.update();
      renderer.render(scene, cam);
    }
  })();
  T3 = me;
}
function show3d(wk) {
  if (typeof THREE === "undefined") {
    $("v3d").innerHTML = "<p style='padding:20px'>3D kunne ikke indlæses.</p>";
    return;
  }
  const L = wk.layout || C.layout;
  if (!T3 || T3.sig !== JSON.stringify(L)) build3d(L);
  T3.resize();
  T3.labels.forEach((sp, i) => {
    const name = wk.seats[i + 1] || "";
    const hit = !!(search && name.toLowerCase().includes(search));
    const m = sp.material;
    if (m.map) m.map.dispose();
    m.map = labelTex(i + 1, name, hit);
    m.needsUpdate = true;
    T3.hls[i].visible = hit;
  });
}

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
      const d = JSON.parse(r.result);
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
const FS_OK = !IN_ARTIFACT && typeof window.showOpenFilePicker === "function";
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
  const d = JSON.parse(txt);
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
        if (!localStorage.getItem(STORE_KEY + "_local"))
          localStorage.setItem(STORE_KEY + "_local", dbJson());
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
    const b = localStorage.getItem(STORE_KEY + "_local");
    if (b) {
      localStorage.removeItem(STORE_KEY + "_local");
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
$("btnUndo").disabled = true;
refreshAll(true);
