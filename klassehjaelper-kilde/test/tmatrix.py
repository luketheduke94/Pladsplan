# 🧩 Matrixgrupper (2.55). Kun opdigtede navne.
import asyncio, datetime as dt
from playwright.async_api import async_playwright
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, AXE_PATH, CHROME
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:400]))
CLEAN="async()=>{localStorage.clear(); if(window.indexedDB) await new Promise(r=>{const q=indexedDB.deleteDatabase('klassehjaelper_data');q.onsuccess=q.onerror=q.onblocked=r})}"
AXE=open(AXE_PATH).read()
AXEQ="async(sel)=>{const r=await axe.run(document.querySelector(sel),{resultTypes:['violations']});return r.violations.filter(v=>v.impact==='critical'||v.impact==='serious').map(v=>v.id+': '+v.nodes.slice(0,2).map(n=>n.target.join(' ')).join(' | '))}"
N=['Alva','Bo','Cira','Dino','Ebbe','Fie','Gry','Hugo','Iben','Jens','Kaj','Lis','Mads','Nanok','Olga','Pil','Rune','Siv','Tue','Ulla','Vagn','Walde']
SETS=[N[0:4],N[4:8],N[8:12],N[12:16],N[16:19],N[19:22]]   # 4,4,4,4,3,3
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    ctx=await b.new_context(viewport={'width':1366,'height':900}, bypass_csp=True); pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.clock.set_system_time(dt.datetime(2026,12,16,10,0)); await ctx.route('https://**', lambda r: r.abort())
    await pg.goto(U); await pg.wait_for_timeout(800); await pg.evaluate(CLEAN); await pg.reload(); await pg.wait_for_timeout(1200)
    await pg.evaluate("([N,S])=>{DB.guideDone=true;try{closeModal()}catch(e){}; const c=cls(); c.students=N; c.groups.sets=S; c.avoid=[]; save(); showTab('grupper'); renderGrupper();}", [N,SETS])
    await pg.wait_for_timeout(300)
    ok('ingen skift-knapper, før matrixgrupper er valgt', await pg.locator('.mx-seg').count()==0)
    await pg.evaluate("document.querySelector('.grp-bar details').open=true"); await pg.click('.grp-bar [data-gr="matrix"]'); await pg.wait_for_timeout(300)
    ok('🧩 Matrixgrupper i ⋯ viser matrixgrupperne', await pg.locator('.mx-seg [data-gr="matrix"].on').count()==1)
    M=await pg.evaluate("matrixOf(cls().groups.sets)")
    sizes=sorted(len(g) for g in M['sets'])
    ok('4 matrixgrupper (= største stamgruppe), næsten lige store', len(M['sets'])==4 and sizes[-1]-sizes[0]<=1, M['sets'])
    ok('alle 22 elever er med præcis én gang', sorted(sum(M['sets'],[]))==sorted(N))
    one=all(len({M['from'][n] for n in g})==len(g) for g in M['sets'])
    ok('højst én fra hver stamgruppe i hver matrixgruppe', one, M['sets'])
    ok('kortene hedder Matrixgruppe A–D og viser stamgruppen', 'Matrixgruppe A' in await pg.inner_text('#grpBody') and await pg.locator('#grpBody .mx-from').count()==22)
    ok('matrixgrupperne kan ikke rettes (ingen bytte/flyt)', await pg.locator('#grpBody [data-grn]').count()==0 and await pg.locator('#grpBody [data-grmove]').count()==0)
    ok('stamgrupperne er urørte', await pg.evaluate("JSON.stringify(cls().groups.sets)")==__import__('json').dumps(SETS,ensure_ascii=False).replace(', ',','))
    await pg.evaluate(AXE); ax=await pg.evaluate(AXEQ,'#grpBody'); ok('axe: Grupper med matrixgrupper', ax==[], ax)
    # tavlen
    await pg.click('[data-gr="board"]'); await pg.wait_for_timeout(300)
    bt=await pg.inner_text('#bdGrid')
    ok('📺 Vis for klassen viser matrixgrupperne', 'Matrixgruppe A' in bt and await pg.locator('#bdGrid .gcard').count()==4 and await pg.locator('#bdGrid .mx-from').count()==22, bt[:200])
    await pg.evaluate("closeBoard()")
    # tilbage til stamgrupper
    await pg.click('.mx-seg [data-gr="stam"]'); await pg.wait_for_timeout(200)
    ok('👥 Stamgrupper: de rigtige grupper igen (kan rettes)', await pg.locator('#grpBody .gcard').count()==6 and await pg.locator('#grpBody [data-grn]').count()==22)
    await pg.click('[data-gr="board"]'); await pg.wait_for_timeout(200)
    ok('tavlen viser stamgrupperne igen', await pg.locator('#bdGrid .gcard').count()==6 and await pg.locator('#bdGrid .mx-from').count()==0)
    await pg.evaluate("closeBoard()")
    # stabil: samme stamgrupper → samme matrixgrupper
    ok('samme stamgrupper giver de samme matrixgrupper', await pg.evaluate("JSON.stringify(matrixOf(cls().groups.sets).sets)")==__import__('json').dumps(M['sets'],ensure_ascii=False).replace(', ',','))
    # fravær
    await pg.evaluate("(()=>{['Alva','Ebbe'].forEach(n=>toggleAbsent(n)); })()"); await pg.wait_for_timeout(200)
    M2=await pg.evaluate("matrixOf(cls().groups.sets)")
    ok('fraværende er ikke med i matrixgrupperne', 'Alva' not in sum(M2['sets'],[]) and 'Ebbe' not in sum(M2['sets'],[]) and len(sum(M2['sets'],[]))==20)
    await pg.evaluate("(()=>{['Alva','Ebbe'].forEach(n=>toggleAbsent(n)); })()")
    # må ikke være sammen
    await pg.evaluate("(()=>{const m=matrixOf(cls().groups.sets); const g=m.sets[0]; cls().avoid=[[g[0],g[1]]]; save();})()")
    M3=await pg.evaluate("(()=>{const m=matrixOf(cls().groups.sets); return m.bad})()")
    ok('"må ikke være sammen" overholdes', M3==0, M3)
    # nye grupper slår matrix fra
    await pg.evaluate("renderGrupper()"); await pg.click('.mx-seg [data-gr="matrix"]'); await pg.wait_for_timeout(100)
    await pg.evaluate("cls().groups.sets=[['Alva','Bo'],['Cira','Dino']]; save(); renderGrupper()")
    ok('nye stamgrupper: matrixvisningen forsvinder', await pg.locator('.mx-seg').count()==0 and not await pg.evaluate("mxOn()"))
    # for få grupper
    await pg.evaluate("cls().groups.sets=[N=cls().students.slice()]; save(); renderGrupper()")
    await pg.evaluate("document.querySelector('.grp-bar details').open=true"); await pg.click('.grp-bar [data-gr="matrix"]'); await pg.wait_for_timeout(200)
    ok('én gruppe: besked i stedet for matrixgrupper', 'mindst to grupper' in await pg.inner_text('#toast') and await pg.locator('.mx-seg').count()==0)
    # mørkt tema
    await pg.evaluate("([S])=>{cls().groups.sets=S; cls().avoid=[]; cls().groups.mx={sig:groupsSig(S),on:true}; save(); renderGrupper(); document.documentElement.dataset.theme='dark'}", [SETS]); await pg.wait_for_timeout(200)
    ax=await pg.evaluate(AXEQ,'#grpBody .gcards'); ok('axe: mørkt tema', ax==[], ax)
    ok('ingen fejl i konsollen', not errs, errs)
    await b.close()
  print(f"RESULTAT {sum(R)} / {len(R)}")
asyncio.run(main())
