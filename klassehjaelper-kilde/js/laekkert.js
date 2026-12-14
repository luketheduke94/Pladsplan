
/* ---------- ✨ Lyd, udseende og sjov (version 2.33) ----------
   Indstillinger under ⚙️ → ✨. Alt virker uden internet og uden elevdata. Det nye er slået fra som
   standard (FX_DEF i core.js), så Klassehjælper ser ud og lyder som før, indtil man slår det til.
   - Lyd: timerens lyd (CHIMES i core.js), lydstyrke og "Stille time" (alle lyde fra).
   - Årstid på tavlen: en diskret kant nederst (sne, blomster, sol eller blade).
   - Klassens ikon og farve: vises i klassevælgeren, på klasseknapperne og på tavlen.
   - Læsevenlig skrift på tavlen: større afstand mellem bogstaver, ord og linjer.
   - Velkomstskærm: første gang tavlen åbnes om formiddagen – én gang pr. klasse pr. dag.
   - Animation ved trækning i "Hvem tager ordet": rulle (som før), lykkehjul, kort eller hurtig.
   - Konfetti, når timeren er færdig, og når der laves nye grupper. */
const reduceMotion = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
// dokumentet, hvor tavlen vises lige nu (tavlevinduet eller Klassehjælper selv)
const fxDoc = () => (typeof tvOn === "function" && tvOn() ? window.__tvDoc : document);

/* ----- klassens ikon og farve (CLS_ICONS, clsIcon … ligger i core.js) ----- */
function clsPaint() {
  const col = clsColor(cls());
  [document, window.__tvDoc].forEach((d) => {
    if (!d) return;
    if (col) d.documentElement.style.setProperty("--cls-c", col);
    else d.documentElement.style.removeProperty("--cls-c");
    d.documentElement.classList.toggle("has-cls-c", !!col);
  });
  qa(".cls-chip[data-cc]").forEach((b) => b.style.setProperty("--cc", b.dataset.cc));
}

/* ----- tavlen: årstid og læsevenlig skrift ----- */
const SEASONS = {
  vinter: { n: "❄️ Vinter", e: ["❄️", "❅", "❄️", "❆"] },
  foraar: { n: "🌸 Forår", e: ["🌸", "🌷", "🌼", "🌱"] },
  sommer: { n: "☀️ Sommer", e: ["☀️", "🌻", "🍓", "🌞"] },
  efteraar: { n: "🍂 Efterår", e: ["🍂", "🍁", "🌰", "🍄"] },
};
function seasonNow() {
  const s = fxCfg().season;
  if (s === "fra") return "";
  if (SEASONS[s]) return s;
  const m = new Date().getMonth(); // auto
  return m === 11 || m <= 1 ? "vinter" : m <= 4 ? "foraar" : m <= 7 ? "sommer" : "efteraar";
}
function fxBoard() {
  const b = $("board");
  if (!b) return;
  const F = fxCfg();
  b.classList.toggle("readable", !!F.read);
  const s = seasonNow();
  let strip = b.querySelector(".bd-season");
  if (!s) return strip && strip.remove();
  if (!strip) {
    strip = b.ownerDocument.createElement("div");
    strip.className = "bd-season";
    strip.setAttribute("aria-hidden", "true");
    b.appendChild(strip);
  }
  if (strip.dataset.s === s) return;
  strip.dataset.s = s;
  const E = SEASONS[s].e;
  strip.innerHTML = Array.from({ length: 22 }, (_, i) => `<span style="--i:${i % 7}">${E[i % E.length]}</span>`).join("");
}

