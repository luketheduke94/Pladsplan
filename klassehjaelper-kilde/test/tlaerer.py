# Lærertest: seks lærertyper bruger Klassehjælper kun via brugerfladen.
import asyncio, sys, json
from playwright.async_api import async_playwright
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, PP_DIST, AXE_PATH, CHROME, FIX
URL = U
import tempfile
OUT = os.path.join(tempfile.gettempdir(), 'lt_')
FUND = []
def fund(typ, txt): FUND.append((typ, txt)); print(f'  [{typ}] {txt}')

async def newpage(b, w=1366, h=900, mobile=False):
  ctx = await b.new_context(viewport={'width': w, 'height': h}, is_mobile=mobile, has_touch=mobile, accept_downloads=True)
  pg = await ctx.new_page()
  pg.errs = []
  pg.on('pageerror', lambda e: pg.errs.append(str(e)))
  pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
  await pg.route('https://**', lambda r: r.abort())
  await pg.goto(URL); await pg.wait_for_timeout(1300)
  return pg

async def tab(pg, t):
  await pg.click(f'#tabs button[data-t={t}]'); await pg.wait_for_timeout(500)

async def overflow(pg):
  return await pg.evaluate("""()=>{const W=innerWidth;const bad=[];
    document.querySelectorAll('main section.on *, #modal.on *').forEach(e=>{const r=e.getBoundingClientRect();
      const inScroll=(()=>{let p=e.parentElement;while(p){const o=getComputedStyle(p).overflowX;if(o==='auto'||o==='scroll'||o==='hidden')return true;p=p.parentElement}return false})();
      if(e.offsetParent!==null&&r.width>0&&r.right>W+2&&!inScroll&&getComputedStyle(e).position!=='fixed'){bad.push((e.id?'#'+e.id:e.tagName.toLowerCase()+'.'+[...e.classList].join('.'))+' '+Math.round(r.right))}});
    return {doc:document.documentElement.scrollWidth>W+2, bad:[...new Set(bad)].slice(0,6)}}""")

async def pp(pg):
  return pg.frame_locator('#ppFrame'), next(f for f in pg.frames if f.name=='ppFrame' or 'srcdoc' in (f.url or '') or f != pg.main_frame)

# ---------------- 1. ny, ikke-teknisk lærer ----------------
async def t1(b):
  T = '1 Ny lærer'
  pg = await newpage(b)
  guide = await pg.evaluate("document.getElementById('modal').classList.contains('on')")
  if not guide: fund(T, 'Guiden kom ikke frem ved første opstart.')
  await pg.screenshot(path=OUT+'1a_guide.png')
  await pg.fill('#gName', '6.B'); await pg.click('[data-g=next]'); await pg.wait_for_timeout(300)
  names = ['Ane','Bo','Kurt','Dorthe','Emil','Freja','Gunnar','Hanne','Iben','Jonas','Kamma','Lars','Maja','Niels','Olivia','Peter','Rasmus','Solvej','Theo','Ulla','Viggo','Wilma','Yrsa','Zenia']
  await pg.fill('#gNames', '\n'.join(names)); await pg.wait_for_timeout(200)
  cnt = await pg.inner_text('#gCount')
  if '24' not in cnt: fund(T, f'Tælleren i guiden viser ikke 24 elever ("{cnt}").')
  await pg.click('[data-g=next]'); await pg.wait_for_timeout(300)
  await pg.screenshot(path=OUT+'1b_moduler.png')
  await pg.click('[data-g=next]'); await pg.wait_for_timeout(600)
  if await pg.evaluate("document.getElementById('modal').classList.contains('on')"):
    txt = (await pg.inner_text('#modal'))[:120].replace('\n',' ')
    fund(T, f'Efter guiden står der stadig en dialog: "{txt}"')
    await pg.screenshot(path=OUT+'1c_efter.png')
    await pg.evaluate("closeModal()")
  ct = await pg.evaluate("curTab")
  if ct != 'timen': fund(T, f'Ender på fanen "{ct}" i stedet for I timen.')
  if await pg.input_value('#className') != '6.B': fund(T, 'Klassens navn er ikke 6.B efter guiden.')
  await pg.screenshot(path=OUT+'1d_timen.png')
  # første tur rundt i fanerne
  for t in ['pladser','grupper','forloeb','elever']:
    await tab(pg, t); await pg.screenshot(path=OUT+f'1e_{t}.png')
  await tab(pg, 'grupper')
  mk = await pg.query_selector('[data-gr=make]')
  if mk: await mk.click(); await pg.wait_for_timeout(400)
  else: fund(T, 'Ingen tydelig "Lav grupper"-knap i Grupper.')
  await pg.screenshot(path=OUT+'1f_grupper.png')
  # Pladser: kan en ny lærer lave en plan?
  await tab(pg, 'pladser'); await pg.wait_for_timeout(800)
  fr = pg.frame_locator('#ppFrame')
  try:
    await fr.locator('nav button[data-t=uger]').click(timeout=4000); await pg.wait_for_timeout(300)
    await fr.locator('#btnGen').click(timeout=4000)
    await pg.wait_for_timeout(1500)
    for _ in range(120):
      if not await fr.locator('#btnGen').is_disabled(): break
      await pg.wait_for_timeout(1000)
    res = await fr.locator('#genResult').inner_text()
    if 'klar' not in res.lower(): fund(T, f'Pladsplanen blev ikke lavet: "{res[:120]}"')
    await pg.screenshot(path=OUT+'1g_plan.png')
  except Exception as e:
    fund(T, 'Kunne ikke lave pladsplan via knapperne: '+str(e)[:120])
  if pg.errs: fund(T, 'JS-fejl: '+'; '.join(pg.errs[:3]))

