# Rettelser og forbedringer fra den tekniske analyse (2.52). Kun opdigtede navne.
import asyncio, os, datetime as dt
from playwright.async_api import async_playwright
import sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, CHROME
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:400]))
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    ctx=await b.new_context(viewport={'width':1300,'height':900}, accept_downloads=True); pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    await ctx.route('https://**', lambda r: r.abort())
    await pg.goto(U); await pg.wait_for_timeout(800)
    await pg.evaluate("async()=>{localStorage.clear(); await new Promise(r=>{const q=indexedDB.deleteDatabase('klassehjaelper_data');q.onsuccess=q.onerror=q.onblocked=r})}"); await pg.reload(); await pg.wait_for_timeout(1500)
    await pg.evaluate("DB.guideDone=true;try{closeModal()}catch(e){}; cls().students=['Alva','Bo','Cira','Dino']; save(); renderAll(); showTab('timen')")
    # ---- tid ved programpunkter med punktum i titlen
    P=await pg.evaluate("""()=>{day().program=[]; ['2. Læs kap. 2 (20 min)','Se s. 4-5 (10 min): find tre ord','Opstart (5 min)','Ca. 15 min pause','fx. en film (30 min.)','Intro (10 min): Brainstorm'].forEach(t=>progAddPlain(t)); return day().program.map(p=>[p.t,p.min,(p.d||[]).join('|')])}""")
    ok('"Læs kap. 2 (20 min)" får 20 minutter og nummeret fjernes', P[0]==['Læs kap. 2',20,''], P[0])
    ok('"Se s. 4-5 (10 min): …" får 10 minutter og teksten under', P[1]==['Se s. 4-5',10,'find tre ord'], P[1])
    ok('"Opstart (5 min)" virker som før', P[2]==['Opstart',5,''], P[2])
    ok('tekst uden parentes ændres ikke', P[3]==['Ca. 15 min pause',0,''], P[3])
    ok('"fx. en film (30 min.)" får 30 minutter', P[4][1]==30 and P[4][0]=='fx. en film', P[4])
    ok('"Intro (10 min): Brainstorm" virker som før', P[5]==['Intro',10,'Brainstorm'], P[5])
    # ---- oprydning
    ok('død kode er fjernet (modalFoot, EMO, typeName, DEFAULT_CATS)', await pg.evaluate("[typeof modalFoot, typeof EMO, typeof typeName, typeof DEFAULT_CATS].every(t=>t==='undefined')"))
    ok('dialogbunden ordnes stadig', await pg.evaluate("typeof modalFootFix")=='function')
    H=await pg.evaluate("[...document.querySelectorAll('h2.sr-only')].map(h=>h.textContent)")
    ok('skjulte overskrifter for skærmlæsere i I timen og Elever', 'Moduler i timen' in H and 'Klassens navne og overblik' in H, H)
    vis=await pg.evaluate("(()=>{const r=document.querySelector('h2.sr-only').getBoundingClientRect(); return r.width<=1 && r.height<=1})()")
    ok('… og de kan ikke ses', vis)
    # ---- gemning i et ledigt øjeblik
    await pg.evaluate("cls().name='Testklasse 2.52'; save()"); await pg.wait_for_timeout(1600)
    saved=await pg.evaluate("async()=>{const r=await idbGet(CFG.storeKey); return r && r.kh && r.kh.includes('Testklasse 2.52')}")
    ok('ændringer bliver gemt inden for 1,5 sekund', saved)
    # ---- gemning fejler flere gange
    await pg.evaluate("window.__put=idbPut; idbPut=async()=>{throw new Error('test: kan ikke gemme')}; IDBS.warned=false")
    await pg.evaluate("cls().name='Ikke gemt'; save()"); await pg.wait_for_timeout(1600)
    t=await pg.inner_text('#storeBar')
    ok('fast linje: "ikke gemt … (siden kl. HH:MM)"', 'ikke gemt' in t and 'siden kl.' in t, t)
    ok('ingen dialog efter første fejl', await pg.locator('#modal.on').count()==0)
    await pg.evaluate("IDBS.tries=2; cls().name='Stadig ikke gemt'; save()"); await pg.wait_for_timeout(1600)
    ok('efter flere forsøg: dialog med "Hent en sikkerhedskopi"', await pg.locator('#modal.on [data-sw="copy"]').count()==1 and 'bliver ikke gemt' in await pg.inner_text('#modalCard'))
    await pg.click('#modal.on [data-sw="copy"]'); await pg.wait_for_timeout(300)
    ok('… den spørger om kode som den almindelige sikkerhedskopi', 'kode' in (await pg.inner_text('#modalCard')).lower())
    async with pg.expect_download() as di:
      await pg.locator('#modal.on button', has_text='Uden kode').first.click()
    d=await di.value
    ok('knappen henter en sikkerhedskopi', d.suggested_filename.endswith('.json') or 'klassehj' in d.suggested_filename.lower(), d.suggested_filename)
    await pg.evaluate("IDBS.tries=5; cls().name='Igen ikke gemt'; save()"); await pg.wait_for_timeout(1600)
    ok('dialogen kommer kun én gang', await pg.locator('#modal.on').count()==0)
    await pg.evaluate("idbPut=window.__put; cls().name='Gemt igen'; save()"); await pg.wait_for_timeout(1800)
    ok('når det virker igen: linjen forsvinder, og dataene er gemt', await pg.locator('#storeBar').count()==0 and await pg.evaluate("async()=>{const r=await idbGet(CFG.storeKey); return r.kh.includes('Gemt igen')}"))
    ok('ingen JavaScript-fejl', not [e for e in errs if 'test: kan ikke gemme' not in e], errs)
    await b.close()
  print(f"RESULTAT {sum(R)} / {len(R)}")
asyncio.run(main())
