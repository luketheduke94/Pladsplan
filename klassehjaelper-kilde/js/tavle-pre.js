
"use strict";
/* Tavlevinduet (js/tavlevindue.js) viser tavlen i et ekstra vindue på smartboardet.
   Klassehjælpers knapper virker via lyttere på "document". De noteres her, før noget andet
   indlæses, så de samme lyttere kan sættes på tavlevinduet, når det åbnes. */
window.__docListeners = [];
(() => {
  const orig = document.addEventListener.bind(document);
  document.addEventListener = (t, fn, o) => {
    window.__docListeners.push([t, fn, o]);
    return orig(t, fn, o);
  };
})();

