# Quiz og brain break fra Dagens program (2.47, idé 4). Kun opdigtede navne.
import asyncio, datetime as dt
from playwright.async_api import async_playwright
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, PP_DIST, AXE_PATH, CHROME, FIX
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:400]))
CLEAN="async()=>{localStorage.clear(); if(window.indexedDB) await new Promise(r=>{const q=indexedDB.deleteDatabase('klassehjaelper_data');q.onsuccess=q.onerror=q.onblocked=r})}"
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    ctx=await b.new_context(viewport={'width':1300,'height':900}); pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.clock.install(time=dt.datetime(2026,12,10,10,0)); await ctx.route('https://**', lambda r: r.abort())
    await pg.goto(U); await pg.wait_for_timeout(800); await pg.evaluate(CLEAN); await pg.reload(); await pg.wait_for_timeout(1200)
    await pg.evaluate("""()=>{DB.guideDone=true;try{closeModal()}catch(e){}; const c=cls(); c.students=['Alva','Bo','Cira','Dino'];
      c.courses=[{id:'k1',title:'Space',color:'#888',items:[{id:'i1',title:'Uge 50',week:50,acts:['Torsdag\\n1. Opstart (5 min): Hvad ved vi?\\n2. Quiz om rummet (10 min)\\n3. Skriv (15 min)'],steps:[],hw:[],mats:[],links:[],msg:[],fm:[]}]}];
      c.quizzes=[{id:'q1',n:'Rummet',cid:'k1',iid:'i1',mix:false,qs:[{q:'Hvad hedder vores stjerne?',a:['Solen','Månen']},{q:'Planet nr. 3?',a:['Jorden','Mars']}]},{id:'q2',n:'Anden quiz',mix:false,qs:[{q:'X?',a:['Y','Z']}]}];
      quizCfg().src='q2'; day().program=[]; save(); renderAll(); showTab('timen')}""")
    await pg.evaluate("courseToProgram(cls().courses[0],[cls().courses[0].items[0]],true)")
    P=await pg.evaluate("day().program")
    ok('lektionens quiz knyttes til punktet, der nævner en quiz', P[1].get('quiz')=='q1' and 'quiz' not in P[0] and 'quiz' not in P[2], P)
    # ▶ quiz
    await pg.evaluate("openBoard('prog')"); await pg.wait_for_timeout(200)
    await pg.evaluate("bdShow=['timer','prog','calm']; renderBoard()")
    await pg.click('#board .prog.big li[data-i="1"] [data-pgi="play"]'); await pg.wait_for_timeout(400)
    ok('▶ starter netop lektionens quiz', await pg.evaluate("quizCfg().src")=='q1' and 'stjerne' in await pg.inner_text('#board'))
    ok('quizzen starter forfra', await pg.evaluate("QZ.my && QZ.my.i")==0)
    ok('tavlen viser timer og quiz', await pg.evaluate("bdShow")==['timer','quiz'])
    ok('"↩ Tilbage til aktiviteten" vises', await pg.locator('#board [data-bdback]').count()==1)
    await pg.click('#board [data-bdback]'); await pg.wait_for_timeout(300)
    ok('tilbage: tavlen viser det, den viste før', await pg.evaluate("bdShow")==['timer','prog','calm'], await pg.evaluate("bdShow"))
    ok('tilbage: quiz-punktet er krydset af', await pg.evaluate("day().program[1].done"))
    ok('knappen er væk igen', await pg.locator('#board [data-bdback]').count()==0)
    # brain break med egen tid
    await pg.evaluate("day().program.push({t:'Brain break',min:0,done:false}); save(); renderBoard()"); await pg.wait_for_timeout(100)
    ok('▶ ved brain break uden minutter', await pg.locator('#board .prog.big li[data-i="3"] [data-pgi="play"]').count()==1)
    await pg.click('#board .prog.big li[data-i="3"] [data-pgi="play"]'); await pg.wait_for_timeout(300)
    bbmin=await pg.evaluate("bbCur && bbCur.min")
    ok('brain break på tavlen', await pg.evaluate("bdShow")==['timer','bb'] and await pg.locator('#board [data-bdback]').count()==1)
    ok('timeren har brain breakens egen tid', await pg.evaluate("TM.total")==(bbmin or 3)*60 and await pg.evaluate("TM.run"), [await pg.evaluate("TM.total"),bbmin])
    # timerens slut → tilbage
    await pg.clock.run_for(((bbmin or 3)*60+3)*1000); await pg.wait_for_timeout(400)
    ok('timerens slut: tavlen viser det, den viste før', await pg.evaluate("bdShow")==['timer','prog','calm'], await pg.evaluate("bdShow"))
    ok('timerens slut: brain break er krydset af', await pg.evaluate("day().program[3].done"))
    ok('timerens slut: ingen tilbage-knap', await pg.locator('#board [data-bdback]').count()==0)
    await pg.evaluate("closeBoard()")
    # punkt med ordet quiz, men uden lektionens quiz: som før
    await pg.evaluate("day().program.push({t:'Quiz',min:5,done:false}); save(); progPlay(4)"); await pg.wait_for_timeout(300)
    ok('punkt uden quiz-id: Quiz-modulet som før, ingen tilbage-knap', await pg.evaluate("bdShow")==['timer','quiz'] and await pg.locator('#board [data-bdback]').count()==0)
    ok('… og den valgte quiz er uændret', await pg.evaluate("quizCfg().src")=='q1')
    await pg.evaluate("closeBoard(); timerSet(60)")
    # quiz-id, der ikke findes længere
    await pg.evaluate("day().program[1].done=false; day().program[1].quiz='findes-ikke'; save(); progPlay(1)"); await pg.wait_for_timeout(300)
    ok('slettet quiz: punktet virker som et almindeligt punkt', await pg.locator('#board [data-bdback]').count()==0)
    await pg.evaluate("closeBoard(); timerSet(60)")
    # ➕ Brain break i menuen
    await pg.evaluate("showTab('timen')"); await pg.wait_for_timeout(200)
    await pg.evaluate("day().program.forEach((p,i)=>p.done=i<1); save(); renderDash()")
    await pg.click('#wProg details.menu summary'); await pg.click('#wProg [data-pg="bb"]'); await pg.wait_for_timeout(200)
    P=await pg.evaluate("day().program.map(p=>p.t)")
    ok('➕ Brain break sættes ind efter punktet i gang', P[2]=='Brain break', P)
    # validering
    v=await pg.evaluate("""()=>{const d=JSON.parse(JSON.stringify(DB)); d.classes[0].days[today()].program[0].quiz=5; const r=validateKH(d); return r.join(' | ')}""")
    ok('validering af quiz-feltet', 'quiz' in v, v)
    ok('ingen fejl', not errs, errs)
    await pg.evaluate("day().program[1].done=false; day().program[1].quiz='q1'; save(); progPlay(1)"); await pg.wait_for_timeout(400)
    await pg.screenshot(path='progstart.png')
    await b.close()
  print(f"RESULTAT {sum(R)} / {len(R)}")
asyncio.run(main())