/* ----- velkomstskærm ----- */
function fxWelcome() {
  const F = fxCfg(),
    c = cls(),
    h = new Date().getHours();
  if (!F.welcome || c.welDay === today() || h >= 12) return;
  c.welDay = today();
  save();
  const b = $("board");
  if (!b) return;
  const d = b.ownerDocument;
  const greet = h < 10 ? "Godmorgen" : "God formiddag";
  const date = new Date().toLocaleDateString("da-DK", { weekday: "long", day: "numeric", month: "long" });
  let wx = "";
  if (typeof WX === "object" && WX.d && WX.d.current) {
    const cur = WX.d.current,
      [ic, txt] = (typeof WMO === "object" && WMO[cur.weather_code]) || ["🌡️", ""];
    wx = `<div class="wel-wx">${ic} ${Math.round(cur.temperature_2m)}° ${esc(txt)}</div>`;
  }
  const prog = (day().program || []).filter((x) => x && x.t).slice(0, 6);
  const w = d.createElement("div");
  w.className = "bd-welcome";
  w.setAttribute("role", "dialog");
  w.setAttribute("aria-label", "Velkommen");
  w.innerHTML = `<div class="wel-in">
    <div class="wel-h">${greet} ${esc(clsIcon(c) + c.name)} ${h < 10 ? "☀️" : "👋"}</div>
    <div class="wel-d">${esc(date.charAt(0).toUpperCase() + date.slice(1))}</div>
    ${wx}
    ${(() => {
      if (typeof dukToday !== "function") return "";
      const T = dukToday(),
        ab = absentToday(),
        L = [...T.duty.filter((n) => !ab.includes(n)), ...T.subs];
      return L.length ? `<div class="wel-duk">🧹 Dagens dukse: <b>${esc(L.join(" og "))}</b></div>` : "";
    })()}
    ${prog.length ? `<div class="wel-p"><b>I dag</b><ol>${prog.map((x) => `<li>${esc(x.t)}</li>`).join("")}</ol></div>` : ""}
    <div class="wel-x">Tryk et vilkårligt sted for at gå videre</div></div>`;
  b.appendChild(w);
  const off = () => {
    w.remove();
    d.removeEventListener("keydown", off, true);
  };
  w.addEventListener("click", off);
  d.addEventListener("keydown", off, true);
  setTimeout(off, 60000);
}

/* ----- konfetti ----- */
function confetti() {
  if (!fxCfg().confetti || reduceMotion()) return;
  // på tavlen, hvis den er åben – ellers i Klassehjælper
  const onBoard = (typeof tvOn === "function" && tvOn()) || (typeof boardOpen === "function" && boardOpen());
  const d = onBoard ? fxDoc() : document;
  const box = d.createElement("div");
  box.className = "confetti";
  box.setAttribute("aria-hidden", "true");
  const cols = ["#ff6b6b", "#ffd43b", "#69db7c", "#4dabf7", "#b197fc", "#ff922b", "#f783ac"];
  box.innerHTML = Array.from({ length: 90 }, () => {
    const x = Math.random() * 100,
      dl = Math.random() * 0.6,
      du = 2 + Math.random() * 1.6,
      r = Math.floor(Math.random() * 360),
      c = cols[Math.floor(Math.random() * cols.length)];
    return `<i style="left:${x.toFixed(1)}%;--d:${du.toFixed(2)}s;--dl:${dl.toFixed(2)}s;--r:${r}deg;background:${c}"></i>`;
  }).join("");
  (onBoard ? d.getElementById("board") || d.body : d.body).appendChild(box);
  setTimeout(() => box.remove(), 4500);
}

