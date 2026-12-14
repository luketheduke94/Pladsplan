# Grupper: ryddet knaprække og ingen runder (2.50). Kun opdigtede navne.
import asyncio, datetime as dt
from playwright.async_api import async_playwright
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, PP_DIST, AXE_PATH, CHROME, FIX
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:400]))
CLEAN="async()=>{localStorage.clear(); if(window.indexedDB) await new Promise(r=>{const q=indexedDB.deleteDatabase('klassehjaelper_data');q.onsuccess=q.onerror=q.onblocked=r})}"
AXE=open(AXE_PATH).read()
AXEQ="async(sel)=>{const r=await axe.run(document.querySelector(sel),{resultTypes:['violations']});return r.violations.filter(v=>v.impact==='critical'||v.impact==='serious').map(v=>v.id+': '+v.nodes.slice(0,2).map(n=>n.target.join(' ')).join(' | '))}"
N=['Alva','Bo','Cira','Dino','Ebbe','Fie','Gro','Hugo']
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    ctx=await b.new_context(viewport={'width':1300,'height':900}, bypass_csp=True); pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.clock.set_system_time(dt.datetime(2026,12,14,10,0)); await ctx.route('https://**', lambda r: r.abort())
    await pg.goto(U); await pg.wait_for_timeout(800); await pg.evaluate(CLEAN); await pg.reload(); await pg.wait_for_timeout(1200)
    await pg.evaluate("(N)=>{DB.guideDone=true;try{closeModal()}catch(e){}; const c=cls(); c.students=N; c.courses=[]; c.groups.sets=null; c.groups.saved=[]; save(); renderAll(); showTab('grupper')}", N)
    await pg.wait_for_timeout(300)
    await pg.click('[data-gr="make"]'); await pg.wait_for_timeout(400)
    bar=pg.locator('.grp-bar')
    ok('én knaprække', await bar.count()==1 and await pg.locator('#s-grupper .toolbar-s').count()==0)
    vis=await bar.evaluate("e=>[...e.children].filter(x=>x.matches('button')).map(x=>x.dataset.gr)")
    ok('synlige knapper: Nye grupper, Vis for klassen, Gem', vis==['make','board','save'], vis)
    ok('kun én fyldt knap (Nye grupper)', await bar.locator('.b.primary').count()==1 and await bar.locator('.b.primary[data-gr="make"]').count()==1)
    menu=await bar.evaluate("e=>[...e.querySelectorAll('.menu-pop button')].map(x=>x.dataset.gr)")
    ok('⋯ har Hvem fremlægger, Hvorfor, Del og Udskriv øverst', menu[:4]==['present','why','share','print'], menu)
    ok('⋯ har resten', all(k in menu for k in ['addG','fromSeats','hist','cl','clear']), menu)
    st=await pg.inner_text('.grp-status')
    ok('status som tekst: Ikke gemt endnu', 'Ikke gemt endnu' in st, st)
    txt=await pg.inner_text('#s-grupper')
    ok('ingen runder i Grupper', 'unde' not in txt.replace('Grundl','') or 'Runde' not in txt, txt[:300])
    ok('ingen runde-knapper', await pg.locator('[data-gr="round"],[data-gr="back"]').count()==0)
    # alle menuens knapper virker
    for k in ['present','why','share','print']:
      await pg.evaluate("k=>{document.querySelector('.grp-bar details').open=true; window.print=()=>{}; document.querySelector('.grp-bar [data-gr=\"'+k+'\"]').click()}", k); await pg.wait_for_timeout(300)
      opened=await pg.evaluate("!!document.querySelector('#modal.on, #modal[open], .modal.on, .big-pick') || document.querySelectorAll('.toast').length>0")
      ok(f'⋯ {k} gør noget', opened or k=='print')
      await pg.evaluate("try{closeModal()}catch(e){}; document.querySelectorAll('.big-pick').forEach(e=>e.remove())"); await pg.wait_for_timeout(150)
    # gem
    await pg.click('.grp-bar > [data-gr="save"]'); await pg.wait_for_timeout(300)
    await pg.fill('#svName','Engelsk-grupper'); await pg.click('#modalCard [data-x="1"]'); await pg.wait_for_timeout(400)
    ok('efter gem: status "Gemt som"', 'Gemt som “Engelsk-grupper”' in await pg.inner_text('.grp-status'))
    ok('efter gem: Gem-knappen er væk', await pg.locator('.grp-bar > [data-gr="save"]').count()==0)
    ok('efter gem: "Gem under et andet navn" i ⋯', await pg.locator('.grp-bar .menu-pop [data-gr="save"]').count()==1)
    # tavlen
    r0=await pg.evaluate("cls().groups.round")
    await pg.evaluate("cls().groups.roles=cls().groups.roles&&cls().groups.roles.length?cls().groups.roles:[{i:'🗣',n:'Ordstyrer'}]; cls().groups.showRoles=true; save()")
    await pg.click('.grp-bar [data-gr="board"]'); await pg.wait_for_timeout(400)
    bt=await pg.inner_text('#board')
    ok('tavlen: ingen runde', 'runde' not in bt.lower() and await pg.locator('[data-gbd="round"]').count()==0, bt[:200])
    await pg.keyboard.press('n'); await pg.wait_for_timeout(200)
    ok('N på tavlen skifter ikke roller', await pg.evaluate("cls().groups.round")==r0)
    await pg.evaluate("closeBoard()")
    # forløb: ingen runde-knap, ingen automatisk runde pr. lektion
    await pg.evaluate("""()=>{cls().courses=[{id:'k1',title:'Wild West',color:'#888',items:[{id:'i1',title:'L1',week:51,acts:['Gruppearbejde'],steps:[],hw:[],mats:[],links:[],msg:[],fm:[]},{id:'i2',title:'L2',week:51,acts:['Gruppearbejde'],steps:[],hw:[],mats:[],links:[],msg:[],fm:[]}],groups:{sets:[['Alva','Bo'],['Cira','Dino']],round:0,lastItem:'i1'}}]; save(); showTab('forloeb'); flSel='k1'; renderForloeb()}""")
    await pg.wait_for_timeout(400)
    ft=await pg.inner_text('#s-forloeb')
    ok('forløbets gruppekort uden runde', 'runde' not in ft.lower() and await pg.locator('[data-cg="round"]').count()==0, ft[:300])
    await pg.evaluate("itemGroups(cls().courses[0], cls().courses[0].items[1])"); await pg.wait_for_timeout(300)
    ok('ny lektion skifter ikke rollerne', await pg.evaluate("cls().courses[0].groups.round")==0)
    await pg.evaluate("closeBoard()")
    # gamle data med runde > 0 kan stadig åbnes
    await pg.evaluate("cls().groups.round=3; save(); showTab('grupper')"); await pg.wait_for_timeout(300)
    ok('gamle data med runder vises uden fejl', await pg.locator('.grp-bar').count()==1)
    # gemte grupper hentet en anden dag skifter ikke roller
    await pg.evaluate("()=>{const G=cls().groups; G.saved[0].lastUsed='2026-12-01'; G.saved[0].round=0; save(); renderGrupper()}"); await pg.wait_for_timeout(200)
    await pg.evaluate("document.querySelector('[data-grsv=\"use\"]').click()"); await pg.wait_for_timeout(400)
    await pg.evaluate("try{document.querySelector('#modalCard .b.primary, #modalCard [data-x=\"1\"]').click()}catch(e){}"); await pg.wait_for_timeout(400)
    ok('gemte grupper en anden dag: rollerne skifter ikke', await pg.evaluate("cls().groups.saved[0].round")==0 and await pg.evaluate("cls().groups.saved[0].lastUsed")=='2026-12-14')
    # tilgængelighed i begge temaer
    await pg.add_script_tag(content=AXE)
    for th in ['light','dark']:
      await pg.evaluate("t=>{document.documentElement.dataset.theme=t}", th); await pg.mouse.move(2,890); await pg.wait_for_timeout(200)
      a=await pg.evaluate(AXEQ,'#s-grupper')
      ok(f'[{th}] axe uden alvorlige fund i Grupper', not a, a)
    # telefon
    await pg.set_viewport_size({'width':390,'height':844}); await pg.wait_for_timeout(300)
    w=await pg.evaluate("Math.max(...[...document.querySelectorAll('.grp-bar > *')].map(e=>e.getBoundingClientRect().right))")
    ok('telefon: knaprækken holder sig på skærmen', w<=392, w)
    ok('ingen JavaScript-fejl', not errs, errs)
    await b.close()
  print(f"RESULTAT {sum(R)} / {len(R)}")
asyncio.run(main())
