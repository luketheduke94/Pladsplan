# Klassehjælper – kildekode

Her ligger kildekoden til Klassehjælper. Den færdige fil, lærerne henter, ligger i `../klassehjaelper/klassehjaelper.html`.
Ingen elevdata her – kun opdigtede navne i eksempler og tests.

- `node build.mjs` – bygger `dist/klassehjaelper.html` af `index.template.html`, `js/`, `css/` og `vendor/` (rækkefølge og CSP i `build.json`).
- `node pp-pack.mjs` – pakker `vendor/pladsplan.html` (Pladsplanlæggeren) ind igen efter en ændring.
- `bash run_all.sh [test …]` – kører testene i `test/` (Playwright + Chrome). Kræver `pip install playwright openpyxl python-docx` og `npm ci` i `test/`.
- `bash publish.sh "besked"` – bygger, kræver nyt versionsnummer, kører alle tests og navnetjekket og lægger op.
- GitHub Actions kører alle tests ved hver ændring (`.github/workflows/klassehjaelper-test.yml`).

Datamodel og afhængigheder: `DATAMODEL.md`.
