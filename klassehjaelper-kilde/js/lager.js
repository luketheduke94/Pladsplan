
"use strict";
/* ================= GEM PÅ COMPUTEREN =================
   I stedet for browserens lager kan alle data (også Pladser) ligge i én fil på computeren,
   fx "Klassehjælper data.json" i mappen Dokumenter. Browseren husker kun, HVILKEN fil det er
   (i IndexedDB – uden elevdata). Kræver Chrome eller Edge. */
const FS_OK = typeof window.showSaveFilePicker === "function";
const FILE_TYPES = [
  { description: "Klassehjælper-data", accept: { "application/json": [".json"] } },
];
const IDB_NAME = "klassehjaelper_fil";

function khIdb(mode, fn) {
  return new Promise((res, rej) => {
    const r = indexedDB.open(IDB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("h");
    r.onerror = () => rej(r.error);
    r.onsuccess = () => {
      const tx = r.result.transaction("h", mode);
      const rq = fn(tx.objectStore("h"));
      tx.oncomplete = () => res(rq && rq.result);
      tx.onerror = () => rej(tx.error);
    };
  });
}
const handleKey = () => CFG.storeKey + "_fil";
async function permOk(h, ask) {
  if (!h.queryPermission) return true;
  const o = { mode: "readwrite" };
  if ((await h.queryPermission(o)) === "granted") return true;
  return ask ? (await h.requestPermission(o)) === "granted" : false;
}
function fileNormalize() {
  if (!DB || !Array.isArray(DB.classes) || !DB.classes.length) DB = freshDB();
  DB.classes.forEach(normalizeClass);
  DB.cur = clamp(DB.cur | 0, 0, DB.classes.length - 1);
  DB.noise = Object.assign({ limit: 65, sens: 0, beep: false }, ownObj(DB.noise));
  if (DB.sound === undefined) DB.sound = true;
}
function ppDump() {
  // planlæggeren sender sine data ved hver ændring (ppCache); før den er startet, gælder startdataene
  if (ppWin && ppCache != null) return ppCache;
  return window.__ppBoot ? window.__ppBoot.db : ppCache;
}
// skriv filen lidt efter sidste ændring, så der ikke skrives ved hvert tastetryk
function fileSaveSoon() {
  clearTimeout(FILE.timer);
  FILE.timer = setTimeout(fileWrite, 500);
}
async function fileWrite() {
  if (!FILE.mode || !FILE.handle || !FILE.open) return;
  if (FILE.busy) return (FILE.again = true);
  FILE.busy = true;
  try {
    const txt = JSON.stringify({
      klassehjaelper: 2,
      schemaVersion: SCHEMA,
      app: KH_VERSION,
      savedAt: new Date().toISOString(),
      kh: DB,
      pp: ppDump(),
    });
    const w = await FILE.handle.createWritable();
    await w.write(txt);
    await w.close();
    FILE.err = false;
  } catch (e) {
    if (!FILE.err)
      toast(
        "Kunne ikke gemme i filen på computeren. Er den flyttet eller slettet? Se 📁 Fil.",
        "warn",
        6000,
      );
    FILE.err = true;
  }
  FILE.busy = false;
  fileStatus();
  if (FILE.again) {
    FILE.again = false;
    fileWrite();
  }
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden" && FILE.mode && FILE.timer) {
    clearTimeout(FILE.timer);
    fileWrite();
  }
});
function fileIsEncrypted(txt) {
  try {
    return isEncrypted(safeParse(txt));
  } catch (e) {
    return false;
  }
}
async function fileRead(h) {
  const txt = await (await h.getFile()).text();
  if (!txt.trim()) return null;
  let d;
  try {
    d = safeParse(txt);
  } catch (e) {
    throw Error("Filen kan ikke læses – den er ikke en gyldig Klassehjælper-fil.");
  }
  if (isEncrypted(d))
    throw Error("Filen er en sikkerhedskopi med kode. Åbn den med 📁 Fil → 📂 Åbn mine data.");
  if (d && d.klassehjaelper === 2) {
    versionCheck(d.app);
    return validateBackup(d);
  }
  if (d && d.klassehjaelper && d.classes) {
    // en almindelig sikkerhedskopi kan også bruges som datafil
    delete d.klassehjaelper;
    return validateBackup({ kh: d, pp: null });
  }
  throw Error("Filen er ikke fra Klassehjælper");
}
// Start Pladser forfra med andre data (fra en fil eller en sikkerhedskopi).
// Klassehjælper gemmer altid Pladsers data (planlæggeren kører i en lukket iframe uden eget lager).
function ppRestart(db) {
  window.__ppBoot = { db, noLocal: true };
  ppCache = db;
  ppCur = null;
  if (ppWin || $("ppFrame")) {
    $("ppFrame") && $("ppFrame").remove();
    ppWin = null;
    ppReady = null;
    if (!$("ppLoading"))
      $("ppHost").insertAdjacentHTML(
        "afterbegin",
        `<div id="ppLoading" class="center muted" style="padding:40px">Henter pladsplanlæggeren …</div>`,
      );
  }
  if (IDBS.on) save();
  else ppSaveLocal();
  if (typeof ppSync === "function" && curTab === "pladser") ppSync(true).catch(() => {});
}
// Tag data fra filen i brug
function fileUse(d) {
  trialUse(d.kh);
  ppRestart(d.pp || null);
  FILE.open = true;
  renderClassSel();
  renderNames();
  renderAll();
}
// Data i browseren fjernes, når filen er det, der gælder
function clearBrowserData() {
  try {
    localStorage.removeItem(CFG.storeKey);
    localStorage.removeItem(IDB_MARK);
    localStorage.removeItem(CFG.storeKey + "_nød");
    localStorage.removeItem(CFG.storeKey + "_nød_at");
    localStorage.removeItem(ERRLOG_KEY);
  } catch (e) {}
  IDBS.on = false;
  clearTimeout(IDBS.timer);
  if (typeof idbDel === "function") idbDel().catch(() => {});
  try {
    localStorage.removeItem(PP_KEY);
  } catch (e) {}
}

