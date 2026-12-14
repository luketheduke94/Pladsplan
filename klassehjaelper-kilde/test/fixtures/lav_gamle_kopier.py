# Laver sikkerhedskopier fra tidligere udgivne versioner (fra git-historikken) med eksempelklassens opdigtede navne.
# Bruges af tfixtures: alle gamle kopier skal kunne åbnes i den nyeste version.
import asyncio, subprocess, os, json, sys
from playwright.async_api import async_playwright
HER = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.abspath(os.path.join(HER, "..", "..", ".."))
CHROME = os.environ.get("CHROME", "/usr/bin/google-chrome")
VERS = {"2.17": "005b8b7", "2.20": "feaac7b", "2.26": "ce836bb", "2.30": "9b99b73", "2.38": "30795cf", "2.44": "db6f6c9", "2.49": "59f4658"}
SETUP = """()=>{try{DB.guideDone=true; if(typeof closeModal==='function') closeModal()}catch(e){}
  const c=cls(); const S=c.students;
  try{ if(typeof makeGroups==='function'&&typeof groupSizes==='function') c.groups.sets=makeGroups(S,groupSizes(S.length,'size',4),c.groups.hist||{}) }catch(e){}
  try{ const d=day(); d.absent=[S[0]]; d.program=[{t:'Opstart',min:5,done:false},{t:'Gruppearbejde',min:20,done:false}] }catch(e){}
  try{ save() }catch(e){}
  return typeof backupText==='function' ? backupText() : null }"""
async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
    for v, c in VERS.items():
      html = subprocess.run(["git", "show", f"{c}:klassehjaelper/klassehjaelper.html"], cwd=REPO, capture_output=True).stdout
      f = f"/tmp/kh_old_{v}.html"; open(f, "wb").write(html)
      ctx = await b.new_context(); pg = await ctx.new_page(); await ctx.route("https://**", lambda r: r.abort())
      await pg.goto("file://" + f); await pg.wait_for_timeout(2500)
      t = await pg.evaluate(SETUP)
      if t is None: print(v, "ingen backupText"); await ctx.close(); continue
      t = await t if hasattr(t, "__await__") else t
      open(os.path.join(HER, f"kopi_{v}.json"), "w", encoding="utf-8").write(t if isinstance(t, str) else json.dumps(t))
      print(v, len(t), "tegn"); await ctx.close()
    await b.close()
asyncio.run(main())
