
"use strict";
/* Indlæsning af filer uden internet: Word (.docx), Excel (.xlsx), PowerPoint (.pptx),
   OpenDocument (.odt), PDF, tekst, Markdown, CSV og HTML.
   Alt bliver til en liste af "blokke": overskrifter, afsnit og tabeller.
   Bagefter laver blocksToPlan() blokkene om til en forløbsplan. */

/* ---------- zip (docx, xlsx, pptx og odt er zip-filer med XML indeni) ---------- */
async function unzip(buf) {
  const dv = new DataView(buf);
  let e = buf.byteLength - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0)
    throw Error(
      "Filen kunne ikke åbnes. Er den gemt i et ældre format (.doc/.xls/.ppt)? Gem den som .docx/.xlsx/.pptx og prøv igen",
    );
  const n = dv.getUint16(e + 10, true);
  let p = dv.getUint32(e + 16, true);
  const files = {};
  const td = new TextDecoder();
  for (let i = 0; i < n; i++) {
    const comp = dv.getUint16(p + 10, true),
      csize = dv.getUint32(p + 20, true),
      nl = dv.getUint16(p + 28, true),
      xl = dv.getUint16(p + 30, true),
      cl = dv.getUint16(p + 32, true),
      off = dv.getUint32(p + 42, true);
    files[td.decode(new Uint8Array(buf, p + 46, nl))] = { comp, csize, off };
    p += 46 + nl + xl + cl;
  }
  return {
    names: Object.keys(files),
    has: (name) => !!files[name],
    async text(name) {
      const f = files[name];
      if (!f) return null;
      const lnl = dv.getUint16(f.off + 26, true),
        lxl = dv.getUint16(f.off + 28, true);
      const data = new Uint8Array(buf, f.off + 30 + lnl + lxl, f.csize);
      let out;
      if (f.comp === 0) out = data;
      else if (f.comp === 8) {
        if (!window.DecompressionStream)
          throw Error(
            "Browseren er for gammel til at åbne filen. Brug en nyere Chrome, Edge, Safari eller Firefox",
          );
        out = new Uint8Array(
          await new Response(
            new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw")),
          ).arrayBuffer(),
        );
      } else throw Error("Ukendt komprimering i filen");
      return td.decode(out);
    },
  };
}
const xml = (s) => new DOMParser().parseFromString(s, "application/xml");
const kids = (el, name) => [...el.children].filter((c) => !name || c.localName === name);
const desc = (el, name) => [...el.getElementsByTagNameNS("*", name)];
const attr = (el, name) => {
  if (!el) return null;
  for (const a of el.attributes) if (a.localName === name) return a.value;
  return null;
};
// r:id (relationship-id) – ikke at forveksle med et almindeligt id-attribut
const relId = (el) => {
  for (const a of el.attributes)
    if (a.localName === "id" && /relationships/.test(a.namespaceURI || "")) return a.value;
  return attr(el, "id");
};
async function rels(z, path) {
  const s = await z.text(path);
  const m = {};
  if (s)
    desc(xml(s), "Relationship").forEach(
      (r) => (m[r.getAttribute("Id")] = r.getAttribute("Target")),
    );
  return m;
}
const clean = (s) =>
  s
    .replace(/[\u200b\u200c\ufeff]/g, "")
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .trim();

/* ---------- Word (.docx) ---------- */
async function docxBlocks(z) {
  const doc = xml(await z.text("word/document.xml"));
  const R = await rels(z, "word/_rels/document.xml.rels");
  const styles = {};
  const st = await z.text("word/styles.xml");
  if (st)
    desc(xml(st), "style").forEach((s) => {
      const nm = desc(s, "name")[0];
      const lv = desc(s, "outlineLvl")[0];
      styles[attr(s, "styleId")] = {
        name: nm ? attr(nm, "val") : "",
        lvl: lv ? +attr(lv, "val") : null,
      };
    });
  // Lister: hvilken slags punkt (•, 1., a.) hvert niveau har
  const numFmt = {};
  const nx = await z.text("word/numbering.xml");
  if (nx) {
    const nd = xml(nx);
    const abs = {};
    desc(nd, "abstractNum").forEach((a) => {
      const lv = {};
      kids(a, "lvl").forEach((l) => {
        const f = desc(l, "numFmt")[0],
          st = desc(l, "start")[0];
        lv[attr(l, "ilvl")] = { f: f ? attr(f, "val") : "bullet", s: st ? +attr(st, "val") : 1 };
      });
      abs[attr(a, "abstractNumId")] = lv;
    });
    desc(nd, "num").forEach((n) => {
      const a = desc(n, "abstractNumId")[0];
      if (a) numFmt[attr(n, "numId")] = abs[attr(a, "val")] || {};
    });
  }
  const counters = {};
  const on = (r, tag) =>
    kids(desc(r, "rPr")[0] || r, tag).some((b) => !/^(0|false|none)$/.test(attr(b, "val") || ""));
  // Tekst med formatering: **fed**, _kursiv_ og punkter med indrykning ("  - " / "1. ")
  const richText = (p) => {
    const segs = [];
    const walk = (el) => {
      for (const c of el.children) {
        const ln = c.localName;
        if (ln === "r") {
          let t = "";
          for (const x of c.children)
            if (x.localName === "t") t += x.textContent;
            else if (x.localName === "tab") t += " ";
            else if (x.localName === "br" || x.localName === "cr") t += "\n";
          if (t) segs.push({ t, b: on(c, "b"), i: on(c, "i") });
        } else if (ln === "hyperlink") {
          const before = segs.length;
          walk(c);
          const id = relId(c);
          const url = id && R[id];
          const got = segs.slice(before).map((x) => x.t).join("");
          if (url && /^https?:/.test(url) && !got.includes(url)) segs.push({ t: " (" + url + ")" });
        } else if (ln !== "pPr" && ln !== "rPr" && ln !== "instrText" && ln !== "delText") walk(c);
      }
    };
    walk(p);
    // sæt ens formateret tekst sammen og læg mærkerne uden om mellemrummene
    const m = [];
    segs.forEach((x) => {
      const l = m.at(-1);
      if (l && !!l.b === !!x.b && !!l.i === !!x.i) l.t += x.t;
      else m.push({ ...x });
    });
    let s = m
      .map((x) => {
        if (!x.b && !x.i) return x.t;
        const mm = x.t.match(/^(\s*)([\s\S]*?)(\s*)$/);
        if (!mm[2] || !/[\p{L}\d]/u.test(mm[2])) return x.t;
        let core = mm[2];
        if (x.i) core = "_" + core + "_";
        if (x.b) core = "**" + core + "**";
        return mm[1] + core + mm[3];
      })
      .join("");
    s = clean(s);
    if (!s) return "";
    const np = desc(p, "numPr")[0];
    if (np) {
      const il = desc(np, "ilvl")[0],
        ni = desc(np, "numId")[0];
      const lvl = il ? +attr(il, "val") : 0,
        id = ni ? attr(ni, "val") : "0";
      if (id !== "0") {
        const f = (numFmt[id] || {})[lvl] || { f: "bullet", s: 1 };
        const cc = (counters[id] = counters[id] || []);
        cc[lvl] = (cc[lvl] || 0) + 1;
        cc.length = lvl + 1;
        const n = f.s - 1 + cc[lvl];
        const mark =
          f.f === "decimal"
            ? n + ". "
            : /lowerLetter/.test(f.f)
              ? "- "
              : "- ";
        s = "  ".repeat(Math.min(lvl, 4)) + mark + s;
      }
    }
    return s;
  };
  const runText = (p) => {
    let s = "";
    const walk = (el) => {
      for (const c of el.children) {
        const ln = c.localName;
        if (ln === "t") s += c.textContent;
        else if (ln === "tab") s += " ";
        else if (ln === "br" || ln === "cr") s += "\n";
        else if (ln === "hyperlink") {
          const before = s.length;
          walk(c);
          const id = relId(c);
          const url = id && R[id];
          if (url && /^https?:/.test(url) && !s.slice(before).includes(url)) s += " (" + url + ")";
        } else if (ln !== "pPr" && ln !== "rPr" && ln !== "instrText" && ln !== "delText") walk(c);
      }
    };
    walk(p);
    return clean(s);
  };
  const para = (p) => {
    const text = runText(p);
    if (!text) return null;
    const ps = desc(p, "pStyle")[0];
    const sid = ps ? attr(ps, "val") : "";
    const sty = styles[sid] || {};
    const nm = (sty.name || sid || "").toLowerCase();
    let lvl = null;
    if (/^title$|^titel$/.test(nm)) lvl = 0;
    const hm = nm.match(/heading\s*(\d)|overskrift\s*(\d)/);
    if (hm) lvl = +(hm[1] || hm[2]);
    if (lvl === null && sty.lvl !== null && sty.lvl !== undefined && sty.lvl < 9) lvl = sty.lvl + 1;
    const ol = desc(p, "outlineLvl")[0];
    if (lvl === null && ol && +attr(ol, "val") < 9) lvl = +attr(ol, "val") + 1;
    // Et kort afsnit, hvor al tekst er fed, regnes som en lille overskrift.
    if (lvl === null && text.length < 70 && !/[.!?]$/.test(text)) {
      const runs = desc(p, "r").filter((r) => desc(r, "t").some((t) => t.textContent.trim()));
      if (
        runs.length &&
        runs.every((r) =>
          desc(r, "b").some((b) => attr(b, "val") !== "0" && attr(b, "val") !== "false"),
        )
      )
        lvl = 4;
    }
    if (lvl !== null) return { type: "h", level: lvl, text };
    return {
      type: "p",
      text,
      bullet: !!desc(p, "numPr").length || /^list/.test(nm),
    };
  };
  const out = [];
  const body = desc(doc, "body")[0];
  const walk = (el) => {
    for (const c of kids(el)) {
      if (c.localName === "p") {
        const b = para(c);
        if (b) out.push(b);
      } else if (c.localName === "tbl") {
        // en celle, der går over flere kolonner (gridSpan), gentages, så kolonnerne passer
        const spanned = (tr) =>
          kids(tr, "tc").flatMap((tc) => {
            const g = desc(tc, "gridSpan")[0];
            const n = g ? Math.min(12, Math.max(1, +attr(g, "val") || 1)) : 1;
            return Array(n).fill(tc);
          });
        const rows = kids(c, "tr").map((tr) =>
          spanned(tr).map((tc) =>
            kids(tc)
              .filter((x) => x.localName === "p" || x.localName === "tbl")
              .map((x) =>
                x.localName === "p"
                  ? runText(x)
                  : desc(x, "t")
                      .map((t) => t.textContent)
                      .join(" "),
              )
              .filter(Boolean)
              .join("\n"),
          ),
        );
        // samme tabel med formatering og punkter bevaret (bruges til indholdet i cellerne)
        const rich = kids(c, "tr").map((tr) =>
          spanned(tr).map((tc) =>
            kids(tc)
              .filter((x) => x.localName === "p")
              .map(richText)
              .join("\n")
              .replace(/\n{2,}/g, "\n")
              .trim(),
          ),
        );
        if (rows.length) out.push({ type: "table", rows, rich });
      } else if (
        c.localName === "sdt" ||
        c.localName === "sdtContent" ||
        c.localName === "customXml"
      )
        walk(c);
    }
  };
  walk(body);
  // lærerinitialer i sidehovedet (som i skabelonen), fx "JK" eller "JK / HJ"
  for (const n of z.names.filter((x) => /^word\/header\d*\.xml$/.test(x))) {
    const t = clean(desc(xml(await z.text(n)), "t").map((x) => x.textContent).join(" "));
    if (t && INITIALS_RX.test(t)) {
      out.meta = Object.assign(out.meta || {}, { authorLine: t });
      break;
    }
  }
  return out;
}

/* ---------- OpenDocument tekst (.odt) ---------- */
async function odtBlocks(z) {
  const doc = xml(await z.text("content.xml"));
  const out = [];
  const txt = (el) => clean(el.textContent);
  const walk = (el, inList) => {
    for (const c of kids(el)) {
      const ln = c.localName;
      if (ln === "h") {
        const t = txt(c);
        if (t)
          out.push({
            type: "h",
            level: +(attr(c, "outline-level") || 1),
            text: t,
          });
      } else if (ln === "p") {
        const t = txt(c);
        if (t) out.push({ type: "p", text: t, bullet: inList });
      } else if (ln === "list") walk(c, true);
      else if (ln === "list-item") walk(c, true);
      else if (ln === "table") {
        const rows = desc(c, "table-row").map((r) =>
          kids(r, "table-cell").map((tc) => kids(tc).map(txt).filter(Boolean).join("\n")),
        );
        out.push({ type: "table", rows });
      } else if (ln === "section" || ln === "text" || ln === "body") walk(c, inList);
    }
  };
  walk(desc(doc, "text")[0] || doc.documentElement, false);
  return out;
}

