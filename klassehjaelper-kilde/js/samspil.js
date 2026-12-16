
"use strict";
/* Samspil mellem delene (version 2.37):
   - programmet på tavlen styrer timen (▶ pr. punkt, punktet krydses af, når tiden er gået)
   - punktet bestemmer, hvad tavlen viser (fx Gruppearbejde → grupper + timer)
   - links i forløb kan vises som QR-kode på tavlen
   - stor trækning (bruges til "Hvilken gruppe fremlægger?")
   - elevkort på tværs af fanerne
   - søg i hele Klassehjælper (Ctrl+F og 🔍)
   - fravær med ét tryk på et navn på tavlen
   Intet sendes ud. */

/* ---------- stor trækning på tavlen eller i Klassehjælper ---------- */
function bigPick(labels, winner, title, sub, done) {
  const onBoard = boardOpen() || (typeof tvOn === "function" && tvOn());
  const host = onBoard ? $("board") : document.body;
  const d = host.ownerDocument;
  d.querySelectorAll(".big-pick").forEach((x) => x.remove());
  const ov = d.createElement("div");
  ov.className = "big-pick";
  ov.setAttribute("role", "dialog");
  ov.setAttribute("aria-label", title);
  ov.innerHTML = `<div class="bp-in"><div class="bp-t">${esc(title)}</div><div class="bp-n" aria-live="polite"></div><div class="bp-s"></div><div class="bp-x">Tryk for at lukke</div></div>`;
  host.appendChild(ov);
  const nEl = ov.querySelector(".bp-n");
  const fin = () => {
    nEl.textContent = winner;
    ov.querySelector(".bp-s").textContent = sub || "";
    ov.classList.add("done");
    blip(880);
    if (typeof confetti === "function") confetti();
    if (onBoard && d !== document) toast(`${title}: ${winner}`);
    if (done) done();
  };
  if (reduceMotion() || labels.length < 2) fin();
  else {
    let k = 0;
    const tick = () => {
      if (!ov.isConnected) return;
      if (k < 16) {
        nEl.textContent = labels[Math.floor(Math.random() * labels.length)];
        blip(500 + k * 25);
        k++;
        setTimeout(tick, 40 + k * 12);
      } else fin();
    };
    tick();
  }
  const off = () => ov.remove();
  ov.addEventListener("click", off);
  setTimeout(off, 45000);
}

/* ---------- programmet styrer timen ---------- */
// Punktets tekst bestemmer, hvad tavlen viser. Altid timer – og programmet, så det næste punkt er klar.
const PROG_SCENES = [
  [/grupp/i, () => ["timer", "prog", cls().groups.sets ? "grp" : null]],
  [/læs|stille|fordyb/i, (t) => ["timer", "prog", "calm", /stille/i.test(t) ? "noise" : null]],
  [/quiz/i, () => ["timer", "quiz"]],
  [/fremlæg|oplæg/i, () => ["timer", "prog", cls().groups.sets ? "grp" : "speak"]],
  // selvstændigt arbejde: ekstraopgaverne på tavlen, hvis der er nogen (2.53)
  [/opgave|selvstændig|individuel|skriv/i, () => ["timer", "prog", typeof fdHas === "function" && fdHas() ? "fdig" : null]],
];
function progScene(t) {
  for (const [rx, f] of PROG_SCENES) if (rx.test(t)) return f(t).filter((k) => k && WIDGETS[k]);
  return ["timer", "prog"];
}
/* ---------- arbejdsform ved programpunkterne (2.47, idé 1) ----------
   p.wf = { k: "solo" | "par" | "grp" | "none", n?: 2–6, src?: "cur" | "new" | "seat" | "course" }.
   Mangler p.wf, foreslås arbejdsformen ud fra teksten. */
