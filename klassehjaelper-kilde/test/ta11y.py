# Tilgængelighed og ydeevne (2.31.0): faner, kontrast, reduceret bevægelse, ingen sløring, vågen skærm, støjmåler
import asyncio
from playwright.async_api import async_playwright
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, PP_DIST, AXE_PATH, CHROME, FIX
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:300]))
KH=U
WAKE="""(()=>{window.__wl={req:0,rel:0}; const mk=()=>({released:false,release(){this.released=true;window.__wl.rel++;return Promise.resolve()},addEventListener(){}});
  try{Object.defineProperty(navigator,'wakeLock',{configurable:true,value:{request:async()=>{window.__wl.req++;return mk()}}})}catch(e){}})()"""
def ratio(a,b):
  def L(c):
    f=lambda x: x/12.92 if x<=0.03928 else ((x+0.055)/1.055)**2.4
    return 0.2126*f(c[0]/255)+0.7152*f(c[1]/255)+0.0722*f(c[2]/255)
  x,y=sorted([L(a),L(b)],reverse=True); return (x+0.05)/(y+0.05)
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    ctx=await b.new_context(viewport={'width':1400,'height':900})
    await ctx.add_init_script(WAKE)
    pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.route('https://**', lambda r: r.abort())
    await pg.goto(KH); await pg.wait_for_timeout(1800)
    await pg.evaluate("DB.guideDone=true;try{closeModal()}catch(e){};save()")
    # 1. faner
    r=await pg.evaluate("""()=>{const n=document.getElementById('tabs'); const t=[...n.querySelectorAll('button[data-t]')];
      return {role:n.getAttribute('role'), tabs:t.every(b=>b.getAttribute('role')==='tab' && b.getAttribute('aria-controls')==='s-'+b.dataset.t),
        sel:t.filter(b=>b.getAttribute('aria-selected')==='true').map(b=>b.dataset.t), ti:t.map(b=>b.tabIndex),
        panels:t.every(b=>{const s=document.getElementById('s-'+b.dataset.t);return !s||(s.getAttribute('role')==='tabpanel'&&s.getAttribute('aria-labelledby')===b.id)})}}""")
    ok('fanerne er en tablist med tabs og tabpanels', r['role']=='tablist' and r['tabs'] and r['panels'], r)
    ok('kun den valgte fane er aria-selected og kan nås med Tab', r['sel']==['timen'] and r['ti'].count(0)==1, r)
    await pg.focus('#tab-timen'); await pg.keyboard.press('ArrowDown'); await pg.wait_for_timeout(300)
    r=await pg.evaluate("[curTab, document.activeElement.id, document.getElementById('tab-pladser').getAttribute('aria-selected')]")
    ok('pil ned skifter til næste fane og flytter fokus', r==['pladser','tab-pladser','true'], r)
    await pg.keyboard.press('End'); await pg.wait_for_timeout(300); last=await pg.evaluate("curTab")
    await pg.keyboard.press('Home'); await pg.wait_for_timeout(300)
    ok('End og Home går til sidste og første fane', last!='timen' and await pg.evaluate("curTab")=='timen', last)
    await pg.keyboard.press('ArrowUp'); await pg.wait_for_timeout(300)
    ok('pil op fra første fane går rundt til sidste', await pg.evaluate("curTab")==last)
    await pg.evaluate("DB.tabsOff=['grupper'];applyTabs();showTab('pladser')"); await pg.focus('#tab-pladser')
    await pg.keyboard.press('ArrowDown'); await pg.wait_for_timeout(300)
    ok('skjulte faner springes over', await pg.evaluate("curTab")=='forloeb', await pg.evaluate("curTab"))
    await pg.evaluate("DB.tabsOff=[];applyTabs();showTab('timen')")
    ok('klik på en fane virker som før', (await pg.click('#tab-elever'), await pg.evaluate("curTab"))[1]=='elever')
    await pg.evaluate("showTab('timen')")
    # 2. kontrast
    r=await pg.evaluate("""()=>{const c=getComputedStyle(document.documentElement).getPropertyValue('--muted').trim(); const bg=getComputedStyle(document.body).backgroundColor; return [c,bg]}""")
    hx=r[0].lstrip('#'); mc=[int(hx[i:i+2],16) for i in (0,2,4)]
    ok('grå hjælpetekst har mindst 4,5:1 mod baggrund og kort', ratio(mc,(0xf6,0xf4,0xfd))>=4.5 and ratio(mc,(255,255,255))>=4.5, r)
    # 3. ingen sløring bag dialoger
    await pg.evaluate("openModal('<p>x</p>','small')")
    ok('ingen backdrop-filter bag dialoger', await pg.evaluate("getComputedStyle(document.getElementById('modal')).backdropFilter")=='none')
    await pg.evaluate("closeModal()")
    # 4. vågen skærm på tavlen
    await pg.evaluate("openBoard()"); await pg.wait_for_timeout(400)
    ok('tavlen beder om at holde skærmen vågen', await pg.evaluate("window.__wl.req")>=1, await pg.evaluate("window.__wl"))
    await pg.evaluate("closeBoard()"); await pg.wait_for_timeout(300)
    ok('låsen slippes, når tavlen lukkes', await pg.evaluate("window.__wl.rel")>=1, await pg.evaluate("window.__wl"))
    # 5. støjmåler
    r=await pg.evaluate("()=>{const n=document.querySelector('.nz'); if(!n) return null; noisePaint(); return [n.getAttribute('role'), n.getAttribute('aria-label'), n.querySelector('svg').getAttribute('aria-hidden')]}")
    ok('støjmåleren har en tekst til skærmlæsere', r is None or (r[0]=='group' and r[1].startswith('Støjmåler') and r[2]=='true'), r)
    ok('ingen JS-fejl', not errs, errs)
    # 6. reduceret bevægelse
    ctx2=await b.new_context(viewport={'width':1400,'height':900}, reduced_motion='reduce')
    p2=await ctx2.new_page(); e2=[]; p2.on('pageerror',lambda e:e2.append(str(e)))
    await p2.route('https://**', lambda r: r.abort())
    await p2.goto(KH); await p2.wait_for_timeout(1500)
    r=await p2.evaluate("()=>{const s=document.querySelector('main section.on'); const cs=getComputedStyle(s); return [cs.animationDuration, getComputedStyle(document.querySelector('#tabs button')).transitionDuration]}")
    ok('"reducér bevægelse": animationer og overgange er slået fra', all(float(x.split(',')[0].rstrip('s'))<0.001 for x in r), r)
    await p2.goto(PP_DIST); await p2.wait_for_timeout(1500)
    ok('"reducér bevægelse": Pladsers animation starter slået fra', await p2.evaluate("anim3dOn")==False)
    p3=await ctx.new_page(); await p3.goto(PP_DIST); await p3.wait_for_timeout(1500)
    ok('uden "reducér bevægelse": Pladsers animation er slået til som før', await p3.evaluate("anim3dOn")==True)
    ok('ingen JS-fejl med reduceret bevægelse', not e2, e2)
    print(f"RESULTAT {sum(R)} / {len(R)}"); await b.close()
asyncio.run(main())
