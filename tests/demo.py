"""Картинки для README: пример плаката и баннер SkyrimVPN. python build.py && python tests/demo.py"""
import base64, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import krug
from playwright.sync_api import sync_playwright

ROOT = krug.ROOT
url = krug.serve()
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome")
    pg = br.new_page(viewport={"width": 1200, "height": 300})
    pg.goto(url); pg.wait_for_selector("h1")
    data = pg.evaluate("""async () => {
      const {drawPoster} = await import('./poster.js'); const {random} = await import('./face.js');
      let seed = 41; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const items = ['Аня', 'Лёха', 'Мама', 'Катя из 214', 'Денис', 'Староста', 'Паша'].map((from) => ({from, face: random(rnd)}));
      return (await drawPoster(items, {name: 'Саша'})).toDataURL('image/png').split(',')[1];
    }""")
    (ROOT / "docs/plakat.png").write_bytes(base64.b64decode(data))
    logo = base64.b64encode((ROOT / "static/vpn.png").read_bytes()).decode()
    pg.set_viewport_size({"width": 1200, "height": 220})
    pg.set_content(f"""<meta charset=utf8><body style="margin:0;width:1200px;height:220px;background:#17130f;color:#fff;font-family:Arial,sans-serif;display:flex;align-items:center;gap:40px;padding:0 56px;box-sizing:border-box">
      <img src="data:image/png;base64,{logo}" style="height:150px"><div style="flex:1"><div style="font-size:22px;color:#d9d2c6">Реклама</div>
      <div style="font-size:64px;font-weight:900">SkyrimVPN</div><div style="font-size:32px">3 дня бесплатно в Telegram</div></div>
      <div style="background:#ffd21f;color:#17130f;font-size:36px;font-weight:700;padding:28px 40px">Попробовать</div>""")
    pg.screenshot(path=ROOT / "docs/vpn.png")
