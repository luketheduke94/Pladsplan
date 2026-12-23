# Klassehjælper – datamodel og afhængigheder

Dette dokument beskriver, hvordan Klassehjælper gemmer data, og hvordan delene hænger sammen. Det er til den, der skal rette i koden. Det indeholder ingen elevdata.

## 1. Hvor data ligger

| Sted | Hvad | Hvornår |
|---|---|---|
| IndexedDB `klassehjaelper_data`, store `d`, nøgle `<storeKey>` | `{ v, app, at, rev, kh, pp }` – `kh` = Klassehjælpers data som JSON-tekst, `pp` = Pladsplanlæggerens data som JSON-tekst | Standard fra version 2.26 (`js/idblager.js`) |
| IndexedDB, nøgle `<storeKey>_opgradering` | Kopi af dataene fra før en migrering til en nyere `schemaVersion` (`{ at, kh, pp }`) – slettes efter 30 dage | `idbBoot` |
| IndexedDB, nøgle `<storeKey>_foer` | Kopi af data fra før seneste indlæsning af en sikkerhedskopi (`{ at, kh, pp }`) – slettes efter 14 dage | `js/validering.js` |
| localStorage `<storeKey>_idb` = `"1"` | Mærke: data ligger i IndexedDB | Sættes ved flytningen |
| localStorage `<storeKey>_nød` (+ `_nød_at`) | Nødkopi, der skrives, når siden lukkes med ændringer, som databasen ikke har nået at gemme. Store billeder (skema, dukseplan) udelades og hentes fra databasen igen. Bruges ved næste start, hvis den er nyere; slettes kun efter en vellykket lagring af mindst lige så nye data | `idbFlush` |
| localStorage `<storeKey>` | Klassehjælpers data (kun hvis IndexedDB ikke virker, eller før flytningen) | Tilbagefald |
| localStorage `pladsplan_web` | Pladsplanlæggerens data – gemt af Klassehjælper, når IndexedDB ikke virker (og i den selvstændige Pladsplanlægger) | Tilbagefald |
| En fil, brugeren vælger (File System Access) | `{ klassehjaelper: 2, app, kh, pp }` – samme som en sikkerhedskopi. databasen `klassehjaelper_fil` husker, hvilken fil der er valgt | "Gem på computeren" (`js/lager.js`). Så ligger intet i browserens lager |
| localStorage `kh_theme`, `pp_q3d`, `pp_anim`, `pp_big3d` | Små visningsvalg (tema, 3D) – ingen elevdata | Altid |
| localStorage `kh_fejllog` | Fejllog (`js/fejllog.js`): `[{ at, m, s, w, v, tab, n }]` – kun teknisk tekst (besked, kodested uden filstier, version, fane). Højst 30, slettes efter 14 dage og ved "Slet alle mine data" | Fra 2.32 |

`storeKey` kommer fra `config.js` (`klassehjaelper_demo` i demoudgaven).

**Opstart** (`loadDB` i `core.js` → boot i `lager.js` → `idbBoot`):
1. Er der en husket fil → fil-tilstand (`fileBoot`).
2. Ellers, er mærket sat → data hentes fra IndexedDB (nødkopien bruges, hvis den er nyere). Indtil da er `window.__khIdbWait` sand, og `save()` gemmer intet.
3. Ellers → data læses fra localStorage og flyttes til IndexedDB (kontrolleres ved at læse tilbage, før localStorage ryddes).

**Gem**: `save()` → fil (`fileSaveSoon`) eller IndexedDB (`idbSaveSoon`, 300 ms) eller localStorage. Der gemmes kun, når dataene faktisk er ændret.
- **Flere vinduer:** kun det vindue, der har Web Lock'en `klassehjaelper-<storeKey>`, gemmer. Et ekstra vindue er skrivebeskyttet (`IDBS.readonly`) med en fast besked. Som ekstra sikring har posten et revisionsnummer (`rev`), der tjekkes i samme transaktion – er det ændret af andre, gemmes intet (`IDBS.conflict`), og der vises en fast besked.
- **Fejl:** mislykket lagring giver en fast linje (`storeBanner`) og nye forsøg efter 5 s, 30 s og 2 min. Kan dataene ikke læses ved start, gemmes intet, og der vises en fast linje.

## 1a. Datastrukturens version (`schemaVersion`)
`DB.schemaVersion` (nu **2**) er uafhængig af appens versionsnummer. `migrateDB()` (core.js) kører de manglende trin i `MIGRATIONS` for alle kilder – browserens database, localStorage, en fil og en sikkerhedskopi – før data valideres og bruges. Hver migrering skal kunne køres igen uden skade. Data med en højere `schemaVersion` end appen åbnes aldrig (sikkerhedskopi/fil afvises; lokale data vises ikke og overskrives ikke). Sikkerhedskopier og datafiler skriver `schemaVersion` i kuverten.
- **1 → 2:** grupperoller tælles pr. dag i `groups.roleDays` (før: samlet i `groups.roleLog`, som lægges under migreringsdagen).
- **Altid-rettelser** (`repairDB`, køres i `migrateDB` efter migreringerne, uden ny `schemaVersion`): 2.46.1 sletter `groups.lock` (fastlås fra 2.46.0, taget ud igen) i `normalizeClass`. 2.44.2 gør grupperollernes `roleSeen`-nøgler over 200 tegn korte (`dato|kilde|runde|#fingeraftryk` via `shortHash`). Før indeholdt nøglen alle navnene i gruppesættet og kunne blive over 300 tegn i store klasser, så datafilen blev afvist ved åbning. `logRoles` bruger nu selv den korte nøgle.

## 2. Sikkerhedskopi (`backupText` / `backupParse`)

```
{ "klassehjaelper": 2, "schemaVersion": 2, "app": "2.32.0", "savedAt", "kh": { …DB… }, "pp": "…Pladsplanlæggerens JSON…" }
```
Ældre kopier: `{ "klassehjaelper": 1, "classes": [...] , … }` (uden Pladser) kan stadig læses.

### Sikkerhedskopi med kode (fra 2.30, `js/krypto.js`)
Ved "Download en sikkerhedskopi" kan man vælge en kode (mindst 4 tegn) eller "Uden kode". Med kode krypteres hele kopien ovenfor (version 2-teksten):
```
{ "klassehjaelper": 3, "enc": "AES-256-GCM", "kdf": "PBKDF2-SHA256", "iter": 600000,
  "salt": base64(16 byte), "iv": base64(12 byte), "app", "schemaVersion", "savedAt", "ct": base64(krypteret tekst + 16 byte tag) }
```
- Nøglen laves af koden med PBKDF2-SHA256 (600.000 runder) og et tilfældigt salt pr. kopi; ny IV pr. kopi; `additionalData` = `"klassehjaelper-backup-3"`. Browserens egen WebCrypto – intet sendes ud.
- Koden og nøglen gemmes ingen steder. Glemt kode = kopien kan ikke åbnes.
- Uden for `ct` er der ingen elevdata.
- Indlæsning (`backupRestore` og "📂 Åbn mine data"): kuverten genkendes (`isEncrypted`), der spørges efter koden (forkert kode → spørg igen; GCM opdager også en ændret fil), og den dekrypterede tekst går gennem præcis samme vej som en almindelig kopi (`backupParse` → migrering → validering → `keepBefore` → `trialUse`). En kopi med kode bliver aldrig til datafil i "Gem på computeren" (`fileIsEncrypted`), så filen ikke overskrives ukrypteret.
- Bagudkompatibelt: kopier uden kode (version 1 og 2) læses som før. Ældre Klassehjælper-versioner kan ikke læse kopier med kode.
- En kort kode (fx 4 cifre) kan gættes af en, der har filen og prøver alle muligheder; en længere kode giver bedre beskyttelse. Det står i dialogen.

Al JSON fra filer, lager og nettet (nyheder, vejr) læses med `safeParse`, der fjerner nøglerne `__proto__`, `constructor` og `prototype`. Som ekstra sikring går importerede objekter gennem `ownObj` (kun egne, ufarlige nøgler), før de flettes med `Object.assign` (`normalizeClass`, `dashCfg`, `DB.noise` og i Pladsplanlæggerens `normalizeClass`/`normLayout`). Elevnavne, der svarer til JavaScripts indbyggede egenskaber (`isReservedName`), kan ikke bruges.

Før indlæsning køres `migrateDB`, og derefter valideres hele indholdet felt for felt efter en beskrivelse (`VDB`, `VCLASS`, `VCOURSE`, `VDAY` … i `js/validering.js`): typer, største antal og tekstlængder. Ukendte felter tillades (ældre og nyere kopier), men kendte felter skal have den rigtige type. En ugyldig fil afvises med en forklaring, og intet ændres. Ved en gyldig fil gemmes en kopi af de nuværende data (`keepBefore`), og dataene **prøvevises** (`trialUse`) i I timen, Grupper, Forløb og Elever for alle klasser, mens intet gemmes. Fejler noget, kommer de gamle data tilbage. Delte grupper fra en kollega valideres med `validateShare`.

## 3. Klassehjælpers data (`DB`)

```
DB = {
  v, cur,                     // valgt klasse (indeks)
  classes: [Klasse],
  dash: { mods: [Modul], news, bbJul, bbKind, … },   // I timen
  bd: { hc, z },              // tavlens kontrast og tekststørrelse
  noise: { limit, sens, beep }, sound, tmPulse,   // tmPulse: gul puls de sidste 30 s af timeren
  fx: { snd, vol, mute, season, read, welcome, pick, confetti,      // ✨ (2.33, fxCfg i core.js; FX_DEF = alt fra)
        tmStyle, calm, calmVol, calmAuto,                           // 2.34: timerens stil og arbejdsro
        eggs, wkDay, sleighY, catDay, sumY },                       // 2.35–2.36: easter eggs (til/fra) og hvornår de sidst er vist
  ferie,                      // skolens ferieplan (uger)
  glosLang,                   // "en-GB" | "en-US" – stemmen til udtale af gloser (2.44)
  myskema: { lessons: [{ d (1–5), s, e ("HH:MM"), k ("6KL"), f (fag), t ("ABC/DEF"), r? }], me, blok: [{ k, w1, w2, t, f }], blokSY, map: { "6KL": klasse-id | "none" }, auto, at, staff: ["ABC", …], course: { "6KL|ENG": forløbs-id } },   // 📅 Mit skema (2.39); staff = alle initialer fra blokkalenderen (2.41, hjælper tekstgenkendelsen)
  lib: [{ id, lines: [rå linjer], src, at }],   // 🧱 klodser, læreren selv har gemt i biblioteket (2.54, libClean: højst 500)
  newsCache,                  // seneste nyheder (ingen elevdata)
  seenVer, since, guideDone, lastBackup, nagDay
}
Modul = { t: "timer"|"prog"|"speak"|"noise"|"bb"|"word"|"duk"|"grp"|…, w: 3–12, h?, x?, y?, off? }   // grp = 👥 Grupper i I timen (2.47)
```

