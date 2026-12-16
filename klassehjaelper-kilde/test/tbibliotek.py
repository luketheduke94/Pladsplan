# 🧱 Aktivitetsbibliotek og klodser i Forløb (2.54). Kun opdigtede navne og forløb.
import asyncio, datetime as dt
from playwright.async_api import async_playwright
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, AXE_PATH, CHROME
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:400]))
CLEAN="async()=>{localStorage.clear(); if(window.indexedDB) await new Promise(r=>{const q=indexedDB.deleteDatabase('klassehjaelper_data');q.onsuccess=q.onerror=q.onblocked=r})}"
AXE=open(AXE_PATH).read()
AXEQ="async(sel)=>{const r=await axe.run(document.querySelector(sel),{resultTypes:['violations']});return r.violations.filter(v=>v.impact==='critical'||v.impact==='serious').map(v=>v.id+': '+v.nodes.slice(0,2).map(n=>n.target.join(' ')).join(' | '))}"
SETUP = r"""()=>{DB.guideDone=true;try{closeModal()}catch(e){};
const mk=(id,w,title,acts,glos)=>({id,week:w,title,acts,goals:[],hw:[],mats:[],notes:[],glos:glos||[],links:[],msg:[],fm:[]});
const c=cls(); c.students=['Alva','Bo','Cira','Dino']; c.holds=[{id:'h1',name:'Engelsk',color:'#4338ca'}];
c.courses=[{id:'k1',title:'Sci-fi',color:'#4338ca',hold:'h1',items:[
 mk('i1',51,'Kapitel 4',['Mandag\n1. Opstart (5 min): Kort snak om kap. 3\n2. Møde på midten (10 min): Hvad ville du tage med?\n3. Læs kap. 4 (30 min): Læs selv\n- Arbejdsro: regn\n4. Når du er færdig:\n- Basis: Læs videre\n- Middel: Skriv 5 gloser','Onsdag (dobbelt-lektion)\n1. Quiz (5 min): Kapitel 1–4\n2. Skriv en ny slutning (25 min)'],['spaceship = rumskib']),
 mk('i2',2,'Kapitel 5',['Opstart (5 min): Hvad husker I?','Brain break (3 min)'])]}];
c.quizzes=[{id:'q1',n:'Kapitel 1–4',cid:'k1',iid:'i1',mix:false,qs:[{q:'Hvem?',a:['Pattie','Joe']}]}];
DB.classes.push({id:'c9',name:'9. kl.',students:['Edel','Frej'],holds:[{id:'h9',name:'Engelsk'}],days:{},courses:[{id:'g1',title:'Global Issues',color:'#0f766e',hold:'h9',items:[mk('x1',3,'Climate',['Tirsdag\n1. Tænkeskema: KWL (10 min): Hvad ved I om klima?\n2. Mix-par-del (15 min): Hvad kan du selv gøre?'])]}],quizzes:[{id:'q9',n:'Climate words',cid:'g1',iid:'x1',mix:false,qs:[{q:'CO2?',a:['Kuldioxid','Ilt']}]}],lister:[{id:'l9',kind:'tl',n:'Klima 1800–2000',cid:'g1',iid:'x1',rows:[['1850','Industrien'],['1997','Kyoto']]}]});
normalizeClass(DB.classes[1]);
save(); flSel='k1'; showTab('forloeb'); renderForloeb();}"""
ACTS="(id)=>course().items.find(x=>x.id===id).acts"
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    ctx=await b.new_context(viewport={'width':1366,'height':900}, bypass_csp=True); pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.clock.set_system_time(dt.datetime(2026,12,14,10,0)); await ctx.route('https://**', lambda r: r.abort())
    await pg.goto(U); await pg.wait_for_timeout(800); await pg.evaluate(CLEAN); await pg.reload(); await pg.wait_for_timeout(1200)
    await pg.evaluate(SETUP); await pg.wait_for_timeout(400)
    # ---------- lektionerne som klodser
    L=await pg.evaluate("klLessons(course().items[0]).map(l=>[l.lbl,l.blocks.length])")
    ok('to dage → to lektioner med 4 og 2 klodser', L==[['Mandag',4],['Onsdag (dobbelt-lektion)',2]], L)
    T=await pg.evaluate("klLessons(course().items[0])[0].blocks.map(g=>{const f=klInfo(g);return [f.k,f.t,f.min]})")
    ok('typer, navne og minutter', T==[['ins','Opstart',5],['cl','Møde på midten',10],['tim','Læs kap. 4',30],['fd','Når du er færdig',0]], T)
    ok('klodser vises i Forløb', await pg.locator('[data-it="i1"] .kl').count()==6)
    ok('"45 af 60 min" (skolens lektioner er 60 min)', '45 af 60 min' in await pg.inner_text('[data-it="i1"] .kl-les >> nth=0'))
    ok('dobbeltlektion: "30 af 120 min"', '30 af 120 min' in await pg.inner_text('[data-it="i1"] .kl-les >> nth=1'))
    ok('▶ Start lektion kun ved dagens lektion (mandag)', await pg.locator('[data-it="i1"] [data-kstart]').count()==1)
    ok('uden for biblioteket: ingen ➕ Ny klods', await pg.locator('[data-knew]').count()==0)
    # ---------- flyt med ⋯
    await pg.evaluate("document.querySelectorAll('[data-it=\"i1\"] .kl')[1].querySelector('details').open=true")
    await pg.click('[data-it="i1"] .kl >> nth=1 >> [data-kop="up"]'); await pg.wait_for_timeout(200)
    a=await pg.evaluate(ACTS,'i1')
    ok('↑ Flyt op: rækkefølgen og numrene skrives om', a[0].split('\n')[1:3]==['1. Møde på midten (10 min): Hvad ville du tage med?','2. Opstart (5 min): Kort snak om kap. 3'], a[0])
    ok('underpunkter følger med', '- Arbejdsro: regn' in a[0] and a[0].index('3. Læs kap. 4')<a[0].index('- Arbejdsro'))
    d=await pg.evaluate("dayEntries(course().items[0].acts)[0].lines.slice(0,2)")
    ok('Dagens program læser den nye rækkefølge', d[0].startswith('1. Møde på midten'), d)
    # ---------- træk i håndtaget (inden for lektionen)
    await pg.evaluate("renderCourse()")
    h=pg.locator('[data-it="i1"] .kl-les >> nth=0 >> .kl >> nth=0 >> [data-kdrag]'); tgt=pg.locator('[data-it="i1"] .kl-les >> nth=0 >> .kl >> nth=3')
    await pg.evaluate("document.querySelector('[data-it=\"i1\"]').scrollIntoView({block:'start'})"); await pg.wait_for_timeout(200)
    hb=await h.bounding_box(); tb=await tgt.bounding_box()
    await pg.mouse.move(hb['x']+5,hb['y']+5); await pg.mouse.down(); await pg.mouse.move(hb['x']+5,hb['y']+30,steps=4)
    ok('under træk: linje der viser, hvor klodsen lander', await pg.locator('.kl-drop').count()==1 and await pg.locator('.kl-ghost').count()==1)
    await pg.mouse.move(tb['x']+50,tb['y']+tb['height']-3,steps=6); await pg.mouse.up(); await pg.wait_for_timeout(300)
    t=await pg.evaluate("klLessons(course().items[0])[0].blocks.map(g=>klInfo(g).t)")
    ok('træk og slip flytter klodsen sidst', t[-1]=='Møde på midten' and len(t)==4, t)
    # træk til en anden dag
    h=pg.locator('[data-it="i1"] .kl-les >> nth=0 >> .kl >> nth=0 >> [data-kdrag]'); tgt=pg.locator('[data-it="i1"] .kl-les >> nth=1 >> .kl >> nth=0')
    await pg.evaluate("document.querySelector('[data-it=\"i1\"]').scrollIntoView({block:'start'})"); await pg.wait_for_timeout(200)
    hb=await h.bounding_box(); tb=await tgt.bounding_box()
    await pg.mouse.move(hb['x']+5,hb['y']+5); await pg.mouse.down(); await pg.mouse.move(tb['x']+50,tb['y']+3,steps=8); await pg.mouse.up(); await pg.wait_for_timeout(300)
    L=await pg.evaluate("klLessons(course().items[0]).map(l=>l.blocks.map(g=>klInfo(g).t))")
    ok('træk til onsdag: klodsen skifter dag', L[0][0]!='Opstart' and L[1][0]=='Opstart' and len(L[1])==3, L)
    a=await pg.evaluate(ACTS,'i1')
    ok('onsdag er stadig en dag med overskrift og numre', a[1].startswith('Onsdag (dobbelt-lektion)\n1. Opstart') and '\n3. Skriv en ny slutning' in a[1], a[1])
    # ---------- bibliotek
    await pg.click('[data-kl="lib"]'); await pg.wait_for_timeout(400)
    ok('🧱 Bibliotek åbner panelet', await pg.locator('#klLib').count()==1 and await pg.locator('#flBody.kl-open').count()==1)
    ok('en lektion er valgt', await pg.locator('.kl-les.act .kl-here').count()==1)
    n=await pg.evaluate("KL.list.length"); grp=await pg.evaluate("[...new Set(KL.list.map(e=>e.grp))]")
    ok('biblioteket har klodser fra dette og andre forløb og klasser', n>=10 and 'this' in grp and 'other' in grp, (n,grp))
    other=await pg.evaluate("KL.list.filter(e=>e.cls==='9. kl.').map(e=>e.k+':'+e.t)")
    ok('fra 9. kl.: tænkeskema, CL, quiz og tidslinje', all(any(x.startswith(k) for x in other) for k in ['think:','cl:','quiz:','tl:']), other)
    await pg.fill('#klQ','klima'); await pg.wait_for_timeout(200)
    vis=await pg.locator('#klLib .klb').count()
    ok('søg: "klima" finder kun klimaklodser', 1<=vis<=4 and 'Klima' in await pg.inner_text('#klLib .kl-libl'), vis)
    ok('søgefeltet beholder fokus', await pg.evaluate("document.activeElement.id")=='klQ')
    await pg.fill('#klQ',''); await pg.select_option('#klKind','quiz'); await pg.wait_for_timeout(200)
    ok('filter efter type', await pg.evaluate("[...document.querySelectorAll('#klLib .klb')].every(e=>e.classList.contains('t-quiz'))") and await pg.locator('#klLib .klb').count()>=2)
    await pg.select_option('#klKind',''); await pg.select_option('#klCls','9. kl.'); await pg.wait_for_timeout(200)
    ok('filter efter klasse', await pg.evaluate("KL.list.filter(e=>e.cls==='9. kl.').length")==await pg.locator('#klLib .klb').count())
    # ➕ i den valgte lektion (kapitel 5) – med quiz, der kopieres
    await pg.click('[data-it="i2"] .kl-les'); await pg.wait_for_timeout(100)
    ok('klik på en lektion vælger den', await pg.locator('[data-it="i2"] .kl-les.act').count()==1)
    qi=await pg.evaluate("KL.list.findIndex(e=>e.k==='quiz'&&e.t==='Climate words')")
    await pg.click(f'[data-kladd="{qi}"]'); await pg.wait_for_timeout(300)
    a=await pg.evaluate(ACTS,'i2')
    ok('➕ sætter klodsen ind sidst i lektionen', a[-1].startswith('Quiz (5 min): Climate words'), a)
    ok('quizzen kopieres til klassen og lektionen', await pg.evaluate("myQuizzes().some(z=>z.n==='Climate words'&&z.cid==='k1'&&z.iid==='i2')"))
    ok('originalen i 9. kl. er urørt', await pg.evaluate("DB.classes[1].quizzes.length===1&&DB.classes[1].quizzes[0].iid==='x1'"))
    await pg.select_option('#klCls',''); await pg.wait_for_timeout(100)
    # træk fra biblioteket ind i mandagens lektion
    ti=await pg.evaluate("KL.list.findIndex(e=>e.k==='tl')")
    src=pg.locator(f'[data-klb="{ti}"]'); tgt=pg.locator('[data-it="i1"] .kl-les >> nth=0 >> .kl >> nth=0')
    await src.scroll_into_view_if_needed(); await tgt.scroll_into_view_if_needed()
    sb=await src.bounding_box(); tb=await tgt.bounding_box()
    await pg.mouse.move(sb['x']+60,sb['y']+10); await pg.mouse.down(); await pg.mouse.move(tb['x']+80,tb['y']+3,steps=10); await pg.mouse.up(); await pg.wait_for_timeout(300)
    t=await pg.evaluate("klLessons(course().items[0])[0].blocks.map(g=>klInfo(g).t)")
    ok('træk fra biblioteket: tidslinjen lander øverst', t[0]=='Tidslinje', t)
    ok('tidslinjens begivenheder følger med', await pg.evaluate("myLists('tl').some(l=>l.iid==='i1'&&l.rows.length===2)"))
    # ---------- ny klods
    await pg.click('[data-it="i2"] [data-knew]'); await pg.wait_for_timeout(200)
    ok('ny klods: 13 typer (med video/lyd)', await pg.locator('#modalCard [data-ktype]').count()==13)
    await pg.evaluate(AXE); ax=await pg.evaluate(AXEQ,'#modalCard'); ok('axe: typer uden alvorlige fund', ax==[], ax)
    await pg.click('[data-ktype="fd"]'); await pg.wait_for_timeout(200)
    await pg.fill('#klFd_b','Læs videre'); await pg.fill('#klFd_u','Skriv et digt'); await pg.click('#modalCard [data-kx="ok"]'); await pg.wait_for_timeout(200)
    f=await pg.evaluate("fdFromItem(course().items[1])")
    ok('"Når du er færdig"-klods kan læses af ✅-modulet', f['b']==['Læs videre'] and f['u']==['Skriv et digt'], f)
    await pg.click('[data-it="i2"] [data-knew]'); await pg.click('[data-ktype="tim"]'); await pg.wait_for_timeout(200)
    await pg.fill('#klN','<img src=x onerror=alert(1)>Skriv'); await pg.click('[data-kmin="5"]'); await pg.fill('#klD','Skriv en side\nBrug 3 gloser'); await pg.click('#modalCard [data-kx="ok"]'); await pg.wait_for_timeout(200)
    a=await pg.evaluate(ACTS,'i2')
    ok('generisk klods: "navn (20 min): tekst" + underpunkt', any(x.startswith('<img src=x onerror=alert1>Skriv (20 min): Skriv en side') and '  - Brug 3 gloser' in x for x in a), a)
    ok('ingen HTML fra navnet', await pg.locator('[data-it="i2"] .kl img').count()==0)
    await pg.click('[data-it="i2"] [data-knew]'); await pg.click('[data-ktype="quiz"]'); await pg.wait_for_timeout(200)
    await pg.fill('#klD','Rumord'); await pg.click('#modalCard [data-kx="ok"]'); await pg.wait_for_timeout(300)
    ok('ny quiz-klods åbner quizbyggeren for lektionen', await pg.evaluate("!!qbDraft && qbDraft.iid==='i2' && qbDraft.n==='Rumord'"), await pg.evaluate("qbDraft"))
    await pg.evaluate("closeModal()")
    # ret en klods
    await pg.evaluate("document.querySelector('[data-it=\"i2\"] .kl details').open=true"); await pg.click('[data-it="i2"] .kl >> nth=0 >> [data-kop="edit"]'); await pg.wait_for_timeout(200)
    ok('ret: navn og minutter er udfyldt', await pg.input_value('#klN')=='Opstart' and await pg.input_value('#klMin')=='5')
    await pg.fill('#klMin','8'); await pg.click('#modalCard [data-kx="ok"]'); await pg.wait_for_timeout(200)
    ok('ret: minutterne gemmes', (await pg.evaluate(ACTS,'i2'))[0].startswith('Opstart (8 min): Hvad husker I?'))
    # gem i biblioteket og fjern igen
    await pg.evaluate("document.querySelector('[data-it=\"i2\"] .kl details').open=true"); await pg.click('[data-it="i2"] .kl >> nth=0 >> [data-kop="save"]'); await pg.wait_for_timeout(200)
    ok('🧱 Gem i biblioteket', await pg.evaluate("DB.lib.length===1 && DB.lib[0].lines[0].startsWith('Opstart (8 min)')") and await pg.locator('[data-kldel]').count()==1)
    await pg.click('[data-kldel]'); await pg.wait_for_timeout(200)
    ok('✕ fjerner den fra biblioteket', await pg.evaluate("DB.lib.length")==0)
    # fjern en klods og fortryd
    n0=len(await pg.evaluate(ACTS,'i2'))
    await pg.evaluate("document.querySelector('[data-it=\"i2\"] .kl details').open=true"); await pg.click('[data-it="i2"] .kl >> nth=0 >> [data-kop="del"]'); await pg.wait_for_timeout(200)
    ok('🗑 Fjern', len(await pg.evaluate(ACTS,'i2'))==n0-1)
    await pg.click('#toast button:has-text("Fortryd")'); await pg.wait_for_timeout(300)
    ok('Fortryd giver klodsen tilbage', len(await pg.evaluate(ACTS,'i2'))==n0)
    # en tom dag forbliver en dag
    await pg.evaluate("(()=>{const it=course().items[0]; const les=klLessons(it)[1]; klWrite(it,les,[]); save(); renderCourse();})()")
    L=await pg.evaluate("klLessons(course().items[0]).map(l=>[l.lbl,l.blocks.length])")
    ok('en tom dag forbliver en dag (kan få klodser igen)', L[1]==['Onsdag (dobbelt-lektion)',0] and await pg.locator('[data-it="i1"] .kl-empty').count()==1, L)
    # axe og mørkt tema
    ax=await pg.evaluate(AXEQ,'#flBody'); ok('axe: Forløb med bibliotek', ax==[], ax)
    await pg.evaluate("document.documentElement.dataset.theme='dark'"); await pg.wait_for_timeout(200)
    ax=await pg.evaluate(AXEQ,'#klLib')+await pg.evaluate(AXEQ,'[data-it="i1"] .kl-wrap'); ok('axe: mørkt tema (klodser og bibliotek)', ax==[], ax)
    await pg.evaluate("document.documentElement.dataset.theme='light'")
    # validering og rensning
    c=await pg.evaluate("libClean([{lines:['a']},{lines:[5]},'x',{id:'y',lines:['b'],src:'<x>',at:'bad'}])")
    ok('rensning af gemte klodser', len(c)==2 and c[1]['id']=='y' and c[1]['at']!='bad', c)
    v=await pg.evaluate("validateKH({classes:[{id:'a',name:'a',students:[]}],lib:[{id:'a',lines:'x'}]}).length>0")
    ok('validering afviser forkert lib', v)
    # ---------- Start lektion → I timen; Næste ▶ på tavlen
    await pg.click('[data-kl="lib"]'); await pg.wait_for_timeout(200)
    ok('✕/🧱 lukker biblioteket', await pg.locator('#klLib').count()==0)
    await pg.evaluate("day(today()).program=[]; save(); renderCourse()")
    await pg.click('[data-it="i1"] [data-kstart]'); await pg.wait_for_timeout(400)
    P=await pg.evaluate("day(today()).program.map(p=>p.t)")
    ok('▶ Start lektion: klodserne i Dagens program og fanen I timen', await pg.evaluate("curTab")=='timen' and len(P)==4 and P[0]=='Tidslinje', P)
    await pg.evaluate("progPlay(1)"); await pg.wait_for_timeout(300)
    nx=pg.locator('#board .bd-next')
    ok('tavlen: "Næste: …" ▶', await nx.count()==1 and 'Næste' in await nx.inner_text(), await pg.evaluate("[TM.prog, bdShow]"))
    await nx.click(); await pg.wait_for_timeout(300)
    ok('Næste ▶: punktet krydses af, og det næste med tid starter (her CL-strukturen)', await pg.evaluate("day(today()).program[1].done && !day(today()).program[2].done && typeof CL!=='undefined' && !!CL && bdShow.includes('cl')"), await pg.evaluate("[day(today()).program.map(p=>p.t+':'+p.done),TM.prog,bdShow]"))
    await pg.evaluate("closeBoard()")
    # Word og deling har stadig klodsernes tekst
    w=await pg.evaluate("(()=>{const c=course(); return c.items[0].acts.join('\\n')})()")
    ok('aktiviteterne er almindelig tekst (Word og Del forløb virker som før)', 'Tidslinje (10 min)' in w)
    ok('ingen fejl i konsollen', not errs, errs)
    await b.close()
  print(f"RESULTAT {sum(R)} / {len(R)}")
asyncio.run(main())
