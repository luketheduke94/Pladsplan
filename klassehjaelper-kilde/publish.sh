#!/usr/bin/env bash
# Udgiver Klassehjælper: bygger, kører alle tests, tjekker for rigtige elevnavne og lægger på GitHub.
# Brug: bash publish.sh "Klassehjælper 2.x.y: hvad er nyt"
set -euo pipefail
cd "$(dirname "$0")"
MSG="${1:?Skriv en commit-besked}"
REPO="$(cd .. && pwd)"
node build.mjs
NY=$(grep -o 'const KH_VERSION = "[0-9.]*"' dist/klassehjaelper.html | grep -o '[0-9.]*[0-9]')
GL=$(grep -o '"version": "[0-9.]*"' "$REPO/klassehjaelper/version.json" | grep -o '[0-9.]*[0-9]')
if [ "$(printf '%s\n%s\n' "$GL" "$NY" | sort -V | tail -1)" != "$NY" ] || [ "$NY" = "$GL" ]; then
  echo "STOP: versionen ($NY) skal være nyere end den udgivne ($GL)"; exit 1; fi
bash run_all.sh || { echo "STOP: ikke alle tests er grønne – intet lagt op"; exit 1; }
# rigtige elevnavne må aldrig komme på GitHub (listen ligger kun privat på computeren, aldrig i repoet)
python3 test/navnetjek.py || { echo "STOP: mulige rigtige elevnavne – intet lagt op"; exit 1; }
cp dist/klassehjaelper.html "$REPO/klassehjaelper/klassehjaelper.html"
printf '{"version": "%s", "date": "%s"}' "$NY" "$(date +%F)" > "$REPO/klassehjaelper/version.json"
sed -i "s/klassehjaelper-[0-9.]*\"/klassehjaelper-$NY\"/" "$REPO/klassehjaelper/sw.js"
cp DATAMODEL.md "$REPO/klassehjaelper/DATAMODEL.md" 2>/dev/null || true
cd "$REPO"
git add -A klassehjaelper klassehjaelper-kilde dist/pladsplanlaegger.html .github .gitignore 2>/dev/null || git add -A klassehjaelper klassehjaelper-kilde
git commit -q -F - <<MSG2
$MSG

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01XUfQagm6YcgCZoNRqKvjaB
MSG2
git push -q origin HEAD
echo "Lagt op: Klassehjælper $NY"
