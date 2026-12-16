
"use strict";
/* Forløbsplan: indlæs en fil eller et link og vis det som en farverig tidslinje uge for uge. */

let flSel = null,
  flHold = "all", // hvilket hold/fag der vises i oversigten
  flEdit = false,
  flDraft = null;
const FIELDS = [
  ["goals", "🎯", "Mål"],
  ["acts", "✏️", "Aktiviteter"],
  ["mats", "📚", "Materialer"],
  ["hw", "🏠", "Lektier"],
  ["glos", "🔤", "Gloser"],
  ["notes", "📝", "Noter"],
];
const course = () => cls().courses.find((c) => c.id === flSel);
const curW = () => isoWeek().w;
function weeksInYear(y) {
  return isoWeek(new Date(y, 11, 28)).w;
}
function nextWeek(w, base) {
  const y = weekYear(w, base);
  return w >= weeksInYear(y) ? 1 : w + 1;
}
function courseWeeks(c) {
  const ws = c.items.filter((i) => i.week).map((i) => i.week);
  if (!ws.length) return null;
  ws.sort((a, b) => weekOrder(a) - weekOrder(b));
  const last = c.items.reduce(
    (m, i) => (i.week2 && weekOrder(i.week2) > weekOrder(m) ? i.week2 : m),
    ws.at(-1),
  );
  return [ws[0], last];
}
function inWeek(it, w) {
  if (!it.week) return false;
  if (it.week === w) return true;
  return it.week2 && weekOrder(it.week) <= weekOrder(w) && weekOrder(w) <= weekOrder(it.week2);
}

/* ---------- hold / fag ----------
   En klasse kan have flere hold (fx Engelsk, Historie, Kristendomskundskab). Hvert forløb og
   hver årsplan hører til ét hold, og oversigten kan vise ét hold ad gangen. */
const HOLD_COLORS = ["#3d8bff", "#ff7a59", "#1fb985", "#a46bff", "#f5a524", "#ff5fa2", "#14b8c4", "#7c8a2e"];
const holds = () => cls().holds;
const holdOf = (c) => holds().find((h) => h.id === c.hold) || null;
const holdName = (c) => (holdOf(c) ? holdOf(c).name : "");
// Gæt holdet ud fra planens navn eller filnavn ("Forløbsplan dansk 7. kl." → Dansk)
function holdGuess(...texts) {
  const t = texts.join(" ").toLowerCase();
  return holds().find((h) => {
    const n = h.name.toLowerCase();
    const first = n.split(/[\s–—-]+/)[0];
    return t.includes(n) || (first.length >= 4 && t.includes(first));
  });
}
async function holdNew(nameIn) {
  const name = nameIn || (await textBox("Navn på holdet eller faget:", "", "Opret", "fx Engelsk, Historie, Dansk – hold 2"));
  if (!name) return null;
  if (holds().some((h) => h.name.toLowerCase() === name.toLowerCase()))
    return holds().find((h) => h.name.toLowerCase() === name.toLowerCase());
  checkpoint();
  const h = { id: uid(), name, color: HOLD_COLORS[holds().length % HOLD_COLORS.length] };
  holds().push(h);
  // forløb uden hold, hvis navn passer, kommer automatisk med
  const moved = cls().courses.filter(
    (c) => !c.hold && holdGuess.call(null, c.title, (c.source && c.source.name) || "") === h,
  );
  moved.forEach((c) => (c.hold = h.id));
  save();
  if (moved.length) toast(`Holdet “${esc(name)}” er oprettet, og ${moved.length} forløb er lagt ind i det.`);
  else toast(`Holdet “${esc(name)}” er oprettet.`);
  return h;
}
const holdSelect = (id, cur, extra = "") =>
  `<select id="${id}" ${extra}><option value="">– Uden hold –</option>${holds()
    .map((h) => `<option value="${h.id}" ${h.id === cur ? "selected" : ""}>${esc(h.name)}</option>`)
    .join("")}<option value="__new">➕ Nyt hold …</option></select>`;

/* ---------- årsplan + forløbsplaner ----------
   En årsplan (c.year) kan få forløbsplaner lagt ind løbende. En forløbsplan erstatter
   årsplanens linjer i sine uger; årsplanens emne bliver stående som overskrift.
   Hver indlæst forløbsplan er en "del" (c.parts) og kan fjernes igen, så årsplanen kommer tilbage. */
let flIntoPref = null,
  flHoldPref = null; // holdet, man stod i, da man trykkede "Nyt forløb" // årsplanen, man stod i, da man trykkede "Læg en forløbsplan ind"
function weeksOf(it) {
  if (!it.week) return [];
  const out = [it.week];
  if (it.week2) {
    const base = schoolYearStart();
    for (let x = it.week, n = 0; x !== it.week2 && n < 60; n++) {
      x = nextWeek(x, base);
      out.push(x);
    }
  }
  return out;
}
// "Reklamer v2.docx", "Reklamer (1).docx" og "Reklamer - rettet.pdf" er den samme plan
const partKey = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/\.[a-z0-9]{2,5}$/, "")
    .replace(/[\s_\-–]*(\(\d+\)|v\d+|version\s*\d+|ny|nyeste|rettet|opdateret|endelig|kopi|copy)$/g, "")
    .replace(/[^a-zæøå0-9]+/g, "");
// Hvor passer en ny plan bedst ind? → { yc, part (ny udgave af), weeks, hits (årsplanens linjer) }
function yearMatch(plan, source, yc, hold) {
  const W = new Set();
  plan.items.forEach((it) => weeksOf(it).forEach((w) => W.add(w)));
  const key = partKey((source && source.name) || plan.title);
  const cand = yc ? [yc] : cls().courses.filter((c) => c.year && (hold == null || (c.hold || "") === hold));
  let best = null;
  cand.forEach((c) => {
    const part = (c.parts || []).find((pt) => pt.key === key) || null;
    const hits = c.items.filter((it) => !it.src && weeksOf(it).some((w) => W.has(w)));
    const score = (part ? 1000 : 0) + hits.length;
    if (!best || score > best.score) best = { yc: c, part, hits, score };
  });
  if (!best) return null;
  const ws = [...W].sort((a, b) => weekOrder(a) - weekOrder(b));
  best.weeks = ws;
  best.topics = [...new Set(best.hits.map((h) => h.topic || h.title).filter(Boolean))];
  return best;
}
function yearMatchTxt(m) {
  if (!m) return "";
  const ws = m.weeks;
  const span = ws.length ? `uge ${ws[0]}${ws.length > 1 ? "–" + ws.at(-1) : ""}` : "ingen uger";
  return `${m.part ? `🔁 Ny udgave af “${esc(m.part.name)}” – den gamle bliver erstattet. ` : ""}Erstatter ${span} i “${esc(m.yc.title)}”${m.topics.length ? ` (${m.topics.slice(0, 3).map(esc).join(", ")}${m.topics.length > 3 ? " …" : ""})` : ""}. Årsplanens emne bliver stående som overskrift.`;
}
// Ugerne en forløbsplan dækker
function partWeeks(yc, pt) {
  if (pt.ws) return pt.ws;
  const W = new Set();
  yc.items.filter((it) => it.src === pt.id).forEach((it) => weeksOf(it).forEach((w) => W.add(w)));
  return [...W];
}
// Årsplanens egne linjer = deres oprindelige uger minus de uger, som forløbsplanerne dækker.
// Linjer, der er helt dækket, ligger gemt i yc.hiddenYear, så de kan komme tilbage igen.
function yearRecalc(yc) {
  yc.hiddenYear = yc.hiddenYear || [];
  // planer lagt ind med en ældre udgave (part.replaced / it._cut)
  (yc.parts || []).forEach((pt) => {
    if (!pt.replaced) return;
    pt.replaced.forEach((r) => {
      const cur = yc.items.find((it) => it.id === r.id) || yc.hiddenYear.find((it) => it.id === r.id);
      if (cur) {
        if (!cur._orig) cur._orig = { week: r.week, week2: r.week2 || null };
      } else {
        delete r._cut;
        r._orig = { week: r.week, week2: r.week2 || null };
        yc.hiddenYear.push(r);
      }
    });
    delete pt.replaced;
  });
  yc.items.forEach((it) => delete it._cut);
  const W = new Set();
  (yc.parts || []).forEach((pt) => partWeeks(yc, pt).forEach((w) => W.add(w)));
  const pool = [...yc.items.filter((it) => !it.src && it._orig), ...yc.hiddenYear];
  yc.items = yc.items.filter((it) => it.src || !it._orig);
  yc.hiddenYear = [];
  const seen = new Set();
  pool.forEach((it) => {
    if (seen.has(it.id)) return;
    seen.add(it.id);
    const all = weeksOf(it._orig);
    const rest = all.filter((w) => !W.has(w));
    if (rest.length === all.length) {
      it.week = it._orig.week;
      it.week2 = it._orig.week2 || null;
      delete it._orig;
      yc.items.push(it);
    } else if (!rest.length) yc.hiddenYear.push(it);
    else {
      it.week = rest[0];
      it.week2 = rest.length > 1 ? rest.at(-1) : null;
      yc.items.push(it);
    }
  });
  yc.items.sort((a, b) => (a.week ? weekOrder(a.week) : 999) - (b.week ? weekOrder(b.week) : 999));
}
function mergeIntoYear(yc, plan, source, author) {
  yc.parts = yc.parts || [];
  yearRecalc(yc);
  const m = yearMatch(plan, source, yc);
  // en ny udgave: tag den gamle ud først
  if (m.part) removePart(yc, m.part, true);
  const W = new Set();
  plan.items.forEach((it) => weeksOf(it).forEach((w) => W.add(w)));
  const part = {
    id: uid(),
    key: partKey((source && source.name) || plan.title),
    name: (source && source.name) || plan.title,
    title: plan.title,
    author,
    at: today(),
    ws: [...W],
  };
  // årsplanens emne i de uger bliver overskrift for forløbsplanens punkter
  const topicAt = {};
  [...yc.items.filter((it) => !it.src), ...(yc.hiddenYear || [])].forEach((it) => {
    const o = it._orig || it;
    weeksOf(o).forEach((w) => W.has(w) && (topicAt[w] = topicAt[w] || it.topic || it.title));
    if (weeksOf(o).some((w) => W.has(w)) && !it._orig) it._orig = { week: it.week, week2: it.week2 || null };
  });
  const fallback = Object.values(topicAt)[0] || plan.title;
  plan.items.forEach((it) => {
    it.src = part.id;
    if (!it.topic) it.topic = topicAt[it.week] || fallback;
  });
  const ws = [...W].sort((a, b) => weekOrder(a) - weekOrder(b));
  part.weeks = ws.length ? [ws[0], ws.at(-1)] : null;
  yc.items.push(...plan.items);
  yc.parts.push(part);
  yearRecalc(yc);
  return { part, replacedOld: !!m.part };
}
function removePart(yc, part, quiet) {
  yearRecalc(yc); // sørg for, at ældre planer er lavet om først
  yc.items = yc.items.filter((it) => it.src !== part.id);
  yc.parts = yc.parts.filter((p) => p !== part);
  yearRecalc(yc);
  if (!quiet) toast(`“${esc(part.name)}” er taget ud. Årsplanen er tilbage i de uger.`);
}

