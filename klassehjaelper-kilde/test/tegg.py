# 🥚 Easter eggs (2.35.0)
import asyncio, datetime as dt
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
    await pg.evaluate("DB.guideDone=true;try{closeModal()}catch(e){};cls().name='6.A';cls().students=['Alba','Bertram','Dagmar','Ebbe'];save();renderAll();showTab('timen')")
    ok('easter eggs er slået til som standard', await pg.evaluate("eggsOn()"))
    # 1. Konami
    await pg.evaluate("openBoard('speak')"); await pg.wait_for_timeout(300)
    for k in ['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','b','a']:
      await pg.keyboard.press(k)
    await pg.wait_for_timeout(200)
    ok('Konami-koden på tavlen giver arkade-tavlen', await pg.evaluate("document.getElementById('board').classList.contains('egg-arcade')") and 'INSERT COIN' in await pg.inner_text('#board'))
    await pg.evaluate("document.getElementById('board').classList.remove('egg-arcade'); document.querySelectorAll('.egg-coin').forEach(x=>x.remove()); closeBoard()")
    for k in ['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','b','a']:
      await pg.keyboard.press(k)
    ok('Konami-koden virker kun på tavlen', not await pg.evaluate("document.getElementById('board').classList.contains('egg-arcade')"))
    # 2. logo
    for i in range(7): await pg.click('.logo-mark')
    await pg.wait_for_timeout(200)
    ok('7 klik på 🎒 får skoleting til at drysse ned', await pg.query_selector('.egg-rain') is not None and '✏️' in await pg.inner_text('.egg-rain') or '📏' in await pg.inner_text('.egg-rain'))
    # 3. rulletekster
    await pg.evaluate("document.querySelectorAll('.egg-rain').forEach(x=>x.remove())")
    await pg.click('#btnWhatsNew'); await pg.wait_for_timeout(200)
    for i in range(4): await pg.click('#modal .wn-h >> nth=0'); await pg.wait_for_timeout(60)
    await pg.wait_for_timeout(200)
    t=await pg.inner_text('.egg-credits') if await pg.query_selector('.egg-credits') else ''
    ok('5 klik på versionsnummeret giver rulletekster', 'en film i' in t and 'Lærerværelset' in t and '6.A' in t, t[:200])
    ok('rulleteksterne nævner ingen AI', 'Claude' not in t and ' AI' not in t)
    await pg.click('.egg-credits'); await pg.wait_for_timeout(100)
    ok('et tryk lukker rulleteksterne', await pg.query_selector('.egg-credits') is None)
    # 4. enhjørningen
    await pg.evaluate("window.__eggForce='unicorn'; fxCfg().pick='wheel'; day().spoke=[]; spkPick()"); await pg.wait_for_timeout(600)
    ok('lykkehjulet har et 🦄-felt (1 ud af 500)', await pg.evaluate("document.querySelectorAll('.pick-wheel text').length")==5)
    await pg.wait_for_timeout(3300)
    ok('hjulet lander først på "🦄 Læreren!"', 'Læreren' in await pg.inner_text('.pick-wheel .pw-name') and await pg.evaluate("day().spoke.length")==0)
    await pg.wait_for_timeout(3600)
    sp=await pg.evaluate("day().spoke")
    ok('… og drejer så videre til en rigtig elev', len(sp)==1 and sp[0] in ['Alba','Bertram','Dagmar','Ebbe'], sp)
    await pg.evaluate("window.__eggForce=''; fxCfg().pick='roll'")
    # 5. stille klasse
    await pg.evaluate("NZ.on=true; NZ.lvl=0; for(let i=0;i<62;i++) eggQuiet(1)")
    ok('60 sekunders stilhed giver "knappenål"-beskeden', 'knappenål' in await pg.inner_text('#toast'))
    await pg.evaluate("NZ.on=false")
    # 6. pi
    await pg.evaluate("TM.mode='down';TM.total=300;TM.run=true;TM.end=Date.now()+193700;timerPaint(true)")
    ok('timeren på 3:14 viser "π-tid! 🥧"', 'π-tid' in await pg.inner_text('.tm .tm-sub'))
    await pg.evaluate("TM.end=Date.now()+120500;timerPaint(true)")
    ok('… og ellers ikke', 'π-tid' not in await pg.inner_text('.tm .tm-sub'))
    await pg.evaluate("TM.run=false;TM.left=TM.total;timerPaint(true)")
    # 7. weekend (fredag kl. 14 efterlignes)
    await pg.clock.set_system_time(dt.datetime(2026,12,11,14,0))
    await pg.evaluate("openBoard('timer'); closeBoard()"); await pg.wait_for_timeout(200)
    ok('fredag efter kl. 13: "God weekend! 🎉", når tavlen lukkes', 'God weekend' in await pg.inner_text('#toast'))
    await pg.evaluate("document.getElementById('toast').innerHTML=''; openBoard('timer'); closeBoard()"); await pg.wait_for_timeout(200)
    ok('… kun én gang om dagen', 'God weekend' not in await pg.inner_text('#toast'))

    # 8. 1. april (datoen efterlignes)
    await pg.clock.set_system_time(dt.datetime(2027,4,1,10,0))
    await pg.evaluate("bdShow=['speak']; day().spoke=['Bertram']; delete cls().aprDay; openBoard()"); await pg.wait_for_timeout(500)
    bt=await pg.inner_text('#bdGrid')
    rev=[n[::-1] for n in ['Alba','Bertram','Dagmar','Ebbe']]
    ok('1. april: navnene vises bagfra på tavlen', any(r.lower() in bt.lower() for r in rev) and not any(n in bt for n in ['Alba','Bertram','Dagmar']), bt[:200])
    await pg.wait_for_timeout(5300)
    bt2=await pg.inner_text('#bdGrid')
    ok('… efter 5 sekunder er alt normalt igen: "April, april! 🐟"', any(n in bt2 for n in ['Alba','Bertram','Dagmar','Ebbe']) and not any(r.lower() in bt2.lower() for r in rev if r!='ebbE') and 'April, april' in await pg.inner_text('#board'), bt2[:200])
    await pg.evaluate("closeBoard()")
    # 9. kanen
    ok('sidste skoledag før jul 2026 er fredag 18. december (skolens ferieplan)', await pg.evaluate("lastSchoolDayBeforeXmas(2026)")=='2026-12-18', await pg.evaluate("lastSchoolDayBeforeXmas(2026)"))
    await pg.clock.set_system_time(dt.datetime(2026,12,18,10,0))
    await pg.evaluate("delete fxCfg().sleighY; openBoard('timer'); 0"); await pg.wait_for_timeout(400)
    ok('sidste skoledag før jul: en kane flyver over tavlen', await pg.query_selector('#board .egg-sleigh') is not None and 'God jul' in await pg.inner_text('#board'))
    await pg.evaluate("closeBoard(); openBoard('timer')"); await pg.wait_for_timeout(300)
    ok('kanen kommer kun én gang om året', await pg.query_selector('#board .egg-sleigh') is not None and await pg.evaluate("document.querySelectorAll('#board .egg-sleigh').length")==1)
    await pg.evaluate("closeBoard(); document.querySelectorAll('.egg-sleigh').forEach(x=>x.remove()); 0")
    await pg.clock.set_system_time(dt.datetime(2026,12,14,10,0))
    # kontakten
    await pg.evaluate("fxCfg().eggs=false")
    for i in range(7): await pg.click('.logo-mark')
    await pg.evaluate("NZ.on=true; NZ.lvl=0; toast('x'); for(let i=0;i<62;i++) eggQuiet(1); NZ.on=false; TM.mode='down';TM.total=300;TM.run=true;TM.end=Date.now()+193700;timerPaint(true)")
    ok('slået fra: ingen easter eggs', await pg.query_selector('.egg-rain') is None and 'knappenål' not in await pg.inner_text('#toast') and 'π-tid' not in await pg.inner_text('.tm .tm-sub'))
    await pg.evaluate("TM.run=false; fxCfg().eggs=true")
    await pg.evaluate("settingsModal()"); await pg.click('[data-set="fx"]'); await pg.wait_for_selector('#fxEggs')
    ok('kontakten "🥚 Easter eggs" findes under ⚙️ → ✨', await pg.is_checked('#fxEggs'))
    await pg.uncheck('#fxEggs')
    ok('… og kan slås fra', not await pg.evaluate("fxCfg().eggs"))
    ok('ingen JS-fejl', not errs, errs)
    # reduceret bevægelse
    c2=await b.new_context(viewport={'width':1400,'height':900}, reduced_motion='reduce'); p2=await c2.new_page()
    await p2.route('https://**', lambda r: r.abort()); await p2.goto(KH); await p2.wait_for_timeout(1300)
    await p2.evaluate("DB.guideDone=true;try{closeModal()}catch(e){}")
    for i in range(7): await p2.click('.logo-mark')
    ok('"reducér bevægelse": ingen drys', await p2.query_selector('.egg-rain') is None)
    print(f"RESULTAT {sum(R)} / {len(R)}"); await b.close()
asyncio.run(main())