/* ----- animationer ved trækning ----- */
function spkCard(els, winner, done) {
  if (reduceMotion()) return done();
  els().forEach((e) => {
    e.classList.remove("pop", "spin");
    e.classList.add("flip");
  });
  blip(660);
  setTimeout(() => {
    els().forEach((e) => {
      e.textContent = winner;
      e.classList.remove("flip");
    });
    setTimeout(done, 450);
  }, 450);
}
function spkWheel(present, winner, done) {
  if (reduceMotion() || present.length < 2) return done();
  // 🥚 én gang ud af 500 lander hjulet først på "🦄 Læreren!" – og drejer så videre til den rigtige elev
  const UNI = "🦄 Læreren!";
  const egg = typeof eggsOn === "function" && eggsOn() && (window.__eggForce === "unicorn" || Math.random() < 1 / 500);
  const names = egg ? [...present, UNI] : present;
  const target = ["spkNameB", "spkName"].map($).find(Boolean);
  const d = target ? target.ownerDocument : document;
  const N = names.length,
    seg = 360 / N,
    R = 100;
  const cols = ["#ffd8a8", "#d3f9d8", "#d0ebff", "#e5dbff", "#ffdeeb", "#fff3bf", "#c3fae8", "#ffe3e3"];
  const fs = Math.max(6, Math.min(13, 150 / N));
  let svg = "";
  names.forEach((n, i) => {
    const a0 = ((i * seg - 90) * Math.PI) / 180,
      a1 = (((i + 1) * seg - 90) * Math.PI) / 180;
    const x0 = R + R * Math.cos(a0),
      y0 = R + R * Math.sin(a0),
      x1 = R + R * Math.cos(a1),
      y1 = R + R * Math.sin(a1);
    const mid = i * seg + seg / 2 - 90;
    const fill = n === UNI ? "#f3d9fa" : cols[i % cols.length];
    svg += `<path d="M${R} ${R}L${x0.toFixed(2)} ${y0.toFixed(2)}A${R} ${R} 0 ${seg > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}Z" fill="${fill}" stroke="#fff" stroke-width=".8"/>`;
    svg += `<text x="${R + R * 0.6}" y="${R}" font-size="${fs.toFixed(1)}" text-anchor="middle" dominant-baseline="middle" transform="rotate(${mid.toFixed(2)} ${R} ${R})">${esc(n === UNI ? "🦄" : n.length > 12 ? n.slice(0, 11) + "…" : n)}</text>`;
  });
  const ov = d.createElement("div");
  ov.className = "pick-wheel";
  ov.setAttribute("role", "img");
  ov.setAttribute("aria-label", "Lykkehjulet drejer");
  ov.innerHTML = `<div class="pw-box"><div class="pw-arrow">▼</div><svg class="pw-svg" viewBox="0 0 ${2 * R} ${2 * R}">${svg}<circle cx="${R}" cy="${R}" r="9" fill="#fff" stroke="#999"/></svg><div class="pw-name"></div></div>`;
  ((target && target.closest("#board")) || d.body).appendChild(ov);
  const at = (i) => 360 - (i + 0.5) * seg; // vinklen, hvor felt i står under pilen
  const el = ov.querySelector(".pw-svg");
  const first = egg ? N - 1 : names.indexOf(winner);
  const rot = 360 * 5 + at(first) + (egg ? 0 : (Math.random() - 0.5) * seg * 0.6);
  let k = 0;
  const clk = setInterval(() => (k++ < 22 ? blip(700 + k * 10) : clearInterval(clk)), 140);
  requestAnimationFrame(() => requestAnimationFrame(() => (el.style.transform = `rotate(${rot.toFixed(1)}deg)`)));
  const finish = () => {
    ov.querySelector(".pw-name").textContent = winner;
    ov.classList.add("done");
    done();
    setTimeout(() => ov.remove(), 1400);
  };
  setTimeout(() => {
    clearInterval(clk);
    if (!egg) return finish();
    // enhjørningen! … og så videre til den rigtige elev
    ov.querySelector(".pw-name").textContent = UNI;
    ov.classList.add("uni");
    setTimeout(() => {
      ov.classList.remove("uni");
      ov.querySelector(".pw-name").textContent = "";
      const extra = (((at(names.indexOf(winner)) - at(first)) % 360) + 360) % 360;
      el.style.transition = "transform 1.8s cubic-bezier(0.17, 0.67, 0.21, 1)";
      el.style.transform = `rotate(${(rot + 360 + extra).toFixed(1)}deg)`;
      setTimeout(finish, 2000);
    }, 1400);
  }, 3500);
}

