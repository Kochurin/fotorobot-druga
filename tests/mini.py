"""Круг внутри Mini App без токена и без Telegram: настоящие сайт и API, скрипт Telegram подменён."""
import asyncio, functools, http.server, sys, threading
from pathlib import Path

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT)); sys.path.insert(0, str(ROOT / "tests"))
from aiohttp import web
from playwright.sync_api import sync_playwright
from urllib.parse import quote
from bot.api import make_app
from bot.core import Store
from test_bot import TOKEN, init_data
import build

STUB = """window.Telegram={WebApp:{initData:decodeURIComponent(location.hash.match(/tgWebAppData=([^&]*)/)[1]),initDataUnsafe:{},
ready(){},expand(){},setHeaderColor(){},setBackgroundColor(){},isVersionAtLeast(){return false},openTelegramLink(){},BackButton:{show(){},hide(){},onClick(){}}}};"""

sent = []
out = ROOT / ".tmp" / "mini"


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


site = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(out)))
url = f"http://127.0.0.1:{site.server_port}/"


async def notify(owner, name):
    sent.append((owner, name))


loop = asyncio.new_event_loop()
runner = web.AppRunner(make_app(Store(), TOKEN, url, lambda r: f"https://t.me/test_bot?start={r}", notify))
loop.run_until_complete(runner.setup())
tcp = web.TCPSite(runner, "127.0.0.1", 0)
loop.run_until_complete(tcp.start())
api = f"http://127.0.0.1:{runner.addresses[0][1]}"
build.make(out, url, api, True)
threading.Thread(target=loop.run_forever, daemon=True).start()
threading.Thread(target=site.serve_forever, daemon=True).start()

errors = []
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome")

    def user(uid, name, query=""):
        ctx = br.new_context(viewport={"width": 375, "height": 667}, has_touch=True, is_mobile=True)
        ctx.set_default_timeout(8000)
        ctx.route("https://telegram.org/**", lambda r: r.fulfill(body=STUB, content_type="application/javascript"))
        pg = ctx.new_page()
        pg.on("console", lambda m: errors.append(m.text) if m.type == "error" and "404" not in m.text else None)
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.on("dialog", lambda d: d.accept())
        pg.goto(f"{url}{query}#tgWebAppData={quote(init_data(uid, name), safe='')}")
        return pg

    owner = user(1, "Вася")
    owner.get_by_label("Как тебя зовут друзья").fill("Вася")
    owner.get_by_role("button", name="Попросить друзей").click()
    owner.get_by_role("heading", name="Дело: Вася").wait_for()
    rid = owner.evaluate("JSON.parse(localStorage.getItem('fotorobot-druga:v1')).rid")

    friend = user(2, "Аня", f"?z={rid}")
    friend.get_by_role("heading", name="Вспомни лицо: Вася").wait_for()
    friend.get_by_role("button", name="Начать").click()
    friend.get_by_role("button", name="Случайно").click()
    friend.get_by_role("button", name="Готово").click()
    friend.get_by_role("button", name="Отправить портрет").click()
    friend.get_by_role("heading", name="Портрет доставлен").wait_for()
    assert sent == [(1, "Аня")]

    again = user(1, "Вася")
    again.get_by_role("heading", name="Версия: Аня").wait_for()
    again.wait_for_timeout(300); again.screenshot(path=ROOT / ".tmp" / "mini-versiya.png", full_page=True)
    again.get_by_role("button", name="Удалить и заблокировать отправителя").click()
    again.get_by_role("heading", name="Дело: Вася").wait_for()
    assert again.locator(".card").count() == 0

    blocked = user(2, "Аня", f"?z={rid}")
    blocked.get_by_text("Эта просьба уже закрыта").wait_for()

    again.get_by_role("button", name="Удалить всё").click()
    again.get_by_role("heading", name="Твоё лицо помнят без фото?").wait_for()
    gone = user(3, "Ия", f"?z={rid}")
    gone.get_by_text("Эта просьба уже закрыта").wait_for()

    # Ожидаемые отказы API браузер тоже пишет в консоль
    errors = [e for e in errors if "Failed to load resource" not in e]
    assert not errors, errors
print("mini ок")
