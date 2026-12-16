
"use strict";
/* I timen: timer, dagens program, hvem tager ordet, lydniveau og tavlevisning.
   Hvert værktøj tegnes af en funktion (el, big), så det samme værktøj kan vises både
   på siden og stort på tavlen. */

/* ================= TIMER ================= */
const TM = {
  mode: "down",
  total: 300,
  left: 300,
  run: false,
  end: 0,
  start: 0,
  up: 0,
  done: false,
};
function fmt(sec) {
  sec = Math.max(0, Math.ceil(sec));
  const m = Math.floor(sec / 60),
    s = sec % 60;
  return m + ":" + pad2(s);
}
function timerLight() {
  if (TM.mode === "up") return TM.run ? "g" : "";
  if (TM.done || TM.left <= 0) return "r";
  const f = TM.left / TM.total;
  if (TM.left <= 10 || f <= 0.1) return "r";
  if (f <= 0.33) return "y";
  return "g";
}
function timerNow() {
  if (TM.mode === "down") return TM.run ? Math.max(0, (TM.end - Date.now()) / 1000) : TM.left;
  return TM.run ? TM.up + (Date.now() - TM.start) / 1000 : TM.up;
}
function timerSet(sec) {
  TM.prog = null; // timeren hører ikke længere til et punkt i programmet
  TM.cl = false; // … eller til et trin i en CL-struktur
  TM.mode = "down";
  TM.total = TM.left = clamp(Math.round(sec), 1, 6 * 3600);
  TM.run = false;
  TM.done = false;
  timerPaint(true);
}
function timerToggle() {
  audio();
  if (TM.run) {
    if (TM.mode === "down") TM.left = timerNow();
    else TM.up = timerNow();
    TM.run = false;
  } else {
    if (TM.mode === "down") {
      if (TM.left <= 0) TM.left = TM.total;
      TM.end = Date.now() + TM.left * 1000;
      TM.done = false;
    } else TM.start = Date.now();
    TM.run = true;
  }
  timerPaint(true);
  if (typeof calmAuto === "function") calmAuto();
}
function timerReset() {
  TM.run = false;
  TM.done = false;
  TM.left = TM.total;
  TM.up = 0;
  timerPaint(true);
}
function timerAdd(sec) {
  if (TM.mode !== "down") return;
  if (TM.run) TM.end += sec * 1000;
  else TM.left = Math.max(1, TM.left + sec);
  TM.total = Math.max(TM.total + sec, 1);
  TM.done = false;
  timerPaint(true);
}
/* ----- timerens stilarter (2.34) – p = andel af tiden, der er tilbage (0–1) ----- */
let TM_ARTN = 0; // unikke id'er, når timeren vises flere steder
const TM_ART = {
  glas: {
    n: "⌛ Timeglas",
    svg: (u = ++TM_ARTN) => `<svg viewBox="0 0 200 200" class="tm-art" aria-hidden="true">
      <defs><clipPath id="tgTop${u}"><path d="M44 24H156L104 98H96Z"/></clipPath><clipPath id="tgBot${u}"><path d="M96 102H104L156 176H44Z"/></clipPath></defs>
      <rect x="34" y="12" width="132" height="12" rx="4" class="ta-wood"/><rect x="34" y="176" width="132" height="12" rx="4" class="ta-wood"/>
      <path d="M44 24H156L104 98V102L156 176H44L96 102V98Z" class="ta-glass"/>
      <rect class="ta-sand" data-a="top" x="40" y="24" width="120" height="74" clip-path="url(#tgTop${u})"/>
      <rect class="ta-sand" data-a="bot" x="40" y="176" width="120" height="0" clip-path="url(#tgBot${u})"/>
      <line class="ta-stream" x1="100" y1="98" x2="100" y2="176"/></svg>`,
    paint(t, p, run) {
      const top = t.querySelector('[data-a="top"]'),
        bot = t.querySelector('[data-a="bot"]'),
        h1 = 74 * p,
        h2 = 74 * (1 - p);
      top.setAttribute("y", String(98 - h1));
      top.setAttribute("height", String(h1));
      bot.setAttribute("y", String(176 - h2));
      bot.setAttribute("height", String(h2));
      t.querySelector(".ta-stream").style.opacity = run && p > 0 && p < 1 ? "1" : "0";
    },
  },
  raket: {
    n: "🚀 Raket",
    svg: () => `<svg viewBox="0 0 200 200" class="tm-art" aria-hidden="true">
      <rect x="0" y="0" width="200" height="200" rx="26" class="ta-sky"/>
      ${[[22, 40], [160, 30], [40, 120], [170, 110], [70, 70], [140, 160], [30, 170], [120, 60]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.8" class="ta-star"/>`).join("")}
      <text x="100" y="38" text-anchor="middle" font-size="34">🌕</text>
      <line x1="100" y1="52" x2="100" y2="172" class="ta-path"/>
      <g class="ta-rocket" transform="translate(0 182)"><text x="100" y="0" text-anchor="middle" font-size="30" transform="rotate(-45 100 -10)">🚀</text></g></svg>`,
    paint(t, p) {
      // raketten flyver fra jorden (nederst) mod månen, efterhånden som tiden går
      const y = 182 - (1 - p) * 124;
      t.querySelector(".ta-rocket").setAttribute("transform", `translate(0 ${y.toFixed(1)})`);
    },
  },
  lys: {
    n: "🕯️ Lys",
    svg: () => `<svg viewBox="0 0 200 200" class="tm-art" aria-hidden="true">
      <ellipse cx="100" cy="186" rx="54" ry="8" class="ta-plate"/>
      <rect class="ta-wax" x="78" y="40" width="44" height="144" rx="6"/>
      <line class="ta-wick" x1="100" y1="40" x2="100" y2="30"/>
      <g class="ta-flame"><ellipse cx="100" cy="18" rx="9" ry="16" class="ta-f1"/><ellipse cx="100" cy="22" rx="4.5" ry="9" class="ta-f2"/></g></svg>`,
    paint(t, p, run) {
      // lyset brænder ned – der er altid en lille stump tilbage
      const h = 14 + 130 * p,
        y = 184 - h;
      const w = t.querySelector(".ta-wax");
      w.setAttribute("y", String(y));
      w.setAttribute("height", String(h));
      t.querySelector(".ta-wick").setAttribute("y1", String(y));
      t.querySelector(".ta-wick").setAttribute("y2", String(y - 10));
      const f = t.querySelector(".ta-flame");
      f.setAttribute("transform", `translate(0 ${(y - 40).toFixed(1)})`);
      f.style.opacity = TM.done ? "0" : "1";
      f.classList.toggle("lit", !!run);
    },
  },
};
function timerHtml(big) {
  const R = 88,
    L = 2 * Math.PI * R;
  // timerens stil (⚙️ → ✨): ring (som før), timeglas, raket eller lys
  const st = typeof fxCfg === "function" && TM_ART[fxCfg().tmStyle] ? fxCfg().tmStyle : "ring";
  return `<div class="tm ${big ? "big" : ""} ${st !== "ring" ? "st-art st-" + st : ""}" data-st="${st}">
    <div class="tm-dial">
      ${
        st !== "ring"
          ? TM_ART[st].svg()
          : `<svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="${R}" class="tm-track"/><circle cx="100" cy="100" r="${R}" class="tm-ring" stroke-dasharray="${L}" stroke-dashoffset="0" transform="rotate(-90 100 100)"/></svg>`
      }
      <div class="tm-mid"><div class="tm-time">0:00</div><div class="tm-sub"></div></div>
    </div>
    <div class="tm-light"><i class="lr"></i><i class="ly"></i><i class="lg"></i></div>
    <div class="tm-ctl">
      <button class="b primary tm-go" data-tm="go">▶ Start</button>
      <button class="icon-btn" data-tm="reset" title="Nulstil">↺</button>
      ${big ? "" : `<button class="icon-btn" data-tm="m1" title="Et minut mindre" aria-label="−1 minut">−1</button><button class="icon-btn" data-tm="p1" title="Et minut mere" aria-label="+1 minut">+1</button>`}
    </div>
    ${
      big
        ? ""
        : `<div class="tm-presets">${[1, 2, 3, 5, 10, 15, 20, 30].map((m) => `<button class="chip-btn" data-tmset="${m * 60}">${m} min</button>`).join("")}
      <span class="tm-custom"><input type="text" id="tmCustom" placeholder="mm:ss" inputmode="numeric" aria-label="Egen tid"><button class="chip-btn" data-tm="custom">Sæt</button></span></div>
      <div class="row small" style="justify-content:center;margin-top:8px">
        <div class="seg mini"><button data-tm="down" class="${TM.mode === "down" ? "on" : ""}">⏳ Nedtælling</button><button data-tm="up" class="${TM.mode === "up" ? "on" : ""}">⏱️ Stopur</button></div>
        <button class="chip-btn" data-tm="sound" title="Lyd når tiden er gået">${DB.sound ? "🔔 Lyd til" : "🔕 Lyd fra"}</button>
        <button class="chip-btn" data-tm="pulse" aria-pressed="${DB.tmPulse ? "true" : "false"}" title="En gul ramme blinker de sidste 30 sekunder">${DB.tmPulse ? "🟡 Puls til" : "⚪ Puls fra"}</button>
      </div>`
    }
  </div>`;
}
function renderTimer(el, big) {
  el.innerHTML =
    (big
      ? ""
      : `<div class="wh"><h3>⏳ Timer</h3><button class="icon-btn sm" data-board="timer" title="Vis stort på tavlen">⛶</button></div>`) +
    timerHtml(big);
  timerPaint(true);
}
let lastLight = "";
function timerPaint(force) {
  const now = timerNow();
  if (TM.mode === "down" && TM.run && now <= 0) {
    TM.run = false;
    TM.left = 0;
    TM.done = true;
    chime();
    qa(".tm").forEach((t) => {
      t.classList.remove("ding");
      void t.offsetWidth;
      t.classList.add("ding");
    });
    if (typeof confetti === "function") confetti();
    if (typeof calmAuto === "function") calmAuto();
    if (typeof progTimerDone === "function") progTimerDone();
    if (typeof clTimerDone === "function") clTimerDone();
  }
  const light = timerLight();
  const frac = TM.mode === "down" ? clamp(now / TM.total, 0, 1) : (now % 60) / 60;
  // valgfri gul puls de sidste 30 sekunder (kun nedtælling, der er længere end 30 s)
  const pulse = !!(DB.tmPulse && TM.mode === "down" && TM.run && now > 0 && now <= 30 && TM.total > 30);
  qa(".tm").forEach((t) => {
    t.classList.toggle("pulse", pulse);
    t.querySelector(".tm-time").textContent = fmt(now);
    const ring = t.querySelector(".tm-ring");
    if (ring) {
      const L = +ring.getAttribute("stroke-dasharray");
      ring.setAttribute("stroke-dashoffset", String(L * (1 - frac)));
    } else if (TM_ART[t.dataset.st]) TM_ART[t.dataset.st].paint(t, frac, TM.run);
    // 🥚 π-tid: står nedtællingen på 3:14, står der "π-tid! 🥧" under tallet
    const pi = !!(typeof eggsOn === "function" && eggsOn() && TM.mode === "down" && TM.run && fmt(now) === "3:14");
    if (force || light !== lastLight || (t.dataset.pi === "1") !== pi) {
      t.dataset.light = light;
      t.querySelector(".tm-sub").textContent =
        TM.mode === "up"
          ? TM.run
            ? "stopur"
            : TM.up > 0
              ? "pause"
              : "stopur"
          : TM.done
            ? "Tiden er gået!"
            : TM.run
              ? "af " + fmt(TM.total)
              : TM.left < TM.total
                ? "pause"
                : "klar";
      t.dataset.pi = pi ? "1" : "0";
      if (pi) t.querySelector(".tm-sub").textContent = "π-tid! 🥧";
      const go = t.querySelector(".tm-go");
      go.textContent = TM.run
        ? "⏸ Pause"
        : TM.mode === "down" && TM.left < TM.total && TM.left > 0
          ? "▶ Fortsæt"
          : "▶ Start";
    }
  });
  lastLight = light;
}
setInterval(() => (TM.run ? timerPaint(false) : null), 200);
// når Klassehjælper bliver synlig igen, tegnes timeren straks med den rigtige tid
document.addEventListener("visibilitychange", () => !document.hidden && timerPaint(true));
document.addEventListener("click", (e) => {
  const s = e.target.closest("[data-tmset]");
  if (s) return timerSet(+s.dataset.tmset);
  const b = e.target.closest("[data-tm]");
  if (!b) return;
  const a = b.dataset.tm;
  if (a === "go") timerToggle();
  if (a === "reset") timerReset();
  if (a === "p1") timerAdd(60);
  if (a === "m1") timerAdd(-60);
  if (a === "custom") {
    const v = ($("tmCustom").value || "").trim();
    const m = v.match(/^(\d+)(?:[:.,](\d{1,2}))?$/);
    if (!m) return toast("Skriv fx 4 eller 2:30", "warn");
    timerSet(+m[1] * 60 + (+m[2] || 0));
  }
  if (a === "down" || a === "up") {
    TM.mode = a;
    TM.run = false;
    TM.up = 0;
    TM.done = false;
    TM.left = TM.total;
    rerenderTimen();
  }
  if (a === "sound") {
    DB.sound = !DB.sound;
    save();
    b.textContent = DB.sound ? "🔔 Lyd til" : "🔕 Lyd fra";
    if (DB.sound) blip();
  }
  if (a === "pulse") {
    DB.tmPulse = !DB.tmPulse;
    save();
    b.textContent = DB.tmPulse ? "🟡 Puls til" : "⚪ Puls fra";
    b.setAttribute("aria-pressed", DB.tmPulse ? "true" : "false");
    timerPaint(true);
  }
});
document.addEventListener("keydown", (e) => {
  if (e.target.id === "tmCustom" && e.key === "Enter")
    document.querySelector('[data-tm="custom"]').click();
});

/* ================= DAGENS PROGRAM ================= */
// Programmet kan planlægges for andre dage (fx i morgen til en vikar). Tavlen viser altid i dag.
let progDate = null;
const progKey = () => progDate || today();
const progIsToday = () => progKey() === today();
const keyDate = (k) => new Date(k + "T12:00:00");
const WD = ["søndag", "mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag"];
// "i dag", "i morgen", "i går" eller "fredag 4. dec"
function progDayName(k = progKey(), long) {
  const d = keyDate(k),
    t = keyDate(today());
  const diff = Math.round((d - t) / 864e5);
  if (diff === 0) return "i dag";
  if (diff === 1) return "i morgen";
  if (diff === -1) return "i går";
  return `${WD[d.getDay()]} ${d.getDate()}. ${long ? MONTHS_LONG[d.getMonth()] : MONTHS[d.getMonth()]}`;
}
function progStep(dir) {
  const d = keyDate(progKey());
  do d.setDate(d.getDate() + dir);
  while (d.getDay() === 0 || d.getDay() === 6);
  progDate = dkey(d) === today() ? null : dkey(d);
}
function progItems(big) {
  return day(big ? today() : progKey()).program;
}
function renderProg(el, big) {
  if (progDate && !big && progDate < today() && !day(progDate).program.length) progDate = null;
  const P = progItems(big);
  const other = !big && !progIsToday();
  const cur = P.findIndex((p) => !p.done);
  const total = P.reduce((s, p) => s + (+p.min || 0), 0);
  let h = big
    ? ""
    : `<div class="wh"><h3>📋 ${other ? "Program " + esc(progDayName()) : "Dagens program"}</h3>
      <details class="menu"><summary class="icon-btn sm" title="Mere">⋯</summary><div class="menu-pop">
        <button data-pg="last">🕘 Hent sidste program</button>
        <button data-pg="course">🗺️ Hent fra forløbsplanen</button>
        <button data-pg="skema">🗓️ Hent fra mit skema</button>
        <button data-pg="cl">🤝 Start en CL-struktur</button>
        <button data-pg="bb">➕ Brain break</button>
        <div class="sep"></div>
        <button data-pg="vikar">🖨 Vikarseddel for ${esc(progDayName())}</button>
        <div class="sep"></div>
        <button data-pg="saveTpl">💾 Gem som skabelon</button>
        ${cls()
          .templates.map((t, i) => `<button data-pgtpl="${i}">📄 ${esc(t.name)}</button>`)
          .join("")}
        ${cls().templates.length ? `<button data-pg="delTpl" class="danger">🗑 Slet en skabelon…</button>` : ""}
        <div class="sep"></div>
        <button data-pg="clear" class="danger">Ryd programmet</button>
      </div></details>
      <button class="icon-btn sm" data-board="prog" title="Vis stort på tavlen" aria-label="Vis stort på tavlen">⛶</button></div>
      <div class="pg-day ${other ? "other" : ""}"><button class="icon-btn xs" data-pg="prev" title="Dagen før">◀</button><span class="pg-dlabel">${esc(progDayName().replace(/^./, (c) => c.toUpperCase()))}${/^i /.test(progDayName()) && !progIsToday() ? ` <small>${keyDate(progKey()).getDate()}/${keyDate(progKey()).getMonth() + 1}</small>` : ""}</span><button class="icon-btn xs" data-pg="next" title="Næste dag">▶</button>${other ? `<button class="chip-btn" data-pg="today">↩ I dag</button>` : ""}</div>
      ${other ? `<div class="pg-note small">✏️ Du planlægger ${esc(progDayName(progKey(), true))}. Programmet kommer frem af sig selv den dag.</div>` : ""}
      ${typeof lessonNoteBox === "function" ? lessonNoteBox() : ""}`;
  if (!P.length)
    h += `<p class="empty-s">${big ? "Intet program for i dag." : other ? `Intet program for ${esc(progDayName())} endnu. Skriv punkterne herunder, eller hent dem fra forløbsplanen under ⋯.` : "Skriv dagens punkter herunder, fx <i>Oplæsning 10</i>. Tallet bliver til minutter."}</p>`;
  h += `<ol class="prog ${big ? "big" : ""}">`;
  P.forEach((p, i) => {
    const st = p.done ? "done" : i === cur && !other ? "now" : "";
    h += `<li class="${st}" data-i="${i}">
      <button class="pg-check" data-pgi="done" title="${p.done ? "Færdig – klik for at fortryde" : "Marker som færdig"}" aria-label="${p.done ? "✓ færdig: " : i + 1 + ". "}${esc(p.t)}">${p.done ? "✓" : i + 1}</button>
      <span class="pg-t">${esc(p.t)}${i === cur && !other ? `<em class="nowtag">Nu</em>` : ""}${Array.isArray(p.d) && p.d.length ? `<span class="pg-d">${p.d.map((x) => `<span class="pg-dl">${esc(x)}</span>`).join("")}</span>` : ""}</span>
      ${!big && typeof wfOf === "function" ? wfChip(p) : ""}
      ${
        big
          ? p.min
            ? `<span class="pg-min">${p.min} min</span>`
            : ""
          : `<button class="pg-min ${p.min ? "" : "none"}" data-pgi="min" title="Hvor lang tid skal punktet vare? Klik for at ændre" aria-label="${p.min ? p.min + " min" : "＋ tid"} – tid for ${esc(p.t)}">${p.min ? p.min + " min" : "＋ tid"}</button>`
      }
      ${
        big
          ? (p.min || p.quiz || (typeof BB_RX === "object" && BB_RX.test(p.t)) || (typeof vidOfPoint === "function" && vidOfPoint(p))) && !p.done && !other
            ? `<button class="pg-play ${TM.prog && TM.prog.i === i && TM.prog.k === today() && TM.run ? "on" : ""}" data-pgi="play" title="Start punktet: timer på ${p.min} min, og tavlen viser det, punktet skal bruge" aria-label="Start ${esc(p.t)}">▶</button>`
            : ""
          : `<span class="pg-act">${p.min ? `<button class="icon-btn xs" data-pgi="timer" title="Start timer">⏳</button>` : ""}<button class="icon-btn xs" data-pgi="up" title="Op">↑</button><button class="icon-btn xs" data-pgi="del" title="Fjern">✕</button></span>`
      }
    </li>`;
  });
  h += `</ol>`;
  if (!big)
    h += `<div class="pg-add"><input type="text" id="pgNew" placeholder="Nyt punkt, fx Gruppearbejde" aria-label="Nyt punkt"><span class="pg-minbox"><input type="number" id="pgMin" min="0" max="240" step="1" inputmode="numeric" placeholder="–" aria-label="Minutter (valgfrit)" title="Hvor mange minutter skal punktet vare? (valgfrit)"><span>min</span></span><button class="b soft" data-pg="add" title="Tilføj punktet" aria-label="Tilføj punktet">➕</button></div>
    ${total ? `<div class="small muted" style="margin-top:8px">I alt ${total} min</div>` : ""}
    <div class="pg-tpl"><span class="pg-tpl-l">📑 Skabeloner</span>${cls()
      .templates.map((t, i) => {
        const same =
          P.length &&
          t.items.map((x) => x.t + x.min).join("|") === P.map((x) => x.t + x.min).join("|");
        return `<span class="pg-tc ${same ? "on" : ""}"><button data-pgtpl="${i}" title="Brug skabelonen: ${esc(t.items.map((x) => x.t).join(", "))}">${esc(t.name)}</button><button class="pg-tx" data-pgtpldel="${i}" title="Slet skabelonen">✕</button></span>`;
      })
      .join(
        "",
      )}<button class="chip-btn" data-pg="vid" title="Læg en video eller lydfil i programmet">🎬 Video/lyd</button><button class="chip-btn" data-pg="saveTpl" title="Gem dagens program, så du kan hente det igen en anden dag">💾 Gem som skabelon</button></div>`;
  el.innerHTML = h;
}
function progAdd(text, min) {
  const m = text.trim().match(/^(.*?)(?:\s+(\d{1,3})\s*(?:min\.?|m)?)?$/i);
  if (!m || !m[1].trim()) return;
  // minutfeltet vinder over et tal sidst i teksten
  const mn = min > 0 ? min : m[2] ? +m[2] : 0;
  progItems().push({ t: m[1].trim(), min: Math.min(240, mn), done: false });
}
// Ret tiden på et punkt: lille talfelt direkte i listen
function progMinEdit(btn, P, i) {
  const inp = document.createElement("input");
  inp.type = "number";
  inp.min = "0";
  inp.max = "240";
  inp.className = "pg-min-in";
  inp.value = P[i].min || "";
  inp.placeholder = "min";
  inp.setAttribute("aria-label", "Minutter for " + P[i].t);
  btn.replaceWith(inp);
  inp.focus();
  inp.select();
  let done = false;
  const fin = (keep) => {
    if (done) return;
    done = true;
    const v = Math.max(0, Math.min(240, Math.round(+inp.value || 0)));
    if (keep && v !== (P[i].min || 0)) {
      checkpoint();
      P[i].min = v;
      save();
    }
    rerenderTimen();
  };
  inp.addEventListener("keydown", (e) => {
    if (e.key === "Enter") fin(true);
    if (e.key === "Escape") fin(false);
  });
  inp.addEventListener("blur", () => fin(true));
}
document.addEventListener("click", async (e) => {
  const li = e.target.closest(".prog li");
  const pi = e.target.closest("[data-pgi]");
  if (li && pi) {
    const P = progItems(!!li.closest(".prog.big")),
      i = +li.dataset.i,
      a = pi.dataset.pgi;
    if (a === "min") return progMinEdit(pi, P, i);
    if (a === "wf") return wfMenu(P, i);
    checkpoint();
    if (a === "done") {
      P[i].done = !P[i].done;
      // dagens sidste punkt: tilbud om en note til lektionen (2.47)
      if (P[i].done && P.every((x) => x.done) && typeof lessonNoteOffer === "function" && progIsToday())
        setTimeout(() => lessonNoteOffer("✓ Det var dagens sidste punkt 🎉"), 0);
    }
    if (a === "del") P.splice(i, 1);
    if (a === "up" && i > 0) [P[i - 1], P[i]] = [P[i], P[i - 1]];
    if (a === "timer") {
      timerSet(P[i].min * 60);
      timerToggle();
      TM.prog = { k: progKey(), i, t: P[i].t };
      toast(`Timer startet: ${esc(P[i].t)} (${P[i].min} min)`);
    }
    if (a === "play" && typeof progPlay === "function") {
      save();
      return progPlay(i);
    }
    save();
    rerenderTimen();
    return;
  }
  const tp = e.target.closest("[data-pgtpl]");
  if (tp) {
    checkpoint();
    const t = cls().templates[+tp.dataset.pgtpl];
    day(progKey()).program = t.items.map((x) => ({ ...x, done: false }));
    save();
    toast(`📑 "${esc(t.name)}" er hentet – tryk Fortryd for at få det gamle program tilbage.`);
    return rerenderTimen();
  }
  const td = e.target.closest("[data-pgtpldel]");
  if (td) {
    const t = cls().templates[+td.dataset.pgtpldel];
    if (!confirm(`Slet skabelonen "${t.name}"?`)) return;
    checkpoint();
    cls().templates.splice(+td.dataset.pgtpldel, 1);
    save();
    return rerenderTimen();
  }
  const b = e.target.closest("[data-pg]");
  if (!b) return;
  const a = b.dataset.pg;
  if (a === "add") {
    const v = $("pgNew").value;
    if (!v.trim()) return $("pgNew").focus();
    checkpoint();
    const mn = Math.round(+($("pgMin") && $("pgMin").value) || 0);
    const lines = v.split(/\n/);
    lines.forEach((l) => progAdd(l, lines.length === 1 ? mn : 0));
    save();
    rerenderTimen();
    setTimeout(() => $("pgNew") && $("pgNew").focus(), 0);
  }
  if (a === "prev" || a === "next") {
    progStep(a === "prev" ? -1 : 1);
    return rerenderTimen();
  }
  if (a === "today") {
    progDate = null;
    return rerenderTimen();
  }
  if (a === "vikar") return vikarSheet();
  if (a === "clear") {
    checkpoint();
    day(progKey()).program = [];
    save();
    rerenderTimen();
  }
  if (a === "last") {
    const keys = Object.keys(cls().days)
      .filter((k) => k < progKey() && cls().days[k].program && cls().days[k].program.length)
      .sort();
    if (!keys.length) return toast("Der er ikke noget tidligere program.", "info");
    checkpoint();
    day(progKey()).program = cls().days[keys.at(-1)].program.map((x) => ({
      ...x,
      done: false,
    }));
    save();
    rerenderTimen();
    toast("Hentede programmet fra " + keys.at(-1).split("-").reverse().join("/") + ".");
  }
  if (a === "saveTpl") {
    if (!progItems().length) return toast("Programmet er tomt.", "warn");
    const m = openModal(
      `<h3>Gem som skabelon</h3><input type="text" id="tplName" placeholder="Fx Engelsk – læsetime" style="width:100%"><div class="row" style="justify-content:flex-end;margin-top:12px"><button class="b ghost" data-x="0">Annullér</button><button class="b save" data-x="1">Gem</button></div>`,
      "small",
    );
    $("tplName").focus();
    // Enter gemmer – andre taster skal bare skrive (en handler, der returnerer false, blokerer tasten)
    $("tplName").addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") m.querySelector('[data-x="1"]').click();
    });
    m.onclick = (ev) => {
      const x = ev.target.closest("[data-x]");
      if (!x) return;
      if (x.dataset.x === "1") {
        cls().templates.push({
          name: $("tplName").value.trim() || "Skabelon " + (cls().templates.length + 1),
          items: progItems().map((p) => (p.d && p.d.length ? { t: p.t, min: p.min, d: p.d.slice() } : { t: p.t, min: p.min })),
        });
        save();
        toast("Skabelonen er gemt.");
      }
      closeModal();
      rerenderTimen();
    };
  }
  if (a === "delTpl") {
    const m = openModal(
      `<h3>Slet en skabelon</h3><div class="pick-list">${cls()
        .templates.map((t, i) => `<button class="b soft" data-d="${i}">🗑 ${esc(t.name)}</button>`)
        .join("")}</div>`,
      "small",
    );
    m.onclick = (ev) => {
      const x = ev.target.closest("[data-d]");
      if (!x) return;
      cls().templates.splice(+x.dataset.d, 1);
      save();
      closeModal();
      rerenderTimen();
    };
  }
  if (a === "course") courseToProgram();
  if (a === "skema") return skHasLessons() ? skemaToProgram() : skemaModal();
  if (a === "cl") return clModal({});
  if (a === "bb") {
    // brain break efter det punkt, der er i gang (eller sidst)
    const P = progItems();
    const cur = P.findIndex((x) => !x.done);
    checkpoint();
    P.splice(cur < 0 ? P.length : cur + 1, 0, { t: "Brain break", min: 3, done: false });
    save();
    rerenderTimen();
    toast("🤸 Brain break er sat ind i programmet. ▶ på tavlen starter den.");
  }
});
// arbejdsformens chip ved et punkt (2.47): lærerens valg, et forslag ud fra teksten, eller tom (vises ved musen over)
function wfChip(p) {
  const w = wfOf(p);
  const sug = w && !p.wf;
  return `<button class="pg-wf ${w ? "" : "empty"} ${sug ? "sug" : ""}" data-pgi="wf" title="${w ? (sug ? "Forslag ud fra teksten – klik for at vælge arbejdsform" : "Arbejdsform – klik for at ændre") : "Vælg arbejdsform"}" aria-label="${w ? esc(wfLabel(w)) : "👤 ＋"} – arbejdsform">${w ? wfLabel(w) : "👤 ＋"}</button>`;
}
function wfMenu(P, i) {
  const p = P[i];
  let w = Object.assign({}, wfOf(p) || { k: "none" });
  const draw = () => {
    const src = w.k === "par" || w.k === "grp" ? w.src || wfSrcOf(w) : null;
    const srcs = w.k === "par" ? ["new", "cur", "seat"] : ["cur", "new", "seat", "course"];
    return `<h3>Arbejdsform</h3><p class="small muted" style="margin-top:-4px">${esc(p.t)}</p>
      <div class="seg wf-k">${["solo", "par", "grp"].map((k) => `<button data-wfk="${k}" class="${w.k === k ? "on" : ""}">${WF_K[k].i} ${WF_K[k].n}</button>`).join("")}<button data-wfk="none" class="${w.k === "none" ? "on" : ""}">Ingen</button></div>
      ${w.k === "grp" ? `<div class="row wf-n"><span class="small">Elever pr. gruppe:</span>${[2, 3, 4, 5, 6].map((n) => `<button class="chip-btn ${(w.n || cls().groups.val || 4) === n ? "on" : ""}" data-wfn="${n}">${n}</button>`).join("")}</div>` : ""}
      ${src ? `<div class="wf-src"><span class="small">${w.k === "par" ? "Makkerne" : "Grupperne"}:</span>${srcs.map((x) => `<label class="wf-o"><input type="radio" name="wfsrc" value="${x}" ${src === x ? "checked" : ""}> ${x === "cur" && w.k === "par" ? "Klassens makkere" : WF_SRC[x]}</label>`).join("")}</div>` : ""}
      <p class="small muted">${w.k === "solo" || w.k === "none" ? "▶ starter timeren." : "▶ starter timeren og viser " + (w.k === "par" ? "makkerne" : "grupperne") + " på tavlen. Dagens fravær tages med."}</p>
      <div class="row" style="justify-content:flex-end;margin-top:8px"><button class="b ghost" data-x="0">Annullér</button><button class="b save" data-x="1">Gem</button></div>`;
  };
  const m = openModal(draw(), "small");
  m.onclick = (e) => {
    const k = e.target.closest("[data-wfk]");
    if (k) {
      const r0 = m.querySelector('input[name="wfsrc"]:checked');
      w = { k: k.dataset.wfk, n: w.n, src: r0 && k.dataset.wfk === w.k ? r0.value : undefined };
      return rd(true);
    }
    const n = e.target.closest("[data-wfn]");
    if (n) {
      w.n = +n.dataset.wfn;
      return rd();
    }
    const x = e.target.closest("[data-x]");
    if (!x) return;
    if (x.dataset.x === "1") {
      const r = m.querySelector('input[name="wfsrc"]:checked');
      if (r) w.src = r.value;
      checkpoint();
      p.wf = wfClean(w);
      save();
    }
    closeModal();
    rerenderTimen();
  };
  const rd = (kindChanged) => {
    const r = m.querySelector('input[name="wfsrc"]:checked');
    if (r && !kindChanged && (w.k === "par" || w.k === "grp")) w.src = r.value;
    m.innerHTML = draw();
  };
}
document.addEventListener("keydown", (e) => {
  if ((e.target.id === "pgNew" || e.target.id === "pgMin") && e.key === "Enter")
    document.querySelector('[data-pg="add"]').click();
});

/* ================= HVEM TAGER ORDET ================= */
let spkMode = "svar",
  spkLast = null,
  spkSpin = false;
// Hvem er trukket de sidste 30 dage, og hvornår sidst? (bruges til fair trækning og Overblik pr. elev)
function spkHistory(daysBack = 30) {
  const out = {},
    now = keyDate(today());
  Object.entries(cls().days || {}).forEach(([k, D]) => {
    const diff = Math.round((now - keyDate(k)) / 864e5);
    if (diff < 0 || diff > daysBack || !D.spoke) return;
    [...(D.spokeOld || []), ...D.spoke].forEach((n) => {
      const o = (out[n] = out[n] || { n: 0, last: null });
      o.n++;
      if (!o.last || k > o.last) o.last = k;
    });
  });
  return out;
}
const spkFair = () => cls().spkFair !== false;
// Vægt: længe siden sidst = større chance; mange gange på det seneste = mindre chance
function spkWeight(n, H) {
  const h = H[n];
  const since = h ? Math.round((keyDate(today()) - keyDate(h.last)) / 864e5) : 31;
  return (1 + Math.min(31, since)) / (1 + 0.35 * (h ? h.n : 0));
}
function spkCounts() {
  const c = {};
  day().spoke.forEach((n) => (c[n] = (c[n] || 0) + 1));
  return c;
}
function renderSpeak(el, big) {
  const S = cls().students,
    D = day(),
    cnt = spkCounts();
  const present = S.filter((n) => !D.absent.includes(n));
  const had = present.filter((n) => cnt[n]).length;
  let h = big
    ? ""
    : `<div class="wh"><h3>🙋 Hvem tager ordet?</h3><button class="icon-btn sm" data-board="speak" title="Vis stort på tavlen">⛶</button></div>`;
  h += `<div class="spk-big ${big ? "big" : ""}"><div class="spk-name" id="${big ? "spkNameB" : "spkName"}">${spkLast ? esc(spkLast) : big ? "🎲" : "Tryk på terningen"}</div></div>`;
  h += `<div class="row center"><button class="b fun big" data-spk="pick">🎲 Vælg elev</button>`;
  if (!big && spkLast)
    h += `<button class="b soft" data-spk="absent" title="Eleven er her ikke i dag – vælg en ny">🚪 Ikke her</button>`;
  h += `</div>`;
  h += `<div class="spk-stat"><div class="bar"><i style="width:${present.length ? (had / present.length) * 100 : 0}%"></i></div><span>${had} af ${present.length} har haft ordet i dag</span></div>`;
  if (!big) {
    h += `<div class="row small" style="margin:8px 0 8px"><span class="muted">Klik på et navn =</span><div class="seg mini">
      <button data-spkmode="svar" class="${spkMode === "svar" ? "on" : ""}">🙋 har svaret</button><button data-spkmode="fravær" class="${spkMode === "fravær" ? "on" : ""}">🚪 fraværende</button></div>
      <span class="sp"></span><button class="chip-btn ${spkFair() ? "on" : ""}" data-spk="fair" title="Fair trækning: elever, der ikke er trukket i lang tid, har større chance. Alle får ordet, før nogen får det to gange samme dag.">⚖️ Fair${spkFair() ? " til" : " fra"}</button><button class="chip-btn" data-spk="reset" title="Start dagen forfra">↺ Nulstil i dag</button></div>`;
    h += `<div class="namechips">${S.map((n) => {
      const ab = D.absent.includes(n);
      return `<button class="nc ${ab ? "ab" : cnt[n] ? "had" : ""}" data-spkn="${esc(n)}">${esc(n)}${cnt[n] ? `<b>${cnt[n]}</b>` : ""}</button>`;
    }).join("")}</div>`;
  }
  if (!S.length)
    h = `<div class="wh"><h3>🙋 Hvem tager ordet?</h3></div><p class="empty-s">Skriv elevernes navne under <a href="#" data-go="elever">Elever</a>.</p>`;
  el.innerHTML = h;
}
function spkPick() {
  const S = cls().students,
    D = day(),
    cnt = spkCounts();
  const present = S.filter((n) => !D.absent.includes(n));
  if (!present.length) return toast("Ingen elever at vælge imellem.", "warn");
  let pool = present.filter((n) => !cnt[n]);
  if (!pool.length) {
    const min = Math.min(...present.map((n) => cnt[n] || 0));
    pool = present.filter((n) => (cnt[n] || 0) === min);
    toast("Alle har haft ordet i dag 🎉 Nu starter en ny runde.", "info");
  }
  if (pool.length > 1 && spkLast) pool = pool.filter((n) => n !== spkLast);
  let winner = pool[Math.floor(Math.random() * pool.length)];
  if (spkFair() && pool.length > 1) {
    // tidligere dage tæller med (i dag er allerede klaret ovenfor)
    const H = spkHistory(30);
    const ws = pool.map((n) => spkWeight(n, H));
    let r = Math.random() * ws.reduce((a, b) => a + b, 0);
    for (let i = 0; i < pool.length; i++) if ((r -= ws[i]) <= 0) {
      winner = pool[i];
      break;
    }
  }
  spkSpin = true;
  let k = 0;
  const steps = 14;
  const els = () => ["spkName", "spkNameB"].map($).filter(Boolean);
  const tick = () => {
    if (k < steps) {
      const n = present[Math.floor(Math.random() * present.length)];
      els().forEach((e) => {
        e.textContent = n;
        e.classList.add("spin");
      });
      blip(500 + k * 30);
      k++;
      setTimeout(tick, 30 + k * 8);
    } else finish();
  };
  const finish = () => {
    {
      spkSpin = false;
      checkpoint();
      day().spoke.push(winner);
      spkLast = winner;
      save();
      tone &&
        DB.sound &&
        (() => {
          try {
            tone(1318.5, 0, 0.5, 0.12);
            tone(1760, 0.1, 0.6, 0.12);
          } catch (e) {}
        })();
      rerenderTimen();
      els().forEach((e) => {
        e.classList.remove("spin");
        e.classList.add("pop");
      });
    }
  };
  // animation ved trækning (⚙️ → ✨): rulle (som før), lykkehjul, kort der vendes eller hurtig
  const P = typeof fxCfg === "function" ? fxCfg().pick : "roll";
  if (P === "fast") return finish();
  if (P === "card") return spkCard(els, winner, finish);
  if (P === "wheel") return spkWheel(present, winner, finish);
  tick();
}
document.addEventListener("click", (e) => {
  const m = e.target.closest("[data-spkmode]");
  if (m) {
    spkMode = m.dataset.spkmode;
    return rerenderTimen();
  }
  const n = e.target.closest("[data-spkn]");
  if (n) {
    const name = n.dataset.spkn,
      D = day();
    checkpoint();
    if (spkMode === "svar") {
      D.absent = D.absent.filter((x) => x !== name);
      D.spoke.push(name);
    } else if (spkMode === "fravær") {
      if (D.absent.includes(name)) D.absent = D.absent.filter((x) => x !== name);
      else D.absent.push(name);
    }
    save();
    absentChanged();
    return rerenderTimen();
  }
  const b = e.target.closest("[data-spk]");
  if (!b || spkSpin) return;
  const a = b.dataset.spk;
  if (a === "pick") spkPick();
  if (a === "absent" && spkLast) {
    checkpoint();
    const D = day();
    const i = D.spoke.lastIndexOf(spkLast);
    if (i >= 0) D.spoke.splice(i, 1);
    if (!D.absent.includes(spkLast)) D.absent.push(spkLast);
    save();
    absentChanged();
    spkPick();
  }
  if (a === "fair") {
    cls().spkFair = !spkFair();
    save();
    toast(spkFair() ? "Fair trækning er slået til ⚖️ Elever, der ikke er trukket længe, har større chance." : "Fair trækning er slået fra – alle har lige stor chance.", "info");
    return rerenderTimen();
  }
  if (a === "reset") {
    checkpoint();
    day().spoke = [];
    spkLast = null;
    save();
    rerenderTimen();
  }
});

/* ================= NY TIME ================= */
// Klar til næste time med ét klik: ny runde i Hvem tager ordet, fluebenene i Dagens program fjernes,
// og timeren nulstilles. Historikken (fair trækning og overblik) bliver – og det kan fortrydes.
function newLesson() {
  const D = day(today());
  checkpoint();
  const had = D.spoke.length,
    done = D.program.filter((p) => p.done).length;
  D.spokeOld = [...(D.spokeOld || []), ...D.spoke];
  D.spoke = [];
  D.program.forEach((p) => delete p.done);
  spkLast = null;
  timerReset();
  save();
  rerenderTimen();
  toast(
    `🔄 Klar til næste time: ${[had ? "ny runde i Hvem tager ordet" : "", done ? `${done} punkt${done === 1 ? "" : "er"} i programmet er sat tilbage` : "", "timeren er nulstillet"].filter(Boolean).join(", ")}. <small>Fortryd med ↶</small>`,
    "ok",
  );
}
$("btnNewLesson").onclick = newLesson;

/* ================= STØJMÅLER ================= */
const NZ = {
  on: false,
  lvl: 0,
  stream: null,
  an: null,
  buf: null,
  over: 0,
  overT: 0,
  last: 0,
  err: "",
  beepAt: 0,
};
async function noiseStart() {
  try {
    const st = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    const ac = audio();
    const src = ac.createMediaStreamSource(st);
    const an = ac.createAnalyser();
    an.fftSize = 2048;
    src.connect(an);
    Object.assign(NZ, {
      on: true,
      stream: st,
      an,
      buf: new Float32Array(an.fftSize),
      err: "",
      last: performance.now(),
    });
    requestAnimationFrame(noiseLoop);
  } catch (err) {
    NZ.err =
      err && err.name === "NotAllowedError"
        ? "Browseren fik ikke lov til at bruge mikrofonen. Klik på hængelåsen i adresselinjen og tillad mikrofon."
        : "Kunne ikke starte mikrofonen (" + esc(err.message || err.name) + ").";
  }
  rerenderTimen();
}
function noiseStop() {
  if (NZ.stream) NZ.stream.getTracks().forEach((t) => t.stop());
  Object.assign(NZ, { on: false, stream: null, an: null, lvl: 0 });
  rerenderTimen();
}
function noiseLoop(t) {
  if (!NZ.on) return;
  NZ.an.getFloatTimeDomainData(NZ.buf);
  let s = 0;
  for (let i = 0; i < NZ.buf.length; i++) s += NZ.buf[i] * NZ.buf[i];
  const rms = Math.sqrt(s / NZ.buf.length);
  const db = 20 * Math.log10(rms + 1e-8);
  const raw = clamp(((db + 70 + DB.noise.sens) / 60) * 100, 0, 100);
  NZ.lvl = raw > NZ.lvl ? NZ.lvl * 0.7 + raw * 0.3 : NZ.lvl * 0.94 + raw * 0.06;
  const dt = (t - NZ.last) / 1000;
  NZ.last = t;
  if (NZ.lvl > DB.noise.limit) {
    NZ.overT += dt;
    NZ.over += dt;
    if (DB.noise.beep && NZ.overT > 3 && t - NZ.beepAt > 6000) {
      NZ.beepAt = t;
      try {
        tone(660, 0, 0.25, 0.1, "triangle");
        tone(520, 0.25, 0.3, 0.1, "triangle");
      } catch (e) {}
    }
  } else NZ.overT = 0;
  noisePaint();
  if (typeof eggQuiet === "function") eggQuiet(dt);
  // i tavlevinduets takt, når det er åbent (det er synligt og bliver ikke bremset af browseren)
  NZ.rafWin = typeof tvOn === "function" && tvOn() ? tvWin : window;
  NZ.rafWin.requestAnimationFrame(noiseLoop);
}
function noiseState() {
  const L = DB.noise.limit;
  if (!NZ.on) return { k: "off", txt: "Måling slukket" };
  if (NZ.lvl > L) return { k: "r", txt: "For højt" };
  if (NZ.lvl > L * 0.75) return { k: "y", txt: "Lidt højt" };
  return { k: "g", txt: "Godt arbejdsniveau" };
}
// Måler som en halvcirkel med tre zoner og en viser
const gpt = (v, r) => {
  const a = Math.PI * (1 - clamp(v, 0, 100) / 100);
  return [100 + r * Math.cos(a), 100 - r * Math.sin(a)];
};
function arc(v0, v1, r) {
  const [x0, y0] = gpt(v0, r),
    [x1, y1] = gpt(v1, r);
  return `M${x0.toFixed(1)},${y0.toFixed(1)} A${r},${r} 0 0 1 ${x1.toFixed(1)},${y1.toFixed(1)}`;
}
function gaugeSvg() {
  const L = DB.noise.limit,
    Y = L * 0.75;
  let ticks = "";
  for (let v = 0; v <= 100; v += 10) {
    const [x0, y0] = gpt(v, 66),
      [x1, y1] = gpt(v, v % 50 ? 71 : 74);
    ticks += `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" class="g-tick"/>`;
  }
  return `<svg viewBox="0 0 200 116" class="gauge" aria-hidden="true">
    <path d="${arc(0, Y, 84)}" class="g-z g-g"/><path d="${arc(Y, L, 84)}" class="g-z g-y"/><path d="${arc(L, 100, 84)}" class="g-z g-r"/>
    ${ticks}
    <g class="g-needle"><line x1="100" y1="100" x2="100" y2="34"/><circle cx="100" cy="100" r="7"/></g>
  </svg>`;
}
function noisePaint() {
  const st = noiseState();
  qa(".nz").forEach((n) => {
    n.dataset.k = st.k;
    const nd = n.querySelector(".g-needle");
    if (nd)
      nd.setAttribute("transform", `rotate(${(-90 + (NZ.lvl / 100) * 180).toFixed(1)} 100 100)`);
    n.querySelector(".nz-num").textContent = NZ.on ? Math.round(NZ.lvl) : "–";
    n.querySelector(".nz-txt").textContent = st.txt;
    // skærmlæsere: niveauet i ord (målerens tegning er skjult for dem)
    const lbl = NZ.on ? `Støjmåler: ${st.txt}, ${Math.round(NZ.lvl)}` : "Støjmåler: slukket";
    if (n.getAttribute("aria-label") !== lbl) n.setAttribute("aria-label", lbl);
    const o = n.querySelector(".nz-over");
    if (o) o.textContent = NZ.on ? `Over grænsen i alt ${fmt(NZ.over)} min` : "";
  });
}
function renderNoise(el, big) {
  let h = big
    ? ""
    : `<div class="wh"><h3>🔊 Lydniveau</h3><button class="icon-btn sm" data-board="noise" title="Vis stort på tavlen">⛶</button></div>`;
  h += `<div class="nz ${big ? "big" : ""}" role="group" aria-label="Støjmåler">${gaugeSvg()}<div class="nz-read"><span class="nz-num">–</span><span class="nz-txt"></span></div><div class="nz-over small muted"></div></div>`;
  if (!big) {
    h += NZ.err ? `<div class="warnbox">${NZ.err}</div>` : "";
    h += `<div class="row center" style="margin-top:8px">${NZ.on ? `<button class="b soft" data-nz="stop">⏹ Stop måling</button>` : `<button class="b primary" data-nz="start">🎙️ Start måling</button>`}</div>
    <div class="nz-set">
      <label class="small">Grænse <input type="range" min="20" max="95" value="${DB.noise.limit}" data-nzset="limit"></label>
      <label class="small">Følsomhed <input type="range" min="-25" max="25" value="${DB.noise.sens}" data-nzset="sens"></label>
      <label class="small chk"><input type="checkbox" data-nzset="beep" ${DB.noise.beep ? "checked" : ""}> Diskret signal, når det er for højt</label>
    </div>
    <p class="small muted" style="margin:8px 0 0">Mikrofonen bruges kun til at måle lydniveauet. Intet bliver optaget eller gemt.</p>`;
  }
  el.innerHTML = h;
  noisePaint();
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-nz]");
  if (!b) return;
  if (b.dataset.nz === "start") noiseStart();
  else noiseStop();
});
document.addEventListener("input", (e) => {
  const s = e.target.closest("[data-nzset]");
  if (!s) return;
  const k = s.dataset.nzset;
  DB.noise[k] = k === "beep" ? s.checked : +s.value;
  save();
  qa(".nz-lim").forEach((l) => (l.style.left = DB.noise.limit + "%"));
  noisePaint();
});

