"""Живой круг из двух чистых профилей: просьба, портрет, ответ, плакат.

python tests/krug.py                       собранный dist на локальном порту
python tests/krug.py https://.../          живой адрес
Снимки экранов и плакат кладутся в .tmp/
"""
import functools, http.server, re, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).parent.parent
OUT = ROOT / ".tmp"


def serve():
    class H(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    class S(http.server.ThreadingHTTPServer):
        request_queue_size = 128  # три браузера сразу
    s = S(("127.0.0.1", 0), functools.partial(H, directory=str(ROOT / "dist")))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{s.server_port}/"


def profile(br, size, errors):
    ctx = br.new_context(viewport={"width": size[0], "height": size[1]}, has_touch=size[0] < 500, is_mobile=size[0] < 500,
                         accept_downloads=True, device_scale_factor=2 if size[0] < 500 else 1)
    # Вместо буфера обмена ловим текст: так видно, что именно человек вставит в чат.
    ctx.add_init_script("Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.__clip=t}}});Object.defineProperty(navigator,'share',{value:undefined});")
    ctx.set_default_timeout(6000)
    pg = ctx.new_page()
    pg.on("console", lambda m: errors.append(m.text) if m.type in ("error", "warning") else None)
    pg.on("pageerror", lambda e: errors.append(str(e)))
    return pg


def no_side_scroll(pg, where):
    w = pg.evaluate("[document.documentElement.scrollWidth, innerWidth]")
    assert w[0] <= w[1], (where, w)


def clip(pg):
    t = pg.evaluate("window.__clip")
    return re.search(r"https?://\S+", t)[0]


def run(br, url, size, tag):
    errors = []
    shot = lambda pg, n, **k: pg.screenshot(path=OUT / f"{tag}-{n}.png", **k)
    vasya, anya = profile(br, size, errors), profile(br, size, errors)
    vasya.goto(url); vasya.wait_for_selector("h1")
    shot(vasya, "1-glavnaya")
    box = vasya.get_by_role("button", name="Попросить друзей").bounding_box()
    assert box["y"] + box["height"] <= size[1], ("главная кнопка ниже первого экрана", box)
    ad = vasya.locator('.vpn').first.bounding_box(); assert ad['y'] >= 0 and ad['y'] + ad['height'] <= size[1], ad
    vasya.wait_for_timeout(400); shot(vasya, "1-glavnaya"); no_side_scroll(vasya, "главная")
    vasya.get_by_label("Как тебя зовут друзья").fill("Вася <b>")
    vasya.get_by_role("button", name="Попросить друзей").click()
    vasya.get_by_role("button", name="Скопировать", exact=False).first.click()
    ask = clip(vasya); shot(vasya, "2-papka"); no_side_scroll(vasya, "папка")

    anya.goto(ask); anya.get_by_role("heading", name="Вспомни лицо: Вася b").wait_for()
    b = anya.get_by_role("button", name="Начать").bounding_box(); assert b["y"] + b["height"] <= size[1], b
    anya.wait_for_timeout(300); shot(anya, "3-prosba")
    anya.get_by_role("button", name="Начать").click()
    anya.wait_for_timeout(300); shot(anya, "4-sborka"); assert anya.locator('.vpn').count() == 0
    for tab, part in (("Лицо", "Груша"), ("Причёска", "Кок"), ("Глаза", "Подмигивает"), ("Брови", "Густые"), ("Нос", "Капля"), ("Рот", "Хохочет"), ("Очки", "Монокль"), ("Приметы", "Веснушки")):
        anya.get_by_role("tab", name=tab, exact=True).click()
        anya.get_by_role("button", name=part, exact=True).click()
    anya.get_by_role("tab", name="Причёска").click()
    anya.get_by_role("button", name="Рыжие").click()
    anya.get_by_role("button", name="Крупнее").click(); anya.get_by_role("button", name="Выше").click()
    anya.wait_for_timeout(400); shot(anya, "5-sborka"); no_side_scroll(anya, "сборка")
    anya.get_by_role("button", name="Готово").click()
    anya.get_by_label("Подпись, если хочешь").fill("Аня")
    anya.wait_for_timeout(350); shot(anya, "6-otpravka", full_page=True)
    anya.get_by_role("button", name="Скопировать", exact=False).first.click()
    reply = clip(anya); assert len(reply) < 260, len(reply)

    vasya.goto("about:blank"); vasya.goto(reply)
    vasya.get_by_role("heading", name="Версия: Аня").wait_for(); vasya.wait_for_timeout(350); shot(vasya, "7-otvet")
    vasya.get_by_role("button", name="Взять в плакат").click()
    # Ещё ответы: вставка нескольких сообщений разом, плюс автопортрет
    links = []
    for i in range(6):
        anya.goto("about:blank"); anya.goto(ask); anya.get_by_role("button", name="Начать").click()
        anya.get_by_role("button", name="Случайно").click(); anya.get_by_role("button", name="Готово").click()
        anya.get_by_label("Подпись, если хочешь").fill(["Лёха", "Мама", "Катя из 214", "Денис", "", "Староста"][i])
        anya.get_by_role("button", name="Скопировать", exact=False).first.click(); links.append(anya.evaluate("window.__clip"))
    vasya.get_by_label("Получить ответ").fill(" ".join(links))
    for i in range(6):
        vasya.get_by_role("button", name="Взять в плакат").click()
    vasya.get_by_role("heading", name="Дело: Вася b").wait_for(); vasya.wait_for_timeout(200)
    shot(vasya, "8-papka", full_page=True); no_side_scroll(vasya, "папка с версиями")
    vasya.reload(); vasya.get_by_role("button", name="Собрать плакат: 7 версий").click()
    vasya.wait_for_selector("img[src^='blob:']"); vasya.wait_for_timeout(300)
    assert vasya.locator('.vpn.big').count() == 1
    shot(vasya, "9-plakat", full_page=True); no_side_scroll(vasya, "плакат")
    with vasya.expect_download() as d: vasya.get_by_role("button", name="Скачать плакат").click()
    d.value.save_as(OUT / f"{tag}-poster.png")
    assert (OUT / f"{tag}-poster.png").read_bytes()[16:24] == (1080).to_bytes(4, "big") + (1350).to_bytes(4, "big")

    # Чужой человек по ссылке-ответу портрет сразу не видит
    lena = profile(br, size, errors); lena.goto(reply)
    lena.get_by_role("heading", name="Портрет ждёт: Вася b").wait_for(); assert lena.locator(".portrait").count() == 0
    # Испорченная ссылка
    lena.goto("about:blank"); lena.goto(reply[:-60]); lena.get_by_text("Ссылка обрезана").wait_for()
    # Удаление и смена ссылки
    vasya.on("dialog", lambda x: x.accept())
    vasya.get_by_role("button", name="Назад в папку").click(); vasya.get_by_role("button", name="Сменить ссылку").click()
    vasya.goto("about:blank"); vasya.goto(reply); vasya.get_by_role("heading", name="Портрет ждёт: Вася b").wait_for()
    vasya.goto("about:blank"); vasya.goto(url); vasya.get_by_role("button", name="Удалить всё").click()
    vasya.get_by_role("heading", name="Твоё лицо помнят без фото?").wait_for()
    assert vasya.evaluate("Object.keys(localStorage).length") == 0
    assert not errors, errors
    print(tag, "ок:", ask, len(reply), "знаков в ответе")


def timer(br, url):
    errors = []; pg = profile(br, (375, 667), errors); pg.goto(url)
    pg.get_by_role("button", name="Сначала автопортрет").click()
    pg.wait_for_timeout(38500); assert pg.locator(".hot").count() == 1
    pg.get_by_role("heading", name="Так видишь себя ты").wait_for(timeout=4000); assert not errors, errors
    print("таймер ок")


PARTS = {"tel": lambda b, u: run(b, u, (375, 667), "tel"), "pc": lambda b, u: run(b, u, (1366, 768), "pc"), "timer": timer}


def part(name, url):
    with sync_playwright() as p:
        br = p.chromium.launch(channel="chrome")
        PARTS[name](br, url)


if __name__ == "__main__":
    from concurrent.futures import ProcessPoolExecutor, as_completed
    OUT.mkdir(exist_ok=True)
    url = next((a for a in sys.argv[1:] if a.startswith("http")), None) or serve()
    # Три независимые части идут одновременно, каждая в своём браузере.
    with ProcessPoolExecutor(3) as ex:
        jobs = [ex.submit(part, n, url) for n in PARTS]
        for j in as_completed(jobs):
            if j.exception():  # падаем сразу, не дожидаясь остальных
                print(j.exception())
                for w in list(ex._processes.values()): w.terminate()
                sys.exit(1)