### Klasse (`normalizeClass` i `core.js` sørger for, at alle felter findes)

| Felt | Indhold | Bruges af |
|---|---|---|
| `id`, `name` | | alle |
| `students` | `["Ada", "Bo", …]` – kun fornavne (evt. med forbogstav) | alle |
| `days` | `{ "YYYY-MM-DD": Dag }` | I timen, fravær, overblik |
| `groups` | `{ mode, val, roles, sets: [[navne]], round, hist, saved: [{name, sets, names, round}], showRoles, fromCourse, roleDays: { dato: { navn: { rolle: antal } } }, roleSeen }` | Grupper, Overblik pr. elev |
| `pairs` | `{ hist, cur: [[navne]], round, skipAbsent }` | Makkere |
| `avoid`, `together` | `[[a, b]]` – elever, der ikke må / skal være sammen i grupper (med fælles regler: også pladser) | Grupper |
| `ruleShare` | `true`, når reglerne er fælles med Pladser (2.37, standard fra) | Grupper ↔ Pladser |
| `ruleScope` | `{ "av|a|b" \| "tg|a|b": "grupper" \| "pladser" }` – hvor en regel gælder; mangler nøglen, gælder den begge steder. Kun de to værdier tages imod (`normalizeClass`) | Grupper ↔ Pladser |
| `ruleSnap` | `["av|a|b", …]` – de regler, Pladser havde sidst. Bruges til at flette: ny i Pladser → med i listen; væk fra Pladser → væk fra listen | Grupper ↔ Pladser |
| `groups.mx` | `{ sig, on }` – 🧩 matrixgrupper (2.55): `sig` = de stamgrupper (`groupsSig`), de blev valgt til, `on` = vis matrixgrupperne. Gælder ikke længere, når stamgrupperne ændres | Grupper |
| `groups.gpair` | `{ sig, pairs: [[gruppeindeks, …]] }` – 🤝 gruppe-makkere (2.56): grupperne to og to (tre ved ulige antal). Gælder kun de grupper, de blev lavet til (`sig`) | Grupper |
| `groups.histIn` | Nøglen (`setKey`) for de grupper, der sidst blev talt med i `groups.hist` (2.38). "Hvorfor disse grupper?" trækker dem fra, så det kan se, hvilke par der var nye | Grupper |
| `groups.pres` | `{ sig, done: [gruppenr.] }` – hvilke grupper har fremlagt (2.37). `sig` = grupperne; ændres de, starter en ny runde | Grupper |
| `courses` | `[Forløb]` | Forløb, Dagens program, vikarseddel |
| `holds` | `["Engelsk", …]` – fag/hold | Forløb, Fælles Mål |
| `templates` | skabeloner til Dagens program | I timen |
| `duk` | Ugens dukse: `{ n, order, start, over, assign, img, tasks, days, vikar, dayTasks, sub, subFrom }` | Dukse |
| `skema` | `{ kind, data }` – skemabillede | Skema |
| `spkFair` | fair trækning til/fra | Hvem tager ordet |
| `icon`, `color`, `welDay`, `aprDay`, `tonDay` | Klassens ikon (kun fra `CLS_ICONS`) og farve (kun `#rrggbb`), og dagen, hvor velkomstskærmen sidst blev vist (2.33) | ✨ |
| `qr` | `{ url, t }` – link og overskrift til QR-modulet (2.32, `js/qr.js`; kun http/https, højst 600 tegn) | QR-kode |
| `ppId` | den tilsvarende klasse i Pladsplanlæggeren | Pladser |
| `quizzes` | `[{ id, n, cid?, iid?, mix, qs: [{ q, a: [rigtigt svar, forkerte …], x? }] }]` – lærerens egne quizzer (2.42). `a` med ét svar = åbent spørgsmål. `cid`/`iid` = forløb/lektion, quizzen hører til. Renses af `quizzesClean` (højst 200 quizzer, 300 spørgsmål, 6 svar) | Quiz, Forløb |
| `quiz.src` | id på den valgte egne quiz ("" = indbyggede spørgsmål) – i klassens `quiz`-indstillinger | Quiz |
| `lister` | `[{ id, kind: "glos"\|"tl", n, cid?, iid?, rows: [[a, b]] }]` – gemte gloselister (ord, betydning) og tidslinjer (årstal som skrevet, begivenhed) (2.44). Renses af `listsClean` (højst 200 lister, 200 rækker) | Gloser, Tidslinje |
| `glosCur`, `tlCur` | `{ n, rows }` – det, der vises på tavlen nu (`curClean`) | Tavlen |
| `think` | `{ k: "venn"\|"t"\|"fud"\|"kwl"\|"fish"\|"map", q, f: [tekst pr. felt] }` – tænkeskemaet på tavlen (2.43). Renses af `thClean` (kendt skema, tekst ≤ 1000 tegn) | Tavlen |
| `wfLast` | `{ par: kilde, grp: kilde }` – den kilde til makkere/grupper, der sidst blev brugt ved et programpunkt (2.47) | Dagens program |
| `clRot` | 0–11: hvor langt "person 1, 2, 3 …" er roteret i CL-strukturer (2.40) | CL-strukturer |
| `events` | `[{ id, n, d: "YYYY-MM-DD", e?: slutdato }]` – klassens begivenheder til årshjulet (2.53). Renses af `eventsClean` (højst 60, navn ≤ 80 tegn, slutdato kun efter startdato). Slettes 30 dage efter, de er slut | Årshjul |
| `evHol` | `false` = ferierne fra ferieplanen tælles ikke med i årshjulet (mangler = med) | Årshjul |
| `fdig` | `{ b: [opgaver], m: [...], u: [...], at?: dato, src?: lektionens navn }` – "Når du er færdig" i tre niveauer (2.53). Renses af `fdClean` (højst 20 pr. niveau, 300 tegn) | Når du er færdig |

**Dag** = `{ program: [{ t, min (0–240; 0 = ingen tid), done?, d?: [underpunkter], wf?: { k: "solo"|"par"|"grp"|"none", n?: 2–6, src?: "cur"|"new"|"seat"|"course" }, quiz?: quiz-id }], src?: { cid, iid }, note?, noteHide?, spoke: [navne], spokeOld: [navne], absent: [navne], exits, vikar?, regroup?, … }`
`wf` (2.47) = arbejdsform ved punktet (`wfClean` renser; mangler den, foreslår `wfDetect` en ud fra teksten). `quiz` (2.47) = lektionens quiz (`progQuizLink`, kun punkter der nævner en quiz). `src` (2.47) = lektionen, programmet blev hentet fra (`courseToProgram`/`dayToProgram`). `note` = note om lektionen, når programmet ikke kom fra et forløb; `noteHide` = den gule note er lukket.
`regroup` (2.32) = de faste grupper som tekst (`groupsSig`), når "Genfordel fraværende" er slået til den dag. Fordelingen beregnes hver gang (`regroupCalc`): en elev, der står alene, kommer i den gruppe med færrest til stede (mindst 2), som ikke bryder "må ikke være sammen". Ændres grupperne, gælder den ikke længere. De faste grupper ændres aldrig. Vises i Grupper og på tavlen (`groupsShown`).
`day()` returnerer altid det samme objekt og udfylder manglende lister.
`d` (2.37.2): underpunkter fra Forløb. `progGroups` (forloeb.js) lægger linjer, der er rykket mere ind end dagens øverste niveau (fx "- …" under "1. …"), under punktet over dem; "Titel (10 min): tekst" bliver punktet "Titel" med 10 min og teksten som første underpunkt. `dayEntries` giver også `raw` (linjerne med "1."/"- ").

**Forløb** = `{ id, title, color, hold, fag, year?, start, end, items: [Punkt], groups?: { sets, round, lastItem }, fm, about, matLinks, source, … }`
**Punkt** = `{ id, w (uge), y, day?, t (tekst), steps, hw, mat, msg, glos: ["ord = betydning"] (2.44, altid en liste), fm: [kompetenceområder], think?: { k, q, f } (2.43), cl?: { s, q, steps: [[tekst, min]], who, cards } }` – `cl` = en CL-struktur gemt på lektionen (2.40)

### Oprydning (`privacyCleanup` i `js/privatliv.js`)
- Fravær og vikarbeskeder: slettes efter 14 dage.
- `spoke`, dagens program, dukse-vikarer og grupperoller (`roleDays`): slettes efter 60 dage.
- `groups.hist` og `pairs.hist` (hvem har været sammen): slettes ved "Afslut skoleåret".
- "Afslut skoleåret": al historik for en klasse.
- "Slet alle mine data": localStorage-nøglerne ovenfor + IndexedDB-databasen.

### Når elever fjernes eller omdøbes (`studentsChanged` i `core.js`)
Navnet rettes eller fjernes i: `groups.sets`, `groups.saved[].sets`, `courses[].groups.sets`, `pairs.cur`, `avoid`, `together`, `days[].absent`, `duk.order/assign/days/vikar`. Historik (`spoke`, rolletællinger) bliver, til den ryddes op. Pladser får den nye elevliste via `ppPush`.

## 4. Pladsplanlæggerens data (`pp`)

```
{ version: 2, cur, classes: [ { id, className, students, rooms: [{ name, layout, plan }], room,
    layout, plan: { weeks: [{ y, w, seats: { pladsnr: navn }, layout, same? }] },
    weeks: { startW, startY, endW, endY, hol, change }, rules: { together, avoid, place, tags, nbWeeks, … } } ] }
```
Lodrette borde i gitteret (2.45.1): samme længde pr. plads som vandrette borde (0,7 m, ikke rækkens 1,3 m); bordet flugter med de vandrette borde i samme række (`rowBand`): bunden i sidste række, ellers toppen i første række, ellers midt i rækkerne. Kun tegningen ændres – sidekammerater, tæt på og regler følger stadig gitteret.
Lokalets nummerering (2.45): `numberFrom` ("left"/"right"), `numberStart` ("back" = nr. 1 længst fra tavlen; mangler = ved tavlen) og `order` = lærerens egen rækkefølge som plads-id'er (`"række,kolonne"` i gitteret, `"bord:plads"` ved frie borde; `applyOrder` i `layoutSeats`/`geoFree` – pladser, der ikke står i listen, får numrene bagefter). Ændres nummereringen (`renumber`), får planens uger i samme fysiske lokale (`physSig`) og "fast plads"-reglerne de nye numre, så eleverne bliver siddende. Dialogen `#numDlg` (🔢 Numre i Lokale).
`plan.weeks[].same` = uge-nummeret, hvor pladserne blev lavet ("Nye pladser kun i uge …").

