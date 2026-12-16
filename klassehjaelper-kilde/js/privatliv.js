
"use strict";
/* ================= PRIVATLIV =================
   - Kort besked om privatliv (startguiden, fritekstfelter og siden "🔒 Privatliv" under ⚙️ Indstillinger)
   - Automatisk oprydning: fravær og vikarbeskeder efter 14 dage, dagens historik efter 60 dage
   - "🧹 Afslut skoleåret" (historik for én klasse) og "Slet alle mine data" */

const PRIV_SHORT =
  "Brug kun fornavne, og skriv ikke diagnoser, helbred, familieforhold eller andre fortrolige oplysninger. Klassehjælper er ikke en elevjournal.";
// Samme korte forklaring alle steder (startguide, hjælp og privatlivssiden)
const PRIV_NET =
  "Klassens elevoplysninger (navne, fravær, grupper og historik) gemmes kun på din computer og sendes ikke til nogen. Nogle moduler henter dog nyheder, vejr og versionsoplysninger udefra – det afslører din computers IP-adresse og, for vejret, den by du søger på, men aldrig elevoplysninger.";
const PRIV_NOTE = `<p class="priv-note small">🔒 ${PRIV_SHORT}</p>`;
const KEEP_SHORT = 14; // fravær og vikarbeskeder
const KEEP_LONG = 60; // hvem tog ordet, dagens program, dukse-vikarer, tællinger af roller

