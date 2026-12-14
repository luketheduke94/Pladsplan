# Pladsplanlægger (2.45): navne på lodrette borde (hestesko) og lærerens egen nummerering
# Kun opdigtede navne.
import asyncio
from playwright.async_api import async_playwright
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, PP_DIST, AXE_PATH, CHROME, FIX
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:400]))
SETUP="""()=>{ const R=8,Cc=9, cells=Array.from({length:R},()=>new Array(Cc).fill(0));
  for(let r=0;r<6;r++){cells[r][1]='r'; cells[r][7]='l'}
  cells[2][3]=cells[2][4]='u'; cells[4][3]=cells[4][4]='u';
  for(let c=1;c<7;c++) cells[7][c]='u';
  Object.assign(C.layout,{mode:'grid',rows:R,cols:Cc,cells,tableSize:2,board:'top',windows:'left',numberFrom:'left'}); delete C.layout.order; delete C.layout.numberStart;
  C.students=['Agnete','Bertil','Kamma-Solvej','Lone','Mette','Nanna','Olga','Pernille','Rikke','Sanne','Tove','Uffe','Vera','Wes','Xenia','Yvonne','Zita','Ditte','Bent','Solvej K','Jakob','Kristoffersen'];
  const wk=isoWeek(new Date()); const seats={}; C.students.forEach((n,i)=>seats[i+1]=n);
  C.plan={weeks:[{y:wk.y,w:wk.w,seats,layout:clone(C.layout)}],made:new Date().toISOString()}; C.rooms[C.room].plan=C.plan;
  C.rules.place=[{name:'Rikke',type:'fixed',val:9}]; persist(); refreshAll(true) }"""
