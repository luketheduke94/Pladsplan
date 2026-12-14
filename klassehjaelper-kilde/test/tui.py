# Ensartet brugerflade (2.48, idé 7): dialogbund, én primær knap, menuer, emojier, trykflader på touch, axe. Kun opdigtede navne.
import asyncio, datetime as dt
from playwright.async_api import async_playwright
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, PP_DIST, AXE_PATH, CHROME, FIX
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:500]))
AXE=open(AXE_PATH).read()
AXEQ="async()=>{const m=document.querySelector('#modal.on #modalCard'); const r=await axe.run(m||document,{resultTypes:['violations']});return r.violations.filter(v=>v.impact==='critical'||v.impact==='serious').map(v=>v.id+': '+v.nodes.slice(0,3).map(n=>n.target.join(' ')).join(' | '))}"
CLEAN="async()=>{localStorage.clear(); if(window.indexedDB) await new Promise(r=>{const q=indexedDB.deleteDatabase('klassehjaelper_data');q.onsuccess=q.onerror=q.onblocked=r})}"
IT="(id,w,acts)=>({id,title:'Uge '+w,week:w,acts,steps:[],hw:[],mats:[],links:[],msg:[],fm:[],notes:[],glos:['ship = skib','star = stjerne']})"
SETUP="""(IT)=>{const it=eval(IT); DB.guideDone=true;try{closeModal()}catch(e){}; const c=cls(); c.students=['Alva','Bo','Cira','Dino'];
  c.courses=[{id:'k1',title:'Space',color:'#888',items:[it('i1',50,['Venn-diagram: planeter','1969 = Månelandingen','1957 = Sputnik','Møde på midten: Hvad er rummet?'])]}];
  c.quizzes=[{id:'q1',n:'Rummet',cid:'k1',iid:'i1',mix:false,qs:[{q:'A?',a:['B','C']}]}];
  day().program=[{t:'Opstart',min:5,done:false},{t:'Pararbejde: læs kapitel 2',min:15,done:false},{t:'Grupper på 4: plakat',min:20,done:false}]; save(); renderAll()}"""