const ageDays = (k) => Math.round((keyDate(today()) - keyDate(k)) / 864e5);
// Rydder gammel historik i alle klasser. Køres ved opstart (højst én gang om dagen).
function privacyCleanup(force) {
  if (!force && DB.cleaned === today()) return 0;
  let n = 0;
  (DB.classes || []).forEach((c) => {
    Object.keys(c.days || {}).forEach((k) => {
      const a = ageDays(k);
      if (!(a > 0)) return;
      const D = c.days[k];
      if (a > KEEP_LONG) {
        delete c.days[k];
        n++;
        return;
      }
      if (a > KEEP_SHORT) {
        if ((D.absent && D.absent.length) || D.vikar) n++;
        D.absent = [];
        delete D.vikar;
      }
    });
    const duk = c.duk;
    if (duk && duk.sub)
      Object.keys(duk.sub).forEach((k) => {
        if (/^\d{4}-\d\d-\d\d$/.test(k) && ageDays(k) > KEEP_LONG) {
          delete duk.sub[k];
          n++;
        }
      });
    const G = c.groups;
    // grupperoller tælles pr. dag og slettes efter 60 dage
    if (G && G.roleDays)
      Object.keys(G.roleDays).forEach((d) => {
        if (/^\d{4}-\d\d-\d\d$/.test(d) && ageDays(d) > KEEP_LONG) {
          delete G.roleDays[d];
          n++;
        }
      });
    if (G && G.roleSeen)
      Object.keys(G.roleSeen).forEach((k) => {
        const d = k.slice(0, 10);
        if (/^\d{4}-\d\d-\d\d$/.test(d) && ageDays(d) > KEEP_LONG) delete G.roleSeen[k];
      });
    // årshjulet (2.53): begivenheder, der sluttede for over 30 dage siden
    if (Array.isArray(c.events)) c.events = c.events.filter((x) => !(x && ageDays(x.e || x.d) > 30));
  });
  DB.cleaned = today();
  save();
  return n;
}
// Slut på skoleåret: al historik for klassen fjernes (elever, forløb, grupper og pladsplan bliver)
async function endSchoolYear() {
  const c = cls();
  if (
    !(await confirmBox(
      `<b>Afslut skoleåret for ${esc(c.name)}?</b><br>Al historik slettes: fravær, hvem der har haft ordet, dagens programmer, vikarbeskeder, dukse-vikarer og grupperoller.<br>Elever, forløb, grupper og pladsplanen bliver. Det kan fortrydes med ↶ Fortryd, indtil du lukker Klassehjælper.`,
      "🧹 Slet historikken",
    ))
  )
    return;
  checkpoint();
  c.days = {};
  if (c.groups) {
    c.groups.roleDays = {};
    delete c.groups.roleLog;
    c.groups.roleSeen = {};
    c.groups.hist = {};
  }
  if (c.duk) c.duk.sub = {};
  save();
  renderAll();
  toast(`Historikken for ${esc(c.name)} er slettet 🧹`);
}
// Alt slettes fra denne browser (og forbindelsen til en fil glemmes – selve filen bliver liggende)
function deleteAllModal() {
  const m = openModal(
    `<h2 style="margin-top:0">🗑 Slet alle mine data</h2>
    <p>Alle klasser, elever, pladsplaner, grupper, forløb og indstillinger slettes fra Klassehjælper i denne browser. <b>Det kan ikke fortrydes.</b></p>
    <p class="small muted">Har du gemt en kopi (📁 Fil → Gem mine data) eller arbejder du i en fil på computeren, bliver den fil liggende – den skal du selv slette, hvis du vil.</p>
    <label class="field"><span>Skriv <b>SLET</b> for at bekræfte</span><input id="delAllTxt" autocomplete="off"></label>
    <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="b ghost" data-x="0">Annullér</button><button class="b danger" data-x="1">🗑 Slet alt</button></div>`,
  );
  m.onclick = async (e) => {
    const b = e.target.closest("[data-x]");
    if (!b) return;
    if (b.dataset.x === "0") return closeModal();
    if ($("delAllTxt").value.trim().toUpperCase() !== "SLET") return toast("Skriv SLET for at bekræfte.", "warn");
    try {
      if (typeof khIdb === "function") await khIdb("readwrite", (s) => s.delete(handleKey()));
    } catch (e) {}
    try {
      [CFG.storeKey, IDB_MARK, PP_KEY, CFG.storeKey + "_nød", "kh_theme", "pp_q3d", "pp_anim", "pp_big3d"].forEach((k) => localStorage.removeItem(k));
      try {
        indexedDB.deleteDatabase(DATA_DB);
        indexedDB.deleteDatabase("kh_media"); // video- og lydfiler (2.57)
      } catch (e) {}
    } catch (e) {}
    window.__khWiped = true; // intet må gemmes igen, før siden er genindlæst
    closeModal();
    location.reload();
  };
}
// Siden "🔒 Privatliv"
function privacyModal() {
  const fileMode = typeof FILE !== "undefined" && FILE.mode;
  const m = openModal(
    `<h2 style="margin-top:0">🔒 Privatliv og dine data</h2>
    <div class="priv">
      <h3>Hvor gemmes dine data?</h3>
      <p>${
        fileMode
          ? "Dine data gemmes i <b>en fil på din computer</b> (se 📁 Fil). Intet gemmes i browseren."
          : `Dine data gemmes <b>i din browser på denne computer</b> (${IDBS.on ? "browserens database, IndexedDB" : "localStorage"}). Klassens elevoplysninger sendes ikke til nogen server.`
      }</p>
      <p>Lokalt betyder ikke krypteret: alle, der kan bruge samme computer og browserprofil, kan se dataene. Brug derfor din egen computerkonto med adgangskode, lås skærmen, når du går fra den, og slå gerne diskkryptering til (BitLocker på Windows, FileVault på Mac – spørg skolens IT, hvis du er i tvivl).</p>
      <p class="small muted" id="privSize">Beregner, hvor meget dine data fylder …</p>
      <h3>Hvad må du skrive?</h3>
      <p>${PRIV_SHORT} Brug ikke fravær her som skolens officielle fraværsregistrering.</p>
      <h3>Kopier og filer</h3>
      <p>En kopi (📁 Fil → Gem mine data) og filen ved "Gem på computeren" indeholder personoplysninger: elevernes navne, fravær, grupper og historik. Opbevar dem sikkert – fx på din egen computer eller skolens godkendte drev – og <b>ikke</b> i fællesmapper, en privat skytjeneste eller på en USB-nøgle, der kan blive væk. Send dem ikke med mail, og slet dem, når du ikke skal bruge dem længere. En sikkerhedskopi kan få en kode, når du downloader den – så kan den ikke åbnes uden koden (krypteret med AES-256). Glemmer du koden, kan kopien ikke åbnes.</p>
      <h3>Forbindelser til internettet</h3>
      <p>Klassehjælper virker uden internet. Nogle få moduler henter noget udefra. <b>Ingen af dem sender klassens elevoplysninger</b>, men den tjeneste, der svarer, kan som altid på internettet se din computers IP-adresse:</p>
      <ul>
        <li>🌤️ <b>Vejr</b>: Open-Meteo – får den by, du søger på</li>
        <li>📰 <b>Nyheder</b>: DR/BBC – hentet fra Klassehjælpers egen GitHub-side (raw.githubusercontent.com), ikke gennem fremmede mellemled</li>
        <li>🗺️ <b>Forløb</b>: et offentligt Google Docs-link, hvis du selv indsætter et</li>
        <li>🆕 <b>Opdateringer</b>: tjek af nyeste version på GitHub (luketheduke94.github.io)</li>
        <li>🗓️ <b>Skema</b>: skolens skemabilleder hentes fra thlang.dk, hvis du vælger et af dem (ferieplanen åbner som et link)</li>
        <li>🔗 Links, du selv klikker på (fx YouTube), åbner i et nyt vindue</li>
      </ul>
      <p class="small muted">Startsiden, hvor man henter Klassehjælper, tæller, hvor mange gange der er trykket "Hent" (kun et tal – ingen navne eller oplysninger om, hvem der har trykket). Selve Klassehjælper tæller intet.</p>
      <p class="small muted">Slå et modul fra under ⚙️ Indstillinger, hvis du ikke vil bruge det.</p>
      <h3>Automatisk oprydning</h3>
      <p>Fravær og vikarbeskeder slettes efter <b>${KEEP_SHORT} dage</b>. Hvem der har haft ordet, dagens programmer, grupperoller og dukse-vikarer slettes efter <b>${KEEP_LONG} dage</b>. Hvem der har været i gruppe eller makkerpar sammen (bruges til at lave nye grupper) slettes, når du afslutter skoleåret. Fejlloggen (⚙️ → 🐞 Fejllog) rummer kun tekniske fejlbeskeder og slettes efter 14 dage.</p>
      <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px">
        <button class="b soft" data-pv="clean">🧽 Ryd op nu</button>
        <button class="b soft" data-pv="year">🧹 Afslut skoleåret for ${esc(cls().name)}</button>
        <span class="sp"></span>
        <button class="b danger soft" data-pv="all">🗑 Slet alle mine data</button>
      </div>
      <p class="small muted" style="margin-top:12px">Skolen skal selv vurdere og godkende brugen af værktøjet efter sine egne retningslinjer for persondata.</p>
    </div>
    <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="b primary" data-pv="close">Luk</button></div>`,
    "wide",
  );
  if (typeof storageInfo === "function")
    storageInfo().then((x) => {
      const el = $("privSize");
      if (!el) return;
      el.textContent =
        `Dine data fylder ca. ${mb(x.used)}` +
        (x.where === "idb" && x.quota ? ` – browseren har plads til ca. ${mb(x.quota)}.` : x.where === "ls" ? " – browserens almindelige lager (localStorage) har plads til ca. 5 MB." : ".");
    });
  m.onclick = (e) => {
    const b = e.target.closest("[data-pv]");
    if (!b) return;
    const a = b.dataset.pv;
    if (a === "close") return closeModal();
    if (a === "clean") {
      const n = privacyCleanup(true);
      return toast(n ? `Ryddet op: ${n} gamle registreringer er slettet.` : "Der var ikke noget gammelt at rydde op i.", "info");
    }
    if (a === "year") {
      closeModal();
      return endSchoolYear();
    }
    if (a === "all") return deleteAllModal();
  };
}
// oprydning ved opstart og igen, hvis Klassehjælper står åben hen over midnat
setTimeout(() => privacyCleanup(), 1500);
setInterval(() => privacyCleanup(), 60 * 60 * 1000);

// knapper uden inline-kode (CSP): data-act="privacy"
document.addEventListener("click", (e) => {
  if (e.target.closest('[data-act="privacy"]')) privacyModal();
});

