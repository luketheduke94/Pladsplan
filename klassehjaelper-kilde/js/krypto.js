
/* ---------- krypterede sikkerhedskopier (version 2.30) ----------
   En sikkerhedskopi kan beskyttes med en kode (mindst 4 tegn).
   AES-256-GCM med en nøgle, der laves af koden med PBKDF2-SHA256 (600.000 runder) og et tilfældigt salt.
   Hver kopi får sit eget salt og sin egen IV. Koden og nøglen gemmes ingen steder – heller ikke i browseren.
   Kuverten: { klassehjaelper: 3, enc, kdf, iter, salt, iv, ct, app, schemaVersion, savedAt }
   – ct er den almindelige sikkerhedskopi (version 2) som krypteret tekst. Uden for ct er der ingen elevdata. */

const ENC_V = 3;
const ENC_ITER = 600000;
const ENC_MIN = 4;
const ENC_AAD = new TextEncoder().encode("klassehjaelper-backup-3");
const ENC_OK = !!(window.crypto && crypto.subtle && crypto.getRandomValues);

const b64e = (buf) => {
  const u = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
};
const b64d = (s) => {
  const t = atob(s);
  const u = new Uint8Array(t.length);
  for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i);
  return u;
};

async function encKey(code, salt, iter) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(code), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: iter },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

// Krypter en almindelig sikkerhedskopi (tekst) med en kode
async function encryptBackup(plain, code) {
  if (!ENC_OK) throw Error("Denne browser kan ikke kryptere.");
  if (typeof code !== "string" || code.length < ENC_MIN) throw Error(`Koden skal være mindst ${ENC_MIN} tegn.`);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await encKey(code, salt, ENC_ITER);
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: ENC_AAD, tagLength: 128 }, key, new TextEncoder().encode(plain));
  return JSON.stringify({
    klassehjaelper: ENC_V,
    enc: "AES-256-GCM",
    kdf: "PBKDF2-SHA256",
    iter: ENC_ITER,
    salt: b64e(salt),
    iv: b64e(iv),
    app: KH_VERSION,
    schemaVersion: SCHEMA,
    savedAt: new Date().toISOString(),
    ct: b64e(ct),
  });
}

// Er teksten/objektet en krypteret kopi?
function isEncrypted(d) {
  return !!(d && typeof d === "object" && d.klassehjaelper === ENC_V && typeof d.ct === "string");
}

// Dekrypter. Forkert kode (eller en ændret fil) giver en fejl med .badCode
async function decryptBackup(env, code) {
  if (!ENC_OK) throw Error("Denne browser kan ikke åbne krypterede kopier. Prøv Edge eller Chrome.");
  if (env.enc !== "AES-256-GCM" || env.kdf !== "PBKDF2-SHA256") throw Error("Kopien er krypteret på en måde, denne version ikke kender.");
  const iter = env.iter;
  if (!Number.isInteger(iter) || iter < 100000 || iter > 10000000) throw Error("Kopien er ødelagt (ugyldige oplysninger om krypteringen).");
  let salt, iv, ct;
  try {
    salt = b64d(env.salt);
    iv = b64d(env.iv);
    ct = b64d(env.ct);
  } catch (e) {
    throw Error("Kopien er ødelagt (kan ikke læses).");
  }
  if (salt.length < 16 || iv.length !== 12 || ct.length < 17) throw Error("Kopien er ødelagt (for kort).");
  const key = await encKey(code, salt, iter);
  try {
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: ENC_AAD, tagLength: 128 }, key, ct);
    return new TextDecoder().decode(plain);
  } catch (e) {
    const err = Error("Forkert kode – eller filen er ændret.");
    err.badCode = true;
    throw err;
  }
}

