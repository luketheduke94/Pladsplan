#!/usr/bin/env bash
# Kører alle tests mod dist/klassehjaelper.html. Stopper ikke ved første fejl, men slutter med fejlkode, hvis én test fejler.
# Brug: bash run_all.sh [test …]   (uden navne: alle t*.py i test/)
cd "$(dirname "$0")/test" || exit 1
TESTS="${*:-$(ls t*.py | sed 's/\.py$//' | tr '\n' ' ')}"
FAIL=0; SUM=""
for t in $TESTS; do
  start=$(date +%s)
  out=$(timeout 900 python3 "$t.py" 2>&1 | grep -v '^\[agent-proxy\]\|^- .*connect_rejected\|^If a host\|^Allowed domains\|^Use the Read tool')
  sek=$(( $(date +%s) - start ))
  res=$(echo "$out" | grep -E "^RESULTAT|^FUND I ALT" | tail -1)
  ok=0
  if [[ "$res" =~ ^RESULTAT\ ([0-9]+)\ /\ ([0-9]+) ]] && [ "${BASH_REMATCH[1]}" = "${BASH_REMATCH[2]}" ]; then ok=1; fi
  if [[ "$res" =~ ^FUND\ I\ ALT:\ 0 ]]; then ok=1; fi
  if [ $ok = 1 ]; then echo "✓ $t  $res  (${sek}s)"; else
    FAIL=1; echo "✗ $t  ${res:-INTET RESULTAT}  (${sek}s)"; echo "$out" | grep -E "^FEJL|Error|Traceback|^  \[" | head -8 | sed 's/^/    /'; fi
done
if [ $FAIL = 0 ]; then echo "ALLE TESTS GRØNNE"; else echo "MINDST ÉN TEST FEJLER"; fi
exit $FAIL