/* ---------- Excel (.xlsx) ---------- */
function colIdx(ref) {
  let n = 0;
  for (const ch of ref.replace(/\d+/g, "")) n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
}
function excelDate(v) {
  const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 864e5);
  return `${d.getUTCDate()}/${d.getUTCMonth() + 1}/${d.getUTCFullYear()}`;
}
async function xlsxBlocks(z) {
  const wb = xml(await z.text("xl/workbook.xml"));
  const R = await rels(z, "xl/_rels/workbook.xml.rels");
  const ss = [];
  const sst = await z.text("xl/sharedStrings.xml");
  if (sst)
    desc(xml(sst), "si").forEach((si) =>
      ss.push(
        desc(si, "t")
          .map((t) => t.textContent)
          .join(""),
      ),
    );
  // Celler med datoformat
  const dateStyles = new Set();
  const sty = await z.text("xl/styles.xml");
  if (sty) {
    const sd = xml(sty);
    const custom = {};
    desc(sd, "numFmt").forEach(
      (f) => (custom[attr(f, "numFmtId")] = (attr(f, "formatCode") || "").toLowerCase()),
    );
    const xfs = desc(sd, "cellXfs")[0];
    if (xfs)
      kids(xfs, "xf").forEach((xf, i) => {
        const id = +attr(xf, "numFmtId");
        const code = custom[id] || "";
        if (
          (id >= 14 && id <= 22) ||
          (/[dy]/.test(code.replace(/"[^"]*"/g, "")) && !/h|s/.test(code))
        )
          dateStyles.add(i);
      });
  }
  const out = [];
  const sheets = desc(wb, "sheet");
  for (const sh of sheets) {
    let target = R[relId(sh)] || "";
    target = target.replace(/^\/?xl\//, "");
    const s = await z.text("xl/" + target);
    if (!s) continue;
    const rows = [];
    desc(xml(s), "row").forEach((r) => {
      const ri = +attr(r, "r") - 1 || rows.length;
      const row = [];
      kids(r, "c").forEach((c, k) => {
        const ref = attr(c, "r");
        const ci = ref ? colIdx(ref) : k;
        const t = attr(c, "t");
        const v = kids(c, "v")[0];
        let val = "";
        if (t === "s") val = ss[+v?.textContent] ?? "";
        else if (t === "inlineStr")
          val = desc(c, "t")
            .map((x) => x.textContent)
            .join("");
        else if (v) {
          val = v.textContent;
          if (
            t !== "str" &&
            t !== "b" &&
            t !== "e" &&
            dateStyles.has(+attr(c, "s")) &&
            +val > 20000 &&
            +val < 80000
          )
            val = excelDate(+val);
        }
        row[ci] = clean(String(val));
      });
      rows[ri] = Array.from(row, (x) => x || "");
    });
    const rr = rows.filter((r) => r && r.some(Boolean));
    if (rr.length) {
      if (sheets.length > 1)
        out.push({
          type: "h",
          level: 1,
          text: attr(sh, "name") || "",
          sheet: true,
        });
      out.push({ type: "table", rows: rr });
    }
  }
  return out;
}

/* ---------- PowerPoint (.pptx) ---------- */
async function pptxBlocks(z) {
  const pres = xml(await z.text("ppt/presentation.xml"));
  const R = await rels(z, "ppt/_rels/presentation.xml.rels");
  const out = [];
  let k = 0;
  for (const sid of desc(pres, "sldId")) {
    const target = (R[relId(sid)] || "").replace(/^\/?ppt\//, "");
    const s = await z.text("ppt/" + target);
    if (!s) continue;
    k++;
    const d = xml(s);
    let title = "",
      isTitleSlide = false;
    const lines = [],
      tables = [];
    desc(d, "sp").forEach((sp) => {
      const ph = desc(sp, "ph")[0];
      const type = ph ? attr(ph, "type") || "" : "";
      const paras = desc(sp, "p")
        .map((p) => ({
          t: clean(
            desc(p, "t")
              .map((t) => t.textContent)
              .join(""),
          ),
          lvl: +(attr(desc(p, "pPr")[0], "lvl") || 0),
        }))
        .filter((p) => p.t);
      if (!paras.length) return;
      if ((type === "title" || type === "ctrTitle") && !title) {
        title = paras.map((p) => p.t).join(" ");
        isTitleSlide = type === "ctrTitle";
      } else paras.forEach((p) => lines.push(p));
    });
    desc(d, "tbl").forEach((tb) => {
      tables.push(
        desc(tb, "tr").map((tr) =>
          desc(tr, "tc").map((tc) =>
            clean(
              desc(tc, "p")
                .map((p) =>
                  desc(p, "t")
                    .map((t) => t.textContent)
                    .join(""),
                )
                .join("\n"),
            ),
          ),
        ),
      );
    });
    if (!title && lines.length) title = lines.shift().t;
    out.push({
      type: "h",
      level: isTitleSlide ? 0 : 1,
      text: title || "Slide " + k,
      slide: k,
    });
    lines.forEach((l) => out.push({ type: "p", text: l.t, bullet: true }));
    tables.forEach((rows) => out.push({ type: "table", rows }));
  }
  return out;
}

/* ---------- PDF (via pdf.js, som ligger inde i filen) ---------- */
let pdfjsP = null;
function loadPdfjs() {
  if (!pdfjsP)
    pdfjsP = (async () => {
      const src = await gunzipText("pdfjsSrc");
      const wsrc = await gunzipText("pdfWorkerSrc");
      if (!src || src.length < 1000) throw Error("PDF-læseren mangler i denne udgave af filen");
      // pdf.js lægges ind som scripts, hvis indhold er godkendt i CSP'en (sha256 beregnes, når filen
      // bygges) – så skal browseren ikke tillade scripts fra blob:-adresser.
      const run = (text, name) =>
        new Promise((res, rej) => {
          const t = setTimeout(() => rej(Error("PDF-læseren kunne ikke starte")), 20000);
          addEventListener(name + "-ready", () => (clearTimeout(t), res(globalThis[name])), { once: true });
          const sc = document.createElement("script");
          sc.type = "module";
          sc.textContent = text;
          sc.onerror = () => (clearTimeout(t), rej(Error("PDF-læseren blev blokeret")));
          document.head.appendChild(sc);
        });
      // pdf.js kører i selve siden (uden en separat worker). Det virker også, når filen
      // åbnes direkte fra computeren, hvor browsere ofte blokerer for workers.
      if (!globalThis.pdfjsWorker) await run(wsrc, "pdfjsWorker");
      const lib = globalThis.__khPdfjs || (await run(src, "__khPdfjs"));
      lib.GlobalWorkerOptions.workerSrc = "inline"; // bruges ikke – arbejderen ligger allerede i siden
      return lib;
    })();
  return pdfjsP;
}
/* ---------- PDF ----------
   Tabeller findes først ud fra tabellens streger (kanter), så det er ligegyldigt, om teksten i
   cellerne står øverst eller i midten. Har tabellen ingen streger, findes rækkerne ud fra
   luften mellem dem. Resten af teksten bliver til overskrifter og afsnit. */
async function pageRules(page, lib) {
  const O = lib.OPS,
    ol = await page.getOperatorList();
  const mul = (m, n) => [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
  const ap = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  let ctm = [1, 0, 0, 1, 0, 0];
  const st = [],
    H = [],
    V = [],
    Hf = [],
    Vf = [];
  // kanter fra farvede felter (baggrunde, markeringer) bruges kun, hvis siden ingen streger har
  const seg = (a, b, fat) => {
    const HH = fat ? Hf : H,
      VV = fat ? Vf : V;
    const dx = Math.abs(a[0] - b[0]),
      dy = Math.abs(a[1] - b[1]);
    if (dy < 1.5 && dx > 6)
      HH.push({ y: (a[1] + b[1]) / 2, a: Math.min(a[0], b[0]), b: Math.max(a[0], b[0]) });
    else if (dx < 1.5 && dy > 6)
      VV.push({ x: (a[0] + b[0]) / 2, a: Math.min(a[1], b[1]), b: Math.max(a[1], b[1]) });
  };
  for (let i = 0; i < ol.fnArray.length; i++) {
    const f = ol.fnArray[i],
      A = ol.argsArray[i];
    if (f === O.save) st.push(ctm);
    else if (f === O.restore) ctm = st.pop() || [1, 0, 0, 1, 0, 0];
    else if (f === O.transform) ctm = mul(ctm, A);
    else if (f === O.constructPath) {
      const ops = A[0],
        c = A[1];
      let k = 0,
        cur = null,
        start = null;
      for (const op of ops) {
        if (op === O.rectangle) {
          const [x, y, w, h] = c.slice(k, k + 4);
          k += 4;
          const p = [ap(ctm, x, y), ap(ctm, x + w, y), ap(ctm, x + w, y + h), ap(ctm, x, y + h)];
          const W = Math.abs(p[1][0] - p[0][0]) + Math.abs(p[1][1] - p[0][1]),
            Hh = Math.abs(p[3][1] - p[0][1]) + Math.abs(p[3][0] - p[0][0]);
          if (Hh <= 3 && W > 6)
            H.push({
              y: (p[0][1] + p[3][1]) / 2,
              a: Math.min(p[0][0], p[1][0]),
              b: Math.max(p[0][0], p[1][0]),
            });
          else if (W <= 3 && Hh > 6)
            V.push({
              x: (p[0][0] + p[1][0]) / 2,
              a: Math.min(p[0][1], p[3][1]),
              b: Math.max(p[0][1], p[3][1]),
            });
          else if (W > 15 && Hh > 5 && Hh < 300)
            [
              [0, 1],
              [1, 2],
              [2, 3],
              [3, 0],
            ].forEach(([u, v]) => seg(p[u], p[v], true));
        } else if (op === O.moveTo) {
          cur = start = ap(ctm, c[k], c[k + 1]);
          k += 2;
        } else if (op === O.lineTo) {
          const n = ap(ctm, c[k], c[k + 1]);
          k += 2;
          if (cur) seg(cur, n);
          cur = n;
        } else if (op === O.curveTo) k += 6;
        else if (op === O.curveTo2 || op === O.curveTo3) k += 4;
        else if (op === O.closePath) {
          if (cur && start) seg(cur, start);
          cur = start;
        }
      }
    }
  }
  return H.length + V.length > 4 ? { H, V } : { H: H.concat(Hf), V: V.concat(Vf) };
}
// Saml streger på (næsten) samme højde/plads til lange linjer
function mergeRules(list, key) {
  const out = [];
  list
    .slice()
    .sort((p, q) => p[key] - q[key] || p.a - q.a)
    .forEach((s) => {
      let g = out.find((o) => Math.abs(o[key] - s[key]) < 1.6);
      if (!g) out.push((g = { [key]: s[key], segs: [] }));
      g.segs.push([s.a, s.b]);
    });
  out.forEach((g) => {
    g.segs.sort((p, q) => p[0] - q[0]);
    const m = [];
    g.segs.forEach((s) =>
      m.length && s[0] <= m.at(-1)[1] + 3
        ? (m.at(-1)[1] = Math.max(m.at(-1)[1], s[1]))
        : m.push(s.slice()),
    );
    g.segs = m;
  });
  return out;
}
// Tekst i en celle. Linjer, der fylder cellens bredde, er ombrudt tekst og sættes sammen med
// mellemrum. Korte linjer, punkter og ugedage beholder deres linjeskift. Ombrudte links sættes sammen.
function cellText(items) {
  const lines = [];
  items
    .slice()
    .sort((p, q) => q.y - p.y || p.x - q.x)
    .forEach((it) => {
      let l = lines.find((l) => Math.abs(l.y - it.y) < it.size * 0.45);
      if (!l) lines.push((l = { y: it.y, items: [], size: it.size }));
      l.items.push(it);
    });
  lines.sort((p, q) => q.y - p.y);
  lines.forEach((l) => {
    l.items.sort((p, q) => p.x - q.x);
    let s = "",
      end = null;
    l.items.forEach((it) => {
      if (end !== null && it.x - end > it.size * 0.15 && !s.endsWith(" ") && !it.s.startsWith(" "))
        s += " ";
      s += it.s;
      end = it.x + it.w;
    });
    l.s = clean(s);
    l.x1 = end;
    l.size = Math.max(...l.items.map((i) => i.size));
  });
  const maxR = Math.max(...lines.map((l) => l.x1));
  let out = "";
  lines.forEach((l, i) => {
    if (!l.s) return;
    if (!out) return (out = l.s);
    const p = lines[i - 1];
    const urlCont =
      /https?:\/\/\S*$/.test(out) &&
      /^[\w\-.%/?=&#~+:;,!@]+(\s|$)/.test(l.s) &&
      !/^(https?|www)/.test(l.s);
    if (urlCont) return (out += l.s);
    const hard =
      p.x1 < maxR - p.size * 4 ||
      /^([-–•●○▪◦*]|\d+[.)]\s|\d+\.\S)/.test(l.s) ||
      /^(uge\s*\d|mandag|tirsdag|onsdag|torsdag|fredag|lektion\s*\d)/i.test(l.s) ||
      /[:!?]$/.test(p.s);
    out += (hard ? "\n" : " ") + l.s;
  });
  return clean(out);
}
// Tabeller med streger: rækker og kolonner ligger mellem stregerne
function gridTables(items, rules, page) {
  const Hs = mergeRules(rules.H, "y"),
    Vs = mergeRules(rules.V, "x");
  const lines = [];
  Hs.forEach((g) => g.segs.forEach(([a, b]) => b - a > 30 && lines.push({ y: g.y, a, b })));
  const groups = [];
  lines
    .sort((p, q) => q.y - p.y)
    .forEach((l) => {
      let g = groups.find((g) => Math.abs(g.a - l.a) < 5 && Math.abs(g.b - l.b) < 5);
      if (!g) groups.push((g = { a: l.a, b: l.b, ys: [] }));
      if (!g.ys.some((y) => Math.abs(y - l.y) < 2)) g.ys.push(l.y);
    });
  // Streger, der kun går et stykke ind i tabellen (fordi en celle er flettet over flere rækker),
  // er også rækkeskel – hvis de starter eller slutter ved tabellens kant
  lines.forEach((l) => {
    groups.forEach((g) => {
      if (g.a === l.a && g.b === l.b) return;
      const wide = g.b - g.a;
      const atV = (x) => Vs.some((v) => Math.abs(v.x - x) < 2.5);
      const edge =
        (Math.abs(l.a - g.a) < 2.5 && atV(l.b)) || (Math.abs(l.b - g.b) < 2.5 && atV(l.a));
      if (
        edge &&
        l.b - l.a > wide * 0.2 &&
        l.a >= g.a - 5 &&
        l.b <= g.b + 5 &&
        !g.ys.some((y) => Math.abs(y - l.y) < 2)
      ) {
        const top = Math.max(...g.ys),
          bot = Math.min(...g.ys);
        if (l.y < top && l.y > bot) g.ys.push(l.y);
      }
    });
  });
  // Ved et sideskift tegnes der ofte ingen vandret streg: lodrette streger, der går længere op
  // eller ned end tabellens yderste vandrette streg, giver en ekstra kant
  const Vlong = [];
  Vs.forEach((v) => v.segs.forEach(([a, b]) => b - a > 15 && Vlong.push({ x: v.x, a, b })));
  groups.forEach((g) => {
    const inside = Vlong.filter((v) => v.x >= g.a - 3 && v.x <= g.b + 3);
    const top = Math.max(...g.ys),
      bot = Math.min(...g.ys);
    const up = Math.max(top, ...inside.filter((v) => v.a <= top + 3).map((v) => v.b));
    const down = Math.min(bot, ...inside.filter((v) => v.b >= bot - 3).map((v) => v.a));
    if (up > top + 8) g.ys.push(up);
    if (down < bot - 8) g.ys.push(down);
  });
  // En side med kun lodrette streger (en række, der fylder hele siden)
  const claimed = (v) =>
    groups.some(
      (g) =>
        v.x >= g.a - 3 &&
        v.x <= g.b + 3 &&
        v.b >= Math.min(...g.ys) - 3 &&
        v.a <= Math.max(...g.ys) + 3,
    );
  const free = Vlong.filter((v) => !claimed(v));
  if (free.length >= 3) {
    const a = Math.min(...free.map((v) => v.x)),
      b = Math.max(...free.map((v) => v.x));
    const top = Math.max(...free.map((v) => v.b)),
      bot = Math.min(...free.map((v) => v.a));
    if (b - a > 60 && top - bot > 30) groups.push({ a, b, ys: [top, bot] });
  }
  // To vandrette streger hører til samme tabel, hvis en lodret streg forbinder dem
  const linked = (g, y1, y2) =>
    Vs.some(
      (v) =>
        v.x >= g.a - 3 && v.x <= g.b + 3 && v.segs.some(([a, b]) => a <= y2 + 2 && b >= y1 - 2),
    );
  const split = [];
  groups.forEach((g) => {
    g.ys.sort((p, q) => q - p);
    let cur = { a: g.a, b: g.b, ys: [g.ys[0]] };
    for (let i = 1; i < g.ys.length; i++) {
      if (linked(g, g.ys[i - 1], g.ys[i])) cur.ys.push(g.ys[i]);
      else {
        split.push(cur);
        cur = { a: g.a, b: g.b, ys: [g.ys[i]] };
      }
    }
    split.push(cur);
  });
  // De bredeste tabeller først, så tekst i en tabel inde i en celle bliver i cellen
  split.sort((p, q) => q.b - q.a - (p.b - p.a));
  const tables = [];
  // En ramme om hele siden (kun to vandrette streger) med en rigtig tabel indeni er ikke en tabel
  const frame = (g) =>
    g.ys.length === 2 &&
    split.some(
      (h) =>
        h !== g &&
        h.ys.length >= 3 &&
        h.a >= g.a - 1 &&
        h.b <= g.b + 1 &&
        Math.max(...h.ys) <= Math.max(...g.ys) + 1 &&
        Math.min(...h.ys) >= Math.min(...g.ys) - 1,
    );
  for (const g of split) {
    if (g.ys.length < 2 || frame(g)) continue;
    g.ys.sort((p, q) => q - p);
    const top = g.ys[0],
      bot = g.ys.at(-1),
      hgt = top - bot;
    const xs = [g.a, g.b];
    Vs.forEach((v) => {
      if (v.x < g.a - 3 || v.x > g.b + 3) return;
      const cov = v.segs.reduce(
        (s, [a, b]) => s + Math.max(0, Math.min(b, top) - Math.max(a, bot)),
        0,
      );
      if (cov > Math.min(hgt * 0.3, 40) && !xs.some((x) => Math.abs(x - v.x) < 4)) xs.push(v.x);
    });
    xs.sort((p, q) => p - q);
    if (xs.length < 3 && g.ys.length < 3) continue;
    if (xs.length < 3) continue; // mindst to kolonner
    const rows = g.ys.slice(1).map(() => xs.slice(1).map(() => []));
    let used = 0;
    for (const it of items) {
      if (it._used) continue;
      const cx = it.x + Math.min(it.w, 30) / 2,
        cy = it.y + it.size * 0.3;
      if (cx < g.a || cx > g.b || cy > top || cy < bot) continue;
      const r = g.ys.findIndex((y, i) => i > 0 && cy > y) - 1;
      const c = xs.findIndex((x, i) => i > 0 && cx < x) - 1;
      if (r < 0 || c < 0) continue;
      rows[r][c].push(it);
      it._used = true;
      used++;
    }
    if (!used) continue;
    tables.push({
      y: top,
      xs,
      a: g.a,
      b: g.b,
      page,
      rows: rows
        .map((r) => r.map((c) => (c.length ? cellText(c) : "")))
        .filter((r) => r.some(Boolean)),
    });
  }
  return tables;
}
// Initialer som "NH og JK", "LDH & TT" eller "MØ"
const INITIALS_RX = /^[A-ZÆØÅ]{2,4}(\s*(&|og|,|\/|\+|and)\s*[A-ZÆØÅ]{2,4})*$/;
async function pdfBlocks(buf) {
  const lib = await loadPdfjs();
  const pdf = await lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise;
  const meta = {};
  try {
    const md = await pdf.getMetadata();
    meta.title = clean(md.info.Title || "");
    meta.author = clean(md.info.Author || "");
  } catch (e) {}
  const flow = []; // {line} eller {table} i læserækkefølge
  const allSizes = {};
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const H = page.view[3] - page.view[1];
    const tc = await page.getTextContent();
    const items = [];
    for (const it of tc.items) {
      if (!it.str || !it.str.replace(/[​‌﻿]/g, "").trim()) continue;
      const size = Math.round(Math.hypot(it.transform[2], it.transform[3]) * 10) / 10;
      items.push({
        x: it.transform[4],
        y: it.transform[5],
        w: it.width,
        s: it.str.replace(/[​‌﻿]/g, ""),
        size,
      });
      allSizes[size] = (allSizes[size] || 0) + it.str.length;
    }
    // Links i PDF'en ligger som klikbare felter oven på teksten: sæt "(adresse)" efter den tekst, de dækker
    try {
      const ann = await page.getAnnotations();
      // Et link over flere linjer består af et felt pr. linje: saml felter med samme adresse,
      // der ligger lige under hinanden, og sæt kun "(adresse)" efter den sidste linje
      const links = [];
      ann
        .filter((a) => a.subtype === "Link" && a.url && a.rect)
        .sort((p, q) => q.rect[3] - p.rect[3])
        .forEach((a) => {
          const g = links.find(
            (l) =>
              l.url === a.url &&
              Math.abs(l.bot - a.rect[3]) < 22 &&
              a.rect[0] < l.x1 + 40 &&
              a.rect[2] > l.x0 - 40,
          );
          if (g) {
            g.rects.push(a.rect);
            g.bot = a.rect[1];
          } else
            links.push({
              url: a.url,
              rects: [a.rect],
              bot: a.rect[1],
              x0: a.rect[0],
              x1: a.rect[2],
            });
        });
      links.forEach((a) => {
        const hit = items.filter((it) => {
          const cx = it.x + Math.min(it.w, 20) / 2,
            cy = it.y + it.size * 0.3;
          return a.rects.some(
            ([x0, y0, x1, y1]) => cx >= x0 - 1 && cx <= x1 + 1 && cy >= y0 - 1 && cy <= y1 + 1,
          );
        });
        if (!hit.length) return;
        const last = hit.reduce((m, it) =>
          it.y < m.y - 1 || (Math.abs(it.y - m.y) <= 1 && it.x > m.x) ? it : m,
        );
        if (!last.s.includes(a.url)) last.s += " (" + a.url + ")";
      });
    } catch (e) {}
    let rules = { H: [], V: [] };
    try {
      rules = await pageRules(page, lib);
    } catch (e) {}
    const tables = gridTables(items, rules, p);
    const rows = [];
    for (const it of items) {
      if (it._used) continue;
      let r = rows.find((r) => Math.abs(r.y - it.y) < Math.max(2, it.size * 0.4));
      if (!r) rows.push((r = { y: it.y, items: [] }));
      r.items.push(it);
    }
    const entries = tables.map((t) => ({ y: t.y, table: t, page: p }));
    for (const r of rows) {
      r.items.sort((a, b) => a.x - b.x);
      const cells = [];
      let size = 0;
      for (const it of r.items) {
        size = Math.max(size, it.size);
        const c = cells.at(-1);
        const gap = c ? it.x - (c.x + c.w) : 99;
        if (c && gap < Math.max(5, it.size * 0.75)) {
          if (gap > it.size * 0.15 && !c.s.endsWith(" ") && !it.s.startsWith(" ")) c.s += " ";
          c.s += it.s;
          c.w = it.x + it.w - c.x;
        } else cells.push({ x: it.x, w: it.w, s: it.s });
      }
      cells.forEach((c) => (c.s = clean(c.s)));
      const cs = cells.filter((c) => c.s);
      if (cs.length)
        entries.push({
          y: r.y,
          line: {
            y: r.y,
            rel: r.y / H,
            size,
            page: p,
            cells: cs,
            text: clean(cs.map((c) => c.s).join("  ")),
          },
        });
    }
    entries.sort((a, b) => b.y - a.y);
    flow.push(...entries);
  }
  if (!flow.length) throw Error("PDF'en indeholder ingen tekst (måske er den et scannet billede)");
  // Sidehoveder og -fødder, der gentages på flere sider, fjernes (men initialer gemmes som forfatter)
  const norm = (t) => t.replace(/\d+/g, "#").toLowerCase();
  const edge = flow.filter((e) => e.line && (e.line.rel > 0.9 || e.line.rel < 0.07));
  const cnt = {};
  edge.forEach((e) => (cnt[norm(e.line.text)] = (cnt[norm(e.line.text)] || 0) + 1));
  for (let k = flow.length - 1; k >= 0; k--) {
    const l = flow[k].line;
    if (!l) continue;
    const isEdge = l.rel > 0.9 || l.rel < 0.07;
    if (INITIALS_RX.test(l.text) && (isEdge || l.page === 1) && !meta.authorLine)
      meta.authorLine = l.text;
    if (
      isEdge &&
      ((pdf.numPages > 1 && cnt[norm(l.text)] >= 2) ||
        /^(side\s*)?\d+(\s*(af|\/)\s*\d+)?$/i.test(l.text))
    )
      flow.splice(k, 1);
    else if (INITIALS_RX.test(l.text) && l.text === meta.authorLine) flow.splice(k, 1);
  }
  const body = +Object.entries(allSizes).sort((a, b) => b[1] - a[1])[0][0];
  const lines = flow.filter((e) => e.line).map((e) => e.line);
  const big = [...new Set(lines.filter((l) => l.size > body * 1.15).map((l) => l.size))].sort(
    (a, b) => b - a,
  );
  const isHead = (l) => l.size > body * 1.15;
  const out = [];
  const pushTable = (t) => {
    const prev = out.at(-1);
    // En tabel, der fortsætter på næste side: kolonnerne passes ind efter placering
    if (
      prev &&
      prev.type === "table" &&
      t.xs &&
      prev._xs &&
      prev._page < t.page &&
      Math.abs(prev._a - t.a) < 8 &&
      Math.abs(prev._b - t.b) < 8
    ) {
      const mids = t.xs.slice(0, -1).map((x, i) => (x + t.xs[i + 1]) / 2);
      const colOf = (m) => {
        const k = prev._xs.findIndex((x, i) => i > 0 && m < x) - 1;
        return k < 0 ? prev._xs.length - 2 : k;
      };
      let rows = t.rows.map((r) => {
        const n = prev._xs.slice(1).map(() => "");
        r.forEach((v, i) => {
          if (!v) return;
          const k = colOf(mids[i]);
          n[k] = n[k] ? n[k] + "\n" + v : v;
        });
        return n;
      });
      if (rows.length && rows[0].join("|") === prev.rows[0].join("|")) rows.shift();
      rows = rows.filter((r) => r.some(Boolean));
      // en række, der er delt af sideskiftet (ingen tekst i første kolonne), lægges sammen med rækken før
      if (rows.length && !rows[0][0] && prev.rows.length > 1) {
        const last = prev.rows.at(-1);
        rows.shift().forEach((v, i) => v && (last[i] = last[i] ? last[i] + "\n" + v : v));
      }
      prev.rows.push(...rows);
      prev._page = t.page;
      return;
    }
    if (prev && prev.type === "table" && !t.xs && prev.rows[0].length === t.rows[0].length) {
      const same = t.rows[0].join("|") === prev.rows[0].join("|");
      prev.rows.push(...(same ? t.rows.slice(1) : t.rows));
    } else out.push({ type: "table", rows: t.rows, _xs: t.xs, _a: t.a, _b: t.b, _page: t.page });
  };
  let i = 0;
  while (i < flow.length) {
    const e = flow[i];
    if (e.table) {
      pushTable(e.table);
      i++;
      continue;
    }
    const l = e.line;
    const hdr = textTableHeader(flow, i, isHead);
    if (hdr) {
      const t = textTable(flow, hdr, isHead);
      i = t.next;
      if (t.rows.length > 1) {
        pushTable({ rows: t.rows });
        continue;
      }
      i = hdr.start + 1;
    } else i++;
    const bi = big.indexOf(l.size);
    if (bi >= 0 && l.text.length < 120) {
      const p = out.at(-1);
      if (p && p.type === "h" && p._size === l.size && p._page === l.page) p.text += " " + l.text;
      else
        out.push({
          type: "h",
          level: Math.min(bi + 1, 4),
          text: l.text,
          _size: l.size,
          _page: l.page,
        });
    } else {
      const bullet = /^[•▪●◦\-–*]\s*/.test(l.text);
      const text = l.text.replace(/^[•▪●◦\-–*]\s*/, "");
      const p = out.at(-1);
      if (
        p &&
        p.type === "p" &&
        !bullet &&
        !p._end &&
        !/^(uge|week|lektion|lesson|modul)\s*\d/i.test(text) &&
        /^[a-zæøå(0-9]/.test(text)
      )
        p.text += " " + text;
      else out.push({ type: "p", text, bullet });
      out.at(-1)._end = /[.:!?]$/.test(text) || text.length < 45;
    }
  }
  // Kolonnenavne gentaget øverst på næste side bliver læst som tekst: fjern dem og sæt tabellen sammen
  for (let k = 1; k < out.length - 1; k++) {
    const a = out[k - 1],
      p = out[k],
      b = out[k + 1];
    if (
      a.type === "table" &&
      b.type === "table" &&
      p.type === "p" &&
      a.rows[0].length === b.rows[0].length &&
      clean(p.text) === clean(a.rows[0].join(" "))
    ) {
      a.rows.push(...(b.rows[0].join("|") === a.rows[0].join("|") ? b.rows.slice(1) : b.rows));
      out.splice(k, 2);
      k--;
    }
  }
  out.meta = meta;
  return out;
}
// Kolonnenavne for en tabel uden streger: op til fire tætte linjer, hvor mindst to kendte navne står i hver sin kolonne
function textTableHeader(flow, i, isHead) {
  const first = flow[i].line;
  if (!first || isHead(first)) return null;
  const win = [first];
  for (let k = i + 1; k < flow.length && win.length < 4; k++) {
    const l = flow[k].line;
    if (!l || l.page !== first.page || win.at(-1).y - l.y > l.size * 1.3 || /\d{2}/.test(l.text))
      break;
    win.push(l);
  }
  for (let n = win.length; n >= 1; n--) {
    const cols = [];
    win.slice(0, n).forEach((l) =>
      l.cells.forEach((c) => {
        let col = cols.find((o) => Math.abs(o.x - c.x) < 8);
        if (!col) cols.push((col = { x: c.x, h: "" }));
        col.h = (col.h + " " + c.s).trim();
      }),
    );
    cols.sort((a, b) => a.x - b.x);
    const kinds = cols.map((c) => headerKind(c.h)).filter((k) => k && k !== "other");
    if (cols.length >= 3 && kinds.length >= 2)
      return { start: i, end: i + n, cols, page: first.page, y: win[n - 1].y, size: first.size };
  }
  return null;
}
function textTable(flow, hdr, isHead) {
  const cols = hdr.cols;
  const colOf = (x) => {
    let k = 0;
    cols.forEach((c, j) => x >= c.x - 6 && (k = j));
    return k;
  };
  const region = [];
  let k = hdr.end,
    prevY = hdr.y;
  for (; k < flow.length; k++) {
    const e = flow[k];
    if (e.table || !e.line) break;
    const t = e.line;
    if (isHead(t)) break;
    const f = t.cells[0];
    if (t.cells.length === 1 && cols.length > 1 && f.x + f.w > cols[1].x + 8 && colOf(f.x) === 0)
      break;
    if (t.page === hdr.page && prevY - t.y > t.size * 4) break;
    if (f.x < cols[0].x - 15) break;
    region.push(t);
    prevY = t.y;
  }
  // Rækker: der er lidt mere luft mellem to rækker end mellem linjerne i en celle
  const gaps = [];
  for (let j = 1; j < region.length; j++)
    if (region[j].page === region[j - 1].page) gaps.push(region[j - 1].y - region[j].y);
  const sz = hdr.size;
  const inner = gaps.filter((g) => g >= sz * 0.9 && g <= sz * 1.45).sort((a, b) => a - b);
  const L = inner.length ? inner[Math.floor(inner.length / 2)] : sz * 1.2;
  const rows = [cols.map((c) => c.h)];
  let cur = null;
  region.forEach((t, j) => {
    const gap = j ? region[j - 1].y - t.y : 99;
    if (!cur || gap > L + 1.2 || t.page !== region[j - 1].page)
      rows.push((cur = cols.map(() => "")));
    t.cells.forEach((c) => {
      const n = colOf(c.x);
      cur[n] = cur[n] ? cur[n] + " " + c.s : c.s;
    });
  });
  return { rows, next: k };
}

/* ---------- tekst, markdown, csv og html ---------- */
function textBlocks(s) {
  const out = [];
  let tbl = null,
    lastNum = null;
  s.replace(/\r/g, "")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, "$1 ($2)") // markdown-links
    .replace(/\*\*|__/g, "")
    .split("\n")
    .forEach((line) => {
      const t = line.trim();
      // markdown-tabel: | Uge | Emne |
      if (/^\|.*\|$/.test(t)) {
        if (/^\|[\s:|-]+\|$/.test(t)) return;
        if (!tbl) out.push((tbl = { type: "table", rows: [] }));
        tbl.rows.push(
          t
            .slice(1, -1)
            .split("|")
            .map((c) => c.replace(/^\*|\*$/g, "").trim()),
        );
        return;
      }
      tbl = null;
      if (!t) return;
      const h = t.match(/^(#{1,6})\s+(.*)$/);
      if (h) {
        lastNum = null;
        return out.push({ type: "h", level: h[1].length, text: h[2].trim() });
      }
      const b = t.match(/^(?:[-*•▪]|\d+[.)])\s+(.*)$/);
      // "- …" under "1. …" (eller rykket ind under et punkt) er et underpunkt: det bliver i samme punkt
      const dash = b && /^[-*•▪]\s/.test(t);
      if (dash && lastNum && (/^\s/.test(line) || lastNum.num)) {
        lastNum.text += "\n- " + b[1];
        return;
      }
      const blk = { type: "p", text: b ? b[1] : t, bullet: !!b };
      lastNum = b ? Object.assign(blk, { num: !dash }) : null;
      if (lastNum && !lastNum.num) lastNum = /^\s/.test(line) ? null : lastNum;
      out.push(blk);
    });
  out.forEach((b) => delete b.num);
  return out;
}
function csvBlocks(s) {
  s = s.replace(/^﻿/, "");
  const first = s.split("\n")[0];
  const sep = ["\t", ";", ","].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = [];
  let row = [],
    cell = "",
    q = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) {
      if (ch === '"' && s[i + 1] === '"') ((cell += '"'), i++);
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) (row.push(cell), (cell = ""));
    else if (ch === "\n") (row.push(cell), rows.push(row), (row = []), (cell = ""));
    else if (ch !== "\r") cell += ch;
  }
  if (cell || row.length) (row.push(cell), rows.push(row));
  return [
    {
      type: "table",
      rows: rows.filter((r) => r.some((c) => c.trim())).map((r) => r.map(clean)),
    },
  ];
}
function htmlBlocks(html) {
  const d = new DOMParser().parseFromString(html, "text/html");
  d.querySelectorAll("script,style,nav,footer,header,noscript").forEach((e) => e.remove());
  const out = [];
  const walk = (el) => {
    for (const c of el.children) {
      const tg = c.tagName;
      if (/^H[1-6]$/.test(tg)) {
        const t = clean(c.textContent);
        if (t) out.push({ type: "h", level: +tg[1], text: t });
      } else if (tg === "P" || tg === "LI") {
        let t = clean(c.innerText || c.textContent);
        c.querySelectorAll("a[href^=http]").forEach((a) => {
          if (!t.includes(a.href)) t += " (" + a.href + ")";
        });
        if (t) out.push({ type: "p", text: t, bullet: tg === "LI" });
      } else if (tg === "TABLE") {
        out.push({
          type: "table",
          rows: [...c.rows].map((r) =>
            [...r.cells].map((x) => clean(x.innerText || x.textContent)),
          ),
        });
      } else walk(c);
    }
  };
  walk(d.body);
  return { blocks: out, title: clean(d.title || "") };
}

/* ---------- indgang ---------- */
async function readFileBlocks(f) {
  const name = f.name.toLowerCase();
  const ext = name.split(".").pop();
  if (["doc", "xls", "ppt"].includes(ext))
    throw Error(
      `.${ext}-filer er det gamle Office-format. Åbn filen og vælg “Gem som” .${ext}x, og prøv igen`,
    );
  if (ext === "pdf") return pdfBlocks(await f.arrayBuffer());
  if (["docx", "docm", "dotx"].includes(ext)) return docxBlocks(await unzip(await f.arrayBuffer()));
  if (["xlsx", "xlsm"].includes(ext)) return xlsxBlocks(await unzip(await f.arrayBuffer()));
  if (["pptx", "ppsx"].includes(ext)) return pptxBlocks(await unzip(await f.arrayBuffer()));
  if (ext === "odt") return odtBlocks(await unzip(await f.arrayBuffer()));
  if (ext === "csv" || ext === "tsv") return csvBlocks(await f.text());
  if (ext === "html" || ext === "htm") return htmlBlocks(await f.text()).blocks;
  if (["txt", "md", "markdown", "text"].includes(ext) || f.type.startsWith("text/"))
    return textBlocks(await f.text());
  // ukendt endelse: prøv som zip, ellers tekst
  try {
    const z = await unzip(await f.arrayBuffer());
    if (z.has("word/document.xml")) return docxBlocks(z);
    if (z.has("xl/workbook.xml")) return xlsxBlocks(z);
    if (z.has("ppt/presentation.xml")) return pptxBlocks(z);
  } catch (e) {}
  return textBlocks(await f.text());
}
// Et link kan kun hentes, hvis siden tillader det. Google Docs kræver, at dokumentet er delt
// med "Alle med linket", og selv da blokerer Google ofte for programmer, der kører fra en fil.
function linkCandidates(url) {
  const g = url.match(/docs\.google\.com\/(document|spreadsheets|presentation)\/d\/([\w-]+)/);
  if (g) {
    const base = `https://docs.google.com/${g[1]}/d/${g[2]}/export`;
    return g[1] === "document"
      ? [base + "?format=txt", base + "?format=html"]
      : g[1] === "spreadsheets"
        ? [base + "?format=csv"]
        : [base + "/txt", base + "?format=txt"];
  }
  return [url];
}
async function fetchLinkBlocks(url) {
  let lastErr;
  for (const u of linkCandidates(url)) {
    try {
      const r = await fetch(u, { mode: "cors", credentials: "omit" });
      if (!r.ok) throw Error("Siden svarede " + r.status);
      const ct = (r.headers.get("content-type") || "").toLowerCase();
      const ext = (u.split("?")[0].split(".").pop() || "").toLowerCase();
      if (ct.includes("pdf") || ext === "pdf")
        return { blocks: await pdfBlocks(await r.arrayBuffer()) };
      if (/officedocument|zip|octet/.test(ct) || ["docx", "xlsx", "pptx", "odt"].includes(ext)) {
        const fake = new File(
          [await r.blob()],
          "fil." + (["docx", "xlsx", "pptx", "odt"].includes(ext) ? ext : "bin"),
        );
        return { blocks: await readFileBlocks(fake) };
      }
      const txt = await r.text();
      if (ct.includes("csv") || u.includes("format=csv")) return { blocks: csvBlocks(txt) };
      if (ct.includes("html")) return htmlBlocks(txt);
      return { blocks: textBlocks(txt) };
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || Error("Linket kunne ikke hentes");
}

/* ================= fra blokke til forløbsplan ================= */
const KEYS = {
  week: /^(uge|uger|ugenr\.?|uge ?nr\.?|week|weeks|wk|uke|vecka|u\.?)$|^(uge|week)\b/i,
  dateTo: /^(til(\s+dato)?|slut(dato)?|to|end|deadline)$/i,
  date: /^(dato(er)?|dates?|datum|dag(e)?|days?|tidspunkt|hvornår|when|fra(\s+dato)?|start(dato)?|from)$/i,
  lesson: /^(lektion|lektioner|lesson|lessons|modul|moduler|time|timer|gang|session|nr\.?|#)$/i,
  day: /^(mandag|tirsdag|onsdag|torsdag|fredag|lørdag|søndag|monday|tuesday|wednesday|thursday|friday|man|tirs|ons|tors|fre|mon|tue|wed|thu|fri)\b|^(\d+\.\s*)?(lektion|time|modul|lesson|session)\s*\d+/i,
  topic:
    /^(emne|emner|tema|temaer|blok|fagområde|fagområder|forløb|område|unit|topic|theme|tema\s*\/\s*emne|emne\s*\/\s*\S+)\b/i,
  fm: /^(fælles\s*mål|fm|kompetenceområder?|kompetence\s*områder?)$/i,
  goals:
    /(mål|goal|objective|læringsmål|kompetence|learning|fokus|focus|tegn på læring|success criteria|forventning)/i,
  hw: /(lektie|homework|hjemmearbejde|forberedelse|prep|til næste gang)/i,
  mats: /(materiale|material|ressource|resource|bog|book|tekst(er)?$|texts?$|link|kilde|source|medie)/i,
  notes: /(note|bemærk|kommentar|comment|evaluering|evaluation|differentier|husk|obs|ekstra)/i,
  info: /^(besked|beskeder|info|meddelelse|fravær|vikar|begivenhed(er)?)$/i,
  title: /^(titel|title|overskrift|navn)$/i,
  glos: /^(gloser?|gloseliste|ordliste|nye ord|ordforråd|vocabulary|vocab|words|new words|word list)$/i,
  acts: /(aktivitet|activit|undervisning|plan|hvad|what|opgave|task|øvelse|exercise|arbejdsform|beskrivelse|description|program|indhold|content|forsøg|tekster)/i,
};
const KEY_ORDER = [
  "week",
  "dateTo",
  "date",
  "lesson",
  "day",
  "topic",
  "fm",
  "glos",
  "goals",
  "hw",
  "mats",
  "info",
  "notes",
  "title",
  "acts",
];
function headerKind(t) {
  t = (t || "").toLowerCase().replace(/[:*]/g, "").replace(/\s+/g, " ").trim();
  if (!t || t.length > 45) return null;
  for (const k of KEY_ORDER) if (KEYS[k].test(t)) return k;
  return t.split(/\s+/).length <= 3 ? "other" : null;
}
const FIELD_KEYS = ["goals", "acts", "mats", "hw", "notes", "glos"];
const WEEK_RX =
  /^\s*(?:uge|week|wk|uke|vecka|u)\s*\.?\s*(\d{1,2})(?:\s*(?:[-–—+&]|og|and|til)\s*(?:uge\s*)?(\d{1,2}))?\b[\s:.\-–—)]*/i;
const LESSON_RX =
  /^\s*(?:lektion|lesson|modul|time|gang|session|dag|day|del|part)\s*(\d{1,3})\b[\s:.\-–—)]*/i;
const DATE_RX =
  /^\s*(?:(?:man|tirs|ons|tors|fre|lør|søn)(?:dag)?\.?\s*(?:d\.?\s*)?)?(\d{1,2})[./-](\d{1,2})(?:[./-](\d{2,4}))?\b[\s:.\-–—)]*/i;
const URL_RX = /https?:\/\/[^\s<>()"']+[^\s<>()"'.,;:!?]/g;
const MONTH_RX =
  /(\d{1,2})\.?\s*(?:[–—-]\s*\d{1,2}\.?\s*)?(jan|feb|mar|apr|maj|may|jun|jul|aug|sep|okt|oct|nov|dec)/i;
const MON = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  maj: 5,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  okt: 10,
  oct: 10,
  nov: 11,
  dec: 12,
};
const EMPTY = /^[\s–—\-.·/]*$|^(n\/a|ingen|intet|none)$/i;

function weekFromDate(d, m, y) {
  if (d > 31 || m > 12 || d < 1 || m < 1) return null;
  let yy = y ? (+y < 100 ? 2000 + +y : +y) : null;
  if (!yy) yy = m >= 8 ? schoolYearStart() : schoolYearStart() + 1;
  return isoWeek(new Date(yy, m - 1, d)).w;
}
// "19.–23. okt.", "16/11", "16.11.2026" -> ugenummer
function dateWeek(v) {
  let m = v.match(MONTH_RX);
  if (m) return weekFromDate(+m[1], MON[m[2].toLowerCase()]);
  m = v.match(/(\d{1,2})[./-](\d{1,2})(?:[./-](\d{2,4}))?/);
  return m ? weekFromDate(+m[1], +m[2], m[3]) : null;
}
function lineWeek(t) {
  let m = t.match(WEEK_RX);
  if (m) return { w: +m[1], w2: m[2] ? +m[2] : null, rest: t.slice(m[0].length), kind: "week" };
  m = t.match(DATE_RX);
  if (m && (m[3] || t.length < 60)) {
    const w = weekFromDate(+m[1], +m[2], m[3]);
    if (w) return { w, rest: t.slice(m[0].length), kind: "date", date: m[0].trim() };
  }
  m = t.match(LESSON_RX);
  if (m) return { lesson: +m[1], rest: t.slice(m[0].length), kind: "lesson" };
  return null;
}
// Et feltnavn i teksten skal være kort og starte med et kendt ord, fx "Mål", "Lektie:" eller "Materialer".
const LABELS = {
  goals:
    /^(mål|læringsmål|faglige mål|delmål|målet|goals?|learning (goals?|objectives?)|objectives?|kompetencemål|færdighedsmål|tegn på læring|success criteria|fokus|focus|forventninger)$/,
  hw: /^(lektier?|homework|hjemmearbejde|forberedelse|til næste gang|lektie til næste gang)$/,
  mats: /^(materialer?|materials?|ressourcer|resources?|bøger|bog|books?|tekster|texts?|links?|kilder|sources?|medier|udstyr)$/,
  notes:
    /^(noter?|notes?|bemærk(ninger)?|kommentar(er)?|comments?|evaluering|evaluation|differentiering|husk|obs|ekstra)$/,
  glos: /^(gloser?|gloseliste|ordliste|nye ord|ordforråd|vocabulary|vocab|words|new words|word list)$/,
  acts: /^(aktivitet(er)?|activit(y|ies)|undervisning|indhold|content|opgaver?|tasks?|øvelser?|arbejdsform(er)?|program|plan|beskrivelse|description|hvad skal vi)$/,
};
function fieldOf(label) {
  const l = label
    .toLowerCase()
    .replace(/[:*.]+$/, "")
    .replace(/^[-•*]\s*/, "")
    .trim();
  if (!l || l.length > 30) return null;
  for (const k of ["goals", "hw", "mats", "notes", "glos", "acts"]) if (LABELS[k].test(l)) return k;
  return null;
}
const newItem = (title = "") => ({
  id: uid(),
  title,
  week: null,
  week2: null,
  lesson: null,
  date: "",
  goals: [],
  acts: [],
  mats: [],
  hw: [],
  notes: [],
  glos: [],
  links: [],
  ln: {},
  fm: [],
});
const DAY_PREFIX = /^((?:mandag|tirsdag|onsdag|torsdag|fredag)[^:]{0,25}):\s/i;
// To punkter i samme uge, der begge er bygget af ugedage, bliver ét kort
// Et punkt for en ugedag: "Mandag\nlinje\nlinje" (ny form) eller "Mandag: a · b" (gammel form)
function dayHead(t) {
  const L = String(t).split("\n");
  if (L.length > 1 && /^(mandag|tirsdag|onsdag|torsdag|fredag)\b[^:\n]{0,30}$/i.test(L[0].trim()))
    return { lbl: L[0].trim(), body: L.slice(1), nl: true };
  const m = String(t).match(DAY_PREFIX);
  return m ? { lbl: m[1], body: [t.slice(m[0].length)], nl: false } : null;
}
const dayish = (it) => it.acts.length > 0 && it.acts.every((t) => dayHead(t));
function sameWeekMergeable(a, x) {
  if (!a.week || a.week !== x.week || a.week2 !== x.week2 || a.lesson || x.lesson) return false;
  if (a._attach || x._attach || (a.date && x.date && a.date !== x.date)) return false;
  return dayish(a) && dayish(x) && (!x.topic || !a.topic || a.topic === x.topic);
}
function mergeDays(a, x) {
  x.acts.forEach((t) => {
    const X = dayHead(t);
    const k = a.acts.findIndex((h) => {
      const A = dayHead(h);
      return A && A.lbl.toLowerCase() === X.lbl.toLowerCase();
    });
    if (k < 0) return a.acts.push(t);
    const A = dayHead(a.acts[k]);
    if (A.nl || X.nl) {
      const body = A.nl ? A.body.slice() : A.body[0].split(" · ");
      (X.nl ? X.body : X.body[0].split(" · ")).forEach((l) => body.includes(l) || body.push(l));
      a.acts[k] = [A.lbl, ...body].join("\n");
    } else if (!a.acts[k].split(" · ").includes(X.body[0])) a.acts[k] += " · " + X.body[0];
  });
  ["goals", "mats", "hw", "notes"].forEach((k) =>
    (x[k] || []).forEach((v) => a[k].includes(v) || a[k].push(v)),
  );
  x.links.forEach((u) => {
    if (!a.links.includes(u)) a.links.push(u);
    if (x.ln[u] && !a.ln[u]) a.ln[u] = x.ln[u];
  });
  if (!a.topic && x.topic) a.topic = x.topic;
  if (!a.info && x.info) a.info = x.info;
}
// Tilføj tekst til et felt. Links gemmes for sig, med teksten foran som navn: "Nouns Worksheet (https://…)".
function addText(it, field, text) {
  text = (text || "").trim();
  if (!text || EMPTY.test(text)) return;
  it.ln = it.ln || {};
  // navnet er teksten før "(link)" tilbage til forrige skilletegn – og må selv indeholde parenteser
  for (const m of text.matchAll(
    /(?:^|[·•;\n]|,\s)\s*([^·•;\n]*?)\s*\(\s*(https?:\/\/[^\s)]+)\s*\)/g,
  )) {
    const u = m[2],
      lbl = m[1]
        .replace(URL_RX, "")
        .replace(/^(mandag|tirsdag|onsdag|torsdag|fredag|lørdag|søndag)[^:]{0,25}:\s*/i, "")
        .replace(/\s{2,}/g, " ")
        .trim()
        .slice(-70);
    if (!it.links.includes(u)) it.links.push(u);
    if (lbl && !it.ln[u]) it.ln[u] = lbl;
  }
  (text.match(URL_RX) || []).forEach((u) => it.links.includes(u) || it.links.push(u));
  let t = text
    .replace(/\s*\(\s*https?:\/\/[^\s)]+\s*\)/g, "")
    .replace(URL_RX, "")
    .replace(/\(\s*\)/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
  t = t.replace(/[:\-–,;·]\s*$/, "").trim();
  if (!t || EMPTY.test(t)) return;
  const m = t.match(/^([A-Za-zÆØÅæøå ]{2,30}):\s*(.+)$/);
  if (m && fieldOf(m[1])) {
    field = fieldOf(m[1]);
    t = m[2];
  }
  // et punkt med underpunkter ("Opstart (5 min): …\n- …") bliver ét punkt, så underpunkterne bliver under det
  if (field === "acts" && /\n- \S/.test(t) && !/^\s*- /.test(t) && t.split("\n").slice(1).every((x) => /^\s*- \S/.test(x))) {
    it.acts.push(t);
    return;
  }
  if (!Array.isArray(it[field])) it[field] = [];
  t.split(field === "mats" ? /\n|(?:^|\s)[•▪●]\s|\s·\s/ : field === "glos" ? /\n|;|,(?=[^=,]*=)|(?:^|\s)[•▪●]\s|\s·\s/ : /\n|(?:^|\s)[•▪●]\s/)
    .map((x) => x.replace(/^[-*–]\s+/, "").trim())
    .filter((x) => x && !EMPTY.test(x))
    .forEach((x) => it[field].push(x));
}
// Ugedag fra kolonnenavnet: "Mandag (14.10-15.10)" -> "Mandag", "Fredag uden JM" -> "Fredag (uden JM)"
const dayLabel = (h) => {
  const m = (h || "").match(KEYS.day);
  if (!m) return h || "";
  const d = m[0]
    .toLowerCase()
    .replace(/^\w/, (c) => c.toUpperCase())
    .trim();
  const rest = h
    .slice(m[0].length)
    .replace(/\(?\s*\d{1,2}([.:]\d{2})?\s*[-–]\s*\d{1,2}([.:]\d{2})?\s*\)?/g, "")
    .replace(/^[\s–—\-:,(]+|[\s)]+$/g, "")
    .trim();
  return rest ? `${d} (${rest})` : d;
};
const shortTitle = (s) =>
  s
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([.,;:!?])/g, "$1")
    .replace(/[:\s]+$/, "")
    .replace(/(\p{L}{3})\.$/u, "$1")
    .trim();
const DAY_LINE =
  /^(mandag|tirsdag|onsdag|torsdag|fredag|monday|tuesday|wednesday|thursday|friday)\b[^:]{0,30}:?$/i;
// "33", "34-38", "33 -", "Uge 44" – men ikke "1.Daniel" (en nummereret liste) eller "10/9" (en dato)
const isWeekLike = (v) =>
  /^\s*(uge\s*)?\d{1,2}(\s*[-–]\s*\d{1,2})?(\s*$|\s+[-–]|\s+\D|\s*[-–]\s*$|\s*\n)/i.test(v || "");
// "33 - Journalistik og medier" -> uge 33 og emnet "Journalistik og medier"
function parseWeekCell(v) {
  const t = v.replace(/\n+/g, " ").trim();
  const lw = lineWeek(/^\d/.test(t) ? "uge " + t : t);
  if (!lw) return null;
  return { ...lw, rest: (lw.rest || "").replace(/^[\s:–—\-.]+/, "").trim() };
}
// Linjer som "Tirsdag" efterfulgt af punkter samles: "Tirsdag: Præsentation · Praktisk dag"
function groupDays(list) {
  const out = [];
  let cur = null;
  list.forEach((l) => {
    if (l.includes("\n")) {
      // et punkt med egne linjer (fx en hel dag) står for sig selv
      cur = null;
      out.push(l);
    } else if (/^uge\s*\d/i.test(l.trim())) {
      cur = null;
      out.push(l);
    } else if (DAY_LINE.test(l.trim())) {
      cur = { h: l.trim().replace(/:$/, ""), xs: [] };
      out.push(cur);
    } else if (cur) cur.xs.push(l);
    else out.push(l);
  });
  return out
    .map((o) => (typeof o === "string" ? o : o.h + (o.xs.length ? ": " + o.xs.join(" · ") : "")))
    .filter(Boolean);
}
const niceTopic = (t) => {
  t = t
    .replace(/[:\s–—-]+$/, "")
    .replace(/^\d{1,2}[.)]\s*/, "")
    .trim();
  return t === t.toUpperCase() && /[A-ZÆØÅ]{3}/.test(t) ? t[0] + t.slice(1).toLowerCase() : t;
};
// Første rigtige indhold i en liste (ikke en ugedag eller "Lektion 1")
const firstMeaningful = (list) => {
  const ls = list
    .flatMap((l) =>
      l.replace(/^(mandag|tirsdag|onsdag|torsdag|fredag)[^:]{0,25}:\s*/i, "").split(" · "),
    )
    .flatMap((l) => plainOf(l).split("\n"))
    .map((l) =>
      l
        .replace(/^(\d+\.?\s*)?lektion\s*\d*\s*:\s*/i, "")
        .replace(/^\s*([•●○▪◦*–-]|\d+[.)](?!\s*(skoledag|klasse|time|gang|halvår|del)\b))\s*/i, "")
        .replace(/^\(.*\)$/, "")
        .trim(),
    );
  for (let i = 0; i < ls.length; i++) {
    let l = ls[i];
    if (!l || DAY_LINE.test(l) || /^lektion\s*\d+$/i.test(l) || l.length < 3) continue;
    if (/:$/.test(l) && ls[i + 1]) l = l + " " + ls[i + 1];
    return l.slice(0, 90);
  }
  return "";
};