# en dialogs bund: rækkefølge og antal primære knapper
FOOT="""()=>{const f=document.querySelector('#modalCard > .row:last-child'); if(!f) return null; const b=[...f.querySelectorAll(':scope > button')];
  return {mfoot:f.classList.contains('mfoot'), prim:b.filter(x=>x.classList.contains('primary')||x.classList.contains('save')).length,
   lastPrim: b.length? (b.at(-1).classList.contains('primary')||b.at(-1).classList.contains('save')) : false,
   delFirst: b.filter(x=>x.classList.contains('mf-del')).every(x=>b.indexOf(x)===0), txt:b.map(x=>x.textContent.trim())}}"""
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    ctx=await b.new_context(viewport={'width':1300,'height':900}, bypass_csp=True); pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.clock.set_system_time(dt.datetime(2026,12,10,10,5)); await ctx.route('https://**', lambda r: r.abort())
    await pg.goto(U); await pg.wait_for_timeout(800); await pg.evaluate(CLEAN); await pg.reload(); await pg.wait_for_timeout(1200)
    await pg.evaluate(SETUP, IT); await pg.evaluate("showTab('timen')"); await pg.wait_for_timeout(300)
    # ---- byggeklodserne
    ok('menuHtml laver en ⋯-menu', await pg.evaluate("menuHtml(['<button>a</button>','sep','<button>b</button>']).startsWith('<details class=\"menu')"))
    ok('menuHtml uden punkter giver intet', await pg.evaluate("menuHtml([])")=='')
    f=await pg.evaluate("(()=>{openModal('<h3>x</h3><div class=\"row\"><button class=\"b save\" data-x=\"1\">Gem</button><button class=\"b ghost\" data-x=\"0\">Annullér</button><button class=\"b ghost danger\" data-x=\"del\">🗑 Slet</button></div>'); const r=[...document.querySelectorAll('#modalCard .mfoot button')].map(b=>b.textContent); closeModal(); return r})()")
    ok('dialogbunden ordnes: Slet, Annullér, Gem', f==['🗑 Slet','Annullér','Gem'], f)
    # ---- dialogernes bund
    dialogs=[
      ('Gem som skabelon', "document.querySelector('[data-pg=saveTpl]').click()"),
      ('Arbejdsform', "wfMenu(day().program,1)"),
      ('Quizbygger', "quizBuilder({id:'q1'})"),
      ('CL-struktur', "clModal({})"),
      ('Note til lektionen', "lessonNoteModal()"),
      ('Bekræft', "confirmBox('Er du sikker?','Ja')"),
      ('Gloser', "listBuilder('glos')"),
    ]
    for name,js in dialogs:
      await pg.evaluate("try{closeModal()}catch(e){}"); await pg.evaluate("(js)=>{(0,eval)(js)}", js); await pg.wait_for_timeout(250)
      r=await pg.evaluate(FOOT)
      ok(f'{name}: fast bund, én primær knap til sidst, Slet til venstre', r and r['mfoot'] and r['prim']<=1 and (r['prim']==0 or r['lastPrim']) and r['delFirst'], r)
    await pg.evaluate("try{closeModal()}catch(e){}")
    # bunden ordnes også, når dialogen tegnes om
    await pg.evaluate("wfMenu(day().program,1)"); await pg.wait_for_timeout(150)
    await pg.click('#modal [data-wfk="grp"]'); await pg.wait_for_timeout(150)
    r=await pg.evaluate(FOOT); ok('bunden er ordnet efter at dialogen er tegnet om', r and r['mfoot'] and r['lastPrim'], r)
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(150)
    ok('Esc lukker dialogen', await pg.locator('#modal.on').count()==0)
    # ---- menuer
    await pg.click('#wProg details.menu summary'); await pg.wait_for_timeout(100)
    ok('⋯ åbner menuen', await pg.locator('#wProg details.menu[open]').count()==1)
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(100)
    ok('Esc lukker menuen', await pg.locator('details.menu[open]').count()==0)
    await pg.click('#wProg details.menu summary'); await pg.mouse.click(5,600); await pg.wait_for_timeout(100)
    ok('klik udenfor lukker menuen', await pg.locator('details.menu[open]').count()==0)
    t=await pg.evaluate("document.querySelector('#wProg details.menu .menu-pop').textContent")
    ok('én emoji pr. begreb i programmets menu', '🕘 Hent sidste program' in t and '🗓️ Hent fra mit skema' in t and '📅' not in t, t)
    # ---- Forløb: to knapper ved lektionen, resten i ⋯
    await pg.evaluate("showTab('forloeb'); flSel='k1'; renderForloeb()"); await pg.wait_for_timeout(300)
    vis=await pg.evaluate("[...document.querySelectorAll('[data-it=i1] .it-act > button, [data-it=i1] .it-act > .day-pick')].map(b=>b.textContent.trim())")
    ok('lektionen viser kun 📋 Til … og ✏️ Redigér', len(vis)==2 and '📋' in vis[0] and '✏️' in vis[1], vis)
    more=await pg.evaluate("[...document.querySelectorAll('[data-it=i1] .it-more .menu-pop [data-ia]')].map(b=>b.dataset.ia)")
    ok('resten ligger i lektionens ⋯', set(['cl','quiz','think','glos','tl'])<=set(more), more)
    await pg.click('[data-it="i1"] .it-more summary'); await pg.click('[data-it="i1"] .it-more [data-ia="glos"]'); await pg.wait_for_timeout(300)
    ok('knapperne i ⋯ virker', await pg.locator('#modal.on, #board.on').count()>=1)
    await pg.evaluate("try{closeModal()}catch(e){}; try{closeBoard()}catch(e){}")
    ok('tidslinjen har sin egen emoji', '🕰️' in await pg.evaluate("WIDGETS.tl.n"))
    # ---- axe i begge temaer
    await pg.add_script_tag(content=AXE)
    found=[]
    for th in ['light','dark']:
      await pg.evaluate("(t)=>{document.documentElement.dataset.theme=t}", th)
      for tab in ['timen','forloeb']:
        await pg.evaluate("(t)=>showTab(t)", tab); await pg.wait_for_timeout(250)
        found += [f'{th}/{tab}: '+x for x in await pg.evaluate(AXEQ)]
      await pg.evaluate("showTab('timen'); wfMenu(day().program,1)"); await pg.wait_for_timeout(200)
      found += [f'{th}/dialog: '+x for x in await pg.evaluate(AXEQ)]
      await pg.evaluate("closeModal()")
    ok('axe: ingen kritiske eller alvorlige fund (I timen, Forløb, dialog, lyst og mørkt)', not found, found)
    ok('ingen fejl (computer)', not errs, errs)
    await ctx.close()
    # ---- touch: trykflader mindst 40 × 40 px
    for (nm,w,h) in [('tablet',820,1180),('telefon',390,844)]:
      ctx=await b.new_context(viewport={'width':w,'height':h}, is_mobile=(nm=='telefon'), has_touch=True, bypass_csp=True); await ctx.route('https://**', lambda r: r.abort())
      pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
      await pg.clock.set_system_time(dt.datetime(2026,12,10,10,5))
      await pg.goto(U); await pg.wait_for_timeout(1200); await pg.evaluate(SETUP, IT)
      small=[]
      for tab in ['timen','grupper','forloeb']:
        await pg.evaluate("(t)=>{showTab(t); if(t==='forloeb'){flSel='k1'; renderForloeb()}}", tab); await pg.wait_for_timeout(300)
        small += await pg.evaluate("""(tab)=>[...document.querySelectorAll('section.on .icon-btn, section.on .chip-btn, section.on .pg-wf, section.on .pg-min, #tab-'+tab+' .icon-btn')].filter(e=>{const r=e.getBoundingClientRect(); return r.width>0 && r.height>0 && (r.width<39.5||r.height<39.5)}).slice(0,6).map(e=>tab+': '+(e.title||e.textContent.trim()).slice(0,30)+' '+Math.round(e.getBoundingClientRect().width)+'×'+Math.round(e.getBoundingClientRect().height))""", tab)
      ok(f'{nm}: alle trykflader mindst 40 × 40 px', not small, small)
      await pg.evaluate("showTab('timen')"); await pg.wait_for_timeout(200)
      if nm=='telefon':
        over=await pg.evaluate("[...document.querySelectorAll('#wProg .prog li')].filter(li=>li.scrollWidth>li.clientWidth+2).length")
        ok('telefon: programpunkterne stikker ikke ud', over==0, over)
        lines=await pg.evaluate("(()=>{const t=document.querySelector('#wProg .prog li[data-i=\"1\"] .pg-t'); return Math.round(t.getBoundingClientRect().height/parseFloat(getComputedStyle(t).lineHeight||20))})()")
        ok('telefon: punktets tekst får hele linjen (højst 2 linjer)', lines<=2, lines)
        await pg.locator('#wProg').screenshot(path='ui_telefon_program.png')
      ok(f'{nm}: ingen fejl', not errs, errs)
      await ctx.close()
    await b.close()
  print(f"RESULTAT {sum(R)} / {len(R)}")
asyncio.run(main())
