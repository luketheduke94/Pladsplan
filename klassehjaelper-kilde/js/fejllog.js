
/* ---------- lokal fejllog (version 2.32) ----------
   Fejl, som ingen fanger (fx en knap, der ikke reagerer), noteres her i browseren, så læreren
   kan kopiere dem og sende dem videre ved en fejlmelding. Intet sendes nogen steder hen.
   Kun teknisk tekst: fejlbesked, sted i koden, version, browser og fane. Højst 30 fejl, slettes efter 14 dage.
   Indlæses lige efter config.js, så fejl i alle andre scripts bliver fanget. */
const ERRLOG_KEY = "kh_fejllog";
const ERRLOG_MAX = 30;
const ERRLOG_DAYS = 14;
let errShown = false;

function errLogRead() {
  try {
    const a = JSON.parse(localStorage.getItem(ERRLOG_KEY) || "[]");
    if (!Array.isArray(a)) return [];
    const cut = Date.now() - ERRLOG_DAYS * 864e5;
    return a.filter((x) => x && typeof x.m === "string" && Date.parse(x.at) > cut);
  } catch (e) {
    return [];
  }
}
// where: kort beskrivelse af stedet (fx "Pladser"). err: Error, tekst eller hændelse.
function khLog(err, where = "") {
  try {
    const m = String((err && (err.message || err.reason || err)) || "ukendt fejl").slice(0, 300);
    const s = String((err && err.stack) || "")
      .split("\n")
      .slice(0, 6)
      .join("\n")
      .replace(/(file|https?):\/\/[^\s)]*\//g, "") // ingen stier fra lærerens computer
      .slice(0, 700);
    const a = errLogRead();
    const last = a[a.length - 1];
    if (last && last.m === m && last.w === where) {
      last.n = (last.n || 1) + 1;
      last.at = new Date().toISOString();
    } else
      a.push({
        at: new Date().toISOString(),
        m,
        s,
        w: String(where).slice(0, 40),
        v: typeof KH_VERSION === "string" ? KH_VERSION : "",
        tab: typeof curTab === "string" ? curTab : "",
      });
    localStorage.setItem(ERRLOG_KEY, JSON.stringify(a.slice(-ERRLOG_MAX)));
  } catch (e) {}
  // én diskret besked pr. gang Klassehjælper er åben
  if (!errShown && typeof toast === "function" && document.readyState !== "loading") {
    errShown = true;
    try {
      toast("Der skete en fejl i Klassehjælper. Den er noteret under ⚙️ → 🐞 Fejllog.", "warn", 7000, {
        label: "Se fejlloggen",
        fn: () => errLogModal(),
      });
    } catch (e) {}
  }
}
window.addEventListener("error", (e) => {
  // fejl ved indlæsning af billeder o.l. har ingen error-objekt – dem springer vi over
  if (!e.error && !e.message) return;
  khLog(e.error || { message: e.message, stack: (e.filename || "") + ":" + e.lineno }, "");
});
window.addEventListener("unhandledrejection", (e) => {
  const r = e.reason;
  if (r && r.name === "AbortError") return; // fx en annulleret filvælger
  khLog(r || "afvist løfte", "async");
});

function errLogText() {
  const a = errLogRead();
  const head = `Klassehjælper ${typeof KH_VERSION === "string" ? KH_VERSION : ""} · ${navigator.userAgent}`;
  return (
    head +
    "\n\n" +
    a
      .map(
        (x) =>
          `[${x.at.replace("T", " ").slice(0, 19)}] ${x.w ? x.w + ": " : ""}${x.m}${x.n > 1 ? ` (×${x.n})` : ""} · fane: ${x.tab || "-"} · v${x.v}\n${x.s || ""}`,
      )
      .join("\n\n")
  );
}
function errLogModal() {
  const a = errLogRead();
  const m = openModal(
    `<h3 style="margin:0 0 8px">🐞 Fejllog</h3>
    <p class="small" style="margin:0 0 8px">Fejl, som Klassehjælper ikke selv kunne klare. Loggen bliver kun her i browseren – intet sendes. Den rummer ingen elevdata, kun tekniske beskeder, og fejl slettes efter ${ERRLOG_DAYS} dage. Oplever du, at noget ikke virker, kan du kopiere loggen og sende den med din fejlmelding.</p>
    ${
      a.length
        ? `<pre id="errLogPre" class="small" style="max-height:44vh;overflow:auto;white-space:pre-wrap;background:var(--soft,#f6f4fd);padding:8px;border-radius:12px;margin:0 0 8px">${esc(errLogText())}</pre>`
        : `<p class="small muted" id="errLogPre" style="margin:0 0 8px">Ingen fejl er noteret. 👍</p>`
    }
    <div class="row" style="justify-content:flex-end;gap:8px;flex-wrap:wrap">
      ${a.length ? `<button class="b ghost" data-x="clear">🗑 Ryd loggen</button><button class="b soft" data-x="copy">📋 Kopiér</button>` : ""}
      <button class="b primary" data-x="close">Luk</button></div>`,
    "wide",
  );
  m.onclick = async (e) => {
    const b = e.target.closest("[data-x]");
    if (!b) return;
    const x = b.dataset.x;
    if (x === "close") return closeModal();
    if (x === "clear") {
      try {
        localStorage.removeItem(ERRLOG_KEY);
      } catch (er) {}
      closeModal();
      return toast("Fejlloggen er ryddet.");
    }
    if (x === "copy") {
      try {
        await navigator.clipboard.writeText(errLogText());
        toast("📋 Fejlloggen er kopieret.");
      } catch (er) {
        const r = document.createRange();
        r.selectNodeContents($("errLogPre"));
        const sel = getSelection();
        sel.removeAllRanges();
        sel.addRange(r);
        toast("Tryk Ctrl+C for at kopiere den markerede tekst.");
      }
    }
  };
}