/* ================= SIDEN OG TAVLEN ================= */
const WIDGETS = {
  timer: { n: "⏳ Timer", f: renderTimer },
  prog: { n: "📋 Program", f: renderProg },
  speak: { n: "🙋 Ordet", f: renderSpeak },
  noise: { n: "🔊 Lydniveau", f: renderNoise },
};
function renderTimen() {
  const hl = holLabel();
  $("todayLabel").innerHTML =
    esc(longDate() + " · " + cls().name) +
    (hl ? ` · <a href="#" data-holplan class="hol-link" title="Se ferieplanen">${esc(hl)}</a>` : "");
  renderDash();
}
RENDER.timen = renderTimen;
// Tegn værktøjerne igen uden at miste fokus i et tekstfelt.
function rerenderTimen(onlyBoard) {
  if (!onlyBoard && curTab === "timen") {
    const f = document.activeElement && document.activeElement.id;
    dashRerenderLive();
    if (f && $(f)) $(f).focus();
  }
  if (boardOpen()) renderBoard();
}
let bdShow = ["timer", "prog"],
  bdCustom = false; // tavlen viser grupper, makkere eller forløb i stedet for værktøjerne
const boardOpen = () => $("board").classList.contains("on");
// Tavlens visning: tekststørrelse og projektor-kontrast huskes
function bdView() {
  // samme objekt hver gang (ellers går ændringer tabt)
  if (!DB.bd) DB.bd = {};
  if (DB.bd.hc === undefined) DB.bd.hc = true;
  if (DB.bd.z === undefined) DB.bd.z = 1;
  return DB.bd;
}
function bdApply() {
  const V = bdView();
  $("board").classList.toggle("hc", !!V.hc);
  $("board").style.setProperty("--bdz", V.z);
  $("bdHc").classList.toggle("on", !!V.hc);
}
// I fuld skærm gemmes værktøjslinjen væk, når musen står stille – så ser klassen kun indholdet
let bdIdleT = 0;
function bdWake() {
  const b = $("board");
  b.classList.remove("idle");
  clearTimeout(bdIdleT);
  bdIdleT = setTimeout(() => {
    if (boardOpen() && b.ownerDocument.fullscreenElement && !b.querySelector(".bd-top:hover"))
      b.classList.add("idle");
  }, 3000);
}
["mousemove", "pointerdown", "keydown", "touchstart"].forEach((ev) =>
  $("board").addEventListener(ev, bdWake, { passive: true }),
);
function bdEnter() {
  bdApply();
  bdWake();
  // gå i fuld skærm med det samme (kun når man selv har klikket)
  if (!document.fullscreenElement && navigator.userActivation && navigator.userActivation.isActive)
    $("board")
      .requestFullscreen()
      .catch(() => {});
}
let bdReturn = null;
function openBoard(only) {
  bdCustom = false;
  if (only) bdShow = [only];
  // tavlevinduet er åbent: vis det dér, og bliv selv i Klassehjælper
  if (typeof tvOn === "function" && tvOn()) {
    renderBoard();
    setTimeout(tvShown, 0); // efter at grupper, forløb o.l. har fyldt tavlen
    bdKeepAwake(true);
    if (!only && typeof fxWelcome === "function") fxWelcome();
    if (typeof eggBoardOpen === "function") eggBoardOpen();
    return;
  }
  if (!boardOpen()) bdReturn = document.activeElement;
  $("board").classList.add("on");
  // resten af siden kan ikke nås med Tab, mens tavlen er åben
  document.querySelector(".app").inert = true;
  $("board").tabIndex = -1;
  $("board").setAttribute("role", "dialog");
  $("board").setAttribute("aria-label", "Tavlevisning");
  $("board").focus({ preventScroll: true });
  document.body.style.overflow = "hidden";
  bdEnter();
  renderBoard();
  bdKeepAwake(true);
  if (!only && typeof fxWelcome === "function") fxWelcome();
  if (typeof eggBoardOpen === "function") eggBoardOpen();
}
// Skærmen (smartboardet) må ikke gå i dvale, mens tavlen vises – Screen Wake Lock i browseren,
// intet netværk. Browseren slipper låsen, når vinduet skjules; den hentes igen, når det vises.
let bdLock = null;
const bdAwakeWanted = () => boardOpen() || (typeof tvOn === "function" && tvOn());
async function bdKeepAwake(on) {
  try {
    if (!on) {
      const l = bdLock;
      bdLock = null;
      if (l && !l.released) await l.release();
      return;
    }
    if (bdLock && !bdLock.released) return;
    const w = typeof tvOn === "function" && tvOn() ? tvWin : window;
    if (!w.navigator.wakeLock || w.document.visibilityState !== "visible") return;
    bdLock = await w.navigator.wakeLock.request("screen");
  } catch (e) {
    bdLock = null; // fx strømsparetilstand – tavlen virker som før
  }
}
document.addEventListener("visibilitychange", () => bdAwakeWanted() && bdKeepAwake(true));
function closeBoard() {
  if (typeof btPreview !== "undefined") btPreview = null; // 🎨 forhåndsvisning af tavle-tema slutter (2.58)
  if ($("bdKeys")) $("bdKeys").hidden = true;
  if (typeof bdToolsOff === "function") bdToolsOff();
  // i tavlevinduet: vis hvileskærmen (ur og klasse) i stedet for at lukke
  if (typeof tvOn === "function" && tvOn()) {
    bdCustom = false;
    bdShow = [];
    renderBoard();
    return;
  }
  $("board").classList.remove("on", "idle");
  bdKeepAwake(false);
  if (typeof eggWeekend === "function") eggWeekend();
  document.querySelector(".app").inert = false;
  const r = bdReturn;
  bdReturn = null;
  // når fuld skærm og visningen er færdige, kommer fokus tilbage til knappen, man kom fra
  setTimeout(() => r && r.isConnected && r.focus && r.focus({ preventScroll: true }), 50);
  clearTimeout(bdIdleT);
  bdCustom = false;
  document.body.style.overflow = "";
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  rerenderTimen();
}
function renderBoard() {
  if (typeof btApply === "function") btApply(); // 🎨 forløbets tavle-tema (2.58)
  if (bdCustom) return;
  $("bdTitle").textContent = clsIcon(cls()) + cls().name;
  if (typeof fxBoard === "function") fxBoard();
  $("bdPick").innerHTML = Object.entries(WIDGETS)
    .map(
      ([k, w]) =>
        `<button data-bdw="${k}" class="${bdShow.includes(k) ? "on" : ""}">${w.n}</button>`,
    )
    .join("");
  const g = $("bdGrid");
  g.dataset.n = bdShow.length;
  // tabindex: et felt, der kan rulle, skal kunne nås med tastaturet (axe)
  g.innerHTML = bdShow.map((k) => `<div class="bd-pane" data-w="${k}" tabindex="0" role="region" aria-label="${esc(WIDGETS[k].n.replace(/^\S+\s/, ""))}"></div>`).join("");
  bdShow.forEach((k) => WIDGETS[k].f(g.querySelector(`[data-w="${k}"]`), true));
  if (!bdShow.length)
    g.innerHTML =
      typeof tvOn === "function" && tvOn()
        ? `<div class="tv-rest"><div class="tv-clock">${pad2(new Date().getHours())}:${pad2(new Date().getMinutes())}</div><div class="tv-cls">${esc(cls().name)}</div></div>`
        : `<p class="empty-s">Vælg hvad der skal vises øverst.</p>`;
  // quiz eller brain break startet fra programmet: én knap tilbage til det, tavlen viste før
  if (typeof progBorrow !== "undefined" && progBorrow && progBorrow.k === today())
    g.insertAdjacentHTML("beforeend", `<button class="b primary bd-back" data-bdback>↩ Tilbage til aktiviteten</button>`);
  // Næste ▶: det næste punkt i programmet (2.54)
  if (typeof bdNextBtn === "function") bdNextBtn(g);
  if (typeof bdToolsSync === "function") bdToolsSync();
}
function clock() {
  const d = new Date();
  $("bdClock").textContent = pad2(d.getHours()) + ":" + pad2(d.getMinutes());
  qa(".tv-clock").forEach((c) => (c.textContent = pad2(d.getHours()) + ":" + pad2(d.getMinutes())));
}
setInterval(clock, 5000);
clock();
$("btnBoard").onclick = () => openBoard();
$("bdClose").onclick = closeBoard;
$("bdKeysBtn").onclick = () => bdKeysToggle();
$("bdFull").onclick = () =>
  $("board").ownerDocument.fullscreenElement
    ? $("board").ownerDocument.exitFullscreen()
    : $("board")
        .requestFullscreen()
        .catch(() => {});
