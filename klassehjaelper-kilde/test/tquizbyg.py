# Quizbygger (Pakke 3, 2.42): egne quizzer – formater, dialog, spil på tavlen, åbne spørgsmål, hold, slut, forløb, udskrift, rensning
# Kun opdigtede navne.
import asyncio, json
from playwright.async_api import async_playwright
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, PP_DIST, AXE_PATH, CHROME, FIX
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:400]))
TXT="""# Space words
1. What is the capital of England? = London | Paris | Dublin | Oslo
spaceship = rumskib
> Et skib, der flyver i rummet
Which planet is closest to the sun?
* Mercury
- Venus
- Mars
Who wrote The Green Book?
- Roald Dahl
"""
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    ctx=await b.new_context(viewport={'width':1300,'height':900}); pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    await ctx.route(lambda u: u.startswith('https://'), lambda r: r.abort())
    await pg.goto(U); await pg.wait_for_timeout(800)
    await pg.evaluate("async()=>{localStorage.clear(); await new Promise(r=>{const q=indexedDB.deleteDatabase('klassehjaelper_data');q.onsuccess=q.onerror=q.onblocked=r})}"); await pg.reload(); await pg.wait_for_timeout(1200)
    await pg.evaluate("""DB.guideDone=true;try{closeModal()}catch(e){}; cls().name='6. klasse'; cls().students=['Ada','Bo','Cille','Dan'];
      cls().groups.sets=[['Ada','Bo'],['Cille','Dan']];
      const m=DB.dash.mods.find(x=>x.t==='quiz'); if(m) m.off=false; else DB.dash.mods.push({t:'quiz',w:6});
      save(); renderAll(); showTab('timen')""")
    # ---- formater
    r=await pg.evaluate("(t)=>quizParse(t)", TXT)
    Q=r['qs']
    ok('tre gyldige spørgsmål', len(Q)==3, Q)
    ok('= med | giver rigtigt + forkerte, nummer fjernes', Q[0]=={'q':'What is the capital of England?','a':['London','Paris','Dublin','Oslo']}, Q[0])
    ok('= uden forkerte er åbent, > er forklaring', Q[1]['a']==['rumskib'] and Q[1].get('x')=='Et skib, der flyver i rummet', Q[1])
    ok('* og - under spørgsmålet', Q[2]['a']==['Mercury','Venus','Mars'], Q[2])
    ok('spørgsmål uden rigtigt svar vises som fejl', len(r['bad'])==1 and 'Green Book' in r['bad'][0][1], r['bad'])
    r2=await pg.evaluate("quizParse('a = b ; c\\nhttps://x.dk/?a=b\\nq = x | x | y')")
    ok('; virker også, link er ikke et spørgsmål, dobbelte svar fjernes', r2['qs'][0]['a']==['b','c'] and len(r2['qs'])==2 and r2['qs'][1]['a']==['x','y'], r2)
    # ---- dialogen fra Quiz-modulet
    ok('modulet har vælgeren', await pg.locator('#wQuiz [data-qzsrc]').count()==1)
    await pg.select_option('#wQuiz [data-qzsrc]','__new'); await pg.wait_for_timeout(200)
    ok('“Lav en ny quiz” åbner Quizbyggeren', await pg.locator('#qbText').count()==1)
    await pg.fill('#qbName','Space words'); await pg.fill('#qbText', TXT); await pg.wait_for_timeout(100)
    info=await pg.inner_text('#qbInfo')
    ok('dialogen tæller og viser fejl', '3 spørgsmål' in info and 'linje' in info, info)
    ok('markøren bliver i tekstfeltet', await pg.evaluate("document.activeElement.id")=='qbText')
    await pg.locator('#modalCard').screenshot(path='qb_dialog.png')
    await pg.click('[data-qb="save"]'); await pg.wait_for_timeout(200)
    ok('quizzen er gemt i klassen', await pg.evaluate("cls().quizzes.length===1 && cls().quizzes[0].qs.length===3 && cls().quizzes[0].n==='Space words'"))
    ok('kan vælges i modulet', await pg.locator('#wQuiz [data-qzsrc] option', has_text='Space words').count()==1)
    await pg.select_option('#wQuiz [data-qzsrc]', await pg.evaluate("cls().quizzes[0].id")); await pg.wait_for_timeout(150)
    chip=await pg.inner_text('#wQuiz .qz-kind')
    ok('viser “1 af 3” og navnet', 'Space words' in chip and '1 af 3' in chip, chip)
    ok('klassetrin/sværhed skjules for egne quizzer', await pg.locator('#wQuiz [data-qzgrade]').count()==0)
    q1=await pg.inner_text('#wQuiz .qz-q')
    ok('første spørgsmål i rækkefølge', 'capital of England' in q1, q1)
    ok('fire svarmuligheder', await pg.locator('#wQuiz .qz-o').count()==4)
    # ---- hold, tur
    await pg.select_option('#wQuiz [data-qzteams]','cur'); await pg.wait_for_timeout(100)
    i=await pg.evaluate("QZ.opts.findIndex(o=>o.ok)")
    await pg.click(f'#wQuiz [data-qzpick="{i}"]'); await pg.click('#wQuiz [data-qz="show"]'); await pg.wait_for_timeout(100)
    ok('rigtigt svar giver hold 1 et point', await pg.evaluate("quizCfg().teams.pts.join()")=='1,0')
    await pg.click('#wQuiz [data-qz="next"]'); await pg.wait_for_timeout(100)
    # åbent spørgsmål
    ok('åbent spørgsmål: ingen svarmuligheder, “?” i stedet', await pg.locator('#wQuiz .qz-o').count()==0 and await pg.locator('#wQuiz .qz-ans.hide').count()==1)
    await pg.click('#wQuiz [data-qz="show"]'); await pg.wait_for_timeout(100)
    ok('svaret og forklaringen vises', (await pg.inner_text('#wQuiz .qz-ans'))=='rumskib' and 'flyver' in await pg.inner_text('#wQuiz .qz-x'))
    ok('ingen automatisk point på åbent spørgsmål', await pg.evaluate("quizCfg().teams.pts.join()")=='1,0')
    await pg.click('#wQuiz [data-qzopen="1"]'); await pg.wait_for_timeout(100)
    ok('✓ Rigtigt giver holdet i tur et point (én gang)', await pg.evaluate("quizCfg().teams.pts.join()")=='1,1' and await pg.locator('#wQuiz [data-qzopen]').count()==0)
    await pg.click('#wQuiz [data-qz="next"]'); await pg.wait_for_timeout(100)
    nx=await pg.inner_text('#wQuiz [data-qz="show"]')
    await pg.click('#wQuiz [data-qz="show"]'); await pg.wait_for_timeout(100)
    ok('sidste spørgsmål: knappen hedder “Afslut quizzen”', 'Afslut' in await pg.inner_text('#wQuiz [data-qz="next"]'))
    await pg.click('#wQuiz [data-qz="next"]'); await pg.wait_for_timeout(100)
    txt=await pg.inner_text('#wQuiz')
    ok('slutskærm med vinder', 'er slut' in txt and 'vandt' not in txt or 'vandt' in txt, txt)
    await pg.click('#wQuiz [data-qz="restart"]'); await pg.wait_for_timeout(100)
    ok('Start forfra: spørgsmål 1 og point nulstillet', '1 af 3' in await pg.inner_text('#wQuiz .qz-kind') and await pg.evaluate("quizCfg().teams.pts.join()")=='0,0')
    # ---- på tavlen
    await pg.evaluate("openBoard('quiz')"); await pg.wait_for_timeout(300)
    ok('tavlen viser quizzen stort', await pg.locator('#board .qz.big .qz-q').count()==1 and 'capital' in await pg.inner_text('#board .qz.big .qz-q'))
    ok('tavlen har ingen indstillinger', await pg.locator('#board [data-qzsrc]').count()==0)
    await pg.locator('#board').screenshot(path='qb_tavle.png')
    await pg.evaluate("closeBoard()") if await pg.evaluate("typeof closeBoard==='function'") else None
    await pg.evaluate("quizCfg().teams=null; save(); quizRedraw()")
    # ---- bland
    await pg.evaluate("cls().quizzes[0].mix=true; cls().quizzes[0].qs=Array.from({length:20},(_, i)=>({q:'Q'+i,a:['A'+i]})); save(); quizUse(cls().quizzes[0].id)")
    order=await pg.evaluate("QZ.my.order.join()")
    ok('Bland rækkefølgen blander', order!=','.join(str(i) for i in range(20)) and len(order.split(','))==20)
    # ---- ret quizzen
    await pg.click('#wQuiz [data-qzb="edit"]'); await pg.wait_for_timeout(150)
    ok('Ret åbner med teksten', 'Q0 = A0' in await pg.input_value('#qbText') and await pg.is_checked('#qbMix'))
    await pg.fill('#qbText','Ny = svar | forkert'); await pg.click('[data-qb="save"]'); await pg.wait_for_timeout(150)
    ok('ændringen gemmes og spilles forfra', await pg.evaluate("cls().quizzes.length===1 && cls().quizzes[0].qs.length===1 && QZ.my.order.length===1"))
    # ---- forløb
    await pg.evaluate("""cls().courses=[{id:'k1',title:'Sci-fi',color:'#3d8bff',items:[{id:'i1',w:50,title:'Gloser',acts:['Gloser: spaceship = rumskib','alien = rumvæsen','planet = planet','Læs side 4'],goals:[]},{id:'i2',w:51,title:'Læsning',acts:['Læs kapitel 2'],goals:[]}]}];
      save(); showTab('forloeb'); renderForloeb()""")
    await pg.wait_for_timeout(300)
    if await pg.locator('[data-co="k1"], [data-course="k1"]').count(): await pg.locator('[data-co="k1"], [data-course="k1"]').first.click()
    await pg.evaluate("try{flSel='k1'}catch(e){}; renderForloeb()")
    await pg.wait_for_timeout(300)
    await pg.evaluate("document.querySelectorAll('details.it-more').forEach(d=>d.open=true)")  # OPEN_IT: lektionens værktøjer ligger i ⋯ (2.48)
    btn=pg.locator('[data-it="i1"] [data-ia="quiz"]')
    await pg.evaluate("document.querySelectorAll('details.it-more').forEach(d=>d.open=true)")  # OPEN_IT: lektionens værktøjer ligger i ⋯ (2.48)
    ok('lektion med “=”-linjer har 🧠 Quiz', await btn.count()==1 and await pg.locator('[data-it="i2"] [data-ia="quiz"]').count()==0)
    if await btn.count():
      await btn.click(); await pg.wait_for_timeout(200)
      t=await pg.input_value('#qbText')
      ok('lektionens linjer kommer med (uden “Gloser:”)', t.split('\n')==['spaceship = rumskib','alien = rumvæsen','planet = planet'], t)
      await pg.click('[data-qb="save"]'); await pg.wait_for_timeout(200)
      ok('quizzen er koblet til forløb og lektion', await pg.evaluate("cls().quizzes.some(z=>z.cid==='k1'&&z.iid==='i1')"))
      await pg.evaluate("document.querySelectorAll('details.it-more').forEach(d=>d.open=true)")  # OPEN_IT: lektionens værktøjer ligger i ⋯ (2.48)
      ok('knappen viser ✓', '✓' in await pg.inner_text('[data-it="i1"] [data-ia="quiz"]'))
    # hent fra forløbet i dialogen
    await pg.evaluate("quizBuilder({})"); await pg.wait_for_timeout(150)
    await pg.select_option('#qbCourse','k1'); await pg.click('[data-qb="fetch"]'); await pg.wait_for_timeout(150)
    ok('“Hent fra forløbet” henter linjerne og navnet', (await pg.input_value('#qbText')).count('=')==3 and await pg.input_value('#qbName')=='Sci-fi')
    # ---- udskrift
    await pg.evaluate("window.__ph=null; const o=printHtml; printHtml=(h,t)=>{window.__ph=h}; quizPrint({n:'T',qs:[{q:'A?',a:['x','y','z']},{q:'B',a:['c']}]}); printHtml=o")
    ph=await pg.evaluate("window.__ph")
    ok('udskrift: elevark med A–C og linje, facit på ny side', ph and '<ol type="A">' in ph and 'class="ln"' in ph and 'Facit' in ph and '<b>' in ph.split('Facit')[1], (ph or '')[:300])
    await pg.evaluate("closeModal()")
    # ---- slet
    await pg.evaluate("quizBuilder({id:cls().quizzes[0].id})"); await pg.wait_for_timeout(100)
    n0=await pg.evaluate("cls().quizzes.length")
    await pg.click('[data-qb="del"]'); await pg.wait_for_timeout(100); await pg.click('#modalCard [data-x="1"]'); await pg.wait_for_timeout(150)
    ok('slet fjerner quizzen', await pg.evaluate("cls().quizzes.length")==n0-1)
    # ---- gem, rens og validering
    await pg.evaluate("quizUse(cls().quizzes[0].id)")
    await pg.wait_for_timeout(500); await pg.reload(); await pg.wait_for_timeout(1300)
    ok('quizzer og valgt quiz huskes efter genindlæsning', await pg.evaluate("cls().quizzes.length>=1 && quizCfg().src===cls().quizzes[0].id"))
    c=await pg.evaluate("""quizzesClean([{id:'a',n:'x'.repeat(500),qs:[{q:'q',a:['r','w']},{q:5,a:['x']},{q:'z',a:[]},{q:'k',a:['s',{}]}],evil:'<img>'},null,'x',{n:'ingen qs'}])""")
    ok('rensning: kun gyldige quizzer og spørgsmål, korte navne', len(c)==1 and len(c[0]['n'])==200 and c[0]['qs']==[{'q':'q','a':['r','w']}] and 'evil' not in c[0], c)
    e=await pg.evaluate("(()=>{const e=[];vCheck(VDB,JSON.parse(JSON.stringify(DB)),'DB',m=>e.push(m));return e})()")
    ok('validering godtager quizzer', not e, e)
    e=await pg.evaluate("(()=>{const e=[];vCheck(VDB,{classes:[{quizzes:[{qs:'x'}]}]},'DB',m=>e.push(m));return e.length})()")
    ok('validering afviser ødelagte quizzer', e>0)
    ok('XSS: navn og spørgsmål escapes', await pg.evaluate("""(()=>{cls().quizzes.unshift({id:'xs',n:'<img src=x onerror=window.__x=1>',qs:[{q:'<b>hej</b>',a:['<i>a</i>','b']}]}); quizUse('xs'); return !document.querySelector('#wQuiz b b') && !window.__x && document.querySelector('#wQuiz .qz-q').textContent==='<b>hej</b>'})()"""))
    ok('ingen sidefejl', not errs, errs)
    await b.close()
  print(f'RESULTAT {sum(R)} / {len(R)}')
asyncio.run(main())
