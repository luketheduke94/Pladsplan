# Klassehjælper – datamodel og afhængigheder

Dette dokument beskriver, hvordan Klassehjælper gemmer data, og hvordan delene hænger sammen. Det er til den, der skal rette i koden. Det indeholder ingen elevdata.

## 1. Hvor data ligger

| Sted | Hvad | Hvornår |
|---|---|---|
| IndexedDB `klassehjaelper_data`, store `d`, nøgle `<storeKey>` | `{ v, app, at, kh, pp }` – `kh` = Klassehjælpers data som JSON-tekst, `pp` = Pladsplanlæggerens data som JSON-tekst | Standard fra version 2.26 (`js/idblager.js`) |
| IndexedDB, nøgle `<storeKey>_foer` | Kopi af data fra før seneste indlæsning af en sikkerhedskopi (`{ at, kh, pp }`) – slettes efter 14 dage | `js/validering.js` |
| localStorage `<storeKey>_idb` = `"1"` | Mærke: data ligger i IndexedDB | Sættes ved flytningen |
| localStorage `<storeKey>_nød` | Nødkopi, der skrives, når siden lukkes med ændringer, som databasen ikke har nået at gemme. Bruges ved næste start, hvis den er nyere, og slettes derefter | `idbFlush` |
| localStorage `<storeKey>` | Klassehjælpers data (kun hvis IndexedDB ikke virker, eller før flytningen) | Tilbagefald |
| localStorage `pladsplan_web` | Pladsplanlæggerens data – gemt af Klassehjælper, når IndexedDB ikke virker (og i den selvstændige Pladsplanlægger) | Tilbagefald |
| En fil, brugeren vælger (File System Access) | `{ klassehjaelper: 2, app, kh, pp }` – samme som en sikkerhedskopi. databasen `klassehjaelper_fil` husker, hvilken fil der er valgt | "Gem på computeren" (`js/lager.js`). Så ligger intet i browserens lager |
| localStorage `kh_theme`, `pp_q3d`, `pp_anim`, `pp_big3d` | Små visningsvalg (tema, 3D) – ingen elevdata | Altid |

`storeKey` kommer fra `config.js` (`klassehjaelper_demo` i demoudgaven).

**Opstart** (`loadDB` i `core.js` → boot i `lager.js` → `idbBoot`):
1. Er der en husket fil → fil-tilstand (`fileBoot`).
2. Ellers, er mærket sat → data hentes fra IndexedDB (nødkopien bruges, hvis den er nyere). Indtil da er `window.__khIdbWait` sand, og `save()` gemmer intet.
3. Ellers → data læses fra localStorage og flyttes til IndexedDB (kontrolleres ved at læse tilbage, før localStorage ryddes).

**Gem**: `save()` → fil (`fileSaveSoon`) eller IndexedDB (`idbSaveSoon`, 300 ms) eller localStorage.

## 2. Sikkerhedskopi (`backupText` / `backupParse`)

```
{ "klassehjaelper": 2, "app": "2.27.0", "kh": { …DB… }, "pp": "…Pladsplanlæggerens JSON…" }
```
Ældre kopier: `{ "klassehjaelper": 1, "classes": [...] , … }` (uden Pladser) kan stadig læses.

Før indlæsning valideres hele indholdet (`validateKH`, `validatePP` i `js/validering.js`): typer, påkrævede felter og største mængder (60 klasser, 80 elever pr. klasse, 4000 dage, 400 forløb, 1500 punkter pr. forløb). En ugyldig fil afvises med en forklaring, og intet ændres. Ved en gyldig fil gemmes en kopi af de nuværende data først (`keepBefore`), så indlæsningen kan fortrydes.

## 3. Klassehjælpers data (`DB`)

```
DB = {
  v, cur,                     // valgt klasse (indeks)
  classes: [Klasse],
  dash: { mods: [Modul], news, bbJul, bbKind, … },   // I timen
  bd: { hc, z },              // tavlens kontrast og tekststørrelse
  noise: { limit, sens, beep }, sound,
  ferie,                      // skolens ferieplan (uger)
  newsCache,                  // seneste nyheder (ingen elevdata)
  seenVer, since, guideDone, lastBackup, nagDay
}
Modul = { t: "timer"|"prog"|"speak"|"noise"|"bb"|"word"|"duk"|…, w: 3–12, h?, x?, y?, off? }
```

### Klasse (`normalizeClass` i `core.js` sørger for, at alle felter findes)

| Felt | Indhold | Bruges af |
|---|---|---|
| `id`, `name` | | alle |
| `students` | `["Ada", "Bo", …]` – kun fornavne (evt. med forbogstav) | alle |
| `days` | `{ "YYYY-MM-DD": Dag }` | I timen, fravær, overblik |
| `groups` | `{ mode, val, roles, sets: [[navne]], round, hist, saved: [{name, sets, names, round}], showRoles, fromCourse }` | Grupper |
| `pairs` | `{ hist, cur: [[navne]], round, skipAbsent }` | Makkere |
| `avoid`, `together` | `[[a, b]]` – elever, der ikke må / skal være sammen i grupper | Grupper |
| `courses` | `[Forløb]` | Forløb, Dagens program, vikarseddel |
| `holds` | `["Engelsk", …]` – fag/hold | Forløb, Fælles Mål |
| `templates` | skabeloner til Dagens program | I timen |
| `duk` | Ugens dukse: `{ n, order, start, over, assign, img, tasks, days, vikar, dayTasks, sub, subFrom }` | Dukse |
| `skema` | `{ kind, data }` – skemabillede | Skema |
| `spkFair` | fair trækning til/fra | Hvem tager ordet |
| `ppId` | den tilsvarende klasse i Pladsplanlæggeren | Pladser |