const WF_K = {
  solo: { i: "👤", n: "Individuelt" },
  par: { i: "👥", n: "Par" },
  grp: { i: "👪", n: "Grupper" },
};
const WF_SRC = {
  cur: "Klassens grupper",
  new: "Nye tilfældige",
  seat: "Fra pladsplanen",
  course: "Forløbets faste grupper",
};
function wfDetect(t) {
  t = String(t || "");
  if (/individuel|selvstændig|hver for sig|alene\b|enkeltvis/i.test(t)) return { k: "solo" };
  if (/\bpar(?:arbejde|vis|vise)?\b|to og to|to-og-to|makker|sidemakker|2-?mands/i.test(t)) return { k: "par" };
  const m = t.match(/grupper?\s+på\s+(\d)|(\d)\s*-?\s*mands?\s*grupp|(\d)-?grupp/i);
  if (m) return { k: "grp", n: clamp(+(m[1] || m[2] || m[3]), 2, 6) };
  if (/grupp/i.test(t)) return { k: "grp" };
  return null;
}
function wfClean(w) {
  if (!w || typeof w !== "object" || !["solo", "par", "grp", "none"].includes(w.k)) return undefined;
  const o = { k: w.k };
  if (w.k === "grp" && Number.isInteger(w.n)) o.n = clamp(w.n, 2, 6);
  if ((w.k === "par" || w.k === "grp") && WF_SRC[w.src]) o.src = w.src;
  return o;
}
// arbejdsformen, der gælder for punktet (lærerens valg, ellers forslaget fra teksten)
function wfOf(p) {
  const pw = wfClean(p.wf);
  if (pw) return pw.k === "none" ? null : pw;
  return wfDetect(p.t + " " + (p.d || []).join(" "));
}
const wfLast = () => {
  const c = cls();
  c.wfLast = c.wfLast && typeof c.wfLast === "object" ? c.wfLast : {};
  return c.wfLast;
};
function wfSrcOf(w) {
  if (w.src) return w.src;
  const L = wfLast()[w.k];
  if (L && WF_SRC[L]) return L;
  return w.k === "grp" && cls().groups.sets ? "cur" : "new";
}
function wfLabel(w) {
  if (!w) return "";
  const k = WF_K[w.k];
  return `${k.i} ${k.n}${w.k === "grp" && w.n ? " på " + w.n : ""}`;
}
// forløbet til "forløbets faste grupper": lektionen, programmet kom fra, ellers et forløb med grupper i denne uge
function wfCourse() {
  const c = cls(),
    src = day(today()).src;
  const sc = src && c.courses.find((x) => x.id === src.cid);
  if (sc && sc.groups && sc.groups.sets && sc.groups.sets.length) return sc;
  const w = isoWeek().w;
  return c.courses.find((x) => x.groups && x.groups.sets && x.groups.sets.length && x.items.some((it) => inWeek(it, w))) || null;
}
// Grupperne/parrene til et punkt. Nye grupper gemmes som klassens grupper (og tæller i historikken).
async function wfSets(w) {
  const c = cls(),
    ab = absentToday();
  const here = c.students.filter((n) => !ab.includes(n));
  const strip = (sets) => sets.map((g) => g.filter((n) => !ab.includes(n))).filter((g) => g.length);
  const src = wfSrcOf(w);
  wfLast()[w.k] = src;
  if (w.k === "par") {
    const P = c.pairs;
    let out = null;
    if (src === "seat") {
      try {
        await ppSync(false);
        const pr = ppNameSets(await PPX.neighborPairs(c.ppId)) || [];
        const used = new Set();
        out = [];
        pr.forEach((x) => {
          if (x.length === 2 && x.every((n) => here.includes(n) && !used.has(n))) {
            out.push(x.slice());
            x.forEach((n) => used.add(n));
          }
        });
        const rest = here.filter((n) => !used.has(n));
        while (rest.length > 1) out.push(rest.splice(0, 2));
        if (rest.length) out.length ? out[out.length - 1].push(rest[0]) : out.push(rest);
        if (!pr.length) out = null;
      } catch (e) {
        out = null;
      }
      if (!out) toast("Der er ingen sidemakkere i denne uges pladsplan – der er lavet nye par i stedet.", "info", 4500);
    }
    if (!out && src === "cur" && P.cur && P.cur.length) return { sets: strip(P.cur), title: "Makkere" };
    if (!out) out = makePairs(here, P.hist);
    P.cur = out;
    P.round++;
    out.forEach((g) => {
      for (let i = 0; i < g.length; i++)
        for (let j = i + 1; j < g.length; j++) P.hist[pairKey(g[i], g[j])] = (P.hist[pairKey(g[i], g[j])] || 0) + 1;
    });
    return { sets: out, title: "Makkere" };
  }
  const G = c.groups;
  if (src === "course") {
    const cg = wfCourse();
    if (cg) return { sets: strip(cg.groups.sets), title: cg.title, cid: cg.id };
    toast("Der er ingen forløb med faste grupper i denne uge – der er lavet nye grupper i stedet.", "info", 4500);
  }
  if (src === "cur" && G.sets && G.sets.length) return { live: true };
  let sets = null;
  if (src === "seat") {
    try {
      await ppSync(false);
      const t = (ppNameSets(await PPX.tableGroups(c.ppId)) || []).filter((g) => g.length > 1);
      if (t.length >= 2) {
        const placed = new Set(t.flat());
        sets = t.map((g) => g.slice());
        c.students.filter((n) => !placed.has(n)).forEach((n) => sets.reduce((a, g) => (g.length < a.length ? g : a)).push(n));
      }
    } catch (e) {}
    if (!sets) toast("Der er ingen borde med flere pladser i denne uges pladsplan – der er lavet nye grupper i stedet.", "info", 4500);
  }
  if (!sets) {
    const n = w.n || G.val || 4;
    // fraværende i dag kommer ikke med (2.52, som 🔀 Nye grupper fra 2.51)
    sets = makeGroups(here, groupSizes(here.length, "size", n), G.hist);
  }
  groupsCommit(sets);
  G.names = [];
  G.round = 0;
  return { live: true };
}
// Grupperne fra punktet, der sidst blev startet (vises på tavlen og i 👥 Grupper i I timen resten af dagen)
let progGrp = null;
const progGrpNow = () => (progGrp && progGrp.k === today() ? progGrp : null);

