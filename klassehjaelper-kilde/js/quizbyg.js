
"use strict";
/* ================= 📝 QUIZBYGGER (2.42) =================
   Lærerens egne quizzer pr. klasse: cls().quizzes = [{ id, n, cid?, iid?, mix, qs: [{ q, a: [rigtigt, forkert…], x? }] }]
   a med ét svar = åbent spørgsmål (læreren viser svaret). Spilles i Quiz-modulet og på tavlen (quiz.js). */
const QB_MAX = { quizzes: 200, qs: 300, a: 6, q: 600, ans: 300 };

// tekst → spørgsmål. To formater (kan blandes):
//   Spørgsmål = rigtigt svar | forkert | forkert      (uden forkerte svar = åbent spørgsmål)
//   Spørgsmål            (linjen efter: * rigtigt, - forkert, > forklaring)
function quizParse(text) {
  const qs = [],
    bad = [];
  let cur = null;
  const clean = (s) => String(s || "").replace(/\s+/g, " ").trim();
  const push = () => {
    if (!cur) return;
    if (cur.a.length && cur.a[0] !== null) qs.push(cur);
    else bad.push([cur.line, cur.q + " (mangler rigtigt svar – skriv * foran)"]);
    cur = null;
  };
  String(text || "")
    .split(/\r?\n/)
    .forEach((raw, n) => {
      const line = raw.trim();
      if (!line || line.startsWith("#")) return;
      const opt = line.match(/^([*+✓\-–•])\s*(.+)$/);
      if (opt && cur) {
        const t = clean(opt[2]).slice(0, QB_MAX.ans);
        if (/^[*+✓]$/.test(opt[1])) {
          if (cur.a[0] === null) cur.a[0] = t;
          else cur.a.unshift(t);
        } else {
          if (!cur.a.length) cur.a.push(null);
          cur.a.push(t);
        }
        return;
      }
      if (/^>/.test(line) && cur) {
        cur.x = clean(line.slice(1)).slice(0, QB_MAX.q);
        return;
      }
      if (/^>/.test(line) && qs.length) {
        qs[qs.length - 1].x = clean(line.slice(1)).slice(0, QB_MAX.q);
        return;
      }
      push();
      const body = line.replace(/^(\d{1,3}[.)]|[Qq]\d*[.:)])\s+/, "");
      const eq = body.match(/^(.+?)\s*=\s*(.+)$/);
      if (eq && !/^https?:/i.test(body)) {
        const parts = eq[2]
          .split(/\s*[|;]\s*/)
          .map(clean)
          .filter(Boolean)
          .map((x) => x.slice(0, QB_MAX.ans));
        if (!parts.length) return bad.push([n + 1, line]);
        qs.push({ q: clean(eq[1]).slice(0, QB_MAX.q), a: [...new Set(parts)].slice(0, QB_MAX.a), line: n + 1 });
        return;
      }
      cur = { q: clean(body).slice(0, QB_MAX.q), a: [], line: n + 1 };
    });
  push();
  return {
    qs: qs.slice(0, QB_MAX.qs).map((x) => {
      const o = { q: x.q, a: x.a.filter((y) => y !== null).slice(0, QB_MAX.a) };
      if (x.x) o.x = x.x;
      return o;
    }),
    bad,
  };
}
function quizText(qs) {
  return (qs || []).map((x) => x.q + " = " + x.a.join(" | ") + (x.x ? "\n> " + x.x : "")).join("\n");
}
// rens (fra lager og sikkerhedskopier)
function quizzesClean(L) {
  return (Array.isArray(L) ? L : [])
    .filter((z) => z && typeof z === "object" && Array.isArray(z.qs))
    .slice(0, QB_MAX.quizzes)
    .map((z) => {
      const o = {
        id: String(z.id || uid()).slice(0, 40),
        n: String(z.n || "Quiz").slice(0, 200),
        mix: z.mix === true,
        qs: z.qs
          .filter((x) => x && typeof x.q === "string" && Array.isArray(x.a) && x.a.length && x.a.every((y) => typeof y === "string"))
          .slice(0, QB_MAX.qs)
          .map((x) => {
            const r = { q: x.q.slice(0, QB_MAX.q), a: x.a.slice(0, QB_MAX.a).map((y) => y.slice(0, QB_MAX.ans)) };
            if (typeof x.x === "string" && x.x) r.x = x.x.slice(0, QB_MAX.q);
            return r;
          }),
      };
      if (typeof z.cid === "string") o.cid = z.cid.slice(0, 40);
      if (typeof z.iid === "string") o.iid = z.iid.slice(0, 40);
      return o;
    });
}
const myQuizzes = () => (cls().quizzes = Array.isArray(cls().quizzes) ? cls().quizzes : []);
const myQuiz = (id) => myQuizzes().find((z) => z.id === id) || null;

