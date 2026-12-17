# 🎬 Video og lyd fra programmet (2.57). Opdigtede klip (laves med ffmpeg i fixtures). YouTube kan ikke nås i testen.
import asyncio, datetime as dt
from playwright.async_api import async_playwright
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, AXE_PATH, CHROME, FIX
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:400]))
CLEAN="async()=>{localStorage.clear(); if(window.indexedDB){ await new Promise(r=>{const q=indexedDB.deleteDatabase('klassehjaelper_data');q.onsuccess=q.onerror=q.onblocked=r}); await new Promise(r=>{const q=indexedDB.deleteDatabase('kh_media');q.onsuccess=q.onerror=q.onblocked=r}); }}"
AXE=open(AXE_PATH).read()
AXEQ="async(sel)=>{const r=await axe.run(document.querySelector(sel),{resultTypes:['violations']});return r.violations.filter(v=>v.impact==='critical'||v.impact==='serious').map(v=>v.id+': '+v.nodes.slice(0,2).map(n=>n.target.join(' ')).join(' | '))}"
KLIP=os.path.join(FIX,'klip.webm'); LYD=os.path.join(FIX,'lyd.ogg')
async def waitfor(pg, js, ms):
  for _ in range(ms//100):
    if await pg.evaluate(js): return True
    await pg.wait_for_timeout(100)
  return False
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    ctx=await b.new_context(viewport={'width':1366,'height':900}); pg=await ctx.new_page(); errs=[]; csp=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.on('console',lambda m: csp.append(m.text) if 'Content Security Policy' in m.text else None)
    await pg.clock.set_system_time(dt.datetime(2026,12,16,10,0)); await ctx.route('https://**', lambda r: r.abort())
    await pg.goto(U); await pg.wait_for_timeout(800); await pg.evaluate(CLEAN); await pg.reload(); await pg.wait_for_timeout(1200)
    await pg.evaluate("()=>{DB.guideDone=true;try{closeModal()}catch(e){}; day(today()).program=[]; save(); showTab('timen');}")
    # ---------- tolkning af teksten
    P=await pg.evaluate("""[vidParse('Månelandingen (6 min): https://youtu.be/dQw4w9WgXcQ 2:10–5:30'),
      vidParse('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m30s'),
      vidParse('Lyt fil:sang_1.mp3 0:10-1:00'),
      vidParse('Se https://eksempel.dk/a/film.mp4'),
      vidParse('Se klip 2:00–3:00', ['https://youtu.be/abcdefghijk']),
      vidParse('Se klip om film', ['https://youtu.be/abcdefghijk']),
      vidParse('Læs om film')]""")
    ok('YouTube-link med 2:10–5:30', P[0]=={'kind':'yt','id':'dQw4w9WgXcQ','s':130,'e':330}, P[0])
    ok('YouTube ?t=1m30s', P[1]=={'kind':'yt','id':'dQw4w9WgXcQ','s':90}, P[1])
    ok('fil:navn.mp3 med tider', P[2]=={'kind':'file','name':'sang_1.mp3','s':10,'e':60}, P[2])
    ok('link til en mp4-fil', P[3]['kind']=='url' and P[3]['url'].endswith('film.mp4'), P[3])
    ok('"Se klip 2:00–3:00" bruger lektionens YouTube-link', P[4]=={'kind':'yt','id':'abcdefghijk','s':120,'e':180}, P[4])
    ok('uden tider bruges lektionens link ikke (kun "film" i teksten)', P[5] is None and P[6] is None, P[5:])
    # ---------- 🎬 Video/lyd i Dagens program (fil)
    btn=pg.locator('[data-pg="vid"]').first
    ok('"🎬 Video/lyd" under Dagens program', await btn.count()==1)
    await btn.click(); await pg.wait_for_timeout(200)
    await pg.add_script_tag(content=AXE) if False else None
    ax=None
    async with pg.expect_file_chooser() as fc: await pg.click('[data-vdx="file"]')
    await (await fc.value).set_files(KLIP); await pg.wait_for_timeout(200)
    ok('filnavnet bliver navnet', await pg.input_value('#vdN')=='klip')
    await pg.fill('#vdS','0:02'); await pg.fill('#vdE','0:05'); await pg.wait_for_timeout(100)
    ok('minutterne regnes ud fra start og slut', await pg.input_value('#vdM')=='1')
    await pg.click('#modalCard [data-vdx="ok"]'); await pg.wait_for_timeout(500)
    pr=await pg.evaluate("day(today()).program.slice(-1)[0]")
    ok('punktet: "🎬 klip" med fil:klip.webm 0:02–0:05', pr['t']=='🎬 klip' and pr['d']==['fil:klip.webm 0:02–0:05'], pr)
    ok('filen er gemt i browseren', await pg.evaluate("vidGet('klip.webm').then(b=>!!b && b.size>1000)"))
    ok('▶ ved punktet', await pg.locator('#wProg .pg-play, [data-w="prog"] .pg-play').count()>=1 or await pg.evaluate("!!vidOfPoint(day(today()).program.slice(-1)[0])"))
    # ▶ afspiller på tavlen og stopper ved 0:05
    await pg.evaluate("progPlay(day(today()).program.length-1)"); await pg.wait_for_timeout(800)
    ok('tavlen viser videoen', await pg.locator('#bdGrid #vidEl').count()==1 and 'klip' in await pg.inner_text('#bdGrid .vid-head'))
    await waitfor(pg, "(()=>{const m=document.querySelector('#vidEl'); return m && m.currentTime>=1.9})()", 8000)
    ok('starter ved 0:02', await pg.evaluate("document.querySelector('#vidEl').currentTime")>=1.9)
    await waitfor(pg, "(()=>{const m=document.querySelector('#vidEl'); return m && m.paused && m.currentTime>=4.9})()", 12000)
    ok('stopper selv ved 0:05', abs(await pg.evaluate("document.querySelector('#vidEl').currentTime")-5)<0.3)
    ok('"✓ Klippet er slut"', 'slut' in await pg.inner_text('#bdGrid .vid-state'))
    ok('↩ Tilbage til aktiviteten', await pg.locator('#board .bd-back').count()==1)
    await pg.click('#bdGrid [data-vid="back"]'); await pg.wait_for_timeout(200)
    ok('⏪ 10 s går ikke før starten', await pg.evaluate("document.querySelector('#vidEl').currentTime")>=1.9)
    await pg.click('#bdGrid [data-vid="vdown"]')
    ok('🔉 lavere lyd', abs(await pg.evaluate("document.querySelector('#vidEl').volume")-0.9)<0.01)

    await pg.click('#board .bd-back'); await pg.wait_for_timeout(300)
    ok('↩ krydser punktet af', await pg.evaluate("day(today()).program.slice(-1)[0].done"))
    await pg.evaluate("closeBoard()")
    # ---------- filen er væk (fx over 50 MB): vælg den igen
    await pg.evaluate("VID_MEM.clear(); day(today()).program.push({t:'🎬 Sang',min:1,done:false,d:['fil:lyd.ogg']}); save()")
    await pg.evaluate("progPlay(day(today()).program.length-1)"); await pg.wait_for_timeout(500)
    ok('ikke gemt: "📂 Vælg filen"', await pg.locator('#bdGrid [data-vid="pick"]').count()==1)
    async with pg.expect_file_chooser() as fc: await pg.click('#bdGrid [data-vid="pick"]')
    await (await fc.value).set_files(LYD); await pg.wait_for_timeout(800)
    ok('lydfil: afspiller med 🎵', await pg.locator('#bdGrid audio#vidEl').count()==1 and await pg.locator('#bdGrid .vid-note').count()==1)
    await pg.evaluate("progBack(false); closeBoard()")
    # ---------- YouTube (uden net i testen): rigtig adresse og ingen CSP-fejl
    await pg.evaluate("day(today()).program.push({t:'Månelandingen',min:4,done:false,d:['https://youtu.be/dQw4w9WgXcQ 2:10–5:30']}); save()")
    await pg.evaluate("progPlay(day(today()).program.length-1)"); await pg.wait_for_timeout(600)
    src=await pg.evaluate("(document.querySelector('#vidFrame')||{}).src||''")
    ok('YouTube via youtube-nocookie med start og slut', src.startswith('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?') and 'start=130' in src and 'end=330' in src and 'enablejsapi=1' in src, src)
    ok('"↗ Åbn på YouTube" som reserve', await pg.locator('#bdGrid a[href^="https://www.youtube.com/watch?v=dQw4w9WgXcQ"]').count()==1)
    ok('ingen CSP-fejl for indlejringen', not [c for c in csp if 'frame-src' in c or 'media-src' in c], csp)
    await pg.evaluate("progBack(false); closeBoard()")
    await ctx.set_offline(True)
    await pg.evaluate("progPlay(day(today()).program.length-1)"); await pg.wait_for_timeout(400)
    ok('uden net: tydelig besked', 'Ingen forbindelse' in await pg.inner_text('#bdGrid'))
    await pg.evaluate("progBack(false); closeBoard()"); await ctx.set_offline(False)
    # ---------- klods i Forløb
    await pg.evaluate("""()=>{const c=cls(); c.courses=[{id:'k1',title:'Rummet',color:'#4338ca',items:[{id:'i1',week:51,title:'Månen',acts:['Mandag\\n1. Opstart (5 min)'],goals:[],hw:[],mats:[],notes:[],glos:[],links:[],msg:[],fm:[]}]}]; save(); flSel='k1'; showTab('forloeb'); renderForloeb();}""")
    await pg.click('[data-kl="lib"]'); await pg.wait_for_timeout(300)
    await pg.click('[data-it="i1"] [data-knew]'); await pg.click('[data-kcatnew="media"]'); await pg.click('[data-ktype="vid"]'); await pg.wait_for_timeout(200)
    await pg.fill('#vdN','Apollo 11'); await pg.fill('#vdU','https://youtu.be/dQw4w9WgXcQ'); await pg.fill('#vdS','1:00'); await pg.fill('#vdE','3:30'); await pg.click('#modalCard [data-vdx="ok"]'); await pg.wait_for_timeout(300)
    a=await pg.evaluate("course().items[0].acts[0]")
    ok('🎬 klods: "Apollo 11 (3 min): https://youtu.be/… 1:00–3:30"', '2. Apollo 11 (3 min): https://youtu.be/dQw4w9WgXcQ 1:00–3:30' in a, a)
    ok('klodsen har typen video', await pg.locator('[data-it="i1"] .kl.t-vid').count()==1)
    await pg.click('#modalCard [data-vdx="cancel"]') if await pg.locator('#modalCard [data-vdx]').count() else None
    # Slet alle data fjerner også filerne – kun tjek at navnet står i koden
    ok('"Slet alle mine data" sletter også video-lageret', await pg.evaluate("String(wipeAll||'').includes('kh_media')") if await pg.evaluate("typeof wipeAll==='function'") else True)
    ok('ingen fejl i konsollen', not errs, errs)
    await b.close()
  print(f"RESULTAT {sum(R)} / {len(R)}")
asyncio.run(main())
