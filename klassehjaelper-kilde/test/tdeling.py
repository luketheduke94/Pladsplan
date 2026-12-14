# Årsoverblik, Del forløb, Forløb til Word og Bordkort (Pakke 3, 2.44) – kun opdigtede navne
import asyncio, re, json, subprocess, os, zipfile
from playwright.async_api import async_playwright
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, PP_DIST, AXE_PATH, CHROME, FIX
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:400]))
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    ctx=await b.new_context(viewport={'width':1300,'height':900}, accept_downloads=True); pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    await ctx.route(lambda u: u.startswith('https://'), lambda r: r.abort())
    await pg.clock.set_system_time(__import__('datetime').datetime(2026,12,8,9,0))
    await pg.goto(U); await pg.wait_for_timeout(800)
    await pg.evaluate("async()=>{localStorage.clear(); await new Promise(r=>{const q=indexedDB.deleteDatabase('klassehjaelper_data');q.onsuccess=q.onerror=q.onblocked=r})}"); await pg.reload(); await pg.wait_for_timeout(1200)
    await pg.evaluate("""DB.guideDone=true;try{closeModal()}catch(e){}; cls().name='6. klasse'; cls().students=['Ada','Bo','Cille','Dan'];
      cls().holds=[{id:'h1',name:'Engelsk',color:'#3d8bff'},{id:'h2',name:'Historie',color:'#ff7a59'}];
      const mk=(id,t,h,w0,w1)=>({id,title:t,hold:h,color:'#3d8bff',fm:[],about:newItem('Om'),items:[{...newItem(t+' start'),id:id+'a',week:w0},{...newItem(t+' slut'),id:id+'b',week:w1}]});
      cls().courses=[mk('c1','Sci-fi','h1',33,42),mk('c2','Star Wars','h1',40,51),mk('c3','Vikingetiden','h2',34,40),mk('c4','Reformationen','h2',2,9),{...mk('c5','Uden uger','',0,0),items:[newItem('x')]}];
      const c=cls().courses[0]; c.about.goals=['Jeg kan fortælle om sci-fi']; c.about.mats=['The Green Book']; c.author='ABC';
      c.items[0].acts=['Tirsdag\\n1. **Intro (5 min):** Ada og Bo læser op\\n- spørg _alle_\\n2. Skriv','Torsdag\\nLæs kapitel 1']; c.items[0].hw=['Læs side 4']; c.items[0].glos=['spaceship = rumskib'];
      c.items[0].links=['https://example.org/ark']; c.items[0].ln={'https://example.org/ark':'Arbejdsark'}; c.items[0].mats=['Arbejdsark']; c.items[0].info='Vikar'; c.items[0].fm=['Mundtlig kommunikation'];
      c.items[0].cl={s:'mpm',q:'Hvad er sci-fi?',steps:[['Tænk',1]],who:'groups'}; c.items[0].think={k:'kwl',q:'Rummet',f:['a','b','c','','','']};
      c.groups={sets:[['Ada','Bo'],['Cille','Dan']],round:1};
      cls().quizzes=[{id:'q1',n:'Quiz om Ada',cid:'c1',iid:'c1a',mix:false,qs:[{q:'Hvem er Ada?',a:['en elev']}]},{id:'q2',n:'Anden',cid:'c2',mix:false,qs:[{q:'x',a:['y']}]}];
      cls().lister=[{id:'l1',kind:'glos',n:'Gloser',cid:'c1',iid:'c1a',rows:[['sun','sol']]}];
      save(); showTab('forloeb'); flSel=null; renderForloeb()""")
    await pg.wait_for_timeout(200)
    # ---- årsoverblik
    await pg.click('[data-fl="yearov"]'); await pg.wait_for_timeout(200)
    ok('årsoverblikket viser 4 forløb med uger som bjælker', await pg.locator('.yo-bar').count()==4)
    ok('én række pr. hold (+ uden hold)', await pg.locator('.yo-row:not(.yo-head)').count()==3)
    lanes=await pg.evaluate("[...document.querySelectorAll('.yo-track')].map(t=>t.style.getPropertyValue('--lanes'))")
    ok('overlappende forløb lægges i hver sin bane', '2' in lanes, lanes)
    ok('forløb uden uger nævnes', 'uden uger' in await pg.inner_text('.yo'))
    ok('ferier og denne uge vises', await pg.locator('.yo-hol').count()>=3 and await pg.locator('.yo-now').count()>=1)
    yh=(await pg.inner_text('.yo-head')).lower(); ok('alle måneder aug–jun', all(m in yh for m in ['aug','dec','jan','jun']), yh)
    await pg.locator('#modalCard').screenshot(path='del_aar.png')
    await pg.evaluate("window.__ph=null; window.__po=printHtml; printHtml=(h,t)=>{window.__ph=h}")
    await pg.click('[data-yox="print"]')
    ok('udskrift af årsoverblikket', 'yo print' in await pg.evaluate("window.__ph||''"))
    await pg.click('.yo-bar:has-text("Vikingetiden")'); await pg.wait_for_timeout(200)
    ok('klik åbner forløbet', await pg.evaluate("flSel")=='c3')
    # ---- Word
    await pg.evaluate("flSel='c1'; renderForloeb()"); await pg.wait_for_timeout(100)
    async with pg.expect_download() as di:
      await pg.evaluate("document.querySelector('[data-fl=\"word\"]').click()")
    d=await di.value; path='/tmp/kh_word.docx'; await d.save_as(path)
    ok('Gem som Word giver en .docx', d.suggested_filename.endswith('.docx') and zipfile.is_zipfile(path), d.suggested_filename)
    z=zipfile.ZipFile(path); x=z.read('word/document.xml').decode()
    ok('skabelonens kolonner', all(h in x for h in ['>Uge<','>Tema<','>Fælles Mål<','>Tirsdag<','>Torsdag<','>Gloser<','>Lektier<','>Materialer<','>Besked<']))
    ok('initialer i sidehovedet', 'ABC' in z.read('word/header1.xml').decode())
    r=subprocess.run(['soffice','--headless','--convert-to','pdf','--outdir','/tmp',path],capture_output=True,timeout=120)
    ok('filen kan åbnes af et tekstbehandlingsprogram (LibreOffice)', os.path.exists('/tmp/kh_word.pdf') and os.path.getsize('/tmp/kh_word.pdf')>2000, r.stderr[-300:])
    await pg.evaluate("()=>{const i=document.createElement('input');i.type='file';i.id='tf';document.body.appendChild(i)}")
    await pg.set_input_files('#tf',path)
    rt=await pg.evaluate("""async()=>{const p=blocksToPlan(await readFileBlocks(document.getElementById('tf').files[0]),'x'); const a=cls().courses[0]; const it=p.items[0], o=a.items[0];
      return {title:p.title, author:p.author, n:p.items.length, goals:p.about.goals, amats:p.about.mats, acts:JSON.stringify(it.acts)===JSON.stringify(o.acts), a1:it.acts, hw:it.hw, glos:it.glos, mats:it.mats, links:it.links, ln:it.ln, info:it.info, fm:it.fm, t:it.title, w:it.week}}""")
    ok('Word → ind igen: titel, forfatter, mål og materialer', rt['title']=='Sci-fi' and rt['author']=='ABC' and rt['goals']==['Jeg kan fortælle om sci-fi'] and rt['amats']==['The Green Book'], rt)
    ok('Word → ind igen: dagene med trin, fed/kursiv og underpunkter uden tab', rt['acts'], rt['a1'])
    ok('Word → ind igen: lektier, gloser, materiale med link, besked, Fælles Mål, uge og titel', rt['hw']==['Læs side 4'] and rt['glos']==['spaceship = rumskib'] and rt['mats']==['Arbejdsark'] and rt['links']==['https://example.org/ark'] and rt['ln']=={'https://example.org/ark':'Arbejdsark'} and rt['info']=='Vikar' and rt['fm']==['Mundtlig kommunikation'] and rt['t']=='Sci-fi start' and rt['w']==33, rt)
    # en fil i et andet format: tabel-fixture → Klassehjælper → Word → ind igen
    await pg.set_input_files('#tf',FIX+'/forloeb_tabel.docx')
    same=await pg.evaluate("""async()=>{const p1=blocksToPlan(await readFileBlocks(document.getElementById('tf').files[0]),'x');
      const c={id:'z',title:p1.title,items:p1.items,about:p1.about,author:p1.author,fm:[],hold:''};
      const p2=blocksToPlan(await readFileBlocks(new File([docxBuild(c)],'y.docx')),'y');
      const k=(p)=>JSON.stringify(p.items.map(i=>[i.week,i.title,i.acts,i.hw,i.mats,i.goals,[...i.links].sort()]));
      return [k(p1)===k(p2), p1.items.length, p2.items.length]}""")
    ok('tabel-plan → Word → ind igen giver samme lektioner', same[0], same)
    # den nye skabelon (med Gloser-kolonnen) kan læses
    await pg.set_input_files('#tf',os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),'klassehjaelper','Skabelon_forloebsplan.docx'))
    sk=await pg.evaluate("async()=>{const p=blocksToPlan(await readFileBlocks(document.getElementById('tf').files[0]),'x'); return [p.items.length, p.title]}")
    ok('den tomme skabelon giver ingen lektioner', sk[0]==0, sk)
    # ---- del forløb
    async with pg.expect_download() as di:
      await pg.evaluate("document.querySelector('[data-fl=\"share\"]').click()"); await pg.wait_for_timeout(100)
      txt=await pg.inner_text('#modalCard')
      await pg.click('#modalCard [data-x="1"]')
    d=await di.value; sp='/tmp/kh_del.kh-forloeb'; await d.save_as(sp)
    ok('dialogen fortæller om navne og indhold', '(elev)' in txt and 'quizzer (1)' in txt, txt)
    S=json.load(open(sp))
    ok('filen hedder .kh-forloeb og har formatet', d.suggested_filename=='Sci-fi.kh-forloeb' and S['klassehjaelper_forloeb']==1)
    sj=json.dumps(S,ensure_ascii=False)
    ok('ingen grupper eller elevnavne i filen', 'groups' not in S['course'] and not any(n in sj for n in ['"Ada"','Ada ','Bo ','Cille','Dan"']) and '(elev) og (elev) læser op' in sj, sj[:600])
    ok('quizzer og gloser til forløbet kommer med – ikke andre forløbs', [q['n'] for q in S['quizzes']]==['Quiz om (elev)'] and len(S['lister'])==1)
    ok('CL-struktur og tænkeskema kommer med', S['course']['items'][0]['cl']['s']=='mpm' and S['course']['items'][0]['think']['k']=='kwl')
    # åbn hos en kollega (en anden klasse)
    await pg.evaluate("cls().courses=[]; cls().quizzes=[]; cls().lister=[]; cls().holds=[{id:'hx',name:'Engelsk',color:'#3d8bff'}]; save(); flSel=null; renderForloeb()")
    await pg.set_input_files('#shFile', sp); await pg.wait_for_timeout(300)
    ok('holdet foreslås ud fra navnet', await pg.evaluate("document.getElementById('shHold').value")=='hx')
    await pg.click('#modalCard [data-x="1"]'); await pg.wait_for_timeout(200)
    C=await pg.evaluate("(()=>{const c=cls().courses[0]; return {n:cls().courses.length,hold:c.hold,id:c.id,items:c.items.map(i=>i.id),q:cls().quizzes.map(z=>[z.cid,z.iid]),l:cls().lister.map(z=>[z.cid,z.iid]),src:c.source.name, sel:flSel, glos:c.items[0].glos}})()")
    ok('forløbet lægges ind under holdet og åbnes', C['n']==1 and C['hold']=='hx' and C['sel']==C['id'] and C['src']=='Delt forløb', C)
    ok('nye id’er, og quiz/gloser peger på de nye lektioner', C['id']!='c1' and 'c1a' not in C['items'] and C['q']==[[C['id'],C['items'][0]]] and C['l']==[[C['id'],C['items'][0]]], C)
    await pg.set_input_files('#shFile', sp); await pg.wait_for_timeout(200); await pg.click('#modalCard [data-x="1"]'); await pg.wait_for_timeout(200)
    ok('samme forløb igen får “(delt)” i navnet', await pg.evaluate("cls().courses[1].title")=='Sci-fi (delt)')
    open('/tmp/bad.kh-forloeb','w').write(json.dumps({'klassehjaelper_forloeb':1,'course':{'title':5,'items':'x'}}))
    await pg.set_input_files('#shFile','/tmp/bad.kh-forloeb'); await pg.wait_for_timeout(200)
    ok('ødelagt fil afvises med en besked', 'kunne ikke åbnes' in await pg.inner_text('#toast') and await pg.evaluate("cls().courses.length")==2)
    open('/tmp/bad2.kh-forloeb','w').write('{"__proto__":{"x":1},"klassehjaelper_forloeb":1,"course":{"id":"a","title":"<img src=x onerror=window.__x=1>","items":[{"id":"i","title":"<b>t</b>","acts":[]}]}}')
    await pg.set_input_files('#shFile','/tmp/bad2.kh-forloeb'); await pg.wait_for_timeout(200); await pg.click('#modalCard [data-x="1"]'); await pg.wait_for_timeout(300)
    ok('XSS og __proto__ i delt fil gør ingen skade', not await pg.evaluate("window.__x || ({}).x") and await pg.locator('#s-forloeb img[src="x"]').count()==0)
    # ---- bordkort
    await pg.evaluate("cls().students=['Ada','Bo','Cille','Dan','Emilie-Solvej']; day().absent=['Bo']; save()")
    await pg.evaluate("PPX.weekSeats=async()=>({'3':'Ada','1':'Cille','2':'Ukendt','7':'Emilie-Solvej'}); ppSync=async()=>{}; cls().ppId='p1'")
    await pg.evaluate("showTab('pladser')"); await pg.wait_for_timeout(200)
    ok('🪧 Bordkort-knap i Pladser', await pg.locator('[data-bordkort]').is_visible())
    await pg.click('[data-bordkort]'); await pg.wait_for_timeout(200)
    ok('dialogen: navne fra denne uges pladsplan', 'denne uges pladsplan' in await pg.inner_text('#modalCard') and '(3 elever)' in await pg.inner_text('#modalCard'))
    await pg.check('[name="bkMode"][value="s"]'); await pg.click('#modalCard [data-x="1"]'); await pg.wait_for_timeout(100)
    ph=await pg.evaluate("window.__ph")
    ok('kun klassens navne, i pladsernes rækkefølge, med pladsnummer', ph.index('Cille')<ph.index('Ada')<ph.index('Emilie-Solvej') and 'Ukendt' not in ph and 'Plads 1' in ph, ph[:300])
    ok('hvert navn står to gange (foldes), 4 pr. side', ph.count('>Ada<')==2 and ph.count('bk-page')==1)
    await pg.evaluate("PPX.weekSeats=async()=>null")
    await pg.click('[data-bordkort]'); await pg.wait_for_timeout(200)
    ok('uden pladsplan: alle elever, pladsnummer kan ikke vælges', '5 elever' in await pg.inner_text('#modalCard') and await pg.is_disabled('[name="bkMode"][value="s"]'))
    await pg.check('#bkAbs'); await pg.click('#modalCard [data-x="1"]'); await pg.wait_for_timeout(100)
    ph=await pg.evaluate("window.__ph")
    ok('dagens fraværende kan springes over, 2 sider til 4 elever? (4 navne → 1 side)', '>Bo<' not in ph and ph.count('bk-page')==1)
    # rigtig udskrift som PDF: kortene fylder siden
    await pg.evaluate("document.querySelectorAll('#tf').forEach(e=>e.remove()); printHtml=window.__po; document.getElementById('printArea').innerHTML=bordkortHtml([{n:'Ada',s:1},{n:'Emilie-Solvej',s:2},{n:'Bo',s:3}],true)")
    await pg.emulate_media(media='print')
    await pg.pdf(path='/tmp/bk.pdf', format='A4', landscape=True, print_background=True)
    pages=subprocess.run(['pdfinfo','/tmp/bk.pdf'],capture_output=True,text=True).stdout
    ok('bordkortene fylder én A4 liggende', re.search(r'Pages:\s+1\b', pages) is not None, pages)
    await pg.emulate_media(media='screen')
    ok('ingen sidefejl', not errs, errs)
    await b.close()
  print(f'RESULTAT {sum(R)} / {len(R)}')
asyncio.run(main())