# ---------------- 2. 5. klasse, 19 elever, tre med samme navn ----------------
async def t2(b):
  T = '2 Ens navne'
  pg = await newpage(b)
  await pg.click('[data-g=skip]'); await pg.wait_for_timeout(400)
  if await pg.evaluate("document.getElementById('modal').classList.contains('on')"): await pg.evaluate("closeModal()")
  await tab(pg, 'elever')
  names = ['Emma','Emma','Emma','Nanok','Iben','Lucas','Alva','Oscar','Cecilie','Wilhelm','Elna','Malthe','Freja','Kurt','Aase','Victor','Solvej','Aksel','Laura']
  await pg.fill('#names', '\n'.join(names)); await pg.dispatch_event('#names','input'); await pg.wait_for_timeout(300)
  await pg.click('#names'); await pg.keyboard.press('Tab'); await pg.wait_for_timeout(500)
  st = await pg.evaluate("cls().students")
  print('   elever:', st[:4], len(st))
  if len(st) != 19: fund(T, f'Der er {len(st)} elever i stedet for 19.')
  if len(set(st)) != len(st): fund(T, 'Tre elever hedder ens, og de kan ikke skelnes fra hinanden.')
  await pg.screenshot(path=OUT+'2a_elever.png')
  txt = await pg.inner_text('#s-elever')
  if 'Emma' in txt and not any(k in txt.lower() for k in ['samme navn','ens navn','ens fornavn','skelne']): fund(T, 'Ingen hjælp til ens navne i Elever (fx forslag om "Emma A").')
  # fravær for én Emma
  await pg.click('#btnAbsent'); await pg.wait_for_timeout(300)
  await pg.screenshot(path=OUT+'2b_fravaer.png')
  boxes = await pg.evaluate("[...document.querySelectorAll('#modal label')].map(l=>l.innerText.trim()).filter(t=>t.startsWith('Emma'))")
  if len(boxes) == 3 and len(set(boxes)) == 1: fund(T, 'Fraværsdialogen viser tre ens "Emma" – man kan ikke se hvem der er hvem.')
  await pg.evaluate("closeModal()")
  await tab(pg, 'grupper')
  mk = await pg.query_selector('[data-gr=make]')
  if mk: await mk.click(); await pg.wait_for_timeout(400)
  await pg.screenshot(path=OUT+'2c_grupper.png')
  gtxt = await pg.inner_text('#s-grupper')
  if gtxt.count('Emma') < 3: fund(T, f'Grupperne viser kun {gtxt.count("Emma")} af de tre Emma.')
  await tab(pg, 'pladser'); await pg.wait_for_timeout(800)
  fr = pg.frame_locator('#ppFrame')
  try:
    pst = await pg.frames[1].evaluate("C.students") if len(pg.frames)>1 else []
    print('   pladser-elever:', len(pst))
    if len(pst) != 19: fund(T, f'Pladser har {len(pst)} elever i stedet for 19.')
  except Exception as e: fund(T, 'Pladser: '+str(e)[:100])
  if pg.errs: fund(T, 'JS-fejl: '+'; '.join(pg.errs[:3]))

