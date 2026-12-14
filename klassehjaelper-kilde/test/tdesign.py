# Designsystem (2.49): faste farver, tre knaptyper, skalaer for afstande, skrift og hjørner. Kun opdigtede navne.
import asyncio, os, datetime as dt
from playwright.async_api import async_playwright
import sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, CHROME, AXE_PATH
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:600]))
AXE=open(AXE_PATH).read()
AXEQ="async()=>{const r=await axe.run(document.querySelector('main'),{resultTypes:['violations']});return r.violations.filter(v=>v.impact==='critical'||v.impact==='serious').map(v=>v.id+': '+v.nodes.slice(0,3).map(n=>n.target.join(' ')).join(' | '))}"
SCAN="""()=>{const bad={sp:new Set(),fs:new Set(),rd:new Set()}; const SP=[0,1,2,4,8,12,16,24,32,40,48,50,90], FS=[0,11,12,14,16,18,22,28], RD=[0,1,2,3,4,8,12,20,999];
 const walk=rules=>{for(const r of rules){ if(r.cssRules) walk(r.cssRules); if(!r.style) continue;
   for(const p of r.style){ const v=r.style.getPropertyValue(p); if(/clamp|calc|min\\(|max\\(/.test(v)) continue; const px=[...v.matchAll(/(-?[0-9.]+)px/g)].map(m=>Math.abs(parseFloat(m[1])));
     if(/^(margin|padding|gap|row-gap|column-gap)/.test(p)) px.forEach(n=>{if(!SP.includes(n)) bad.sp.add(n)});
     if(p==='font-size') px.forEach(n=>{if(!FS.includes(n)&&n<32) bad.fs.add(n)});
     if(/radius/.test(p)) px.forEach(n=>{if(!RD.includes(n)&&n<100) bad.rd.add(n)}); }}};
 for(const s of document.styleSheets){try{walk(s.cssRules)}catch(e){}}
 return {sp:[...bad.sp],fs:[...bad.fs],rd:[...bad.rd]}}"""
BTN="""()=>{const h=document.createElement('div'); h.innerHTML=['primary','fun','save','show','soft','ghost','','danger'].map(k=>'<button class="b '+k+'">x</button>').join(''); document.querySelector('#s-timen').appendChild(h);
 const cs=[...h.children].map(b=>getComputedStyle(b)); const r={}; ['primary','fun','save','show','soft','ghost','plain','danger'].forEach((k,i)=>r[k]={bg:cs[i].backgroundColor,c:cs[i].color}); h.remove(); return r}"""
VARS="()=>{const s=getComputedStyle(document.documentElement); return ['--accent2','--ok','--warn','--dangerTx','--danger','--sp1','--sp6'].map(v=>s.getPropertyValue(v).trim())}"
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    ctx=await b.new_context(viewport={'width':1300,'height':900}, bypass_csp=True); pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    await ctx.route('https://**', lambda r: r.abort()); await pg.clock.set_system_time(dt.datetime(2026,12,14,10,5))
    await pg.goto(U); await pg.wait_for_timeout(1500)
    await pg.evaluate("DB.guideDone=true;try{closeModal()}catch(e){}; showTab('timen')"); await pg.wait_for_timeout(300)
    v=await pg.evaluate(VARS)
    ok('farvevariabler findes', all(v), v)
    ok('sekundær accent er orange', v[0].lower()=='#c2410c', v[0])
    ok('advarsel (gul) og fare (rød) er forskellige', v[2]!=v[3] and v[2].lower()=='#a16207', v)
    ok('afstandsskala 4 … 32 px', v[5]=='4px' and v[6]=='32px', v[5:])
    s=await pg.evaluate(SCAN)
    ok('alle afstande ligger på skalaen', not s['sp'], s['sp'])
    ok('alle skriftstørrelser ligger på skalaen', not s['fs'], s['fs'])
    ok('alle hjørner ligger på skalaen (2–4 px kun til små streger)', not s['rd'], s['rd'])
    await pg.add_script_tag(content=AXE)
    for th in ['light','dark']:
      await pg.evaluate("t=>{document.documentElement.dataset.theme=t}", th); await pg.wait_for_timeout(200)
      r=await pg.evaluate(BTN)
      ok(f'[{th}] Sjov, Gem og Vis ligner primærknappen', all(r[k]==r['primary'] for k in ['fun','save','show']), r)
      ok(f'[{th}] sekundær knap = almindelig knap og ikke fyldt', r['soft']['bg']==r['plain']['bg'] and r['soft']['bg']!=r['primary']['bg'], r['soft'])
      ok(f'[{th}] tekstknap har ingen baggrund', r['ghost']['bg'] in ('rgba(0, 0, 0, 0)','transparent'), r['ghost'])
      ok(f'[{th}] slet-knap: rød tekst på sekundær baggrund', r['danger']['bg']==r['soft']['bg'] and r['danger']['c']!=r['soft']['c'], r['danger'])
      for tab in ['timen','forloeb','grupper','elever']:
        await pg.evaluate("t=>showTab(t)", tab); await pg.mouse.move(2,890); await pg.wait_for_timeout(250)
        a=await pg.evaluate(AXEQ)
        ok(f'[{th}] axe uden alvorlige fund: {tab}', not a, a)
    ok('ingen JavaScript-fejl', not errs, errs)
    await b.close()
  print(f"RESULTAT {sum(R)} / {len(R)}")
asyncio.run(main())
