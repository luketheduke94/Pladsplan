
"use strict";
/* Start programmet */
renderClassSel();
renderNames();
showTab("timen");
$("khVer").textContent = KH_VERSION;
$("btnWhatsNew").onclick = showWhatsNew;
// Ny version siden sidst: sig det én gang
if (DB.seenVer !== KH_VERSION)
  setTimeout(() => {
    toast(
      `✨ Klassehjælper er opdateret til version ${KH_VERSION}. <a href="#" id="wnToast">Se hvad er nyt</a>`,
      "info",
      9000,
    );
    const a = $("wnToast");
    if (a)
      a.onclick = (e) => {
        e.preventDefault();
        showWhatsNew();
      };
    DB.seenVer = KH_VERSION;
    save();
  }, 1200);

// Ny version? Den fælles udgave tjekker én gang om dagen, om der ligger en nyere på GitHub.
// Der hentes kun et versionsnummer – ingen data sendes.
(function updateCheck() {
  const home = CFG.updateUrl;
  if (!home || !/^https:\/\//.test(home)) return;
  if (location.href.startsWith(home)) return; // man bruger allerede den nyeste på linket
  if (DB.verCheck === today()) return;
  fetch(home + "version.json", { cache: "no-store" })
    .then((r) => r.json())
    .then((v) => {
      DB.verCheck = today();
      save();
      if (!v || !verNewer(v.version, KH_VERSION)) return;
      toast(
        `✨ Klassehjælper ${esc(String(v.version))} er klar (du har ${KH_VERSION}). <a href="${safeUrl(home + "klassehjaelper.html")}" target="_blank" rel="noopener">Download den nye fil</a> og brug den i stedet for den gamle – dine data følger med.`,
        "info",
        15000,
      );
    })
    .catch(() => {});
})();

