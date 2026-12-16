# 🤝 Gruppe-makkere (2.56). Kun opdigtede navne.
import asyncio, datetime as dt, json
from playwright.async_api import async_playwright
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, AXE_PATH, CHROME
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:400]))
CLEAN="async()=>{localStorage.clear(); if(window.indexedDB) await new Promise(r=>{const q=indexedDB.deleteDatabase('klassehjaelper_data');q.onsuccess=q.onerror=q.onblocked=r})}"
AXE=open(AXE_PATH).read()
AXEQ="async(sel)=>{const r=await axe.run(document.querySelector(sel),{resultTypes:['violations']});return r.violations.filter(v=>v.impact==='critical'||v.impact==='serious').map(v=>v.id+': '+v.nodes.slice(0,2).map(n=>n.target.join(' ')).join(' | '))}"
N=['Alva','Bo','Cira','Dino','Ebbe','Fie','Gry','Hugo','Iben','Jens','Kaj','Lis','Mads','Nanok']
SETS=[N[0:2],N[2:4],N[4:6],N[6:8],N[8:10],N[10:12],N[12:14]]   # 7 grupper
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    ctx=await b.new_context(viewport={'width':1366,'height':900}, bypass_csp=True); pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.clock.set_system_time(dt.datetime(2026,12,16,10,0)); await ctx.route('https://**', lambda r: r.abort())
    await pg.goto(U); await pg.wait_for_timeout(800); await pg.evaluate(CLEAN); await pg.reload(); await pg.wait_for_timeout(1200)
    await pg.evaluate("([N,S])=>{DB.guideDone=true;try{closeModal()}catch(e){}; const c=cls(); c.students=N; c.groups.sets=S; save(); showTab('grupper'); renderGrupper();}", [N,SETS])
    await pg.wait_for_timeout(300)
    ok('ingen gruppe-makkere fra start', await pg.locator('.gp-box').count()==0)
    await pg.evaluate("document.querySelector('.grp-bar details').open=true"); await pg.click('.grp-bar [data-gr="gpairNew"]'); await pg.wait_for_timeout(300)
    P=await pg.evaluate("gpairState().pairs")
    ok('7 grupper → 2 par og 1 trio', sorted(len(x) for x in P)==[2,2,3], P)
    ok('alle grupper er med præcis én gang', sorted(sum(P,[]))==list(range(7)), P)
    ok('linjen "Gruppe-makkere: …" vises', 'Gruppe-makkere' in await pg.inner_text('.gp-box'))
    ok('kortene viser makkeren (🤝 …)', await pg.locator('#grpBody .gp-tag').count()==7)
    ok('grupperne er urørte', await pg.evaluate("JSON.stringify(cls().groups.sets)")==json.dumps(SETS,ensure_ascii=False).replace(', ',','))
    await pg.evaluate(AXE); ax=await pg.evaluate(AXEQ,'#grpBody'); ok('axe: Grupper', ax==[], ax)
    # bland igen undgår de samme makkere
    key=lambda P:{f"{min(a,b)}|{max(a,b)}" for p in P for i,a in enumerate(p) for b in p[i+1:]}
    await pg.click('.gp-box [data-gr="gpairNew"]'); await pg.wait_for_timeout(200)
    P2=await pg.evaluate("gpairState().pairs")
    ok('🔀 Bland igen: ingen makkere fra sidst', not (key(P)&key(P2)), (P,P2))
    # tavlen
    await pg.click('[data-gr="gpairBoard"]'); await pg.wait_for_timeout(300)
    ok('📺 På tavlen: makkerne som kasser med navnene', await pg.locator('#bdGrid .gpair').count()==3 and await pg.locator('#bdGrid .gmc').count()==7 and 'Nanok' in await pg.inner_text('#bdGrid'))
    ax=await pg.evaluate(AXEQ,'#bdGrid'); ok('axe: tavlen', ax==[], ax)
    await pg.evaluate("closeBoard()")
    # fravær: en gruppe uden nogen her er ikke med
    await pg.evaluate("(()=>{['Alva','Bo'].forEach(n=>toggleAbsent(n)); })()")
    P3=await pg.evaluate("gpairMake(cls().groups.sets)")
    ok('en gruppe, hvor alle er fraværende, er ikke med', 0 not in sum(P3,[]) and len(sum(P3,[]))==6, P3)
    await pg.evaluate("(()=>{['Alva','Bo'].forEach(n=>toggleAbsent(n)); })()")
    # nye grupper: makkerne forsvinder
    await pg.evaluate("cls().groups.sets=[['Alva','Bo'],['Cira','Dino']]; save(); renderGrupper()")
    ok('nye grupper: gruppe-makkerne forsvinder', await pg.locator('.gp-box').count()==0 and await pg.locator('.gp-tag').count()==0)
    # ✕ fjerner
    await pg.evaluate("document.querySelector('.grp-bar details').open=true"); await pg.click('.grp-bar [data-gr="gpairNew"]'); await pg.wait_for_timeout(200)
    ok('to grupper → ét par', await pg.evaluate("gpairState().pairs")==[[0,1]])
    await pg.click('[data-gr="gpairOff"]'); await pg.wait_for_timeout(200)
    ok('✕ fjerner gruppe-makkerne', await pg.locator('.gp-box').count()==0 and not await pg.evaluate("cls().groups.gpair"))
    # én gruppe
    await pg.evaluate("cls().groups.sets=[cls().students.slice()]; save(); renderGrupper()")
    await pg.evaluate("document.querySelector('.grp-bar details').open=true"); await pg.click('.grp-bar [data-gr="gpairNew"]'); await pg.wait_for_timeout(200)
    ok('én gruppe: besked', 'mindst to grupper' in await pg.inner_text('#toast'))
    # ødelagte data
    await pg.evaluate("([S])=>{cls().groups.sets=S; cls().groups.gpair={sig:groupsSig(S),pairs:[[0,99],'x',[1,2]]}; save(); renderGrupper();}", [SETS])
    ok('ødelagte makkere i data giver ingen fejl', await pg.evaluate("JSON.stringify(gpairState().pairs)")=='[[1,2]]')
    ok('ingen fejl i konsollen', not errs, errs)
    await b.close()
  print(f"RESULTAT {sum(R)} / {len(R)}")
asyncio.run(main())
