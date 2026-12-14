
// Lyst eller mørkt tema. Sættes her, før siden tegnes, så der ikke blinker en forkert farve.
// Valget gælder denne browser (Lyst / Mørkt / Følg computeren). Lyst er standard.
(function () {
  const KEY = "kh_theme";
  const mq = window.matchMedia ? matchMedia("(prefers-color-scheme: dark)") : null;
  const get = () => {
    try {
      return localStorage.getItem(KEY) || "light";
    } catch (e) {
      return "light";
    }
  };
  const apply = () => {
    const mode = get();
    const dark = mode === "dark" || (mode === "auto" && mq && mq.matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    // Pladser ligger i sin egen ramme og skal have samme tema
    // (Pladser kører i en lukket iframe – temaet sendes gennem broen)
    try {
      if (typeof ppWin !== "undefined" && ppWin && ppWin.PP.setDark) ppWin.PP.setDark(dark).catch(() => {});
    } catch (e) {}
  };
  window.themeMode = get;
  window.themeApply = apply;
  window.themeSet = (mode) => {
    try {
      localStorage.setItem(KEY, mode);
    } catch (e) {}
    apply();
  };
  if (mq && mq.addEventListener) mq.addEventListener("change", apply);
  apply();
})();

