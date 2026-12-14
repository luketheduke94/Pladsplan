
"use strict";
/* ================= OPSTART, INDSTILLINGER OG EKSEMPELKLASSE =================
   - Indstillinger: vælg hvilke faner og moduler der vises (huskes)
   - Eksempelklasse: fylder værktøjet med en opdigtet klasse med ét klik
   - Startguide: tre trin første gang – klasse → elever → moduler */

// Faner, der kan skjules (I timen og Elever er der altid)
const TAB_INFO = {
  pladser: { i: "🪑", n: "Pladser", d: "Pladsplaner uge for uge" },
  grupper: { i: "👥", n: "Grupper", d: "Faste grupper og makkere" },
  forloeb: { i: "🗺️", n: "Forløb", d: "Årsplaner og forløbsplaner" },
};
const tabsOff = () => (DB.tabsOff = Array.isArray(DB.tabsOff) ? DB.tabsOff : []);
function applyTabs() {
  document.querySelectorAll("#tabs button[data-t]").forEach((b) => {
    b.hidden = tabsOff().includes(b.dataset.t);
  });
  if (tabsOff().includes(curTab)) showTab("timen");
}

/* ---------- indstillinger ---------- */
function settingsModal() {
  const D = dashCfg();
  const on = (t) => D.mods.some((m) => m.t === t && !m.off);
  const m = openModal(
    `<h2 style="margin-top:0">⚙️ Indstillinger</h2>
    <h3 class="set-h">Tema</h3>
    <div class="seg" id="setTheme">${[
      ["light", "☀️ Lyst"],
      ["dark", "🌙 Mørkt"],
      ["auto", "💻 Følg computeren"],
    ]
      .map(([k, n]) => `<button data-theme="${k}" class="${themeMode() === k ? "on" : ""}">${n}</button>`)
      .join("")}</div>
    <div class="row" style="margin-top:8px"><button class="b fun" data-set="fx">✨ Lyd, udseende og sjov</button><span class="small muted">Timerlyd, stille time, årstid på tavlen, klassens ikon, velkomstskærm, lykkehjul, konfetti …</span></div>
    <h3 class="set-h">Faner i menuen</h3>
    <div class="set-grid">
      <label class="set-opt dis"><input type="checkbox" checked disabled><span><b>📺 I timen</b><small>Altid med</small></span></label>
      ${Object.entries(TAB_INFO)
        .map(
          ([k, v]) =>
            `<label class="set-opt"><input type="checkbox" data-tab="${k}" ${tabsOff().includes(k) ? "" : "checked"}><span><b>${v.i} ${v.n}</b><small>${v.d}</small></span></label>`,
        )
        .join("")}
      <label class="set-opt dis"><input type="checkbox" checked disabled><span><b>🧑‍🎓 Elever</b><small>Altid med</small></span></label>
    </div>
    <h3 class="set-h">Moduler i I timen</h3>
    <div class="set-grid">${Object.entries(MOD_INFO)
      .map(
        ([k, v]) =>
          `<label class="set-opt"><input type="checkbox" data-mod="${k}" ${on(k) ? "checked" : ""}><span><b>${v.i} ${esc(v.n)}</b><small>${esc(v.d)}</small></span></label>`,
      )
      .join("")}</div>
    <h3 class="set-h">Hjælp</h3>
    <div class="row">
      <button class="b soft" data-set="guide">🧭 Start guiden igen</button>
      <button class="b soft" data-set="demo">🧪 Vis en eksempelklasse</button>
      <button class="b soft" data-set="priv">🔒 Privatliv og dine data</button>
      <button class="b soft" data-set="app">📲 Klassehjælper som app</button>
      <button class="b soft" data-set="errlog">🐞 Fejllog</button>
      <span class="sp"></span>
      <button class="b primary" data-set="close">Færdig</button>
    </div>`,
    "wide",
  );
  m.onchange = (e) => {
    const t = e.target;
    checkpoint();
    if (t.dataset.tab) {
      const k = t.dataset.tab;
      DB.tabsOff = t.checked ? tabsOff().filter((x) => x !== k) : [...new Set([...tabsOff(), k])];
      applyTabs();
    }
    if (t.dataset.mod) {
      const D = dashCfg();
      let mod = D.mods.find((x) => x.t === t.dataset.mod);
      if (!mod) D.mods.push((mod = { t: t.dataset.mod, w: MOD_INFO[t.dataset.mod].w || 6 }));
      mod.off = !t.checked;
      if (curTab === "timen") renderDash();
    }
    save();
  };
  m.onclick = (e) => {
    const tb = e.target.closest("#setTheme button");
    if (tb) {
      themeSet(tb.dataset.theme);
      m.querySelectorAll("#setTheme button").forEach((x) => x.classList.toggle("on", x === tb));
      return;
    }
    const b = e.target.closest("[data-set]");
    if (!b) return;
    const a = b.dataset.set;
    if (a === "close") return closeModal();
    if (a === "guide") return guideStart();
    if (a === "priv") return privacyModal();
    if (a === "app") return appHelp();
    if (a === "errlog") return errLogModal();
    if (a === "fx") return fxModal();
    if (a === "demo") {
      closeModal();
      return demoClass();
    }
  };
}
$("btnSettings").onclick = settingsModal;

