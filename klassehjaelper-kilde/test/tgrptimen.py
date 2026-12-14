# 👥 Grupper som modul i I timen (2.47, idé 6). Kun opdigtede navne.
import asyncio, datetime as dt
from playwright.async_api import async_playwright
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, PP_DIST, AXE_PATH, CHROME, FIX
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:400]))
CLEAN="async()=>{localStorage.clear(); if(window.indexedDB) await new Promise(r=>{const q=indexedDB.deleteDatabase('klassehjaelper_data');q.onsuccess=q.onerror=q.onblocked=r})}"
N=['Alva','Bo','Cira','Dino','Ebbe','Fie','Gro','Hugo']
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    ctx=await b.new_context(viewport={'width':1300,'height':900}); pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.clock.set_system_time(dt.datetime(2026,12,10,10,0)); await ctx.route('https://**', lambda r: r.abort())
    await pg.goto(U); await pg.wait_for_timeout(800); await pg.evaluate(CLEAN); await pg.reload(); await pg.wait_for_timeout(1200)
    await pg.evaluate("(N)=>{DB.guideDone=true;try{closeModal()}catch(e){}; const c=cls(); c.students=N; c.courses=[]; c.groups.sets=null; day().program=[]; save(); renderAll(); showTab('timen')}", N)
    await pg.wait_for_timeout(300)
    ok('👥 Grupper står i "Vælg moduler"', await pg.locator('[data-dpick="grp"]').count()==1)
    ok('ikke slået til fra start', await pg.locator('#wGrp').count()==0)
    ok('ikke med i Enkel opsætning', await pg.evaluate("DEFAULT_DASH.every(m=>m.t!=='grp')"))
    await pg.click('[data-dpick="grp"]'); await pg.wait_for_timeout(300)
    ok('modulet kan vælges', await pg.locator('#wGrp').count()==1)
    ok('tomt modul viser vejledning', 'Ingen grupper endnu' in await pg.inner_text('#wGrp'))
    await pg.evaluate("(N)=>{cls().groups.sets=[N.slice(0,4),N.slice(4)]; save(); renderDash()}", N)
    t=await pg.inner_text('#wGrp')
    ok('viser klassens grupper', 'Alva' in t and 'Hugo' in t and t.count('Gruppe')>=2, t)
    ok('to knapper', await pg.locator('#wGrp [data-gmod]').count()==2)
    # fravær
    await pg.evaluate("day().absent=['Bo']; save(); renderDash()")
    ok('fraværende er nedtonet', await pg.locator('#wGrp .gmc-n.away').count()==1)
    await pg.evaluate("day().absent=[]; save()")
    # forløbets grupper i en uge med forløb
    await pg.evaluate("""()=>{cls().courses=[{id:'k1',title:'Sci-fi',color:'#888',items:[{id:'i1',title:'Uge 50',week:50,acts:['Læs'],steps:[],hw:[],mats:[],links:[],msg:[],fm:[]}],groups:{sets:[['Alva','Ebbe'],['Bo','Fie'],['Cira','Gro'],['Dino','Hugo']],round:0}}]; save(); renderDash()}""")
    t=await pg.inner_text('#wGrp')
    ok('skifter til forløbets grupper med forløbets navn', 'Sci-fi' in t and await pg.locator('#wGrp .gmc').count()==4, t)
    v=await pg.evaluate("vikarHtml(today(),{groups:true})")
    ok('vikarsiden viser stadig forløbets grupper', 'Grupper – Sci-fi' in v and 'Ebbe' in v)
    await pg.click('#wGrp [data-gmod="board"]'); await pg.wait_for_timeout(300)
    ok('📺 åbner tavlen med forløbets grupper', await pg.locator('#board.on').count()==1 and 'Sci-fi' in await pg.inner_text('#board') and await pg.locator('#board .gcard').count()==4)
    await pg.evaluate("closeBoard()"); await pg.wait_for_timeout(200)
    await pg.click('#wGrp [data-gmod="edit"]'); await pg.wait_for_timeout(300)
    ok('✏️ ved forløbets grupper åbner forløbet', await pg.evaluate("curTab")=='forloeb' and await pg.evaluate("flSel")=='k1')
    # uge uden forløb → klassens grupper, også på vikarsiden
    await pg.evaluate("cls().courses[0].items[0].week=40; save(); showTab('timen')"); await pg.wait_for_timeout(200)
    t=await pg.inner_text('#wGrp')
    ok('uden forløb i ugen: klassens grupper', 'Sci-fi' not in t and await pg.locator('#wGrp .gmc').count()==2)
    v=await pg.evaluate("vikarHtml(today(),{groups:true})")
    ok('vikarsiden: klassens grupper', 'Gruppe 1' in v and 'Sci-fi' not in v)
    await pg.click('#wGrp [data-gmod="board"]'); await pg.wait_for_timeout(300)
    ok('📺 med klassens grupper', await pg.locator('#board .gcard').count()==2)
    await pg.evaluate("closeBoard()")
    await pg.click('#wGrp [data-gmod="edit"]'); await pg.wait_for_timeout(200)
    ok('✏️ åbner Grupper', await pg.evaluate("curTab")=='grupper')
    # nye grupper → modulet tegnes igen
    await pg.evaluate("(N)=>{groupsCommit([N.slice(0,2),N.slice(2,5),N.slice(5)]); save(); showTab('timen')}", N); await pg.wait_for_timeout(200)
    ok('modulet følger nye grupper', await pg.locator('#wGrp .gmc').count()==3)
    # roller
    await pg.evaluate("cls().groups.showRoles=true; save(); renderDash()")
    ok('roller vises som ikoner', await pg.locator('#wGrp .gmc-n small').count()>0)
    # lange navne holder sig i kortet
    await pg.evaluate("cls().students.push('Maximiliana-Kristoffersen'); cls().groups.sets[0].push('Maximiliana-Kristoffersen'); save(); renderDash()")
    over=await pg.evaluate("[...document.querySelectorAll('#wGrp .gmc')].some(c=>c.scrollWidth>c.clientWidth+1)")
    ok('navnene stikker ikke ud af kortene', not over)
    await pg.evaluate("document.documentElement.dataset.theme='dark'"); await pg.wait_for_timeout(100)
    await pg.locator('#wGrp').scroll_into_view_if_needed(); await pg.locator('#wGrp').screenshot(path='grp_timen.png')
    ok('ingen fejl', not errs, errs)
    await b.close()
  print(f"RESULTAT {sum(R)} / {len(R)}")
asyncio.run(main())
