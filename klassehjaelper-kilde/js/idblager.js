
"use strict";
/* ================= BROWSERENS DATABASE (IndexedDB) =================
   Klassehjælper og Pladser gemmes sammen i browserens database i stedet for i localStorage.
   localStorage kan kun rumme ca. 5 MB, og billeder (skema, dukseplaner) fylder hurtigt.
   - Første gang flyttes dataene fra localStorage til databasen. De fjernes først fra localStorage,
     når de er læst tilbage og tjekket.
   - Et lille mærke i localStorage (IDB_MARK) fortæller ved næste start, at dataene ligger i databasen.
   - Virker databasen ikke (fx i et privat vindue i nogle browsere), bruges localStorage som før.
   - Vælger man "Gem på computeren" (en fil), gælder filen – som før. */
const DATA_DB = "klassehjaelper_data",
  PP_KEY = "pladsplan_web"; // Pladsplanlæggerens nøgle i localStorage (fra dens config.js)
const idbOk = () => {
  try {
    return typeof indexedDB !== "undefined" && !!indexedDB.open;
  } catch (e) {
    return false;
  }
};
function dataIdb(mode, fn) {
  return new Promise((res, rej) => {
    let r;
    try {
      r = indexedDB.open(DATA_DB, 1);
    } catch (e) {
      return rej(e);
    }
    r.onupgradeneeded = () => r.result.createObjectStore("d");
    r.onerror = () => rej(r.error);
    r.onblocked = () => rej(Error("Databasen er optaget i et andet vindue"));
    r.onsuccess = () => {
      const db = r.result;
      let tx;
      try {
        tx = db.transaction("d", mode);
      } catch (e) {
        db.close();
        return rej(e);
      }
      let rq;
      try {
        rq = fn(tx.objectStore("d"));
      } catch (e) {
        // en fejl midt i en læsning/skrivning skal altid ende som en afvist handling – ikke hænge
        try {
          tx.abort();
        } catch (e2) {}
        db.close();
        return rej(e);
      }
      tx.oncomplete = () => {
        db.close();
        res(rq && rq.result);
      };
      tx.onerror = tx.onabort = () => {
        db.close();
        rej(tx.error || Error("Kunne ikke gemme"));
      };
    };
  });
}
function idbGet() {
  return dataIdb("readonly", (s) => s.get(CFG.storeKey));
}
// Gem – men kun hvis ingen anden fane/vindue har gemt siden (revisionsnummer i samme transaktion).
// Ellers afvises skrivningen ("conflict"), så ingen ændringer overskrives i det stille.
function idbPut(rec) {
  return new Promise((res, rej) => {
    let r;
    try {
      r = indexedDB.open(DATA_DB, 1);
    } catch (e) {
      return rej(e);
    }
    r.onupgradeneeded = () => r.result.createObjectStore("d");
    r.onerror = () => rej(r.error);
    r.onblocked = () => rej(Error("Databasen er optaget i et andet vindue"));
    r.onsuccess = () => {
      const db = r.result;
      let conflict = false;
      try {
        const tx = db.transaction("d", "readwrite"),
          st = tx.objectStore("d");
        const g = st.get(CFG.storeKey);
        g.onsuccess = () => {
          const cur = g.result;
          if (cur && (cur.rev || 0) !== (IDBS.rev || 0)) {
            conflict = true;
            return tx.abort();
          }
          rec.rev = (IDBS.rev || 0) + 1;
          st.put(rec, CFG.storeKey);
        };
        tx.oncomplete = () => {
          db.close();
          IDBS.rev = rec.rev;
          res();
        };
        tx.onerror = tx.onabort = () => {
          db.close();
          if (conflict) {
            const e = Error("conflict");
            e.name = "KhConflict";
            rej(e);
          } else rej(tx.error || Error("Kunne ikke gemme"));
        };
      } catch (e) {
        db.close();
        rej(e);
      }
    };
  });
}
function idbDel() {
  return dataIdb("readwrite", (s) => s.delete(CFG.storeKey));
}
function idbRecord() {
  return { v: 1, app: KH_VERSION, at: Date.now(), kh: JSON.stringify(DB), pp: ppDump() };
}
// gem lidt efter sidste ændring (ikke ved hvert tastetryk)
// (2.52) selve skrivningen venter, til browseren har et ledigt øjeblik (højst 1 sekund), så den ikke forstyrrer, mens man skriver
function idbSaveSoon() {
  clearTimeout(IDBS.timer);
  IDBS.timer = setTimeout(() => {
    if (typeof requestIdleCallback === "function") requestIdleCallback(() => IDBS.timer && idbWrite(), { timeout: 1000 });
    else idbWrite();
  }, 300);
}
async function idbWrite() {
  clearTimeout(IDBS.timer);
  IDBS.timer = 0;
  if (!IDBS.on || window.__khIdbWait || window.__khWiped || FILE.mode || IDBS.conflict || IDBS.readonly) return;
  if (IDBS.busy) return (IDBS.again = true);
  const rec = idbRecord();
  // intet ændret siden sidst: intet at gemme (og revisionen tælles ikke op)
  if (rec.kh === IDBS.lastKh && rec.pp === IDBS.lastPp) {
    try {
      localStorage.removeItem(JOURNAL());
      localStorage.removeItem(JOURNAL() + "_at");
    } catch (e) {}
    return;
  }
  IDBS.busy = true;
  try {
    await idbPut(rec);
    IDBS.lastKh = rec.kh;
    IDBS.lastPp = rec.pp;
    IDBS.at = rec.at;
    // nødkopien slettes kun, hvis den ikke er nyere end det, der lige er gemt
    try {
      if (+(localStorage.getItem(JOURNAL() + "_at") || 0) <= rec.at) {
        localStorage.removeItem(JOURNAL());
        localStorage.removeItem(JOURNAL() + "_at");
      }
    } catch (e) {}
    if (IDBS.err) toast("✓ Dine data bliver gemt igen.", "ok");
    IDBS.err = false;
    IDBS.tries = 0;
    IDBS.failSince = 0;
    storeBanner(null);
  } catch (e) {
    if (e && e.name === "KhConflict") {
      // et andet vindue har gemt: stop, så intet overskrives – og sig det tydeligt
      IDBS.conflict = true;
      storeBanner("conflict");
    } else {
      IDBS.err = true;
      IDBS.tries = (IDBS.tries || 0) + 1;
      if (!IDBS.failSince) IDBS.failSince = Date.now();
      storeBanner(e && /quota/i.test(e.name + e.message) ? "full" : "fail");
      // prøv igen om 5 sekunder, ½ minut, 2 minutter og derefter hvert 2. minut (og ved næste ændring)
      const wait = [5000, 30000][IDBS.tries - 1] || 120000;
      setTimeout(() => IDBS.err && !IDBS.timer && idbWrite(), wait);
      // (2.52) lykkes det heller ikke efter flere forsøg, siges det tydeligt én gang – med en knap til en sikkerhedskopi
      if (IDBS.tries >= 3 && !IDBS.warned) {
        IDBS.warned = true;
        storeWarnLong();
      }
    }
  }
  IDBS.busy = false;
  if (IDBS.again) {
    IDBS.again = false;
    idbWrite();
  }
}
// fast linje øverst, så længe noget ikke er gemt (null = fjern den)
function storeBanner(kind) {
  let el = document.getElementById("storeBar");
  if (!kind) return el && el.remove();
  if (!el) {
    el = document.createElement("div");
    el.id = "storeBar";
    el.className = "warnbox persist-bar";
    el.setAttribute("role", "alert");
    document.body.appendChild(el);
  }
  const txt = {
    fail:
      "⚠️ Dine seneste ændringer er ikke gemt i browseren" +
      (IDBS.failSince ? ` (siden kl. ${new Date(IDBS.failSince).toTimeString().slice(0, 5)})` : "") +
      ". Klassehjælper prøver igen af sig selv.",
    full: "⚠️ Browseren har ikke mere plads, så dine seneste ændringer er ikke gemt.",
    conflict:
      "⚠️ Klassehjælper er blevet ændret i et andet vindue. Dine seneste ændringer her er ikke gemt – genindlæs for at se de nyeste data (gem evt. først en kopi af det, du ser).",
    ro: "👀 Klassehjælper er åben i et andet vindue. Her kan du se, men intet du ændrer, bliver gemt. Arbejd i det andet vindue – eller luk det og genindlæs dette.",
    read: "⚠️ Dine data kunne ikke hentes fra browseren, så intet bliver gemt lige nu. Genindlæs siden – eller åbn en sikkerhedskopi under 📁 Fil.",
  }[kind];
  el.innerHTML = `<span></span> <button class="b sm" data-sb="reload">↻ Genindlæs</button> <button class="b save soft sm" data-sb="copy">⬇️ Gem en kopi</button>`;
  el.firstChild.textContent = txt;
  el.onclick = (e) => {
    const b = e.target.closest("[data-sb]");
    if (!b) return;
    if (b.dataset.sb === "reload") location.reload();
    else downloadBackup();
  };
}
// Dialog, når gemningen har fejlet flere gange i træk (ca. 2½ minut): download en sikkerhedskopi nu
function storeWarnLong() {
  if (typeof openModal !== "function") return;
  const since = IDBS.failSince ? new Date(IDBS.failSince).toTimeString().slice(0, 5) : "";
  const m = openModal(
    `<h3 style="margin-top:0">⚠️ Dine ændringer bliver ikke gemt</h3>
    <p>Klassehjælper har prøvet at gemme flere gange${since ? ` siden kl. ${since}` : ""}, men browseren tager ikke imod dataene. Det, du har lavet, ligger stadig her i vinduet.</p>
    <p><b>Hent en sikkerhedskopi nu</b>, så intet går tabt. Klassehjælper bliver ved med at prøve at gemme af sig selv.</p>
    <div class="row"><button class="b ghost" data-x="0">Luk</button><button class="b primary" data-sw="copy">⬇️ Hent en sikkerhedskopi</button></div>`,
  );
  const b = m && m.querySelector('[data-sw="copy"]');
  if (b)
    b.onclick = () => {
      closeModal();
      downloadBackup();
    };
}
// gem med det samme, når vinduet skjules eller lukkes. Databasen når ikke altid at blive færdig,
// når siden lukker, så ændringer, der ikke er gemt endnu, lægges også i en nødkopi i localStorage
// (den skrives med det samme). Ved næste start bruges nødkopien, hvis den er nyere, og slettes.
const JOURNAL = () => CFG.storeKey + "_nød";
// Store billeder (skema, dukseplan) kommer ikke med i nødkopien – de hentes fra databasen igen.
const KEEP = "\u0000keep";
function journalRecord() {
  const r = idbRecord();
  const kh = safeParse(r.kh);
  (kh.classes || []).forEach((c) => {
    if (c.skema && typeof c.skema.data === "string" && c.skema.data.length > 100000) c.skema.data = KEEP;
    if (c.duk && typeof c.duk.img === "string" && c.duk.img.length > 100000) c.duk.img = KEEP;
  });
  r.kh = JSON.stringify(kh);
  return r;
}
function idbFlush() {
  if (!IDBS.on || window.__khIdbWait || window.__khWiped || FILE.mode || IDBS.conflict || IDBS.readonly) return;
  if (!IDBS.timer && !IDBS.busy && !IDBS.err) return; // også når databasen sidst fejlede
  if (JSON.stringify(DB) === IDBS.lastKh && ppDump() === IDBS.lastPp) return;
  try {
    const r = journalRecord();
    localStorage.setItem(JOURNAL(), JSON.stringify(r));
    localStorage.setItem(JOURNAL() + "_at", String(r.at));
  } catch (e) {}
  if (IDBS.timer) idbWrite();
}
function journalTake(rec) {
  let j = null;
  try {
    j = safeParse(localStorage.getItem(JOURNAL()));
    localStorage.removeItem(JOURNAL());
    localStorage.removeItem(JOURNAL() + "_at");
  } catch (e) {}
  if (!(j && j.kh && (!rec || (j.at || 0) > (rec.at || 0)))) return rec;
  // billeder, der blev udeladt, hentes fra det, der ligger i databasen
  try {
    const kh = safeParse(j.kh),
      old = rec && rec.kh ? safeParse(rec.kh) : { classes: [] };
    (kh.classes || []).forEach((c) => {
      const o = (old.classes || []).find((x) => x.id === c.id) || {};
      if (c.skema && c.skema.data === KEEP) c.skema.data = (o.skema && o.skema.data) || null;
      if (c.duk && c.duk.img === KEEP) c.duk.img = (o.duk && o.duk.img) || null;
    });
    j.kh = JSON.stringify(kh);
  } catch (e) {}
  return j;
}
document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && idbFlush());
addEventListener("pagehide", idbFlush);