async function fileCreate() {
  if (!FS_OK) return fileUnsupported();
  let h;
  try {
    h = await window.showSaveFilePicker({
      suggestedName: "Klassehjælper data.json",
      types: FILE_TYPES,
    });
  } catch (e) {
    return;
  }
  // Pladser skal med i filen: sørg for at planlæggeren er indlæst, så dens data kan tages med
  try {
    await ppLoad();
  } catch (e) {}
  FILE.handle = h;
  FILE.mode = true;
  FILE.open = true;
  window.__ppBoot = { db: ppDump(), noLocal: true };
  await fileWrite();
  if (FILE.err) {
    FILE.mode = false;
    return;
  }
  clearBrowserData();
  try {
    await khIdb("readwrite", (s) => s.put(h, handleKey()));
  } catch (e) {}
  fileStatus();
  toast(
    `🖥️ Dine data gemmes nu i filen “${esc(h.name)}” på computeren og er fjernet fra browseren.`,
    "ok",
    6000,
  );
}
async function fileOpenExisting() {
  if (!FS_OK) return fileUnsupported();
  let h;
  try {
    [h] = await window.showOpenFilePicker({ types: FILE_TYPES });
  } catch (e) {
    return;
  }
  try {
    // en sikkerhedskopi med kode bliver ikke til en datafil: den indlæses som en sikkerhedskopi
    const f0 = await h.getFile();
    if (f0.size < MAX_FILE_MB * 1024 * 1024 * 1.4 && fileIsEncrypted(await f0.text())) return backupRestore(f0);
    if (!(await permOk(h, true)))
      return toast("Klassehjælper fik ikke lov til at gemme i filen.", "warn");
    const d = await fileRead(h);
    if (!d) return toast("Filen er tom.", "warn");
    if (
      !(await confirmBox(`Brug dataene i “${h.name}” i stedet for dem, du ser nu?`, "Brug filen"))
    )
      return;
    await keepBefore(true); // kan fortrydes, så længe siden er åben
    const was = { h: FILE.handle, m: FILE.mode };
    FILE.handle = h;
    FILE.mode = true;
    try {
      fileUse(d);
    } catch (e) {
      // filen kunne ikke vises: alt er som før
      FILE.handle = was.h;
      FILE.mode = was.m;
      throw e;
    }
    clearBrowserData();
    await khIdb("readwrite", (s) => s.put(h, handleKey()));
    fileStatus();
    toast(`🖥️ Du arbejder nu i filen “${esc(h.name)}”.`);
  } catch (e) {
    toast("Filen kunne ikke åbnes: " + (e.html ? e.message : esc(e.message)), "warn", 12000);
  }
}
async function fileBackToBrowser() {
  if (!FILE.mode) return;
  if (
    !(await confirmBox(
      "Gem dine data i browseren igen? Filen på computeren bliver liggende, men bliver ikke opdateret mere.",
      "Gem i browseren",
    ))
  )
    return;
  clearTimeout(FILE.timer);
  await fileWrite();
  FILE.mode = false;
  FILE.handle = null;
  try {
    await khIdb("readwrite", (s) => s.delete(handleKey()));
  } catch (e) {}
  // tilbage i browseren: i databasen, hvis den virker – ellers i localStorage som før
  if (typeof idbOk === "function" && idbOk()) {
    IDBS.on = true;
    try {
      localStorage.setItem(IDB_MARK, "1");
    } catch (e) {}
  }
  window.__ppBoot = { db: ppDump(), noLocal: true };
  save();
  ppSaveLocal();
  fileStatus();
  toast("Dine data gemmes nu i browseren igen.");
}
function fileUnsupported() {
  toast("At gemme direkte i en fil kræver Chrome eller Edge på en computer.", "warn", 5000);
}
function fileStatus() {
  const el = $("fileStatus");
  if (!el) return;
  el.innerHTML = FILE.mode
    ? `<span class="fs-pill ${FILE.err ? "err" : ""}" title="Alle data gemmes i denne fil på computeren">🖥️ ${esc(FILE.handle ? FILE.handle.name : "")}</span>`
    : `<span class="fs-pill web" title="Data gemmes automatisk i denne browser${IDBS.on ? " (i browserens database)" : ""}. Vælg 📁 Fil → Gem på computeren for at flytte dem.">🌐 Gemt i browseren</span>`;
  $("btnFileBack").hidden = !FILE.mode;
  $("btnFileCreate").textContent = FILE.mode ? "💾 Gem nu" : "💾 Gem mine data på computeren";
  $("fileHint").textContent = FILE.mode
    ? `Alt gemmes automatisk i “${FILE.handle ? FILE.handle.name : "filen"}” på computeren. Intet ligger i browseren.`
    : FS_OK
      ? "Lige nu gemmes alt i denne browser. Gem på computeren, så ligger dine data i én fil, du selv har styr på."
      : "Din browser (fx Safari, Firefox eller en iPad) kan ikke gemme direkte i en fil. Du får i stedet en kopi i Overførsler. Gem en ny kopi, når du har lavet ændringer.";
}

