# Nye grupper uden fraværende (2.51). Kun opdigtede navne.
import asyncio, datetime as dt
from playwright.async_api import async_playwright
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, PP_DIST, AXE_PATH, CHROME, FIX
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:300]))
CLEAN="async()=>{localStorage.clear(); if(window.indexedDB) await new Promise(r=>{const q=indexedDB.deleteDatabase('klassehjaelper_data');q.onsuccess=q.onerror=q.onblocked=r})}"
N=['Alva','Bo','Cira','Dino','Ebbe','Fie','Gro','Hugo','Iben','Jens']
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    ctx=await b.new_context(viewport={'width':1300,'height':900}); pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.clock.set_system_time(dt.datetime(2026,12,14,10,0)); await ctx.route('https://**', lambda r: r.abort())
    await pg.goto(U); await pg.wait_for_timeout(800); await pg.evaluate(CLEAN); await pg.reload(); await pg.wait_for_timeout(1200)
    await pg.evaluate("(N)=>{DB.guideDone=true;try{closeModal()}catch(e){}; const c=cls(); c.students=N; c.courses=[]; c.groups.sets=null; c.groups.mode='size'; c.groups.val=3; save(); setAbsent(['Bo','Gro']); renderAll(); showTab('grupper')}", N)
    await pg.wait_for_timeout(300)
    ok('tom side: tæller kun dem, der er her', '8 elever (til stede i dag) bliver til 3 grupper' in await pg.inner_text('#s-grupper'))
    for k in range(5):
      await pg.evaluate("document.querySelector('#s-grupper [data-gr=\"make\"]').click()"); await pg.wait_for_timeout(250)
      await pg.evaluate("try{document.querySelector('#modalCard .b.primary').click()}catch(e){}"); await pg.wait_for_timeout(250)
      sets=await pg.evaluate("cls().groups.sets")
      flat=[n for g in sets for n in g]
      ok(f'forslag {k+1}: fraværende er ikke med', 'Bo' not in flat and 'Gro' not in flat, sets)
      ok(f'forslag {k+1}: alle andre er med én gang', sorted(flat)==sorted([n for n in N if n not in ('Bo','Gro')]), sets)
    ok('8 til stede i grupper på 3 → 3 grupper', len(sets)==3, sets)
    ok('størrelse viser "= 3 grupper i dag"', '= 3 grupper i dag' in await pg.inner_text('#s-grupper'))
    t=await pg.inner_text('#s-grupper')
    ok('fraværende nævnes under grupperne', 'Fraværende i dag og ikke med i grupperne: Bo, Gro' in t, t[:400])
    ok('de står ikke som "Ikke i en gruppe"', 'Ikke i en gruppe' not in t)
    await pg.evaluate("document.querySelector('.grp-bar [data-gr=\"fix\"]')||null")
    # Bo kommer tilbage
    await pg.evaluate("setAbsent(['Gro']); renderGrupper()"); await pg.wait_for_timeout(200)
    t=await pg.inner_text('#s-grupper')
    ok('Bo tilbage: "Ikke i en gruppe: Bo" med Ret automatisk', 'Ikke i en gruppe: Bo' in t and await pg.locator('[data-gr="fix"]').count()==1, t[:400])
    await pg.click('[data-gr="fix"]'); await pg.wait_for_timeout(250)
    flat=await pg.evaluate("cls().groups.sets.flat()")
    ok('Ret automatisk sætter Bo ind, men ikke Gro', 'Bo' in flat and 'Gro' not in flat, flat)
    # alle fraværende
    await pg.evaluate("(N)=>{setAbsent(N); renderGrupper()}", N); await pg.wait_for_timeout(200)
    before=await pg.evaluate("JSON.stringify(cls().groups.sets)")
    await pg.evaluate("document.querySelector('#s-grupper [data-gr=\"make\"]').click()"); await pg.wait_for_timeout(250)
    await pg.evaluate("try{document.querySelector('#modalCard .b.primary').click()}catch(e){}"); await pg.wait_for_timeout(300)
    ok('alle fraværende: grupperne røres ikke', await pg.evaluate("JSON.stringify(cls().groups.sets)")==before)
    # antal grupper-tilstand
    await pg.evaluate("setAbsent(['Alva','Bo','Cira','Dino']); const G=cls().groups; G.mode='count'; G.val=2; save(); renderGrupper()"); await pg.wait_for_timeout(200)
    await pg.evaluate("document.querySelector('#s-grupper [data-gr=\"make\"]').click()"); await pg.wait_for_timeout(250)
    await pg.evaluate("try{document.querySelector('#modalCard .b.primary').click()}catch(e){}"); await pg.wait_for_timeout(300)
    sets=await pg.evaluate("cls().groups.sets")
    ok('antal grupper: 6 til stede i 2 grupper', len(sets)==2 and sorted(sum(sets,[]))==sorted(N[4:]), sets)
    # forløb
    await pg.evaluate("""()=>{setAbsent(['Hugo']); const c=cls(); c.courses=[{id:'k1',title:'Wild West',color:'#888',items:[{id:'i1',title:'L1',week:51,acts:['Gruppearbejde'],steps:[],hw:[],mats:[],links:[],msg:[],fm:[]}]}]; save(); showTab('forloeb'); flSel='k1'; renderForloeb()}""")
    await pg.evaluate("const g=courseGroupsNew(cls().courses[0],3); cls().courses[0].groups=g; save(); renderForloeb()"); await pg.wait_for_timeout(300)
    flat=await pg.evaluate("cls().courses[0].groups.sets.flat()")
    ok('forløbets nye grupper: uden fraværende', 'Hugo' not in flat and len(flat)==9, flat)
    t=await pg.inner_text('#s-forloeb')
    ok('forløb: fraværende nævnes, ikke "Ikke i en gruppe"', 'Fraværende i dag og ikke med: Hugo' in t and 'Ikke i en gruppe' not in t)
    await pg.evaluate("setAbsent([]); renderForloeb()"); await pg.wait_for_timeout(200)
    await pg.click('[data-cg="fix"]'); await pg.wait_for_timeout(250)
    ok('forløb: Fordel dem sætter Hugo ind igen', 'Hugo' in await pg.evaluate("cls().courses[0].groups.sets.flat()"))
    ok('ingen JavaScript-fejl (streng CSP)', not errs, errs)
    await b.close()
  print(f"RESULTAT {sum(R)} / {len(R)}")
asyncio.run(main())
