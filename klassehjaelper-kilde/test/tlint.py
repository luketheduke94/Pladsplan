# ESLint på al Klassehjælpers egen kode (js/) – udefinerede navne, dobbelte nøgler, død kode o.l.
import subprocess, os, json, sys
HER=os.path.dirname(os.path.abspath(__file__)); KILDE=os.path.dirname(HER)
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:600]))
r=subprocess.run(['node',os.path.join(HER,'lint.mjs')],capture_output=True,text=True,cwd=KILDE)
out=r.stdout.strip()
try: res=json.loads(out)
except Exception: res=None
ok('ESLint kører', res is not None, out[:300]+r.stderr[:300])
if res is not None:
  ok('ingen fejl', not res['errors'], res['errors'][:8])
  ok('ingen advarsler', not res['warnings'], res['warnings'][:8])
print(f"RESULTAT {sum(R)} / {len(R)}")
