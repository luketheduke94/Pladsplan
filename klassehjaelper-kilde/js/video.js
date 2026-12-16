"use strict";
/* ================= 🎬 VIDEO OG LYD (2.57) =================
   Et programpunkt eller en klods med et YouTube-link eller en fil fra computeren afspilles stort på tavlen.
   Teksten bærer det hele: "Månelandingen (6 min): https://youtu.be/ID 2:10–5:30" eller "… fil:moon.mp4 0:10–1:00".
   Står der kun "Se klip 2:10–5:30", bruges et YouTube-link fra lektionens links.
   YouTube via youtube-nocookie.com (styres med postMessage – intet script udefra). Filer gemmes i en egen
   IndexedDB ("kh_media"), hvis de er under 50 MB; større filer vælges igen. Intet om eleverne sendes ud. */

const VID_YT = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^\s#]*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/i;
const VID_URL = /https?:\/\/[^\s"'<>]+\.(?:mp4|webm|mp3|m4a|ogg|wav)(?:\?[^\s"'<>]*)?/i;
const VID_FILE = /\bfil:\s*([^\s/\\][^/\\]*?\.(?:mp4|webm|mp3|m4a|ogg|wav|mov))(?=\s|$|[),.;])/i;
const VID_RANGE = /(\d{1,2}(?::\d{2}){1,2})\s*[–—-]\s*(\d{1,2}(?::\d{2}){1,2})/;
const VID_AUDIO = /\.(mp3|m4a|ogg|wav)$/i;
const VID_MAX = 50 * 1024 * 1024;
let VID = null; // { kind: "yt"|"file"|"url", id, name, url, s, e, title, t, st, vol }

const vidSec = (s) => String(s).split(":").reduce((a, x) => a * 60 + (+x || 0), 0);
const vidFmt = (n) => {
  n = Math.max(0, Math.round(n));
  const h = Math.floor(n / 3600),
    m = Math.floor((n % 3600) / 60),
    s = n % 60;
  return (h ? h + ":" + pad2(m) : m) + ":" + pad2(s);
};
// "?t=130", "&t=2m10s", "&start=90"
function vidUrlStart(u) {
  const m = String(u).match(/[?&](?:t|start)=(\d+h)?(\d+m)?(\d+)s?/i);
  if (!m) return 0;
  return (parseInt(m[1]) || 0) * 3600 + (parseInt(m[2]) || 0) * 60 + (+m[3] || 0);
}
// tekst → kilde (eller null)
function vidParse(txt, links) {
  txt = String(txt || "");
  let v = null;
  const yt = txt.match(VID_YT),
    f = txt.match(VID_FILE),
    u = txt.match(VID_URL);
  if (yt) v = { kind: "yt", id: yt[1], s: vidUrlStart(txt.slice(yt.index, yt.index + 200).split(/\s/)[0]) };
  else if (f) v = { kind: "file", name: f[1].trim() };
  else if (u) v = { kind: "url", url: u[0] };
  else if (links && /video|klip|film|youtube|lyd/i.test(txt) && VID_RANGE.test(txt)) {
    const L = links.map(String).find((x) => VID_YT.test(x) || VID_URL.test(x));
    if (L) return vidParse(L + " " + txt);
  }
  if (!v) return null;
  const r = txt.match(VID_RANGE);
  if (r) {
    v.s = vidSec(r[1]);
    v.e = vidSec(r[2]);
    if (v.e <= v.s) delete v.e;
  }
  v.s = v.s || 0;
  return v;
}
// lektionens links (punktet kom fra en lektion i forløbet)
function vidLessonLinks() {
  const src = day(today()).src;
  if (!src) return [];
  const co = cls().courses.find((x) => x.id === src.cid);
  const it = co && co.items.find((x) => x.id === src.iid);
  return it ? it.links || [] : [];
}
const vidOfPoint = (p) => vidParse(p.t + " " + (p.d || []).join(" "), vidLessonLinks());