$("bdHc").onclick = () => {
  bdView().hc = !bdView().hc;
  save();
  bdApply();
};
const bdZoom = (d) => {
  const V = bdView();
  V.z = clamp(Math.round((V.z + d) * 10) / 10, 0.7, 1.6);
  save();
  bdApply();
};
$("bdSmaller").onclick = () => bdZoom(-0.1);
$("bdBigger").onclick = () => bdZoom(0.1);
$("bdPick").onclick = (e) => {
  const b = e.target.closest("[data-bdw]");
  if (!b) return;
  const k = b.dataset.bdw;
  bdShow = bdShow.includes(k) ? bdShow.filter((x) => x !== k) : [...bdShow, k];
  bdShow.sort((a, b) => Object.keys(WIDGETS).indexOf(a) - Object.keys(WIDGETS).indexOf(b));
  if (bdShow.length > 4) bdShow = bdShow.slice(-4);
  renderBoard();
};
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-board]");
  if (b) openBoard(b.dataset.board);
  const g = e.target.closest("[data-go]");
  if (g) {
    e.preventDefault();
    if (boardOpen()) closeBoard();
    showTab(g.dataset.go);
  }
});
/* ---------- tastatur: Escape lukker det øverste lag, og tavlen har genveje ---------- */
const BD_KEYS = [
  ["Mellemrum", "Start / pause timeren"],
  ["N", "Næste: ny elev i Hvem tager ordet eller ny brain break"],
  ["R", "Nulstil timeren"],
  ["↑ / ↓", "Et minut mere / mindre på timeren"],
  ["1–9", "Sæt timeren til 1–9 minutter"],
  ["+ / −", "Større / mindre tekst"],
  ["K", "Projektor-kontrast til/fra"],
  ["F", "Fuld skærm til/fra"],
  ["?", "Vis / skjul genvejene"],
  ["Esc", "Luk tavlen"],
];
function bdKeysToggle(show) {
  let el = $("bdKeys");
  if (!el) {
    el = document.createElement("div");
    el.id = "bdKeys";
    el.className = "bd-keys";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", "Tastaturgenveje på tavlen");
    el.hidden = true;
    el.innerHTML =
      `<h3>⌨️ Genveje på tavlen</h3><table>${BD_KEYS.map(([k, t]) => `<tr><td><kbd>${k}</kbd></td><td>${t}</td></tr>`).join("")}</table>` +
      `<p class="small muted">Virker, når tavlen er åben, og du ikke skriver i et felt.</p>`;
    $("board").appendChild(el);
  }
  el.hidden = show === undefined ? !el.hidden : !show;
}
const typing = (t) => t && (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable);
function boardKey(e) {
  if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return false;
  const B = $("board"),
    k = e.key,
    q = (sel) => B.querySelector(sel);
  const hasTimer = !bdCustom && bdShow.includes("timer");
  if (k === " " && !/BUTTON|A/.test(e.target.tagName)) {
    if (hasTimer) timerToggle();
    else {
      const n = q('[data-spk="pick"], [data-bb="new"]');
      if (!n) return false;
      n.click();
    }
    return true;
  }
  if (k === "n" || k === "N") {
    const n = q('[data-spk="pick"], [data-bb="new"]');
    if (n) n.click();
    return !!n;
  }
  if (k === "f" || k === "F") return $("bdFull").click(), true;
  if (k === "k" || k === "K") return $("bdHc").click(), true;
  if (k === "+") return bdZoom(0.1), true;
  if (k === "-") return bdZoom(-0.1), true;
  if (k === "?" || k === "h" || k === "H") return bdKeysToggle(), true;
  if (!hasTimer) return false;
  if (k === "r" || k === "R") return timerReset(), true;
  if (k === "ArrowUp") return timerAdd(60), true;
  if (k === "ArrowDown") return timerAdd(-60), true;
  if (/^[1-9]$/.test(k)) return timerSet(+k * 60), true;
  return false;
}
document.addEventListener("keydown", (e) => {
  const fromTv = typeof tvOn === "function" && tvOn() && e.view === tvWin;
  if (typeof tvOn === "function" && tvOn() && !fromTv) {
    // tavlen ligger i tavlevinduet: Esc i Klassehjælper lukker kun dialoger og menuer her
    if (e.key === "Escape") {
      if ($("modal").classList.contains("on")) return e.preventDefault(), closeModal();
      const mn = [...document.querySelectorAll("details[open]")].filter((d) => d.classList.contains("menu")).pop();
      if (mn) return (mn.open = false), e.preventDefault();
    }
    return;
  }
  if (e.key === "Escape") {
    // det øverste lag lukkes først: dialog → åben menu → genvejsoversigt → tavle
    if ($("modal").classList.contains("on")) return e.preventDefault(), closeModal();
    const menu = [...document.querySelectorAll("details[open]")]
      .filter((d) => d.classList.contains("menu") || d.querySelector(":scope > .menu-pop"))
      .pop();
    if (menu && !boardOpen()) {
      menu.open = false;
      const s = menu.querySelector("summary");
      if (s) s.focus();
      return e.preventDefault();
    }
    if ($("bdKeys") && !$("bdKeys").hidden) return bdKeysToggle(false);
    if (boardOpen()) return closeBoard();
    return;
  }
  if (boardOpen() && boardKey(e)) e.preventDefault();
});