// Ved start: var Klassehjælper sat til at bruge en fil sidst? Så skal den åbnes, før man kan arbejde
async function fileBoot(h) {
  if (!h) return fileStatus();
  FILE.mode = true;
  FILE.handle = h;
  window.__ppBoot = { db: null, noLocal: true };
  clearBrowserData();
  fileStatus();
  const go = async (ask) => {
    try {
      if (!(await permOk(h, ask))) return false;
      const d = await fileRead(h);
      if (d) fileUse(d);
      else {
        FILE.open = true;
        save();
      }
      $("fileGate") && $("fileGate").remove();
      return true;
    } catch (e) {
      $("fgMsg").innerHTML =
        `<div class="warnbox small">Filen kunne ikke åbnes: ${e.html ? e.message : esc(e.message) + ". Er den flyttet, så vælg den igen."}</div>`;
      return false;
    }
  };
  // uden et klik må browseren ikke give adgang; har man sagt "tillad altid", åbner den selv
  document.body.insertAdjacentHTML(
    "beforeend",
    `<div id="fileGate" class="file-gate"><div class="card">
      <div style="font-size:42px">🖥️</div><h2>Dine data ligger på computeren</h2>
      <p class="muted">Klassehjælper gemmer i filen <b>${esc(h.name)}</b>. Klik for at åbne den.</p>
      <button class="b fun big" id="fgOpen">🔓 Åbn mine data</button>
      <div id="fgMsg" style="margin-top:12px"></div>
      <div class="row center small" style="margin-top:12px;gap:12px"><a href="#" id="fgPick">📂 Vælg filen igen</a><a href="#" id="fgNew">Start uden filen</a></div>
    </div></div>`,
  );
  if (await go(false)) return;
  $("fgOpen").onclick = () => go(true);
  $("fgPick").onclick = (e) => {
    e.preventDefault();
    fileOpenExisting().then(() => FILE.open && $("fileGate") && $("fileGate").remove());
  };
  $("fgNew").onclick = async (e) => {
    e.preventDefault();
    try {
      await khIdb("readwrite", (s) => s.delete(handleKey()));
    } catch (err) {}
    FILE.mode = false;
    FILE.handle = null;
    window.__ppBoot = null;
    $("fileGate").remove();
    await idbBoot(); // gem i browserens database fremover
    fileStatus();
    toast(
      "Klassehjælper gemmer i browseren igen. Din fil på computeren er ikke rørt.",
      "info",
      5000,
    );
  };
}
(async () => {
  // vent, til alle Klassehjælpers dele er indlæst (opstarten bruger idblager.js)
  if (document.readyState === "loading") await new Promise((r) => document.addEventListener("DOMContentLoaded", r, { once: true }));
  let h = null;
  try {
    h = await khIdb("readonly", (s) => s.get(handleKey()));
  } catch (e) {}
  if (h) {
    window.__khIdbWait = false; // filen gælder
    fileBoot(h);
  } else {
    await idbBoot();
    fileStatus();
  }
  if (typeof guideMaybe === "function") setTimeout(() => guideMaybe(!!h), 300);
})();
// Én knap til at gemme: vælger selv den bedste måde i den browser, man bruger
$("btnFileCreate").onclick = async () => {
  $("mFile").open = false;
  if (FILE.mode) {
    clearTimeout(FILE.timer);
    await fileWrite();
    if (!FILE.err) toast(`💾 Gemt i “${esc(FILE.handle.name)}”.`);
  } else if (FS_OK) fileCreate();
  else {
    if (!(await downloadBackup())) return;
    toast(
      "⬇️ Dine data ligger nu som en fil i Overførsler. Flyt den gerne til Dokumenter. Åbn den med 📂 Åbn mine data.",
      "ok",
      7000,
    );
  }
};
$("btnFileOpen").onclick = () => {
  $("mFile").open = false;
  if (FS_OK) fileOpenExisting();
  else $("fileOpen").click();
};
$("btnFileBack").onclick = fileBackToBrowser;

