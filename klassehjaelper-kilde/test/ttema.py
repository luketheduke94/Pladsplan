# 🖼️ Tavle-tema til forløbet (2.58). Opdigtede forløb.
import asyncio, datetime as dt
from playwright.async_api import async_playwright
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, AXE_PATH, CHROME
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:400]))
CLEAN="async()=>{localStorage.clear(); if(window.indexedDB) await new Promise(r=>{const q=indexedDB.deleteDatabase('klassehjaelper_data');q.onsuccess=q.onerror=q.onblocked=r})}"
AXE=open(AXE_PATH).read()
AXEQ="async(sel)=>{const r=await axe.run(document.querySelector(sel),{resultTypes:['violations']});return r.violations.filter(v=>v.impact==='critical'||v.impact==='serious').map(v=>v.id+': '+v.nodes.slice(0,2).map(n=>n.target.join(' ')).join(' | '))}"
SETUP=r"""()=>{DB.guideDone=true;try{closeModal()}catch(e){}; const c=cls();
 const mk=(id,w,acts)=>({id,week:w,title:'L',acts,goals:[],hw:[],mats:[],notes:[],glos:[],links:[],msg:[],fm:[]});
 c.courses=[{id:'w',title:'Wild West',color:'#c2410c',items:[mk('a',51,['Onsdag\n1. Opstart (5 min)\n2. Læs (20 min)'])]},{id:'s',title:'Sci-fi',color:'#4338ca',items:[]}];
 day(today()).program=[]; delete day(today()).src; save(); flSel='w'; showTab('forloeb'); renderForloeb();}"""
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    ctx=await b.new_context(viewport={'width':1366,'height':900}, bypass_csp=True); pg=await ctx.new_page(); errs=[]; reqs=[]
    pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('request',lambda r: reqs.append(r.url) if 'font' in r.url or r.url.endswith('.woff2') else None)
    await pg.clock.set_system_time(dt.datetime(2026,12,16,10,0)); await ctx.route('https://**', lambda r: r.abort())
    await pg.goto(U); await pg.wait_for_timeout(800); await pg.evaluate(CLEAN); await pg.reload(); await pg.wait_for_timeout(1200)
    await pg.evaluate(SETUP); await pg.wait_for_timeout(300)
    # dialog
    await pg.evaluate("document.querySelector('.fl-top details').open=true"); await pg.click('[data-fl="theme"]'); await pg.wait_for_timeout(200)
    ok('🖼️ Tavle-tema i ⋯: 4 valg (Neutral, Western, Rummet, Middelalder)', await pg.locator('#modalCard [data-btk]').count()==4)
    await pg.evaluate(AXE); ax=await pg.evaluate(AXEQ,'#modalCard'); ok('axe: dialogen', ax==[], ax)
    await pg.click('[data-btk="western"]'); await pg.wait_for_timeout(100)
    ok('valget gemmes på forløbet', await pg.evaluate("course().theme.k")=='western')
    await pg.click('[data-btx="ok"]'); await pg.wait_for_timeout(200)
    ok('⋯ viser temaet', 'Western' in await pg.text_content('[data-fl="theme"]'))
    # neutral uden lektion
    await pg.evaluate("bdShow=['timer','prog']; openBoard()"); await pg.wait_for_timeout(300)
    ok('uden lektion fra forløbet: neutral tavle', await pg.evaluate("!document.getElementById('board').dataset.bt"))
    await pg.evaluate("closeBoard()")
    # forhåndsvisning
    await pg.evaluate("document.querySelector('.fl-top details').open=true"); await pg.click('[data-fl="theme"]'); await pg.click('[data-btx="board"]'); await pg.wait_for_timeout(300)
    ok('"Se det på tavlen" viser temaet', await pg.evaluate("document.getElementById('board').dataset.bt")=='western')
    await pg.evaluate("closeBoard()")
    ok('efter forhåndsvisningen er tavlen neutral igen', await pg.evaluate("(openBoard(), document.getElementById('board').dataset.bt||'')")=='')
    await pg.evaluate("closeBoard()")
    # Start lektion → temaet følger
    await pg.evaluate("dayToProgram(dayEntries(course().items[0].acts)[0], course(), course().items[0])"); await pg.wait_for_timeout(100)
    await pg.evaluate("showTab('timen'); progPlay(0)"); await pg.wait_for_timeout(400)
    ok('lektion fra forløbet startet: tavlen får Western', await pg.evaluate("document.getElementById('board').dataset.bt")=='western')
    ok('tydeligt tema: ramme om tavlen, farvet bjælke og kant om panelerne', await pg.evaluate("(()=>{const b=document.getElementById('board'),p=document.querySelector('#bdGrid .bd-pane'),t=document.querySelector('#board .bd-top');return getComputedStyle(b).borderTopWidth==='10px' && getComputedStyle(p).borderTopWidth==='4px' && getComputedStyle(t).backgroundImage.includes('gradient') && getComputedStyle(p).backgroundImage.includes('svg')})()"))
    ok('overskriften bruger temaets skrift', 'KH Rye' in await pg.evaluate("getComputedStyle(document.getElementById('bdTitle')).fontFamily"))
    ok('timerens tal bruger ikke temaets skrift', 'Rye' not in await pg.evaluate("getComputedStyle(document.querySelector('#bdGrid .bd-pane')).fontFamily"))
    ok('skriften ligger i filen (ingen hentning)', await pg.evaluate("document.fonts.check('16px \"KH Rye\"')") and not reqs, reqs)
    for k in ['western','space','medieval']:
      await pg.evaluate(f"document.getElementById('board').dataset.bt='{k}'"); await pg.wait_for_timeout(100)
      ax=await pg.evaluate(AXEQ,'#board'); ok(f'axe/kontrast: {k}', ax==[], ax)
    await pg.evaluate("document.documentElement.dataset.theme='dark'; document.getElementById('board').dataset.bt='western'"); await pg.wait_for_timeout(100)
    ax=await pg.evaluate(AXEQ,'#board'); ok('axe/kontrast: mørkt tema', ax==[], ax)
    await pg.evaluate("document.documentElement.dataset.theme='light'; progBack && progBack(false); closeBoard()")
    # andet forløb uden tema
    await pg.evaluate("day(today()).src={cid:'s',iid:'x'}; save(); openBoard()"); await pg.wait_for_timeout(200)
    ok('forløb uden tema: neutral', await pg.evaluate("!document.getElementById('board').dataset.bt"))
    await pg.evaluate("closeBoard()")
    # ugyldigt tema i data
    await pg.evaluate("cls().courses[1].theme={k:'<x>'}; openBoard()"); await pg.wait_for_timeout(200)
    ok('ukendt tema i data: neutral uden fejl', await pg.evaluate("!document.getElementById('board').dataset.bt"))
    await pg.evaluate("closeBoard()")
    # deling tager temaet med
    sh=await pg.evaluate("shareData(cls().courses[0]).data.course.theme")
    ok('"Del forløb" tager temaet med', sh=={'k':'western'}, sh)
    ok('ingen fejl i konsollen', not errs, errs)
    await b.close()
  print(f"RESULTAT {sum(R)} / {len(R)}")
asyncio.run(main())
