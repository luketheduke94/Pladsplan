# Gloser, udtale og tidslinje (Pakke 3, 2.44) – kun opdigtede navne
import asyncio
from playwright.async_api import async_playwright
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, PP_DIST, AXE_PATH, CHROME, FIX
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:400]))
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    ctx=await b.new_context(viewport={'width':1300,'height':900}); pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    await ctx.route(lambda u: u.startswith('https://'), lambda r: r.abort())
    # falsk talesyntese, så udtalen kan testes
    await ctx.add_init_script("""window.__said=[]; window.SpeechSynthesisUtterance=function(t){this.text=t};
      Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{getVoices:()=>[{lang:'en-GB',name:'UK',localService:true},{lang:'en-US',name:'US',localService:true},{lang:'da-DK',name:'DK',localService:true}],cancel(){},speak(u){window.__said.push([u.text,u.lang,u.voice&&u.voice.name])}}});
      window.SpeechSynthesisUtterance=function(t){this.text=t};""")
    await pg.goto(U); await pg.wait_for_timeout(800)
    await pg.evaluate("async()=>{localStorage.clear(); await new Promise(r=>{const q=indexedDB.deleteDatabase('klassehjaelper_data');q.onsuccess=q.onerror=q.onblocked=r})}"); await pg.reload(); await pg.wait_for_timeout(1200)
    await pg.evaluate("DB.guideDone=true;try{closeModal()}catch(e){}; cls().name='6. klasse'; cls().students=['Ada','Bo']; save(); renderAll()")
    # ---- formater
    r=await pg.evaluate("lsParse('glos','spaceship = rumskib\\n- alien\\t rumvæsen\\nGloser: planet = planet\\nukendt linje\\n# kommentar')")
    ok('gloser: =, tabulator, “Gloser:” og fejl', r['rows']==[['spaceship','rumskib'],['alien','rumvæsen'],['planet','planet']] and r['bad']==[4], r)
    r=await pg.evaluate("lsParse('tl','1789 = Den franske revolution\\n1849: Grundloven\\nca. 1000 f.Kr. – Bronzealderen\\n500 f.Kr. = Oldtid\\nikke et år = x')")
    ok('tidslinje: =, :, –, f.Kr. og fejl', [x[0] for x in r['rows']]==['1789','1849','ca. 1000 f.Kr.','500 f.Kr.'] and r['bad']==[5], r)
    ok('f.Kr. regnes som før år 0', await pg.evaluate("yearVal('ca. 1000 f.Kr.')===-1000 && yearVal('500 f.Kr.')===-500 && yearVal('1849')===1849"))
    # ---- gloser i forløb (kolonne, linje i celle, felt)
    await pg.evaluate("""cls().courses=[{id:'k1',title:'Sci-fi',color:'#3d8bff',hold:'',fm:[],about:newItem('Om'),items:[
        {...newItem('Space words'),id:'i1',week:50,acts:['Tirsdag\\n1. Intro\\nGloser: robot = robot, moon = måne'],glos:['spaceship = rumskib','alien = rumvæsen']},
        {...newItem('Danmark'),id:'i2',week:51,acts:['Tidslinje:\\n1849 = Grundloven\\n1864 = Krigen mod Preussen\\n1920 = Genforeningen']},
        {...newItem('Læs'),id:'i3',week:52,acts:['Læs kapitel 2']}]}]; save(); flSel='k1'; showTab('forloeb'); renderForloeb()""")
    await pg.wait_for_timeout(200)
    ok('lektionen viser feltet 🔤 Gloser', await pg.locator('[data-it="i1"] .f-glos').count()==1)
    await pg.evaluate("document.querySelectorAll('details.it-more').forEach(d=>d.open=true)")  # OPEN_IT: lektionens værktøjer ligger i ⋯ (2.48)
    ok('🔤-knap med antal (felt + linje i cellen)', '(4)' in await pg.inner_text('[data-it="i1"] [data-ia="glos"]'))
    await pg.evaluate("document.querySelectorAll('details.it-more').forEach(d=>d.open=true)")  # OPEN_IT: lektionens værktøjer ligger i ⋯ (2.48)
    ok('📅-knap ved lektion med årstal, ingen knapper ved almindelig lektion', await pg.locator('[data-it="i2"] [data-ia="tl"]').count()==1 and await pg.locator('[data-it="i3"] [data-ia="glos"], [data-it="i3"] [data-ia="tl"]').count()==0)
    await pg.evaluate("document.querySelectorAll('details.it-more').forEach(d=>d.open=true)")  # OPEN_IT: lektionens værktøjer ligger i ⋯ (2.48)
    await pg.click('[data-it="i1"] [data-ia="glos"]'); await pg.wait_for_timeout(300)
    ok('gloserne åbnes på tavlen', await pg.evaluate("boardOpen() && bdShow.includes('glos')") and 'spaceship' in await pg.inner_text('#board .gl-w'))
    ok('“1 af 4” og betydningen er skjult', '1 af 4' in await pg.inner_text('#board .gl .chip') and await pg.locator('#board .gl-m.hide').count()==1)
    await pg.keyboard.press('v'); await pg.wait_for_timeout(80)
    ok('V viser betydningen', await pg.inner_text('#board .gl-m')=='rumskib')
    await pg.keyboard.press('ArrowRight'); await pg.wait_for_timeout(80)
    ok('→ går til næste kort og skjuler betydningen', 'alien' in await pg.inner_text('#board .gl-w') and await pg.locator('#board .gl-m.hide').count()==1)
    await pg.keyboard.press('ArrowLeft'); await pg.wait_for_timeout(80)
    ok('← går tilbage', 'spaceship' in await pg.inner_text('#board .gl-w'))
    # udtale
    await pg.click('#board [data-gl="say"]')
    said=await pg.evaluate("__said")
    ok('🔊 læser det engelske ord op med britisk stemme', said and said[-1]==['spaceship','en-GB','UK'], said)
    await pg.keyboard.press('u')
    ok('U læser også op', len(await pg.evaluate("__said"))==2)
    await pg.click('#board [data-gl="lang"]'); await pg.click('#board [data-gl="say"]')
    said=await pg.evaluate("__said")
    ok('skift til amerikansk stemme (huskes)', said[-1][1:]==['en-US','US'] and await pg.evaluate("DB.glosLang")=='en-US', said)
    await pg.click('#board [data-gl="rev"]'); await pg.wait_for_timeout(50)
    ok('dansk først', await pg.inner_text('#board .gl-w')=='rumskib')
    await pg.click('#board [data-gl="say"]')
    ok('udtalen er stadig det engelske ord', (await pg.evaluate("__said"))[-1][0]=='spaceship')
    await pg.click('#board [data-gl="mix"]'); await pg.wait_for_timeout(50)
    ok('bland giver alle fire kort', sorted(await pg.evaluate("GL.order"))==[0,1,2,3])
    await pg.locator('#board').screenshot(path='fag_glos.png')
    # uden engelsk stemme
    await pg.evaluate("speechSynthesis.getVoices=()=>[{lang:'da-DK',name:'DK',localService:true}]")
    await pg.click('#board [data-gl="say"]'); await pg.wait_for_timeout(100)
    ok('uden engelsk stemme: besked i stedet for dansk oplæsning', 'engelsk stemme' in await pg.evaluate("document.body.textContent"))
    await pg.evaluate("closeBoard()")
    # ---- dialogen: skriv, gem, quiz
    await pg.evaluate("listBuilder('glos',{n:'',text:''})"); await pg.wait_for_timeout(100)
    await pg.fill('#lsName','Uge 50'); await pg.fill('#lsText','sun = sol\nstar = stjerne\nforkert linje')
    info=await pg.inner_text('#lsInfo')
    ok('dialogen tæller og viser fejl', '2 ord' in info and 'linje 3' in info, info)
    await pg.click('[data-ls="save"]'); await pg.wait_for_timeout(100)
    ok('listen gemmes', await pg.evaluate("cls().lister.length===1 && cls().lister[0].kind==='glos' && cls().lister[0].rows.length===2"))
    await pg.click('[data-ls="quiz"]'); await pg.wait_for_timeout(100)
    ok('“Lav quiz” åbner Quizbyggeren med gloserne', 'sun = sol' in await pg.input_value('#qbText'))
    await pg.evaluate("closeModal()")
    await pg.evaluate("listBuilder('glos')"); await pg.wait_for_timeout(100)
    await pg.select_option('#lsCourse','k1'); await pg.click('[data-ls="fetch"]'); await pg.wait_for_timeout(100)
    ok('hent fra forløbet: 4 gloser (ikke årstallene)', (await pg.input_value('#lsText')).count('=')>=4 and '1849' not in await pg.input_value('#lsText'))
    await pg.evaluate("closeModal()")
    # ---- tidslinje
    await pg.evaluate("flSel='k1'; showTab('forloeb'); renderForloeb()"); await pg.wait_for_timeout(100)
    await pg.evaluate("document.querySelectorAll('details.it-more').forEach(d=>d.open=true)")  # OPEN_IT: lektionens værktøjer ligger i ⋯ (2.48)
    await pg.click('[data-it="i2"] [data-ia="tl"]'); await pg.wait_for_timeout(300)
    ok('tidslinjen åbnes med 3 kort', await pg.locator('#board .tl-c').count()==3)
    ok('kortene starter aldrig i rigtig rækkefølge', not all(await pg.evaluate("tlRight(TL.order, cls().tlCur)")))
    ok('årstallene er skjult', await pg.locator('#board .tl-y').count()==0)
    await pg.click('#board [data-tl="check"]'); await pg.wait_for_timeout(80)
    ok('Tjek: grøn/grå og antal', await pg.locator('#board .tl-c.ok, #board .tl-c.no').count()==3 and 'ligger rigtigt' in await pg.inner_text('#board .tl-res'))
    ok('ingen røde markeringer', await pg.evaluate("[...document.querySelectorAll('#board .tl-c')].every(c=>!/rgb\\(2[0-9]{2}, [0-6]?[0-9], [0-6]?[0-9]\\)/.test(getComputedStyle(c).borderColor))"))
    # træk kortene på plads med musen
    async def drag_to_sorted():
      for _ in range(4):
        order=await pg.evaluate("TL.order"); yrs=await pg.evaluate("TL.order.map(i=>yearVal(cls().tlCur.rows[i][0]))")
        tgt=sorted(range(3), key=lambda k: yrs[k])
        if [order[k] for k in tgt]==order: break
        # flyt det tidligste kort, der ikke ligger rigtigt, til sin plads
        want=[order[k] for k in tgt]
        p=next(k for k in range(3) if order[k]!=want[k]); card=want[p]
        src=await pg.locator(f'#board .tl-c[data-tli="{card}"]').bounding_box(); dst=await pg.locator('#board .tl-c').nth(p).bounding_box()
        await pg.mouse.move(src['x']+src['width']/2, src['y']+src['height']/2); await pg.mouse.down()
        await pg.mouse.move(src['x']+src['width']/2+10, src['y']+src['height']/2, steps=2)
        await pg.mouse.move(dst['x']+dst['width']/2, dst['y']+dst['height']/2, steps=8); await pg.mouse.up(); await pg.wait_for_timeout(80)
    await drag_to_sorted()
    await pg.click('#board [data-tl="check"]'); await pg.wait_for_timeout(80)
    ok('kortene kan trækkes på plads → alle rigtige', 'Alle kort' in await pg.inner_text('#board .tl-res'), await pg.evaluate("TL.order"))
    ok('rigtige kort viser årstallet', await pg.locator('#board .tl-y').count()==3)
    await pg.locator('#board').screenshot(path='fag_tl.png')
    # tastatur
    await pg.click('#board [data-tl="mix"]'); await pg.wait_for_timeout(80)
    o0=await pg.evaluate("TL.order")
    await pg.locator('#board .tl-c').nth(0).focus(); await pg.keyboard.press('ArrowRight'); await pg.wait_for_timeout(80)
    ok('← / → flytter kortet med fokus', await pg.evaluate("TL.order")==[o0[1],o0[0],o0[2]] and await pg.evaluate("document.activeElement.dataset.tli")==str(o0[0]))
    await pg.click('#board [data-tl="key"]'); await pg.wait_for_timeout(80)
    ok('Facit lægger kortene i orden', all(await pg.evaluate("tlRight(TL.order, cls().tlCur)")))
    await pg.click('#board [data-tl="years"]')
    ok('Årstal viser alle årstal', await pg.locator('#board .tl-y').count()==3)
    await pg.evaluate("closeBoard()")
    # ---- import af Gloser-kolonnen (skabelonen) via Word
    ok('Gloser-kolonnen kendes', await pg.evaluate("headerKind('Gloser')==='glos' && headerKind('Vocabulary')==='glos' && fieldOf('Gloser')==='glos'"))
    rt=await pg.evaluate("""async()=>{const c=cls().courses[0]; const f=new File([docxBuild(c)],'x.docx'); const p=blocksToPlan(await readFileBlocks(f),'x'); return p.items.map(i=>i.glos)}""")
    ok('Word → ind igen: gloserne står i Gloser-kolonnen', rt[0]==['spaceship = rumskib','alien = rumvæsen'], rt)
    gl=await pg.evaluate("""(()=>{const it=newItem(); addText(it,'glos','a = b; c = d, e = f'); addText(it,'acts','Gloser: x = y'); return [it.glos, it.acts]})()""")
    ok('flere gloser i én celle deles op', gl[0][:3]==['a = b','c = d','e = f'] and 'x = y' in gl[0], gl)
    # ---- gem, rens og validering
    await pg.wait_for_timeout(500); await pg.reload(); await pg.wait_for_timeout(1300)
    ok('lister og tavlens gloser/tidslinje huskes', await pg.evaluate("cls().lister.length===1 && cls().glosCur.rows.length===4 && cls().tlCur.rows.length===3"))
    c=await pg.evaluate("listsClean([{kind:'glos',n:'x',rows:[['a','b'],['c'],[1,2],['','x']],evil:1},{kind:'ond',rows:[['a','b']]},null])")
    ok('rensning af lister', len(c)==1 and c[0]['rows']==[['a','b']] and 'evil' not in c[0], c)
    ok('gamle lektioner får et tomt Gloser-felt', await pg.evaluate("(()=>{const c={id:'x',name:'x',students:[],courses:[{id:'c',title:'t',items:[{id:'i',title:'t',acts:[]}],about:{}}]}; normalizeClass(c); return Array.isArray(c.courses[0].items[0].glos) && Array.isArray(c.courses[0].about.glos)})()"))
    e=await pg.evaluate("(()=>{const e=[];vCheck(VDB,JSON.parse(JSON.stringify(DB)),'DB',m=>e.push(m));return e})()")
    ok('validering godtager gloser og tidslinjer', not e, e)
    e=await pg.evaluate("(()=>{const e=[];vCheck(VDB,{classes:[{lister:[{rows:'x'}]}]},'DB',m=>e.push(m));return e.length})()")
    ok('validering afviser ødelagte lister', e>0)
    ok('XSS i gloser og tidslinje', await pg.evaluate("""(()=>{lsShow('glos',{n:'<b>x</b>',rows:[['<img src=x onerror=window.__x=1>','<i>y</i>']]}); const a=!document.querySelector('#board .gl img, #board .gl i'); lsShow('tl',{n:'t',rows:[['1','<img src=x onerror=window.__x=1>'],['2','b']]}); return a && !document.querySelector('#board .tl img') && !window.__x})()"""))
    ok('ingen sidefejl', not errs, errs)
    await b.close()
  print(f'RESULTAT {sum(R)} / {len(R)}')
asyncio.run(main())