## 5. Afhængigheder mellem delene

```
index.html  ── scripts i denne rækkefølge (vigtig):
  config.js → fejllog.js → tavle-pre.js → tema.js → core.js → lager.js → idblager.js → validering.js → krypto.js → …
  … → timen.js → moduler.js → qrkode-lib.js → qr.js → laekkert.js → paaskeaeg.js → dukse.js → grupper.js → historik.js → forloeb.js → … → quiz.js → samspil.js → skema.js → cl.js → tavlevindue.js → opstart.js → start.js
```

- **Pladser** kører i en lukket `<iframe srcdoc sandbox="allow-scripts allow-downloads allow-modals">` (kun scripts, download af billede/filer og udskrift – ingen nye vinduer) (uden `allow-same-origin`, `js/pladser.js`) med den indbyggede Pladsplanlægger (`vendor/pladsplan.html`, gzip+base64 i filen). Iframen har en ukendt oprindelse ("null"): den kan ikke nå Klassehjælpers vindue, data eller browserens lager, og Klassehjælper kan ikke række ind i den. Iframen arver Klassehjælpers CSP.
  - **Start:** startdata ligger som `<script type="application/json" id="khBoot">` i iframen: `{ db, noLocal: true, tok, prefs, dark }`. `tok` er en tilfældig nøgle pr. start.
  - **Kald fra Klassehjælper** (`ppRpc` → `PPX`): `postMessage({ ch: "kh-pp", tok, id, m, a })`. Planlæggeren svarer kun på beskeder fra vinduet ovenover med den rigtige nøgle og kun for metoderne i `PP_ALLOW` (`setAbsent, setDark, setGroups, current, ensure, select, students, planSvg, seats, dump, setSchoolHolidays, rules, setStudents, rename, generate`, og fra 2.37 `weekPlan, tableGroups, neighborPairs, setPairRules`). Svar: `{ id, r }` eller `{ id, err }`.
  - **Hændelser fra planlæggeren** (`khPost`): `ready` og `change` (`{ dump, cur }` – Klassehjælper gemmer `dump` som `ppCache` og retter elevliste og navn), `editGroups`, `exportRules`, `pref` (kun `pp_q3d`, `pp_anim`, `pp_big3d`) og `err` (fejltekst til fejlloggen, 2.32). Klassehjælper tager kun imod fra sin egen iframe (`e.source`) med den rigtige nøgle og tjekker indholdet (elevlister er tekst, regler er navnepar, størrelser er begrænsede).
  - **Pladsplanens tegning** (`planSvg`) renses i Klassehjælper (`ppSafeSvg`): kun tegne-elementer, ingen scripts, `on…`-attributter eller links ud af tegningen.
  - **Lager:** Klassehjælper gemmer altid Pladsers data – i databasen, i filen eller (uden database) i localStorage `pladsplan_web`. Planlæggeren har intet lager selv i Klassehjælper; den fælles fil (deling) er slået fra dér.
- **Tavlevinduet** (`js/tavlevindue.js`): `#board` flyttes ind i et `about:blank`-vindue. `$()` og `qa()` leder i begge vinduer. Lyttere på `document`, der er noteret af `tavle-pre.js`, sættes også på vinduet.
- **PDF** (`js/parse.js`): pdf.js ligger gzip-pakket i filen. Byggescriptet laver `export{…}` om til et globalt objekt, og pdf.js indsættes som et script, hvis sha256 er godkendt i CSP'en.
- **CSP** (`build.mjs`): `script-src` har `'wasm-unsafe-eval'` (2.41) og består af sha256 for hvert script i filen, i Pladsplanlæggeren og i pdf.js. Hashes for Klassehjælpers egne moduler regnes ud ved hver bygning; de øvrige (Pladser-iframen, scriptet Klassehjælper sætter ind i Pladser, pdf.js og tekstgenkendelsen) står i `build.json` → `hashSeq` og opdateres af `pp-pack.mjs`, når Pladsplanlæggeren ændres. Byggescriptet stopper, hvis et modul mangler i CSP'en, en pladsholder ikke er udfyldt, eller der er inline-kode i HTML. Iframens scripts ligger pakket og kan ikke ses i den samlede fil, men iframen arver CSP'en – derfor skal de med. Der er ingen `'unsafe-inline'` og intet `blob:`. Inline-kode i HTML (`onclick="…"`) får byggescriptet til at stoppe.
- **Netværk** (`connect-src`): GitHub (version og nyheder via grenen `nyheder`), Open-Meteo (vejr), docs.google.com (offentligt forløbslink). `img-src`: thlang.dk (skemabilleder). Intet af det sender elevdata.

## 5a. Tilgængelighed og visning (2.31)
- **Faner:** `#tabs` får `role="tablist"`, knapperne `role="tab"` med `aria-selected`/`aria-controls`, og sektionerne `role="tabpanel"` (sættes af `tabsA11y` i `core.js`, så HTML og udseende er uændret). Kun den valgte fane kan nås med Tab; piletaster, Home og End skifter fane (skjulte faner springes over).
- **Kontrast:** `--muted` i lyst tema er `#6b6580` (mindst 4,7:1 på alle baggrunde, før 3,2:1). Mørkt tema var allerede over 5:1.
- **Reducér bevægelse:** `@media (prefers-reduced-motion: reduce)` sidst i `theme.css` og i Pladsplanlæggerens CSS. Pladsers 3D-/2D-animation (`pp_anim`) starter slået fra, hvis man ikke selv har valgt.
- **Ingen `backdrop-filter`** bag dialoger og trækningen (tung på svage computere) – baggrunden er lidt mørkere i stedet.
- **Vågen skærm:** `bdKeepAwake` (`timen.js`) beder om Screen Wake Lock, når tavlen eller tavlevinduet er åbent, henter den igen, når vinduet vises, og slipper den ved lukning.
- **Støjmåleren:** `role="group"` med `aria-label` ("Støjmåler: …"); tegningen er `aria-hidden`.
- Markering af tekst er kun slået fra under træk (I timen) og i Lokale-gitteret, hvor man maler felter (der står ingen navne).

## 5b. Fejllog, QR-kode og touch (2.32)
- **Fejllog** (`js/fejllog.js`, indlæses lige efter `config.js`): `window` `error` og `unhandledrejection` → `khLog`. Fejl i Pladser sendes over broen som hændelsen `err` (kun tekst, begrænset længde). Én besked pr. gang appen er åben. Vises, kopieres og ryddes under ⚙️ → 🐞 Fejllog.
- **QR-kode:** `js/qrkode-lib.js` er qrcode-generator 2.0.4 (MIT, Kazuhiko Arase), uændret. `qrSvg` tegner koden som SVG (fejlretning M, UTF-8, stille zone på 4).
- **Touch:** `@media (hover: none), (pointer: coarse)` viser modulernes håndtag svagt hele tiden. Fanerne på telefonen får en blød kant (`more-l`/`more-r`), hvor der er flere faner.

## 5c. Lyd, udseende og sjov (2.33, `js/laekkert.js`)
- `tone()` (core.js) ganger med `fx.vol` og tier ved `fx.mute` (Stille time) – gælder alle lyde. `CHIMES` er timerens fire lyde.
- Tavlen: `fxBoard()` (kaldes fra `renderBoard`) sætter `#board.readable` og en årstidskant `.bd-season` (automatisk efter måned eller valgt). `fxWelcome()` viser velkomstskærmen i tavlens dokument før kl. 12, én gang pr. klasse pr. dag (`cls().welDay`), med vejret kun hvis det allerede er hentet.
- Trækning: `spkPick` kalder `spkCard`/`spkWheel` eller trækker med det samme (`fx.pick`). `confetti()` ved timerens slutning og nye grupper. Med "reducér bevægelse" springes hjul, kort og konfetti over.

- **Timerens stil (2.34):** `TM_ART` i `timen.js` (timeglas, raket, lys) tegner en SVG i stedet for ringen; `timerPaint` kalder stilens `paint(t, p, run)` med andelen af tiden tilbage. Unikke `clipPath`-id'er (`TM_ARTN`), når timeren vises flere steder.
- **Arbejdsro (2.34):** modulet `calm` i `laekkert.js`. Regn (pink støj + dråber), bølger (brun støj med langsomme dønninger) og brun støj bages ind i en stereo-buffer, der spiller i ring (`loopEnd` før en blød overgang – ingen klik) – så lyden ikke afhænger af timere og ikke går i stå i et skjult vindue. Egen lydstyrke (`fx.calmVol`), Stille time tier, og `calmAuto` starter/stopper lyden med en nedtælling.

## 5d. Easter eggs (2.35, `js/paaskeaeg.js`)
Kan slås fra med `fx.eggs`. Ingen hurtige blink; "reducér bevægelse" springer animationerne over.
- Konami-koden på tavlen → `#board.egg-arcade` i 20 s. 7 klik på `.logo-mark` → skoleting drysser ned (`eggRain`). 5 klik på `#btnWhatsNew`/`.wn-h` → rulletekster (`eggCredits`, ingen navne på personer eller AI).
- Lykkehjulet: 1/500 et ekstra felt "🦄 Læreren!", som hjulet lander på først (`spkWheel`, `window.__eggForce` i test).
- Støjmåleren under 20 % af grænsen i 60 s → "knappenål" (højst hvert 10. minut). Timeren på 3:14 → "π-tid! 🥧".
- Fredag efter kl. 13, når tavlen lukkes → "God weekend!" (én gang om dagen, `fx.wkDay`). 1. april → navnene på tavlen bagfra i 5 s (én gang pr. klasse, `aprDay`). Sidste hverdag før juleferien (fra ferieplanen) → kane over tavlen (én gang om året, `fx.sleighY`).