// Fjern formateringsmærkerne igen (til titler og sammenligninger)
const plainOf = (s) =>
  String(s || "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/(^|[\s(“"])_(.+?)_(?=$|[\s.,:;!?)”"])/g, "$1$2")
    .replace(/^\s*(- |\d+\. )/gm, "");
// En celles linjer med links trukket ud (som addText), men med punkter og indrykning bevaret
function richLines(it, v) {
  const tmp = newItem();
  addText(tmp, "acts", plainOf(v));
  tmp.links.forEach((u) => it.links.includes(u) || it.links.push(u));
  it.ln = Object.assign(it.ln || {}, tmp.ln);
  return String(v)
    .split("\n")
    .map((l) =>
      l
        .replace(/\s*\(\s*https?:\/\/[^\s)]+\s*\)\s*/g, " ")
        .replace(URL_RX, " ")
        .replace(/ {2,}/g, " ")
        .replace(/\(\s*\)/g, "")
        .replace(/\*\*\s*\*\*|__/g, "")
        .replace(/\s+$/, ""),
    )
    .filter((l) => l.trim() && !EMPTY.test(plainOf(l).trim()) && !/^\s*(- |\d+\. )\s*$/.test(l))
    .flatMap(splitLong)
    .filter((l) => {
      // "Lektie: …" hører til lektierne, "Lektion 2:" er lektionens nummer
      const t = l.trim();
      const hw = t.match(/^\**(lektie|lektier|hjemmearbejde)\s*:\s*\**\s*(.+)$/i);
      if (hw) {
        it.hw.push(capFirstP(plainOf(hw[2]).trim()));
        return false;
      }
      return true;
    })
    .map((l) => {
      const m = l.match(/^(\s*)\**lektion\s*(\d+)\s*:?\s*\**\s*:?\s*(.+)$/i);
      if (!m) return l;
      if (!it.lesson) it.lesson = +m[2];
      return m[1] + m[3];
    });
}
const capFirstP = (t) => t.replace(/^\p{Ll}/u, (c) => c.toUpperCase());
// En lang linje (en hel celle i ét afsnit) deles ved fede etiketter ("**Lektie:**") og ved sætninger
function splitLong(line) {
  const ind = line.match(/^\s*(- |\d+\. )?/)[0];
  const t = line.slice(ind.length);
  if (plainOf(t).length <= 110) return [line];
  const parts = t
    .split(/\s+(?=\*\*[^*]{2,30}:\*\*)/)
    .flatMap((x) =>
      plainOf(x).length <= 110 ? [x] : x.split(/(?<=[^\s.]{2}[.!?])(?<!(?:^|[\s(])(?:inkl|ekskl|ca|fx|evt|osv|dvs|mht|jf|jvf|pga|ift|vedr|nr|kl|stk|tlf|mv|mm|etc|vs|bl\.a|f\.eks|m\.m|o\.l|e\.g|i\.e)\.)\s+(?=[A-ZÆØÅ“"])|(?<=[?!])\s+(?=\d)/i),
    )
    .map((x) => x.trim())
    .filter(Boolean);
  return parts.map((x, i) => (i ? ind.replace(/\d+\. /, "- ") : ind) + x);
}
// Tekst ved ugenummeret, der er en besked og ikke et emne: lærerinitialer, fravær, datoer, begivenheder
const WEEK_NOTE_RX =
  /(^|[^\p{L}])(\p{L}*ferie|syg|sygdom|kursus|omsorgsdag|fri|fridag|konfirmation|konfirmationer|lejrskole|praktik|emneuge|temauge|projektuge|terminsprøve|terminsprøver|prøve|prøver|prøveuge|forældremøde|skole-hjem|skole-hjem-samtaler|motionsdag|julefrokost|juleklip|udflugt|ekskursion|besøg|teaterbesøg|fødselsdag|barsel|orlov|vikar|væk|fravær|fraværende|aflyst|helligdag|påskedag|pinsedag|skoledag|eksamen|udtræk|translokation|dimission|afslutning|juleafslutning|koncert|forårskoncert|fagdag|fagdage|fagdagsuge|studietur|brobygning|elevsamtale|elevsamtaler|ingen undervisning)(?![\p{L}])/iu;
// forkortelser, der er et emne og ikke en lærer
const NOT_INITIALS = /^(USA|EU|FN|TV|IT|AI|UK|DNA|CO2|PC|DR|NATO|WHO|UFO|ABC|SoMe|LIM|DTK|FFF|OSO|DMG|STX|HF|NT|KS|CL|PBL|IT)$/;
function isWeekNote(t) {
  t = (t || "").trim();
  if (!t) return false;
  if (WEEK_NOTE_RX.test(t)) return true;
  if (/\b\d{1,2}\s*[/.]\s*\d{1,2}\b/.test(t)) return true; // en dato
  // lærerinitialer: 2–3 store bogstaver som et ord for sig (fx "JK", "MLH")
  // "Tal + LIM" og "Dansk og N/T": et emne lagt sammen med et andet, ikke en lærer
  const ini = t.match(/(?:^|[\s(])([A-ZÆØÅ]{2,3})(?=$|[\s),:])/);
  const joined = ini && /(\+|&|\bog)\s*$/.test(t.slice(0, ini.index + 1));
  if (ini && !joined && !NOT_INITIALS.test(ini[1]) && t.split(/\s+/).length <= 5) return true;
  return false;
}
function tableToItems(rows, rich) {
  rows = rows.map((r) =>
    Array.from(r, (c) => ((c || "").trim() && !EMPTY.test((c || "").trim()) ? c.trim() : "")),
  );
  // formateret udgave af en celle (fra Word), ellers den almindelige tekst
  const richOf = (ri, c, v) => {
    const x = rich && rich[ri] && rich[ri][c];
    const norm = (t) =>
      String(t)
        .replace(/\*\*|_/g, "")
        .replace(/[^\p{L}]/gu, "")
        .toLowerCase();
    return x && norm(x) === norm(v) ? x : v;
  };
  const width = Math.max(...rows.map((r) => r.length));
  // Nøgle–værdi-tabel: første kolonne er "Mål", "Materialer" osv.
  if (width === 2) {
    const kv = rows.filter(
      (r) => fieldOf(r[0] || "") || KEYS.title.test(r[0] || "") || KEYS.week.test(r[0] || ""),
    );
    if (kv.length >= Math.max(2, rows.length * 0.6)) {
      const it = newItem();
      rows.forEach(([k, v]) => {
        if (!v) return;
        if (KEYS.title.test(k) || KEYS.topic.test(k)) it.title = v;
        else if (KEYS.week.test(k) && lineWeek("uge " + v))
          Object.assign(it, { week: lineWeek("uge " + v).w, week2: lineWeek("uge " + v).w2 });
        else addText(it, fieldOf(k) || "acts", v);
      });
      return { items: [it], kv: true, kinds: [] };
    }
  }
  // Find rækken med kolonnenavne (den kan stå efter en første række, fx "32 … Introuge")
  let hi = -1,
    map = {},
    heads = [];
  for (let r = 0; r < Math.min(6, rows.length); r++) {
    const m = {};
    let hits = 0,
      strong = false;
    rows[r].forEach((c, ci) => {
      const k = headerKind(c);
      if (!k) return;
      // uge, titel, emne og datoer kan kun være én kolonne; indhold kan godt fordele sig på flere
      if (
        ["week", "title", "topic", "date", "dateTo", "lesson"].includes(k) &&
        Object.values(m).includes(k)
      )
        return;
      m[ci] = k;
      if (k !== "other") hits++;
      if (k === "week" || k === "day") strong = true;
    });
    if (hits >= 2 || (hits === 1 && strong && rows.length > 2)) {
      hi = r;
      map = m;
      heads = rows[r];
      break;
    }
  }
  // Ugekolonnen findes ud fra indholdet, hvis den ikke har et navn
  const data = rows.filter((_, i) => i !== hi);
  if (!Object.values(map).includes("week")) {
    for (let c = 0; c < Math.min(2, width); c++) {
      const vals = data.map((r) => r[c]).filter(Boolean);
      if (
        vals.length >= 2 &&
        vals.filter(isWeekLike).length >= vals.length * 0.5 &&
        (!map[c] || map[c] === "other" || map[c] === "lesson")
      ) {
        map[c] = "week";
        break;
      }
    }
  }
  if (hi < 0 && !Object.keys(map).length) {
    map[0] = "title";
    for (let c = 1; c < width; c++) map[c] = "acts";
  } else if (hi < 0) {
    const wc = +Object.keys(map).find((k) => map[k] === "week");
    for (let c = 0; c < width; c++)
      if (c !== wc) map[c] = c === wc + 1 && width > 2 ? "title" : "acts";
  }
  const kinds = Object.values(map);
  const hasWeek = kinds.includes("week"),
    hasDays = kinds.includes("day"),
    hasTitleCol = kinds.includes("title");
  // En materialeliste (titel + datoer/uger, intet indhold): materialerne hægtes på ugerne senere
  const matsList =
    !hasDays &&
    !kinds.some((k) => ["acts", "goals", "hw", "topic", "lesson"].includes(k)) &&
    (hasTitleCol || kinds.includes("mats")) &&
    (kinds.includes("date") || kinds.includes("dateTo") || hasWeek);
  const items = [];
  let lastWeek = null,
    curTopic = "",
    prev = null;
  rows.forEach((r, ri) => {
    if (ri === hi || !r.some(Boolean)) return;
    if (hi >= 0 && r.join("|") === rows[hi].join("|")) return; // gentagne kolonnenavne
    const it = newItem();
    let firstText = "",
      rowTopic = "";
    const days = [];
    for (let c = 0; c < width; c++) {
      const v = r[c] || "",
        k = map[c] || (heads[c] ? "other" : "notes");
      if (!v) continue;
      if (k === "week") {
        const pw = parseWeekCell(v);
        if (pw && pw.w) {
          it.week = pw.w;
          it.week2 = pw.w2 || null;
          // "50 (8/12)": en dato ved ugenummeret
          const dm = pw.rest && pw.rest.match(/^\(?\s*(\d{1,2}\s*[./]\s*\d{1,2}(?:\s*[-–]\s*\d{1,2}\s*[./]\s*\d{1,2})?)\s*\)?$/);
          if (dm) it.date = it.date || dm[1];
          else if (pw.rest && /[a-zæøå]{3}/i.test(pw.rest)) {
            // "JK skiferie", "konfirmation 18/4": en besked om ugen – ikke et nyt emne
            if (isWeekNote(pw.rest)) it.info = pw.rest.replace(/^[\s–—\-:]+/, "");
            else rowTopic = pw.rest;
          }
        } else if (pw && pw.lesson) it.lesson = pw.lesson;
        else if (dateWeek(v)) {
          it.date = v;
          it.week = dateWeek(v);
        } else firstText = firstText || v;
      } else if (
        k === "date" ||
        (k === "lesson" && /\d{1,2}\s*[./]\s*\d{1,2}|\d{1,2}\.\s*[a-zæøå]{3}/i.test(v))
      ) {
        it.date = it.date ? it.date + " – " + v : v;
        if (!it.week) it.week = dateWeek(v);
      } else if (k === "dateTo") {
        const w = dateWeek(v);
        if (w) it.week2 = w;
        it.date = it.date ? it.date + " – " + v : v;
      } else if (k === "lesson") {
        it.lesson = parseInt(v) || null;
        if (!it.lesson) firstText = firstText || v;
      } else if (k === "fm") {
        // kolonnen "Fælles Mål": kompetenceområder for ugen
        it.fm = (it.fm || []).concat(fmSplit(v));
      } else if (k === "info") {
        // kolonnen "Besked": "Timen udgår", "BU: 8. kl. teater" → en 📌-besked om ugen
        const one = v.split("\n").map((x) => x.trim()).filter(Boolean).join(" · ");
        it.info = it.info ? it.info + " · " + one : one;
      } else if (k === "day" && v.length < 70 && /udgår|aflyst|ingen\s+(undervisning|timer?|\p{L}*fag)\b/iu.test(v)) {
        // "Ingen kulturfag – timen udgår" er en besked, ikke en aktivitet
        const dl = dayLabel(heads[c] || "");
        const note = (dl ? dl.split(/[\s(]/)[0] + ": " : "") + v;
        it.info = it.info ? it.info + " · " + note : note;
      } else if (k === "day") {
        const lbl = dayLabel(heads[c] || "");
        days.push(v);
        // én dag = ét punkt: dagen som overskrift og cellens linjer (med punkter og formatering) under
        const lines = richLines(it, richOf(ri, c, v));
        if (lines.length) {
          const e = [lbl || "Dag", ...lines].join("\n");
          it.acts.push(e);
          (it._dayActs = it._dayActs || []).push(e);
        }
      } else if (k === "acts" && rich) {
        const lines = richLines(it, richOf(ri, c, v));
        if (lines.length > 1 && lines.some((l) => /^\s*(- |\d+\. )|\*\*|_/.test(l)))
          it.acts.push(lines.join("\n").replace(/^\s*- /, ""));
        else addText(it, "acts", v);
      } else if (k === "topic" && isWeekNote(v)) {
        // "Juleferie", "BU: 8. kl. teater" i Tema/Blok → en besked om ugen, ikke et emne
        it.info = it.info ? it.info + " · " + v : v;
      } else if (k === "topic") {
        const lines = v.split("\n");
        const first = lines[0];
        if (first.length <= 60 && !/^uge\s*\d/i.test(first)) {
          rowTopic = first;
          if (lines.length > 1) addText(it, hasDays ? "notes" : "acts", lines.slice(1).join("\n"));
        } else addText(it, hasDays ? "notes" : "acts", v);
      } else if (k === "title") {
        it.title = v.split("\n")[0];
        if (v.includes("\n")) addText(it, "acts", v.split("\n").slice(1).join("\n"));
      } else if (k === "other")
        addText(
          it,
          "notes",
          (heads[c] ? shortTitle(heads[c]) + ": " : "") + v.replace(/\n+/g, " · "),
        );
      else addText(it, k, v);
    }
    // samme tekst alle dage (fx "Juleferie"): ét punkt uden ugedage
    if (days.length > 1 && new Set(days.map((d) => d.trim().toLowerCase())).size === 1) {
      it.acts = it.acts.filter((a) => !it._dayActs.includes(a));
      addText(it, "acts", days[0]);
    }
    // titlen tages fra dagenes linjer (efter at lange celler er delt op)
    const dayBodies = (it._dayActs || []).map((e) => e.split("\n").slice(1).map(plainOf).join("\n"));
    delete it._dayActs;
    it.acts = groupDays(it.acts);
    const same = (a, b) =>
      a &&
      b &&
      (a.toLowerCase() === b.toLowerCase() ||
        (a.length >= 6 &&
          b.length >= 6 &&
          a.slice(0, 6).toLowerCase() === b.slice(0, 6).toLowerCase()));
    if (rowTopic && same(niceTopic(rowTopic), curTopic)) rowTopic = curTopic;
    const newTopic = rowTopic && niceTopic(rowTopic) !== curTopic;
    if (rowTopic) curTopic = niceTopic(rowTopic);
    it.topic = curTopic;
    if (matsList) {
      if (it.title) {
        it.mats.unshift(it.title);
        it.title = "";
      }
      if (it.week || it.mats.length) {
        it._attach = true;
        items.push(it);
      }
      return;
    }
    // En række uden uge (fx en ekstra række eller en række delt af et sideskift) hører til ugen over
    if (hasWeek && !it.week && !it.lesson && !it.date && prev && !newTopic) {
      FIELD_KEYS.concat("links").forEach((f) =>
        prev[f].push(...it[f].filter((x) => !prev[f].includes(x))),
      );
      Object.assign(prev.ln, it.ln);
      return;
    }
    if (it.week) lastWeek = [it.week, it.week2];
    else if (lastWeek && hasWeek && !it.lesson && !it.date) [it.week, it.week2] = lastWeek;
    if (!it.title) {
      const seen = new Set();
      const d = (dayBodies.length ? dayBodies : days)
        .map((x) => shortTitle(firstMeaningful(x.split("\n")) || x.split("\n")[0]))
        .filter((x) => x && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase()));
      const joined = d.join(" · ");
      it.title =
        // højst to dage i titlen – ellers bliver den for lang; resten står under hver dag
        (joined && d.length <= 2 && joined.length <= 60 ? joined : d[0]) ||
        (newTopic && !hasDays ? curTopic : "") ||
        firstText ||
        firstMeaningful(it.acts) ||
        firstMeaningful(it.goals) ||
        curTopic ||
        "";
    }
    // et link er ikke en god titel
    if (/^https?:\/\//.test(it.title || ""))
      it.title = it.mats[0] || (it.ln && it.ln[it.links[0]]) || it.info || "";
    // en uge uden undervisning: beskeden er titlen – men står der et tema i rækken, er det temaet
    if (it.info && (!FIELD_KEYS.some((f) => it[f].length) || /^uge\s*\d+$/i.test(it.title || "")))
      it.title = rowTopic && !isWeekNote(rowTopic) && !FIELD_KEYS.some((f) => it[f].length) ? curTopic : it.info;
    if (it.title || FIELD_KEYS.some((f) => it[f].length) || it.links.length) {
      items.push(it);
      prev = it;
    }
  });
  // "Uge 34", "Uge 35" … inde i en række for uge 34-38: del rækken op i én pr. uge
  const out = [];
  items.forEach((it) => {
    const idx = it.acts
      .map((l, i) => (/^uge\s*(\d{1,2})\b/i.test(l) ? i : -1))
      .filter((i) => i >= 0);
    if (!idx.length || it._attach) return out.push(it);
    const chunks = [];
    let start = 0;
    idx.forEach((i) => {
      if (i > start) chunks.push({ w: null, lines: it.acts.slice(start, i) });
      start = i;
    });
    chunks.push({ w: null, lines: it.acts.slice(start) });
    let first = true;
    chunks.forEach((ch) => {
      const m = (ch.lines[0] || "").match(/^uge\s*(\d{1,2})\b[:\s]*(.*)$/i);
      const w = m ? +m[1] : it.week;
      const lines = groupDays(
        m ? (m[2] ? [m[2], ...ch.lines.slice(1)] : ch.lines.slice(1)) : ch.lines,
      );
      if (!lines.length && !first) return;
      // første uge efter en indledning (fx kolonnen Indhold) lægges sammen med indledningen
      if (!first && m && +m[1] === it.week && out.at(-1) === it && !it._merged) {
        it._merged = true;
        it.title = firstMeaningful(lines) || it.title;
        it.goals.push(...it.acts);
        it.acts = lines;
        return;
      }
      const n = first ? it : newItem();
      if (!first) {
        n.topic = it.topic;
        n.title = firstMeaningful(lines) || it.topic || it.title;
      }
      n.week = w;
      n.week2 = first && !m ? it.week2 : null;
      n.acts = lines;
      out.push(n);
      first = false;
    });
    if (out.length && it.week2 && idx.length) it.week2 = null;
  });
  return { items: out, kinds };
}

// Forfatter og lærere: initialer som "NH og JK" øverst, "MØ Planlægningskalender", "Udarbejdet af …"
const NOT_TEACHERS = new Set(
  "BU CFU DTK LIM DLD AI PDF USA UK OK TV DR EU FN IT LYD UU PPT PP TAD NB OBS HF FFF DNA TT? CO2 ID SOS GIF PC IPAD AV SFO FVU FP FP9 FP10 MU LIX HTML URL".split(
    " ",
  ),
);
function findTeachers(text) {
  const c = {};
  const add = (x) => {
    if (!x || NOT_TEACHERS.has(x) || /^[IVXL]+$/.test(x) || x.length < 2) return;
    c[x] = (c[x] || 0) + 1;
  };
  for (const m of text.matchAll(/\b(?:uden|med|minus|og|v\/|ved|hos)\s+([A-ZÆØÅ]{2,3})\b/g))
    add(m[1]);
  for (const m of text.matchAll(/\(([A-ZÆØÅ]{2,3})\)/g)) add(m[1]);
  for (const m of text.matchAll(
    /\b([A-ZÆØÅ]{2,3})\s+(?:laver|booker|tager|fraværende|har|sender|printer|underviser|på|til|og|er|kommer|deler|gennemgår)\b/g,
  ))
    add(m[1]);
  return Object.entries(c)
    .sort((a, b) => b[1] - a[1])
    .map(([k]) => k)
    .slice(0, 8);
}
function findAuthor(blocks, meta) {
  if (meta && meta.authorLine) return meta.authorLine;
  if (meta && meta.author && !/^(unknown|user|bruger)$/i.test(meta.author)) return meta.author;
  for (const b of blocks.slice(0, 6)) {
    if (b.type === "table") continue;
    const t = b.text.trim();
    if (INITIALS_RX.test(t)) {
      b._author = true;
      return t;
    }
    let m = t.match(
      /^(?:udarbejdet af|lavet af|skrevet af|forfatter|lærere?|undervisere?|af)\s*:?\s*(.{2,60})$/i,
    );
    if (m) {
      b._author = true;
      return m[1].trim();
    }
    m = t.match(/^([A-ZÆØÅ]{2,3}(?:\s*(?:&|og|,|\/)\s*[A-ZÆØÅ]{2,3})*)\s+[A-ZÆØÅa-zæøå]{4,}/);
    if (m && b.type === "h" && !NOT_TEACHERS.has(m[1])) return m[1];
  }
  return "";
}

function blocksToPlan(blocks, fallbackTitle = "Nyt forløb") {
  const meta = blocks.meta || {};
  const plan = {
    title: "",
    about: newItem("Om forløbet"),
    items: [],
    author: "",
    teachers: [],
    topics: [],
  };
  // Skabelonens vejledning ("Sådan udfylder du skabelonen" og alt derunder) læses ikke
  const gi = blocks.findIndex(
    (b) => b.type !== "table" && /^(sådan udfylder du( skabelonen)?|vejledning til skabelonen)\b/i.test((b.text || "").trim()),
  );
  if (gi >= 0) blocks = blocks.slice(0, gi);
  // pladsholdere fra skabelonen, fx "[fx Dansk]" og "[mål]", er ikke indhold
  const PH = /\[(?:fx\s[^\]]*|[^\]\n]{1,40})\]/gi;
  blocks.forEach((b) => {
    if (b.type === "table") {
      b.rows = b.rows.map((r) => r.map((c) => (c || "").replace(PH, "").trim()));
      if (b.rich) b.rich = b.rich.map((r) => r.map((c) => (c || "").replace(PH, "").replace(/_\s*_|\*\*\s*\*\*/g, "").trim()));
    } else if (b.text) b.text = b.text.replace(PH, "").replace(/\s{2,}/g, " ").replace(/[–-]\s*$/, "").trim();
  });
  blocks = blocks.filter((b) => (b.type === "table" ? b.rows.length : (b.text || "").trim()));
  // "Fag: Dansk  Klasse: 7.A  Periode: uge 49–51" → holdet foreslås ud fra faget
  blocks.forEach((b) => {
    if (b.type === "table" || !/\bfag\s*:/i.test(b.text || "")) return;
    const f = b.text.match(/\bfag\s*:\s*(.+?)(?=\s+(?:klasse|periode|hold)\s*:|$)/i);
    if (f && f[1].trim()) plan.fag = f[1].trim();
    const k = b.text.match(/\bklasse\s*:\s*(.+?)(?=\s+(?:fag|periode|hold)\s*:|$)/i);
    if (k && k[1].trim()) plan.klasse = k[1].trim();
    if (/^\s*(fag|klasse|periode)\s*:/i.test(b.text)) b._meta = true;
  });
  blocks = blocks.filter((b) => !b._meta);
  // "Mål – eleverne kan:" med punkter under → mål; "Fælles Mål: …" → mål; "Materialer …: …" → materialer
  blocks.forEach((b, i) => {
    if (b.type === "table" || b._done) return;
    const t = b.text.trim();
    if (/^(læringsmål|mål)\b[^:]{0,30}:$/i.test(t)) {
      b._meta = true;
      for (let j = i + 1; j < blocks.length && blocks[j].type !== "table" && blocks[j].bullet; j++) {
        blocks[j].text = "Mål: " + blocks[j].text;
        blocks[j].bullet = false;
        blocks[j]._done = true;
      }
    } else if (/^fælles mål\s*:/i.test(t)) {
      const v = t.replace(/^fælles mål\s*:\s*/i, "");
      if (v) b.text = "Mål: Fælles Mål – " + v;
      else b._meta = true;
    } else if (/^materialer?\b[^:]{0,30}:/i.test(t)) {
      const v = t.replace(/^materialer?\b[^:]{0,30}:\s*/i, "");
      if (v) b.text = "Materialer: " + v;
      else b._meta = true;
    } else if (/^(materialer?\b.{0,30}|mål\b.{0,30})$/i.test(t) && !b.bullet && t.length < 40 && !/:/.test(t)) b._meta = true;
  });
  blocks = blocks.filter((b) => !b._meta);
  plan.author = findAuthor(blocks, meta);
  blocks = blocks.filter((b) => !b._author);
  // Titel: første overskrift øverst – ellers dokumentets titel – ellers første korte linje
  const firstH = blocks.findIndex((b) => b.type === "h");
  if (firstH >= 0 && firstH < 3) {
    const b = blocks[firstH];
    const sameLvl = blocks.filter((x) => x.type === "h" && x.level === b.level).length;
    if ((b.level === 0 || sameLvl === 1 || b.slide === 1) && !lineWeek(b.text)) {
      plan.title = b.text;
      blocks.splice(firstH, 1);
    }
  }
  const genericTitle = (t) =>
    !t ||
    /^(forløbsplan|plan|årsplan|lektionsplan|untitled|dokument|document|uden titel)( \d+)?$/i.test(
      t.trim(),
    );
  // "Forløbsplan – Julebestiariet" → "Julebestiariet"
  if (plan.title && /^(forløbsplan|årsplan|lektionsplan)\s*[–—:-]\s*\S/i.test(plan.title))
    plan.title = plan.title.replace(/^(forløbsplan|årsplan|lektionsplan)\s*[–—:-]\s*/i, "");
  if (!plan.title && !genericTitle(meta.title)) plan.title = meta.title;
  if (!plan.title) {
    const k = blocks.findIndex((b) => b.type !== "table");
    const firstTable = blocks.findIndex((b) => b.type === "table");
    const t = k >= 0 && k < 2 && (firstTable < 0 || k < firstTable) ? blocks[k].text.trim() : "";
    if (t && t.length < 70 && !lineWeek(t) && !/^(uge|mandag|tirsdag)/i.test(t)) {
      plan.title = t
        .replace(URL_RX, "")
        .replace(/\(\s*\)/g, "")
        .trim();
      blocks.splice(k, 1);
    }
  }
  // Tabeller
  blocks.forEach((b) => {
    if (b.type !== "table") return;
    const r = tableToItems(b.rows, b.rich);
    b._items = r.items;
    b._kv = r.kv;
  });
  // Afsnit med en lektion i detaljer ("Lektion 1 – tirsdag 8/12 (uge 50)" med en nummereret liste
  // nedenunder): trinene bliver dagens linjer i tabellens uge, så de også kan lægges i dagens program.
  const tItems = blocks.flatMap((b) => b._items || []);
  if (tItems.length)
    blocks.forEach((b, i) => {
      if (b.type !== "h") return;
      const m = b.text.match(/lektion\s*(\d+)/i);
      if (!m) return;
      const wm = b.text.match(/uge\s*(\d{1,2})/i);
      const dm = b.text.match(/\b(mandag|tirsdag|onsdag|torsdag|fredag)\b/i);
      const it =
        (wm && tItems.find((x) => x.week === +wm[1])) || tItems.find((x) => x.lesson === +m[1]);
      if (!it) return;
      const steps = [];
      let j = i + 1;
      for (; j < blocks.length && blocks[j].type !== "h" && blocks[j].type !== "table"; j++) {
        const x = blocks[j];
        if (x.bullet) steps.push(x);
        else if (steps.length) break; // første liste er trinene
      }
      if (!steps.length) return;
      const lines = steps.map((x) => x.text.trim());
      const day = dm ? dm[1][0].toUpperCase() + dm[1].slice(1).toLowerCase() : "";
      const k = it.acts.findIndex((a) => {
        const h = dayHead(a);
        return h && (!day || h.lbl.toLowerCase().startsWith(day.toLowerCase()));
      });
      const entry = [(k >= 0 && dayHead(it.acts[k]).lbl) || day || "Lektion " + m[1], ...lines].join("\n");
      if (k >= 0) it.acts[k] = entry;
      else it.acts.push(entry);
      if (!it.lesson) it.lesson = +m[1];
      b._lesson = true;
      steps.forEach((x) => (x._lesson = true));
    });
  blocks = blocks.filter((b) => !b._lesson);
  // "Uge 2" som linje lige over en lille tabel med ugedage: tabellens punkter får den uge.
  // Korte linjer imellem (fx "Uden KK", "Barsel JM") bliver noter til ugen.
  let marker = null,
    pend = [];
  blocks.forEach((b) => {
    if (b.type !== "table") {
      const m = b.text.trim().match(/^(?:uge|week)\s*(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?\s*[:.]?$/i);
      if (m) {
        marker = { w: +m[1], w2: m[2] ? +m[2] : null };
        pend = [];
        b._used = true;
      } else if (marker && b.text.length < 80 && !b._used) pend.push(b);
      return;
    }
    if (!marker || b._kv) return;
    const its = b._items.filter((x) => !x._attach);
    if (its.length && its.every((x) => !x.week)) {
      // flere rækker under samme "Uge N" er én uge: dagene samles
      const head = its[0];
      its.slice(1).forEach((x) => {
        x.acts.forEach((a) => {
          if (dayHead(a)) return mergeDays(head, { ...newItem(), acts: [a] });
          const lbl = (a.match(/^([^:]{2,30}):\s/) || [])[1];
          const i = lbl ? head.acts.findIndex((h) => h.startsWith(lbl + ": ")) : -1;
          if (i >= 0) {
            const add = a.slice(lbl.length + 2);
            if (!head.acts[i].split(" · ").includes(add)) head.acts[i] += " · " + add;
          } else head.acts.push(a);
        });
        ["goals", "mats", "hw", "notes"].forEach(
          (k) => (head[k] = (head[k] || []).concat(x[k] || [])),
        );
        b._items.splice(b._items.indexOf(x), 1);
      });
      head.week = marker.w;
      head.week2 = marker.w2;
      pend.forEach((p) => {
        addText(its[0], "notes", p.text);
        p._used = true;
      });
    }
    marker = null;
    pend = [];
  });
  const tableItems = [];
  blocks.forEach((b) => b.type === "table" && !b._kv && tableItems.push(...b._items));
  // Andre tabeller i en ugeplan (fx elevgrupper) bliver til noter i stedet for punkter
  const dated = (x) => x.week || x.lesson || x.date;
  blocks.forEach((b) => {
    if (b.type !== "table" || b._kv || b._items.some((x) => dated(x) || x._attach)) return;
    if (tableItems.filter((x) => dated(x) && !x._attach).length < 2) return;
    b._items.forEach((x) => {
      tableItems.splice(tableItems.indexOf(x), 1);
      addText(plan.about, "notes", [x.title, ...x.acts, ...x.notes].filter(Boolean).join(" · "));
    });
  });
  // Samme uge to steder (flettet ugecelle, eller en ekstra tabel med fx fravær): ét kort pr. uge
  for (let i = tableItems.length - 1; i > 0; i--) {
    const x = tableItems[i];
    const a = tableItems.slice(0, i).find((y) => sameWeekMergeable(y, x));
    if (!a) continue;
    mergeDays(a, x);
    tableItems.splice(i, 1);
    blocks.forEach(
      (b) => b._items && b._items.includes(x) && b._items.splice(b._items.indexOf(x), 1),
    );
  }
  // Er planen en ugetabel? Så er teksten rundt om bare noter til forløbet.
  const tableDriven =
    tableItems.filter((x) => (x.week || x.lesson || x.date) && !x._attach).length >= 2;
  const textBlocks2 = blocks.filter((b) => b.type !== "table" && !b._used);
  const markers = tableDriven
    ? []
    : textBlocks2.filter((b) => {
        const lw = lineWeek(b.text);
        return lw && (b.type === "h" || b.text.length < 140 || lw.kind === "week");
      });
  const hLevels = {};
  textBlocks2
    .filter((b) => b.type === "h" && !b.sheet && !fieldOf(b.text))
    .forEach((b) => (hLevels[b.level] = (hLevels[b.level] || 0) + 1));
  const splitLvl = +(
    Object.keys(hLevels)
      .filter((l) => hLevels[l] >= 2)
      .sort((a, b) => a - b)[0] ?? -1
  );
  const isStart = (b) => {
    if (b.type === "table" || tableDriven) return false;
    if (markers.length >= 2) return markers.includes(b);
    return b.type === "h" && b.level === splitLvl && !fieldOf(b.text);
  };
  const byline = (t) =>
    t.length < 60 &&
    (/@\w/.test(t) ||
      /^[A-Za-zæøå]{3,9}\.? \d{1,2},? \d{4}\b/.test(t) ||
      /^\d{1,2}\. [a-zæøå]+ \d{4}\b/.test(t) ||
      /^\d{4}-\d{2}-\d{2}/.test(t));
  let cur = null,
    field = tableDriven ? "notes" : "acts";
  const textItems = [];
  for (const b of blocks) {
    if (b._used) continue;
    if (b.type === "table") {
      if (b._kv) {
        const src = b._items[0];
        const tgt = cur || plan.about;
        if (src.title && cur && !cur.title) cur.title = src.title;
        if (src.week && cur && !cur.week) cur.week = src.week;
        FIELD_KEYS.concat("links").forEach((k) => tgt[k].push(...src[k]));
        Object.assign(tgt.ln, src.ln);
        if (src.title && !cur && !plan.title) plan.title = src.title;
      } else if (cur && b._items.length <= 3 && markers.length >= 2) {
        b._items.forEach((x) =>
          FIELD_KEYS.forEach((k) =>
            cur[k].push(...(k === "acts" && x.title ? [x.title] : []), ...x[k]),
          ),
        );
        b._items.forEach((x) => tableItems.splice(tableItems.indexOf(x), 1));
      }
      continue;
    }
    if (byline(b.text)) continue;
    if (isStart(b)) {
      cur = newItem();
      const lw = lineWeek(b.text);
      if (lw) {
        if (lw.w) [cur.week, cur.week2] = [lw.w, lw.w2 || null];
        if (lw.lesson) cur.lesson = lw.lesson;
        if (lw.date) cur.date = lw.date;
        cur.title = lw.rest.replace(/^[:\-–—.\s]+/, "").trim();
      } else cur.title = b.text;
      const fm = cur.title.match(/^(.*?)\s+[-–—]\s+([A-Za-zÆØÅæøå ]{2,20}):\s*(.+)$/);
      if (fm && fieldOf(fm[2])) {
        cur.title = fm[1];
        addText(cur, fieldOf(fm[2]), fm[3]);
      }
      textItems.push(cur);
      field = "acts";
      continue;
    }
    const tgt = cur || plan.about;
    const f = fieldOf(b.text);
    if (f && (b.type === "h" || b.text.length < 40)) {
      field = f;
      const after = b.text.split(":").slice(1).join(":").trim();
      if (after) addText(tgt, field, after);
      continue;
    }
    if (b.type === "h" && tableDriven) {
      field = "notes";
      continue;
    }
    if (b.type === "h" && cur && !cur.title) {
      cur.title = b.text;
      continue;
    }
    if (b.type === "h" && !cur && !plan.title) {
      plan.title = b.text;
      continue;
    }
    addText(tgt, b.type === "h" ? "acts" : field, b.text);
  }
  plan.items = textItems.concat(tableItems.filter((x) => !x._attach));
  // Materialelister med uger/datoer: læg materialerne ind i ugens punkt
  tableItems
    .filter((x) => x._attach)
    .forEach((x) => {
      const w1 = x.week,
        w2 = x.week2 || x.week;
      const tg = w1
        ? plan.items.filter(
            (it) =>
              it.week && weekOrder(it.week) >= weekOrder(w1) && weekOrder(it.week) <= weekOrder(w2),
          )
        : [];
      const extra = x.notes.map((n) => n.replace(/^[^:]{1,25}:\s*/, "")).join(", ");
      const text = x.mats.join(" · ") + (extra ? ` (${extra})` : "");
      (tg.length ? tg : [plan.about]).forEach((it) => {
        if (text && !it.mats.some((m) => m.includes(x.mats[0] || "\u0000"))) it.mats.push(text);
        x.links.forEach((u) => {
          if (!it.links.includes(u)) it.links.push(u);
          if (x.ln[u] && !it.ln[u]) it.ln[u] = x.ln[u];
        });
      });
    });
  // Ingen opdeling fundet: korte linjer bliver hver til et punkt
  if (!plan.items.length) {
    const a = plan.about;
    const lines = a.acts;
    if (lines.length >= 2 && lines.length <= 60 && lines.every((l) => l.length < 110)) {
      plan.items = lines.map((l) => {
        const it = newItem();
        const lw = lineWeek(l);
        if (lw && lw.w) [it.week, it.week2, it.title] = [lw.w, lw.w2 || null, lw.rest.trim() || l];
        else if (lw && lw.lesson) [it.lesson, it.title] = [lw.lesson, lw.rest.trim() || l];
        else it.title = l;
        return it;
      });
      a.acts = [];
    } else if (lines.length) {
      const it = newItem(plan.title || fallbackTitle);
      Object.assign(it, { acts: lines });
      plan.items = [it];
      a.acts = [];
    }
  }
  // "FM: Kildearbejde" / "Fælles Mål: …" i en celle → mærker på punktet (og linjen fjernes)
  const FM_LINE = /^\s*(?:fm|fælles\s*mål|kompetenceområder?)\s*[:–-]\s*(.+)$/i;
  plan.items.forEach((it) => {
    it.fm = it.fm || [];
    FIELD_KEYS.forEach((k) => {
      it[k] = it[k]
        .map((x) =>
          String(x)
            .split("\n")
            .filter((l) => {
              const m = l.replace(/^[-•*]\s*/, "").match(FM_LINE);
              if (!m) return true;
              it.fm.push(...fmSplit(m[1]));
              return false;
            })
            .join("\n"),
        )
        .filter((x) => x.trim() && !/^(mandag|tirsdag|onsdag|torsdag|fredag|dag)[^\n]{0,25}$/i.test(x.trim()) || x.includes("\n"));
    });
  });
  // "Fælles Mål: …" øverst i planen gælder hele forløbet
  plan.fm = [];
  if (plan.about)
    plan.about.goals.forEach((g) => {
      const m = String(g).match(/^(?:mål:\s*)?fælles mål\s*[–:-]\s*(.+)$/i);
      if (m) plan.fm.push(...fmSplit(m[1]));
    });
  plan.items.forEach((it, i) => {
    if (!it.title)
      it.title = it.lesson
        ? "Lektion " + it.lesson
        : it.goals[0] || it.acts[0] || it.topic || "Punkt " + (i + 1);
    if (it.title.length > 90) {
      it.acts.unshift(it.title);
      it.title = it.title.slice(0, 60).replace(/\s+\S*$/, "") + "…";
    }
    if (it.week && (it.week < 1 || it.week > 53)) it.week = null;
    delete it._attach;
  });
  let lw = null;
  plan.items.forEach((it) => {
    if (it.week) lw = it.week;
    else if (lw && !it.lesson && markers.length >= 2) it.week = lw;
  });
  plan.title =
    plan.title || fallbackTitle.replace(/[_-]+/g, " ").replace(/^./, (c) => c.toUpperCase());
  plan.topics = [...new Set(plan.items.map((i) => i.topic).filter(Boolean))];
  // lærere nævnt i planen (initialer i fx "uden JM", "(NH)")
  const all = [];
  plan.items
    .concat(plan.about)
    .forEach((it) => all.push(it.title, ...FIELD_KEYS.flatMap((k) => it[k])));
  plan.teachers = findTeachers(all.join("\n") + "\n" + (plan.author || ""));
  return plan;
}

