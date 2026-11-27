# Pladsplanlægger og Klassehjælper

Gratis værktøjer til lærere.

## Klassehjælper
Et samlet værktøj til undervisningen: dagens program, timer, brain breaks, quiz, ugens dukse, grupper, forløbsplaner og årsplaner – med hele Pladsplanlæggeren indbygget.

**Klassehjælper (hent til din computer):** https://luketheduke94.github.io/Pladsplan/kh/

**Én samlet fil til brug uden internet:** [klassehjaelper/klassehjaelper.html](klassehjaelper/klassehjaelper.html). Download den, og åbn den i Chrome eller Edge. Når der kommer en ny version, viser programmet selv en besked. Hent den nye fil og brug den i stedet for den gamle – dine data ligger ikke i filen og følger med.

**Skabelon til forløbsplaner:** [klassehjaelper/Skabelon_forloebsplan.docx](klassehjaelper/Skabelon_forloebsplan.docx). Åbn den i Word eller Google Docs, udfyld den, og indlæs den under Forløb.

## Pladsplanlægger
Laver pladsskemaer for en klasse uge for uge.

**Åbn programmet:** https://luketheduke94.github.io/Pladsplan/

**Én samlet fil til brug uden internet:** [dist/pladsplanlaegger.html](dist/pladsplanlaegger.html). Download den, og dobbeltklik på den.

## Det kan programmet
- Tegn lokalet med borde i gitter eller frit placerede borde og inventar (dør, lærerbord, smartboard, reol, skab, vask m.m.)
- Markér et område og flyt, kopiér, vend eller slet det, og indsæt rækker og kolonner
- Regler: ny sidekammerat hver uge, hvem der ikke må sidde sammen, hvem der skal, faste pladser, mærker og retfærdig rotation
- Plan for en hel periode med ferieuger, og mulighed for at lave planen om fra en bestemt uge
- Visning i 2D, 3D, som liste, grupper og statistik, plus fuldskærm til tavlen
- Tilfældig elev, tilfældige par og tilfældige grupper, også fra tavlevisningen
- Print, bordkort, vikarark, regneark og elevvisning uden regler
- Flere klasser og lokaler, og en fælles fil i fx Google Drev til samarbejde med en kollega (Edge eller Chrome på computer)

## Om elevdata
Programmet sender ingen oplysninger nogen steder hen. Klasser, navne og regler gemmes kun i den enkelte brugers browser, eller i en fil, man selv vælger at gemme. Der må aldrig lægges elevnavne eller gemte klassefiler i dette repository.

## Filer
| Fil | Indhold |
|---|---|
| `index.html` | Den samlede Pladsplanlægger (bygges af `build.mjs`) |
| `designs/` | Sidernes opbygning og udseende: `farverig` (den der bruges), `klassisk` og `fokus` |
| `app.js` | Selve programmet |
| `config.js` | Indstillinger, fx eksempelklassen med opdigtede navne |
| `vendor/` | 3D-biblioteket three.js (MIT-licens) |
| `build.mjs` | Samler det hele til `dist/pladsplanlaegger.html` og `index.html` |
| `dist/` | Den samlede fil |
| `klassehjaelper/` | Den samlede Klassehjælper og `version.json` med versionsnummeret |

Efter en ændring køres `node build.mjs` for at opdatere den samlede fil. Koden formateres med Prettier.
