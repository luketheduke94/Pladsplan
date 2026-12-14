# Mit skema (Pakke 3, 2.39): skema fra tekst, blokkalender fra Excel, Nu/Næste, skift klasse, program og vikarseddel
# Kun opdigtede initialer (ABC, DEF, GHI) og navne.
import asyncio, json, datetime as dt
from playwright.async_api import async_playwright
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, PP_DIST, AXE_PATH, CHROME, FIX
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:400]))
TXT="""Mandag | 08:10–08:55 | 6KL | TLF | ABC/DEF
Mandag | 10:15-11:15 | 6.A | ENG | ABC/GHI | Lokale 12
Mandag	11:30–12:30	7KL	DAN	DEF
Tirsdag | 13:00–14:00 | 9.A | ENG | ABC
Tirsdag | 13:00–14:00 | 9.B | ENG | ABC
Onsdag | 11:30–12:30 | 6KL | BLOK
Onsdag | 11:30–12:30 | 7KL | BLOK
Fredag 09:00-10:00 6KL BLOK
Det her er ikke en time
Lørdag | 10:00–11:00 | 6KL | ENG | ABC"""
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    ctx=await b.new_context(viewport={'width':1300,'height':900}); pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    await ctx.route('https://**', lambda r: r.abort())
    # mandag 7. dec. 2026 kl. 10:12 (uge 50)
    await pg.clock.set_system_time(dt.datetime(2026,12,7,10,12))
    await pg.goto(U); await pg.wait_for_timeout(800)
    await pg.evaluate("async()=>{localStorage.clear(); await new Promise(r=>{const q=indexedDB.deleteDatabase('klassehjaelper_data');q.onsuccess=q.onerror=q.onblocked=r})}"); await pg.reload(); await pg.wait_for_timeout(1200)
    await pg.evaluate("DB.guideDone=true;try{closeModal()}catch(e){}; cls().name='6. klasse'; cls().students=['Ada','Bo']; for(const n of ['7. klasse','9. klasse']) DB.classes.push(normalizeClass({id:'c'+n[0],name:n,students:['Cille']})); DB.cur=1; save(); renderAll(); showTab('timen')")
    ok('ingen Nu/Næste uden skema', await pg.locator('#skemaNow').is_hidden())
    # ---- indlæsning
    r=await pg.evaluate("(t)=>skemaParse(t)", TXT)
    L=r['lessons']
    ok('tekst med |, tabulator og mellemrum læses', len(L)==7, L)
    ok('9.A og 9.B bliver én time i 9. kl.', sum(1 for l in L if l['k']=='9KL')==1)
    ok('6.A bliver 6KL, tid med bindestreg og lokale', any(l['k']=='6KL' and l['s']=='10:15' and l['e']=='11:15' and l['r']=='Lokale 12' for l in L), L)
    ok('ulæselige linjer vises', len(r['bad'])==2 and r['bad'][0][0]==9, r['bad'])
    # ---- dialogen
    await pg.evaluate("skemaModal()"); await pg.wait_for_timeout(150)
    await pg.fill('#skMe','abc'); await pg.fill('#skText', TXT)
    await pg.set_input_files('#skBlokFile',FIX+'/blokkalender_demo.xlsx'); await pg.wait_for_timeout(1500)
    info=await pg.inner_text('#skBlokInfo')
    ok('blokkalender læst fra fanen Blok', '8 perioder' in info and '4 med ABC' in info and '6. kl. uge 48–49 TRI' in info, info)
    pv=await pg.inner_text('#skPrev')
    ok('Tjek dit skema: ugen vises med mine timer', 'TLF' in pv and 'ENG' in pv and 'DAN' not in pv, pv)
    ok('Tjek dit skema: blok med fag fra blokkalenderen (uge 50: 7. kl. ENG)', await pg.locator('#skPrev .sk-l.blok').count()==1 and 'ENG' in await pg.inner_text('#skPrev .sk-l.blok'))
    ok('ulæselige linjer vises i dialogen', 'Linje 9' in await pg.inner_text('#skBad'))
    ok('klasserne kobles automatisk ud fra tallet', await pg.eval_on_selector('[data-skmap="6KL"]','e=>e.options[e.selectedIndex].text')=='6. klasse' and await pg.eval_on_selector('[data-skmap="9KL"]','e=>e.options[e.selectedIndex].text')=='9. klasse')
    await pg.click('[data-sk="next"]'); await pg.wait_for_timeout(100)
    ok('næste uge (51): 6. kl. MAT-blok hos en anden – ingen blok til mig', await pg.locator('#skPrev .sk-l.blok').count()==1 and 'uge 51' in (await pg.inner_text('#skWeekLbl')).lower())
    await pg.click('[data-sk="save"]'); await pg.wait_for_timeout(400)
    S=await pg.evaluate("DB.myskema")
    ok('gemt: initialer med store bogstaver, timer og blok', S['me']=='ABC' and len(S['lessons'])==7 and len(S['blok'])==8 and S['auto']==True, S)
    # ---- skift klasse efter skemaet (kl. 10:12 → 6. kl. ENG fra 10:15)
    ok('skifter selv til 6. klasse 3 min før timen', await pg.evaluate("cls().name")=='6. klasse')
    t=await pg.inner_text('#skemaNow')
    ok('I timen: Nu og Næste', 'Nu: 6. kl. ENG' in t and 'til 11:15' in t, t)
    # læreren skifter selv → respekteres resten af timen
    await pg.evaluate("switchClass(1)"); await pg.wait_for_timeout(100)
    await pg.evaluate("skemaTick()")
    ok('eget skift i timen respekteres', await pg.evaluate("cls().name")=='7. klasse')
    # næste time (7. kl. DAN er DEF's – ikke min). Gå til tirsdag 12:58: 9. kl. ENG
    await pg.clock.set_system_time(dt.datetime(2026,12,8,12,58)); await pg.evaluate("skemaTick()")
    ok('ny time: skifter igen (9. kl.)', await pg.evaluate("cls().name")=='9. klasse')
    # midt i noget: timeren kører → banner i stedet for skift
    await pg.evaluate("switchClass(0)")
    await pg.clock.set_system_time(dt.datetime(2026,12,9,11,28))  # onsdag uge 50: 7. kl. blok (ENG) hos ABC
    await pg.evaluate("timerSet(300); timerToggle(); skemaTick()")
    ok('kører timeren: spørg i stedet for at skifte', await pg.evaluate("cls().name")=='6. klasse' and await pg.locator('#skemaBanner').is_visible() and '7. kl. ENG (blok)' in await pg.inner_text('#skemaBanner'))
    await pg.click('#skemaBanner [data-skgo]'); await pg.wait_for_timeout(100)
    ok('“Skift” i banneret skifter', await pg.evaluate("cls().name")=='7. klasse' and await pg.locator('#skemaBanner').is_hidden())
    await pg.evaluate("timerSet(0)")
    # Fortryd i beskeden
    await pg.evaluate("switchClass(0)"); await pg.clock.set_system_time(dt.datetime(2026,12,14,10,14)); await pg.evaluate("skemaTick()")
    ok('mandag uge 51 10:14 → 6. klasse (allerede valgt, intet skift)', await pg.evaluate("cls().name")=='6. klasse')
    await pg.evaluate("switchClass(2)"); await pg.evaluate("skManual=''; skemaTick()")
    ok('skifter fra 9. til 6. klasse', await pg.evaluate("cls().name")=='6. klasse')
    fort=pg.locator('#toast button', has_text='Fortryd')
    if await fort.count(): await fort.first.click()
    ok('Fortryd går tilbage og bliver der', await pg.evaluate("cls().name")=='9. klasse')
    # ferie: ingen timer
    ok('ingen timer i juleferien', await pg.evaluate("skemaDay(new Date(2026,11,28,10)).length")==0)
    ok('blok uge 1–2 (6. kl. KUL hos ABC) fredag', await pg.evaluate("skemaDay(new Date(2027,0,8,10)).map(l=>l.f+l.k).join()")=='KUL6KL')
    # ---- Dagens program fra skemaet
    await pg.evaluate("switchClass(0); progDate=null; day().program=[]; cls().courses=[]; save()")
    await pg.clock.set_system_time(dt.datetime(2026,12,7,8,0))
    await pg.evaluate("""()=>{ cls().holds=[{id:'h1',name:'Engelsk',color:'#3d8bff'}]; cls().courses=[{id:'k1',title:'Sci-fi',hold:'h1',color:'#888',items:[{id:'i1',title:'Uge 50',week:50,acts:['Mandag\\n1. Intro (10 min): Hvad er sci-fi?'],steps:[],hw:[],mats:[],links:[],msg:[],fm:[]}]}]; save(); renderAll() }""")
    await pg.evaluate("skemaToProgram()")
    P=await pg.evaluate("day().program")
    ok('Hent fra mit skema: timerne i klassen med tid og indhold fra forløbet', [x['t'] for x in P]==['08:10–08:55 · TLF','10:15–11:15 · ENG','Intro'] and P[0]['min']==45 and P[1]['min']==60 and P[1].get('d')==['Sammen med GHI'], P)
    # vikarseddel
    v=await pg.evaluate("vikarHtml(today(),{prog:false,course:false,duk:false,grp:false,plads:false})")
    ok('vikarsedlen viser dagens timer i klassen', 'Mine timer i 6. klasse' in v and '10:15–11:15' in v and 'Lokale 12' in v, v[:300])
    # ---- sikkerhed og data
    bad=await pg.evaluate("""()=>{ DB.myskema.lessons.push({d:1,s:'<img src=x onerror=alert(1)>',e:'11:00',k:'6KL',f:'X'}); DB.myskema.blok.push({k:'"><b>',w1:1,w2:2,t:'A',f:'B'}); const S=mySkema(); return [S.lessons.length, S.blok.length] }""")
    ok('timer og blok i en forkert form fra en fil smides væk', bad==[7,8], bad)
    e=await pg.evaluate("(()=>{const e=[];vCheck(VDB,JSON.parse(JSON.stringify(DB)),'DB',m=>e.push(m));return e})()")
    ok('validering af sikkerhedskopien godtager skemaet', not e, e)
    e=await pg.evaluate("(()=>{const e=[];vCheck(VDB,{myskema:{lessons:'x'}},'DB',m=>e.push(m));return e.length})()")
    ok('validering afviser et ødelagt skema', e>0)
    ok('skemaet kommer med i sikkerhedskopien', '"myskema"' in await pg.evaluate("backupText ? backupText() : JSON.stringify(DB)"))
    # slet
    await pg.evaluate("skemaModal()"); await pg.click('[data-sk="del"]'); await pg.wait_for_timeout(150)
    await pg.locator('#modal.on .b.danger, #modal.on [data-x="1"]').last.click(); await pg.wait_for_timeout(200)
    ok('skemaet kan slettes', await pg.evaluate("!DB.myskema") and await pg.locator('#skemaNow').is_hidden())
    ok('ingen fejl', not errs, errs)
    await b.close()
  print(f"RESULTAT {sum(R)} / {len(R)}")
asyncio.run(main())
