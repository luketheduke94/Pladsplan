# Streng CSP: ingen inline-kode, intet eval, alle scripts har en hash – og indsprøjtet kode bliver blokeret.
import asyncio, os, re, hashlib, base64
from playwright.async_api import async_playwright
import sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, CHROME, DIST
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:300]))
async def main():
  s=open(DIST,encoding='utf-8').read()
  csp=re.search(r'http-equiv="Content-Security-Policy"\s+content="([^"]*)"',s).group(1)
  ok("ingen 'unsafe-inline' i script-src", "'unsafe-inline'" not in re.search(r"script-src[^;]*",csp).group(0))
  ok("ingen 'unsafe-eval'", "'unsafe-eval'" not in csp)
  ok("object-src 'none' og base-uri", "object-src 'none'" in csp and "base-uri" in csp, csp[:200])
  h=lambda t:"'sha256-"+base64.b64encode(hashlib.sha256(t.encode()).digest()).decode()+"'"
  inl=[m.group(2) for m in re.finditer(r'<script(\s[^>]*)?>(.*?)</script>',s,re.S) if not (m.group(1) or '').strip()]
  ok('alle inline-scripts har en hash i CSP', all(h(x) in csp for x in inl), len(inl))
  html=re.sub(r'<script.*?</script>|<style.*?</style>','',s,flags=re.S)
  ok('ingen onclick="…" o.l. i HTML', not re.search(r'\son[a-z]+="',html))
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    ctx=await b.new_context(); pg=await ctx.new_page(); errs=[]; viol=[]
    pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: viol.append(m.text) if 'Content Security Policy' in m.text else None)
    await ctx.route('https://**', lambda r: r.abort())
    await pg.goto(U); await pg.wait_for_timeout(1500)
    await pg.evaluate("DB.guideDone=true;try{closeModal()}catch(e){}")
    for t in ['timen','grupper','forloeb','elever','pladser']:
      await pg.evaluate("t=>showTab(t)",t); await pg.wait_for_timeout(600)
    ok('appen starter og alle faner virker under streng CSP', not errs and not viol, errs+viol)
    await pg.evaluate("""()=>{window.__x=0; const d=document.createElement('div'); d.innerHTML='<img src=x onerror="window.__x=1">'; document.body.appendChild(d);
      const sc=document.createElement('script'); sc.textContent='window.__x=2'; document.body.appendChild(sc)}"""); await pg.wait_for_timeout(300)
    ok('indsprøjtet inline-kode bliver blokeret (negativ kontrol)', await pg.evaluate("window.__x")==0 and len(viol)>=1, viol[:2])
    await b.close()
  print(f"RESULTAT {sum(R)} / {len(R)}")
asyncio.run(main())
