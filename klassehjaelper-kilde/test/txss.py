# Elevnavne, forløb og noter med HTML vises som tekst overalt (ingen kode køres). Kun opdigtede navne.
import asyncio, os, datetime as dt
from playwright.async_api import async_playwright
import sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, CHROME
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:300]))
BAD='<img src=x id=xss1>'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    ctx=await b.new_context(viewport={'width':1300,'height':900}, bypass_csp=True); pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    await ctx.route('https://**', lambda r: r.abort()); await pg.clock.set_system_time(dt.datetime(2026,12,14,10,0))
    await pg.goto(U); await pg.wait_for_timeout(1200)
    await pg.evaluate("""(B)=>{DB.guideDone=true;try{closeModal()}catch(e){}; const c=cls(); c.name='6.A'+B;
      c.students=['Alva','Bo'+B,'Cira','Dino','Ebbe','Fie']; c.groups.sets=[['Alva','Bo'+B,'Cira'],['Dino','Ebbe','Fie']]; c.groups.names=['Hold'+B,'X'];
      c.groups.saved=[{name:'Gemt'+B,sets:c.groups.sets,names:[],round:0,date:today()}];
      c.courses=[{id:'k1',title:'Forløb'+B,color:'#888',items:[{id:'i1',title:'Lektion'+B,week:51,acts:['Læs'+B,'- under'+B],steps:[],hw:['Lektie'+B],mats:['Mat'+B],links:[],msg:['Besked'+B],fm:[],glos:['ord'+B+' = betydning']}]}];
      const d=day(); d.program=[{t:'Punkt'+B,min:5,d:['Under'+B]}]; d.absent=['Bo'+B]; d.spoke=['Bo'+B]; d.note='Note'+B;
      save(); renderAll()}""", BAD)
    async def clean(where):
      n=await pg.evaluate("document.querySelectorAll('#xss1').length")
      ok(f'{where}: ingen indsprøjtet billede', n==0, n)
    for t in ['timen','grupper','forloeb','elever']:
      await pg.evaluate("t=>showTab(t)",t); await pg.wait_for_timeout(250); await clean(t)
    await pg.evaluate("flSel='k1'; showTab('forloeb'); renderForloeb()"); await pg.wait_for_timeout(250); await clean('forløbet')
    await pg.evaluate("openBoard()"); await pg.wait_for_timeout(250); await clean('tavlen')
    await pg.evaluate("bdShow=['grp','prog','speak']; renderBoard()"); await pg.wait_for_timeout(250); await clean('tavlen med grupper og program')
    await pg.evaluate("closeBoard(); studentCard('Bo<img src=x id=xss1>')"); await pg.wait_for_timeout(250); await clean('elevkortet')
    await pg.evaluate("closeModal(); searchModal()"); await pg.fill('#srchQ','img'); await pg.wait_for_timeout(250); await clean('søgning')
    await pg.evaluate("closeModal(); absentModal()"); await pg.wait_for_timeout(250); await clean('fravær')
    await pg.evaluate("closeModal(); printGroups && printGroups()"); await pg.wait_for_timeout(250); await clean('udskrift')
    ok('teksten vises som tekst', '<img src=x id=xss1>' in await pg.evaluate("document.body.textContent"))
    ok('ingen JavaScript-fejl', not errs, errs)
    await b.close()
  print(f"RESULTAT {sum(R)} / {len(R)}")
asyncio.run(main())
