
"use strict";
/* ================= KLASSEHJÆLPER SOM APP =================
   Fra GitHub-siden (https) kan Klassehjælper installeres som en app på computeren (Edge/Chrome):
   den får sit eget vindue og ikon og virker uden internet. Fra en hentet fil (file://) kan det ikke
   lade sig gøre – der vises i stedet en vejledning. */
const APP_URL = "https://luketheduke94.github.io/Pladsplan/kh/";
const IS_WEB = location.protocol === "https:" || location.hostname === "localhost";
const IS_APP = (() => {
  try {
    return matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: window-controls-overlay)").matches || navigator.standalone === true;
  } catch (e) {
    return false;
  }
})();
let installPrompt = null;
if (IS_WEB) {
  const l = document.createElement("link");
  l.rel = "manifest";
  l.href = "manifest.webmanifest";
  document.head.appendChild(l);
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installPrompt = e;
    appBtn();
  });
  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    appBtn();
    toast("📲 Klassehjælper er installeret som app. Du finder den i startmenuen og på skrivebordet.", "ok", 6000);
  });
}
// knappen i menuen vises kun, når browseren tilbyder at installere
function appBtn() {
  const b = $("btnInstall");
  if (b) b.hidden = !installPrompt || IS_APP;
}
async function appInstall() {
  if (installPrompt) {
    installPrompt.prompt();
    const r = await installPrompt.userChoice.catch(() => null);
    installPrompt = null;
    appBtn();
    if (r && r.outcome === "accepted") return;
    return;
  }
  appHelp();
}
function appHelp() {
  const m = openModal(
    `<h2 style="margin-top:0">📲 Klassehjælper som app</h2>
    ${
      IS_APP
        ? `<p>Du bruger allerede Klassehjælper som app. 🎉</p>`
        : IS_WEB
          ? `<p>Klik på <b>⊕ Installér</b> (eller ikonet med en lille skærm) i højre side af adresselinjen i Edge – eller vælg <b>⋯ → Apps → Installér Klassehjælper</b>.</p>`
          : `<p>Klassehjælper kan installeres som en app med sit eget ikon og vindue. Det virker ikke fra en hentet fil, men fra Klassehjælpers side:</p>
            <ol><li>Åbn <a href="${APP_URL}" target="_blank" rel="noopener">${APP_URL.replace("https://", "")}</a> i Edge eller Chrome.</li>
            <li>Klik <b>Åbn i browseren</b>, og vælg så <b>⊕ Installér</b> i adresselinjen (eller <b>⋯ → Apps → Installér</b>).</li></ol>`
    }
    <div class="priv-box small"><b>Godt at vide:</b> appen virker uden internet og opdaterer sig selv. Dine data gemmes i appen på din egen computer – <b>ikke</b> de samme som i den hentede fil. Flyt dem med <b>📁 Fil → Gem mine data</b> her og <b>📁 Fil → Åbn mine data</b> i appen.</div>
    <div class="row" style="justify-content:flex-end;margin-top:12px">${installPrompt ? `<button class="b save" data-x="inst">📲 Installér nu</button>` : ""}<button class="b primary" data-x="0">OK</button></div>`,
  );
  m.onclick = (e) => {
    const b = e.target.closest("[data-x]");
    if (!b) return;
    closeModal();
    if (b.dataset.x === "inst") appInstall();
  };
}
if ($("btnInstall")) $("btnInstall").onclick = appInstall;
appBtn();
// fra startsidens "Installér som app" uden en installér-knap i browseren: vis vejledningen
if (/[?&]installer=1/.test(location.search))
  setTimeout(() => {
    if (!document.getElementById("modal").classList.contains("on")) appHelp();
  }, 1500);

/* ---------- tilgængelighed: knapper med kun et ikon får et navn til skærmlæsere ---------- */
// Navnet tages fra knappens title (fx "Vis stort på tavlen"). Kører, når siden ændrer sig.
function a11yLabels(root = document) {
  root.querySelectorAll("button:not([aria-label]), a.icon-btn:not([aria-label]), [role=button]:not([aria-label])").forEach((b) => {
    const t = (b.getAttribute("title") || "").replace(/\s*\([^)]*\)\s*$/, "").trim();
    if (!t) return;
    // har knappen ingen bogstaver (kun ikon, pil eller tal), bruges title som navn
    if (!/\p{L}{2,}/u.test(b.textContent)) b.setAttribute("aria-label", t);
  });
}
let a11yT = 0;
new MutationObserver(() => {
  clearTimeout(a11yT);
  a11yT = setTimeout(() => a11yLabels(), 150);
}).observe(document.body, { childList: true, subtree: true });
a11yLabels();