/* ================= VIKARSEDDEL ================= */
// Én side til vikaren: program, pladsplan, grupper, dukse og ugens beskeder for den valgte dag.
function vikarSheet() {
  const k = progKey(),
    D = day(k);
  const m = openModal(
    `<h2 style="margin-top:0">🖨 Vikarseddel – ${esc(progDayName(k, true))}</h2>
    <p class="small muted" style="margin-top:-6px">Én side med det, vikaren skal bruge. Vælg, hvad der skal med.</p>
    <div class="vk-opts">
      <label class="chk"><input type="checkbox" data-vk="prog" checked> 📋 Programmet (${day(k).program.length} punkter)</label>
      <label class="chk"><input type="checkbox" data-vk="plan" checked> 🪑 Pladsplanen</label>
      <label class="chk"><input type="checkbox" data-vk="groups" ${cls().groups.sets || cls().courses.some((x) => x.groups && x.groups.sets) ? "checked" : "disabled"}> 👥 Grupperne${cls().groups.sets || cls().courses.some((x) => x.groups && x.groups.sets) ? "" : " (ingen endnu)"}</label>
      <label class="chk"><input type="checkbox" data-vk="duk" checked> 🧹 Ugens dukse</label>
      <label class="chk"><input type="checkbox" data-vk="course" checked> 🗺️ Fra forløbsplanen (lektier og beskeder)</label>
    </div>
    <label class="field" style="margin-top:8px"><span>Besked til vikaren</span><textarea id="vkNote" rows="4" style="width:100%" placeholder="fx Klassen kender reglerne for gruppearbejde. Hjælp gerne Bo i gang.">${esc(D.vikar || "")}</textarea></label>
    <p class="small muted" style="margin:4px 0 0">🔒 Kun fornavne og ingen følsomme oplysninger om eleverne. Beskeden slettes automatisk efter ${KEEP_SHORT} dage.</p>
    <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="b ghost" data-x="0">Annullér</button><button class="b show" data-x="1">🖨 Udskriv</button></div>`,
  );
  m.onclick = async (e) => {
    const x = e.target.closest("[data-x]");
    if (!x) return;
    if (x.dataset.x === "0") return closeModal();
    const on = (n) => (m.querySelector(`[data-vk="${n}"]`) || {}).checked;
    D.vikar = $("vkNote").value.trim();
    save();
    const opts = { prog: on("prog"), plan: on("plan"), groups: on("groups"), duk: on("duk"), course: on("course") };
    closeModal();
    printHtml(await vikarHtml(k, opts), `Vikarseddel ${cls().name} ${k}`);
  };
}
async function vikarHtml(k, o) {
  const c = cls(),
    D = day(k),
    d = keyDate(k);
  const title = `${WD[d.getDay()].replace(/^./, (x) => x.toUpperCase())} ${d.getDate()}. ${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`;
  let h = `<div class="vk-sheet"><h1>Vikarseddel · ${esc(c.name)}</h1><div class="vk-date">${esc(title)} · uge ${isoWeek(d).w} · ${c.students.length} elever</div>`;
  if (D.vikar) h += `<div class="vk-note"><b>Besked fra læreren</b><p>${esc(D.vikar).replace(/\n/g, "<br>")}</p></div>`;
  if (typeof skemaVikarHtml === "function") h += skemaVikarHtml(d);
  if (o.prog) {
    const P = D.program;
    h += `<h2>📋 Program</h2>${
      P.length
        ? `<ol class="vk-prog">${P.map((p) => `<li><span>${esc(p.t)}${Array.isArray(p.d) && p.d.length ? `<span class="pg-d">${p.d.map((x) => `<span class="pg-dl">${esc(x)}</span>`).join("")}</span>` : ""}</span>${p.min ? `<b>${p.min} min</b>` : ""}</li>`).join("")}</ol>`
        : `<p class="vk-empty">Intet program lagt ind.</p>`
    }`;
  }
  if (o.course) {
    const w = isoWeek(d).w;
    const rows = [];
    c.courses.forEach((cc) =>
      cc.items
        .filter((it) => inWeek(it, w))
        .forEach((it) => {
          const bits = [];
          if (it.info) bits.push("📌 " + esc(it.info));
          if (it.hw.length) bits.push("🏠 Lektier: " + it.hw.map((x) => esc(richPlain ? richPlain(x) : x)).join("; "));
          rows.push(`<li><b>${esc(cc.title)}:</b> ${esc(it.title)}${bits.length ? "<br><span class='vk-sub'>" + bits.join(" · ") + "</span>" : ""}</li>`);
        }),
    );
    if (rows.length) h += `<h2>🗺️ Fra forløbsplanen (uge ${w})</h2><ul class="vk-list">${rows.join("")}</ul>`;
  }
  if (o.duk && typeof dukWeek === "function") {
    const mon = (x) => {
      const t = new Date(x);
      t.setDate(t.getDate() - ((t.getDay() + 6) % 7));
      t.setHours(12, 0, 0, 0);
      return t;
    };
    const off = Math.round((mon(d) - mon(new Date())) / (7 * 864e5));
    const W = dukWeek(off);
    const wd = d.getDay();
    const names = wd >= 1 && wd <= 5 ? dukDuty(W, wd) : W.names;
    if (names && names.length) h += `<h2>🧹 Dukse</h2><p>${names.map(esc).join(", ")}</p>`;
  }
  // forløbets faste grupper, hvis et forløb med grupper er i gang den uge; ellers klassens grupper
  const gn = groupsNow(d, true);
  const cg = gn && gn.title ? { title: gn.title } : null;
  const gsets = gn ? gn.sets : null;
  if (o.groups && gsets) {
    h += `<h2>👥 Grupper${cg ? ` – ${esc(cg.title)}` : ""}</h2><div class="vk-groups">${gsets
      .map((g, i) => `<div><b>Gruppe ${i + 1}</b><br>${g.map(esc).join("<br>")}</div>`)
      .join("")}</div>`;
  }
  if (o.plan) {
    let plan = null;
    try {
      await ppSync(false);
      plan = ppWin ? await ppWin.PP.planSvg(k) : null;
    } catch (e) {}
    h += `<h2>🪑 Pladsplan${plan ? ` – ${esc(plan.title)}` : ""}</h2>${plan ? `<div class="vk-plan">${plan.svg}</div>` : `<p class="vk-empty">Der er ingen pladsplan for denne uge.</p>`}`;
  }
  h += `<div class="vk-foot">Lavet med Klassehjælper · ${esc(today().split("-").reverse().join("/"))}</div></div>`;
  return h;
}

