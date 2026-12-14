# Arbejdsform ved programpunkterne (2.47, idé 1). Kun opdigtede navne.
import asyncio, datetime as dt
from playwright.async_api import async_playwright
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, PP_DIST, AXE_PATH, CHROME, FIX
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:400]))
CLEAN="async()=>{localStorage.clear(); if(window.indexedDB) await new Promise(r=>{const q=indexedDB.deleteDatabase('klassehjaelper_data');q.onsuccess=q.onerror=q.onblocked=r})}"
N=['Alva','Bo','Cira','Dino','Ebbe','Fie','Gro','Hugo','Iben','Jon','Kaja','Lars']
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    ctx=await b.new_context(viewport={'width':1300,'height':900}); pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.clock.set_system_time(dt.datetime(2026,12,10,10,0)); await ctx.route('https://**', lambda r: r.abort())
    await pg.goto(U); await pg.wait_for_timeout(800); await pg.evaluate(CLEAN); await pg.reload(); await pg.wait_for_timeout(1200)
    await pg.evaluate("(N)=>{DB.guideDone=true;try{closeModal()}catch(e){}; const c=cls(); c.students=N; c.courses=[]; c.avoid=[]; c.together=[]; c.groups.sets=null; c.groups.hist={}; c.pairs.cur=null; c.pairs.hist={}; day().program=[]; save(); renderAll(); showTab('timen')}", N)
    # forslag ud fra teksten
    D=await pg.evaluate("""()=>['Pararbejde: læs teksten','Arbejd to og to','Grupper på 3: plakat','Individuelt arbejde','Gruppearbejde','Oplæsning','5-mandsgrupper'].map(t=>wfDetect(t))""")
    ok('forslag: par', D[0]=={'k':'par'} and D[1]=={'k':'par'}, D)
    ok('forslag: grupper på 3', D[2]=={'k':'grp','n':3}, D)
    ok('forslag: individuelt', D[3]=={'k':'solo'}, D)
    ok('forslag: gruppearbejde uden størrelse', D[4]=={'k':'grp'}, D)
    ok('intet forslag ved oplæsning', D[5] is None, D)
    ok('forslag: 5-mandsgrupper', D[6]=={'k':'grp','n':5}, D)
    await pg.evaluate("day().program=[{t:'Pararbejde',min:10,done:false},{t:'Oplæsning',min:5,done:false},{t:'Grupper på 3',min:15,done:false}]; save(); renderDash()")
    ok('chip med forslag ved punktet', await pg.locator('.prog li[data-i="0"] .pg-wf.sug').count()==1 and '👥 Par' in await pg.inner_text('.prog li[data-i="0"] .pg-wf'))
    ok('tom chip ved punkt uden arbejdsform', await pg.locator('.prog li[data-i="1"] .pg-wf.empty').count()==1)
    ok('chip viser grupper på 3', '👪 Grupper på 3' in await pg.inner_text('.prog li[data-i="2"] .pg-wf'))
    # menuen
    await pg.click('.prog li[data-i="1"] [data-pgi="wf"]'); await pg.wait_for_timeout(200)
    ok('menuen åbner', await pg.locator('#modal.on [data-wfk]').count()==4)
    await pg.click('#modal [data-wfk="grp"]'); await pg.wait_for_timeout(100)
    ok('grupper giver størrelse og kilde', await pg.locator('#modal [data-wfn]').count()==5 and await pg.locator('#modal input[name="wfsrc"]').count()==4)
    await pg.click('#modal [data-wfn="4"]'); await pg.check('#modal input[value="new"]'); await pg.click('#modal [data-x="1"]'); await pg.wait_for_timeout(200)
    w=await pg.evaluate("day().program[1].wf")
    ok('valget gemmes på punktet', w=={'k':'grp','n':4,'src':'new'}, w)
    ok('chip uden stiplet kant efter valg', await pg.locator('.prog li[data-i="1"] .pg-wf.sug').count()==0)
    await pg.click('.prog li[data-i="0"] [data-pgi="wf"]'); await pg.click('#modal [data-wfk="none"]'); await pg.click('#modal [data-x="1"]'); await pg.wait_for_timeout(200)
    ok('"Ingen" fjerner forslaget', await pg.evaluate("day().program[0].wf")=={'k':'none'} and await pg.locator('.prog li[data-i="0"] .pg-wf.empty').count()==1)
    # ▶: nye grupper på 4 med fravær
    await pg.evaluate("day().absent=['Bo','Lars']; save()")
    await pg.evaluate("progPlay(1)"); await pg.wait_for_timeout(500)
    G=await pg.evaluate("cls().groups.sets")
    ok('nye grupper er gemt som klassens grupper (uden de fraværende)', G and sum(len(g) for g in G)==10 and 'Bo' not in sum(G,[]), G)
    pres=[ [n for n in g if n not in ('Bo','Lars')] for g in G]
    ok('fremmødte er fordelt i grupper på 4 (3–5)', all(3<=len(g)<=5 for g in pres) and len(G)==3, G)
    ok('nye grupper tæller i historikken', await pg.evaluate("Object.keys(cls().groups.hist).length")>0)
    ok('tavlen viser timer, program og grupper', set(await pg.evaluate("bdShow"))>={'timer','prog','grp'} and await pg.locator('#board .gmc').count()==3, [await pg.evaluate("bdShow"), await pg.locator('#board .gmc').count()])
    ok('timeren kører', await pg.evaluate("TM.run"))
    ok('👥 Grupper i I timen viser punktets grupper', await pg.evaluate("groupsNow().sets.length")==3)
    await pg.evaluate("closeBoard(); timerSet(60)")
    # par fra nye
    await pg.evaluate("day().program[0].wf={k:'par',src:'new'}; save()")
    await pg.evaluate("progPlay(0)"); await pg.wait_for_timeout(500)
    P=await pg.evaluate("cls().pairs.cur")
    ok('par uden fraværende', P and all('Bo' not in g and 'Lars' not in g for g in P) and sum(len(g) for g in P)==10, P)
    ok('tavlen viser makkerne', await pg.locator('#board .gmc').count()==len(P) and 'Makkere' in await pg.inner_text('#board'))
    await pg.evaluate("closeBoard(); timerSet(60)")
    # klassens grupper (cur)
    before=await pg.evaluate("JSON.stringify(cls().groups.sets)")
    await pg.evaluate("day().program[2].wf={k:'grp',n:3,src:'cur'}; save(); progPlay(2)"); await pg.wait_for_timeout(400)
    ok('"klassens grupper" ændrer ikke grupperne', await pg.evaluate("JSON.stringify(cls().groups.sets)")==before)
    await pg.evaluate("closeBoard(); timerSet(60)")
    # forløbets faste grupper
    await pg.evaluate("""()=>{cls().courses=[{id:'k1',title:'Sci-fi',color:'#888',items:[{id:'i1',title:'Uge 50',week:50,acts:['Læs'],steps:[],hw:[],mats:[],links:[],msg:[],fm:[]}],groups:{sets:[['Alva','Bo','Cira'],['Dino','Ebbe','Fie'],['Gro','Hugo','Iben'],['Jon','Kaja','Lars']],round:0}}]; day().program[2].wf={k:'grp',src:'course'}; save(); progPlay(2)}"""); await pg.wait_for_timeout(400)
    ok('forløbets faste grupper på tavlen', await pg.locator('#board .gmc').count()==4 and 'Sci-fi' in await pg.inner_text('#board'))
    ok('fraværende er taget ud af forløbets grupper', await pg.evaluate("groupsNow().sets.flat().includes('Bo')")==False)
    await pg.evaluate("closeBoard(); timerSet(60)")
    # pladsplanen: uden pladsplan → nye grupper og besked
    await pg.evaluate("day().program[2].wf={k:'grp',n:3,src:'seat'}; save(); progPlay(2)"); await pg.wait_for_timeout(1500)
    ok('uden pladsplan: nye grupper i stedet (3-mandsgrupper af de 10 fremmødte)', await pg.evaluate("cls().groups.sets.length")==3 and 'Lars' not in await pg.evaluate("cls().groups.sets.flat()"), await pg.evaluate("cls().groups.sets"))
    await pg.evaluate("closeBoard(); timerSet(60)")
    # sidst brugte kilde huskes
    ok('sidst brugte kilde huskes', await pg.evaluate("wfSrcOf({k:'grp'})")=='seat')
    # individuelt
    await pg.evaluate("day().program.push({t:'Individuelt: skriv',min:5,done:false}); save(); progPlay(3)"); await pg.wait_for_timeout(300)
    ok('individuelt: ingen grupper på tavlen', 'grp' not in await pg.evaluate("bdShow"))
    await pg.evaluate("closeBoard(); timerSet(60)")
    # punkter uden wf virker som før
    await pg.evaluate("day().program.push({t:'Oplæsning',min:5,done:false}); save(); progPlay(4)"); await pg.wait_for_timeout(300)
    ok('punkt uden arbejdsform: timer og program', 'grp' not in await pg.evaluate("bdShow") and {'timer','prog'}<=set(await pg.evaluate("bdShow")), await pg.evaluate("bdShow"))
    await pg.evaluate("closeBoard(); timerSet(60)")
    # overførsel fra forløb: forslaget kommer fra teksten
    await pg.evaluate("""()=>{day().program=[]; cls().courses[0].items[0].acts=['Torsdag\\n1. Pararbejde (10 min): Læs teksten']; save(); courseToProgram(cls().courses[0],[cls().courses[0].items[0]],true)}""")
    ok('punkt fra forløb får forslag', await pg.evaluate("wfOf(day().program[0])")=={'k':'par'})
    # validering og rensning
    v=await pg.evaluate("""()=>{const d=JSON.parse(JSON.stringify(DB)); d.classes[0].days[today()].program[0].wf='x'; return validateKH(d)}""")
    ok('validering afviser forkert arbejdsform', v is not None and v != [] and v != '', v)
    ok('ukendt arbejdsform ignoreres', await pg.evaluate("wfOf({t:'Oplæsning',wf:{k:'<img>'}})") is None)
    ok('ingen fejl', not errs, errs)
    await pg.evaluate("showTab('timen')"); await pg.wait_for_timeout(200)
    await pg.evaluate("day().program=[{t:'Pararbejde: læs',min:10,done:false},{t:'Grupper på 4',min:15,done:false,wf:{k:'grp',n:4,src:'new'}},{t:'Oplæsning',min:5,done:false}]; save(); renderDash()")
    await pg.locator('#wProg').screenshot(path='arbejdsform.png')
    await b.close()
  print(f"RESULTAT {sum(R)} / {len(R)}")
asyncio.run(main())