/* ---------- filer i browserens lager ---------- */
function vidDb() {
  return new Promise((res, rej) => {
    const q = indexedDB.open("kh_media", 1);
    q.onupgradeneeded = () => q.result.createObjectStore("files");
    q.onsuccess = () => res(q.result);
    q.onerror = () => rej(q.error);
  });
}
async function vidPut(name, blob) {
  const db = await vidDb();
  return new Promise((res, rej) => {
    const t = db.transaction("files", "readwrite");
    t.objectStore("files").put(blob, name);
    t.oncomplete = () => res(true);
    t.onerror = () => rej(t.error);
  });
}
async function vidGet(name) {
  const db = await vidDb();
  return new Promise((res) => {
    const q = db.transaction("files").objectStore("files").get(name);
    q.onsuccess = () => res(q.result || null);
    q.onerror = () => res(null);
  });
}
// filer, der er valgt i denne session (også dem over 50 MB)
const VID_MEM = new Map();
async function vidStoreFile(file) {
  VID_MEM.set(file.name, file);
  if (file.size > VID_MAX) {
    toast(`"${file.name}" er over 50 MB og gemmes ikke – du vælger den igen næste gang.`, "info", 6000);
    return false;
  }
  try {
    await vidPut(file.name, file);
    return true;
  } catch (e) {
    toast("Filen kunne ikke gemmes i browseren – du vælger den igen næste gang.", "warn");
    return false;
  }
}

/* ---------- start ---------- */
function vidStart(v, title, i) {
  VID = { ...v, title: title || (v.kind === "yt" ? "Video" : v.name || "Video"), t: v.s || 0, st: -1, vol: 100 };
  if (i !== undefined) progBorrowStart(i, "vid", ["vid"]);
  else {
    bdShow = ["vid"];
    bdCustom = false;
  }
  if (VID.kind === "file") {
    VID.url = null;
    const f = VID_MEM.get(VID.name);
    const go = (blob) => {
      if (!VID || VID.name !== v.name) return;
      if (blob) VID.url = URL.createObjectURL(blob);
      VID.missing = !blob;
      vidRerender();
    };
    if (f) go(f);
    else vidGet(VID.name).then(go, () => go(null));
  }
  progShow();
}
function vidRerender() {
  if (boardOpen() || (typeof tvOn === "function" && tvOn())) {
    const p = $("bdGrid") && $("bdGrid").querySelector('[data-w="vid"]');
    if (p) renderVid(p, true);
  }
}

