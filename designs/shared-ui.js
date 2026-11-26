// Små hjælpere, som begge designforslag bruger. Indlæses efter app.js.
(function () {
  // Knapper med data-go="<fane>" skifter fane, fx "Næste: Lokale".
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-go]");
    if (!b) return;
    e.preventDefault();
    showTab(b.dataset.go);
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  // Viser "klasse · lokale" i et element med id="ctxLabel", hvis designet har et.
  const label = document.getElementById("ctxLabel");
  if (label) {
    const update = () => {
      const cls = C.className || "Uden navn";
      label.innerHTML = `<b>${esc(cls)}</b><span>${esc(roomName() || "")}</span>`;
    };
    const orig = renderClassSel;
    renderClassSel = function () {
      orig();
      update();
    };
    document.getElementById("className").addEventListener("input", update);
    document.getElementById("roomName").addEventListener("input", update);
    update();
  }

  // Markerer de faner, man allerede har udfyldt (bruges af forslag B's trin-viser).
  const steps = document.querySelectorAll("#tabs [data-t]");
  const markDone = () => {
    const done = {
      elever: C.students.length > 0,
      lokale: geometry(C.layout).n > 0,
      regler: true,
      uger: !!(C.plan && C.plan.weeks && C.plan.weeks.length),
      vis: !!(C.plan && C.plan.weeks && C.plan.weeks.length),
    };
    steps.forEach((b) => b.classList.toggle("done", !!done[b.dataset.t]));
  };
  const origShow = showTab;
  showTab = function (t) {
    origShow(t);
    markDone();
    document.body.dataset.tab = t;
  };
  const origPersist = persist;
  persist = function () {
    origPersist();
    markDone();
  };
  document
    .querySelectorAll("#tabs button")
    .forEach((b) => (b.onclick = () => showTab(b.dataset.t)));
  markDone();
  document.body.dataset.tab = "elever";
})();