/* ---------- påmindelse om at gemme en kopi ----------
   Ligger dataene kun i browseren (fx i Safari og Firefox), kan de forsvinde, hvis browserens
   data bliver ryddet. Derfor en venlig påmindelse: om fredagen, hvis der ikke er gemt i ugens løb,
   og ellers hvis det er mere end 7 dage siden. Højst én gang om dagen. */
function backupNag() {
  if (FILE.mode || !DB || !DB.classes) return;
  const has = DB.classes.some((c) => (c.students || []).length || (c.courses || []).length);
  if (!has || DB.nagDay === today()) return;
  // ikke de første dage – man er lige gået i gang
  if (DB.since && (Date.parse(today()) - Date.parse(DB.since)) / 864e5 < 3) return;
  const last = DB.lastBackup;
  const days = last ? Math.round((Date.parse(today()) - Date.parse(last)) / 864e5) : Infinity;
  const fri = new Date().getDay() === 5;
  if (!(days >= 7 || (fri && days >= 1))) return;
  DB.nagDay = today();
  save();
  const when = last ? (days === 1 ? "i går" : `for ${days} dage siden`) : "aldrig";
  toast(`💾 Dine data ligger kun i denne browser (sidst gemt: ${when}).`, "info", 15000, {
    label: FS_OK ? "Gem på computeren" : "Gem en kopi nu",
    fn: () => $("btnFileCreate").click(),
  });
}
setTimeout(backupNag, 4000);

