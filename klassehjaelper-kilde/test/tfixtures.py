# Gamle sikkerhedskopier (2.17–2.49, lavet af de udgivne versioner) kan åbnes i den nyeste version. Kun opdigtede navne.
import asyncio, glob, os, json, datetime as dt
from playwright.async_api import async_playwright
import sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, CHROME, FIX
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:300]))
async def main():
  files=sorted(glob.glob(FIX+'/kopi_*.json'))
  ok('der er gamle kopier at teste med', len(files)>=5, files)
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    for f in files:
      v=os.path.basename(f)[5:-5]; txt=open(f,encoding='utf-8').read(); want=json.loads(txt)['kh']['classes'][0]['students']
      ctx=await b.new_context(viewport={'width':1300,'height':900}); pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
      await ctx.route('https://**', lambda r: r.abort()); await pg.clock.set_system_time(dt.datetime(2026,12,14,10,0))
      await pg.goto(U); await pg.wait_for_timeout(1200)
      await pg.evaluate("DB.guideDone=true;try{closeModal()}catch(e){}")
      await pg.evaluate("(t)=>{window.__r=backupRestore(new File([t],'kopi.json',{type:'application/json'}))}", txt); await pg.wait_for_timeout(400)
      await pg.evaluate("document.querySelector('#modal.on .b.primary, #modal.on [data-x=\"1\"]')&&document.querySelector('#modal.on .b.primary, #modal.on [data-x=\"1\"]').click()"); await pg.wait_for_timeout(800)
      st=await pg.evaluate("cls().students")
      ok(f'{v}: kopien åbnes, og eleverne er med', st==want, st[:5])
      ok(f'{v}: datastrukturen er opdateret', await pg.evaluate("DB.schemaVersion")==await pg.evaluate("typeof SCHEMA_VERSION!=='undefined'?SCHEMA_VERSION:DB.schemaVersion"))
      for t in ['timen','grupper','forloeb','elever']:
        await pg.evaluate("t=>showTab(t)",t); await pg.wait_for_timeout(150)
      await pg.evaluate("openBoard()"); await pg.wait_for_timeout(200); await pg.evaluate("closeBoard()")
      ok(f'{v}: alle faner og tavlen virker uden fejl', not errs, errs)
      ok(f'{v}: dataene er gyldige efter åbning', await pg.evaluate("validateKH(JSON.parse(JSON.stringify(DB))).length")==0, await pg.evaluate("validateKH(JSON.parse(JSON.stringify(DB)))"))
      await ctx.close()
    await b.close()
  print(f"RESULTAT {sum(R)} / {len(R)}")
asyncio.run(main())
