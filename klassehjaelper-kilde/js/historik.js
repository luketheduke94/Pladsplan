
"use strict";
/* Pakke 2 (version 2.38): gruppehistorik og "Hvorfor disse grupper?".
   Bruger kun de tællinger, der findes i forvejen (groups.hist og pairs.hist) – der gemmes intet nyt om eleverne.
   Kun til læreren – intet af det vises på tavlen. */

// Hvor mange gange har to elever været sammen? kind = "g" (grupper) eller "p" (makkere)
function histOf(kind) {
  const c = cls();
  return (kind === "p" ? c.pairs.hist : c.groups.hist) || {};
}
const histN = (H, a, b) => H[pairKey(a, b)] || 0;
// Farvetrin til skemaet: 0, 1, 2, 3+
const histLvl = (n) => (n <= 0 ? 0 : n >= 3 ? 3 : n);

let histKind = "g",
  histSel = "";
function histModal(kind) {
  if (kind) histKind = kind;
  const S = cls().students;
  if (S.length < 2) return toast("Der skal være mindst to elever i klassen.", "info");
  if (!S.includes(histSel)) histSel = "";
  const m = openModal(histHtml(), "wide hist-modal");
  m.onclick = (e) => {
    const k = e.target.closest("[data-hk]");
    if (k) {
      histKind = k.dataset.hk;
      m.innerHTML = histHtml();
      return;
    }
    const s = e.target.closest("[data-hsel]");
    if (s) {
      histSel = histSel === s.dataset.hsel ? "" : s.dataset.hsel;
      m.innerHTML = histHtml();
      return;
    }
    if (e.target.closest("[data-hx]")) closeModal();
  };
  m.onchange = (e) => {
    if (e.target.id === "histPick") {
      histSel = e.target.value;
      m.innerHTML = histHtml();
    }
  };
}
function histHtml() {
  const S = cls().students,
    H = histOf(histKind),
    what = histKind === "p" ? "makkere" : "i gruppe";
  let total = 0,
    max = 0;
  const pairs = [];
  for (let i = 0; i < S.length; i++)
    for (let j = i + 1; j < S.length; j++) {
      const n = histN(H, S[i], S[j]);
      total += n;
      if (n > max) max = n;
      pairs.push([S[i], S[j], n]);
    }
  const never = pairs.filter((p) => !p[2]);
  const head = `<h2 style="margin-top:0">📊 Hvem har været sammen?</h2>
    <div class="seg mini" role="group" aria-label="Vis"><button data-hk="g" class="${histKind === "g" ? "on" : ""}">👥 Grupper</button><button data-hk="p" class="${histKind === "p" ? "on" : ""}">🃏 Makkere</button></div>`;
  if (!total)
    return `${head}<p class="empty-s" style="margin-top:12px">Der er ingen historik endnu. Den kommer, når du laver ${histKind === "p" ? "makkere" : "grupper"} og bruger dem.</p><div class="row" style="justify-content:flex-end"><button class="b save" data-hx>Luk</button></div>`;
  // skemaet: én række og én kolonne pr. elev
  const short = (n) => esc(n.length > 4 ? n.slice(0, 3) + "." : n);
  const cell = (a, b) => {
    if (a === b) return `<td class="hm-self"></td>`;
    const n = histN(H, a, b),
      on = histSel && (a === histSel || b === histSel);
    return `<td class="hm-c hm-${histLvl(n)}${on ? " hm-on" : ""}" title="${esc(a)} og ${esc(b)}: ${n ? n + (n === 1 ? " gang" : " gange") : "aldrig"}">${n || ""}</td>`;
  };
  const grid = `<div class="hm-wrap"><table class="hm"><thead><tr><th></th>${S.map((n) => `<th scope="col" title="${esc(n)}"><button class="hm-h ${histSel === n ? "on" : ""}" data-hsel="${esc(n)}">${short(n)}</button></th>`).join("")}</tr></thead><tbody>${S.map(
    (a) => `<tr><th scope="row"><button class="hm-h ${histSel === a ? "on" : ""}" data-hsel="${esc(a)}">${esc(a)}</button></th>${S.map((b) => cell(a, b)).join("")}</tr>`,
  ).join("")}</tbody></table></div>
    <div class="hm-legend small"><span><i class="hm-0"></i>aldrig</span><span><i class="hm-1"></i>1 gang</span><span><i class="hm-2"></i>2 gange</span><span><i class="hm-3"></i>3 eller flere</span></div>`;
  // én elev: hvem oftest, og hvem aldrig
  let one = "";
  if (histSel) {
    const L = S.filter((n) => n !== histSel)
      .map((n) => [n, histN(H, histSel, n)])
      .sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], "da"));
    const most = L.filter((x) => x[1] > 0).slice(0, 5),
      nv = L.filter((x) => !x[1]);
    one = `<div class="card hm-one"><h3>${esc(histSel)}</h3>
      <p><b>Oftest ${what}:</b> ${most.length ? most.map((x) => `${esc(x[0])} (${x[1]})`).join(", ") : "–"}</p>
      <p><b>Aldrig ${what}:</b> ${nv.length ? nv.map((x) => esc(x[0])).join(", ") : "Har været sammen med alle 🎉"}</p></div>`;
  }
  const pick = `<label class="small">Vælg en elev: <select id="histPick"><option value="">–</option>${S.map((n) => `<option ${n === histSel ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label>`;
  const nvTxt = never.length
    ? `<details class="hm-never"><summary><b>${never.length} par</b> har aldrig været ${what} sammen</summary><p class="small">${never
        .slice(0, 300)
        .map((p) => `${esc(p[0])} · ${esc(p[1])}`)
        .join(", ")}${never.length > 300 ? " …" : ""}</p></details>`
    : `<p class="small">Alle har været ${what} med alle 🎉</p>`;
  return `${head}
    <p class="small muted" style="margin:8px 0">Tallene viser, hvor mange gange to elever har været ${what} sammen i dette skoleår. Klik på et navn for at fremhæve eleven. Historikken slettes ved “Afslut skoleåret”.</p>
    <div class="row" style="gap:8px;flex-wrap:wrap;margin-bottom:8px">${pick}</div>
    ${one}${grid}${nvTxt}
    <div class="row" style="justify-content:flex-end;margin-top:8px"><button class="b save" data-hx>Luk</button></div>`;
}

/* ---------- Hvorfor disse grupper? ---------- */
function groupsExplain(sets) {
  const c = cls(),
    G = c.groups,
    H = G.hist || {};
  sets = sets || groupsShown().sets;
  const out = [];
  const nonEmpty = sets.filter((g) => g.length);
  if (!nonEmpty.length) return out;
  // størrelse
  const sz = nonEmpty.map((g) => g.length),
    lo = Math.min(...sz),
    hi = Math.max(...sz);
  const fc = G.fromCourse && c.courses.find((x) => x.id === G.fromCourse);
  out.push({
    i: "👥",
    t: `${nonEmpty.length} grupper med ${lo === hi ? lo : lo + "–" + hi} elever.`,
    s: fc
      ? `Det er de faste grupper fra forløbet “${fc.title}”.`
      : G.mode === "count"
        ? `Du har valgt ${G.val} grupper under Grupper.`
        : `Du har valgt ${G.val} elever pr. gruppe under Grupper${lo !== hi ? ", så nogle grupper får en mere eller mindre, når det ikke går op" : ""}.`,
  });
  // nye og gentagne par (de nuværende grupper tæller selv med i historikken, så de trækkes fra)
  const self = G.histIn && G.sets && setKey(G.sets) === G.histIn ? 1 : 0;
  let all = 0,
    fresh = 0;
  const again = [];
  nonEmpty.forEach((g) => {
    for (let i = 0; i < g.length; i++)
      for (let j = i + 1; j < g.length; j++) {
        all++;
        const n = Math.max(0, histN(H, g[i], g[j]) - self);
        if (!n) fresh++;
        else again.push([g[i], g[j], n]);
      }
  });
  again.sort((x, y) => y[2] - x[2]);
  out.push({
    i: "✨",
    t: all ? `${fresh} af ${all} par har ikke været i gruppe sammen før.` : "Ingen par endnu.",
    s: again.length
      ? `Har været sammen før: ${again
          .slice(0, 6)
          .map((x) => `${x[0]} og ${x[1]} (${x[2]} ${x[2] === 1 ? "gang" : "gange"})`)
          .join(", ")}${again.length > 6 ? ` og ${again.length - 6} par mere` : ""}.`
      : all
        ? "Alle par er nye."
        : "",
  });
  // regler
  const gi = {};
  nonEmpty.forEach((g, k) => g.forEach((n) => (gi[n] = k)));
  const av = grpAvoid().filter((p) => gi[p[0]] !== undefined && gi[p[1]] !== undefined);
  const tg = grpTogether().filter((p) => gi[p[0]] !== undefined && gi[p[1]] !== undefined);
  const avBad = av.filter((p) => gi[p[0]] === gi[p[1]]),
    tgOk = tg.filter((p) => gi[p[0]] === gi[p[1]]),
    tgBad = tg.filter((p) => gi[p[0]] !== gi[p[1]]);
  if (av.length)
    out.push({
      i: avBad.length ? "⚠️" : "🚫",
      t: avBad.length ? `${av.length - avBad.length} af ${av.length} “må ikke være sammen”-regler er overholdt.` : av.length === 1 ? "“Må ikke være sammen”-reglen er overholdt." : `Alle ${av.length} “må ikke være sammen”-regler er overholdt.`,
      s: avBad.length ? `Ikke overholdt: ${avBad.map((p) => `${p[0]} og ${p[1]}`).join(", ")}. Byt selv, eller lav nye grupper.` : "",
    });
  if (tg.length)
    out.push({
      i: tgBad.length ? "⚠️" : "🤝",
      t: tgOk.length ? `${tgOk.map((p) => `${p[0]} og ${p[1]}`).join(", ")} er sammen, fordi de skal være sammen.` : "Ingen af “skal være sammen”-reglerne er overholdt.",
      s: tgBad.length ? `Ikke sammen: ${tgBad.map((p) => `${p[0]} og ${p[1]}`).join(", ")}.` : "",
    });
  if (!av.length && !tg.length) out.push({ i: "📏", t: "Der er ingen regler for, hvem der må eller skal være sammen.", s: "Regler kan sættes under Regler i Grupper." });
  // fravær
  const ab = absentToday().filter((n) => gi[n] !== undefined);
  if (ab.length)
    out.push({
      i: "🚪",
      t: `Fraværende i dag: ${ab.join(", ")}.`,
      s: day().regroup ? "“Genfordel fraværende” er slået til, så de grupper, der mangler elever, er fyldt op med elever fra andre grupper i dag." : "De står med overstregning i deres gruppe. Rollerne går på omgang blandt dem, der er her.",
    });
  // sådan blev de lavet
  out.push({
    i: "🎲",
    t: "Sådan laves nye grupper:",
    s: "Klassehjælper prøver 600 tilfældige fordelinger og vælger den, der først og fremmest overholder reglerne og dernæst sætter færrest sammen, der har været i gruppe før. Har du selv byttet elever, er det din fordeling, der står her.",
  });
  return out;
}
function groupsExplainModal() {
  const G = cls().groups;
  if (!G.sets || !G.sets.length) return toast("Lav grupper først.", "info");
  const L = groupsExplain();
  const m = openModal(
    `<h2 style="margin-top:0">ℹ️ Hvorfor disse grupper?</h2>
    <div class="gx">${L.map((x) => `<div class="gx-r"><span class="gx-i">${x.i}</span><div><b>${esc(x.t)}</b>${x.s ? `<p>${esc(x.s)}</p>` : ""}</div></div>`).join("")}</div>
    <div class="row" style="margin-top:12px"><button class="b soft" data-gx="hist">📊 Se hele historikken</button><span class="sp"></span><button class="b save" data-gx="close">Luk</button></div>`,
    "gx-modal",
  );
  m.onclick = (e) => {
    const b = e.target.closest("[data-gx]");
    if (!b) return;
    if (b.dataset.gx === "hist") return histModal("g");
    closeModal();
  };
}