- 2.36: klassen omdøbes til noget med "Hogwarts" → husfarver på knapperne i 6 s og "10 point til …!". Fredag den 13. → en kat går over tavlen (`fx.catDay`). Fastelavn (fredag før til mandag efter fastelavnssøndag = påskedag − 49 dage, `easterSunday`) → en tønde på tavlen, der slås i stykker efter 5–8 klik (`cls().tonDay`). Sidste hverdag før sommerferien (fra ferieplanen) → `#board.egg-summer` (solbriller på timeren) og "God sommer!" én gang om året (`fx.sumY`).

## 5e. Samspil mellem delene (2.37, `js/samspil.js` + `js/grupper.js`)

- **Fælles regler:** `rulesPush` sender reglerne, der ikke er "kun grupper", til Pladser med `setPairRules` (Pladser beholder skal/bør og afstand for par, der findes i forvejen; nye par får "ikke ved siden af"). `rulesPull` kører efter hver `change` fra Pladser og ved `ppSync`. Grupper og makkere bruger `grpAvoid()`/`grpTogether()` (uden "kun pladser").
- **Pladsplanen → Grupper/Makkere:** `tableGroups(id)` giver denne uges borde, `neighborPairs(id)` sidemakkerne (`G.side`). Klassehjælper tager kun navne, der er i klassen (`ppNameSets`). Elever uden bordmakker kommer i den mindste gruppe / sættes sammen to og to.
- **Programmet styrer timen:** ▶ på tavlen (`progPlay`) starter timeren og sætter `TM.prog = { k, i, t }`. `progScene(tekst)` vælger tavlens moduler (gruppe → `grp`, læs/stille → `calm` (+ `noise` ved "stille"), quiz → `quiz`, fremlæg → `grp`/`speak`). Når tiden er gået, krydser `progTimerDone` punktet af. `timerSet` sletter koblingen. Nyt tavlemodul `WIDGETS.grp`.
- **QR fra forløb:** 🔳 ved links (`data-qrshow`) sætter `cls().qr` (gennem `qrUrl`, kun http/https) og åbner tavlen med QR-koden.
- **Elevkort** (`studentCard`): fravær, plads (`weekPlan` via `PPX.weekSeats`), gruppe, makker, duks (`dukToday`) og antal gange trukket i dag. Intet gemmes ekstra.
- **Søg** (`searchIndex`/`searchModal`): elever, forløb, lektioner, program (seneste 120 dage), gemte grupper, moduler og faner – kun i hukommelsen. Ctrl+F igen (eller på tavlen) giver browserens egen søgning.
- **Fravær fra tavlen:** navne på tavlen har `data-tvn`; et tryk viser et lille valg, der bruger `toggleAbsent` (alt tegnes igen, Pladser får besked). `absentChanged` tegner nu også tavlevinduet igen.

## 5f. Gruppehistorik og forklaring (2.38, `js/historik.js`)
- **Historik** (`histModal('g'|'p')`): skema elev × elev fra `groups.hist` eller `pairs.hist` (farvetrin 0, 1, 2, 3+), fremhævning af én elev (oftest/aldrig) og listen over par, der aldrig har været sammen. Intet nyt gemmes; historikken slettes som før ved "Afslut skoleåret".
- **Hvorfor disse grupper?** (`groupsExplain`/`groupsExplainModal`): størrelse og hvor den kommer fra (valg i Grupper eller forløbets faste grupper), nye og gentagne par (de nuværende grupper trækkes fra via `groups.histIn`), "må ikke"/"skal være sammen" (`grpAvoid`/`grpTogether`), fravær og genfordeling. Kun i en dialog – ikke på tavlen og uden røde markeringer.
- **Indsat tekst** (`textBlocks` i parse.js): "- …" under "1. …" (eller rykket ind under et punkt) lægges i samme blok som "\n- …", og `addText` gemmer det som ét punkt med underpunkter.

## 5g. Mit skema (2.39, `js/skema.js`)
- **Data:** `DB.myskema` (ikke pr. klasse). Klassernes skemaer som linjer (`skemaParse`: `Dag | start–slut | klasse | fag | initialer | lokale`, også tabulator/semikolon/mellemrum; 9.A/9.B → 9KL; samme time to gange fjernes). Blokkalenderen læses fra skolens Excel (`blokFromFile` → `readFileBlocks`; fanen "Blok" foretrækkes; rækken "Ugenr." + én række initialer og én række fag pr. klasse). `blokSY` = skoleåret, filen blev læst i; den bruges kun i det skoleår.
- **Mine timer** (`skemaDay(d)`): timer med lærerens initialer + `BLOK`-timer i de uger, hvor blokkalenderen har læreren på klassen (faget fra blokkalenderen). Ingen timer i ferier (`holNow`). Uden initialer er alle timerne lærerens.
- **Nu/Næste** (`#skemaNow` i I timen, `skemaStrip`). **Skift klasse** (`skemaTick` hvert 30. sek. og når vinduet vises): fra 5 min før en time, til klassen i `map` (ellers gættet ud fra tallet i klassens navn). Skifter ikke, når timeren kører, tavlen/tavlevinduet er åbent, en dialog er åben eller der skrives i et felt – så vises `#skemaBanner` med "Skift". Lærerens eget skift (`switchClass` → `skemaOnManualSwitch`) eller "Fortryd" respekteres resten af timen.
- **Dagens program → "Hent fra mit skema"** (`skemaToProgram`): klassens timer den dag med tid + forløbets indhold for faget (`SK_SUBJ`: ENG → "engelsk" i holdets/forløbets navn osv.). **Vikarsedlen** viser dagens timer i klassen.
- **Sikkerhed:** `mySkema()` smider timer og blokperioder væk, der ikke har den form, Klassehjælper selv laver (tider `HH:MM`, klasse `\d+KL`, korte tekster). `VDB.myskema` validerer typerne i sikkerhedskopier.
- Den rigtige blokkalender og skolens skemaer (kollegers initialer) kommer aldrig på GitHub; testene bruger `test/fixtures/blokkalender_demo.xlsx` med opdigtede initialer (laves af `lav_fixtures.py`).

## 5h. CL-strukturer (2.40, `js/cl.js`)
- `CL_STRUCTS`: Møde på midten (`mpm`), Ordet rundt (`or`, tur), Tænk-par-del (`tpd`), Mix-par-del (`mix`, runder, nye makkere), Quiz og byt (`qob`, runder, kort), Par på tid (`ppt`, tur). Trin = `[tekst, minutter]`; "{n}" i et trin udfoldes til én tur pr. person i den største gruppe (`clExpand`).
- **Hvem:** klassens grupper (`groupsShown`), forløbets faste grupper, makkere, sidemakkere fra pladsplanen (`PPX.neighborPairs`) eller nye grupper (`makeGroups`). Fraværende tages ud. `clPersons` roterer rækkefølgen med `cls().clRot`.
- **Kørsel:** `CL` (kun i hukommelsen). `clStep` stiller timeren (`TM.cl = true`); når timeren når 0, kalder `timerPaint` `clTimerDone`, som går til næste trin (og næste runde i Mix-par-del/Quiz og byt). `timerSet` sletter koblingen. Tavlemodulet `WIDGETS.cl` viser navn, opgave, trin, kommende trin, grupper med personnumre (den, der taler, er fremhævet) eller makkerpar, og ◀ / Pause / +1 min / Næste ▶ / Afslut.
- **Start:** dialogen `clModal` (Dagens program ⋯, Grupper ⋯, tavlemodulet), 🤝-knappen på en lektion, der nævner en struktur (`clDetect`; struktur + opgave fra linjen; kan gemmes som `it.cl`), og ▶ ved et programpunkt, der nævner en struktur (`progPlay`). Quiz og byt: kort som `spørgsmål = svar` kan udskrives.

## 5i. Skema fra billeder (2.41, `js/ocr.js`)
- **Filer:** tekstgenkendelsen (tesseract.js-core 7.0.0, wasm indbygget, `vendor/ocr/tesseract-core.js`, 3,9 MB) og dansk sprogdata (`dan.traineddata.gz`, 1,8 MB) ligger på GitHub Pages under `klassehjaelper/ocr/` (`publish.sh` kopierer dem). De er **ikke** i HTML-filen. Første gang hentes de (`ocrFetch`) og gemmes i IndexedDB `klassehjaelper_ocr` (kun disse filer, ingen elevdata); derefter virker det uden net. `window.KH_OCR_BASE` kan pege et andet sted hen.
- **Sikkerhed:** sha256 af `tesseract-core.js` bygges ind (`__OCR_SHA256__` i `build.mjs`) og står også i CSP'en (kilde "tekstgenkendelse (hentes fra GitHub)"). En ændret fil afvises og slettes fra lageret. CSP'en har `'wasm-unsafe-eval'` (kræves for WebAssembly; tillader ikke `eval`). Billederne forlader aldrig computeren.
- **Gang:** `ocrPrepare` (gråtoner, Lanczos-forstørrelse 3× under 1600 px ellers 2×, autokontrast) → hele billedet (PSM 11) → `ocrGrid` (ugedage → kolonner, tider i venstre side, klasse fra overskriften) → tiderne læses igen pr. række kun med tal (PSM 7) og urimelige tider rettes → hver celle (PSM 6, kun store bogstaver og `/`) → `ocrCell` + `ocrInitials` (deler initialerne op efter kendte initialer: blokkalenderens `staff`, initialer i teksten og mine egne). Usikker = lav sikkerhed, svær opdeling eller manglende initialer.
- **I dialogen:** `skemaOcrFiles` (flere billeder, Ctrl+V), `skemaMergeClass` erstatter én klasses linjer, `skDraft.unsure` markerer ⚠ i forhåndsvisningen og i listen "Tjek disse timer". Fejl ved net/forkert fil vises i dialogen og skrives ikke i fejlloggen (`e.known`).

