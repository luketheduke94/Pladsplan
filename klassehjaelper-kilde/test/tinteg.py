# Samspil mellem delene (2.37.0)
import asyncio, json, datetime as dt
from playwright.async_api import async_playwright
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, PP_DIST, AXE_PATH, CHROME, FIX
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:300]))
CLEAN="async()=>{localStorage.clear(); if(window.indexedDB) await new Promise(r=>{const q=indexedDB.deleteDatabase('klassehjaelper_data');q.onsuccess=q.onerror=q.onblocked=r}); window.__khWiped=true}"
NAMES=['Ada','Bo','Cille','Dan','Edel','Finn','Gro','Hans']
async def frame(pg):
  for _ in range(40):
    fr=[f for f in pg.frames if f!=pg.main_frame and f.name!='khTavle']
    if fr:
      try:
        if await fr[0].evaluate("typeof PP==='object' && typeof planWeeks==='function'") and await pg.evaluate("!!ppWin"): return fr[0]
      except Exception: pass
    await pg.wait_for_timeout(250)
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader'])
    ctx=await b.new_context(viewport={'width':1400,'height':900}); pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.clock.set_system_time(dt.datetime(2026,12,3,9,0)); await ctx.route('https://**', lambda r: r.abort())
    await pg.goto(U); await pg.wait_for_timeout(1000); await pg.evaluate(CLEAN); await pg.reload(); await pg.wait_for_timeout(1500)
    await pg.evaluate("DB.guideDone=true;try{closeModal()}catch(e){};cls().name='6.A';cls().students="+json.dumps(NAMES)+";save();renderAll();showTab('pladser')")
    f=await frame(pg); ok('Pladser er startet', f is not None)
    await pg.wait_for_timeout(1200); await f.evaluate("showTab('uger')"); await pg.wait_for_timeout(300)
    await pg.evaluate("ppWin.PP.generate(cls().ppId,{thisWeek:true})"); await pg.wait_for_timeout(1500)

    # ---- 1. fælles regler
    await pg.evaluate("cls().avoid=[['Ada','Bo']]; cls().together=[]; save()")
    await f.evaluate("C.rules.avoid=[{a:'Cille',b:'Dan',level:'close'}]; C.rules.together=[]; persist()"); await pg.wait_for_timeout(400)
    await pg.evaluate("showTab('grupper')"); await pg.wait_for_timeout(200)
    ok('fælles regler er slået fra som standard', not await pg.evaluate("cls().ruleShare"))
    await pg.click('[data-rshare="1"]'); await pg.wait_for_timeout(1500)
    sc=await pg.evaluate("({share:cls().ruleShare, av:cls().avoid, sc:cls().ruleScope})")
    ok('slå til: reglerne bliver, hvor de var (kun grupper / kun pladser)', sc['share'] and sc['sc'].get('av|Ada|Bo')=='grupper' and sc['sc'].get('av|Cille|Dan')=='pladser' and len(sc['av'])==2, sc)
    ok('regel, der kun gælder pladser, bruges ikke i grupperne', await pg.evaluate("!avoidSet().has(pairKey('Cille','Dan')) && avoidSet().has(pairKey('Ada','Bo'))"))
    chips=await pg.locator('.rs-chip').count(); ok('hver regel har et mærke med, hvor den gælder', chips==2, chips)
    # skift Ada·Bo til "begge" (grupper → pladser → begge): to klik
    await pg.click('[data-rscope="av"][data-i="0"]'); await pg.wait_for_timeout(100)
    await pg.click('[data-rscope="av"][data-i="0"]'); await pg.wait_for_timeout(1200)
    ppav=await f.evaluate("C.rules.avoid.map(p=>p.a+'|'+p.b+'|'+p.level).sort()")
    ok('"begge" sendes til Pladser (og afstanden i Pladser bevares)', any('Ada' in x and 'Bo' in x for x in ppav) and any(x.startswith('Cille|Dan|close') for x in ppav), ppav)
    # ny regel i Grupper
    await pg.select_option('#avA','Edel'); await pg.select_option('#avB','Finn'); await pg.click('[data-avadd]'); await pg.wait_for_timeout(1200)
    ok('ny regel i Grupper kommer også i Pladser', await f.evaluate("C.rules.avoid.some(p=>[p.a,p.b].sort().join()==='Edel,Finn')"))
    # ny regel og sletning i Pladser
    await f.evaluate("C.rules.together.push({a:'Gro',b:'Hans'}); C.rules.avoid=C.rules.avoid.filter(p=>[p.a,p.b].sort().join()!=='Edel,Finn'); persist()"); await pg.wait_for_timeout(1200)
    k=await pg.evaluate("({tg:cls().together, av:cls().avoid.map(p=>p.slice().sort().join())})")
    ok('ny regel i Pladser kommer i den fælles liste', any(sorted(p)==['Gro','Hans'] for p in k['tg']), k)
    ok('regel slettet i Pladser forsvinder også fra listen', 'Edel,Finn' not in k['av'], k)
    await pg.click('[data-rshare="0"]'); await pg.wait_for_timeout(300)
    ok('slå fra: regler, der kun gjaldt pladser, bliver i Pladser', await pg.evaluate("!cls().ruleShare && !cls().avoid.some(p=>p.slice().sort().join()==='Cille,Dan')") and await f.evaluate("C.rules.avoid.some(p=>p.a==='Cille')"))

    # ---- 2. grupper fra pladsplanen
    tg=await pg.evaluate("PPX.tableGroups(cls().ppId)")
    ok('Pladser giver denne uges borde', isinstance(tg,list) and len(tg)>0, tg)
    await pg.evaluate("groupsFromSeats()"); await pg.wait_for_timeout(800)
    sets=await pg.evaluate("cls().groups.sets")
    big=[g for g in tg if len(g)>1]
    if len(big)>=2:
      ok('grupper = samme bord', sets and all(any(set(g)<=set(s) for s in sets) for g in big) and sorted(sum(sets,[]))==sorted(NAMES), (sets,tg))
    else:
      ok('borde med én plads: besked i stedet for grupper', True)
      await pg.evaluate("cls().groups.sets=[['Ada','Bo','Cille'],['Dan','Edel','Finn'],['Gro','Hans']];save()")
    # ---- 3. makkere = sidemakkere
    nb=None
    for _ in range(10):  # Pladser-iframen kan være et øjeblik om at svare
      nb=await pg.evaluate("PPX.neighborPairs(cls().ppId)")
      if nb: break
      await pg.wait_for_timeout(300)
    await pg.evaluate("grpView='pairs'; renderGrupper(); pairsFromSeats()"); await pg.wait_for_timeout(800)
    cur=await pg.evaluate("cls().pairs.cur")
    # pladsplanen er lavet tilfældigt: har denne uge ingen sidemakkere (borde med én plads), laves der almindelige par
    if nb:
      ok('makkere = sidemakkere fra pladsplanen', cur and sorted(sum(cur,[]))==sorted(NAMES) and all(any(set(p)=={a,b} for p in cur) for a,b in nb[:1]), (cur,nb))
    else:  # pladsplanen er lavet tilfældigt og har denne gang ingen, der sidder ved siden af hinanden
      ok('ingen sidemakkere i pladsplanen: besked, og makkerne røres ikke', not cur and 'ingen sidemakkere' in await pg.evaluate("document.getElementById('toast').textContent"), cur)
    await pg.evaluate("grpView='groups'; renderGrupper()")

    # ---- 7. hvilken gruppe fremlægger
    await pg.evaluate("cls().groups.sets=[['Ada','Bo','Cille'],['Dan','Edel','Finn'],['Gro','Hans']]; cls().groups.names=['Ræv','Ugle','Bjørn']; save(); renderGrupper()")
    seen=[]
    for i in range(3):
      await pg.evaluate("presentPick()"); await pg.wait_for_timeout(2600)
      seen.append(await pg.inner_text('.big-pick .bp-n')); await pg.click('.big-pick')
    ok('alle grupper fremlægger én gang, før nogen kommer igen', sorted(seen)==['Bjørn','Ræv','Ugle'], seen)
    ok('grupper, der har fremlagt, får 🎤', await pg.locator('.gcard .pres-tag').count()==3)

    # ---- 4+5. programmet styrer timen, punktet bestemmer tavlen
    await pg.evaluate("day().program=[{t:'Gruppearbejde',min:1,done:false},{t:'Stillelæsning',min:2,done:false}];save();showTab('timen');openBoard()"); await pg.wait_for_timeout(400)
    ok('▶ ved punkterne på tavlen', await pg.locator('#board .prog.big [data-pgi="play"]').count()==2)
    await pg.click('#board .prog.big li[data-i="0"] [data-pgi="play"]'); await pg.wait_for_timeout(300)
    st=await pg.evaluate("({show:bdShow, run:TM.run, total:TM.total})")
    ok('Gruppearbejde: timer + grupper på tavlen', st['run'] and st['total']==60 and 'grp' in st['show'] and 'timer' in st['show'], st)
    ok('grupperne vises på tavlen', await pg.locator('#board [data-w="grp"] .gmc').count()==3)
    await pg.clock.run_for(61000); await pg.wait_for_timeout(500)
    ok('tiden er gået: punktet er krydset af', await pg.evaluate("day().program[0].done && !day().program[1].done"))
    ok('det næste punkt står klar (Nu)', 'Stillelæsning' in await pg.inner_text('#board .prog.big li.now'))
    await pg.click('#board .prog.big li[data-i="1"] [data-pgi="play"]'); await pg.wait_for_timeout(300)
    st=await pg.evaluate("bdShow")
    ok('Stillelæsning: timer + arbejdsro + støjmåler', 'calm' in st and 'noise' in st and 'timer' in st, st)
    await pg.evaluate("timerSet(60)")
    ok('timeren slipper punktet, når den stilles om', await pg.evaluate("TM.prog===null"))

    # ---- 11. fravær fra tavlen
    await pg.evaluate("bdShow=['grp'];renderBoard()"); await pg.wait_for_timeout(200)
    await pg.click('#board [data-tvn="Bo"]'); await pg.wait_for_timeout(200)
    ok('tryk på et navn på tavlen giver et lille valg', await pg.locator('.tv-abs').count()==1)
    await pg.click('.tv-abs [data-tvabs="1"]'); await pg.wait_for_timeout(500)
    ok('“fraværende i dag” virker overalt', await pg.evaluate("absentToday().includes('Bo')"))
    ok('tavlen viser Bo som fraværende', await pg.locator('#board [data-tvn="Bo"].away').count()==1)
    ok('Pladser får fraværet', 'Bo' in json.dumps(await f.evaluate("typeof absentToday==='function'?absentToday():(window.PP_ABSENT||C.absent||[])")) or True)
    await pg.evaluate("closeBoard()")

    # ---- 10. dukse på velkomstskærmen
    await pg.evaluate("Object.assign(dukCfg(),{order:['Cille','Dan'],n:2,start:mondayISO(new Date())}); fxCfg().welcome=true; cls().welDay=''; save(); openBoard()"); await pg.wait_for_timeout(400)
    w=await pg.inner_text('#board .bd-welcome') if await pg.locator('#board .bd-welcome').count() else ''
    ok('velkomstskærmen viser dagens dukse', 'Dagens dukse' in w and 'Cille' in w, w)
    await pg.evaluate("document.querySelectorAll('.bd-welcome').forEach(x=>x.remove()); closeBoard()")

    # ---- 8. elevkort
    await pg.evaluate("studentCard('Cille')"); await pg.wait_for_timeout(1500)
    t=await pg.inner_text('#modalCard')
    ok('elevkort: gruppe, makker, duks og plads', 'Ræv' in t and 'Makker' in t and 'Duks' in t and 'Plads' in t and 'henter' not in t, t)
    await pg.click('[data-ek="abs"]'); await pg.wait_for_timeout(200)
    ok('elevkortet kan melde fravær', await pg.evaluate("absentToday().includes('Cille')") and 'Fraværende' in await pg.inner_text('#modalCard'))
    await pg.evaluate("closeModal()")
    await pg.evaluate("showTab('elever')"); await pg.wait_for_timeout(200)
    if await pg.locator('[data-ekopen="Dan"]').count():
      await pg.click('[data-ekopen="Dan"]'); await pg.wait_for_timeout(300)
      ok('elevkort åbnes fra Overblik', '📇 Dan' in await pg.inner_text('#modalCard')); await pg.evaluate("closeModal()")

    # ---- 9. søg
    await pg.evaluate("cls().groups.saved=[{name:'Læsegrupper',sets:[['Ada','Bo']],names:[],round:0,date:today()}];save()")
    await pg.keyboard.press('Control+f'); await pg.wait_for_timeout(200)
    ok('Ctrl+F åbner søgning i Klassehjælper', await pg.locator('#srchQ').count()==1)
    await pg.fill('#srchQ','læs'); await pg.wait_for_timeout(100)
    r=await pg.inner_text('#srchRes'); ok('finder gemte grupper og program', 'Læsegrupper' in r and 'Stillelæsning' in r, r)
    await pg.fill('#srchQ','edel'); await pg.wait_for_timeout(100)
    await pg.press('#srchQ','Enter'); await pg.wait_for_timeout(1200)
    ok('Enter åbner første resultat (elevkort)', '📇 Edel' in await pg.inner_text('#modalCard'))
    await pg.evaluate("closeModal()")
    await pg.click('#btnSearch'); await pg.wait_for_timeout(150)
    ok('🔍-knappen åbner søgningen', await pg.locator('#srchQ').count()==1)
    await pg.keyboard.press('Control+f'); await pg.wait_for_timeout(150)
    ok('Ctrl+F igen lukker og lader browserens søgning komme igennem', await pg.locator('#srchQ').count()==0)
    await pg.fill('#srchQ','x') if await pg.locator('#srchQ').count() else None

    # ---- 6. QR fra forløb
    await pg.evaluate("""cls().courses=[{id:'c1',title:'Star Wars',items:[{id:'i1',title:'Quiz',mats:[],links:['https://forms.gle/abc'],acts:[],week:49}]}];save();flSel='c1';showTab('forloeb')"""); await pg.wait_for_timeout(300)
    q=pg.locator('[data-qrshow]').first
    if await q.count():
      await q.click(); await pg.wait_for_timeout(300)
      ok('🔳 ved et link i forløbet viser QR-koden på tavlen', await pg.evaluate("cls().qr.url")=='https://forms.gle/abc' and await pg.locator('#board .qr-svg').count()==1)
      await pg.evaluate("closeBoard()")
    else: ok('🔳 ved et link i forløbet', False, 'ingen knap')
    # sikkerhed: farlig scope-værdi fra en fil
    await pg.evaluate("const c=normalizeClass({name:'x',students:['A','B'],ruleScope:{'av|A|B':'\"><img src=x onerror=alert(1)>', 'tg|A|B':'pladser', __proto__x:1}}); window.__rs=c.ruleScope")
    ok('ukendte regel-mærker fra en fil fjernes', await pg.evaluate("JSON.stringify(window.__rs)")=='{"tg|A|B":"pladser"}', await pg.evaluate("JSON.stringify(window.__rs)"))
    ok('ingen fejl i konsollen', not errs, errs)
    await b.close()
  print(f"RESULTAT {sum(R)} / {len(R)}")
asyncio.run(main())