// Dialog: download med eller uden kode. Svarer null (annullér), "" (uden kode) eller koden.
function backupCodeBox() {
  return new Promise((res) => {
    const m = openModal(
      `<h3 style="margin:0 0 8px">⬇️ Download en sikkerhedskopi</h3>
      <p class="small" style="margin:0 0 12px">Du kan beskytte kopien med en kode, så den ikke kan åbnes uden. <b>Glemmer du koden, kan kopien ikke åbnes</b> – heller ikke af andre.</p>
      <label class="small">Kode (mindst ${ENC_MIN} tegn)<input type="password" id="encC1" autocomplete="new-password" style="width:100%;margin:2px 0 8px"></label>
      <label class="small">Skriv koden igen<input type="password" id="encC2" autocomplete="new-password" style="width:100%;margin:2px 0 8px"></label>
      <p class="small muted" style="margin:0 0 8px">En kort kode (fx 4 cifre) holder nysgerrige ude. En længere kode er sværere at gætte for en, der virkelig prøver.</p>
      <p class="small" id="encMsg" role="alert" style="color:var(--bad,#c0392b);min-height:1.2em;margin:0 0 8px"></p>
      <div class="row" style="justify-content:flex-end;flex-wrap:wrap;gap:8px"><button class="b ghost" data-x="0">Annullér</button><button class="b ghost" data-x="plain">Uden kode</button><button class="b primary" data-x="1">🔒 Download med kode</button></div>`,
      "small",
    );
    if (!ENC_OK) {
      m.querySelector('[data-x="1"]').disabled = true;
      $("encMsg").textContent = "Denne browser kan ikke kryptere – kopien kan kun gemmes uden kode.";
    }
    const c1 = $("encC1"),
      c2 = $("encC2");
    c1.focus();
    [c1, c2].forEach((i) => i.addEventListener("keydown", (e) => e.key === "Enter" && m.querySelector('[data-x="1"]').click()));
    m.onclick = (e) => {
      const b = e.target.closest("[data-x]");
      if (!b) return;
      const x = b.dataset.x;
      if (x === "1") {
        if (c1.value.length < ENC_MIN) return ($("encMsg").textContent = `Koden skal være mindst ${ENC_MIN} tegn.`), c1.focus();
        if (c1.value !== c2.value) return ($("encMsg").textContent = "De to koder er ikke ens."), c2.focus();
        const v = c1.value;
        closeModal();
        return res(v);
      }
      closeModal();
      res(x === "plain" ? "" : null);
    };
  });
}

// Dialog: skriv koden til en krypteret kopi. Svarer koden eller null.
function openCodeBox(name, msg = "") {
  return new Promise((res) => {
    const m = openModal(
      `<h3 style="margin:0 0 8px">🔒 Kopien er beskyttet med en kode</h3>
      <p class="small" style="margin:0 0 8px">Skriv koden til “${esc(name || "sikkerhedskopien")}”.</p>
      <input type="password" id="encOpen" autocomplete="current-password" style="width:100%;margin-bottom:8px">
      <p class="small" id="encMsg" role="alert" style="color:var(--bad,#c0392b);min-height:1.2em;margin:0 0 8px">${esc(msg)}</p>
      <div class="row" style="justify-content:flex-end"><button class="b ghost" data-x="0">Annullér</button><button class="b primary" data-x="1">Åbn</button></div>`,
      "small",
    );
    const inp = $("encOpen");
    inp.focus();
    inp.addEventListener("keydown", (e) => e.key === "Enter" && m.querySelector('[data-x="1"]').click());
    m.onclick = (e) => {
      const b = e.target.closest("[data-x]");
      if (!b) return;
      if (b.dataset.x === "1" && !inp.value) return inp.focus();
      const v = inp.value;
      closeModal();
      res(b.dataset.x === "1" ? v : null);
    };
  });
}

// Læs en (evt. krypteret) sikkerhedskopi-tekst. Spørger efter koden, til den er rigtig, eller man annullerer.
// Svarer den almindelige tekst, eller null hvis man annullerer.
async function backupPlainText(txt, name) {
  let d;
  try {
    d = safeParse(txt);
  } catch (e) {
    return txt; // backupParse giver den rigtige fejlbesked
  }
  if (!isEncrypted(d)) return txt;
  let msg = "";
  for (;;) {
    const code = await openCodeBox(name, msg);
    if (code == null) return null;
    try {
      return await decryptBackup(d, code);
    } catch (e) {
      if (!e.badCode) throw e;
      msg = "Forkert kode – prøv igen.";
    }
  }
}