/* ---------- quiz og brain break fra programmet (2.47, idé 4) ---------- */
const BB_RX = /brain\s*-?break|bevægelse|pause\b|\bbb\b/i;
// tavlen "låner" visningen; ↩ Tilbage giver den, der var før
let progBorrow = null;
function progBorrowStart(i, kind, show) {
  progBorrow = { k: today(), i, kind, prev: bdShow.slice() };
  bdShow = show;
  bdCustom = false;
}
function progBack(markDone) {
  const B = progBorrow;
  if (!B) return;
  progBorrow = null;
  const P = day(B.k).program;
  if (markDone && P[B.i] && !P[B.i].done) {
    P[B.i].done = true;
    save();
  }
  bdShow = B.prev.length ? B.prev.slice() : ["timer", "prog"];
  if (P.some((x) => !x.done) && !bdShow.includes("prog")) bdShow = [...bdShow.slice(0, 3), "prog"];
  bdCustom = false;
  if (boardOpen() || (typeof tvOn === "function" && tvOn())) renderBoard();
  rerenderTimen(true);
  if (curTab === "timen") dashRerenderLive();
}
document.addEventListener("click", (e) => {
  if (e.target.closest && e.target.closest("[data-bdback]")) progBack(true);
});
function progPlay(i) {
  const P = day(today()).program,
    p = P[i];
  if (!p) return;
  const txt = p.t + "\n" + (p.d || []).join("\n");
  // et punkt fra en lektion med en quiz: netop den quiz forfra
  if (p.quiz && typeof myQuiz === "function" && myQuiz(p.quiz)) {
    if (p.min) {
      timerSet(p.min * 60);
      timerToggle();
      TM.prog = { k: today(), i, t: p.t };
    }
    progBorrowStart(i, "quiz", p.min ? ["timer", "quiz"] : ["quiz"]);
    quizUse(p.quiz);
    return progShow();
  }
  // video/lyd (2.57): YouTube-link, fil eller "Se klip 2:10–5:30" med et link i lektionen
  const vv = typeof vidOfPoint === "function" ? vidOfPoint(p) : null;
  if (vv) {
    TM.prog = null;
    return vidStart(vv, p.t.replace(/^🎬\s*/, ""), i);
  }
  // brain break: en tilfældig brain break og dens egen tid
  if (BB_RX.test(p.t)) {
    if (typeof bbPick === "function") bbPick();
    const min = (bbCur && bbCur.min) || p.min || 3;
    timerSet(min * 60);
    timerToggle();
    TM.prog = { k: today(), i, t: p.t };
    progBorrowStart(i, "bb", ["timer", "bb"]);
    return progShow();
  }
  if (!p.min) return;
  // et punkt med en CL-struktur (fx "Møde på midten") starter strukturen med trin og timer
  const cs = typeof clDetect === "function" ? clDetect(txt) : "";
  if (cs) {
    TM.prog = null;
    clStart({ s: cs, q: (p.d || []).join(" ") || "", who: cls().groups.sets && CL_STRUCTS[cs].size > 2 ? "cur" : "new" });
    return;
  }
  const w = wfOf(p);
  const go = (g) => {
    progBorrow = null;
    timerSet(p.min * 60);
    timerToggle();
    TM.prog = { k: today(), i, t: p.t };
    progGrp = g ? Object.assign({ k: today(), i, prog: true }, g) : null;
    let sc = progScene(p.t);
    if (w) {
      sc = sc.filter((x) => x !== "grp" && x !== "speak" && x !== "quiz");
      if (!sc.includes("timer")) sc.unshift("timer");
      if (!sc.includes("prog")) sc.splice(1, 0, "prog");
      if (w.k !== "solo") sc.splice(1, 0, "grp");
    }
    bdShow = sc.slice(0, 4);
    bdCustom = false;
    save();
    progShow();
  };
  if (w && w.k !== "solo") {
    checkpoint();
    wfSets(w).then(go);
  } else go(null);
}
function progShow() {
  if (boardOpen() || (typeof tvOn === "function" && tvOn())) renderBoard();
  else openBoard();
  rerenderTimen();
}
// Tiden er gået: punktet krydses af, og det næste står klar
function progTimerDone() {
  const T = TM.prog;
  if (!T) return;
  TM.prog = null;
  const P = day(T.k).program,
    p = P[T.i];
  if (!p || p.t !== T.t || p.done) return;
  // en brain break slutter: tavlen viser det, den viste før
  if (progBorrow && progBorrow.kind === "bb" && progBorrow.i === T.i) {
    setTimeout(() => {
      progBack(true);
      progDoneToast(P, p);
    }, 0);
    return;
  }
  p.done = true;
  save();
  const nx = P.find((x) => !x.done);
  setTimeout(() => {
    if (nx && !bdCustom && !bdShow.includes("prog")) {
      bdShow = [...bdShow.slice(0, 3), "prog"];
      bdShow.sort((a, b) => Object.keys(WIDGETS).indexOf(a) - Object.keys(WIDGETS).indexOf(b));
    }
    rerenderTimen();
    progDoneToast(P, p);
  }, 0);
}
function progDoneToast(P, p) {
  const nx = P.find((x) => !x.done);
  if (nx) return toast(`✓ ${esc(p.t)} er færdig. Næste: ${esc(nx.t)}`);
  if (typeof lessonNoteOffer === "function") return lessonNoteOffer(`✓ ${esc(p.t)} er færdig – det var dagens sidste punkt 🎉`);
  toast(`✓ ${esc(p.t)} er færdig – det var dagens sidste punkt 🎉`);
}

