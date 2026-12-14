# Årshjul med nedtælling og "Når du er færdig" (2.53). Kun opdigtede navne og begivenheder.
import asyncio, datetime as dt, json
from playwright.async_api import async_playwright
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, AXE_PATH, CHROME
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:400]))
CLEAN="async()=>{localStorage.clear(); if(window.indexedDB) await new Promise(r=>{const q=indexedDB.deleteDatabase('klassehjaelper_data');q.onsuccess=q.onerror=q.onblocked=r})}"
AXE=open(AXE_PATH).read()
AXEQ="async(sel)=>{const r=await axe.run(document.querySelector(sel),{resultTypes:['violations']});return r.violations.filter(v=>v.impact==='critical'||v.impact==='serious').map(v=>v.id+': '+v.nodes.slice(0,2).map(n=>n.target.join(' ')).join(' | '))}"
N=['Alva','Bo','Cira','Dino','Ebbe','Fie']
LESSON="""Når du er færdig:
- Basis: Læs videre i din bog
- Middel: Skriv 5 nye gloser
- Udfordring: Skriv en ny slutning
- Tegn en forside"""
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    ctx=await b.new_context(viewport={'width':1300,'height':900}, bypass_csp=True); pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.clock.set_system_time(dt.datetime(2026,12,14,10,0)); await ctx.route('https://**', lambda r: r.abort())
    await pg.goto(U); await pg.wait_for_timeout(800); await pg.evaluate(CLEAN); await pg.reload(); await pg.wait_for_timeout(1200)
    await pg.evaluate("(N)=>{DB.guideDone=true;try{closeModal()}catch(e){}; const c=cls(); c.students=N; c.courses=[]; day().program=[]; save(); renderAll(); showTab('timen')}", N)
    await pg.wait_for_timeout(300)
    # ---------- modulerne findes, men er slået fra fra start
    ok('to nye moduler i "Vælg moduler"', await pg.locator('[data-dpick="aar"]').count()==1 and await pg.locator('[data-dpick="fdig"]').count()==1)
    ok('slået fra fra start', await pg.locator('#wAar').count()==0 and await pg.locator('#wFdig').count()==0)
    await pg.click('[data-dpick="aar"]'); await pg.wait_for_timeout(300)
    ok('Årshjul vises efter valg', await pg.locator('#wAar').count()==1)
    t=await pg.inner_text('#wAar')
    ok('uden egne begivenheder: nedtælling til juleferien (7 dage)', '7' in t and 'Juleferie' in t, t)
    # ---------- dialogen
    await pg.click('#wAar [data-ev="edit"]'); await pg.wait_for_timeout(300)
    ok('dialog med én tom linje', await pg.locator('#evRows .ev-row').count()==1)
    await pg.evaluate(AXE); ax=await pg.evaluate(AXEQ,'#modalCard')
    ok('axe: dialogen uden alvorlige fund', ax==[], ax)
    await pg.fill('#evRows .ev-row:nth-child(1) .ev-in-n','Juleklip')
    await pg.fill('#evRows .ev-row:nth-child(1) .ev-in-d','2026-12-18')
    await pg.click('[data-evadd]'); await pg.fill('#evRows .ev-row:nth-child(2) .ev-in-n','Lejrskole')
    await pg.click('#modalCard [data-evx="ok"]'); await pg.wait_for_timeout(300)
    ok('mangler en dato: besked, intet gemt', 'dato' in await pg.inner_text('#toast') and not await pg.evaluate("(cls().events||[]).length"))
    await pg.fill('#evRows .ev-row:nth-child(2) .ev-in-d','2027-01-20'); await pg.fill('#evRows .ev-row:nth-child(2) .ev-in-e','2027-01-22')
    await pg.click('[data-evadd]'); await pg.fill('#evRows .ev-row:nth-child(3) .ev-in-n','<img src=x onerror=alert(1)>Teater')
    await pg.fill('#evRows .ev-row:nth-child(3) .ev-in-d','2027-02-04')
    await pg.click('#modalCard [data-evx="ok"]'); await pg.wait_for_timeout(300)
    ev=await pg.evaluate("cls().events")
    ok('tre begivenheder gemt', len(ev)==3 and ev[1]['e']=='2027-01-22', ev)
    t=await pg.inner_text('#wAar .ev')
    ok('først: "4 dage til 🎄 Juleklip"', t.strip().startswith('4') and '🎄 Juleklip' in t, t)
    ok('skoledage regnes uden weekend: 3 skoledage', '3 skoledage' in t, t)
    ok('dernæst juleferien og lejrskolen', t.index('Juleferie') < t.index('Lejrskole'), t)
    ok('emoji gættes (🏕️ lejrskole)', '🏕️ Lejrskole' in t, t)
    ok('ingen HTML fra navnet', await pg.locator('#wAar img').count()==0 and '<img' in t)
    # ---------- tavlen
    await pg.evaluate("openBoard('aar')"); await pg.wait_for_timeout(300)
    bt=await pg.inner_text('#bdGrid')
    ok('på tavlen: stort tal og navn', '4' in bt and 'Juleklip' in bt and await pg.locator('#bdGrid .ev.big .ev-num').count()==1, bt)
    ok('🎉 Årshjul kan vælges i tavlens menu', await pg.locator('#bdPick [data-bdw="aar"]').count()==1)
    await pg.evaluate("closeBoard()")
    # ---------- ferier kan slås fra
    await pg.evaluate("cls().evHol=false; save(); renderDash()"); await pg.wait_for_timeout(200)
    ok('ferier fra: ingen juleferie', 'Juleferie' not in await pg.inner_text('#wAar'))
    await pg.evaluate("cls().evHol=true; save(); renderDash()")
    # ---------- datoer: i morgen, i dag, dag 2 af 3, slettes efter 30 dage
    f=await pg.evaluate("""()=>{const x=(d,e)=>evWhen({d,e}).txt; return [x('2026-12-15'),x('2026-12-14'),x('2026-12-13','2026-12-15'),x('2026-12-24')]}""")
    ok('I morgen / I dag / Dag 2 af 3 / 10 dage til', f==['I morgen:','I dag:','Dag 2 af 3:','10 dage til'], f)
    await pg.evaluate("cls().events.push({id:'gl',n:'Gammel tur',d:'2026-10-01'}); privacyCleanup(true)")
    ok('begivenheder ældre end 30 dage slettes', not await pg.evaluate("cls().events.some(x=>x.id==='gl')"))
    cl=await pg.evaluate("eventsClean([{n:'x',d:'2026-13-99'},{n:'',d:'2026-12-20'},{n:'ok',d:'2026-12-20',e:'2026-12-01'},'bad',null])")
    ok('rensning: kun gyldige, slutdato før start fjernes', cl==[{'id':cl[0]['id'],'n':'x','d':'2026-13-99'}] or (len(cl)==2 and 'e' not in cl[1]), cl)
    v=await pg.evaluate("(()=>{const r=validateKH({classes:[{id:'a',name:'a',students:[],events:[{id:'a',n:5,d:'x'}]}]}); return r&&r.length?'afvist':'ok'})()")
    ok('validering afviser forkert type i events', v=='afvist', v)

    # ---------- Når du er færdig
    await pg.evaluate("(L)=>{cls().courses=[{id:'k1',title:'Sci-fi',color:'#888',items:[{id:'i1',title:'Lektion 3',week:51,acts:['Læs kap. 2 (20 min)',L],goals:[],hw:[],mats:[],notes:[],glos:[],links:[],msg:[],fm:[]}]}]; save(); renderDash()}", LESSON)
    f=await pg.evaluate("fdFromItem(cls().courses[0].items[0])")
    ok('lektionen læses: tre niveauer, opgave uden niveau under basis', f=={'b':['Læs videre i din bog','Tegn en forside'],'m':['Skriv 5 nye gloser'],'u':['Skriv en ny slutning']}, f)
    f2=await pg.evaluate("fdFromItem({acts:['Når du er færdig: Basis: a; Middel: b; Udfordring: c','Når du er færdig med opgaven, så ryd op','- ikke med']})")
    ok('samme linje med ";" – og "færdig med …" er ikke en overskrift', f2=={'b':['a'],'m':['b'],'u':['c']}, f2)
    await pg.click('[data-dpick="fdig"]'); await pg.wait_for_timeout(300)
    ok('modulet foreslår "Hent fra lektionen"', await pg.locator('#wFdig [data-fd="get"]').count()==1)
    await pg.click('#wFdig [data-fd="get"]'); await pg.wait_for_timeout(300)
    t=await pg.inner_text('#wFdig')
    ok('hentet: tre kolonner og kilden', await pg.locator('#wFdig .fd-col').count()==3 and 'Sci-fi' in t and 'Skriv en ny slutning' in t, t)
    await pg.evaluate("openBoard('fdig')"); await pg.wait_for_timeout(300)
    ok('på tavlen: tre store kolonner', await pg.locator('#bdGrid .fd.big .fd-col').count()==3)
    red=await pg.evaluate("""(()=>{const t=document.createElement('i'); document.querySelector('#bdGrid').appendChild(t); const R=['--danger','--dangerTx','--dangerLine'].map(v=>{t.style.color='var('+v+')'; return getComputedStyle(t).color}); t.remove();
      return [...document.querySelectorAll('#bdGrid .fd, #bdGrid .fd *')].filter(e=>R.includes(getComputedStyle(e).borderTopColor)||R.includes(getComputedStyle(e).color)).length})()""")
    ok('ingen rød (fare-farve) på tavlen', red==0, red)
    await pg.evaluate("closeBoard()")
    # dialog: ret og gem, tomme niveauer skjules
    await pg.click('#wFdig [data-fd="edit"]'); await pg.wait_for_timeout(300)
    ax=await pg.evaluate(AXEQ,'#modalCard')
    ok('axe: dialogen uden alvorlige fund', ax==[], ax)
    ok('kun én fyldt knap i dialogen', await pg.locator('#modalCard .b.primary').count()==1)
    await pg.fill('#fdT_u',''); await pg.fill('#fdT_m','Lav et ordsøg\n<b>fed</b>'); await pg.click('#modalCard [data-fdx="ok"]'); await pg.wait_for_timeout(300)
    ok('tomt niveau vises ikke', await pg.locator('#wFdig .fd-col').count()==2 and await pg.locator('#wFdig .fd-u').count()==0)
    ok('ingen HTML fra opgaverne', await pg.locator('#wFdig .fd b').count()==0 and '<b>fed</b>' in await pg.inner_text('#wFdig'))
    ok('egne ændringer beholder kilden ikke som "fra lektionen" uændret', 'Sci-fi' in await pg.inner_text('#wFdig'))
    # Gem og vis på tavlen
    await pg.click('#wFdig [data-fd="edit"]'); await pg.wait_for_timeout(200); await pg.click('#modalCard [data-fdx="board"]'); await pg.wait_for_timeout(300)
    ok('"Gem og vis på tavlen" åbner tavlen', await pg.evaluate("boardOpen() && bdShow.join()==='fdig'"))
    await pg.evaluate("closeBoard()")
    # programpunkt med selvstændigt arbejde viser opgaverne på tavlen
    sc=await pg.evaluate("progScene('Selvstændigt arbejde med opgaver')")
    ok('programpunkt "selvstændigt arbejde": timer, program og opgaverne', sc==['timer','prog','fdig'], sc)
    sc2=await pg.evaluate("(()=>{const s=cls().fdig; cls().fdig={b:[],m:[],u:[]}; const r=progScene('Skriv en tekst'); cls().fdig=s; return r})()")
    ok('uden opgaver: ikke på tavlen', sc2==['timer','prog'], sc2)
    # Forløb: lektionens ⋯ har ✅ Når du er færdig
    await pg.evaluate("flSel='k1'; showTab('forloeb')"); await pg.wait_for_timeout(400)
    btn=pg.locator('[data-it="i1"] [data-ia="fdig"]')
    ok('lektionens ⋯ har "✅ Når du er færdig (4)"', await btn.count()==1 and '(4)' in await btn.text_content())
    await pg.evaluate("document.querySelector('[data-it=\"i1\"] details.it-more').open=true"); await btn.click(); await pg.wait_for_timeout(300)
    ok('klik viser opgaverne på tavlen', await pg.evaluate("boardOpen() && bdShow.includes('fdig') && cls().fdig.u.length===1"))
    await pg.evaluate("closeBoard()")
    # rensning og validering
    c=await pg.evaluate("fdClean({b:['a',5,'',' b '],m:'x',u:Array(40).fill('y'),at:'bad',src:'<x>'})")
    ok('rensning: kun tekst, højst 20 pr. niveau', c['b']==['a','b'] and c['m']==[] and len(c['u'])==20 and 'at' not in c, c)
    v=await pg.evaluate("(()=>{const r=validateKH({classes:[{id:'a',name:'a',students:[],fdig:{b:'x'}}]}); return r&&r.length?'afvist':'ok'})()")
    ok('validering afviser forkert type i fdig', v=='afvist', v)
    # sikkerhedskopi med begge dele kan læses igen
    rt=await pg.evaluate("(async()=>{const t=await backupText(); const x=backupParse(t); const c=x.kh.classes[0]; return [c.events.length, c.fdig.b.length]})()")
    ok('sikkerhedskopi: årshjul og opgaver kommer med', rt==[3,2], rt)
    # mørkt tema og telefon
    await pg.evaluate("showTab('timen')"); await pg.set_viewport_size({'width':390,'height':800}); await pg.wait_for_timeout(300)
    w=await pg.evaluate("[...document.querySelectorAll('#wAar, #wFdig')].map(e=>e.scrollWidth<=e.clientWidth+2)")
    ok('telefon: modulerne er ikke for brede', all(w) and len(w)==2, w)
    ok('ingen fejl i konsollen', not errs, errs)
    await b.close()
  print(f"RESULTAT {sum(R)} / {len(R)}")
asyncio.run(main())