/* ---------- ret planer, der er indlæst med en ældre udgave ---------- */
// - en besked ved ugenummeret ("JK skiferie") var blevet til et emne for resten af planen
// - samme tekst alle dage ("Teaterblok" mandag, tirsdag, onsdag) bliver ét punkt
function fixCourse(c) {
  if ((c._fx || 0) >= 2) return false;
  // titler sat sammen af tre eller flere dage ("a · b · c · d") → kun den første
  c.items.forEach((it) => {
    const parts = String(it.title || "").split(" · ");
    if (parts.length >= 3 && dayEntries(it.acts).length >= 3) it.title = parts[0];
  });
  if ((c._fx || 0) >= 1) {
    c._fx = 2;
    return true;
  }
  let good = "";
  c.items.forEach((it) => {
    if (it.topic && isWeekNote(it.topic)) {
      if (it.title === it.topic || !FIELD_KEYS.some((k) => it[k].length)) it.info = it.info || it.topic;
      it.topic = good;
    } else if (it.topic) good = it.topic;
    if (it.acts.length > 1 && it.acts.every((a) => dayHead(a))) {
      const bodies = it.acts.map((a) => dayHead(a).body.join("\n").trim().toLowerCase());
      if (new Set(bodies).size === 1) it.acts = [dayHead(it.acts[0]).body.join("\n").trim()];
    }
  });
  c._fx = 2;
  return true;
}

