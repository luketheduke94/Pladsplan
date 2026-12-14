# Indsat tekst i forløbsplanlæggeren (2.38): tabel kopieret fra Word/Google Docs og almindelig tekst
import asyncio, json
from playwright.async_api import async_playwright
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, PP_DIST, AXE_PATH, CHROME, FIX
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:400]))
# Tabel i skabelonen kopieret fra Word/Google Docs: tabulator mellem cellerne, celler med flere linjer i anførselstegn
TBL=("Uge\tTema\tTirsdag\tOnsdag\tLektier\tMaterialer\tBesked\n"
     "49\tGame Changers – afrunding\t\"1. Opstart (5 min): Skriv din egen definition.\n- Den gemmes til sidst.\n2. Quiz (20 min): Hold á 3. Ca. 15 spørgsmål, inkl. “fact or opinion?” og ordforråd.\n- Google Forms med selvrettende svar.\"\tFremlæggelser\tLæs artiklen\tMoneyball (film)\tHusk computer\n"
     "50\tSø og skov\t\tSkriv om en æble-ø på engelsk\t\t\t\n")
# Samme plan skrevet som almindelig tekst
TXT=("Game Changers\n"
     "Uge 49: Afrunding\n"
     "1. Opstart (5 min): Skriv din egen definition.\n"
     "- Den gemmes til sidst.\n"
     "2. Quiz (20 min): Hold á 3. Ca. 15 spørgsmål, inkl. “fact or opinion?” og ordforråd.\n"
     "- Google Forms med selvrettende svar.\n"
     "Lektier: Læs artiklen\n"
     "\n"
     "Uge 50: Sø og skov\n"
     "- Skriv om en æble-ø på engelsk\n"
     "- Læs højt for makkeren\n")
async def paste(pg, text):
  await pg.evaluate("showTab('forloeb'); try{flSel=null}catch(e){}; renderForloeb()"); await pg.wait_for_timeout(200)
  await pg.evaluate("document.querySelectorAll('#s-forloeb details.menu').forEach(d=>d.open=true)")
  await pg.locator('[data-fl="new"]').first.click(); await pg.wait_for_timeout(200)
  await pg.click('[data-src="text"]'); await pg.wait_for_timeout(100)
  await pg.fill('#flText', text); await pg.click('#flTextGo'); await pg.wait_for_timeout(400)
  await pg.click('#modal.on [data-x="1"]'); await pg.wait_for_timeout(500)
  for _ in range(3):
    if await pg.locator('#modal.on').count(): await pg.evaluate("closeModal()")
  return await pg.evaluate("cls().courses[cls().courses.length-1]")
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    ctx=await b.new_context(viewport={'width':1300,'height':900}); pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    await ctx.route('https://**', lambda r: r.abort())
    await pg.goto(U); await pg.wait_for_timeout(800)
    await pg.evaluate("async()=>{localStorage.clear(); await new Promise(r=>{const q=indexedDB.deleteDatabase('klassehjaelper_data');q.onsuccess=q.onerror=q.onblocked=r})}"); await pg.reload(); await pg.wait_for_timeout(1200)
    await pg.evaluate("DB.guideDone=true;try{closeModal()}catch(e){};cls().students=['Ada','Bo'];save()")

    # ---- tabel
    c=await paste(pg, TBL)
    W={i['week']:i for i in c['items']}
    ok('tabel: to uger', sorted(W)==[49,50], [i['week'] for i in c['items']])
    i49=W.get(49,{})
    acts='\n'.join(i49.get('acts',[]))
    ok('tabel: dagene bliver til hver sit punkt', any(a.startswith('Tirsdag') for a in i49.get('acts',[])) and any(a.startswith('Onsdag') for a in i49.get('acts',[])), i49.get('acts'))
    ok('tabel: lektier, materialer og besked i hver sin kolonne', i49.get('hw')==['Læs artiklen'] and i49.get('mats')==['Moneyball (film)'] and i49.get('info')=='Husk computer', i49)
    ok('tabel: underpunkter og forkortelser bevaret', '- Den gemmes til sidst.' in acts and 'inkl. “fact or opinion?”' in acts, acts)
    ok('tabel: æ, ø og å bevaret', 'æble-ø' in json.dumps(W.get(50,{}),ensure_ascii=False))
    await pg.evaluate("(id)=>{day().program=[]; const co=cls().courses.find(x=>x.id===id); courseToProgram(co, co.items.filter(i=>i.week===49))}", c['id'])
    P=await pg.evaluate("day().program")
    ok('tabel → Dagens program: punkter med tid og underpunkter', [(x['t'],x['min']) for x in P][:2] in ([('Opstart',5),('Quiz',20)],[('Tirsdag: Opstart',5),('Quiz',20)]) and P[0].get('d')==['Skriv din egen definition.','Den gemmes til sidst.'] and 'Google Forms med selvrettende svar.' in P[1].get('d',[]), P)

    # ---- almindelig tekst
    c=await paste(pg, TXT)
    W={i['week']:i for i in c['items']}
    ok('tekst: titel og to uger', c['title']=='Game Changers' and sorted(W)==[49,50], (c['title'],list(W)))
    A=W.get(49,{}).get('acts',[])
    ok('tekst: underpunkter bliver under deres punkt', len(A)==2 and A[0].endswith('\n- Den gemmes til sidst.') and A[1].endswith('\n- Google Forms med selvrettende svar.'), A)
    ok('tekst: lektier genkendt', W.get(49,{}).get('hw')==['Læs artiklen'], W.get(49,{}).get('hw'))
    ok('tekst: en almindelig punktliste deles stadig op', W.get(50,{}).get('acts')==['Skriv om en æble-ø på engelsk','Læs højt for makkeren'], W.get(50,{}).get('acts'))
    await pg.evaluate("(id)=>{day().program=[]; const co=cls().courses.find(x=>x.id===id); courseToProgram(co, co.items.filter(i=>i.week===49))}", c['id'])
    P=await pg.evaluate("day().program")
    ok('tekst → Dagens program: to punkter med tid', [(x['t'],x['min']) for x in P]==[('Opstart',5),('Quiz',20)] and len(P[0].get('d',[]))==2, P)
    # vises pænt i Forløb
    await pg.evaluate("(id)=>{flSel=id; showTab('forloeb')}", c['id']); await pg.wait_for_timeout(300)
    t=await pg.inner_text('#flBody')
    ok('forløbet viser underpunktet', 'Den gemmes til sidst' in t, t[:300])
    ok('ingen fejl', not errs, errs)
    await b.close()
  print(f"RESULTAT {sum(R)} / {len(R)}")
asyncio.run(main())