/* ---------- links i forløb som QR-kode på tavlen ---------- */
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("[data-qrshow]");
  if (!b) return;
  e.preventDefault();
  const u = qrUrl(b.dataset.qrshow);
  if (!u) return toast("Det link kan ikke vises som QR-kode.", "warn");
  const Q = qrCfg();
  Q.url = u;
  Q.t = String(b.dataset.qrt || "").slice(0, 80);
  save();
  openBoard("qr");
});

/* ---------- elevkort ---------- */
async function studentCard(n) {
  const c = cls();
  if (!c.students.includes(n)) return;
  const row = (i, k, v) => `<div class="ek-r"><span class="ek-i">${i}</span><span class="ek-k">${k}</span><span class="ek-v">${v}</span></div>`;
  const paint = (seat) => {
    const ab = isAbsent(n);
    let grp = "–";
    if (c.groups.sets) {
      const sh = groupsShown().sets,
        gi = sh.findIndex((g) => g.includes(n));
      if (gi >= 0) {
        const o = sh[gi].filter((x) => x !== n);
        grp = `<b>${esc(gName(c.groups.names || [], gi))}</b>${o.length ? ` <small>med ${esc(o.join(", "))}</small>` : ""}`;
      }
    }
    const pr = c.pairs.cur && c.pairs.cur.find((p) => p.includes(n));
    const mk = pr ? esc(pr.filter((x) => x !== n).join(" og ")) || "–" : "–";
    let duk = "–";
    if (typeof dukToday === "function") {
      const T = dukToday();
      if (T.duty.includes(n)) duk = "🧹 Duks i dag";
      else if (T.subs.includes(n)) duk = "🧹 Vikar for en duks i dag";
      else if (T.week.includes(n)) duk = "🧹 Duks i denne uge";
    }
    const spoke = (day().spoke || []).filter((x) => x === n).length;
    return `<h2 style="margin-top:0">📇 ${esc(n)}</h2>
      <div class="ek">${row("🚪", "I dag", ab ? `<b class="ek-away">Fraværende</b>` : "Er her")}
      ${row("🪑", "Plads", seat === undefined ? `<span class="muted">henter …</span>` : seat ? `Plads ${esc(seat)} i denne uges pladsplan` : "–")}
      ${row("👥", "Gruppe", grp)}
      ${row("🃏", "Makker", mk)}
      ${row("🧹", "Duks", duk)}
      ${row("🙋", "Trukket i dag", spoke ? spoke + (spoke === 1 ? " gang" : " gange") : "Ikke endnu")}</div>
      <div class="row" style="margin-top:12px"><button class="b soft" data-ek="abs">${ab ? "✓ Er her alligevel" : "🚪 Fraværende i dag"}</button><span class="sp"></span><button class="b save" data-ek="close">Luk</button></div>`;
  };
  let seat = c.ppId ? undefined : null;
  const m = openModal(paint(seat), "ek-card");
  m.onclick = (e) => {
    const b = e.target.closest("[data-ek]");
    if (!b) return;
    if (b.dataset.ek === "close") return closeModal();
    toggleAbsent(n);
    m.innerHTML = paint(seat);
  };
  if (!c.ppId) return;
  try {
    await ppSync(false);
    const S = await PPX.weekSeats(c.ppId);
    seat = S ? Object.keys(S).find((k) => S[k] === n) || null : null;
  } catch (e) {
    seat = null;
  }
  const h = m.querySelector("h2");
  if ($("modal").classList.contains("on") && h && h.textContent === "📇 " + n) m.innerHTML = paint(seat);
}
document.addEventListener("click", (e) => {
  // den trukne elev i "Hvem tager ordet?" (på siden, ikke på tavlen)
  const sn = e.target.closest && e.target.closest("#spkName");
  if (sn && sn.ownerDocument === document && !spkSpin && cls().students.includes(sn.textContent.trim())) return studentCard(sn.textContent.trim());
  const b = e.target.closest && e.target.closest("[data-ekopen]");
  if (!b || b.ownerDocument !== document) return;
  e.preventDefault();
  studentCard(b.dataset.ekopen);
});