**Dag** = `{ program: [{ t, min, done? }], spoke: [navne], spokeOld: [navne], absent: [navne], exits, vikar?, … }`
`day()` returnerer altid det samme objekt og udfylder manglende lister.

**Forløb** = `{ id, title, color, hold, fag, year?, start, end, items: [Punkt], groups?: { sets, round, lastItem }, fm, about, matLinks, source, … }`
**Punkt** = `{ id, w (uge), y, day?, t (tekst), steps, hw, mat, msg, fm: [kompetenceområder] }`

### Oprydning (`privacyCleanup` i `js/privatliv.js`)
- Fravær og vikarbeskeder: slettes efter 14 dage.
- `spoke`, dagens program, dukse-vikarer: slettes efter 60 dage (hele dagen fjernes).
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
`plan.weeks[].same` = uge-nummeret, hvor pladserne blev lavet ("Nye pladser kun i uge …").

## 5. Afhængigheder mellem delene

```
index.html  ── scripts i denne rækkefølge (vigtig):
  config.js → tavle-pre.js → tema.js → core.js → lager.js → idblager.js → validering.js → …
  … → timen.js → moduler.js → dukse.js → grupper.js → forloeb.js → … → quiz.js → tavlevindue.js → opstart.js → start.js
```

- **Pladser** kører i en lukket `<iframe srcdoc sandbox="allow-scripts allow-downloads allow-modals allow-popups allow-popups-to-escape-sandbox">` (uden `allow-same-origin`, `js/pladser.js`) med den indbyggede Pladsplanlægger (`vendor/pladsplan.html`, gzip+base64 i filen). Iframen har en ukendt oprindelse ("null"): den kan ikke nå Klassehjælpers vindue, data eller browserens lager, og Klassehjælper kan ikke række ind i den. Iframen arver Klassehjælpers CSP.
  - **Start:** startdata ligger som `<script type="application/json" id="khBoot">` i iframen: `{ db, noLocal: true, tok, prefs, dark }`. `tok` er en tilfældig nøgle pr. start.
  - **Kald fra Klassehjælper** (`ppRpc` → `PPX`): `postMessage({ ch: "kh-pp", tok, id, m, a })`. Planlæggeren svarer kun på beskeder fra vinduet ovenover med den rigtige nøgle og kun for metoderne i `PP_ALLOW` (`setAbsent, setDark, setGroups, current, ensure, select, students, planSvg, seats, dump, setSchoolHolidays, rules, setStudents, rename, generate`). Svar: `{ id, r }` eller `{ id, err }`.
  - **Hændelser fra planlæggeren** (`khPost`): `ready` og `change` (`{ dump, cur }` – Klassehjælper gemmer `dump` som `ppCache` og retter elevliste og navn), `editGroups`, `exportRules`, `pref` (kun `pp_q3d`, `pp_anim`, `pp_big3d`). Klassehjælper tager kun imod fra sin egen iframe (`e.source`) med den rigtige nøgle og tjekker indholdet (elevlister er tekst, regler er navnepar, størrelser er begrænsede).
  - **Pladsplanens tegning** (`planSvg`) renses i Klassehjælper (`ppSafeSvg`): kun tegne-elementer, ingen scripts, `on…`-attributter eller links ud af tegningen.
  - **Lager:** Klassehjælper gemmer altid Pladsers data – i databasen, i filen eller (uden database) i localStorage `pladsplan_web`. Planlæggeren har intet lager selv i Klassehjælper; den fælles fil (deling) er slået fra dér.
- **Tavlevinduet** (`js/tavlevindue.js`): `#board` flyttes ind i et `about:blank`-vindue. `$()` og `qa()` leder i begge vinduer. Lyttere på `document`, der er noteret af `tavle-pre.js`, sættes også på vinduet.
- **PDF** (`js/parse.js`): pdf.js ligger gzip-pakket i filen. Byggescriptet laver `export{…}` om til et globalt objekt, og pdf.js indsættes som et script, hvis sha256 er godkendt i CSP'en.
- **CSP** (`build.mjs`): `script-src` består af sha256 for hvert script i filen, i Pladsplanlæggeren og i pdf.js. Der er ingen `'unsafe-inline'` og intet `blob:`. Inline-kode i HTML (`onclick="…"`) får byggescriptet til at stoppe.
- **Netværk** (`connect-src`): GitHub (version og nyheder via grenen `nyheder`), Open-Meteo (vejr), docs.google.com (offentligt forløbslink). `img-src`: thlang.dk (skemabilleder). Intet af det sender elevdata.

## 6. Tests (Playwright, `/ktest`)

Centrale tests: `tsandbox` (lukket iframe, bro, falske beskeder, rensning af tegning), `tidb` (lager og flytning), `tstab` (tilbagefald, fuldt lager, afbrudt skrivning, slet og omdøb elever), `trestore` (validering og fortryd), `tcsp` (streng CSP og negativ kontrol), `txss` (escaping overalt), `ttv` (tavlevindue), `tgode` (genveje, fokus, Ny time), `tfile`/`tfile3` (fil-tilstand), `tapp` (PWA), `tlaerer` (lærertyper) samt modulernes egne tests.