# hvor sidder hver elev fysisk (række,kolonne) i den viste uge
WHERE="(()=>{const w=planWeeks()[0], ids=seatIds(w.layout), o={}; for(const k in w.seats) o[w.seats[k]]=ids[k-1]; return o})()"
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    pg=await b.new_page(viewport={'width':1350,'height':1000}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.route('https://**', lambda r: r.abort())
    await pg.goto(PP_DIST); await pg.wait_for_timeout(1000)
    await pg.evaluate(SETUP)
    await pg.click('nav button[data-t=vis]'); await pg.wait_for_timeout(500)
    # ---- navne på lodrette borde
    hit=await pg.evaluate("""(()=>{const sv=document.querySelector('#v2d svg'); const ch=[...sv.querySelectorAll('rect')].filter(r=>['#5c5a55','#666666','#4b4f63'].includes((r.getAttribute('fill')||'').toLowerCase())).map(r=>r.getBoundingClientRect());
      const bad=[]; sv.querySelectorAll('text[data-n]').forEach(t=>{const a=t.getBoundingClientRect(); for(const c of ch) if(a.left<c.right-1&&a.right>c.left+1&&a.top<c.bottom-1&&a.bottom>c.top+1) bad.push(t.textContent)}); return [bad, ch.length]})()""")
    ok('ingen navne ligger ind over en stol', not hit[0] and hit[1]>=22, hit)
    inside=await pg.evaluate("""(()=>{return [...document.querySelectorAll('#v2d text[data-n]')].filter(x=>x.getAttribute('text-anchor')==='middle').length>0 })()""")  # skrifttypen varierer mellem maskiner – mindst ét kort navn skal stå midt på
    ok('korte navne står midt på det lodrette bord', inside)
    await pg.locator('#v2d').screenshot(path='nummer_hestesko.png')
    # ---- nummer 1 længst fra tavlen
    before=await pg.evaluate(WHERE)
    await pg.click('nav button[data-t=lokale]'); await pg.wait_for_timeout(200)
    await pg.evaluate("document.querySelector('#numberStart').closest('details').open=true")
    await pg.select_option('#numberStart','back'); await pg.wait_for_timeout(200)
    L=await pg.evaluate("layoutSeats(C.layout).map(s=>[s.r,s.no])")
    ok('“længst fra tavlen”: nr. 1 sidder bagerst', L[0][0]==7 and L[0][1]==1, L[:3])
    ok('eleverne sidder samme sted efter omnummereringen', await pg.evaluate(WHERE)==before)
    ok('planens uge har fået de nye numre (ingen “lokalet er ændret”)', await pg.evaluate("layoutSig(planWeeks()[0].layout)===layoutSig(C.layout)"))
    kaya=await pg.evaluate("(()=>{const r=C.rules.place.find(p=>p.name==='Rikke'); return seatIds(C.layout)[r.val-1]})()")
    ok('“fast plads”-reglen følger med til samme stol', kaya==before['Rikke'], (kaya,before['Rikke']))
    await pg.select_option('#numberStart','board'); await pg.select_option('#numberFrom','right'); await pg.wait_for_timeout(200)
    ok('højre/venstre skifter også uden at flytte eleverne', await pg.evaluate(WHERE)==before)
    await pg.select_option('#numberFrom','left')
    # ---- nummerér selv
    await pg.click('#btnNumTop'); await pg.wait_for_timeout(200)
    ok('dialogen åbner med alle pladser uden numre', await pg.locator('#numDlg').is_visible() and await pg.locator('#numSvg [data-s]').count()==22)
    ok('Gem er slået fra, før der er valgt noget', await pg.is_disabled('#numSave'))
    ids=await pg.evaluate("seatIds(C.layout)")
    # rundt i hesteskoen: venstre side ned, bunden, højre side op (fysiske pladser)
    want=['0,1','1,1','2,1','3,1','4,1','5,1','7,1','7,2','7,3','7,4','7,5','7,6','5,7','4,7','3,7','2,7','1,7','0,7']
    for idd in want:
      await pg.click(f'#numSvg [data-s="{ids.index(idd)}"]', force=True)
    info=await pg.inner_text('#numInfo')
    ok('dialogen tæller med', '18 af 22' in info and 'nr. 19' in info, info)
    lab=await pg.evaluate(f"""(()=>{{const t=[...document.querySelectorAll('#numSvg text')].map(x=>x.textContent); return [t.includes('1'), t.includes('18'), t.includes('19')]}})()""")
    ok('de valgte pladser viser deres nye numre', lab==[True,True,False], lab)
    await pg.click(f'#numSvg [data-s="{ids.index("0,7")}"]', force=True)
    ok('klik på en nummereret plads fjerner den', '17 af 22' in await pg.inner_text('#numInfo'))
    await pg.click('#numUndo'); await pg.click(f'#numSvg [data-s="{ids.index("1,7")}"]', force=True); await pg.click(f'#numSvg [data-s="{ids.index("0,7")}"]', force=True)
    await pg.screenshot(path='nummer_dialog.png')
    await pg.click('#numSave'); await pg.wait_for_timeout(300)
    no=await pg.evaluate("Object.fromEntries(layoutSeats(C.layout).map(s=>[s.r+','+s.c,s.no]))")
    ok('de klikkede pladser får 1, 2, 3 … i den rækkefølge', [no[x] for x in want]==list(range(1,19)), [no[x] for x in want])
    ok('resten får numrene bagefter', sorted(v for k,v in no.items() if k not in want)==[19,20,21,22])
    ok('eleverne sidder stadig samme sted', await pg.evaluate(WHERE)==before)
    ok('fast plads følger med', await pg.evaluate("(()=>{const r=C.rules.place.find(p=>p.name==='Rikke'); return seatIds(C.layout)[r.val-1]})()")==before['Rikke'])
    ok('gitteret i Lokale viser de nye numre', await pg.evaluate("document.querySelector('#grid .cell.seat[data-r=\"7\"][data-c=\"1\"] span').textContent")=='7')
    ok('“Egen nummerering” vises under Indstillinger', not await pg.evaluate("document.getElementById('numOwn').hidden"))
    await pg.click('nav button[data-t=vis]'); await pg.wait_for_timeout(400)
    await pg.locator('#v2d').screenshot(path='nummer_egen.png')
    # vend numrene
    await pg.click('nav button[data-t=lokale]'); await pg.click('#btnNumTop'); await pg.click('#numRev'); await pg.click('#numSave'); await pg.wait_for_timeout(200)
    no2=await pg.evaluate("Object.fromEntries(layoutSeats(C.layout).map(s=>[s.r+','+s.c,s.no]))")
    ok('“Vend numrene” vender hele rækkefølgen', all(no2[k]==23-v for k,v in no.items()), no2)
    # automatisk igen
    await pg.click('#btnNumTop'); await pg.click('#numAuto'); await pg.wait_for_timeout(200)
    ok('“Automatisk” fjerner den egne nummerering', await pg.evaluate("!C.layout.order && layoutSeats(C.layout)[0].r===0") and await pg.evaluate(WHERE)==before)
    # ---- Escape/klik udenfor lukker uden at gemme
    await pg.click('#btnNumTop'); await pg.click(f'#numSvg [data-s="5"]', force=True); await pg.click('#numClose')
    ok('luk uden at gemme ændrer intet', await pg.evaluate("!C.layout.order") and not await pg.locator('#numDlg').is_visible())
    # ---- frie borde
    await pg.evaluate("""()=>{ C.layout.mode='free'; C.layout.free=[{x:2,y:2,rot:0,n:2},{x:5,y:2,rot:0,n:2},{x:2,y:4,rot:90,n:2}]; C.layout.roomW=8; C.layout.roomH=6; C.plan=null; C.rooms[C.room].plan=null; persist(); refreshAll(true) }""")
    await pg.click('nav button[data-t=lokale]'); await pg.click('#btnNumTop')
    fid=await pg.evaluate("seatIds(C.layout)")
    for k in ['2:1','2:0','1:0']:
      await pg.click(f'#numSvg [data-s="{fid.index(k)}"]', force=True)
    await pg.click('#numSave'); await pg.wait_for_timeout(200)
    ok('frie borde: egen nummerering virker', (await pg.evaluate("seatIds(C.layout)"))[:3]==['2:1','2:0','1:0'])
    # ---- rensning
    ok('ødelagt nummerering renses', await pg.evaluate("(()=>{const L=normLayout({cells:[['u']],rows:1,cols:1,order:['0,0',5,{},'x'.repeat(40)],numberStart:'evil'}); return JSON.stringify([L.order,L.numberStart])})()")=='[["0,0"],null]')
    ok('ingen JS-fejl', not errs, errs[:3])
    await b.close()
  print(f'RESULTAT {sum(R)} / {len(R)}')
asyncio.run(main())