/* ---------- søg i hele Klassehjælper ---------- */
function searchIndex() {
  const c = cls(),
    out = [];
  const add = (i, cat, t, s, go) => out.push({ i, cat, t: String(t || ""), s: String(s || ""), go });
  c.students.forEach((n) => add("📇", "Elev", n, "Elevkort", () => studentCard(n)));
  c.courses.forEach((co) => {
    const open = (itId) => {
      flSel = co.id;
      showTab("forloeb");
      if (itId)
        setTimeout(() => {
          const el = document.querySelector(`[data-it="${CSS.escape(itId)}"]`);
          if (el) {
            el.scrollIntoView({ block: "center" });
            el.classList.add("srch-hit");
            setTimeout(() => el.classList.remove("srch-hit"), 2500);
          }
        }, 60);
    };
    add("🗺️", "Forløb", co.title, `${(co.items || []).length} punkter`, () => open(null));
    (co.items || []).forEach((it) => {
      if (!it.title) return;
      add("📖", "Lektion", it.title, co.title + (it.lesson ? " · lektion " + it.lesson : it.week ? " · uge " + it.week : ""), () => open(it.id));
    });
  });
  Object.keys(c.days || {})
    .sort()
    .reverse()
    .slice(0, 120)
    .forEach((k) =>
      ((c.days[k] || {}).program || []).forEach((p) => {
        if (!p || !p.t) return;
        const dt = keyDate(k);
        add("📋", "Program", p.t, `${dt.getDate()}/${dt.getMonth() + 1}${k === today() ? " (i dag)" : ""}`, () => {
          progDate = k === today() ? null : k;
          showTab("timen");
        });
      }),
    );
  (c.groups.saved || []).forEach((sv, i) =>
    add("💾", "Gemte grupper", sv.name, `${sv.sets.length} grupper`, () => {
      showTab("grupper");
      showGroupBoard(sv.sets, sv.round, sv.name, i);
    }),
  );
  Object.entries(MOD_INFO).forEach(([k, m]) =>
    add(m.i, "Modul", m.n, m.d, () => {
      showTab("timen");
      setTimeout(() => {
        const el = $(modId(k));
        if (el) {
          el.scrollIntoView({ block: "center" });
          el.classList.add("srch-hit");
          setTimeout(() => el.classList.remove("srch-hit"), 2500);
        } else toast(`Modulet ${m.n} er ikke slået til. Slå det til under ⚙ Vælg moduler i I timen.`, "info");
      }, 60);
    }),
  );
  document.querySelectorAll("#tabs button[data-t]").forEach((b) =>
    add("📂", "Fane", b.textContent.trim().replace(/\s+/g, " "), "", () => showTab(b.dataset.t)),
  );
  return out;
}
const srchNorm = (s) => s.toLocaleLowerCase("da").normalize("NFC");
function searchModal() {
  const IDX = searchIndex();
  let hits = [];
  const m = openModal(
    `<h2 style="margin-top:0">🔍 Søg i Klassehjælper</h2>
    <input type="text" id="srchQ" placeholder="Elev, forløb, lektion, program, modul …" autocomplete="off" spellcheck="false" aria-label="Søg" style="width:100%">
    <div class="srch-res" id="srchRes" role="listbox" aria-label="Resultater"></div>
    <p class="small muted" style="margin:8px 0 0">Tryk Ctrl+F igen for at søge på selve siden.</p>`,
    "wide",
  );
  const paint = () => {
    const q = srchNorm($("srchQ").value.trim());
    const words = q.split(/\s+/).filter(Boolean);
    hits = words.length ? IDX.filter((x) => words.every((w) => srchNorm(x.t + " " + x.s + " " + x.cat).includes(w))) : [];
    // navn/titel, der starter med søgningen, kommer først
    hits.sort((a, b) => (srchNorm(b.t).startsWith(q) ? 1 : 0) - (srchNorm(a.t).startsWith(q) ? 1 : 0));
    hits = hits.slice(0, 40);
    $("srchRes").innerHTML = !words.length
      ? ""
      : hits.length
        ? hits.map((x, i) => `<button class="srch-hit-b" data-sr="${i}" role="option"><span class="sr-i">${x.i}</span><span class="sr-t"><b>${esc(x.t)}</b>${x.s ? `<small>${esc(x.s)}</small>` : ""}</span><span class="sr-c">${esc(x.cat)}</span></button>`).join("")
        : `<p class="small muted">Ingen resultater.</p>`;
  };
  $("srchQ").addEventListener("input", paint);
  $("srchQ").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && hits[0]) {
      e.preventDefault();
      closeModal();
      hits[0].go();
    }
    if (e.key === "ArrowDown") {
      const f = m.querySelector("[data-sr]");
      if (f) {
        e.preventDefault();
        f.focus();
      }
    }
  });
  m.onclick = (e) => {
    const b = e.target.closest("[data-sr]");
    if (!b || !hits[+b.dataset.sr]) return;
    const h = hits[+b.dataset.sr];
    closeModal();
    h.go();
  };
  setTimeout(() => $("srchQ") && $("srchQ").focus(), 0);
}
document.addEventListener("keydown", (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || (e.key || "").toLowerCase() !== "f") return;
  // kun i selve Klassehjælper – ikke i tavlevinduet og ikke på tavlen
  if ((e.target.ownerDocument || e.target) !== document || boardOpen()) return;
  // anden gang: browserens egen søgning på siden
  if ($("modal").classList.contains("on") && document.getElementById("srchQ")) return closeModal();
  e.preventDefault();
  searchModal();
});
if ($("btnSearch")) $("btnSearch").onclick = searchModal;