/* ---------- på tavlen ---------- */
const VID_WIN = new WeakSet();
function vidListen(win) {
  if (!win || VID_WIN.has(win)) return;
  VID_WIN.add(win);
  win.addEventListener("message", (e) => {
    if (!VID || VID.kind !== "yt" || !/^https:\/\/www\.youtube(-nocookie)?\.com$/.test(e.origin)) return;
    let d;
    try {
      d = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
    } catch (x) {
      return;
    }
    if (!d || d.event !== "infoDelivery" || !d.info) return;
    if (typeof d.info.currentTime === "number") VID.t = d.info.currentTime;
    if (typeof d.info.playerState === "number") {
      const was = VID.st;
      VID.st = d.info.playerState;
      if (VID.st === 0 && was !== 0) vidEnded();
    }
  });
}
function vidCmd(func, args = []) {
  const f = $("bdGrid") && $("bdGrid").querySelector("#vidFrame");
  if (f && f.contentWindow) f.contentWindow.postMessage(JSON.stringify({ event: "command", func, args }), "https://www.youtube-nocookie.com");
}
function vidEnded() {
  const s = $("bdGrid") && $("bdGrid").querySelector(".vid-state");
  if (s) s.textContent = "✓ Klippet er slut";
}
function renderVid(el, big) {
  if (!VID) {
    el.innerHTML = `<h2 class="bd-h">🎬 Video/lyd</h2><p class="empty-s">Start en video fra Dagens program (▶) – fx et punkt med et YouTube-link eller en fil.</p>`;
    return;
  }
  const range = VID.e ? `${vidFmt(VID.s)}–${vidFmt(VID.e)}` : VID.s ? `fra ${vidFmt(VID.s)}` : "";
  const head = `<div class="vid-head"><b>🎬 ${esc(VID.title)}</b>${range ? `<span class="vid-range">${range}</span>` : ""}<span class="vid-state" aria-live="polite"></span></div>`;
  const ctl = (yt) =>
    `<div class="vid-ctl"><button class="b soft" data-vid="play" title="Afspil / pause">⏯</button><button class="b soft" data-vid="back" title="10 sekunder tilbage">⏪ 10 s</button><button class="b soft" data-vid="fwd" title="10 sekunder frem">10 s ⏩</button><button class="b soft" data-vid="vdown" title="Lavere lyd" aria-label="Lavere lyd">🔉</button><button class="b soft" data-vid="vup" title="Højere lyd" aria-label="Højere lyd">🔊</button>${
      yt ? `<a class="b ghost" href="https://www.youtube.com/watch?v=${esc(VID.id)}&t=${Math.floor(VID.t || VID.s || 0)}s" target="_blank" rel="noopener" title="Hvis videoen ikke vises her">↗ Åbn på YouTube</a>` : ""
    }</div>`;
  vidListen(el.ownerDocument.defaultView);
  if (VID.kind === "yt") {
    if (!navigator.onLine) {
      el.innerHTML = head + `<div class="vid-off">📴 Ingen forbindelse til nettet – YouTube-videoen kan ikke vises nu. Filer fra computeren virker stadig.</div>`;
      return;
    }
    const st = Math.floor(VID.t || VID.s || 0);
    const src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(VID.id)}?autoplay=1&rel=0&modestbranding=1&playsinline=1&enablejsapi=1&start=${st}${VID.e ? `&end=${VID.e}` : ""}`;
    el.innerHTML =
      head +
      `<div class="vid-box"><iframe id="vidFrame" src="${src}" title="${esc(VID.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>` +
      ctl(true);
    const f = el.querySelector("#vidFrame");
    f.addEventListener("load", () => {
      try {
        f.contentWindow.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "https://www.youtube-nocookie.com");
      } catch (x) {
        /* ignoreres */
      }
    });
    return;
  }
  const url = VID.kind === "url" ? VID.url : VID.url;
  if (!url) {
    el.innerHTML =
      head +
      (VID.missing
        ? `<div class="vid-off">📂 Filen "${esc(VID.name)}" er ikke gemt i browseren.<br><button class="b primary big" data-vid="pick">📂 Vælg filen</button></div>`
        : `<div class="vid-off">Henter filen …</div>`);
    return;
  }
  const audio = VID_AUDIO.test(VID.name || VID.url || "");
  el.innerHTML = head + `<div class="vid-box ${audio ? "audio" : ""}">${audio ? `<div class="vid-note" aria-hidden="true">🎵</div>` : ""}<${audio ? "audio" : "video"} id="vidEl" controls playsinline></${audio ? "audio" : "video"}></div>` + ctl(false);
  const m = el.querySelector("#vidEl");
  m.src = url;
  m.volume = VID.vol / 100;
  m.addEventListener("loadedmetadata", () => {
    m.currentTime = VID.t || VID.s || 0;
    m.play().catch(() => {});
  });
  m.addEventListener("timeupdate", () => {
    VID.t = m.currentTime;
    if (VID.e && m.currentTime >= VID.e) {
      m.pause();
      m.currentTime = VID.e;
      vidEnded();
    }
  });
  m.addEventListener("ended", vidEnded);
}
WIDGETS.vid = { n: "🎬 Video/lyd", f: renderVid };

document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("[data-vid]");
  if (!b || !VID) return;
  const a = b.dataset.vid;
  const m = $("bdGrid") && $("bdGrid").querySelector("#vidEl");
  if (a === "pick") return vidPick();
  if (VID.kind === "yt") {
    if (a === "play") vidCmd(VID.st === 1 ? "pauseVideo" : "playVideo");
    else if (a === "back" || a === "fwd") vidCmd("seekTo", [Math.max(VID.s || 0, (VID.t || 0) + (a === "fwd" ? 10 : -10)), true]);
    else if (a === "vup" || a === "vdown") {
      VID.vol = clamp(VID.vol + (a === "vup" ? 10 : -10), 0, 100);
      vidCmd("setVolume", [VID.vol]);
      toast("🔊 " + VID.vol + " %", "info", 1200);
    }
    return;
  }
  if (!m) return;
  if (a === "play") m.paused ? m.play().catch(() => {}) : m.pause();
  else if (a === "back" || a === "fwd") m.currentTime = clamp(m.currentTime + (a === "fwd" ? 10 : -10), VID.s || 0, VID.e || m.duration || 1e9);
  else if (a === "vup" || a === "vdown") {
    VID.vol = clamp(VID.vol + (a === "vup" ? 10 : -10), 0, 100);
    m.volume = VID.vol / 100;
  }
});
// vælg en fil, der ikke er gemt (fx over 50 MB)
function vidPick() {
  const inp = document.createElement("input");
  inp.type = "file";
  inp.accept = "video/*,audio/*";
  inp.onchange = async () => {
    const f = inp.files[0];
    if (!f || !VID) return;
    await vidStoreFile(f);
    VID.name = f.name;
    VID.url = URL.createObjectURL(f);
    VID.missing = false;
    vidRerender();
  };
  inp.click();
}