/* ----- ⚙️ → ✨ Lyd, udseende og sjov ----- */
function fxModal() {
  const F = fxCfg(),
    c = cls();
  const seg = (id, list, cur) =>
    `<div class="seg wrap" id="${id}">${list.map(([k, n]) => `<button data-v="${k}" class="${cur === k ? "on" : ""}" aria-pressed="${cur === k}">${n}</button>`).join("")}</div>`;
  const m = openModal(
    `<h2 style="margin-top:0">✨ Lyd, udseende og sjov</h2>
    <h3 class="set-h">🔔 Lyd</h3>
    <p class="small muted" style="margin:0 0 8px">Timerens lyd, når tiden er gået:</p>
    <div class="row" style="gap:8px;flex-wrap:wrap">${seg("fxSnd", Object.entries(CHIMES).map(([k, v]) => [k, v.n]), F.snd)}<button class="b soft" data-fx="try">▶ Prøv</button></div>
    <label class="fx-row">Lydstyrke <input type="range" id="fxVol" min="0" max="100" step="5" value="${+F.vol}" aria-label="Lydstyrke"> <span id="fxVolN">${+F.vol} %</span></label>
    <label class="set-opt"><input type="checkbox" id="fxMute" ${F.mute ? "checked" : ""}><span><b>🤫 Stille time</b><small>Slår alle lyde i Klassehjælper fra (timer, trækning, støjmåler).</small></span></label>
    <h3 class="set-h">⏳ Timer</h3>
    <p class="small muted" style="margin:0 0 8px">Sådan ser timeren ud (også på tavlen):</p>
    ${seg("fxTm", [["ring", "⭕ Ring (som før)"], ...Object.entries(TM_ART).map(([k, v]) => [k, v.n])], F.tmStyle)}
    <h3 class="set-h">🎧 Arbejdsro-lyde</h3>
    <p class="small muted" style="margin:0 0 8px">Rolige lyde under stillearbejde – laves i filen, intet hentes. Start og stop dem i modulet 🎧 Arbejdsro i I timen (slå det til under Vælg moduler).</p>
    <div class="row" style="gap:8px;flex-wrap:wrap">${seg("fxCalm", Object.entries(CALM).map(([k, v]) => [k, v.n]), F.calm)}<button class="b soft" data-fx="calmtry">${CALM_S.kind ? "⏹ Stop" : "▶ Prøv"}</button></div>
    <label class="fx-row">Lydstyrke <input type="range" id="fxCalmVol" class="calm-vol" min="0" max="100" step="5" value="${+F.calmVol}" aria-label="Lydstyrke for arbejdsro"></label>
    <label class="set-opt"><input type="checkbox" id="fxCalmAuto" ${F.calmAuto ? "checked" : ""}><span><b>⏳ Spil, mens timeren kører</b><small>Lyden starter, når du starter en nedtælling, og stopper, når den er færdig eller sat på pause.</small></span></label>
    <h3 class="set-h">🎨 Udseende</h3>
    <p class="small muted" style="margin:0 0 8px">Årstid på tavlen – en diskret kant nederst:</p>
    ${seg("fxSeason", [["auto", "📅 Automatisk"], ...Object.entries(SEASONS).map(([k, v]) => [k, v.n]), ["fra", "Fra"]], F.season)}
    <p class="small muted" style="margin:12px 0 8px">Ikon og farve for <b>${esc(c.name)}</b>:</p>
    <div class="fx-icons" id="fxIcon"><button data-v="" class="${!clsIcon(c) ? "on" : ""}" title="Intet ikon">–</button>${CLS_ICONS.map((i) => `<button data-v="${i}" class="${c.icon === i ? "on" : ""}" aria-label="Ikon ${i}">${i}</button>`).join("")}</div>
    <div class="fx-colors" id="fxColor"><button data-v="" class="${!clsColor(c) ? "on" : ""}" title="Ingen farve">–</button>${CLS_COLORS.map((x) => `<button data-v="${x}" class="${c.color === x ? "on" : ""}" style="background:${x}" aria-label="Farve ${x}"></button>`).join("")}</div>
    <label class="set-opt"><input type="checkbox" id="fxRead" ${F.read ? "checked" : ""}><span><b>📖 Læsevenlig skrift på tavlen</b><small>Større afstand mellem bogstaver, ord og linjer – lettere at læse for mange elever.</small></span></label>
    <h3 class="set-h">🎉 Sjov</h3>
    <label class="set-opt"><input type="checkbox" id="fxWelcome" ${F.welcome ? "checked" : ""}><span><b>👋 Velkomstskærm</b><small>Første gang du åbner tavlen om formiddagen: "Godmorgen" med dato, vejr og dagens program.</small></span></label>
    <p class="small muted" style="margin:8px 0 8px">Animation, når nogen trækkes i "Hvem tager ordet":</p>
    ${seg("fxPick", [["roll", "🎰 Rulle (som før)"], ["wheel", "🎡 Lykkehjul"], ["card", "🃏 Kort"], ["fast", "⚡ Hurtig"]], F.pick)}
    <label class="set-opt" style="margin-top:8px"><input type="checkbox" id="fxConf" ${F.confetti ? "checked" : ""}><span><b>🎊 Konfetti</b><small>Når timeren er færdig, og når der laves nye grupper. Vises ikke, hvis computeren er sat til at reducere bevægelse.</small></span></label>
    <label class="set-opt" style="margin-top:8px"><input type="checkbox" id="fxEggs" ${F.eggs ? "checked" : ""}><span><b>🥚 Easter eggs</b><small>Små hemmelige overraskelser rundt omkring i Klassehjælper. Prøv selv at finde dem …</small></span></label>
    <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="b primary" data-fx="close">Færdig</button></div>`,
    "wide",
  );
  const apply = () => {
    save();
    renderClassSel();
    if (typeof boardOpen === "function" && (boardOpen() || (typeof tvOn === "function" && tvOn()))) fxBoard();
  };
  m.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const grp = b.closest("[id]");
    const id = grp && grp.id;
    if (b.dataset.fx === "close") return closeModal();
    if (b.dataset.fx === "calmtry") {
      CALM_S.kind ? calmStop() : calmStart(F.calm);
      return (b.textContent = CALM_S.kind ? "⏹ Stop" : "▶ Prøv");
    }
    // prøv lyden – også selv om timerens lyd er slået fra (men ikke i "Stille time")
    if (b.dataset.fx === "try") return F.mute ? toast("🤫 Stille time er slået til.", "info") : (CHIMES[F.snd] || CHIMES.klokke).f();
    if (!("v" in b.dataset) || !id) return;
    checkpoint();
    const v = b.dataset.v;
    if (id === "fxSnd") (F.snd = v), CHIMES[v] && !F.mute && CHIMES[v].f();
    if (id === "fxSeason") F.season = v;
    if (id === "fxPick") F.pick = v;
    if (id === "fxTm") {
      F.tmStyle = v;
      rerenderTimen();
      if (typeof renderBoard === "function" && ((typeof boardOpen === "function" && boardOpen()) || (typeof tvOn === "function" && tvOn()))) renderBoard();
    }
    if (id === "fxCalm") {
      F.calm = v;
      calmStart(v);
      const tb = m.querySelector('[data-fx="calmtry"]');
      if (tb) tb.textContent = "⏹ Stop";
    }
    if (id === "fxIcon") c.icon = v || undefined;
    if (id === "fxColor") c.color = v || undefined;
    grp.querySelectorAll("button").forEach((x) => {
      x.classList.toggle("on", x === b);
      if (x.hasAttribute("aria-pressed")) x.setAttribute("aria-pressed", x === b ? "true" : "false");
    });
    apply();
  };
  m.oninput = (e) => {
    if (e.target.id !== "fxVol") return;
    F.vol = +e.target.value;
    $("fxVolN").textContent = F.vol + " %";
    save();
  };
  m.onchange = (e) => {
    const t = e.target;
    if (t.id === "fxVol") return blip(880);
    const map = { fxMute: "mute", fxRead: "read", fxWelcome: "welcome", fxConf: "confetti", fxCalmAuto: "calmAuto", fxEggs: "eggs" };
    if (!map[t.id]) return;
    checkpoint();
    F[map[t.id]] = t.checked;
    if (t.id === "fxMute") calmSetVol();
    if (t.id === "fxConf" && t.checked) setTimeout(confetti, 100);
    apply();
  };
}