/* ---------- fravær med ét tryk på et navn på tavlen ---------- */
document.addEventListener("click", (e) => {
  const t = e.target.closest && e.target.closest("[data-tvn]");
  if (!t || !t.closest("#board")) return;
  tvAbsPop(t, t.dataset.tvn);
});
function tvAbsPop(el, n) {
  if (!cls().students.includes(n)) return;
  const d = el.ownerDocument,
    w = d.defaultView;
  d.querySelectorAll(".tv-abs").forEach((x) => x.remove());
  const r = el.getBoundingClientRect();
  const ab = isAbsent(n);
  const pop = d.createElement("div");
  pop.className = "tv-abs";
  pop.setAttribute("role", "dialog");
  pop.setAttribute("aria-label", n);
  pop.innerHTML = `<b>${esc(n)}</b><button class="b ${ab ? "save" : "soft"}" data-tvabs="1">${ab ? "✓ Er her alligevel" : "🚪 Fraværende i dag"}</button><button class="icon-btn xs" data-tvabs="0" aria-label="Luk">✕</button>`;
  pop.style.left = Math.max(8, Math.min(r.left, w.innerWidth - 300)) + "px";
  pop.style.top = Math.min(r.bottom + 6, w.innerHeight - 70) + "px";
  d.getElementById("board").appendChild(pop);
  pop.onclick = (ev) => {
    ev.stopPropagation();
    const x = ev.target.closest("[data-tvabs]");
    if (!x) return;
    pop.remove();
    if (x.dataset.tvabs !== "1") return;
    toggleAbsent(n);
    // tavler med egne visninger (grupper, makkere) tegnes også igen
    if (bdCustom && typeof gbd === "object" && gbd && $("bdGrid").querySelector(".gcards")) renderGroupBoard();
    else if (bdCustom && $("bdGrid").querySelector(".pcards") && cls().pairs.cur) boardHtml("🃏 Makkere", pairCards(cls().pairs.cur, true));
    toast(isAbsent(n) ? `🚪 ${n} er fraværende i dag` : `✓ ${n} er her i dag`);
  };
  setTimeout(() => pop.remove(), 10000);
}