/* ---------- eksempelklasse ---------- */
// Opdigtede navne – med æ, ø og å og to med samme fornavn
const DEMO_NAMES = [
  "Aksel", "Alba", "Alfred", "Asta", "Bertram", "Dagmar", "Ebbe", "Ellen", "Emil H", "Emil K",
  "Esther", "Felix", "Frida", "Gustav", "Hannah", "Holger", "Ingrid", "Isak", "Johan", "Karla",
  "Konrad", "Lærke", "Magnus", "Søs",
];
async function demoClass() {
  const has = DB.classes.some((c) => c.students.length || (c.courses || []).length);
  if (
    has &&
    !(await confirmBox(
      "Eksempelklassen bliver lagt ind som en ny klasse med opdigtede navne. Dine egne klasser bliver ikke ændret.",
      "Lav eksempelklassen",
    ))
  )
    return;
  checkpoint();
  // en tidligere eksempelklasse (eller den urørte fra starten) bliver skiftet ud
  DB.classes = DB.classes.filter(
    (x) => !(x.demo || (x.name === CFG.className && x.students.join() === CFG.students.join() && !(x.courses || []).length && CFG.storeKey.includes("demo"))),
  );
  if (!DB.classes.length) DB.classes.push(newClass("Min klasse", []));
  let c;
  // en tom startklasse uden noget i erstattes i stedet for at stå tom tilbage
  const empty = DB.classes.findIndex((x) => !x.students.length && !(x.courses || []).length);
  c = newClass("Eksempelklasse", DEMO_NAMES.slice());
  c.demo = true;
  if (empty >= 0 && DB.classes.length === 1) DB.classes[empty] = c;
  else DB.classes.push(c);
  DB.cur = DB.classes.indexOf(c);
  // dagens program
  const P = progItems();
  P.length = 0;
  [
    ["Godmorgen og dagens program", 5],
    ["Oplæsning", 10],
    ["Læs og svar i makkerpar", 20],
    ["Brain break", 5],
    ["Fælles opsamling", 10],
  ].forEach(([t, min]) => P.push({ t, min, done: false }));
  // grupper fra fanen Grupper
  if (typeof makeGroups === "function") {
    const G = cls().groups;
    groupsCommit(makeGroups(c.students, groupSizes(c.students.length, G.mode, G.val), G.hist));
  }
  // hold og et lille forløb, hvor denne uge er delt op i dage
  const w = curW(),
    base = schoolYearStart();
  const hold = { id: uid(), name: "Dansk", color: "#3d8bff" };
  c.holds = [hold];
  const it = (wk, title, acts, extra) =>
    Object.assign(newItem(title), { week: wk, acts, topic: "Eventyr" }, extra || {});
  const prev = w > 1 ? w - 1 : 52;
  const next = nextWeek(w, base);
  c.courses = [
    {
      id: uid(),
      title: "Eventyr – eksempel",
      color: "#3d8bff",
      hold: hold.id,
      about: Object.assign(newItem(), { goals: ["Eleverne kan genkende træk ved eventyr", "Eleverne kan genfortælle et eventyr"] }),
      fm: ["Fortolkning"],
      links: [],
      created: today(),
      items: [
        it(prev, "Hvad er et eventyr?", ["Brainstorm på tavlen", "Læs **Fyrtøjet** højt"], { fm: ["Læsning"] }),
        it(w, "Eventyrets træk", [
          "Mandag\n- Læs _Prinsessen på ærten_\n- Find eventyrtræk i makkerpar",
          "Onsdag\n- Gruppearbejde i grupper á 4: tal om personerne\n  - Helten\n  - Modstanderen\n- Skriv tre sætninger om helten",
          "Fredag\n- Quiz om eventyr\n- (Fremlæggelser, hvis der er tid)",
        ], { fm: ["Fortolkning", "Kommunikation"] }),
        it(next, "Skriv dit eget eventyr", ["Lav en plan i grupperne med begyndelse, midte og slutning", "Skriv første udkast"], {
          hw: ["Læs dit eventyr højt for en voksen"],
          fm: ["Fremstilling"],
        }),
      ],
    },
  ];
  save();
  renderAll();
  showTab("timen");
  // pladsplanen laves i baggrunden
  try {
    const PP = await ppLoad();
    c.ppId = await PP.ensure(c.ppId, c.name, c.students);
    await PP.setStudents(c.ppId, c.students);
    const err = await PP.generate(c.ppId, { thisWeek: true });
    save();
    if (err) toast("Pladsplanen kunne ikke laves: " + esc(err), "warn", 6000);
  } catch (e) {}
  toast(
    "🧪 Eksempelklassen er klar med pladser, grupper, dagens program og et forløb. Skift tilbage til din egen klasse øverst i menuen.",
    "ok",
    7000,
  );
}

