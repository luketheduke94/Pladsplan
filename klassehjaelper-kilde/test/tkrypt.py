# Krypterede sikkerhedskopier (2.30.0) + ekstra rensning før Object.assign
import asyncio, json
from playwright.async_api import async_playwright
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from khtest import U, PP_DIST, AXE_PATH, CHROME, FIX
R=[]
def ok(n,c,i=''): R.append(bool(c)); print(('OK   ' if c else 'FEJL ')+n+('' if c else '  → '+str(i)[:300]))
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    ctx=await b.new_context(accept_downloads=True, viewport={'width':1400,'height':900}, bypass_csp=True)
    pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.route('https://**', lambda r: r.abort())
    await pg.goto(U); await pg.wait_for_timeout(1800)
    await pg.evaluate("DB.guideDone=true;try{closeModal()}catch(e){};cls().name='Hemmelig klasse';cls().students=['Zorbadia','Quintavius','Bo'];save();renderAll()")
    await pg.wait_for_timeout(600)
    # 1. kryptering i siden
    r=await pg.evaluate("""async()=>{const p=await backupText(); const a=await encryptBackup(p,'1234'); const b=await encryptBackup(p,'1234');
      const A=JSON.parse(a),B=JSON.parse(b); const back=await decryptBackup(A,'1234');
      return {enc:A.enc,kdf:A.kdf,iter:A.iter,v:A.klassehjaelper,diffSalt:A.salt!==B.salt,diffIv:A.iv!==B.iv,diffCt:A.ct!==B.ct,
        leak:/Zorbadia|Quintavius|Hemmelig/.test(a), same:back===p, keys:Object.keys(A).sort().join(',')}}""")
    ok('AES-256-GCM + PBKDF2-SHA256, 600.000 runder', r['enc']=='AES-256-GCM' and r['kdf']=='PBKDF2-SHA256' and r['iter']==600000 and r['v']==3, r)
    ok('nyt salt, ny IV og ny krypteret tekst hver gang', r['diffSalt'] and r['diffIv'] and r['diffCt'], r)
    ok('ingen elevnavne eller klassenavn i den krypterede fil', not r['leak'], r)
    ok('dekryptering giver præcis samme kopi', r['same'], r)
    ok('kuverten har kun tekniske felter', r['keys']=='app,ct,enc,iter,kdf,klassehjaelper,salt,savedAt,schemaVersion,iv'.split(',') and False or set(r['keys'].split(','))=={'app','ct','enc','iter','kdf','klassehjaelper','salt','savedAt','schemaVersion','iv'}, r['keys'])
    r=await pg.evaluate("async()=>{try{await encryptBackup('x','123');return 'ok'}catch(e){return e.message}}")
    ok('kode under 4 tegn afvises', 'mindst 4' in r, r)
    # 2. download med kode via knappen
    async def open_save():
      await pg.evaluate("document.getElementById('mFile').open=true; document.querySelector('#mFile details.adv').open=true")
      await pg.click('#btnSave'); await pg.wait_for_selector('#encC1')
    await open_save()
    await pg.fill('#encC1','12'); await pg.fill('#encC2','12'); await pg.click('[data-x="1"]')
    ok('for kort kode giver besked i dialogen', 'mindst 4' in await pg.inner_text('#encMsg'))
    await pg.fill('#encC1','1234'); await pg.fill('#encC2','1243'); await pg.click('[data-x="1"]')
    ok('forskellige koder giver besked', 'ikke ens' in await pg.inner_text('#encMsg'))
    await pg.fill('#encC2','1234')
    async with pg.expect_download() as dl: await pg.click('[data-x="1"]')
    d=await dl.value; enc_txt=open(await d.path(),encoding='utf-8').read()
    ok('filnavnet siger "med kode"', '(med kode)' in d.suggested_filename, d.suggested_filename)
    E=json.loads(enc_txt)
    ok('downloadet fil er krypteret og uden navne', E.get('klassehjaelper')==3 and 'Zorbadia' not in enc_txt, enc_txt[:200])
    # uden kode
    await open_save()
    async with pg.expect_download() as dl: await pg.click('[data-x="plain"]')
    d=await dl.value; plain_txt=open(await d.path(),encoding='utf-8').read()
    ok('"Uden kode" giver en almindelig kopi som før', json.loads(plain_txt).get('klassehjaelper')==2 and 'Zorbadia' in plain_txt)
    # annullér
    await pg.evaluate("DB.lastBackup='2000-01-01'")
    await open_save(); await pg.click('[data-x="0"]'); await pg.wait_for_timeout(300)
    ok('Annullér downloader intet', await pg.evaluate("DB.lastBackup")=='2000-01-01')
    # 3. indlæs krypteret kopi
    await pg.evaluate("window.confirmBox=async()=>true")
    async def restore(txt):
      return await pg.evaluate("t=>{window.__rp=backupRestore(new File([t],'kopi.json'));return 1}", txt)
    async def state(): return await pg.evaluate("[cls().name, cls().students.join(',')]")
    await pg.evaluate("cls().name='Nu';cls().students=['Cille'];save()")
    await restore(enc_txt); await pg.wait_for_selector('#encOpen')
    await pg.fill('#encOpen','9999'); await pg.click('[data-x="1"]')
    await pg.wait_for_function("document.getElementById('encMsg') && /Forkert/.test(document.getElementById('encMsg').innerText)", timeout=15000)
    ok('forkert kode: spørger igen, intet ændret', await state()==['Nu','Cille'])
    await pg.click('[data-x="0"]'); await pg.wait_for_timeout(400)
    ok('annullér ved koden: intet ændret', await state()==['Nu','Cille'])
    await restore(enc_txt); await pg.wait_for_selector('#encOpen')
    await pg.fill('#encOpen','1234'); await pg.click('[data-x="1"]')
    await pg.evaluate("window.__rp"); await pg.wait_for_timeout(500)
    ok('rigtig kode: kopien indlæses', await state()==['Hemmelig klasse','Zorbadia,Quintavius,Bo'], await state())
    ok('Fortryd indlæsningen virker også her', not await pg.evaluate("document.getElementById('btnUndoRestore').hidden"))
    await pg.evaluate("undoRestore()"); await pg.wait_for_timeout(700)
    ok('fortryd giver de gamle data', await state()==['Nu','Cille'], await state())
    # ændret fil
    T=dict(E); ct=bytearray(__import__('base64').b64decode(T['ct'])); ct[5]^=1; T['ct']=__import__('base64').b64encode(bytes(ct)).decode()
    await restore(json.dumps(T)); await pg.wait_for_selector('#encOpen')
    await pg.fill('#encOpen','1234'); await pg.click('[data-x="1"]')
    await pg.wait_for_function("document.getElementById('encMsg') && /Forkert/.test(document.getElementById('encMsg').innerText)", timeout=15000)
    await pg.click('[data-x="0"]'); await pg.wait_for_timeout(300)
    ok('en ændret fil kan ikke åbnes (GCM), intet ændret', await state()==['Nu','Cille'])
    # ødelagt kuvert
    for name,mod in [('urimelig iter',{'iter':5}),('ukendt algoritme',{'enc':'ROT13'}),('ødelagt salt',{'salt':'!!'})]:
      T=dict(E); T.update(mod); await restore(json.dumps(T))
      try: await pg.wait_for_selector('#encOpen',timeout=3000); await pg.fill('#encOpen','1234'); await pg.click('[data-x="1"]')
      except Exception: pass
      await pg.evaluate("window.__rp"); await pg.wait_for_timeout(300)
      ok(f'afvist pænt: {name}', await state()==['Nu','Cille'] and 'kunne ikke' in (await pg.inner_text('#toast')).lower(), await pg.inner_text('#toast'))
    # gammel ukrypteret kopi: ingen kode
    P=json.loads(plain_txt); P['kh']['classes'][0]['name']='Gammel kopi'
    await restore(json.dumps(P)); await pg.evaluate("window.__rp"); await pg.wait_for_timeout(500)
    ok('ukrypteret kopi indlæses uden kode som før', (await state())[0]=='Gammel kopi' and not await pg.query_selector('#encOpen'))
    # Pladser med i den krypterede kopi
    r=await pg.evaluate("async()=>{const p=await backupText(); const e=await encryptBackup(p,'abcd'); const t=await decryptBackup(JSON.parse(e),'abcd'); const d=JSON.parse(t); return !!d.pp && JSON.parse(d.pp).classes.length>0}")
    ok('Pladser er med i den krypterede kopi', r)
    # datafil: krypteret kopi bliver ikke til datafil
    ok('krypteret kopi genkendes (fileIsEncrypted)', await pg.evaluate("t=>fileIsEncrypted(t)", enc_txt) and not await pg.evaluate("t=>fileIsEncrypted(t)", plain_txt))
    # 4. ekstra rensning før Object.assign
    r=await pg.evaluate("""()=>{const c=JSON.parse('{"name":"x","students":["A"],"groups":{"__proto__":{"evil":1}},"pairs":{"__proto__":{"evil":1}}}');
      normalizeClass(c); const sav=DB.dash; DB.dash=JSON.parse('{"__proto__":{"evil":1}}'); dashCfg(); const d=DB.dash; DB.dash=sav; dashCfg();
      return [Object.getPrototypeOf(c.groups)===Object.prototype, c.groups.evil, Object.getPrototypeOf(c.pairs)===Object.prototype, c.pairs.evil, Object.getPrototypeOf(d)===Object.prototype, d.evil, ({}).evil]}""")
    ok('"__proto__" i grupper/makkere/I timen sætter ingen prototype', r==[True,None,True,None,True,None,None], r)
    ok('ingen JS-fejl', not errs, errs)
    print(f"RESULTAT {sum(R)} / {len(R)}"); await b.close()
asyncio.run(main())
