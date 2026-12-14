# Tavlevinduet driver selv timer, ur og støjmåler (2.32.2) – så tavlen ikke står stille, når
# Klassehjælpers eget vindue er skjult/bremset af browseren
import asyncio
from playwright.async_api import async_playwright
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, PP_DIST, AXE_PATH, CHROME, FIX
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:300]))
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    ctx=await b.new_context(viewport={'width':1400,'height':900})
    await ctx.grant_permissions(['microphone'])
    pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.route('https://**', lambda r: r.abort())
    await pg.goto(U); await pg.wait_for_timeout(1500)
    await pg.evaluate("DB.guideDone=true;try{closeModal()}catch(e){};showTab('timen')")
    async with ctx.expect_page() as np: await pg.evaluate("tvOpen()")
    tv=await np.value; await pg.wait_for_timeout(800)
    # split: timer + ur på tavlen
    await pg.evaluate("tvAdd('timer'); tvAdd('clock')"); await pg.wait_for_timeout(400)
    ok('tavlevinduet viser timeren sammen med et andet modul', await tv.evaluate("[...document.querySelectorAll('.bd-pane')].map(p=>p.dataset.w).includes('timer') && document.querySelectorAll('.bd-pane').length>=2"))
    a=await pg.evaluate("window.__tvTicks"); await pg.wait_for_timeout(1000); c=await pg.evaluate("window.__tvTicks")
    ok('tavlevinduet har sin egen takt (ca. 5 gange i sekundet)', c-a>=3, (a,c))
    # bremset hovedvindue: Klassehjælpers egen takt sættes ud af spil – tavlevinduets takt skal klare det alene
    await pg.evaluate("TM.mode='down';TM.total=120;TM.left=120;TM.run=false;timerPaint(true); tvWin.document.querySelector('.tm-go').click()")
    await pg.evaluate("window.__realPaint=timerPaint; window.__mainOff=true")
    # efterlign at hovedvinduets setInterval står stille: kun kald, der kommer fra tvTick, må tegne
    await pg.evaluate("""()=>{ const real=timerPaint; let inTv=false; const t=tvTick;
        window.tvTick=function(){ inTv=true; try{ t() } finally{ inTv=false } };
        window.timerPaint=function(f){ if(!inTv && !f) return; return real(f) };
        tvWin.clearInterval && 0; }""")
    # tvTick er bundet i intervallet ved åbning – åbn igen for at bruge den indpakkede tvTick
    await pg.evaluate("tvClose()"); await pg.wait_for_timeout(500)
    async with ctx.expect_page() as np: await pg.evaluate("tvOpen()")
    tv=await np.value; await pg.wait_for_timeout(600)
    await pg.evaluate("tvAdd('timer')"); await pg.wait_for_timeout(300)
    t1=await tv.evaluate("document.querySelector('.tm-time').textContent"); await pg.wait_for_timeout(2300)
    t2=await tv.evaluate("document.querySelector('.tm-time').textContent")
    ok('timeren tæller ned på tavlen, selv om Klassehjælpers eget vindue er bremset', t1!=t2, (t1,t2))
    await pg.evaluate("timerPaint=window.__realPaint")
    # støjmåleren tegner i tavlevinduets takt og fortsætter, når vinduet lukkes
    await pg.evaluate("noiseStart && noiseStart()"); await pg.wait_for_timeout(1200)
    on=await pg.evaluate("NZ.on")
    if on:
      ok('støjmåleren tegner i tavlevinduets takt', await pg.evaluate("NZ.rafWin===tvWin"))
      await pg.evaluate("tvClose()"); await pg.wait_for_timeout(600)
      l1=await pg.evaluate("NZ.last"); await pg.wait_for_timeout(600); l2=await pg.evaluate("NZ.last")
      ok('lukkes tavlevinduet, fortsætter støjmåleren i Klassehjælper', await pg.evaluate("NZ.rafWin===window") and l2!=l1, (l1,l2))
      await pg.evaluate("noiseStop()")
    else:
      ok('mikrofon (falsk) kunne startes i testen', False, await pg.evaluate("NZ.err"))
    ok('timeren tegnes i Klassehjælper igen efter lukning', await pg.evaluate("document.querySelector('.tm .tm-time') && document.querySelector('.tm .tm-time').textContent")!='')
    ok('ingen JS-fejl', not errs, errs)
    print(f"RESULTAT {sum(R)} / {len(R)}"); await b.close()
asyncio.run(main())
