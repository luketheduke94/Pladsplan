# 🥚 Easter eggs 2.36: Hogwarts, fredag den 13., fastelavn, sidste skoledag før sommerferien
import asyncio, datetime
from playwright.async_api import async_playwright
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, PP_DIST, AXE_PATH, CHROME, FIX
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:300]))
KH=U
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    ctx=await b.new_context(viewport={'width':1400,'height':900})
    pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.route('https://**', lambda r: r.abort())
    await pg.goto(KH); await pg.wait_for_timeout(1500)
    await pg.evaluate("DB.guideDone=true;try{closeModal()}catch(e){};cls().name='6.A';cls().students=['Alba','Bertram'];save();renderAll();showTab('timen')")
    # Hogwarts
    await pg.evaluate("(()=>{const d=document.getElementById('className').closest('details'); if(d) d.open=true})()")  # OPEN_CN: klassens navn ligger i ⋯
    await pg.evaluate("(v=>{const e=document.getElementById('className'); e.value=v; e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true}))})('Hogwarts')"); await pg.wait_for_timeout(900)
    ok('klassen kaldes "Hogwarts": husfarver og "10 point til …!"', await pg.evaluate("document.body.classList.contains('egg-hog')") and '10 point til' in await pg.inner_text('#toast'))
    await pg.evaluate("(()=>{const d=document.getElementById('className').closest('details'); if(d) d.open=true})()")  # OPEN_CN: klassens navn ligger i ⋯
    await pg.evaluate("(v=>{const e=document.getElementById('className'); e.value=v; e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true}))})('6.A')"); await pg.evaluate("document.body.classList.remove('egg-hog')")
    # beregninger
    ok('påskedag 2027 = 28. marts, fastelavn = 7. februar', await pg.evaluate("[ymd(easterSunday(2027)), ymd(fastelavn(2027)), ymd(fastelavn(2026))]")==['2027-03-28','2027-02-07','2026-02-15'])
    ok('sidste skoledag før sommerferien 2027 = fredag 25. juni (ferieplanen)', await pg.evaluate("lastSchoolDayBeforeSummer(2027)")=='2027-06-25', await pg.evaluate("lastSchoolDayBeforeSummer(2027)"))
    # fredag den 13.
    await pg.clock.set_system_time(datetime.datetime(2026,11,13,10,0,0))
    await pg.evaluate("openBoard('timer')"); await pg.wait_for_timeout(400)
    ok('fredag den 13.: en sort kat går forbi på tavlen', await pg.query_selector('#board .egg-cat') is not None)
    await pg.evaluate("document.querySelectorAll('.egg-cat').forEach(x=>x.remove()); closeBoard(); openBoard('timer')"); await pg.wait_for_timeout(300)
    ok('… kun én gang om dagen', await pg.query_selector('#board .egg-cat') is None)
    await pg.evaluate("closeBoard()")
    # fastelavn
    await pg.clock.set_system_time(datetime.datetime(2027,2,5,10,0,0))
    ok('fredag før fastelavn regnes med', await pg.evaluate("isFastelavn()"))
    await pg.evaluate("openBoard('timer')"); await pg.wait_for_timeout(400)
    ok('fastelavn: en tønde på tavlen', await pg.query_selector('#board .egg-barrel') is not None)
    n=0
    while await pg.query_selector('#board .egg-barrel') and n<12:
      await pg.click('#board .egg-barrel'); n+=1
    await pg.wait_for_timeout(200)
    ok(f'tønden slås i stykker efter {n} slag: slik og "Kattekonge"', 5<=n<=8 and await pg.query_selector('.egg-rain') is not None and 'Kattekonge' in await pg.inner_text('#board'), n)
    ok('tavlen er stadig åben (et slag lukker den ikke)', await pg.evaluate("boardOpen()"))
    await pg.evaluate("closeBoard(); document.querySelectorAll('.egg-rain').forEach(x=>x.remove())")
    await pg.clock.set_system_time(datetime.datetime(2027,2,10,10,0,0))
    ok('ugen efter fastelavn: ingen tønde', not await pg.evaluate("isFastelavn()"))
    # sommerferie
    await pg.clock.set_system_time(datetime.datetime(2027,6,25,10,0,0))
    await pg.evaluate("openBoard('timer')"); await pg.wait_for_timeout(400)
    ok('sidste skoledag før sommerferien: solbriller på timeren og "God sommer!"', await pg.evaluate("document.getElementById('board').classList.contains('egg-summer')") and 'God sommer' in await pg.inner_text('#board'))
    await pg.evaluate("closeBoard()")
    await pg.clock.set_system_time(datetime.datetime(2027,6,28,10,0,0))
    await pg.evaluate("openBoard('timer')"); await pg.wait_for_timeout(300)
    ok('en anden dag: ingen solbriller', not await pg.evaluate("document.getElementById('board').classList.contains('egg-summer')"))
    await pg.evaluate("closeBoard()")
    # slået fra
    await pg.evaluate("fxCfg().eggs=false; delete fxCfg().catDay")
    await pg.clock.set_system_time(datetime.datetime(2026,11,13,10,0,0))
    await pg.evaluate("openBoard('timer')"); await pg.wait_for_timeout(300)
    await pg.evaluate("(()=>{const d=document.getElementById('className').closest('details'); if(d) d.open=true})()")  # OPEN_CN: klassens navn ligger i ⋯
    await pg.evaluate("(v=>{const e=document.getElementById('className'); e.value=v; e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true}))})('Hogwarts')"); await pg.wait_for_timeout(900)
    ok('slået fra: ingen kat og ingen husfarver', await pg.query_selector('#board .egg-cat') is None and not await pg.evaluate("document.body.classList.contains('egg-hog')"))
    ok('ingen JS-fejl', not errs, errs)
    print(f"RESULTAT {sum(R)} / {len(R)}"); await b.close()
asyncio.run(main())
