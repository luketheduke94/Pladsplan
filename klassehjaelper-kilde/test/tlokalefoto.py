# 📷 Lokale fra et foto (2.59): baggrundsbillede bag gitteret i Pladsplanlæggerens Lokale.
# Testbilledet er en tegnet plantegning uden personer. Kun opdigtede navne.
import asyncio, os
from playwright.async_api import async_playwright
import sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, PP_DIST, AXE_PATH, CHROME, FIX
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:400]))
IMG=os.path.join(FIX,'lokale.jpg')
AXE=open(AXE_PATH).read()
AXEQ="async(sel)=>{const r=await axe.run(document.querySelector(sel),{resultTypes:['violations']});return r.violations.filter(v=>v.impact==='critical'||v.impact==='serious').map(v=>v.id+': '+v.nodes.slice(0,2).map(n=>n.target.join(' ')).join(' | '))}"
async def pick(pg):
  async with pg.expect_file_chooser() as fc: await pg.click('#bgPick')
  f=await fc.value; await f.set_files(IMG); await pg.wait_for_timeout(900)
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    ctx=await b.new_context(viewport={'width':1366,'height':950}); pg=await ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e))); await ctx.route('https://**', lambda r: r.abort())
    await pg.goto(PP_DIST); await pg.wait_for_timeout(1000)
    await pg.evaluate("()=>{C.students=['Agnete','Bertil','Kamma','Lone','Mette','Nanna']; persist(); refreshAll(true)}")
    await pg.click('nav button[data-t=lokale]'); await pg.wait_for_timeout(400)
    ok('📷 Baggrund-knap i Lokale', await pg.locator('#mBg summary').is_visible())
    ok('ingen baggrund som standard', await pg.locator('#lokBg').count()==0)
    await pg.evaluate("document.getElementById('mBg').open=true"); await pg.wait_for_timeout(100)
    ok('kort hjælp om billede uden elever', 'uden elever' in await pg.text_content('#bgPop'))
    await pick(pg)
    await pg.evaluate("document.getElementById('mBg').open=false"); await pg.wait_for_timeout(150)
    await pg.screenshot(path=os.path.join(os.path.dirname(__file__),'lokalefoto.png'))
    await pg.evaluate("document.getElementById('mBg').open=true"); await pg.wait_for_timeout(150)
    await pg.screenshot(path=os.path.join(os.path.dirname(__file__),'lokalefoto_panel.png'))
    bg=await pg.evaluate("C.layout.bg")
    ok('billedet gemmes som jpeg-dataURL', bg and bg['src'].startswith('data:image/jpeg;base64,'), str(bg)[:80])
    dim=await pg.evaluate("new Promise(r=>{const i=new Image();i.onload=()=>r([i.naturalWidth,i.naturalHeight]);i.src=C.layout.bg.src})")
    ok('billedet gøres mindre (højst 1600 px)', max(dim)==1600, dim)
    ok('billedet er lille nok til at gemme (< 2 MB)', len(bg['src'])<2000000, len(bg['src']))
    ok('vises bag gitteret', await pg.evaluate("(()=>{const i=document.getElementById('lokBg');return !!i && i.closest('.gwrap')!==null && getComputedStyle(i).zIndex==='0' && getComputedStyle(i).pointerEvents==='none'})()"))
    ok('standard gennemsigtighed 35 %', abs(float(await pg.evaluate("getComputedStyle(document.getElementById('lokBg')).opacity"))-0.35)<0.01)
    # klik på gitteret virker stadig gennem billedet
    n0=await pg.evaluate("C.layout.cells.flat().filter(v=>v).length")
    await pg.evaluate("document.getElementById('mBg').open=false")
    cell=pg.locator('#grid .cell').nth(0); await cell.click(); await pg.wait_for_timeout(200)
    ok('man kan stadig tegne borde oven på', await pg.evaluate("C.layout.cells.flat().filter(v=>v).length")!=n0)
    # skydere
    await pg.evaluate("document.getElementById('mBg').open=true")
    ok('fem skydere (gennemsigtighed, størrelse, vandret, lodret, drej)', await pg.locator('#bgPop input[type=range]').count()==5)
    await pg.evaluate("(()=>{const s=document.querySelector('[data-bg=s]'); s.value=150; s.dispatchEvent(new Event('input',{bubbles:true})); s.dispatchEvent(new Event('change',{bubbles:true}));const r=document.querySelector('[data-bg=r]'); r.value=-90; r.dispatchEvent(new Event('input',{bubbles:true})); r.dispatchEvent(new Event('change',{bubbles:true}))})()")
    ok('størrelse og drejning gemmes', await pg.evaluate("[C.layout.bg.s, C.layout.bg.r]")==[1.5,-90])
    ok('billedet følger skyderne', 'rotate(-90deg)' in await pg.evaluate("document.getElementById('lokBg').getAttribute('style')"))
    await pg.evaluate("document.getElementById('mBg').open=true"); await pg.check('#bgLock'); await pg.wait_for_timeout(100)
    ok('lås: skyderne er låst', await pg.evaluate("C.layout.bg.lock===true && [...document.querySelectorAll('#bgPop input[type=range]')].every(x=>x.disabled)"))
    await pg.evaluate(AXE); ax=await pg.evaluate(AXEQ,'#bgPop'); ok('axe: baggrundspanelet', ax==[], ax)
    # fri tegning
    await pg.evaluate("(()=>{C.layout.mode='free'; persist(); renderLokale()})()"); await pg.wait_for_timeout(300)
    ok('fri opstilling: billedet ligger også bag', await pg.evaluate("!!document.querySelector('#freeBox #lokBg')"))
    await pg.evaluate("(()=>{C.layout.mode='grid'; persist(); renderLokale()})()")
    # opstilling skiftes: billedet bliver; uger og gemte opstillinger får ikke en kopi
    await pg.evaluate("(()=>{const b=document.createElement('button'); b.dataset.b=TEMPLATES[0].id; document.getElementById('presetPop').appendChild(b); b.click(); b.remove()})()"); await pg.wait_for_timeout(200)
    ok('billedet bliver, når opstillingen skiftes', await pg.evaluate("!!C.layout.bg"))
    await pg.evaluate("(()=>{C.plan={weeks:[{y:2026,w:51,seats:{1:'Agnete'},layout:clone(C.layout)}]}; C.rooms[C.room].plan=C.plan; persist(); normalizeClass(C)})()")
    ok('planens uger får ikke en kopi af billedet', await pg.evaluate("C.rooms[C.room].plan.weeks.every(w=>!w.layout.bg)"))
    # ikke i Se plan
    await pg.click('nav button[data-t=vis]'); await pg.wait_for_timeout(400)
    ok('ikke på "Se plan"', await pg.evaluate("!document.querySelector('#v2d img.lok-bg') && !document.querySelector('#v2d svg image')"))
    # bevares efter genindlæsning
    await pg.reload(); await pg.wait_for_timeout(1000)
    ok('bevares efter genindlæsning', await pg.evaluate("!!(C.layout.bg && C.layout.bg.lock)"))
    # ugyldige data renses
    ok('ugyldig baggrund renses væk', await pg.evaluate("normLayout({bg:{src:'javascript:alert(1)'}}).bg===undefined && normLayout({bg:{src:'data:image/png;base64,AAAA',op:5}}).bg.op===0.9"))
    # fjern + fortryd
    await pg.click('nav button[data-t=lokale]'); await pg.evaluate("document.getElementById('mBg').open=true")
    await pg.click('#bgDel'); await pg.wait_for_timeout(200)
    ok('🗑 Fjern', await pg.evaluate("!C.layout.bg") and await pg.locator('#lokBg').count()==0)
    await pg.evaluate("undo()"); await pg.wait_for_timeout(200)
    ok('Fortryd henter billedet igen', await pg.evaluate("!!C.layout.bg"))
    await b.close()
    # inde i Klassehjælper: billedet følger med i data (sikkerhedskopi)
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    ctx=await b.new_context(viewport={'width':1366,'height':950}); pg=await ctx.new_page(); pg.on('pageerror',lambda e:errs.append(str(e)))
    await ctx.route('https://**', lambda r: r.abort())
    CLEAN="async()=>{localStorage.clear(); if(window.indexedDB) await new Promise(r=>{const q=indexedDB.deleteDatabase('klassehjaelper_data');q.onsuccess=q.onerror=q.onblocked=r})}"
    await pg.goto(U); await pg.wait_for_timeout(1000); await pg.evaluate(CLEAN); await pg.reload(); await pg.wait_for_timeout(1500)
    await pg.evaluate("DB.guideDone=true;try{closeModal()}catch(e){};cls().students=['Agnete','Bertil','Kamma'];save();renderAll();showTab('pladser')")
    fr=None
    for _ in range(60):
      for f in [f for f in pg.frames if f!=pg.main_frame and f.name!='khTavle']:
        try:
          if await f.evaluate("typeof PP==='object' && typeof normLayout==='function'"): fr=f
        except Exception: pass
      if fr: break
      await pg.wait_for_timeout(250)
    ok('planlæggeren findes i Klassehjælper', fr is not None)
    if fr:
      await fr.evaluate("()=>{C.layout.bg={src:'data:image/png;base64,iVBORw0KGgo=',op:.4,x:0,y:0,s:1,r:0,lock:false}; persist()}"); await pg.wait_for_timeout(1500)
      ok('baggrunden kommer med i Klassehjælpers data', await pg.evaluate("(ppDump()||'').includes('iVBORw0KGgo=')"))
    ok('ingen JS-fejl', not errs, errs)
    await b.close()
  print(f"RESULTAT {sum(R)} / {len(R)}"); sys.exit(0 if all(R) else 1)
asyncio.run(main())