## 5j. Quizbygger (2.42, `js/quizbyg.js`)
- **Format** (`quizParse`): `Spørgsmål = rigtigt | forkert | forkert` (også `;`), `Spørgsmål = svar` (åbent), eller spørgsmålet på én linje med `* rigtigt` og `- forkert` under; `> tekst` = forklaring; `#` = kommentar; nummerering (`1.`) fjernes; links er ikke spørgsmål. Linjer uden rigtigt svar vises som fejl. `quizText` laver teksten igen.
- **Dialog** `quizBuilder({id} | {n, cid, iid, text})`: navn, forløb, tekst, optælling (kun info-linjen tegnes om, så markøren bliver), bland rækkefølgen, Gem / Gem og spil på tavlen / Udskriv (`quizPrint`: elevark med A–D eller skrivelinje + facit på ny side) / Slet. "Hent fra forløbet" (`quizFromCourse`): linjer med `=` fra lektionerne ("Gloser:"/"Quiz:" foran fjernes).
- **Spil** (quiz.js): `quizCfg().src` vælger quizzen (`quizUse`). `QZ.my = { id, n, order, i }`; svarmuligheder blandes; åbent spørgsmål viser "?" og svaret ved "Vis svaret". Med hold i tur afgør læreren åbne svar med ✓/✗ (`data-qzopen`). Efter sidste spørgsmål: slutskærm med vinder og "Start forfra" (nulstiller point). Indstillinger for klassetrin/sværhed/type skjules for egne quizzer; hold kan altid vælges.
- **Forløb:** 🧠 Quiz ved en lektion med mindst to `=`-linjer (eller en tilknyttet quiz, ✓) – `itemQuizBtn`/`itemQuiz`.

## 5k. Tavlens værktøjer (2.43, `js/tavlevaerk.js`)
- **Lag:** `.bd-layer` lægges i `#board` (følger med til tavlevinduet) under `.bd-top` (højden måles med ResizeObserver). Indhold: `.bd-cover` (gardin), `.bd-spot` (lyskegle), `canvas.bd-ink` (tegning) og `.bd-tbar` (værktøjslinjen nederst). Knapper i `.bd-tools`: `#bdInk`, `#bdSpot`, `#bdCover`. Tilstand i `BT` (kun i hukommelsen).
- **✏️ Tegn:** streger gemmes som punkter i forhold til lagets størrelse (0–1), så de tegnes rigtigt igen ved ny størrelse. Farve "auto" = tavlens `--ink` (lys i mørkt tema, mørk ved projektor-kontrast). Viskelæder = `destination-out`. `bdToolsSync()` (kaldes sidst i `renderBoard`) sletter tegningen, når tavlen viser noget andet (`bdShow` ændres); `bdToolsOff()` (i `closeBoard`) slukker alt.
- **🔦 Lyskegle:** `radial-gradient` på `.bd-spot` (pointer-events: none, så tavlen kan bruges); følger `pointermove` på `#board`; musehjul/−/+ ændrer størrelsen. **🪟 Afdæk:** `.bd-cover` fra `BT.cy` og ned; ↓/↑ og ▼/▲ går til næste/forrige linje (`coverStops`: bunden af tekstlinjer, felter, spørgsmål, punkter …; ingen linjer → 10 %); håndtaget kan trækkes.
- **Genveje** (capture-lytter, før tavlens egne): D (tegn), L (lyskegle), G (gardin/afdæk – ikke A, som bruges af Konami-koden), ↓/↑ i afdæk, Ctrl+Z, Esc slukker værktøjet før tavlen lukkes. Ikke når man skriver i et felt.
- **🖼️ Billede/tekst** (`WIDGETS.show`, `SHOW`): billede (fil eller Ctrl+V, som data-URL) eller tekst (dialog eller Ctrl+V) – kun i hukommelsen.
- **🧩 Tænkeskema** (`WIDGETS.think`, `TH_T`): felter med `contenteditable` (`data-thf`, `data-thq`); `input` gemmer i `cls().think` uden at tegne om (fokus bevares). Elevark (`thPrint`), gem på lektion (`thSaveModal` → `it.think`), knap ved lektionen (`itemThinkBtn`: gemt skema ✓ eller en lektion, der nævner fx "Venn-diagram").
- **Dialoger i fuld skærm:** `openModal` lægger `#modal` ind i `#board`, når tavlen er i fuld skærm (ellers kan den ikke ses); `closeModal` flytter den tilbage.

## 5l. Gloser, udtale og tidslinje (2.44, `js/fag.js`)
- **Gloser i forløb:** nyt felt `glos` på punkterne (i `FIELD_KEYS`, `FIELDS` og `VITEM`). Indlæsning: kolonnen "Gloser" (også Vocabulary, Ordliste …, `KEYS.glos`) og etiketten "Gloser:" i en celle (`LABELS.glos`); flere ord i én celle deles ved `;` og `,` før et nyt `=`. Skabelonen (`Skabelon_forloebsplan.docx`) har fået kolonnen "Gloser" efter dagene og en linje i vejledningen; den gamle skabelon læses som før.
- **Lister:** `lsParse(kind, tekst)` (glos: `ord = betydning` eller tabulator; tl: `årstal = / : / – begivenhed`, `ca.`, `f.Kr.` → negativt år via `yearVal`), `lsFromItem` (glos-feltet + linjer med `=` i aktiviteter/noter; tl: linjer med årstal), dialogen `listBuilder(kind)` (gem, hent fra forløbet, vis på tavlen, lav quiz af gloserne → `quizBuilder`).
- **🔤 Ordkort** (`WIDGETS.glos`, `GL` i hukommelsen): ét kort ad gangen, Vis betydning, ◀ ▶, bland, dansk/engelsk først. Taster på tavlen: ← → V U. **🔊 Udtale** (`glSpeak`): `speechSynthesis` med en engelsk stemme (`DB.glosLang`; lokal stemme foretrækkes – ingen net); ingen engelsk stemme → besked, aldrig dansk oplæsning.
- **📅 Tidslinje** (`WIDGETS.tl`, `TL`): kortene blandes (aldrig rigtig rækkefølge fra start), trækkes på plads med mus/pen/finger (pointer events, `touch-action: none`) eller flyttes med ← → på et kort med fokus. Tjek: grøn = rigtigt (samme år tæller som rigtigt), grå = forkert – ingen rød. Årstal, Bland, Facit.
- **Forløb:** knapperne 🔤 Gloser (n) og 📅 Tidslinje (n) ved lektionerne (`itemFagBtns`/`itemFag`).

## 5m. Planlægning og kolleger (2.44, `js/deling.js`)
- **📆 Årsoverblik** (`yearOverview`): uge 32–26, én række pr. hold (+ "Uden hold"), forløb som bjælker ud fra `courseWeeks`; overlappende forløb i hver sin bane; hele ferieuger skraveret (`holWeek`), denne uge markeret; forløb uden uger nævnes. Klik åbner forløbet; kan udskrives.
- **📤 Del forløb** (`shareExport`): fil `.kh-forloeb` = `{ klassehjaelper_forloeb: 1, app, at, course, quizzes, lister }`. Uden `groups`/`hold` (holdets navn som `holdName`); elevnavne i teksten skiftes til "(elev)" (`shareScrub`, hele ord). Med forløbets quizzer og lister (`cid`). **📥 Åbn delt forløb** (`#shFile` → `shareImportFile`): `safeParse` + `vCheck(VCOURSE)`, vælg hold (gættes ud fra navnet), nye id'er (quiz/liste-`iid` peger på de nye lektioner), "(delt)" ved samme navn, `source.name = "Delt forløb"`.
- **📝 Gem som Word** (`docxBuild` → `zipStore`, uden komprimering, CRC32): liggende A4 med titel, "Fag/Klasse/Periode", "Mål – eleverne kan:" (punkter), Fælles Mål, Materialer, tabellen Uge · Tema · Titel · [Fælles Mål] · ugedagene (kolonnenavn = hyppigste udgave, fx "Mandag (dobbelt-lektion)") · [Aktiviteter] · [Mål] · [Gloser] · Lektier · Materialer · [Noter] · Besked, og initialer i sidehovedet. "1. "/"- " skrives som tekst; indrykkede punkter som Word-punkter på niveau 2 (egen liste pr. løb). Links skrives som "(url)" lige efter navnet, hvor navnet står – ellers i Materialer. Testet: skabelon-planer læses ind igen uden tab (kun link-rækkefølgen kan skifte).
- **🪧 Bordkort** (`bordkortModal`, knap over Pladser): navne fra `PPX.weekSeats` (kun klassens navne, i pladsnummer-orden) eller alle elever; kun navn eller navn + plads; spring dagens fraværende over. Fire kort pr. A4 liggende, hvert navn to gange (det øverste vendt), til at folde.

## 5n. Grupper på tavlen (2.44.1)
- `groupCards(…, big)` sætter `--nl` (længste navn i tegn) og klassen `dense` (> 10 grupper). Kortene er CSS-containere (`container-type: inline-size`): navnets skrift = min(normal størrelse, kortets bredde ÷ (`--nl` × 0,6)), overskriften højst 12,5 % af bredden og på én linje (ellers "…", hele navnet i `title`). I kort under 320 px kommer rollerne på en linje under navnet, og der regnes med det i højden (`lf` = 1,7).