/* ---------- startguide ---------- */
const GUIDE_MODS = ["prog", "timer", "bb", "duk", "speak", "week", "quiz", "news", "word", "weather", "note"];
function guideStart(step = 0, st = {}) {
  // den opdigtede eksempelklasse fra starten skal ikke stå i felterne
  const example = cls().name === CFG.className && CFG.storeKey.includes("demo");
  if (st.name == null) st.name = example || cls().name === "Min klasse" ? "" : cls().name;
  if (st.names == null) st.names = example ? [] : cls().students.slice();
  const dots = [0, 1, 2]
    .map((i) => `<i class="${i === step ? "on" : i < step ? "done" : ""}"></i>`)
    .join("");
  const foot = (next, back = true) =>
    `<div class="row g-foot">${back && step ? `<button class="b ghost" data-g="back">← Tilbage</button>` : `<button class="b ghost" data-g="skip">Spring over</button>`}<span class="sp"></span><span class="g-dots">${dots}</span><span class="sp"></span><button class="b primary" data-g="next">${next}</button></div>`;
  let body = "";
  if (step === 0)
    body = `<div class="g-ico">🎒</div><h2>Velkommen til Klassehjælper</h2>
      <p class="muted">Tre små trin, så er du klar til din første time. Alt bliver på din egen computer.</p>
      <label class="field"><span>1. Hvad hedder klassen?</span><input id="gName" value="${esc(st.name || "")}" placeholder="fx 6.A eller Engelsk 9. klasse"></label>
      <p class="small muted">Har du flere klasser, kan du oprette dem bagefter under ⋯ ved klassen.</p>
      <div class="priv-box small">🔒 <b>Privatliv:</b> ${PRIV_NET} ${PRIV_SHORT} Gemte kopier indeholder personoplysninger, så opbevar dem sikkert.</div>
      ${foot("Næste →", false)}
      <p class="small center" style="margin:8px 0 0"><a href="#" data-g="demo">Vil du hellere se en eksempelklasse først?</a></p>`;
  if (step === 1)
    body = `<div class="g-ico">🧑‍🎓</div><h2>2. Elevernes navne</h2>
      <p class="muted">Ét navn pr. linje. Kopiér gerne listen fra SkoleIntra – efternavne fjernes automatisk, og elever med samme fornavn får forbogstavet fra efternavnet.</p>
      <textarea id="gNames" rows="9" placeholder="Anna&#10;Bo&#10;Kim">${esc(st.names.join("\n"))}</textarea>
      <p class="small muted" id="gCount"></p>
      <p class="small muted" style="margin:-4px 0 8px">🔒 Kun fornavne – efternavne fjernes automatisk.</p>
      ${foot("Næste →")}`;
  if (step === 2) {
    const D = dashCfg();
    const on = st.mods || D.mods.filter((m) => !m.off).map((m) => m.t);
    body = `<div class="g-ico">📺</div><h2>3. Hvad vil du have på skærmen i timen?</h2>
      <p class="muted">Vælg de moduler, du vil se under I timen. Du kan altid ændre det under ⚙️ Indstillinger.</p>
      <div class="set-grid">${GUIDE_MODS.filter((k) => MOD_INFO[k])
        .map(
          (k) =>
            `<label class="set-opt"><input type="checkbox" data-gm="${k}" ${on.includes(k) ? "checked" : ""}><span><b>${MOD_INFO[k].i} ${esc(MOD_INFO[k].n)}</b><small>${esc(MOD_INFO[k].d)}</small></span></label>`,
        )
        .join("")}</div>
      ${foot("✓ Færdig")}`;
  }
  const m = openModal(`<div class="guide">${body}</div>`, "wide");
  const nm = $("gNames");
  const count = () => {
    const r = shortNames(nm.value.split("\n"));
    $("gCount").textContent = r.names.length
      ? `${r.names.length} elever${r.cut ? ` · ${r.cut} efternavne fjernes` : ""}${r.tagged ? ` · ${r.tagged} får forbogstav` : ""}`
      : "";
  };
  if (nm) {
    nm.oninput = count;
    count();
    nm.focus();
  }
  if ($("gName")) $("gName").focus();
  const keep = () => {
    if ($("gName")) st.name = $("gName").value.trim();
    if (nm) st.names = shortNames(nm.value.split("\n")).names;
    if (step === 2) st.mods = [...m.querySelectorAll("[data-gm]:checked")].map((x) => x.dataset.gm);
  };
  if ($("gName"))
    $("gName").addEventListener("keydown", (e) => e.key === "Enter" && m.querySelector('[data-g="next"]').click());
  m.onclick = (e) => {
    const b = e.target.closest("[data-g]");
    if (!b) return;
    e.preventDefault();
    const a = b.dataset.g;
    keep();
    if (a === "skip") {
      DB.guideDone = true;
      save();
      closeModal();
      return toast("Du kan altid starte guiden igen under ⚙️ Indstillinger.", "info", 5000);
    }
    if (a === "demo") {
      DB.guideDone = true;
      save();
      closeModal();
      return demoClass();
    }
    if (a === "back") return guideStart(step - 1, st);
    if (step === 0 && !st.name) {
      $("gName").focus();
      return toast("Skriv klassens navn.", "warn");
    }
    if (step < 2) return guideStart(step + 1, st);
    guideFinish(st);
  };
}
function guideFinish(st) {
  checkpoint();
  // brug den tomme startklasse, ellers en ny klasse
  let c = cls();
  const fresh = window.__khFresh && DB.classes.length === 1;
  if (!fresh && c.students.length && st.names && st.names.join() !== c.students.join()) {
    c = newClass(st.name, []);
    DB.classes.push(c);
    DB.cur = DB.classes.length - 1;
  }
  c.name = st.name;
  if (st.names) c.students = st.names;
  const D = dashCfg();
  const mods = st.mods || [];
  mods.forEach((k) => D.mods.some((x) => x.t === k) || D.mods.push({ t: k, w: MOD_INFO[k].w || 6 }));
  D.mods.forEach((x) => (x.off = !mods.includes(x.t)));
  DB.guideDone = true;
  save();
  closeModal();
  renderAll();
  showTab("timen");
  toast(
    `🎉 ${esc(c.name)} er klar med ${c.students.length} elever. Gem dine data under 📁 Fil, så de også er der i morgen.`,
    "ok",
    8000,
  );
}
// Første gang (tom browser og ingen datafil): vis guiden
function guideMaybe(hadFile) {
  if (hadFile || FILE.mode || DB.guideDone || !window.__khFresh) return;
  guideStart();
}
applyTabs();