/* ---------- oversigt over forløb ---------- */
function renderForloeb() {
  if (cls().courses.map(fixCourse).some(Boolean)) save();
  if (flSel && !course()) flSel = null;
  if (flSel) return renderCourse();
  const C = cls();
  let h = `<header class="page"><span class="pico">🗺️</span><div class="ptitle"><h1>Forløb <span class="beta" title="Planer læses automatisk. Alle skriver deres planer forskelligt, så tjek altid resultatet.">Beta</span></h1><p>Hent en forløbsplan fra Word, Excel, PowerPoint, PDF eller et link, og se den som en tidslinje.</p></div>
    <div class="pact">${C.courses.length ? `<button class="b soft" data-fl="fm" title="Hvilke kompetenceområder i Fælles Mål er dækket">🎯 Fælles Mål</button>` : ""}<button class="b soft" data-holplan title="Skolens ferier – bruges i forløb, dukse og pladser">🌴 Ferieplan</button>${C.courses.length ? `<button class="b soft" data-fl="yearov" title="Alle forløb i skoleåret på én tidslinje">📆 Årsoverblik</button>` : ""}<button class="b soft" data-fl="shopen" title="Åbn et forløb, som en kollega har delt (.kh-forloeb)">📥 Åbn delt forløb</button><button class="b fun big" data-fl="new">➕ Nyt forløb</button></div></header>`;
  if (!C.courses.length)
    h += `<div class="card drop-zone" data-fl="new"><div class="hero-ico">📄</div><h2>Træk en fil hertil</h2><p class="muted">… eller klik for at vælge en fil, indsætte et link eller skrive planen selv.</p><div class="fmt-row">${["Word", "Excel", "PowerPoint", "PDF", "Link", "Tekst"].map((f) => `<span class="chip">${f}</span>`).join("")}</div></div>`;
  else {
    const w = curW();
    if (flHold !== "all" && flHold !== "" && !holds().some((x) => x.id === flHold)) flHold = "all";
    const cnt = (id) => C.courses.filter((c) => (c.hold || "") === id).length;
    h += `<div class="hold-bar"><span class="small muted">Hold:</span>
      <button class="hold-chip ${flHold === "all" ? "on" : ""}" data-hold="all">Alle <small>${C.courses.length}</small></button>
      ${holds()
        .map(
          (x) =>
            `<button class="hold-chip ${flHold === x.id ? "on" : ""}" data-hold="${x.id}" style="--hc:${x.color}"><i></i>${esc(x.name)} <small>${cnt(x.id)}</small></button>`,
        )
        .join("")}
      ${holds().length && cnt("") ? `<button class="hold-chip ${flHold === "" ? "on" : ""}" data-hold="">Uden hold <small>${cnt("")}</small></button>` : ""}
      <button class="hold-chip add" data-holdnew>➕ Hold/fag</button>
      ${flHold !== "all" && flHold !== "" ? `<span class="sp"></span><button class="b ghost sm" data-holdren="${flHold}">✏️ Omdøb</button><button class="b ghost sm" data-holddel="${flHold}">🗑 Slet hold</button>` : ""}
    </div>`;
    const shown = C.courses.filter((c) => flHold === "all" || (c.hold || "") === flHold);
    // årsplaner først, og i "Alle" grupperet efter hold
    const order = (c) => (c.year ? 0 : 1);
    const groups =
      flHold === "all" && holds().length
        ? [...holds().map((x) => [x, shown.filter((c) => c.hold === x.id)]), [null, shown.filter((c) => !holdOf(c))]]
        : [[flHold === "all" || flHold === "" ? null : holds().find((x) => x.id === flHold), shown]];
    h += groups
      .filter(([, cs]) => cs.length || groups.length === 1)
      .map(
        ([hd, cs]) =>
          `${groups.length > 1 ? `<h3 class="hold-h" style="--hc:${hd ? hd.color : "#9aa0b4"}"><i></i>${hd ? esc(hd.name) : "Uden hold"}</h3>` : ""}<div class="fl-list">${cs
            .slice()
            .sort((a, b) => order(a) - order(b))
            .map((c) => courseCardHtml(c, C.courses.indexOf(c), w))
            .join("")}<button class="fl-card add" data-fl="new" data-newhold="${hd ? hd.id : ""}"><span class="hero-ico">➕</span><b>${hd ? "Nyt forløb i " + esc(hd.name) : "Nyt forløb"}</b><span class="small muted">Fil, link eller tekst</span></button></div>`,
      )
      .join("");
  }
  $("flBody").innerHTML = h;
}
function courseCardHtml(c, i, w) {
  const r = courseWeeks(c);
  const col = c.color || COLORS[(i * 5) % COLORS.length];
  const now = c.items.filter((it) => inWeek(it, w));
  let prog = 0;
  if (r)
    prog = clamp((weekOrder(w) - weekOrder(r[0]) + 0.5) / (weekOrder(r[1]) - weekOrder(r[0]) + 1), 0, 1);
  return `<button class="fl-card" data-flopen="${c.id}" style="--gc:${col};--gs:${SOFT(col)}">
    <span class="fl-band"></span><b>${c.year ? "📅 " : ""}${esc(c.title)}</b>
    <span class="small muted">${c.year ? "Årsplan · " : ""}${r ? `Uge ${r[0]}${r[1] !== r[0] ? "–" + r[1] : ""}` : "Ingen uger"} · ${c.items.length} punkter</span>
    ${now.length ? `<span class="fl-now">Denne uge: ${esc(now[0].title)}</span>` : ""}
    ${r ? `<span class="fl-prog"><i style="width:${prog * 100}%"></i></span>` : ""}</button>`;
}
RENDER.forloeb = renderForloeb;

/* ---------- nyt forløb ---------- */
function newCourseModal() {
  const m = openModal(
    `<h2 style="margin-top:0">Nyt forløb <span class="beta">Beta</span></h2><p class="small muted" style="margin-top:-6px">Planen læses automatisk. Du ser altid resultatet og kan rette det, før det gemmes.</p>
    <div class="src-grid">
      <label class="src"><span>📄</span><b>Upload fil</b><small>Word, Excel, PowerPoint, PDF, tekst</small><input type="file" id="flFile" hidden accept=".docx,.xlsx,.pptx,.pdf,.odt,.txt,.md,.csv,.tsv,.html,.htm,.doc,.xls,.ppt"></label>
      <button class="src" data-src="link"><span>🔗</span><b>Link</b><small>Google Docs (delt med alle med linket)</small></button>
      <button class="src" data-src="text"><span>📋</span><b>Indsæt tekst</b><small>Kopiér planen fra et andet sted</small></button>
      <button class="src" data-src="blank"><span>✏️</span><b>Tom plan</b><small>Skriv punkterne selv</small></button>
    </div><div id="srcMore"></div>
    <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="b ghost" data-x="0">Luk</button></div>`,
    "wide",
  );
  $("flFile").onchange = (e) => e.target.files[0] && importFile(e.target.files[0]);
  m.onclick = (e) => {
    if (e.target.closest("[data-x]")) return closeModal();
    const s = e.target.closest("[data-src]");
    if (!s) return;
    const k = s.dataset.src;
    if (k === "blank") {
      const it = newItem("Første lektion");
      it.week = curW();
      return showPreview({ title: "Nyt forløb", about: newItem(), items: [it] }, { kind: "blank" });
    }
    if (k === "link")
      $("srcMore").innerHTML =
        `<div class="card inset"><label class="field"><span>Link til forløbsplanen</span><input type="url" id="flUrl" placeholder="https://…" style="width:100%"></label>
      <p class="small muted">Et Google-dokument skal være delt med <b>“Alle med linket”</b>. Hvis Google ikke vil udlevere indholdet, gemmes linket på planen, og du kan i stedet downloade dokumentet som Word eller PDF og uploade det.</p>
      <div class="row" style="justify-content:flex-end"><button class="b primary" id="flUrlGo">Hent</button></div></div>`;
    if (k === "text")
      $("srcMore").innerHTML =
        `<div class="card inset"><textarea id="flText" class="short" style="height:220px" placeholder="Uge 47: Introduktion&#10;Mål: …&#10;&#10;Uge 48: …"></textarea>
      <div class="row" style="justify-content:flex-end;margin-top:8px"><button class="b primary" id="flTextGo">Lav plan</button></div></div>`;
    const go = $("flUrlGo") || $("flTextGo");
    if (go) {
      (k === "link" ? $("flUrl") : $("flText")).focus();
      go.onclick =
        k === "link"
          ? () => importLink($("flUrl").value.trim())
          : () => importText($("flText").value);
    }
  };
}
function busy(msg) {
  openModal(
    `<div class="center" style="padding:32px"><div class="spinner"></div><b>${msg}</b></div>`,
    "small",
  );
}
async function importFile(f) {
  busy("Læser " + esc(f.name) + " …");
  try {
    const blocks = await readFileBlocks(f);
    const plan = blocksToPlan(blocks, f.name.replace(/\.[^.]+$/, ""));
    showPreview(plan, { kind: "file", name: f.name });
  } catch (err) {
    console.error(err);
    openModal(
      `<h3>Filen kunne ikke læses</h3><p>${esc(err.message)}.</p><div class="row" style="justify-content:flex-end"><button class="b primary" data-act="newCourse">Prøv igen</button></div>`,
      "small",
    );
  }
}
async function importLink(url) {
  if (!/^https?:\/\//i.test(url)) return toast("Indsæt et link, der starter med https://", "warn");
  busy("Henter linket …");
  try {
    const r = await fetchLinkBlocks(url);
    const plan = blocksToPlan(r.blocks, r.title || "Forløb fra link");
    showPreview(plan, { kind: "link", link: url });
  } catch (err) {
    const it = newItem("Åbn forløbsplanen");
    it.links = [url];
    it.week = curW();
    showPreview(
      { title: "Forløb fra link", about: newItem(), items: [it] },
      { kind: "link", link: url },
      `<div class="warnbox"><b>Indholdet kunne ikke hentes.</b> Af sikkerhedshensyn henter Klassehjælper kun direkte fra Google Docs, og Google tillader det ikke altid. Linket er gemt på planen. Download dokumentet som Word eller PDF (i Google Docs: <i>Filer → Download</i>) og upload det, så laves planen automatisk.</div>`,
    );
  }
}
function importText(s) {
  if (!s.trim()) return toast("Indsæt teksten først.", "warn");
  const blocks =
    /\t/.test(s) && s.split("\n").filter((l) => l.includes("\t")).length > 2
      ? csvBlocks(s)
      : textBlocks(s);
  showPreview(blocksToPlan(blocks, "Nyt forløb"), { kind: "text" });
}

/* ---------- forhåndsvisning: titel og fordeling på uger ---------- */
const $pvHoldInit = (plan, source) =>
  flHoldPref != null
    ? flHoldPref
    : flHold !== "all"
      ? flHold
      : (holdGuess(plan.fag || "", plan.title, (source && source.name) || "") || {}).id || "";
// "Gem som": selvstændigt forløb, årsplan eller forløbsplan i en årsplan (for det valgte hold)
function pvAsHtml(plan, source, hold, keep) {
  const years = cls().courses.filter((c) => c.year && (c.hold || "") === (hold || ""));
  const pref = years.find((c) => c.id === flIntoPref);
  const m = years.length ? yearMatch(plan, source, pref, hold || "") : null;
  const into = m && (pref || m.part || m.hits.length);
  const sel = keep && (keep !== "into" || years.length) ? keep : into ? "into" : "new";
  return `<div class="card inset"><b>💾 Gem som</b>
    <label class="chk small"><input type="radio" name="pvAs" value="new" ${sel === "new" ? "checked" : ""}> Et selvstændigt forløb</label>
    <label class="chk small"><input type="radio" name="pvAs" value="year" ${sel === "year" ? "checked" : ""}> En årsplan – så kan du lægge forløbsplaner ind i den løbende</label>
    ${
      years.length
        ? `<label class="chk small"><input type="radio" name="pvAs" value="into" ${sel === "into" ? "checked" : ""}> En forløbsplan i årsplanen
        <select id="pvInto">${years.map((c) => `<option value="${c.id}" ${m && m.yc === c ? "selected" : ""}>${esc(c.title)}</option>`).join("")}</select></label>
        <p class="small muted" id="pvIntoTxt" style="margin:4px 0 0 24px">${yearMatchTxt(m)}</p>`
        : ""
    }</div>`;
}
function showPreview(plan, source, note = "") {
  flDraft = { plan, source };
  const withW = plan.items.filter((i) => i.week).length;
  const lessons = plan.items.filter((i) => i.lesson).length;
  const m = openModal(
    `<h2 style="margin-top:0">${plan.items.length} ${plan.items.length === 1 ? "punkt" : "punkter"} fundet</h2>${note}
    <label class="field"><span>Navn på forløbet</span><input type="text" id="pvTitle" value="${esc(plan.title)}" style="width:100%"></label>
    <div class="fields">
      <label class="field" style="flex:1"><span>Skrevet af</span><input type="text" id="pvAuthor" value="${esc(plan.author || "")}" placeholder="fx MØ" style="width:100%"></label>
      ${(plan.teachers || []).length ? `<div class="field"><span>Lærere nævnt i planen</span><div class="row">${plan.teachers.map((t) => `<span class="chip">👤 ${esc(t)}</span>`).join("")}</div></div>` : ""}
    </div>
    ${
      (plan.topics || []).length >= 2
        ? `<div class="card inset"><b>🧩 Planen har ${plan.topics.length} emner</b>
        <div class="row small muted" style="margin:4px 0 8px">${plan.topics.map((t) => `<span class="chip topic">${esc(t)}</span>`).join("")}</div>
        <label class="chk small"><input type="radio" name="pvSplit" value="one" checked> Én plan med emnerne som afsnit</label>
        <label class="chk small"><input type="radio" name="pvSplit" value="many"> Ét forløb pr. emne (${plan.topics.length} forløb)</label></div>`
        : ""
    }
    <div class="card inset">${
      withW
        ? `<b>📅 Ugerne er fundet i ${source.kind === "file" ? "filen" : "teksten"}</b> <span class="small muted">(${withW} af ${plan.items.length} punkter har en uge)</span>
          ${withW < plan.items.length ? `<label class="chk small" style="margin-top:8px"><input type="checkbox" id="pvFill" checked> Fordel punkter uden uge efter de andre</label>` : ""}`
        : `<b>📅 Fordel på uger</b><div class="fields" style="margin-top:8px">
          <label class="field"><span>Start i uge</span><input type="number" id="pvStart" min="1" max="53" value="${curW()}"></label>
          <label class="field"><span>${lessons ? "Lektioner" : "Punkter"} pr. uge</span><input type="number" id="pvPer" min="1" max="10" value="1"></label>
          <label class="field" style="flex:1"><span>Spring over (ferieuger fra <a href="#" data-holplan>ferieplanen</a>)</span><input type="text" id="pvHol" placeholder="fx 52, 1, 7" value="${esc(holWeeksStr())}" style="width:100%"></label></div>
          <label class="chk small"><input type="checkbox" id="pvNoWeeks"> Brug ikke uger – bare en liste</label>`
    }</div>
    <div class="card inset"><label class="field" style="margin:0"><span>👥 Hold/fag</span>${holdSelect(
      "pvHold",
      flHoldPref != null
        ? flHoldPref
        : flHold !== "all"
          ? flHold
          : (holdGuess(plan.fag || "", plan.title, (source && source.name) || "") || {}).id || "",
    )}<input type="text" id="pvHoldNew" placeholder="Navn på det nye hold, fx Dansk" hidden style="margin-top:8px"></label></div>
    <div id="pvAsBox">${pvAsHtml(plan, source, $pvHoldInit(plan, source))}</div>
    <div class="pv-list">${plan.items
      .slice(0, 40)
      .map(
        (it) =>
          `<div><span class="chip">${it.week ? "Uge " + it.week + (it.week2 ? "–" + it.week2 : "") : it.lesson ? "Lektion " + it.lesson : "–"}</span> <b>${esc(it.title)}</b> <span class="small muted">${FIELDS.map(([k, i]) => ((it[k] || []).length ? i + it[k].length : "")).join(" ")}${it.links.length ? " 🔗" + it.links.length : ""}</span></div>`,
      )
      .join(
        "",
      )}${plan.items.length > 40 ? `<div class="small muted">… og ${plan.items.length - 40} mere</div>` : ""}</div>
    <p class="small muted">Du kan rette alt bagefter.</p>
    <div class="row" style="justify-content:flex-end"><button class="b ghost" data-x="0">Annullér</button><button class="b primary big" data-x="1">✨ Lav planen</button></div>`,
    "wide",
  );
  flIntoPref = null;
  flHoldPref = null;
  m.addEventListener("change", (e) => {
    if (e.target.id === "pvInto") {
      const yc = cls().courses.find((c) => c.id === $("pvInto").value);
      $("pvIntoTxt").innerHTML = yearMatchTxt(yearMatch(plan, source, yc));
      m.querySelector('input[name="pvAs"][value="into"]').checked = true;
    }
    if (e.target.id === "pvHold") {
      $("pvHoldNew").hidden = e.target.value !== "__new";
      if (e.target.value === "__new") $("pvHoldNew").focus();
      const keep = (m.querySelector('input[name="pvAs"]:checked') || {}).value;
      $("pvAsBox").innerHTML = pvAsHtml(plan, source, e.target.value === "__new" ? "__none" : e.target.value, keep);
    }
  });
  m.onclick = (e) => {
    const x = e.target.closest("[data-x]");
    if (!x) return;
    if (x.dataset.x === "0") return closeModal();
    const p = flDraft.plan;
    p.title = $("pvTitle").value.trim() || p.title;
    if (!withW && !($("pvNoWeeks") && $("pvNoWeeks").checked)) {
      distribute(
        p.items,
        +$("pvStart").value || curW(),
        Math.max(1, +$("pvPer").value || 1),
        ($("pvHol").value.match(/\d+/g) || []).map(Number),
      );
    } else if (withW && $("pvFill") && $("pvFill").checked) {
      let last = null;
      p.items.forEach((it) => (it.week ? (last = it.week) : last && (it.week = last)));
    }
    const author = $("pvAuthor").value.trim();
    let hold = $("pvHold").value;
    if (hold === "__new") {
      const nm = $("pvHoldNew").value.trim();
      if (!nm) return toast("Skriv navnet på det nye hold.", "warn");
      const ex = holds().find((h) => h.name.toLowerCase() === nm.toLowerCase());
      if (ex) hold = ex.id;
      else {
        const hN = { id: uid(), name: nm, color: HOLD_COLORS[holds().length % HOLD_COLORS.length] };
        holds().push(hN);
        hold = hN.id;
      }
    }
    const mk = (title, items, about, i) => ({
      id: uid(),
      title,
      color: COLORS[((cls().courses.length + i) * 5 + 6) % COLORS.length],
      about,
      items,
      author,
      teachers: p.teachers || [],
      source: flDraft.source,
      created: today(),
      fm: (p.fm || []).slice(),
      fag: p.fag || "",
      ...(hold ? { hold } : {}),
    });
    const as = (document.querySelector('input[name="pvAs"]:checked') || {}).value || "new";
    if (as === "into") {
      const yc = cls().courses.find((c) => c.id === $("pvInto").value);
      checkpoint();
      const r = mergeIntoYear(yc, p, flDraft.source, author);
      fmTidyCourse(yc);
      save();
      flSel = yc.id;
      closeModal();
      renderForloeb();
      const ws = r.part.weeks;
      return toast(
        `${r.replacedOld ? "🔁 Den nye udgave har erstattet den gamle. " : ""}“${esc(r.part.name)}” er lagt ind i årsplanen${ws ? ` (uge ${ws[0]}${ws[1] !== ws[0] ? "–" + ws[1] : ""})` : ""}.`,
        "ok",
        6000,
      );
    }
    const split = document.querySelector('input[name="pvSplit"]:checked');
    let made;
    if (split && split.value === "many") {
      const by = new Map();
      p.items.forEach((it) => {
        const k = it.topic || p.title + " (øvrige uger)";
        if (!by.has(k)) by.set(k, []);
        by.get(k).push(it);
      });
      made = [...by.entries()].map(([t, its], i) => mk(t, its, i ? newItem() : p.about, i));
    } else made = [mk(p.title, p.items, p.about, 0)];
    if (as === "year") made.forEach((c) => ((c.year = true), (c.parts = [])));
    made.forEach(fmTidyCourse);
    checkpoint();
    cls().courses.push(...made);
    save();
    flSel = made.length === 1 ? made[0].id : null;
    closeModal();
    renderForloeb();
    toast(made.length === 1 ? "Forløbet er lavet 🎉" : `${made.length} forløb er lavet 🎉`);
  };
}
function distribute(items, start, per, hol) {
  const base = weekOrder(start) <= weekOrder(curW()) + 30 ? schoolYearStart() : schoolYearStart();
  let w = start;
  while (hol.includes(w)) w = nextWeek(w, base);
  let n = 0;
  items.forEach((it) => {
    if (n === per) {
      n = 0;
      do w = nextWeek(w, base);
      while (hol.includes(w));
    }
    it.week = w;
    it.week2 = null;
    n++;
  });
}

/* ---------- tidslinjen ---------- */
/* ---------- materialer og links ----------
   Et materiale som "Gyldendal: Introduction" kobles til et link på tre måder:
   1) et link, du selv har sat på (gælder alle steder i forløbet med samme materiale),
   2) et link i planen, hvis navn eller adresse passer med materialets ord,
   3) ellers – hvis planen har et link til samme sted (fx gyldendal.dk) – en knap, der åbner
      stedet, så man selv kan finde den rigtige side og sætte linket på. */
const PROVIDERS = {
  gyldendal: "gyldendal.dk",
  alinea: "alinea.dk",
  clio: "clioonline.dk",
  systime: "systime.dk",
  youtube: "youtube.com",
  ordbogen: "ordbogen.com",
  sproglinks: "sproglinks.dk",
  skoletube: "skoletube.dk",
  quizlet: "quizlet.com",
  kahoot: "kahoot",
  wordwall: "wordwall.net",
  padlet: "padlet.com",
  canva: "canva.com",
  dr: "dr.dk",
  mitcfu: "mitcfu.dk",
  filmcentralen: "filmcentralen.dk",
  learningapps: "learningapps.org",
  liveworksheets: "liveworksheets.com",
  "in english please": "inenglishplease.dk",
};
const matKey = (s) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const STOP = new Set(
  "og the and med til for fra som der det den en et af på i at a an of to in on with by fil chatten uge lektion".split(
    " ",
  ),
);
// Ord forkortes til de første 5 bogstaver, så "introduktion" og "introduction" passer sammen
const toks = (s) => [
  ...new Set(
    matKey(
      decodeURIComponent(String(s))
        .replace(/https?:\/\/[^/]+/, " ")
        .replace(/[/_.-]+/g, " "),
    )
      .split(" ")
      .filter((w) => (w.length >= 3 || /^\d+$/.test(w)) && !STOP.has(w))
      .map((w) => w.slice(0, 5)),
  ),
];
const hostOf = (u) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch (e) {
    return "";
  }
};
function providerOf(text) {
  const t = text.toLowerCase();
  for (const [k, h] of Object.entries(PROVIDERS))
    if (new RegExp("(^|\\W)" + k + "(\\W|$)").test(t)) return { k, h };
  return null;
}
function courseLinks(c) {
  const out = [],
    seen = new Set();
  [c.about, ...c.items].filter(Boolean).forEach((it) =>
    (it.links || []).forEach((u) => {
      if (seen.has(u)) return;
      seen.add(u);
      out.push({ u, label: (it.ln && it.ln[u]) || "" });
    }),
  );
  return out;
}
function matLink(line, it, c) {
  const key = matKey(line);
  c.matLinks = c.matLinks || {};
  if (c.matLinks[key]) return { u: c.matLinks[key], how: "pinned" };
  // link med samme navn i samme punkt
  for (const u of it.links || []) {
    const l = it.ln && it.ln[u];
    if (l && (matKey(line).includes(matKey(l)) || matKey(l).includes(key)))
      return { u, how: "label" };
  }
  // Ordene i materialet (uden beskrivelse i parentes) skal stort set alle findes i et links navn
  // eller adresse – og hvis materialet nævner et sted (fx Gyldendal), skal linket gå dertil.
  const prov = providerOf(line);
  const mt = toks(line.replace(/\([^)]*\)/g, " ")).filter((w) => !prov || !prov.k.startsWith(w));
  let best = null;
  for (const L of courseLinks(c)) {
    const lt = new Set([...toks(L.label), ...toks(L.u)]);
    const hit = mt.filter((w) => lt.has(w)).length;
    const share = mt.length ? hit / mt.length : 0;
    const provOk = !prov || hostOf(L.u).includes(prov.h.split(".")[0]);
    // …eller alle ord i linkets navn står i materialet ("Verbs – Tenses" i "Verbs Worksheet – Tenses")
    const lab = toks(L.label);
    const labIn = lab.length >= 2 && lab.every((w) => mt.includes(w));
    if (((hit >= 1 && share >= 0.75) || labIn) && provOk && (!best || share > best.score))
      best = { u: L.u, how: "match", score: share };
  }
  if (best) return best;
  // kun stedet kendes (fx gyldendal.dk): tilbyd at åbne det
  if (prov) {
    const L = courseLinks(c).find((x) => hostOf(x.u).includes(prov.h.split(".")[0]));
    let home = L
      ? new URL(L.u).origin + "/"
      : "https://" + (prov.h.includes(".") ? prov.h : prov.h + ".com") + "/";
    return { u: null, find: home, site: hostOf(home) || prov.h };
  }
  return null;
}
function matHtml(line, it, c, big) {
  const m = matLink(line, it, c);
  const pin = big
    ? ""
    : `<button class="mat-pin" data-mpin="${esc(line)}" title="Sæt et link på dette materiale">📌</button>`;
  if (m && m.u)
    return `<a class="mat-link" href="${safeUrl(m.u)}" target="_blank" rel="noopener" title="${esc(m.u)}">${esc(line)} ↗</a><button class="lnk-qr" data-qrshow="${esc(m.u)}" data-qrt="${esc(line.slice(0, 80))}" title="Vis som QR-kode på tavlen" aria-label="Vis som QR-kode på tavlen">🔳</button>${pin}`;
  if (m && m.find && !big)
    return `${esc(line)} <button class="mat-find" data-mpin="${esc(line)}" title="Find siden på ${esc(m.site)} og sæt linket på">🔍 Find på ${esc(m.site)}</button>`;
  return esc(line) + pin;
}
function itemCard(it, i, c, big) {
  // links, der allerede vises ved et materiale, gentages ikke nederst
  const used = new Set(it.mats.map((l) => (matLink(l, it, c) || {}).u).filter(Boolean));
  const links = it.links
    .filter((u) => !used.has(u))
    .map((u) => {
      const name = (it.ln && it.ln[u]) || hostOf(u) || u;
      return `<a class="lnk" href="${safeUrl(u)}" target="_blank" rel="noopener" title="${esc(u)}">🔗 ${esc(name)}</a><button class="lnk-qr" data-qrshow="${esc(u)}" data-qrt="${esc(name)}" title="Vis som QR-kode på tavlen" aria-label="Vis ${esc(name)} som QR-kode på tavlen">🔳</button>`;
    })
    .join("");
  const val = (k, x) => (k === "mats" ? matHtml(x, it, c, big) : richHtml(x));
  const days = dayEntries(it.acts);
  return `<article class="it" data-it="${it.id}">
    <div class="it-head"><b>${esc(capFirst(it.title))}</b>${it.info && it.info !== it.title ? `<span class="it-info" title="Besked om ugen">📌 ${esc(it.info)}</span>` : ""}${it.lesson ? `<span class="chip">Lektion ${it.lesson}</span>` : ""}${it.date ? `<span class="chip">${esc(it.date)}</span>` : ""}${it.week2 ? `<span class="chip">Uge ${it.week}–${it.week2}</span>` : ""}${fmChips(it.fm)}</div>
    <div class="it-fields">${FIELDS.map(([k, ico, lbl]) =>
      // aktiviteterne vises som klodser (2.54) – udskrift og tavle som før
      k === "acts" && !big && typeof klHtml === "function"
        ? klHtml(it, c)
        : it[k].length
        ? `<div class="it-f f-${k}"><span class="it-l">${ico} ${lbl}</span>${it[k].length === 1 ? `<p>${val(k, it[k][0])}</p>` : `<ul>${it[k].map((x) => `<li>${val(k, x)}</li>`).join("")}</ul>`}</div>`
        : "",
    ).join("")}</div>
    ${links ? `<div class="it-links">${links}</div>` : ""}
    ${
      big
        ? ""
        : `<div class="it-act">${flEdit ? `<button class="icon-btn xs" data-ia="up" title="Flyt op">↑</button><button class="icon-btn xs" data-ia="down" title="Flyt ned">↓</button><button class="icon-btn xs" data-ia="del" title="Slet">🗑</button>` : ""}
          ${
            days.length === 1
              ? `<button class="chip-btn" data-ia="prog" data-day="0" title="Læg ${esc(days[0].d)} i programmet for ${esc(progDayName())}">📋 Til ${esc(progDayName())}</button>`
              : days.length > 1
              ? `<span class="day-pick"><span class="small muted">📋 Til ${esc(progDayName())}:</span>${days.map((d, k) => `<button class="chip-btn ${d.day === keyDate(progKey()).getDay() ? "on" : ""}" data-ia="prog" data-day="${k}" title="Læg ${esc(d.d)} i programmet for ${esc(progDayName())}">${esc(d.d.split(/[\s(]/)[0].slice(0, 3))}</button>`).join("")}<button class="chip-btn" data-ia="prog" title="Hele ugen">Hele ugen</button></span>`
              : `<button class="chip-btn" data-ia="prog" title="Læg aktiviteterne i programmet for ${esc(progDayName())}">📋 Til ${esc(progDayName())}</button>`
          }<button class="chip-btn" data-ia="edit">✏️ Redigér</button>${itemMore(it, c)}</div>`
    }</article>`;
}
// Lektionens øvrige knapper (grupper, CL, quiz, tænkeskema, gloser, tidslinje) samles i ⋯ (2.48)
function itemMore(it, c) {
  const h =
    itemGroupBtn(it, c) +
    (typeof itemClBtn === "function" ? itemClBtn(it) : "") +
    (typeof itemQuizBtn === "function" ? itemQuizBtn(it, c) : "") +
    (typeof itemThinkBtn === "function" ? itemThinkBtn(it) : "") +
    (typeof itemFagBtns === "function" ? itemFagBtns(it) : "") +
    (typeof itemFdBtn === "function" ? itemFdBtn(it) : "");
  if (!h) return "";
  const n = (h.match(/<button/g) || []).length;
  return menuHtml(h, { cls: "it-more", title: `${n} ${n === 1 ? "værktøj" : "værktøjer"} til lektionen` }).replace('title="', `data-n="${n}" title="`);
}
// Sæt link på et materiale. Linket gælder alle steder i forløbet, hvor materialet står.
function pinModal(line) {
  const c = course(),
    key = matKey(line);
  const it0 = c.items.find((x) => x.mats.includes(line)) || c.about;
  const cur = matLink(line, it0, c) || {};
  const prov = providerOf(line);
  const mt = toks(line);
  const sugg = courseLinks(c)
    .map((L) => {
      const lt = new Set([...toks(L.label), ...toks(L.u)]);
      let s = mt.filter((w) => lt.has(w)).length;
      if (prov && hostOf(L.u).includes(prov.h.split(".")[0])) s += 1;
      return { ...L, s };
    })
    .filter((L) => L.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, 6);
  const findUrl = cur.find || (sugg[0] ? new URL(sugg[0].u).origin + "/" : null);
  const m = openModal(
    `<h2 style="margin-top:0">🔗 Link til materiale</h2>
    <p style="margin-top:-4px"><b>${esc(line)}</b></p>
    ${
      findUrl
        ? `<div class="card inset"><b>1. Find siden</b><p class="small" style="margin:4px 0 8px">Åbn ${esc(hostOf(findUrl))}, log ind hvis det kræves, og gå til <b>${esc(line.replace(/^[^:]{2,20}:\s*/, ""))}</b>. Kopiér adressen fra adresselinjen.</p>
          <a class="b soft" href="${safeUrl(findUrl)}" target="_blank" rel="noopener">🔍 Åbn ${esc(hostOf(findUrl))}</a></div>`
        : ""
    }
    <div class="card inset"><b>${findUrl ? "2. " : ""}Sæt adressen ind</b>
      <input type="url" id="pinUrl" placeholder="https://…" value="${esc(c.matLinks && c.matLinks[key] ? c.matLinks[key] : "")}" style="width:100%;margin-top:8px">
      ${sugg.length ? `<div class="small muted" style="margin:8px 0 4px">… eller vælg et link fra planen:</div><div class="pick-list">${sugg.map((L) => `<button class="b ghost small" data-pick="${esc(L.u)}">🔗 ${esc(L.label || hostOf(L.u))} <span class="muted">${esc(L.u.replace(/^https?:\/\//, "").slice(0, 60))}</span></button>`).join("")}</div>` : ""}
    </div>
    <p class="small muted">Linket bliver sat på alle punkter i forløbet, hvor “${esc(line)}” står.</p>
    <div class="row" style="justify-content:flex-end">${c.matLinks && c.matLinks[key] ? `<button class="b ghost danger" data-x="del">Fjern link</button>` : ""}<span class="sp"></span><button class="b ghost" data-x="0">Annullér</button><button class="b save" data-x="1">Gem link</button></div>`,
    "wide",
  );
  setTimeout(() => $("pinUrl").focus(), 50);
  m.onclick = (e) => {
    const p = e.target.closest("[data-pick]");
    if (p) $("pinUrl").value = p.dataset.pick;
    const x = e.target.closest("[data-x]");
    if (!x) return;
    if (x.dataset.x === "1") {
      const u = $("pinUrl").value.trim();
      if (!/^https?:\/\/\S+$/.test(u))
        return toast("Sæt en adresse ind, der starter med https://", "warn");
      checkpoint();
      c.matLinks = c.matLinks || {};
      c.matLinks[key] = u;
      save();
      toast("Linket er sat på “" + esc(line) + "”.");
    }
    if (x.dataset.x === "del") {
      checkpoint();
      delete c.matLinks[key];
      save();
    }
    closeModal();
    renderCourse();
  };
}
function weekGroups(c) {
  const groups = new Map();
  c.items.forEach((it) => {
    const k = it.week || 0;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(it);
  });
  return [...groups.entries()].sort(
    (a, b) => (a[0] === 0) - (b[0] === 0) || weekOrder(a[0]) - weekOrder(b[0]),
  );
}
function renderCourse() {
  const c = course(),
    w = curW();
  // ældre forløb kan mangle felter i "Om forløbet" og på punkterne
  const fill = (o) => {
    for (const k of [...FIELD_KEYS, "links"]) if (!Array.isArray(o[k])) o[k] = [];
    if (!o.ln) o.ln = {};
    return o;
  };
  c.about = fill(c.about || {});
  c.items.forEach(fill);
  const r = courseWeeks(c);
  const base = schoolYearStart();
  let h = `<div class="fl-top"><button class="b ghost" data-fl="back">← Alle forløb</button><span class="sp"></span>
    <button class="b show soft" data-fl="board">📺 Denne uge på tavlen</button>
    <button class="b show soft" data-fl="print">🖨 Udskriv</button>
    <button class="b ${flEdit ? "save" : "soft"}" data-fl="edit">${flEdit ? "✓ Færdig" : "✏️ Redigér"}</button>
    <details class="menu"><summary class="icon-btn" title="Mere">⋯</summary><div class="menu-pop">
      <button data-fl="add">➕ Tilføj punkt</button>
      <button data-fl="redist">📅 Fordel ugerne igen…</button>
      <button data-fl="color">🎨 Skift farve</button>
      <button data-fl="theme">🖼️ Tavle-tema${c.theme && c.theme.k && c.theme.k !== "neutral" && typeof BTEMA === "object" && BTEMA[c.theme.k] ? ": " + BTEMA[c.theme.k].n : "…"}</button>
      <button data-fl="year">${c.year ? "📄 Brug som almindeligt forløb" : "📅 Brug som årsplan"}</button>
      ${c.year ? `<button data-fl="addpart">📥 Læg en forløbsplan ind…</button>` : ""}
      <div class="sep"></div><button data-fl="word">📝 Gem som Word (skabelonen)</button><button data-fl="share">📤 Del med en kollega…</button>
      <div class="sep"></div><button data-fl="del" class="danger">🗑 Slet forløbet</button></div></details></div>`;
  h += `<header class="fl-hero" style="--gc:${c.color};--gs:${SOFT(c.color)}">
    <input class="fl-title" id="flTitle" value="${esc(c.title)}" aria-label="Navn på forløbet">
    ${
      flEdit
        ? `<div class="fl-meta-edit">
      <label class="field"><span>✍️ Skrevet af</span><input id="flAuthorE" value="${esc(c.author || "")}" placeholder="fx JK"></label>
      <label class="field"><span>👤 Lærere (adskilt med komma)</span><input id="flTeachers" value="${esc((c.teachers || []).join(", "))}" placeholder="fx JK, HJ"></label>
      <label class="field"><span>📄 Kilde</span><input id="flSrc" value="${esc((c.source && c.source.name) || "")}" placeholder="fx Forløbsplan 2026-27.docx"></label>
      <label class="field"><span>🔗 Link til originalen</span><input id="flSrcLink" value="${esc((c.source && c.source.link) || "")}" placeholder="https://docs.google.com/…"></label>
    </div>`
        : ""
    }
    <div class="row small">${r ? `<span class="chip">📅 Uge ${r[0]}${r[1] !== r[0] ? "–" + r[1] : ""}</span>` : ""}<span class="chip">${c.items.length} punkter</span>
    <label class="chip author" title="Hvem har skrevet planen">✍️ <input id="flAuthor" value="${esc(c.author || "")}" placeholder="Skrevet af …" size="${Math.max(8, (c.author || "").length + 1)}"></label>
    ${(c.teachers || [])
      .filter((t) => t !== c.author)
      .map((t) => `<span class="chip" title="Lærer nævnt i planen">👤 ${esc(t)}</span>`)
      .join("")}
    <label class="chip hold-sel" title="Hvilket hold/fag forløbet hører til" style="--hc:${(holdOf(c) || {}).color || "#9aa0b4"}"><i></i>${holdSelect("flHoldSel", c.hold || "")}</label>
    ${c.year ? `<span class="chip year-chip" title="Forløbsplaner, du lægger ind, opdaterer årsplanen">📅 Årsplan</span>` : ""}
    ${c.source && c.source.name ? `<span class="chip">📄 ${esc(c.source.name)}</span>` : ""}${c.source && c.source.link ? `<a class="chip" href="${safeUrl(c.source.link)}" target="_blank" rel="noopener">🔗 Åbn original</a>` : ""}</div>`;
  if (c.year)
    h += `<div class="yr-parts"><span class="small muted">Forløbsplaner i årsplanen:</span>${(c.parts || [])
      .map(
        (pt) =>
          `<span class="yr-part" title="Indlæst ${esc(pt.at)}${pt.author ? " · " + esc(pt.author) : ""}">📄 ${esc(pt.title || pt.name)}${pt.weeks ? ` <small>uge ${pt.weeks[0]}${pt.weeks[1] !== pt.weeks[0] ? "–" + pt.weeks[1] : ""}</small>` : ""}<button class="icon-btn xs" data-partdel="${pt.id}" title="Tag forløbsplanen ud igen – årsplanen kommer tilbage i de uger">✕</button></span>`,
      )
      .join(
        "",
      )}<button class="b soft sm" data-fl="addpart">📥 Læg en forløbsplan ind</button></div>`;
  if (r) {
    // ugebånd fra første til sidste uge
    const weeks = [];
    let x = r[0];
    for (let g = 0; g < 60; g++) {
      weeks.push(x);
      if (x === r[1]) break;
      x = nextWeek(x, base);
    }
    const has = new Set();
    c.items.forEach((it) => weeks.forEach((wk) => inWeek(it, wk) && has.add(wk)));
    const pos = weeks.indexOf(w);
    h += `<div class="wstrip">${weeks.map((wk, i) => `${(() => {
      const hw = holWeek(wk, base);
      return `<button class="ws ${has.has(wk) ? "has" : "gap"} ${hw && hw.full ? "hol" : ""} ${wk === w ? "now" : ""} ${pos >= 0 && i < pos ? "past" : ""}" data-wsgo="${wk}" style="--wc:${COLORS[i % COLORS.length]}" title="Uge ${wk}${hw ? " · 🌴 " + esc(hw.n) + (hw.full ? "" : " (" + holDaysTxt(hw) + ")") : ""}">${hw && hw.full ? "🌴" : wk}</button>`;
    })()}`).join("")}</div>
      <div class="small muted">${pos >= 0 ? `Vi er i uge ${w} – uge ${pos + 1} af ${weeks.length} i forløbet.` : weekOrder(w) < weekOrder(r[0]) ? `Forløbet starter om ${weekOrder(r[0]) - weekOrder(w)} uger.` : "Forløbet er slut."}</div>`;
  }
  h += `</header>`;
  h += fmCourseCard(c);
  h += courseGroupsCard(c);
  const A = c.about;
  if (A && (FIELD_KEYS.some((k) => A[k].length) || A.links.length))
    h += `<div class="card about"><h3>Om forløbet</h3><div class="about-grid">${itemCard({ ...A, title: "" }, -1, c, true).replace('<div class="it-head"><b></b></div>', "")}</div></div>`;
  h += `<div class="tl">`;
  let lastTopic = null;
  // hele ferieuger i forløbets periode vises, også når planen ikke nævner dem
  const groups = weekGroups(c);
  if (r && !flEdit) {
    const have = new Set(groups.map((g) => g[0]));
    for (let x = r[0], n = 0; n < 60; n++, x = nextWeek(x, base)) {
      const hw = holWeek(x, base);
      if (hw && hw.full && !have.has(x)) groups.push([x, [{ __hol: hw.n }]]);
      if (x === r[1]) break;
    }
    groups.sort((a, b) => (a[0] === 0) - (b[0] === 0) || weekOrder(a[0]) - weekOrder(b[0]));
  }
  groups.forEach(([wk, items], gi) => {
    if (items[0].__hol) {
      h += `<div class="tl-hol ${wk === w ? "now" : ""}" id="wk-${wk}"><b>Uge ${wk}</b><span>🌴 ${esc(items[0].__hol)}</span><span class="small muted">${weekRange(wk, base)}</span></div>`;
      return;
    }
    const col = COLORS[(gi + (r ? 0 : 3)) % COLORS.length];
    const now = wk && items.some((it) => inWeek(it, w));
    const topic = items.map((it) => it.topic).find(Boolean) || null;
    if (topic && topic !== lastTopic && topic !== c.title)
      h += `<div class="tl-topic" style="--gc:${col}"><span>🧩 Emne</span>${esc(topic)}</div>`;
    if (topic) lastTopic = topic;
    // ferie, fagdage o.l. uden indhold vises som en smal række
    const holiday =
      !flEdit &&
      items.length === 1 &&
      /ferie|helligdag|fridag|fagdag|temauge|projektuge|terminsprøve|ingen undervisning/i.test(
        items[0].title,
      ) &&
      FIELD_KEYS.reduce((n, k) => n + items[0][k].length, 0) <= 2 &&
      !items[0].links.length;
    const infoOnly =
      !flEdit &&
      items.length === 1 &&
      items[0].info &&
      !FIELD_KEYS.some((k) => items[0][k].length) &&
      !items[0].links.length;
    if (holiday || infoOnly) {
      h += `<div class="tl-hol ${now ? "now" : ""}" id="wk-${wk}"><b>${wk ? "Uge " + wk : ""}</b><span>${/ferie|helligdag/i.test(items[0].title) ? "🌴" : "📌"} ${esc(items[0].title)}</span><span class="small muted">${wk ? weekRange(wk, base) : ""}</span></div>`;
      return;
    }
    h += `<section class="tl-wk ${now ? "now" : ""}" id="wk-${wk}" style="--gc:${col};--gs:${SOFT(col)}">
      <div class="tl-rail"><div class="tl-badge">${wk ? `<small>Uge</small>${wk}` : "–"}</div>${wk ? `<span class="tl-date">${weekRange(wk, base)}</span>` : `<span class="tl-date">Uden uge</span>`}${now ? `<span class="nowtag">Denne uge</span>` : ""}${(() => {
        const hw = wk && holWeek(wk, base);
        return hw ? `<span class="tl-holnote" title="${esc(hw.n)}">🌴 ${hw.full ? "Ferie" : "Fri " + holDaysTxt(hw)}</span>` : "";
      })()}</div>
      <div class="tl-items">${items.map((it, i) => itemCard(it, i, c)).join("")}</div></section>`;
  });
  if (!c.items.length)
    h += `<div class="card"><p class="empty-s">Ingen punkter endnu. <button class="b soft" data-fl="add">➕ Tilføj punkt</button></p></div>`;
  h += `</div>`;
  if (flEdit)
    h += `<div class="center"><button class="b soft" data-fl="add">➕ Tilføj punkt</button></div>`;
  $("flBody").innerHTML = h;
  if (typeof klAfterCourse === "function") klAfterCourse();
  const nowEl = document.querySelector(".tl-wk.now");
  if (nowEl && !renderCourse._scrolled) {
    renderCourse._scrolled = true;
    setTimeout(() => nowEl.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
  }
}
function editItem(it, isNew) {
  const m = openModal(
    `<h2 style="margin-top:0">${isNew ? "Nyt punkt" : "Redigér punkt"}</h2>
    <label class="field"><span>Titel</span><input type="text" id="eTitle" value="${esc(it.title)}" style="width:100%"></label>
    <div class="fields"><label class="field"><span>Uge</span><input type="number" id="eWeek" min="1" max="53" value="${it.week || ""}"></label>
    <label class="field"><span>Til uge</span><input type="number" id="eWeek2" min="1" max="53" value="${it.week2 || ""}" placeholder="–"></label>
    <label class="field"><span>Lektion</span><input type="number" id="eLesson" min="1" value="${it.lesson || ""}"></label>
    <label class="field" style="flex:1"><span>Dato/tid</span><input type="text" id="eDate" value="${esc(it.date)}" style="width:100%"></label></div>
    <p class="small muted" style="margin:4px 0 8px">Ét punkt pr. linje. Linjer, der starter med to mellemrum, hører til punktet ovenover. Skriv <b>**fed**</b>, <i>_kursiv_</i> og “- ” eller “1. ” for underpunkter.</p>
    <div class="edit-grid">${FIELDS.map(([k, ico, lbl]) => `<label class="field"><span>${ico} ${lbl}</span><textarea data-ef="${k}" class="short" spellcheck="false">${esc((it[k] || []).map((x) => x.split("\n").map((l, j) => (j ? "  " + l : l)).join("\n")).join("\n"))}</textarea></label>`).join("")}
    <label class="field"><span>🔗 Links</span><textarea data-ef="links" class="short" placeholder="Navn https://…">${esc(it.links.map((u) => (it.ln && it.ln[u] ? it.ln[u] + " " : "") + u).join("\n"))}</textarea></label></div>
    ${fmEditHtml(it, course())}
    ${PRIV_NOTE}
    <div class="row" style="justify-content:flex-end;margin-top:8px"><button class="b ghost" data-x="0">Annullér</button><button class="b save" data-x="1">Gem</button></div>`,
    "wide",
  );
  $("eTitle").focus();
  m.onclick = (e) => {
    const x = e.target.closest("[data-x]");
    if (!x) return;
    if (x.dataset.x === "1") {
      checkpoint();
      it.title = $("eTitle").value.trim() || "Uden titel";
      it.week = clamp(+$("eWeek").value, 0, 53) || null;
      it.week2 = clamp(+$("eWeek2").value, 0, 53) || null;
      if (it.week2 === it.week) it.week2 = null;
      it.lesson = +$("eLesson").value || null;
      it.date = $("eDate").value.trim();
      it.fm = fmEditRead(m, course());
      m.querySelectorAll("[data-ef]").forEach((t) => {
        if (t.dataset.ef !== "links") {
          // indrykkede linjer hører til punktet ovenover (fx linjerne under "Mandag")
          const out = [];
          t.value.split("\n").forEach((l) => {
            if (!l.trim()) return;
            if (/^\s{2}/.test(l) && out.length) out[out.length - 1] += "\n" + l.replace(/^\s{2}/, "").replace(/\s+$/, "");
            else out.push(l.trim());
          });
          return (it[t.dataset.ef] = out);
        }
        const lines = t.value
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean);
        it.links = [];
        it.ln = {};
        lines.forEach((l) => {
          const u = (l.match(/https?:\/\/\S+/) || [])[0];
          if (!u) return;
          it.links.push(u);
          const name = l
            .replace(u, "")
            .replace(/[–—:-]\s*$/, "")
            .trim();
          if (name) it.ln[u] = name;
        });
      });
      if (isNew) course().items.push(it);
      save();
    }
    closeModal();
    renderCourse();
  };
}
function courseHtml(c, items, big) {
  const base = schoolYearStart();
  return weekGroups({ items })
    .map(
      ([wk, its], gi) =>
        `<section class="tl-wk" style="--gc:${COLORS[gi % COLORS.length]};--gs:${SOFT(COLORS[gi % COLORS.length])}"><div class="tl-rail"><div class="tl-badge">${wk ? `<small>Uge</small>${wk}` : "–"}</div>${wk ? `<span class="tl-date">${weekRange(wk, base)}</span>` : ""}</div><div class="tl-items">${its.map((it) => itemCard(it, 0, c, true)).join("")}</div></section>`,
    )
    .join("");
}
// Én dag fra en ugeplan: hver linje bliver et punkt i dagens program
function dayToProgram(d, c, it) {
  if (!d) return;
  checkpoint();
  const before = progItems().length;
  if (c && it) {
    day(progKey()).src = { cid: c.id, iid: it.id };
    delete day(progKey()).noteHide;
  }
  const G = progGroups(d.raw || d.lines.filter(Boolean));
  const n = G.filter((g) => progAddPlain(g.t, g.d)).length;
  if (c && it) progQuizLink(c, it, before);
  save();
  progToast(n, G.length, `fra ${esc(d.d)} `);
  if (curTab === "timen") renderTimen();
}
// Lektionen har en quiz (🧠 Quiz ✓): punkterne, der nævner en quiz, starter netop den quiz med ▶ (2.47)
function progQuizLink(c, it, from) {
  if (typeof myQuizzes !== "function") return;
  const z = myQuizzes().find((q) => q.cid === c.id && q.iid === it.id);
  if (!z) return;
  progItems()
    .slice(from)
    .forEach((p) => {
      if (/quiz/i.test(p.t + " " + (p.d || []).join(" "))) p.quiz = z.id;
    });
}
// Tilføj et punkt – men ikke hvis det samme punkt allerede står i dagens program.
// d = underpunkter, der hører til punktet (vises med lille skrift under det)
function progAddPlain(t, d) {
  t = String(t || "").trim();
  if (!t) return false;
  t = t.length > 300 ? t.slice(0, 297) + "…" : t;
  d = (d || []).map((x) => String(x).trim()).filter(Boolean);
  // "Intro (10 min): Brainstorm …" → punktet "Intro" med 10 minutter og "Brainstorm …" under
  let min = 0;
  // punktummer i titlen er tilladt ("Læs kap. 2 (20 min)", "Se s. 4 (10 min)") – kun parenteser stopper titlen (2.52)
  const mm = t.match(/^(?:\d+\.\s+)?([^()]{2,60}?)\s*\((\d{1,3})\s*min\.?\)\s*[.:]?\s*(.*)$/i);
  if (mm) {
    min = +mm[2];
    t = mm[1].trim();
    if (mm[3]) d.unshift(mm[3]);
  }
  d = d.slice(0, 30).map((x) => (x.length > 300 ? x.slice(0, 297) + "…" : x));
  const key = (p) => (p.t + "|" + (p.d || []).join("|")).toLowerCase().replace(/\s+/g, " ");
  const k = key({ t, d });
  if (progItems().some((p) => key(p) === k)) return false;
  const it = { t, min, done: false };
  if (d.length) it.d = d;
  progItems().push(it);
  return true;
}
// Linjer fra en dag i forløbet → punkter. Underpunkter (fx "- …" under "1. …") hører til punktet over dem.
function progGroups(raw) {
  const lvl = (x) => {
    const m = x.match(/^(\s*)(- |• |\d+\.\s)?/);
    return (m[2] && !/\d/.test(m[2]) ? 1 : 0) + Math.floor(m[1].replace(/\t/g, "  ").length / 2);
  };
  const L = raw.filter((x) => richPlain(x.trim()));
  const top = L.length ? Math.min(...L.map(lvl)) : 0;
  const out = [];
  L.forEach((x) => {
    const txt = richPlain(x.replace(/^\s*(- |• |\d{1,2}\.\s+(?=\D))/, "").trim());
    if (lvl(x) > top && out.length) out[out.length - 1].d.push(txt);
    else out.push({ t: txt, d: [] });
  });
  return out;
}
function progToast(n, all, from = "") {
  const go = `<a href="#" data-go="timen">Gå til I timen</a>`;
  const where = progIsToday() ? "dagens program" : "programmet for " + progDayName();
  if (!n) return toast(`Punkterne ${from}står allerede i ${where}. ${go}`, "info", 5000);
  toast(
    `${n} ${n === 1 ? "punkt" : "punkter"} ${from}lagt i ${where}${n < all ? ` (${all - n} stod der allerede)` : ""}. ${go}`,
    "ok",
    5000,
  );
}
function courseToProgram(c, items, dayOnly) {
  // fra I timen: ugen og ugedagen for den dag, programmet vises for (i dag eller fx i morgen)
  const fromTimen = (!c && !items) || !!dayOnly;
  const pd = keyDate(progKey());
  const w = fromTimen ? isoWeek(pd).w : curW();
  if (!c) {
    const list = cls().courses.filter((x) => x.items.some((it) => inWeek(it, w)));
    if (!list.length) return toast("Ingen forløb har punkter i denne uge.", "info", 4000);
    if (list.length > 1) {
      const m = openModal(
        `<h3>Hvilket forløb?</h3><div class="pick-list">${list.map((x) => `<button class="b soft" data-ci="${x.id}">${esc(x.title)}</button>`).join("")}</div>`,
        "small",
      );
      m.onclick = (e) => {
        const b = e.target.closest("[data-ci]");
        if (!b) return;
        closeModal();
        const cc = cls().courses.find((x) => x.id === b.dataset.ci);
        courseToProgram(
          cc,
          cc.items.filter((it) => inWeek(it, w)),
          true,
        );
      };
      return;
    }
    c = list[0];
  }
  items = items || c.items.filter((it) => inWeek(it, w));
  checkpoint();
  let n = 0,
    all = 0;
  // programmet husker lektionen, det kom fra (noter efter lektionen, 2.47)
  if (items.length) {
    day(progKey()).src = { cid: c.id, iid: items[0].id };
    delete day(progKey()).noteHide;
  }
  items.forEach((it) => {
    const before = progItems().length;
    let acts = it.acts.length ? it.acts : [it.title];
    // har ugen dage (Tirsdag, Onsdag …), hentes kun dagen, programmet er for – hvis den findes
    if (fromTimen) {
      const same = acts.filter((a) => {
        const dh = dayHead(a);
        return dh && DAYS.indexOf(dh.lbl.split(/[\s(]/)[0].toLowerCase()) === pd.getDay();
      });
      if (same.length) acts = same;
    }
    acts.forEach((a) => {
      // en dag eller et punkt med flere linjer: hver linje bliver sit eget punkt
      const L = richParts(a);
      const dh = dayHead(a);
      const G = progGroups(dh ? L.slice(1) : L);
      G.forEach((g, j) => {
        all++;
        if (progAddPlain(dh && j === 0 && acts.length > 1 ? `${dh.lbl.split(/[\s(]/)[0]}: ${g.t}` : g.t, g.d)) n++;
      });
    });
    progQuizLink(c, it, before);
  });
  save();
  progToast(n, all);
  if (curTab === "timen") renderTimen();
}

/* ---------- klik ---------- */
$("flBody").addEventListener("click", async (e) => {
  const mp = e.target.closest("[data-mpin]");
  if (mp) return pinModal(mp.dataset.mpin);
  const o = e.target.closest("[data-flopen]");
  if (o) {
    flSel = o.dataset.flopen;
    flEdit = false;
    renderCourse._scrolled = false;
    return renderForloeb();
  }
  const ws = e.target.closest("[data-wsgo]");
  if (ws) {
    const el = $("wk-" + ws.dataset.wsgo);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  const ia = e.target.closest("[data-ia]");
  if (ia) {
    const c = course(),
      id = e.target.closest("[data-it]").dataset.it;
    const i = c.items.findIndex((x) => x.id === id),
      it = c.items[i];
    const a = ia.dataset.ia;
    if (a === "edit") return editItem(it);
    if (a === "grp") return itemGroups(c, it);
    if (a === "cl") return clModal({ it, course: c });
    if (a === "quiz") return itemQuiz(c, it);
    if (a === "think") return itemThink(it);
    if (a === "glos" || a === "tl") return itemFag(a, c, it);
    if (a === "fdig") return itemFdig(c, it);
    if (a === "prog")
      return ia.dataset.day != null
        ? dayToProgram(dayEntries(it.acts)[+ia.dataset.day], c, it)
        : courseToProgram(c, [it]);
    checkpoint();
    if (a === "del") c.items.splice(i, 1);
    if (a === "up" || a === "down") {
      // flyt inden for samme uge; ved kanten flyttes punktet til ugen før/efter
      const same = c.items.filter((x) => (x.week || 0) === (it.week || 0));
      const k = same.indexOf(it);
      const other = same[a === "up" ? k - 1 : k + 1];
      if (other) {
        const j = c.items.indexOf(other);
        [c.items[i], c.items[j]] = [c.items[j], c.items[i]];
      } else if (it.week) {
        const ws2 = [...new Set(c.items.filter((x) => x.week).map((x) => x.week))].sort(
          (p, q) => weekOrder(p) - weekOrder(q),
        );
        const wi = ws2.indexOf(it.week);
        const nw = ws2[a === "up" ? wi - 1 : wi + 1];
        if (nw) it.week = nw;
      }
    }
    save();
    return renderCourse();
  }
  const hb = e.target.closest("[data-hold]");
  if (hb) {
    flHold = hb.dataset.hold;
    return renderForloeb();
  }
  if (e.target.closest("[data-holdnew]")) {
    holdNew().then((x) => {
      if (x) flHold = x.id;
      renderForloeb();
    });
    return;
  }
  const hr = e.target.closest("[data-holdren]");
  if (hr) {
    const x = holds().find((y) => y.id === hr.dataset.holdren);
    textBox("Nyt navn på holdet:", x.name, "Gem").then((v) => {
      if (!v) return;
      checkpoint();
      x.name = v;
      save();
      renderForloeb();
    });
    return;
  }
  const hdl = e.target.closest("[data-holddel]");
  if (hdl) {
    const x = holds().find((y) => y.id === hdl.dataset.holddel);
    const n = cls().courses.filter((c) => c.hold === x.id).length;
    confirmBox(
      `Slet holdet <b>${esc(x.name)}</b>?${n ? ` De ${n} forløb bliver ikke slettet – de kommer under “Uden hold”.` : ""}`,
      "Slet hold",
    ).then((ok) => {
      if (!ok) return;
      checkpoint();
      cls().courses.forEach((c) => c.hold === x.id && delete c.hold);
      cls().holds = holds().filter((y) => y !== x);
      flHold = "all";
      save();
      renderForloeb();
    });
    return;
  }
  const pd = e.target.closest("[data-partdel]");
  if (pd) {
    const c = course(),
      pt = (c.parts || []).find((x) => x.id === pd.dataset.partdel);
    if (!pt) return;
    confirmBox(`Tag “${esc(pt.title || pt.name)}” ud af årsplanen? Årsplanens egne linjer kommer tilbage i de uger.`, "Tag ud").then(
      (ok) => {
        if (!ok) return;
        checkpoint();
        removePart(c, pt);
        save();
        renderCourse();
      },
    );
    return;
  }
  const b = e.target.closest("[data-fl]");
  if (!b) return;
  const a = b.dataset.fl,
    c = course();
  if (a === "new") {
    flHoldPref = b.dataset.newhold != null ? b.dataset.newhold : null;
    return newCourseModal();
  }
  if (a === "fm") return fmOverviewModal();
  if (a === "back") {
    flSel = null;
    return renderForloeb();
  }
  if (a === "edit") {
    flEdit = !flEdit;
    return renderCourse();
  }
  if (a === "year") {
    checkpoint();
    c.year = !c.year;
    c.parts = c.parts || [];
    save();
    toast(c.year ? "📅 Det er nu en årsplan. Læg forløbsplaner ind med 📥." : "Det er nu et almindeligt forløb.");
    return renderCourse();
  }
  if (a === "addpart") {
    flIntoPref = c.id;
    return newCourseModal();
  }
  if (a === "add") {
    const it = newItem("");
    const ws2 = c.items.filter((x) => x.week).map((x) => x.week);
    it.week = ws2.length ? ws2.sort((p, q) => weekOrder(p) - weekOrder(q)).at(-1) : curW();
    return editItem(it, true);
  }
  if (a === "del") {
    if (!(await confirmBox(`Slet forløbet <b>${esc(c.title)}</b>?`, "Slet"))) return;
    checkpoint();
    cls().courses = cls().courses.filter((x) => x !== c);
    flSel = null;
    save();
    return renderForloeb();
  }
  if (a === "color") {
    checkpoint();
    c.color = COLORS[(COLORS.indexOf(c.color) + 1) % COLORS.length];
    save();
    return renderCourse();
  }
  if (a === "redist") {
    const m = openModal(
      `<h3>Fordel ugerne igen</h3><p class="small muted">Alle punkter får en ny uge i rækkefølge.</p><div class="fields">
      <label class="field"><span>Start i uge</span><input type="number" id="rdStart" min="1" max="53" value="${(c.items[0] && c.items[0].week) || curW()}"></label>
      <label class="field"><span>Punkter pr. uge</span><input type="number" id="rdPer" min="1" max="10" value="1"></label>
      <label class="field" style="flex:1"><span>Spring over</span><input type="text" id="rdHol" placeholder="fx 52, 1, 7"></label></div>
      <div class="row" style="justify-content:flex-end"><button class="b ghost" data-x="0">Annullér</button><button class="b primary" data-x="1">Fordel</button></div>`,
      "small",
    );
    m.onclick = (ev) => {
      const x = ev.target.closest("[data-x]");
      if (!x) return;
      if (x.dataset.x === "1") {
        checkpoint();
        distribute(
          c.items,
          +$("rdStart").value || curW(),
          Math.max(1, +$("rdPer").value || 1),
          ($("rdHol").value.match(/\d+/g) || []).map(Number),
        );
        save();
      }
      closeModal();
      renderCourse();
    };
    return;
  }
  if (a === "print")
    return printHtml(
      `<div class="pr-course"><h1>${esc(c.title)}</h1><p>${esc(cls().name)}</p><div class="tl">${courseHtml(c, c.items, true)}</div></div>`,
      c.title,
    );
  if (a === "board") {
    const w = curW();
    let items = c.items.filter((it) => inWeek(it, w));
    let label = "Uge " + w;
    if (!items.length) {
      const next = c.items
        .filter((it) => it.week && weekOrder(it.week) > weekOrder(w))
        .sort((p, q) => weekOrder(p.week) - weekOrder(q.week))[0];
      if (!next) return toast("Forløbet har ingen punkter i denne eller kommende uger.", "info");
      items = c.items.filter((it) => it.week === next.week);
      label = "Næste: uge " + next.week;
    }
    return boardHtml(
      `🗺️ ${esc(c.title)} · ${label}`,
      `<div class="tl board-tl">${courseHtml(c, items, true)}</div>`,
    );
  }
});
$("flBody").addEventListener("change", async (e) => {
  const id = e.target.id,
    v = e.target.value.trim();
  if (id === "flHoldSel") {
    const c = course();
    let hid = v;
    if (v === "__new") {
      const x = await holdNew();
      hid = x ? x.id : c.hold || "";
    }
    checkpoint();
    if (hid) c.hold = hid;
    else delete c.hold;
    save();
    return renderCourse();
  }
  if (["flAuthorE", "flTeachers", "flSrc", "flSrcLink"].includes(id)) {
    const c = course();
    checkpoint();
    if (id === "flAuthorE") c.author = v;
    if (id === "flTeachers")
      c.teachers = [...new Set(v.split(/[,;]+/).map((x) => x.trim()).filter(Boolean))];
    if (id === "flSrc" || id === "flSrcLink") {
      c.source = c.source || {};
      if (id === "flSrc") c.source.name = v;
      else if (!v || /^https?:\/\//i.test(v)) c.source.link = v;
      else return toast("Linket skal starte med https://", "warn");
    }
    save();
    return;
  }
  if (e.target.id === "flAuthor") {
    checkpoint();
    course().author = e.target.value.trim();
    save();
  }
  if (e.target.id === "flTitle") {
    checkpoint();
    course().title = e.target.value.trim() || "Forløb";
    save();
  }
});
// Træk en fil ind på forløbssiden
["dragover", "drop"].forEach((ev) =>
  $("s-forloeb").addEventListener(ev, (e) => {
    if (!e.dataTransfer || ![...e.dataTransfer.types].includes("Files")) return;
    e.preventDefault();
    $("s-forloeb").classList.toggle("dragging", ev === "dragover");
    if (ev === "drop" && e.dataTransfer.files[0] && !fileTooBig(e.dataTransfer.files[0]))
      importFile(e.dataTransfer.files[0]);
  }),
);
$("s-forloeb").addEventListener("dragleave", (e) => {
  if (e.target === $("s-forloeb")) $("s-forloeb").classList.remove("dragging");
});

document.addEventListener("click", (e) => {
  if (e.target.closest('[data-act="newCourse"]')) newCourseModal();
});