## 5o. I timen som kontrolcenter (2.47, `js/samspil.js`, `js/lektion.js`, `js/grupper.js`)
- **Arbejdsform** (`WF_K`, `WF_SRC`, `wfDetect`, `wfClean`, `wfOf`, `wfChip`/`wfMenu` i timen.js): chippen ved punktet viser lærerens valg (fuld kant), et forslag fra teksten (stiplet) eller er tom (vises kun ved musen over). `progPlay` → `wfSets(w)`: par = nye (`makePairs` af de fremmødte, gemmes i `pairs.cur` + historik), klassens makkere eller sidemakkere fra pladsplanen (`PPX.neighborPairs`); grupper = klassens grupper, nye (`makeGroups` af de fremmødte i grupper på n – fraværende kommer ikke med (fra 2.52); `groupsCommit` → historik), borde fra pladsplanen (`PPX.tableGroups`) eller forløbets faste grupper (`wfCourse`: lektionen i `day().src`, ellers et forløb med grupper i ugen). Uden pladsplan/forløb: nye grupper og en besked. Tavlen: timer, grupper, program (+ evt. arbejdsro).
- **`progGrp`** (kun i hukommelsen, gælder resten af dagen): punktets grupper/makkere. `groupsNow(d, plain)` (grupper.js) = `progGrp` → forløbets faste grupper i ugen → klassens grupper (`groupsShown`); `plain` (vikarsedlen) springer `progGrp` og genfordeling over.
- **Quiz og brain break** (`BB_RX`, `progBorrow`, `progBack`): ▶ ved et punkt med `quiz` (findes quizzen) → `quizUse(id)` og tavlen [timer], quiz; ▶ ved "brain break"/"bevægelse"/"pause" → `bbPick` og timer med brain breakens `min`. `renderBoard` viser `[data-bdback]` "↩ Tilbage til aktiviteten"; den (eller timerens slut ved brain break, `progTimerDone`) krydser punktet af og giver tavlen dens visning fra før. ➕ Brain break i programmets ⋯ sætter et punkt ind efter det, der er i gang.
- **👥 Grupper i I timen** (`MOD_INFO.grp`, `renderGrpMod`, `grpMiniHtml`): små kort (navne + rollernes ikoner), 📺 På tavlen (`showGroupBoard`), ✏️ Ret (Grupper, eller forløbet for forløbets grupper). På tavlen ved siden af andre moduler bruges de samme kompakte kort (`gmini big`, uden roller); alene på tavlen som før (`groupCards`).
- **Dagens lektion fra skemaet** (`skCoursesFor`, `skLessonFor`, `skLessonHtml`, `lessonOpen`): "Nu: …" får "📚 forløb, uge, dag" (klik → Forløb ved lektionen, markeret `it-hl`; skifter klasse om nødvendigt), ▾ ved flere forløb (valget i `myskema.course`, bruges også af `skCourseFor`/"Hent fra mit skema") og "📋 Hent lektionen", når dagens program er tomt.
- **Noter efter lektionen** (`lessonNoteOffer`, `lessonNoteModal`, `lessonLastNote`, `lessonNoteBox`): når dagens sidste punkt krydses af (klik eller timerens slut), tilbyder en besked "📝 Skriv en note til lektionen". Noten gemmes som `"📝 d/m: tekst"` i lektionens `notes` (ellers `day().note`). "➡ Tag med til næste gang" lægger de afkrydsede, ikke-nåede punkter som aktiviteter i næste lektion (`lessonOrder`: uge, så rækkefølge). Den gule boks øverst i programmet viser den seneste note fra samme lektion (en anden dag) eller den forrige lektion; ✕ sætter `noteHide`.
- Tests: `tarbejdsform`, `tprogstart`, `tlektion`, `tgrptimen`.

## 5p. Ensartet brugerflade (2.48, `js/core.js`)
- Én emoji pr. begreb (⏳ timer, 📋 program, 🧠 quiz, 🔤 gloser, 🕰️ tidslinje, 🗓️ skema, 📆 årsoverblik, 📅 uger …). Skema-tekster bruger 🗓️, tidslinjen 🕰️, "Hent sidste program" 🕘. (Listen `EMO` blev aldrig brugt i koden og er fjernet i 2.52; den står som kommentar i `core.js`.)
- `menuHtml(items, {cls, title, size})`: den fælles ⋯-menu (`details.menu` + `.menu-pop`; lukker ved klik udenfor og Esc som før). Bruges af lektionens ⋯ i Forløb (`itemMore`: grupper, CL, quiz, tænkeskema, gloser, tidslinje); ved lektionen ses kun 📋 Til … og ✏️ Redigér.
- `modalFootFix(card)` (`modalFoot` blev aldrig brugt og er fjernet i 2.52): dialogens nederste knaprække (direkte under kortet, kun knapper) får klassen `mfoot` og orden Slet (`mf-del`, venstre) · øvrige · Annullér/Luk · primær; højst én primær knap (de andre bliver `soft`); tomme mellemrum fjernes. Køres i `openModal` og igen via en MutationObserver, når dialogen tegnes om.
- CSS: `@media (pointer: coarse)` giver ikonknapper, chips, tid og arbejdsform mindst 40 × 40 px; `@media (max-width: 560px)` lader programpunktets tekst få hele linjen. Uge-chippen for denne uge har mørk tekst i mørkt tema (kontrast); tidligere uger er nedtonede med farve i stedet for gennemsigtighed.
- Test: `tui` (byggeklodser, dialogbunde i 7 dialoger, Esc/klik udenfor, emojier, lektionens ⋯, axe i lyst og mørkt tema, trykflader på tablet og telefon). 

