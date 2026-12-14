# Stopper udgivelsen, hvis en ændring tilføjer et navn fra lærerens private navneliste.
# Listen (~/.kh_rigtige_navne.txt) ligger kun på computeren, der udgiver – aldrig i repoet. Findes den ikke, springes tjekket over med en advarsel.
import os, re, subprocess, sys
P = os.path.expanduser("~/.kh_rigtige_navne.txt")
if not os.path.exists(P):
    print("ADVARSEL: ingen privat navneliste – navnetjekket er sprunget over"); sys.exit(0)
navne = {l.strip() for l in open(P, encoding="utf-8") if l.strip()} - {"Alle", "Elev", "Elever", "Dette", "Det", "Der", "Den", "De", "Og", "Hvis", "Når", "Husk"}
REPO = subprocess.run(["git", "rev-parse", "--show-toplevel"], capture_output=True, text=True).stdout.strip()
diff = subprocess.run(["git", "diff", "HEAD", "-U0", "--", "klassehjaelper-kilde", "klassehjaelper"], cwd=REPO, capture_output=True, text=True).stdout
diff += subprocess.run(["bash", "-c", "git ls-files --others --exclude-standard klassehjaelper-kilde klassehjaelper | grep -v node_modules | xargs -r cat"], cwd=REPO, capture_output=True, text=True, errors="ignore").stdout
nye = [l[1:] for l in diff.splitlines() if l.startswith("+") and not l.startswith("+++")] + diff.splitlines()
# det, der allerede er offentligt (demoens og Pladsplanlæggerens opdigtede eksempelnavne), tæller ikke
gammel = "".join(subprocess.run(["git", "show", f"HEAD:{f}"], cwd=REPO, capture_output=True, text=True).stdout for f in ["klassehjaelper/klassehjaelper.html", "dist/pladsplanlaegger.html"])
fund = sorted({n for n in navne for l in nye if re.search(r"(?<![\wæøåÆØÅ])" + re.escape(n) + r"(?![\wæøåÆØÅ])", l) and not re.search(r"(?<![\wæøåÆØÅ])" + re.escape(n) + r"(?![\wæøåÆØÅ])", gammel)})
if fund:
    print(f"{len(fund)} navne fra den private liste står i ændringen (vises ikke her). Ret og prøv igen."); sys.exit(1)
print("navnetjek: ingen rigtige elevnavne i ændringen")