# ---------------- 3. vikar med én time ----------------
async def t3(b):
  T = '3 Vikar'
  pg = await newpage(b)
  # vikaren klikker "Vil du hellere se en eksempelklasse først?"
  await pg.click('[data-g=demo]'); await pg.wait_for_timeout(1500)
  if await pg.evaluate("document.getElementById('modal').classList.contains('on')"):
    await pg.screenshot(path=OUT+'3a_dialog.png')
    btn = await pg.query_selector('#modal .b.primary, #modal .b.fun')
    if btn: await btn.click(); await pg.wait_for_timeout(1200)
    if await pg.evaluate("document.getElementById('modal').classList.contains('on')"): await pg.evaluate("closeModal()")
  await pg.screenshot(path=OUT+'3b_timen.png')
  txt = await pg.inner_text('#s-timen')
  if 'program' not in txt.lower(): fund(T, 'Dagens program ses ikke på I timen.')
  # i morgen: findes der en vej til næste dag?
  has_next = await pg.evaluate("[...document.querySelectorAll('#s-timen button')].some(b=>/i morgen|næste|▶|→/i.test(b.textContent+b.title))")
  if not has_next: fund(T, 'I timen har ingen knap til at se i morgens program – en vikar, der forbereder sig dagen før, kan ikke se det.')
  # udskriv pladsplan
  await tab(pg, 'pladser'); await pg.wait_for_timeout(900)
  fr = pg.frame_locator('#ppFrame')
  try:
    await fr.locator('nav button[data-t=vis]').click(timeout=4000); await pg.wait_for_timeout(500)
    await pg.screenshot(path=OUT+'3c_plan.png')
    pr = await fr.locator('button:has-text("🖨"), [title*="Udskriv"], [title*="udskriv"]').count()
    if not pr: fund(T, 'Ingen synlig udskriv-knap i Se plan.')
  except Exception as e: fund(T, 'Se plan: '+str(e)[:120])
  # forløb: hvad skal klassen lave?
  await tab(pg, 'forloeb'); await pg.screenshot(path=OUT+'3d_forloeb.png')
  if pg.errs: fund(T, 'JS-fejl: '+'; '.join(pg.errs[:3]))

# ---------------- 4. kun telefon ----------------
async def t4(b):
  T = '4 Telefon'
  pg = await newpage(b, 390, 844, True)
  await pg.screenshot(path=OUT+'4a_guide.png')
  ov = await overflow(pg)
  if ov['doc'] or ov['bad']: fund(T, f'Guiden er for bred: {ov["bad"]}')
  await pg.click('[data-g=demo]'); await pg.wait_for_timeout(1500)
  if await pg.evaluate("document.getElementById('modal').classList.contains('on')"):
    btn = await pg.query_selector('#modal .b.primary, #modal .b.fun')
    if btn: await btn.click(); await pg.wait_for_timeout(1200)
    if await pg.evaluate("document.getElementById('modal').classList.contains('on')"): await pg.evaluate("closeModal()")
  vis = await pg.evaluate("(()=>{const n=document.getElementById('tabs');const r=n.getBoundingClientRect();return n.offsetParent!==null&&r.width>0})()")
  if not vis: fund(T, 'Fanerne kan ikke ses på telefonen.')
  for t in ['timen','pladser','grupper','forloeb','elever']:
    try:
      await pg.evaluate(f"showTab('{t}')"); await pg.wait_for_timeout(700)
      ov = await overflow(pg)
      if ov['doc'] or ov['bad']: fund(T, f'{t}: siden er bredere end skærmen ({", ".join(ov["bad"][:4])}).')
      await pg.screenshot(path=OUT+f'4b_{t}.png')
    except Exception as e: fund(T, f'{t}: {str(e)[:100]}')
  # små knapper
  small = await pg.evaluate("""[...document.querySelectorAll('main section.on button')].filter(b=>b.offsetParent!==null).map(b=>b.getBoundingClientRect()).filter(r=>r.height<28&&r.width>0).length""")
  if small > 6: fund(T, f'{small} knapper i Elever er under 28 px høje – svære at ramme med fingeren.')
  if pg.errs: fund(T, 'JS-fejl: '+'; '.join(pg.errs[:3]))

