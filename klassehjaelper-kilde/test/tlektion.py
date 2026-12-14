# Skemaet åbner dagens lektion (idé 3) og noter efter lektionen (idé 5) – 2.47. Kun opdigtede navne og initialer.
import asyncio, datetime as dt
from playwright.async_api import async_playwright
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, PP_DIST, AXE_PATH, CHROME, FIX
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:400]))
CLEAN="async()=>{localStorage.clear(); if(window.indexedDB) await new Promise(r=>{const q=indexedDB.deleteDatabase('klassehjaelper_data');q.onsuccess=q.onerror=q.onblocked=r})}"
IT="(id,w,acts)=>({id,title:'Uge '+w,week:w,acts,steps:[],hw:[],mats:[],links:[],msg:[],fm:[],notes:[]})"
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    ctx=await b.new_context(viewport={'width':1300,'height':900}); pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    await ctx.route('https://**', lambda r: r.abort())
    # torsdag 10. dec. 2026 kl. 10:05 (uge 50)
    await pg.clock.set_system_time(dt.datetime(2026,12,10,10,5))
    await pg.goto(U); await pg.wait_for_timeout(800); await pg.evaluate(CLEAN); await pg.reload(); await pg.wait_for_timeout(1200)
    await pg.evaluate("""(IT)=>{const it=eval(IT); DB.guideDone=true;try{closeModal()}catch(e){}; cls().name='6. klasse'; cls().students=['Ada','Bo','Cille'];
      DB.classes.push(normalizeClass({id:'c7',name:'7. klasse',students:['Dan']}));
      cls().courses=[{id:'k1',title:'Sci-fi',fag:'Engelsk',color:'#888',items:[it('i0',49,['Læs kap. 1']),it('i1',50,['Torsdag\\n1. Opstart (5 min)\\n2. Læs kap. 2 (20 min)\\n3. Skriv (15 min)']),it('i2',51,['Læs kap. 3'])]},
                     {id:'k2',title:'Grammatik',fag:'Engelsk',color:'#888',items:[it('g1',50,['Verber'])]},
                     {id:'k3',title:'Historie',fag:'Historie',color:'#888',items:[it('h1',50,['Vikinger'])]}];
      DB.myskema={lessons:[{d:4,s:'10:00',e:'10:45',k:'6KL',f:'ENG',t:'ABC'},{d:4,s:'11:00',e:'11:45',k:'7KL',f:'DAN',t:'ABC'}],me:'ABC',blok:[],map:{},auto:false};
      day().program=[]; save(); renderAll(); showTab('timen')}""", IT)
    await pg.wait_for_timeout(300)
    t=await pg.inner_text('#skemaNow')
    ok('Nu-linjen viser forløbet og dagens lektion', 'Sci-fi, uge 50 torsdag' in t, t)
    ok('"📋 Hent lektionen", når programmet er tomt', await pg.locator('#skemaNow [data-skfetch]').count()==1)
    ok('▾ ved to forløb i faget', await pg.locator('#skemaNow [data-skcpick]').count()==1)
    await pg.click('#skemaNow [data-skfetch]'); await pg.wait_for_timeout(300)
    P=await pg.evaluate("day().program.map(p=>p.t)")
    ok('lektionen hentes ind i programmet', P==['Opstart','Læs kap. 2','Skriv'], P)
    ok('programmet husker lektionen', await pg.evaluate("day().src")=={'cid':'k1','iid':'i1'})
    ok('knappen forsvinder, når programmet har punkter', await pg.locator('#skemaNow [data-skfetch]').count()==0)
    await pg.click('#skemaNow [data-sklesson]'); await pg.wait_for_timeout(500)
    ok('klik åbner forløbet ved dagens lektion', await pg.evaluate("curTab")=='forloeb' and await pg.evaluate("flSel")=='k1' and await pg.locator('#flBody [data-it="i1"].it-hl').count()==1)
    await pg.evaluate("showTab('timen')"); await pg.wait_for_timeout(200)
    # vælg det andet forløb
    await pg.click('#skemaNow [data-skcpick]'); await pg.wait_for_timeout(200)
    await pg.click('#modal [data-skc="k2"]'); await pg.wait_for_timeout(200)
    ok('lærerens valg huskes for holdet', await pg.evaluate("DB.myskema.course")=={'6KL|ENG':'k2'} and 'Grammatik' in await pg.inner_text('#skemaNow'))
    ok('"Hent fra mit skema" bruger valget', await pg.evaluate("skCourseFor('ENG',new Date(),'6KL').id")=='k2')
    await pg.evaluate("DB.myskema.course={}; save(); skemaStrip()")
    # intet forløb: ingen tilføjelse
    await pg.evaluate("DB.myskema.lessons[0].f='TYS'; save(); skemaStrip()")
    t=await pg.inner_text('#skemaNow')
    ok('intet forløb: intet ekstra i Nu-linjen', '📚' not in t and 'Nu:' in t, t)
    await pg.evaluate("DB.myskema.lessons[0].f='ENG'; save(); skemaStrip()")
    # anden klasse: klik skifter klasse
    await pg.clock.set_system_time(dt.datetime(2026,12,10,11,5)); await pg.evaluate("skemaStrip()")
    await pg.evaluate("DB.classes[1].courses=[{id:'d1',title:'Noveller',fag:'Dansk',color:'#888',items:[eval(arguments[0])('n1',50,['Læs'])]}]".replace("arguments[0]",repr(IT)))
    await pg.evaluate("skemaStrip()")
    t=await pg.inner_text('#skemaNow')
    ok('7. klasses time viser 7. klasses forløb', 'Noveller' in t and await pg.locator('#skemaNow [data-skfetch]').count()==0, t)
    await pg.click('#skemaNow [data-sklesson]'); await pg.wait_for_timeout(500)
    ok('klik skifter til 7. klasse og åbner forløbet', await pg.evaluate("cls().name")=='7. klasse' and await pg.evaluate("flSel")=='d1')
    await pg.evaluate("switchClass(0); showTab('timen')"); await pg.clock.set_system_time(dt.datetime(2026,12,10,10,40)); await pg.wait_for_timeout(200)
    # ---- noter efter lektionen
    await pg.click('.prog li[data-i="0"] [data-pgi="done"]'); await pg.click('.prog li[data-i="1"] [data-pgi="done"]'); await pg.wait_for_timeout(100)
    ok('ingen note-tilbud før sidste punkt', 'note' not in (await pg.inner_text('#toast')).lower())
    await pg.click('.prog li[data-i="2"] [data-pgi="done"]'); await pg.wait_for_timeout(300)
    ok('sidste punkt: "📝 Skriv en note til lektionen"', '📝 Skriv en note til lektionen' in await pg.inner_text('#toast'))
    await pg.click('#toast button:has-text("Skriv en note")'); await pg.wait_for_timeout(200)
    ok('feltet siger: om lektionen, ikke om elever', 'ikke om enkelte elever' in await pg.inner_text('#modal'))
    await pg.fill('#lnText','Nåede ikke kapitel 3 – start der'); await pg.click('#modal [data-x="1"]'); await pg.wait_for_timeout(200)
    ok('noten gemmes med dato i lektionens noter', await pg.evaluate("cls().courses[0].items[1].notes")==['📝 10/12: Nåede ikke kapitel 3 – start der'])
    # tag med til næste gang
    await pg.evaluate("day().program[2].done=false; save()")
    await pg.evaluate("lessonNoteModal()"); await pg.wait_for_timeout(200)
    ok('ikke-nåede punkter vises', await pg.locator('#modal [data-lnleft]').count()==1)
    await pg.click('#modal [data-x="2"]'); await pg.wait_for_timeout(200)
    ok('"➡ Tag med til næste gang" lægger punktet i næste lektion', await pg.evaluate("cls().courses[0].items[2].acts")==['Læs kap. 3','Skriv (15 min)'], await pg.evaluate("cls().courses[0].items[2].acts"))
    # næste lektion: gul note øverst
    await pg.clock.set_system_time(dt.datetime(2026,12,14,10,5))
    await pg.evaluate("progDate=null; day().program=[]; save(); courseToProgram(cls().courses[0],[cls().courses[0].items[2]],true); renderDash()"); await pg.wait_for_timeout(200)
    ok('næste lektion viser sidste note øverst', 'Nåede ikke kapitel 3' in await pg.inner_text('#wProg .lnote-box'))
    ok('… og punktet, der blev taget med', 'Skriv' in await pg.evaluate("day().program.map(p=>p.t).join()"))
    await pg.click('#wProg [data-lnhide]'); await pg.wait_for_timeout(200)
    ok('noten kan lukkes', await pg.locator('#wProg .lnote-box').count()==0)
    # program uden forløb: noten gemmes på dagen
    await pg.evaluate("day().program=[{t:'Oplæsning',min:5,done:false}]; delete day().src; save(); renderDash()")
    await pg.click('.prog li[data-i="0"] [data-pgi="done"]'); await pg.wait_for_timeout(300)
    await pg.click('#toast button:has-text("Skriv en note")'); await pg.wait_for_timeout(200)
    ok('uden forløb: siger at noten gemmes på dagen', 'på dagen' in await pg.inner_text('#modal') and await pg.locator('#modal [data-x="2"]').count()==0)
    await pg.fill('#lnText','God time'); await pg.click('#modal [data-x="1"]'); await pg.wait_for_timeout(200)
    ok('uden forløb: noten ligger på dagen', await pg.evaluate("day().note")=='God time')
    # validering og XSS
    v=await pg.evaluate("""()=>{const d=JSON.parse(JSON.stringify(DB)); d.classes[0].days[today()].src='x'; return validateKH(d).join(' | ')}""")
    ok('validering af src', 'src' in v, v)
    await pg.evaluate("cls().courses[0].title='<img src=x onerror=window.__x=1>'; cls().courses[0].items[1].notes=['📝 1/12: <b>x</b>']; day().program=[]; delete day().noteHide; day().src={cid:'k1',iid:'i2'}; save(); renderDash(); skemaStrip()")
    ok('ingen HTML fra titler og noter', await pg.evaluate("!window.__x") and await pg.locator('#wProg .lnote-box b:has-text("x")').count()==0)
    ok('ingen fejl', not errs, errs)
    await b.close()
  print(f"RESULTAT {sum(R)} / {len(R)}")
asyncio.run(main())
