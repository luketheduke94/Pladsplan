# Sikkerhed og robusthed: ødelagte kopier, nyere data, migrering, Pladser-broen og to vinduer. Kun opdigtede navne.
import asyncio, os, json, random, datetime as dt
from playwright.async_api import async_playwright
import sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, CHROME, FIX
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:400]))
async def main():
  base=open(FIX+'/kopi_2.49.json',encoding='utf-8').read()
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    ctx=await b.new_context(viewport={'width':1300,'height':900}); pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    await ctx.route('https://**', lambda r: r.abort())
    await pg.goto(U); await pg.wait_for_timeout(800)
    await pg.evaluate("async()=>{localStorage.clear(); await new Promise(r=>{const q=indexedDB.deleteDatabase('klassehjaelper_data');q.onsuccess=q.onerror=q.onblocked=r})}"); await pg.reload(); await pg.wait_for_timeout(1500)
    await pg.evaluate("DB.guideDone=true;try{closeModal()}catch(e){}; cls().students=['Alva','Bo','Cira']; save()")
    before=await pg.evaluate("JSON.stringify(DB.classes.map(c=>[c.id,c.name,c.students,c.courses,c.groups.sets,c.avoid,c.together]))")  # kun det, en kopi kunne ændre (dagens dato-felter kan komme til i baggrunden)
    # ---- 150 ødelagte kopier: afvises med en besked, intet ændres, ingen fejl
    random.seed(7); bad=[]
    d=json.loads(base)
    variants=[]
    for i in range(150):
      x=json.loads(base); c=x['kh']['classes'][0]; k=i%10
      if k==0: c['students']=123
      elif k==1: c['groups']={'sets':'nej'}
      elif k==2: x['kh']['classes']=[None]
      elif k==3: c['days']={'2026-12-01':{'program':[{'t':{'x':1},'min':'meget'}]}}
      elif k==4: c['students']=['x'*5000]
      elif k==5: x['kh']['schemaVersion']=999
      elif k==6: c['courses']=[{'id':1,'items':'nej'}]
      elif k==7: x={'__proto__':{'polluted':1},'klassehjaelper':2,'kh':x['kh']}
      elif k==8: c['students']=['constructor','__proto__']
      else: x['kh']['classes'][0]['groups']['sets']=[[1,2],[None]]
      t=json.dumps(x)
      if k==9 and i%20==19: t=t[:len(t)//2]   # afkortet fil
      variants.append(t)
    res=await pg.evaluate("""async(V)=>{const out=[]; for(const t of V){ let r='ok'; try{ backupParse(t) }catch(e){ r='afvist' } out.push(r) } return out}""", variants)
    ok('135 ødelagte kopier bliver afvist af kontrollen', all(r=='afvist' for i,r in enumerate(res) if i%10!=7), {k:res.count(k) for k in set(res)})
    ok('15 gyldige kopier med en ekstra "__proto__"-nøgle bliver renset og kan åbnes', all(r=='ok' for i,r in enumerate(res) if i%10==7))
    ok("… og klassens data er uændrede", await pg.evaluate("JSON.stringify(DB.classes.map(c=>[c.id,c.name,c.students,c.courses,c.groups.sets,c.avoid,c.together]))")==before)
    ok('ingen prototype-forurening', await pg.evaluate("({}).polluted===undefined && Object.prototype.polluted===undefined"))
    # ---- migrering: schemaVersion 1 → 2, kan køres igen
    m=await pg.evaluate("""()=>{const d=JSON.parse(JSON.stringify(DB)); d.schemaVersion=1; d.classes[0].groups.roleLog={'Alva':{'🗣':2}}; delete d.classes[0].groups.roleDays;
      migrateDB(d); const a=JSON.stringify(d.classes[0].groups.roleDays); migrateDB(d); return [d.schemaVersion, a, JSON.stringify(d.classes[0].groups.roleDays)]}""")
    ok('migrering 1 → 2 flytter rolletællingen til roleDays', m[0]==2 and 'Alva' in m[1], m)
    ok('migreringen kan køres igen uden skade', m[1]==m[2], m)
    # ---- Pladser-broen: falske beskeder og forkert nøgle ignoreres
    await pg.evaluate("showTab('pladser')"); await pg.wait_for_timeout(2500)
    r=await pg.evaluate("""async()=>{const f=document.getElementById('ppFrame'); const n0=cls().students.length;
      window.postMessage({ch:'kh-pp',ev:'change',tok:'forkert',dump:'{}'},'*');
      f.contentWindow.postMessage({ch:'kh-pp',tok:'forkert',id:1,m:'dump',a:[]},'*');
      await new Promise(r=>setTimeout(r,400)); return [n0, cls().students.length, f.getAttribute('sandbox')]}""")
    ok('falske beskeder til Klassehjælper ændrer intet', r[0]==r[1], r)
    ok('Pladser kører i en lukket iframe uden allow-same-origin', 'allow-same-origin' not in (r[2] or '') and 'allow-scripts' in (r[2] or ''), r[2])
    ok('Pladser kan ikke nå Klassehjælpers vindue', await pg.evaluate("""()=>{try{ return document.getElementById('ppFrame').contentWindow.document ? 'nåede ind' : 'lukket' }catch(e){ return 'lukket' }}""")=='lukket')
    # ---- to vinduer: kun det første gemmer
    p2=await ctx.new_page(); e2=[]; p2.on('pageerror',lambda e:e2.append(str(e)))
    await p2.goto(U); await p2.wait_for_timeout(2000)
    ok('andet vindue er skrivebeskyttet og siger det', await p2.evaluate("IDBS.readonly") and await p2.locator('#storeBar').count()==1)
    await p2.evaluate("cls().name='Fra vindue 2'; save()"); await p2.wait_for_timeout(1500)
    ok('… og gemmer intet', not await pg.evaluate("async()=>{const r=await idbGet(CFG.storeKey); return r.kh.includes('Fra vindue 2')}"))
    await p2.close()
    # ---- nyere data end appen kender: vises ikke og overskrives ikke
    nyere=json.loads(base); nyere['kh']['schemaVersion']=999; nyere['schemaVersion']=999
    r=await pg.evaluate("(t)=>{try{backupParse(t); return 'åbnet'}catch(e){return e.message}}", json.dumps(nyere))
    ok('en kopi fra en nyere version afvises med en forklaring', r!='åbnet' and len(r)>10, r)
    ok('ingen JavaScript-fejl', not errs and not e2, errs+e2)
    await b.close()
  print(f"RESULTAT {sum(R)} / {len(R)}")
asyncio.run(main())
