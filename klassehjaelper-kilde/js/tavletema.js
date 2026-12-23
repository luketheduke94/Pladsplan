"use strict";
/* ================= 🎨 TAVLE-TEMA TIL FORLØBET (2.58) =================
   Et forløb kan få et tema, som KUN gælder tavlen (tavlevisning og tavlevindue).
   course.theme = { k: "western" | "space" | "medieval" | "neutral" }.
   Temaet følger det forløb, timen kommer fra: dagens program fra en lektion (day().src),
   ellers lektionen i skemaet lige nu – ellers Neutral. Temaets skrift bruges kun i overskrifter;
   panelerne beholder deres egen flade, så tekst, timer og navne er lige så læsbare som før.
   Ingen animationer. Udseendet står i css/bt.css (skrifterne ligger i filen og virker uden net). */

const BTEMA = {
  neutral: { i: "⬜", n: "Neutral", d: "Tavlen som altid" },
  western: { i: "🤠", n: "Western", d: "Fx Wild West" },
  space: { i: "🚀", n: "Rummet", d: "Fx sci-fi og rumfart" },
  medieval: { i: "🏰", n: "Middelalder", d: "Fx riddere, borge og kirker" },
  xmas: { i: "🎄", n: "Jul", d: "Fx juleforløb og juleklip" },
  nature: { i: "🌿", n: "Natur", d: "Fx dyr, årstider og natur" },
  viking: { i: "🪓", n: "Vikingetid", s: "Vikinger", d: "Fx historie og nordisk mytologi" },
  ancient: { i: "🏺", n: "Oldtiden", d: "Fx Egypten, Grækenland og Rom" },
  global: { i: "🌍", n: "Nutid og globalt", s: "Global", d: "Fx Global Issues og samfundsfag" },
  custom: { i: "🎨", n: "Eget tema", s: "Eget", d: "Dit billede, dine farver og din skrift" },
};
// skrifter til eget tema (alle ligger i filen og virker uden net)
const BT_FONTS = [
  ["", "Tavlens egen skrift"],
  ["KH Rye", "Western"],
  ["KH Orbitron", "Rummet"],
  ["KH Cinzel", "Middelalder"],
  ["KH Jul", "Jul"],
  ["KH Natur", "Natur"],
  ["KH Viking", "Vikingetid"],
  ["KH Oldtid", "Oldtiden"],
  ["KH Global", "Nutid og globalt"],
];
const BT_HEX = /^#[0-9a-f]{6}$/i;
const BT_IMG = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const BT_IMG_MAX = 1500000;
// eget tema: kun kontrollerede værdier kommer videre til tavlens stil
function btOwn(t) {
  t = t || {};
  return {
    a: BT_HEX.test(t.a || "") ? t.a : "#2563eb",
    b: BT_HEX.test(t.b || "") ? t.b : "#1e3a8a",
    f: BT_FONTS.some((x) => x[0] === t.f) ? t.f : "",
    img: typeof t.img === "string" && t.img.length <= BT_IMG_MAX && BT_IMG.test(t.img) ? t.img : "",
  };
}
// lys eller mørk farve? (relativ luminans) – så tekst på bjælken og knapperne altid kan læses
function btLum(h) {
  const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
// mørkner en farve, til hvid tekst står med kontrast mindst 4,5
function btDark(h) {
  let [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const hex = () => "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  for (let n = 0; n < 40 && 1.05 / (btLum(hex()) + 0.05) < 4.6; n++) [r, g, b] = [r * 0.9, g * 0.9, b * 0.9];
  return hex();
}
const BT_VARS = ["--bt-acc", "--bt-frame", "--bt-bar-ink", "--bt-cf", "--bt-img"];
let btPreview = null; // et forløbs id, mens læreren ser temaet på tavlen fra dialogen

const btKey = (c) => (c && c.theme && BTEMA[c.theme.k] && c.theme.k !== "neutral" ? c.theme.k : "");
function btCourse() {
  const c = cls();
  if (btPreview) {
    const p = c.courses.find((x) => x.id === btPreview);
    if (p) return p;
  }
  const src = day(today()).src;
  let co = src && c.courses.find((x) => x.id === src.cid);
  if (!co && typeof skemaNow === "function" && typeof skLessonFor === "function") {
    try {
      const { cur } = skemaNow();
      const L = cur ? skLessonFor(cur) : null;
      if (L && L.ci === DB.cur) co = L.c;
    } catch (e) {
      /* intet skema */
    }
  }
  return co || null;
}
function btApply() {
  const b = $("board");
  if (!b) return;
  const co = btCourse(),
    k = btKey(co);
  if (k) b.dataset.bt = k;
  else delete b.dataset.bt;
  BT_VARS.forEach((v) => b.style.removeProperty(v));
  if (k === "custom") {
    const o = btOwn(co.theme);
    b.style.setProperty("--bt-acc", btDark(o.a));
    b.style.setProperty("--bt-frame", o.b);
    b.style.setProperty("--bt-bar-ink", btLum(o.b) > 0.3 ? "#1f1f1f" : "#ffffff");
    if (o.f) b.style.setProperty("--bt-cf", `"${o.f}"`);
    if (o.img) b.style.setProperty("--bt-img", `url("${o.img}")`);
  }
}
// billedet gøres mindre (højst 1600 px) og gemmes som jpeg i forløbet
function btLoadImg(file) {
  return new Promise((res, rej) => {
    if (!file || !/^image\//.test(file.type)) return rej(new Error("type"));
    const url = URL.createObjectURL(file),
      img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
      const cv = document.createElement("canvas");
      cv.width = Math.max(1, Math.round(img.naturalWidth * k));
      cv.height = Math.max(1, Math.round(img.naturalHeight * k));
      const g = cv.getContext("2d");
      g.fillStyle = "#fff";
      g.fillRect(0, 0, cv.width, cv.height);
      g.drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      let q = 0.75,
        d = cv.toDataURL("image/jpeg", q);
      while (d.length > BT_IMG_MAX && q > 0.3) d = cv.toDataURL("image/jpeg", (q -= 0.15));
      d.length > BT_IMG_MAX ? rej(new Error("stor")) : res(d);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      rej(new Error("læs"));
    };
    img.src = url;
  });
}
function btModal(c) {
  const cur = (c.theme && BTEMA[c.theme.k] && c.theme.k) || "neutral";
  const m = openModal(
    `<h3>🎨 Tavle-tema – ${esc(c.title)}</h3>
    <p class="small muted">Gælder kun tavlen. Temaet kommer af sig selv, når en lektion fra forløbet startes, eller når skemaet viser holdet. Overskrifter får temaets skrift – resten er lige så læsbart som før.</p>
    <div class="bt-opts">${Object.entries(BTEMA)
      .map(([k, t]) => `<button class="bt-opt ${k === cur ? "on" : ""}" data-btk="${k}" aria-pressed="${k === cur}"><div class="bt-sw" data-bt="${k}"><span>${t.i} ${esc(t.s || t.n)}</span></div><b>${esc(t.n)}</b><small>${esc(t.d)}</small></button>`)
      .join("")}</div>
    <div class="bt-own" id="btOwn" ${cur === "custom" ? "" : "hidden"}>
      <b>🎨 Dit eget tema</b>
      <div class="row"><button class="b soft sm" data-btx="img">📷 Vælg baggrundsbillede…</button><button class="b ghost sm" data-btx="noimg" id="btNoImg">Fjern billedet</button><span class="small muted" id="btImgTxt"></span></div>
      <div class="row"><label>Farve 1 (knapper og kanter) <input type="color" id="btA"></label><label>Farve 2 (ramme og bjælke) <input type="color" id="btB"></label></div>
      <label>Overskriftsskrift <select id="btF">${BT_FONTS.map(([v, n]) => `<option value="${esc(v)}">${esc(n)}</option>`).join("")}</select></label>
      <p class="small muted" style="margin:0">Brug et billede uden elever. Tekst, timer og navne står på lyse paneler, så de kan læses oven på billedet.</p>
    </div>
    <div class="row"><button class="b soft" data-btx="board">📺 Se det på tavlen</button><span class="sp"></span><button class="b primary" data-btx="ok">Færdig</button></div>`,
  );
  // eget tema: husk valgene, også når man prøver et andet tema og kommer tilbage
  const own = btOwn(c.theme && c.theme.k === "custom" ? c.theme : c.themeOwn);
  const ownSync = () => {
    $("btA").value = own.a;
    $("btB").value = own.b;
    $("btF").value = own.f;
    $("btImgTxt").textContent = own.img ? "Billedet er valgt." : "Intet billede – farverne bruges som baggrund.";
    $("btNoImg").hidden = !own.img;
    const sw = m.querySelector('.bt-sw[data-bt="custom"]');
    sw.style.setProperty("--sw", own.img ? `url("${own.img}")` : `linear-gradient(135deg, ${own.b}, ${own.a})`);
    const sp = sw.querySelector("span");
    sp.style.fontFamily = own.f ? `"${own.f}"` : "";
  };
  const ownSave = () => {
    checkpoint();
    c.theme = Object.assign({ k: "custom" }, own);
    if (!own.img) delete c.theme.img;
    delete c.themeOwn;
    save();
    ownSync();
  };
  ownSync();
  m.oninput = (e) => {
    if (!["btA", "btB", "btF"].includes(e.target.id)) return;
    own.a = $("btA").value;
    own.b = $("btB").value;
    own.f = $("btF").value;
    Object.assign(own, btOwn(own));
    ownSave();
  };
  m.onclick = (e) => {
    const o = e.target.closest("[data-btk]");
    if (o) {
      checkpoint();
      // et tidligere eget tema gemmes til side, så det ikke går tabt, når man prøver et andet
      if (c.theme && c.theme.k === "custom") c.themeOwn = Object.assign({}, c.theme);
      c.theme = o.dataset.btk === "custom" ? Object.assign({ k: "custom" }, own) : { k: o.dataset.btk };
      if (c.theme.k === "custom" && !own.img) delete c.theme.img;
      save();
      m.querySelectorAll("[data-btk]").forEach((x) => {
        x.classList.toggle("on", x === o);
        x.setAttribute("aria-pressed", x === o);
      });
      $("btOwn").hidden = o.dataset.btk !== "custom";
      return;
    }
    const x = e.target.closest("[data-btx]");
    if (!x) return;
    if (x.dataset.btx === "img") {
      const inp = document.createElement("input");
      inp.type = "file";
      inp.accept = "image/*";
      inp.onchange = async () => {
        try {
          own.img = await btLoadImg(inp.files[0]);
          ownSave();
        } catch (err) {
          toast("Billedet kunne ikke læses. Prøv et JPG- eller PNG-billede.", "bad");
        }
      };
      inp.click();
      return;
    }
    if (x.dataset.btx === "noimg") {
      own.img = "";
      return ownSave();
    }
    closeModal();
    if (x.dataset.btx === "board") {
      btPreview = c.id;
      if (!bdShow.length) bdShow = ["timer", "prog"];
      openBoard();
    }
    if (curTab === "forloeb") renderCourse();
  };
}
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest('[data-fl="theme"]');
  if (!b) return;
  const d = b.closest("details");
  if (d) d.open = false;
  const c = course();
  if (c) btModal(c);
});