# ---------------- 5. tre klasser ----------------
async def t5(b):
  T = '5 Tre klasser'
  pg = await newpage(b)
  await pg.click('[data-g=skip]'); await pg.wait_for_timeout(400)
  if await pg.evaluate("document.getElementById('modal').classList.contains('on')"): await pg.evaluate("closeModal()")
  sets = {'5.A': ['Ada','Bent','Cille'], '7.B': ['Dan','Edel','Finn','Gry'], '9.C': ['Hans','Inge','Jens','Kaja','Leo']}
  first = True
  for nm, st in sets.items():
    if not first:
      await pg.evaluate("document.getElementById('btnAddClass').click()"); await pg.wait_for_timeout(400)
    first = False
    await pg.evaluate("(()=>{const d=document.getElementById('className').closest('details'); if(d) d.open=true})()")  # OPEN_CN: klassens navn ligger i ⋯
    await pg.fill('#className', nm); await pg.dispatch_event('#className','input')
    await tab(pg, 'elever')
    await pg.fill('#names', '\n'.join(st)); await pg.dispatch_event('#names','input'); await pg.wait_for_timeout(300)
  opts = await pg.evaluate("[...document.querySelectorAll('#classSel option')].map(o=>o.textContent)")
  print('   klasser:', opts)
  if not all(k in opts for k in sets): fund(T, f'Klasselisten viser {opts}.')
  # skift og tjek elever + pladser + fravær
  for i, (nm, st) in enumerate(sets.items()):
    idx = opts.index(nm) if nm in opts else i
    await pg.select_option('#classSel', index=idx); await pg.wait_for_timeout(500)
    got = await pg.evaluate("cls().students")
    if got != st: fund(T, f'{nm}: viser elever {got}.')
    await tab(pg, 'pladser'); await pg.wait_for_timeout(700)
    try:
      ps = await pg.frames[1].evaluate("C.students")
      if sorted(ps) != sorted(st): fund(T, f'{nm}: Pladser viser {ps} (forkert klasse).')
    except Exception as e: fund(T, f'{nm}: Pladser fejl {str(e)[:80]}')
  # fravær i én klasse må ikke smitte
  await pg.select_option('#classSel', index=0); await pg.wait_for_timeout(300)
  await pg.evaluate("setAbsent && setAbsent(cls().students[0], true)")
  await pg.select_option('#classSel', index=1); await pg.wait_for_timeout(300)
  a = await pg.evaluate("absentToday()")
  if a: fund(T, f'Fravær fra 5.A ses i 7.B: {a}')
  chips = await pg.query_selector('#classChips')
  await pg.screenshot(path=OUT+'5a_klasser.png')
  if pg.errs: fund(T, 'JS-fejl: '+'; '.join(pg.errs[:3]))