// linjer "noget = noget" fra et forløb (eller én lektion)
function quizFromCourse(c, it) {
  const out = [];
  (it ? [it] : c.items || []).forEach((x) => {
    itemText(x)
      .split("\n")
      .map((l) => l.replace(/^\s*(- |\d+\.\s)/, "").replace(/\*\*(.+?)\*\*/g, "$1").trim())
      .forEach((l) => {
        if (/\s=\s|^[^=]{1,200}=[^=]{1,200}$/.test(l) && !/https?:/i.test(l) && !/^gloser?\s*:?\s*$/i.test(l)) out.push(l.replace(/^(gloser?|quiz)\s*:\s*/i, ""));
      });
  });
  return [...new Set(out)];
}

/* ---------- dialogen ---------- */
let qbDraft = null;
function qbHtml() {
  const D = qbDraft,
    P = quizParse(D.text);
  const open = P.qs.filter((x) => x.a.length < 2).length;
  const courses = cls().courses || [];
  return `<h2>🧠 Quizbygger</h2>
  <p class="small muted">Skriv eller indsæt spørgsmålene – ét pr. linje. Quizzen gemmes i klassen og kan spilles i Quiz-modulet og på tavlen.</p>
  <div class="row" style="gap:8px;align-items:end;flex-wrap:wrap">
    <label class="small" style="flex:1;min-width:220px"><b>Navn</b><br><input id="qbName" maxlength="200" value="${esc(D.n)}" placeholder="Fx Space words – uge 50" style="width:100%"></label>
    <label class="small"><b>Forløb</b> (valgfrit)<br><select id="qbCourse"><option value="">– intet –</option>${courses
      .map((c) => `<option value="${esc(c.id)}" ${D.cid === c.id ? "selected" : ""}>${esc(c.title || "Forløb")}</option>`)
      .join("")}</select></label>
    ${courses.length ? `<button class="b soft" data-qb="fetch" title="Hent linjer som “spaceship = rumskib” fra forløbet">📥 Hent fra forløbet</button>` : ""}
  </div>
  <textarea id="qbText" rows="12" spellcheck="false" style="width:100%;margin-top:8px;font-family:ui-monospace,Consolas,monospace;font-size:14px" placeholder="What is the capital of England? = London | Paris | Dublin | Oslo
spaceship = rumskib
Who wrote The Green Book? = Jill Paton Walsh | J.K. Rowling | Roald Dahl
> Forklaring vises, når svaret vises

Which planet is closest to the sun?
* Mercury
- Venus
- Mars">${esc(D.text)}</textarea>
  <details class="small" style="margin:4px 0 8px"><summary>Sådan skriver du spørgsmålene</summary>
    <ul style="margin:8px 0">
      <li><code>Spørgsmål = rigtigt svar | forkert | forkert</code> – svarmulighederne blandes på tavlen.</li>
      <li><code>Spørgsmål = svar</code> – uden forkerte svar bliver det et åbent spørgsmål, hvor du viser svaret (godt til gloser).</li>
      <li>Eller spørgsmålet på én linje og svarene under: <code>* rigtigt</code> og <code>- forkert</code>.</li>
      <li><code>&gt; tekst</code> under et spørgsmål er en forklaring. Linjer med <code>#</code> springes over.</li>
    </ul></details>
  <div id="qbInfo" class="small" aria-live="polite">${
    P.qs.length
      ? `✓ <b>${P.qs.length} spørgsmål</b>${open ? ` (${P.qs.length - open} med svarmuligheder, ${open} åbne)` : ""}`
      : `<span class="muted">Ingen spørgsmål endnu.</span>`
  }${P.bad.length ? `<br>⚠ Kunne ikke læses: ${P.bad.map((b) => `linje ${b[0]}`).join(", ")} – ${esc(P.bad[0][1].slice(0, 80))}` : ""}</div>
  <label class="small" style="display:block;margin:8px 0"><input type="checkbox" id="qbMix" ${D.mix ? "checked" : ""}> Bland rækkefølgen af spørgsmålene</label>
  <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px">
    <button class="b primary" data-qb="play" ${P.qs.length ? "" : "disabled"}>▶ Gem og spil på tavlen</button>
    <button class="b" data-qb="save" ${P.qs.length ? "" : "disabled"}>💾 Gem</button>
    <button class="b soft" data-qb="print" ${P.qs.length ? "" : "disabled"} title="Elevark uden svar og et facitark">🖨 Udskriv</button>
    <span style="flex:1"></span>
    ${D.id && myQuiz(D.id) ? `<button class="b soft" data-qb="del">🗑 Slet</button>` : ""}
    <button class="b soft" data-qb="close">Luk</button>
  </div>`;
}
function qbInfo() {
  // kun info-linjen og knapperne tegnes om, så markøren bliver i tekstfeltet
  const tmp = document.createElement("div");
  tmp.innerHTML = qbHtml();
  $("qbInfo").replaceWith(tmp.querySelector("#qbInfo"));
  const n = quizParse(qbDraft.text).qs.length;
  qa('#modalCard [data-qb="play"], #modalCard [data-qb="save"], #modalCard [data-qb="print"]').forEach((b) => (b.disabled = !n));
}
function quizBuilder(o = {}) {
  const z = o.id ? myQuiz(o.id) : null;
  qbDraft = {
    id: z ? z.id : null,
    n: z ? z.n : o.n || "",
    cid: z ? z.cid || "" : o.cid || "",
    iid: z ? z.iid || "" : o.iid || "",
    mix: z ? z.mix : false,
    text: z ? quizText(z.qs) : o.text || "",
  };
  const m = openModal(qbHtml(), "wide qb-modal");
  m.oninput = (e) => {
    const t = e.target;
    if (t.id === "qbName") qbDraft.n = t.value;
    if (t.id === "qbText") {
      qbDraft.text = t.value;
      qbInfo();
    }
  };
  m.onchange = (e) => {
    if (e.target.id === "qbCourse") qbDraft.cid = e.target.value;
    if (e.target.id === "qbMix") qbDraft.mix = e.target.checked;
  };
  m.onclick = (e) => {
    const b = e.target.closest("[data-qb]");
    if (!b || b.disabled) return;
    const a = b.dataset.qb;
    if (a === "close") return closeModal();
    if (a === "fetch") {
      const c = (cls().courses || []).find((x) => x.id === qbDraft.cid) || (cls().courses || [])[0];
      if (!c) return;
      qbDraft.cid = c.id;
      const L = quizFromCourse(c);
      if (!L.length) return toast(`Ingen linjer som “spaceship = rumskib” i ${c.title || "forløbet"}.`, "warn");
      qbDraft.text = (qbDraft.text.trim() ? qbDraft.text.trim() + "\n" : "") + L.join("\n");
      if (!qbDraft.n) qbDraft.n = (c.title || "Quiz").slice(0, 200);
      m.innerHTML = qbHtml();
      return toast(`${L.length} linjer hentet fra ${c.title || "forløbet"}.`);
    }
    if (a === "del") {
      return confirmBox(`Slet quizzen <b>${esc(qbDraft.n || "Quiz")}</b>?`, "Slet").then((ok) => {
        if (!ok) return;
        checkpoint();
        cls().quizzes = myQuizzes().filter((z) => z.id !== qbDraft.id);
        if (quizCfg().src === qbDraft.id) quizCfg().src = "";
        save();
        closeModal();
        quizUse(quizCfg().src || "");
      });
    }
    const P = quizParse(qbDraft.text);
    if (!P.qs.length) return;
    if (a === "print") return quizPrint({ n: qbDraft.n || "Quiz", qs: P.qs });
    // gem
    checkpoint();
    let z = qbDraft.id && myQuiz(qbDraft.id);
    if (!z) {
      z = { id: uid() };
      myQuizzes().unshift(z);
      qbDraft.id = z.id;
    }
    z.n = (qbDraft.n.trim() || "Quiz " + new Date().toLocaleDateString("da-DK")).slice(0, 200);
    z.mix = qbDraft.mix;
    z.qs = P.qs;
    if (qbDraft.cid) z.cid = qbDraft.cid;
    else delete z.cid;
    if (qbDraft.iid) z.iid = qbDraft.iid;
    cls().quizzes = quizzesClean(myQuizzes());
    save();
    closeModal();
    if (z.iid && typeof renderCourse === "function" && course()) renderCourse();
    toast(`💾 ${z.n} er gemt (${z.qs.length} spørgsmål).`);
    if (a === "play") {
      quizUse(z.id);
      openBoard("quiz");
    } else if (quizCfg().src === z.id) quizUse(z.id);
    else quizRedraw();
  };
}
// vælg quiz (id) eller de indbyggede spørgsmål ("")
function quizUse(id) {
  const C = quizCfg();
  C.src = id && myQuiz(id) ? id : "";
  QZ.my = null;
  QZ.q = null;
  save();
  quizNext();
  quizRedraw();
}
function quizPrint(z) {
  const L = z.qs.map((x) => ({ q: x.q, o: x.a.length > 1 ? shuffle(x.a.slice()) : null, a: x.a[0] }));
  const head = `<h1 style="font:700 20pt system-ui;margin:0 0 4mm">${esc(z.n)}</h1><p style="font:11pt system-ui;margin:0 0 6mm">Navn: ______________________________</p>`;
  const sheet = L.map(
    (x, i) =>
      `<div class="qp"><b>${i + 1}. ${esc(x.q)}</b>${
        x.o ? `<ol type="A">${x.o.map((o) => `<li>${esc(o)}</li>`).join("")}</ol>` : `<div class="ln"></div>`
      }</div>`,
  ).join("");
  const key = L.map((x, i) => `<li>${esc(x.q)} – <b>${x.o ? "ABCDEF"[x.o.indexOf(x.a)] + ") " : ""}${esc(x.a)}</b></li>`).join("");
  printHtml(
    `<style>.qp{font:12pt system-ui;margin:0 0 5mm;break-inside:avoid}.qp ol{margin:2mm 0 0}.ln{border-bottom:1px solid #999;height:9mm}.fk{break-before:page;font:11pt system-ui}</style>${head}${sheet}<div class="fk"><h2 style="font:700 16pt system-ui">Facit – ${esc(z.n)}</h2><ol>${key}</ol></div>`,
    z.n,
  );
}

/* ---------- lektionsknap i Forløb ---------- */
function itemQuizBtn(it, c) {
  const z = myQuizzes().find((q) => q.iid === it.id);
  if (z) return `<button class="chip-btn" data-ia="quiz" title="Spil quizzen “${esc(z.n)}” på tavlen">🧠 Quiz ✓</button>`;
  if (quizFromCourse(c, it).length < 2) return "";
  return `<button class="chip-btn" data-ia="quiz" title="Lav en quiz af lektionens linjer med “=”">🧠 Quiz</button>`;
}
function itemQuiz(c, it) {
  const z = myQuizzes().find((q) => q.iid === it.id);
  if (z) return quizBuilder({ id: z.id });
  quizBuilder({ n: (richPlain(itemText(it).split("\n")[0] || c.title || "Quiz").replace(/^\s*(- |\d+\.\s)/, "") || "Quiz").slice(0, 120), cid: c.id, iid: it.id, text: quizFromCourse(c, it).join("\n") });
}

// data, der blev læst, før denne fil var indlæst, renses nu
(DB.classes || []).forEach((c) => {
  if (c.quizzes !== undefined) c.quizzes = quizzesClean(c.quizzes);
});