// Første gang: flyt dataene fra localStorage til databasen
async function idbMigrate() {
  let pp = null;
  try {
    pp = localStorage.getItem(PP_KEY);
  } catch (e) {}
  const rec = idbRecord();
  if (pp && !rec.pp) rec.pp = pp;
  await idbPut(rec);
  const back = await idbGet();
  if (!back || back.kh !== rec.kh) throw Error("Kontrollen af de flyttede data fejlede");
  IDBS.on = true;
  // Pladser gemmer nu gennem Klassehjælper
  window.__ppBoot = { db: rec.pp || null, noLocal: true };
  if (!ppWin) ppCache = rec.pp || null;
  try {
    localStorage.setItem(IDB_MARK, "1");
    localStorage.removeItem(CFG.storeKey);
    localStorage.removeItem(PP_KEY);
  } catch (e) {}
}
// Ved start: hent dataene fra databasen (eller flyt dem dertil første gang)
async function idbBoot() {
  const wait = !!window.__khIdbWait;
  if (!idbOk()) {
    if (wait) {
      window.__khIdbWait = false;
      toast("Browseren kan ikke åbne sin database, så dine data kunne ikke hentes. Åbn en sikkerhedskopi under 📁 Fil.", "warn", 10000);
    }
    return;
  }
  if (!wait) {
    // første gang (eller efter "Gem i browseren igen"): flyt fra localStorage
    try {
      await idbMigrate();
    } catch (e) {
      IDBS.on = false; // localStorage bruges som før
    }
    return;
  }
  const gate = document.createElement("div");
  gate.id = "idbGate";
  gate.className = "file-gate soft";
  gate.innerHTML = `<div class="card"><div style="font-size:36px">📚</div><h2>Henter dine data …</h2></div>`;
  const gt = setTimeout(() => document.body.appendChild(gate), 250);
  let rec = null,
    err = null;
  try {
    rec = await idbGet();
  } catch (e) {
    err = e;
  }
  IDBS.rev = (!err && rec && rec.rev) || 0;
  if (!err && rec) (IDBS.lastKh = rec.kh), (IDBS.lastPp = rec.pp || null);
  const fromJournal = journalTake(err ? null : rec);
  const useJournal = fromJournal !== rec;
  rec = fromJournal;
  clearTimeout(gt);
  gate.remove();
  window.__khIdbWait = false;
  IDBS.on = !err;
  if (rec && rec.kh) {
    let parsed = null;
    try {
      parsed = safeParse(rec.kh);
    } catch (e) {}
    const mig = migrateDB(parsed);
    if (mig === "newer") {
      // nyere data end denne app: vis intet og gem intet, så de nyere data ikke overskrives
      window.__khIdbWait = true;
      window.__khNewer = true;
      newerBanner();
      return;
    }
    if (mig === "migrated")
      // kopi af dataene fra før opgraderingen (slettes efter 30 dage)
      dataIdb("readwrite", (s) => s.put({ at: Date.now(), kh: rec.kh, pp: rec.pp || null }, CFG.storeKey + "_opgradering")).catch(() => {});
    DB = parsed;
    fileNormalize();
    window.__ppBoot = { db: rec.pp || null, noLocal: true };
    if (useJournal) {
      IDBS.on = true;
      idbSaveSoon(); // nødkopien var nyere – gem den i databasen
    }
  } else {
    window.__ppBoot = { db: null, noLocal: true };
    if (err) {
      window.__khIdbWait = true; // overskriv ikke noget, vi ikke kunne læse
      storeBanner("read");
    } else toast("Dine data blev ikke fundet i browseren (måske er browserens data ryddet). Åbn en sikkerhedskopi under 📁 Fil.", "warn", 12000);
  }
  renderClassSel();
  renderNames();
  renderAll();
  if (typeof privacyCleanup === "function") privacyCleanup();
  if (typeof fileStatus === "function") fileStatus();
}
// Hvor meget fylder dataene? (vises på privatlivssiden)
async function storageInfo() {
  let used = 0;
  try {
    used = new Blob([JSON.stringify(idbRecord())]).size;
  } catch (e) {}
  let quota = 0;
  try {
    const est = await navigator.storage.estimate();
    quota = est.quota || 0;
  } catch (e) {}
  return { used, quota, where: FILE.mode ? "fil" : IDBS.on ? "idb" : "ls" };
}
const mb = (n) => (n / 1048576).toLocaleString("da-DK", { maximumFractionDigits: n < 1048576 ? 2 : 1 }) + " MB";
// Bed browseren om ikke at rydde dataene af sig selv, når der mangler plads på computeren
try {
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
} catch (e) {}