/* ----- 🎧 arbejdsro-lyde (2.34) -----
   Regn, bølger og brun støj laves her i filen med Web Audio (tilfældig støj, der filtreres) –
   intet hentes. Lydene bages ind i en buffer, der spiller i ring, så de ikke afhænger af timere
   (og ikke går i stå, hvis vinduet er skjult). Bløde overgange, egen lydstyrke, Stille time tier. */
const CALM = {
  regn: { n: "🌧️ Regn" },
  boelger: { n: "🌊 Bølger" },
  brun: { n: "🟤 Brun støj" },
};
const CALM_S = { kind: "", src: null, gain: null, bufs: {} };
function calmBuffer(kind) {
  if (CALM_S.bufs[kind]) return CALM_S.bufs[kind];
  const ac = audio(),
    sr = ac.sampleRate,
    sec = kind === "boelger" ? 16 : 8,
    n = sr * sec;
  const buf = ac.createBuffer(2, n, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let last = 0,
      b0 = 0,
      b1 = 0,
      b2 = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === "regn") {
        // lys "pink" støj + små dråber
        b0 = 0.99765 * b0 + w * 0.099;
        b1 = 0.963 * b1 + w * 0.2965;
        b2 = 0.57 * b2 + w * 1.0526;
        let v = (b0 + b1 + b2 + w * 0.1848) * 0.11;
        if (Math.random() < 0.00035) last = 0.9; // en dråbe
        v += last * (Math.random() * 2 - 1) * 0.5;
        last *= 0.985;
        d[i] = v;
      } else {
        // brun støj (dyb, rolig)
        last = (last + 0.02 * w) / 1.02;
        let v = last * 3.2;
        if (kind === "boelger") {
          // langsomme bølger: to dønninger på 16 sekunder, lidt forskudt i hver kanal
          const t = i / sr,
            env = 0.25 + 0.75 * Math.pow(Math.sin((Math.PI * (t + ch * 0.7)) / 8), 2);
          v *= env * 1.4;
        }
        d[i] = v;
      }
    }
    // blød overgang, så løkken ikke klikker
    const fade = Math.floor(sr * 0.4);
    for (let i = 0; i < fade; i++) {
      const a = i / fade;
      d[i] = d[i] * a + d[n - fade + i] * (1 - a);
    }
  }
  buf.__loopEnd = (n - Math.floor(sr * 0.4)) / sr; // løkken slutter, hvor den bløde overgang begynder
  CALM_S.bufs[kind] = buf;
  return buf;
}
function calmVol() {
  const F = fxCfg();
  return F.mute ? 0 : Math.max(0, Math.min(100, +F.calmVol || 0)) / 100;
}
function calmStart(kind) {
  kind = CALM[kind] ? kind : fxCfg().calm || "regn";
  try {
    if (CALM_S.kind === kind && CALM_S.src) return;
    calmStop(true);
    const ac = audio();
    const src = ac.createBufferSource();
    src.buffer = calmBuffer(kind);
    src.loop = true;
    src.loopStart = 0;
    src.loopEnd = src.buffer.__loopEnd;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, ac.currentTime);
    g.gain.linearRampToValueAtTime(0.5 * calmVol(), ac.currentTime + 1.5);
    let node = src;
    if (kind === "boelger" || kind === "brun") {
      const lp = ac.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = kind === "boelger" ? 900 : 600;
      node.connect(lp);
      node = lp;
    }
    node.connect(g).connect(ac.destination);
    src.start();
    Object.assign(CALM_S, { kind, src, gain: g });
  } catch (e) {
    khLog(e, "Arbejdsro");
  }
  calmPaint();
}
function calmStop(quick) {
  const { src, gain } = CALM_S;
  Object.assign(CALM_S, { kind: "", src: null, gain: null });
  if (src)
    try {
      const ac = audio(),
        t = quick ? 0.15 : 1.2;
      gain.gain.cancelScheduledValues(ac.currentTime);
      gain.gain.setValueAtTime(gain.gain.value, ac.currentTime);
      gain.gain.linearRampToValueAtTime(0.0001, ac.currentTime + t);
      src.stop(ac.currentTime + t + 0.05);
    } catch (e) {}
  calmPaint();
}
function calmSetVol() {
  if (!CALM_S.gain) return;
  const ac = audio();
  CALM_S.gain.gain.setTargetAtTime(0.5 * calmVol(), ac.currentTime, 0.2);
}
// "Spil, mens timeren kører": starter og stopper sammen med timeren
function calmAuto() {
  const F = fxCfg();
  if (!F.calmAuto) return;
  if (TM.run && TM.mode === "down") calmStart(F.calm);
  else calmStop();
}
function calmPaint() {
  qa(".calm-mod").forEach((m) => {
    m.querySelectorAll("[data-calm]").forEach((b) => {
      const on = b.dataset.calm === CALM_S.kind;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    const st = m.querySelector(".calm-st");
    if (st) st.textContent = CALM_S.kind ? "Spiller: " + CALM[CALM_S.kind].n : "Stille";
  });
}
MOD_INFO.calm = { i: "🎧", n: "Arbejdsro", d: "Rolig regn, bølger eller brun støj under stillearbejde.", w: 4 };
function renderCalm(el, big) {
  const F = fxCfg();
  el.innerHTML =
    (big ? `<h2 class="bd-h">🎧 Arbejdsro</h2>` : modHead("calm")) +
    `<div class="calm-mod ${big ? "big" : ""}">
      <div class="calm-btns">${Object.entries(CALM)
        .map(([k, v]) => `<button class="b soft" data-calm="${k}" aria-pressed="false">${v.n}</button>`)
        .join("")}<button class="b ghost" data-calm="stop">⏹ Stop</button></div>
      <label class="fx-row small">🔉 <input type="range" class="calm-vol" min="0" max="100" step="5" value="${+F.calmVol}" aria-label="Lydstyrke for arbejdsro"> 🔊</label>
      <div class="calm-st small muted" aria-live="polite"></div>
      ${F.mute ? `<p class="small warnbox">🤫 Stille time er slået til – lydene kan ikke høres.</p>` : ""}
    </div>`;
  calmPaint();
}
WIDGETS.calm = { n: "🎧 Arbejdsro", f: renderCalm };
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-calm]");
  if (!b) return;
  const k = b.dataset.calm;
  if (k === "stop" || k === CALM_S.kind) return calmStop();
  fxCfg().calm = k;
  save();
  calmStart(k);
});
document.addEventListener("input", (e) => {
  if (!e.target.classList.contains("calm-vol")) return;
  fxCfg().calmVol = +e.target.value;
  qa(".calm-vol").forEach((x) => x !== e.target && (x.value = e.target.value));
  calmSetVol();
  save();
});