## 5q. Designsystem (2.49, `css/theme.css` nederst + `css/base.css :root`)
- **Accentfarver:** fanens farve (`--c`, `--soft`, `--deep`, `--fill` fra `--pal-*`) er den primære accent. `--accent2` (#c2410c, mørkt tema #fb923c) med `--accent2Soft`/`--accent2Deep` er den eneste sekundære accent (tavlens orange, lykkehjulet o.l.). Den gamle lilla `--accent` bruges kun som reserve.
- **Status:** `--ok`/`--okBg`/`--okLine` = succes (grøn) · `--warn`/`--warnBg`/`--warnLine` = advarsel (gul #a16207, mørk #fbbf24) · `--dangerTx`/`--dangerBg`/`--dangerLine` = fare som tekst/baggrund (rød) og `--danger`/`--dangerSoft`/`--dangerDeep` til knapper.
- **Knapper (tre typer):** primær `.b.primary` (fyldt i fanens farve) · sekundær `.b` og `.b.soft` (kortfarve med kant) · tekstknap `.b.ghost`. `.fun`, `.save` og `.show` er gamle klassenavne og ser ud som primær. `.danger` = sekundær/tekstknap med rød tekst. `.big`/`.sm` er størrelser.
- **Skalaer:** afstande 4 · 8 · 12 · 16 · 24 · 32 px (`--sp1`…`--sp6`) · skrift 11 · 12 · 14 · 16 · 18 · 22 · 28 px (≥ 32 px til tavlens store visninger) · hjørner 8 · 12 · 20 px + rund. Test: `tdesign`.

## 5r. Grupper og fravær (2.50–2.52)
- **Knaprækken i Grupper (2.50):** `.grp-bar` = 🔀 Nye grupper (eneste `.b.primary`) · 📺 Vis for klassen · 💾 Gem (kun når grupperne ikke er gemt) · ⋯ (Hvem fremlægger, Hvorfor disse grupper, Del, Udskriv, "Gem under et andet navn", tom gruppe, fra pladsplanen, historik, CL, Fjern). Status som tekst i `.grp-status` (`.grp-unsaved`/`.grp-saved`).
- **Runder er fjernet fra brugerfladen (2.50):** ingen "Næste/Forrige runde", ingen "runde N" på tavlen eller i forløbets gruppekort, ingen automatisk rollerunde ved ny lektion (`itemGroups`) eller ved gemte grupper brugt en anden dag. `groups.round`, `groups.saved[].round` og `courses[].groups.round` bliver i data (gamle filer åbnes som før) og bestemmer stadig, hvem der har hvilken rolle.
- **Fraværende kommer ikke med i nye grupper (2.51/2.52):** 🔀 Nye grupper, `courseGroupsNew` og arbejdsformen "nye grupper" ved et programpunkt (`wfSets`) bruger kun elever, der ikke er markeret fraværende i dag (`isAbsent`). Fraværende uden gruppe vises som tekst ("🚪 Fraværende i dag og ikke med …"); "Ret automatisk"/"Fordel dem" sætter kun dem ind, der ikke er fraværende. Gruppetallet ("= N grupper i dag") regnes af dem, der er her. Tests: `tgrpknap`, `tfravgrp`, `tarbejdsform`.

## 5s. Vedligehold (2.52)
- **Kildekoden ligger i repoet** under `klassehjaelper-kilde/`: `index.template.html` (HTML med pladsholdere `{{js:navn}}`, `{{css:navn}}`, `{{raw:fil}}`, `{{csphashes}}`), `js/` (44 moduler i rækkefølgen i `build.json` → `order`), `css/` (`base`, `style`, `theme`), `vendor/` (pdf.js og Pladsplanlæggeren som gzip+base64, `pladsplan.html` udpakket til læsning, `pp-theme.css`). `node build.mjs` → `dist/klassehjaelper.html`. `pp-pack.mjs` pakker en ændret `vendor/pladsplan.html` ind igen og retter hashes.
- **Tests** i `klassehjaelper-kilde/test/` (stier i `khtest.py`; `KH_DIST` kan pege på en anden fil). `run_all.sh` kører alle, `publish.sh` bygger, kræver ny version, kører alle tests og `test/navnetjek.py` (rigtige elevnavne – listen ligger kun privat i `~/.kh_rigtige_navne.txt`, aldrig i repoet) og lægger op. GitHub Actions (`.github/workflows/klassehjaelper-test.yml`) kører alle tests ved hver ændring og tjekker, at den byggede fil er den udgivne.
- **Testfiler** i `test/fixtures/` (kun opdigtet indhold): `lav_fixtures.py` laver blokkalenderen og en tabel-forløbsplan; `lav_gamle_kopier.py` laver sikkerhedskopier med de udgivne versioner 2.17–2.49 fra git-historikken (`tfixtures`).
- **Tid ved programpunkter:** `progAddPlain` og formateringen i `core.js` tillader punktummer i titlen ("Læs kap. 2 (20 min)"); kun parenteser stopper titlen.
- **Gemning:** `idbSaveSoon` venter 300 ms og skriver så i et ledigt øjeblik (`requestIdleCallback`, højst 1 s). Ved fejl: nye forsøg efter 5 s, 30 s og derefter hvert 2. minut; den faste linje viser "siden kl. HH:MM" (`IDBS.failSince`); efter 3 fejl i træk kommer én gang en dialog med "⬇️ Hent en sikkerhedskopi" (`storeWarnLong`). Test: `tvedligehold`.
- **Oprydning:** ca. 220 CSS-regler for funktioner, der er fjernet (klassemøde, elevsamtaler, exit tickets m.fl.), og ubrugt kode (`modalFoot`, `EMO`, `typeName`, `DEFAULT_CATS`) er slettet – skærmbilleder af 80 visninger før/efter er ens. Skjulte `h2.sr-only`-overskrifter i I timen og Elever giver skærmlæsere en rigtig overskriftsrækkefølge.

## 5t. Årshjul og "Når du er færdig" (2.53, `js/aarshjul.js`, `js/faerdig.js`)
- **🎉 Årshjul** (`MOD_INFO.aar`, `WIDGETS.aar`, `renderAar`): `evUpcoming` = klassens begivenheder + ferierne fra ferieplanen (første hverdag med fri, som `holNow`; en ferie forsvinder, når den begynder) sorteret efter dato. Den første vises stort ("4 dage til 🎄 Juleklip", dato og antal skoledage efter `holDays`), de næste som linjer. `evWhen`: "N dage til", "I morgen", "I dag", "Dag 2 af 3" for begivenheder over flere dage. Emojien gættes af navnet (`evIcon`), medmindre navnet selv starter med en. Dialogen `evModal`: navn, dato, valgfri slutdato, ➕ Én mere, "Tæl også ned til ferierne". På tavlen med flere moduler vises færre linjer og ingen overskrift.
- **✅ Når du er færdig** (`MOD_INFO.fdig`, `WIDGETS.fdig`, `renderFdig`): tre kolonner ★ Basis, ★★ Middel, ★★★ Udfordring (tomme niveauer skjules; ingen rød). `fdFromItem(it)` læser lektionens aktiviteter og noter: en linje "Når du er færdig:"/"Hurtigt færdig:"/"Ekstra:" og linjerne med "- " under (eller samme linje delt med ";"); "Basis:"/"Let:", "Middel:"/"Mellem:", "Udfordring:"/"Svær:" giver niveauet, ellers basis. "Når du er færdig med …" er ikke en overskrift. `fdLessons` = dagens lektion (`day().src`), lektionen fra skemaet og ugens lektioner. I timen: "📥 Hent fra lektionen" / "Hent fra dagens lektion", ✏️ åbner `fdModal` (tre tekstfelter, Hent fra …, "📺 Gem og vis på tavlen"). Forløb: lektionens ⋯ får "✅ Når du er færdig (n)" (`itemFdBtn`/`itemFdig`). Programmet: et punkt med opgave/selvstændig/individuel/skriv viser timer, program og opgaverne (`PROG_SCENES`), når der er opgaver.
- Test: `taarshjul`.

## 5u. Aktivitetsbibliotek og klodser (2.54, `js/bibliotek.js`)
- **Ét system:** en klods er ét punkt i lektionens aktiviteter (`it.acts`) – den øverste linje ("1. Titel (10 min): tekst") og linjerne under den (`klGroups`, samme niveauregel som `progGroups`, men linjerne beholder deres formatering). Der er ingen ny datastruktur for lektionerne, så Dagens program, vikarsedlen, Word, "Del forløb", søgning og alle genkendelser virker som før.
- **Lektioner** (`klLessons(it)`): én pr. dag ("Mandag …" + linjer, samme kriterium som `dayEntries`; `di` = indeks i `dayEntries`) og resten samlet ("Hele ugen", `key: "_rest"`). Nøglen for en dag er `"d:" + overskrift + "#" + nr.`. `klWrite(it, les, grupper)` skriver aktiviteterne om: numrene følger rækkefølgen (`klRenum`), en tom dag beholder overskriften (+ tom linje), resten bliver én aktivitet pr. klods.
- **Klods** (`klInfo`): navn, minutter (samme regel som `progAddPlain`), underpunkter og type (`klType`: fd, bb, cl, quiz, glos, tl, think, vid, spk, grp, img, tim, ins). Længde (`klLen`): "dobbelt" = 120, ellers lærerens timer i klassen den dag fra skemaet, ellers 60 min (skolens lektioner er 60 minutter).
- **Forløb:** `itemCard` viser aktiviteterne med `klHtml` (ikke ved udskrift/tavle). Pr. klods: ⠿ (træk), ikon, navn, tekst, minutter, ⋯ (Ret, Flyt op/ned, Kopiér, Gem i biblioteket, Fjern med Fortryd). Pr. lektion: "N af 60 min" (orange tekst ved for meget) og "▶ Start lektion" ved dagens lektion (`dayToProgram` + I timen).
- **🧱 Bibliotek** (knap i forløbets værktøjslinje, `KL.open`): panel til højre (`#klLib`, `klAfterCourse` flytter indholdet ind i `.kl-main`). `klLibAll` samler fra **alle forløb i alle klasser** (nuværende forløb først) + quizzer, lister (gloser/tidslinjer), `it.glos`, `it.think`, `it.cl` og `DB.lib`; dubletter fjernes. ➕ sætter ind i den valgte lektion (`KL.act`, klik på en lektion), eller træk med mus/pen/finger (pointer events, linje der viser hvor). `klInsert` kopierer det, der hører til (quiz, gloser, tidslinje, tænkeskema, CL) til lektionen – originalen røres ikke.
- **🗂 Kategorier (2.60):** biblioteket viser først ti kategorier (`KL_CAT`: start, read, write, talk, words, quiz, think, media, move, end) med antal aktiviteter, ➕ Ny aktivitet og søgefeltet. Søgning går på tværs af kategorierne. Fag: som standard kun forløbets eget fag (`klMyHold`, klodser uden fag og egne gemte klodser vises altid) – "Alle fag" (`KL.all`) viser resten. Kategorien findes af `klCatAuto` ud fra klodstypen og ordene i navn og tekst; læreren kan vælge en anden i klodsens ⋯ → 🗂 Kategori i biblioteket (`klCatModal`), gemt i `DB.libCat` = `{ "t:" + navn (små bogstaver, uden anførselstegn): kategori }` og gældende for alle aktiviteter med det navn ("↺ Automatisk" sletter valget). I en kategori står ens aktiviteter (samme `klCatKey`) som én med "N varianter" (`klGroupsOf`, dette forløb først); tryk viser dem alle (`KL.exp`). Rullemenuerne Type, Fag og Klasse er fjernet.
- **➕ Ny klods / Ny aktivitet** (`klNewModal(F, kategori)` → `klEdit`): først kategori, så de typer, der hører til den (alle 13 typer kan nås). Instruks og Arbejdstid får kategoriens navn og minutter som forslag (fx Skriv, 20 min); peger navnet et andet sted hen, gemmes kategorien i `DB.libCat`. CL og tænkeskema vælger struktur/skema, gloser og tidslinje tager rækker, "Når du er færdig" tre niveauer, quiz åbner quizbyggeren for lektionen.
- **Tavlen:** `bdNextBtn` (kaldes i `renderBoard`) viser "Næste: … ▶", når et punkt kører (`TM.prog` eller `progBorrow`); punkter uden tid springes over. Klik krydser punktet af og starter det næste (`progPlay`).
- Test: `tbibliotek` (64 tjek).

## 5v. Matrixgrupper (2.55, `js/grupper.js`)
- `matrixOf(sets)`: ud fra stamgrupperne (kun dem, der er her i dag) laves lige så mange matrixgrupper som den største stamgruppe; medlem nr. k i en stamgruppe kommer i matrixgruppe (k + forskydning) mod M, og mindre stamgrupper forskyder deres huller, så matrixgrupperne bliver næsten lige store. Rækkefølgen i stamgrupperne prøves op til 120 gange med fast frø (`shuffleSeed` ud fra `groupsSig`), og den med færrest brud på "må ikke være sammen" vælges – samme stamgrupper giver altid samme matrixgrupper. Returnerer `{ sets, from: { navn: stamgruppe }, bad }` eller `null` (færre end to grupper med elever, eller ingen gruppe med mindst to).
- **Grupper:** ⋯ → 🧩 Matrixgrupper sætter `groups.mx`. Derefter skifter `.mx-seg` mellem 👥 Stamgrupper og 🧩 Matrixgrupper. Matrixgrupperne vises med `groupCards(…, from)`: neutral farve, bogstav (A, B …) og "Matrixgruppe A", og ved hvert navn en prik i stamgruppens farve med stamgruppens nummer (`mxTag`). De kan ikke rettes; stamgrupperne ændres aldrig. 📺 Vis for klassen viser matrixgrupperne, når de er valgt (`showGroupBoard(…, from)`).
- Matrixgrupperne er kun en visning: I timen, CL-strukturer og Dagens program bruger stadig stamgrupperne.
- Test: `tmatrix` (19 tjek).

## 5w. Gruppe-makkere (2.56, `js/grupper.js`)
- ⋯ → 🤝 Gruppe-makkere: `gpairMake(sets, prev)` blander de grupper, hvor mindst én er her i dag, og sætter dem sammen to og to (ved ulige antal er de sidste tre sammen). "🔀 Bland igen" prøver op til 60 gange og vælger den med færrest af de makkere, grupperne havde sidst. Grupperne ændres ikke.
- Vises som en linje over grupperne (`gpairBox`: makkerne, Bland igen, 📺 På tavlen, ✕) og som et 🤝-mærke på hvert gruppekort. Tavlen (`gpairBoardHtml`): én orange kasse pr. par med gruppernes navne. `gpairState` smider ugyldige indeks væk; nye grupper (ny `sig`) fjerner makkerne.
- Test: `tgpair` (17 tjek).

## 5x. Video og lyd (2.57, `js/video.js`)
- Ingen ny datastruktur: kilden står i teksten – i et programpunkt (`t`/`d`) eller en klods: et YouTube-link (`youtu.be`, `watch?v=`, `shorts/`, `embed/`; `?t=`/`start=` giver start), `fil:navn.mp4` (fil fra computeren) eller et link til en mp4/webm/mp3-fil, evt. med `2:10–5:30`. Står der kun "Se klip 2:10–5:30" (og video/klip/film), bruges første video-link i lektionens links (`day().src`). `vidParse`/`vidOfPoint`.
- `progPlay`: et punkt med video → `vidStart` (som quiz/brain break: `progBorrowStart(i, "vid", ["vid"])`, ↩ og Næste ▶ virker). `WIDGETS.vid`/`renderVid`: YouTube i en iframe fra `youtube-nocookie.com` med `start`/`end`/`enablejsapi`; styres med `postMessage` (play/pause, seekTo, setVolume) og læser `infoDelivery` (tid og tilstand) – intet script udefra. Filer: `<video>`/`<audio>` med blob-URL, start ved `loadedmetadata`, stop ved sluttid i `timeupdate`. ⏯, ±10 s (ikke før start), 🔉/🔊, "↗ Åbn på YouTube" som reserve. Uden net: besked ved YouTube.
- Filer gemmes i en egen IndexedDB `kh_media` (objektlager `files`, nøgle = filnavn uden mellemrum), hvis de er under 50 MB; ellers huskes de kun i sessionen (`VID_MEM`), og tavlen viser "📂 Vælg filen". "Slet alle mine data" sletter også `kh_media`. Filerne er ikke med i sikkerhedskopier eller "Del forløb".
- "🎬 Video/lyd" under Dagens program og som 13. klods-type (`vidModal`: navn, link eller fil, start, slut, minutter regnes ud fra tiderne).
- CSP: `frame-src … https://www.youtube-nocookie.com`, `media-src … https:`.
- Test: `tvideo` (30 tjek, med opdigtede klip i `test/fixtures`).

## 5y. Tavle-tema til forløbet (2.58, `js/tavletema.js`, `css/bt.css`)
- `course.theme = { k }` med `k` = `neutral`, `western`, `space`, `medieval`, `xmas` (Jul, 2.61), `nature` (Natur, 2.61), `viking` (Vikingetid, 2.62), `ancient` (Oldtiden, 2.62), `global` (Nutid og globalt, 2.62) eller `custom` (ukendte værdier = neutral). **Eget tema (2.61):** `{ k: "custom", a, b, f, img }` – `a` = farve 1 (knapper og kanter), `b` = farve 2 (ramme og bjælke), begge `#rrggbb`; `f` = overskriftsskrift (en af de indlejrede: KH Rye, KH Orbitron, KH Cinzel, KH Jul, KH Natur, KH Viking, KH Oldtid, KH Global, eller tom = tavlens egen); `img` = baggrundsbillede som jpeg-data-URL (højst 1600 px, under 1,5 MB). `btOwn` tjekker hver værdi, før den sættes som variabel på `#board` (`--bt-acc`, `--bt-frame`, `--bt-bar-ink`, `--bt-cf`, `--bt-img`); en lys farve 1 gøres mørkere (`btDark`, kontrast mindst 4,5 med hvid tekst), og en lys farve 2 giver mørk tekst på bjælken (`btLum`). Vælger man et andet tema, gemmes det egne tema i `course.themeOwn`, så det ikke går tabt. Vælges i forløbets ⋯ → 🖼️ Tavle-tema (`btModal`, gemmes med det samme; "📺 Se det på tavlen" viser temaet midlertidigt via `btPreview`, som nulstilles, når tavlen lukkes).
- `btApply()` kaldes øverst i `renderBoard` og sætter `#board[data-bt]` ud fra `btCourse()`: forløbet bag dagens program (`day().src.cid`), ellers lektionen i skemaet lige nu (`skLessonFor`), ellers intet (neutral).
- Kun tavlen. Tydelige temaer (2.60): 10 px ramme om tavlen (`--bt-frame`), en farvet bjælke øverst (`--bt-bar`, lys titel), paneler med tonet flade (`--card`), 4 px kant og en svag silhuet i bunden (SVG som data-URL i `--bt-deco`: ørken og kaktus, planet og måne, borg med faner), temastreg under overskrifterne (stiplet/lysende/dobbelt), temaets accentfarve på knapperne (`--c`/`--fill` = `--bt-acc`), ikon foran klassens navn og temaets skrift i overskrifter (`#bdTitle`, `.bd-h`, `.gpair-h`, videotitel). Timer, navne og brødtekst beholder den læsevenlige skrift; axe uden fund i alle temaer, også mørkt (i mørkt tema er panelerne mørke og uden silhuet). Ingen animationer.
- Skrifter (latin-delmængde, som data-URL i `css/bt.css`): Rye (Western), Orbitron 700 (Rummet), Cinzel 700 (Middelalder), Amatic SC 700 (Natur), Uncial Antiqua (Vikingetid), Marcellus (Oldtiden), Montserrat 800 (Global) – SIL OFL – og Mountains of Christmas 700 (Jul) – Apache 2.0. Ca. 220 KB.
- "Del forløb" tager temaet med (hele kursusobjektet deles). 
- Test: `ttema` (36 tjek).

## 5z. Lokale fra et foto (2.59, Pladsplanlæggeren `vendor/pladsplan.html`)
- `layout.bg = { src, op, x, y, s, r, lock }` på lokalets opstilling (`C.rooms[i].layout`). `src` = data-URL (jpeg/png/webp, højst 2 MB); billedet gøres mindre ved valg (højst 1600 px, jpeg). `op` 0,1–0,9 (standard 0,35), `x`/`y` −60…60 (% forskydning), `s` 0,2–4 (bredde i forhold til feltet), `r` −180…180 grader, `lock` = skyderne låst. `bgClean` i `normLayout` renser alt andet væk.
- Vises kun i Lokale (bag gitteret `.gwrap` og bag de frie borde i `#freeBox`, `pointer-events:none`) – ikke på Se plan, tavlen, print, 3D eller delte links.
- Billedet hører kun til lokalet: planens uger, gemte opstillinger, nye lokaler og nye klasser får en kopi uden billede (`noBg`). Det bliver, når en færdig opstilling vælges. Kopi af et lokale tager billedet med.
- Kommer med i Klassehjælpers data og sikkerhedskopier via Pladser-broen (`ppDump`). Fortryd virker.
- Test: `tlokalefoto` (25 tjek; testbilledet `test/fixtures/lokale.jpg` er en tegnet plantegning uden personer).

## 6. Tests (Playwright, `klassehjaelper-kilde/test`)

`run_all.sh` kører alle tests og slutter med fejl, hvis én fejler. `publish.sh` kører den før hver udgivelse, og GitHub Actions kører den ved hver ændring. Testfilerne ligger i `test/fixtures/` (fiktive navne). Tests efter genopbygningen 14. dec. 2026: `ta11y`, `taarshjul`, `tarbejdsform`, `tbibliotek`, `tcl`, `tcsp`, `tdeling`, `tdesign`, `tegg`, `tegg2`, `tfag`, `tfixtures`, `tfravgrp`, `tgpair`, `tgrpknap`, `tgrptimen`, `tindsat`, `tinteg`, `tkrypt`, `tlaekker`, `tlaerer`, `tlektion`, `tlint`, `tlokalefoto`, `tmatrix`, `tnummer`, `tpakke1`, `tprogstart`, `tquizbyg`, `traekke`, `tskema`, `tstil`, `ttvtimer`, `tsikkerhed` (135 ødelagte kopier, prototype-forurening, migrering 1 → 2, Pladser-broen og den lukkede iframe, to vinduer, data fra en nyere version), `tui`, `tvedligehold`, `txss`. Testene nedenfor fra før genopbygningen er gået tabt og ikke lavet igen (deres områder dækkes delvist af de nye): `tidb`, `tstab`, `trestore`, `tgode`, `ttv`, `tfile`/`tfile3`, `tapp`, `tstart`, `tprogdel`, `tprogtid`, `thist`, `tocr`, `tgbd`, `tgrptavle`, `trolekey`, `ttavlevaerk`.


Hvad testene dækker (listen er fra før genopbygningen; tests markeret som tabt ovenfor findes ikke længere): `tnummer` (navne på lodrette borde rører ikke stolene; nr. 1 bagest, højre/venstre og egen nummerering flytter ikke eleverne; fast plads følger med; vend, automatisk, frie borde, rensning), `trolekey` (44 elever/22 grupper: korte nøgler, gammel datafil med lange nøgler kan åbnes, rettelsen kan køres igen), `tgrptavle` (22 par, 3-, 4- og 6-grupper, med og uden roller, tre skærmstørrelser: navne og overskrifter inden for kortene), `tfag` (formater, gloser fra kolonne/celle/felt, ordkort, taster, udtale med falsk stemme, uden engelsk stemme, dialog, quiz, tidslinje med træk/tjek/taster/facit, Word-runde med Gloser, rensning, validering, XSS), `tdeling` (årsoverblik, Word: kolonner, LibreOffice åbner filen, runde uden tab, tom skabelon; del forløb: ingen elevdata, quiz/gloser med, import med nye id'er, ødelagt/ondsindet fil; bordkort fra pladsplan og uden, fraværende, én A4), `ttavlevaerk` (tegn, farver, viskelæder, fortryd, skift af visning, lyskegle, afdæk med linjer og håndtag, billede/tekst og Ctrl+V, alle tænkeskemaer, elevark, gem på lektion, rensning, XSS, mørkt tema), `tquizbyg` (formater, dialog, tavle, åbne spørgsmål, hold, slut, bland, forløb, udskrift, slet, rensning, validering, XSS), `tocr` (opdigtet skemabillede: hentning, hash, gemt kopi, uden net, klasse, BLOK, usikre timer), `tskema` (skema fra tekst, blokkalender fra Excel, Nu/Næste, skift klasse, travl/banner, Fortryd, ferie, program, vikarseddel, rensning og validering), `tcl` (strukturer, tur, fravær, automatisk næste trin, runder, fra lektion og program, kort, rensning), `thist` (historik og forklaring), `tindsat` (indsat tabel og tekst → forløb → Dagens program), `tstart` (opstart og faneskift med CPU 6× langsommere), `tprogdel` (underpunkter fra Forløb, forkortelser i sætninger, validering af `d`), `tprogtid` (tid på programpunkter: minutfelt, ret med klik, Escape, grænser), `tinteg` (fælles regler begge veje, grupper/makkere fra pladsplanen, fremlæggere, ▶ i programmet og tavlens scener, fravær fra tavlen, dukse på velkomst, elevkort, søg, QR fra forløb, rensning af `ruleScope`), `tegg2` (Hogwarts, fredag den 13., fastelavn, sommerferie), `tegg` (alle easter eggs, kontakten og reduceret bevægelse), `tstil` (timerens stilarter og arbejdsro), `tlaekker` (lyd, Stille time, årstid, ikon/farve, velkomst, lykkehjul, kort, konfetti, reduceret bevægelse), `ttvtimer`, `traekke`, `tlint` (ESLint: udefinerede navne, død kode o.l. i al kode), `tpakke1` (fejllog, puls, genfordel fraværende, QR-kode inkl. scanning, axe-core i begge temaer og på tavlen, faner på telefonen), `ta11y` (faner, kontrast, reduceret bevægelse, vågen skærm, støjmåler), `tkrypt` (kopi med kode: kryptering, forkert kode, ændret fil, fortryd, gamle kopier, Åbn mine data, `ownObj`), `tfixtures` (alle gamle versioner kan indlæses), `tfuzz` (150 ødelagte kopier), `tschema` (migrering, nyere data, oprydning af roller), `tstore2` (to vinduer, nødkopi, nye forsøg, læsefejl), `tsandbox` (lukket iframe, bro, falske beskeder, rensning af tegning), `tidb` (lager og flytning), `tstab` (tilbagefald, fuldt lager, afbrudt skrivning, slet og omdøb elever), `trestore` (validering og fortryd), `tcsp` (streng CSP og negativ kontrol), `txss` (escaping overalt), `ttv` (tavlevindue), `tgode` (genveje, fokus, Ny time), `tfile`/`tfile3` (fil-tilstand), `tapp` (PWA), `tlaerer` (lærertyper) samt modulernes egne tests.