// fast besked, når dataene er fra en nyere Klassehjælper (de åbnes ikke, og intet gemmes)
function newerBanner() {
  if (document.getElementById("newerBar")) return;
  const d = document.createElement("div");
  d.id = "newerBar";
  d.className = "warnbox persist-bar";
  d.setAttribute("role", "alert");
  d.textContent = "⚠️ " + NEWER_MSG + " Indtil da gemmes intet.";
  document.body.appendChild(d);
}
if (window.__khNewer) setTimeout(newerBanner, 0);
// kopien fra før en opgradering slettes efter 30 dage
setTimeout(async () => {
  try {
    if (!idbOk()) return;
    const k = CFG.storeKey + "_opgradering";
    const r = await dataIdb("readonly", (s) => s.get(k));
    if (r && Date.now() - r.at > 30 * 864e5) await dataIdb("readwrite", (s) => s.delete(k));
  } catch (e) {}
}, 5000);

/* ---------- flere vinduer ----------
   Kun ét vindue gemmer ad gangen (Web Locks). Er Klassehjælper allerede åben i et andet vindue eller
   en anden fane i samme browser, kan man se her, men intet gemmes – og det står tydeligt. Lukkes det
   første vindue, kan dette vindue overtage efter en genindlæsning.
   Revisionsnummeret i idbPut er en ekstra sikring, hvis browseren ikke har Web Locks. */
try {
  if (navigator.locks && navigator.locks.request) {
    const name = "klassehjaelper-" + CFG.storeKey;
    navigator.locks
      .request(name, { ifAvailable: true }, (lock) => {
        if (lock) return new Promise(() => {}); // holdes, så længe vinduet er åbent
        IDBS.readonly = true;
        storeBanner("ro");
        // vent på, at det andet vindue lukkes
        navigator.locks
          .request(name, () => {
            const el = document.getElementById("storeBar");
            if (el)
              el.firstChild.textContent =
                "✓ Det andet vindue er lukket. Tryk ↻ Genindlæs for at arbejde videre her. (Det, du har ændret i dette vindue, er ikke gemt – gem evt. en kopi først.)";
            return new Promise(() => {});
          })
          .catch(() => {});
      })
      .catch(() => {});
  }
} catch (e) {}

