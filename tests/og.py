from pathlib import Path
from playwright.sync_api import sync_playwright
R = Path(__file__).parent.parent
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome")
    for name, w, h in (("og", 1200, 630), ("icon", 180, 180)):
        pg = b.new_page(viewport={"width": w, "height": h}); pg.goto((R / f".tmp/{name}.html").as_uri()); pg.wait_for_timeout(300)
        pg.screenshot(path=R / f"static/{name}.png")