/* ---------- dialog: ny video/lyd ---------- */
// cb(navn, minutter, kildelinje) – bruges af Dagens program og af klodserne i Forløb
function vidModal(cb, pre = {}) {
  let file = null;
  const m = openModal(
    `<h3>🎬 Video/lyd</h3>
    <label class="field"><span>Navn</span><input type="text" id="vdN" maxlength="60" value="${esc(pre.n || "")}" placeholder="Fx Månelandingen 1969"></label>
    <label class="field"><span>YouTube-link (eller link til en video- eller lydfil)</span><input type="url" id="vdU" placeholder="https://youtu.be/…" value="${esc(pre.u || "")}"></label>
    <div class="row small"><span class="muted">eller</span><button class="b soft" data-vdx="file">📂 Vælg fil fra computeren</button><span id="vdF" class="small"></span></div>
    <div class="row"><label class="field"><span>Start (m:ss)</span><input type="text" id="vdS" placeholder="0:00" maxlength="8" inputmode="numeric"></label><label class="field"><span>Slut (m:ss, valgfri)</span><input type="text" id="vdE" placeholder="" maxlength="8" inputmode="numeric"></label><label class="field"><span>Minutter</span><input type="number" id="vdM" min="0" max="240" value="${pre.min || ""}"></label></div>
    <p class="small muted">Filer under 50 MB gemmes i browseren og kan afspilles igen uden net. YouTube kræver net. Filer kommer ikke med i "Del forløb".</p>
    <div class="row"><button class="b" data-vdx="cancel">Annullér</button><button class="b primary" data-vdx="ok">Gem</button></div>`,
  );
  const auto = () => {
    const s = $("vdS").value.trim(),
      e = $("vdE").value.trim();
    if (s && e && /^\d/.test(s) && /^\d/.test(e) && vidSec(e) > vidSec(s) && !$("vdM").dataset.touched) $("vdM").value = Math.max(1, Math.ceil((vidSec(e) - vidSec(s)) / 60));
  };
  $("vdS").oninput = $("vdE").oninput = auto;
  $("vdM").oninput = () => ($("vdM").dataset.touched = "1");
  m.onclick = (ev) => {
    const x = ev.target.closest("[data-vdx]");
    if (!x) return;
    if (x.dataset.vdx === "cancel") return closeModal();
    if (x.dataset.vdx === "file") {
      const inp = document.createElement("input");
      inp.type = "file";
      inp.accept = "video/*,audio/*";
      inp.onchange = () => {
        file = inp.files[0] || null;
        $("vdF").textContent = file ? "📎 " + file.name : "";
        if (file && !$("vdN").value.trim()) $("vdN").value = file.name.replace(/\.[^.]+$/, "").slice(0, 60);
      };
      inp.click();
      return;
    }
    const u = $("vdU").value.trim();
    if (!file && !u) return toast("Skriv et link, eller vælg en fil.", "warn");
    if (!file && !VID_YT.test(u) && !VID_URL.test(u)) return toast("Linket skal være til YouTube eller til en video- eller lydfil (mp4, webm, mp3 …).", "warn");
    const s = $("vdS").value.trim(),
      e = $("vdE").value.trim();
    const okT = (x) => !x || /^\d{1,2}(:\d{2}){0,2}$/.test(x);
    if (!okT(s) || !okT(e)) return toast("Skriv tider som m:ss, fx 2:10.", "warn");
    const tt = (x) => (x.includes(":") ? x : x + ":00");
    const range = e ? ` ${tt(s || "0")}–${tt(e)}` : s ? ` ${tt(s)}–` : "";
    const src = (file ? "fil:" + file.name.replace(/\s+/g, "_") : u) + (range.endsWith("–") ? "" : range);
    const name = $("vdN").value.trim() || (file ? file.name : "Video");
    const min = clamp(+$("vdM").value || 0, 0, 240);
    if (file) {
      const f2 = file.name.includes(" ") ? new File([file], file.name.replace(/\s+/g, "_"), { type: file.type }) : file;
      vidStoreFile(f2);
    }
    closeModal();
    cb(name, min, src);
  };
}
// Dagens program: "🎬 Video/lyd" i bunden
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest('[data-pg="vid"]');
  if (!b) return;
  vidModal((n, min, src) => {
    checkpoint();
    progItems().push({ t: "🎬 " + n, min, done: false, d: [src] });
    save();
    rerenderTimen(true);
    if (curTab === "timen") dashRerenderLive();
    toast("🎬 Lagt i programmet – tryk ▶ for at afspille på tavlen");
  });
});