# ---------------- 6. regler der modsiger hinanden ----------------
async def t6(b):
  T = '6 Modstridende regler'
  pg = await newpage(b)
  await pg.click('[data-g=demo]'); await pg.wait_for_timeout(1500)
  if await pg.evaluate("document.getElementById('modal').classList.contains('on')"):
    btn = await pg.query_selector('#modal .b.primary, #modal .b.fun')
    if btn: await btn.click(); await pg.wait_for_timeout(1200)
    if await pg.evaluate("document.getElementById('modal').classList.contains('on')"): await pg.evaluate("closeModal()")
  await tab(pg, 'pladser'); await pg.wait_for_timeout(900)
  f = pg.frames[1]; fr = pg.frame_locator('#ppFrame')
  st = await f.evaluate("C.students")
  a, b2, c = st[0], st[1], st[2]
  await fr.locator('nav button[data-t=regler]').click(); await pg.wait_for_timeout(400)
  # læreren tilføjer via formularerne: A og B skal sidde sammen, A og B må ikke
  async def sel(selector, val):
    await fr.locator(selector).select_option(val)
  try:
    ids = await f.evaluate("[...document.querySelectorAll('#s-regler select')].map(s=>s.id)")
    print('   selects:', ids)
    await sel('#tgA', a); await sel('#tgB', b2); await fr.locator('#btnAddTogether').click()
    await sel('#avA', a); await sel('#avB', b2); await fr.locator('#btnAddAvoid').click()
    await pg.wait_for_timeout(300)
  except Exception as e:
    fund(T, 'Kunne ikke tilføje regler via formularen (testens selektorer): '+str(e)[:100])
    await f.evaluate(f"()=>{{C.rules.together.push({{a:'{a}',b:'{b2}'}}); C.rules.avoid.push({{a:'{a}',b:'{b2}',level:'side'}}); persist(); renderRules()}}")
  # og alle de første 12 skal sidde forrest
  await f.evaluate("()=>{ C.students.slice(0,22).forEach(n=>C.rules.place.push({name:n,type:'front',val:1})); persist(); renderRules() }")
  chk = await fr.locator('#ruleCheck').inner_text()
  await pg.screenshot(path=OUT+'6a_regler.png')
  if 'både sidde sammen og ikke' not in chk: fund(T, 'Regeltjekket fanger ikke "skal og må ikke sidde sammen".')
  if 'forreste række' not in chk: fund(T, 'Regeltjekket fanger ikke for mange elever forrest.')
  await fr.locator('nav button[data-t=uger]').click(); await fr.locator('#btnGen').click(); await pg.wait_for_timeout(1500)
  for _ in range(200):
    if not await fr.locator('#btnGen').is_disabled(): break
    await pg.wait_for_timeout(1000)
  res = await fr.locator('#genResult').inner_text()
  await pg.screenshot(path=OUT+'6b_plan.png')
  if 'Regeltjek' not in res: fund(T, 'Ingen advarsel ved "Lav plan", selv om reglerne strider.')
  if len(res) > 900: fund(T, f'Resultatet efter "Lav plan" er langt ({len(res)} tegn) og svært at overskue.')
  # tavlen må ikke vise røde regelbrud
  await fr.locator('nav button[data-t=vis]').click(); await pg.wait_for_timeout(500)
  await fr.locator('#btnBoard').click(); await pg.wait_for_timeout(600)
  red = await f.evaluate("document.querySelectorAll('#boardSvg [stroke=\"#e5484d\"], #boardSvg .bad, #boardSvg .viol').length")
  await pg.screenshot(path=OUT+'6c_tavle.png')
  if red: fund(T, f'Tavlen viser {red} røde regelbrud for klassen.')
  if pg.errs: fund(T, 'JS-fejl: '+'; '.join(pg.errs[:3]))

async def main():
  which = sys.argv[1:] or ['1','2','3','4','5','6']
  async with async_playwright() as p:
    b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    for k in which:
      print('== type', k)
      try: await {'1':t1,'2':t2,'3':t3,'4':t4,'5':t5,'6':t6}[k](b)
      except Exception as e: fund('type '+k, 'Testen gik i stå: '+str(e)[:200])
    await b.close()
  print('\nFUND I ALT:', len(FUND))
  json.dump(FUND, open(OUT + 'fund.json','w'), ensure_ascii=False, indent=1)
asyncio.run(main())
