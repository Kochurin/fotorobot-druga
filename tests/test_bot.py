import asyncio, hashlib, hmac, json, os, shutil, subprocess, sys, time
from pathlib import Path
from urllib.parse import urlencode

import pytest
from aiohttp.test_utils import TestClient, TestServer

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT))

from bot import config, core, main  # noqa: E402
from bot.api import make_app  # noqa: E402

TOKEN = "1:test-token-not-real"
SITE = "https://kochurin.github.io/fotorobot-druga/"


def init_data(user_id=1, name="Аня", age=0, token=TOKEN):
    fields = {"auth_date": str(int(time.time()) - age), "query_id": "q", "signature": "c2ln",
              "user": json.dumps({"id": user_id, "first_name": name}, ensure_ascii=False)}
    key = hmac.new(b"WebAppData", token.encode(), hashlib.sha256).digest()
    check = "\n".join(f"{k}={fields[k]}" for k in sorted(fields))
    return urlencode({**fields, "hash": hmac.new(key, check.encode(), hashlib.sha256).hexdigest()})


@pytest.fixture(scope="module")
def js():
    script = """
      import {CATS, MARKS, SKINS, HAIRS} from './src/parts.js';
      import {random, pack} from './src/face.js';
      console.log(JSON.stringify({counts: CATS.map(c => c.list.length), marks: MARKS.length, skins: SKINS.length,
        hairs: HAIRS.length, faces: Array.from({length: 400}, () => pack(random()))}));
    """
    out = subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT, capture_output=True, check=True)
    return json.loads(out.stdout)


def test_counts_and_faces_match_js(js):
    assert tuple(js["counts"]) == core.PART_COUNTS
    assert (js["marks"], js["skins"], js["hairs"]) == (core.MARKS, core.SKINS, core.HAIRS)
    assert all(core.valid_face(f) for f in js["faces"])
    code = js["faces"][0]
    for bad in ("", code[:-1], code + "a", code.upper(), "b" * 39, None, 5):
        assert not core.valid_face(bad)
    assert not any(core.valid_face(code[:i] + ("c" if code[i] == "b" else "b") + code[i + 1:]) for i in range(38))


def test_init_data():
    assert core.check_init_data(init_data(7, "Оля"), TOKEN) == {"id": 7, "name": "Оля"}
    good = init_data(7)
    for bad in ("", good.replace("7", "8", 1) + "0", init_data(token="2:other"), init_data(age=90000),
                good + "&user=%7B%22id%22%3A9%7D", good.split("&hash=")[0], good.split("&hash=")[0] + "&hash=ы"):
        with pytest.raises(core.Refused):
            core.check_init_data(bad, TOKEN)
    with pytest.raises(core.Refused):
        core.check_init_data(good, "")


def test_names():
    assert core.clean_name("<b>Вася</b> t.me/x") == "bВася/b"
    assert core.clean_name("Глеба") == "Глеба"
    assert core.clean_name("заебал") == ""
    assert len(core.clean_name("я" * 50)) == 20


def test_store(js):
    f = js["faces"]
    s = core.Store()
    rid = s.request(1, "Вася")["rid"]
    assert s.request(1, "Василий") == {"list": [], "rid": rid, "name": "Василий"}
    assert s.answer(rid, 2, "Аня", f[0]) == (1, True)
    assert s.answer(rid, 2, "Аня", f[0]) == (1, False)
    s.answer(rid, 2, "Аня", f[1]); s.answer(rid, 2, "Аня", f[2])
    with pytest.raises(core.Refused, match="rate"):
        s.answer(rid, 2, "Аня", f[3])
    with pytest.raises(core.Refused, match="self"):
        s.answer(rid, 1, "Вася", f[0])
    with pytest.raises(core.Refused, match="face"):
        s.answer(rid, 3, "x", "a" * 39)
    s.answer(rid, 3, "Лёха", f[4])
    mine = s.mine(1)["list"]
    assert [v["from"] for v in mine] == ["Аня"] * 3 + ["Лёха"]
    assert not s.delete(3, mine[0]["id"]), "чужое удалить нельзя"
    assert s.delete(1, mine[0]["id"], block=True)
    assert [v["from"] for v in s.mine(1)["list"]] == ["Лёха"]
    with pytest.raises(core.Refused, match="gone"):
        s.answer(rid, 2, "Аня", f[5])
    s.wipe(2)  # удаление своих данных не снимает чужую блокировку
    with pytest.raises(core.Refused, match="gone"):
        s.answer(rid, 2, "Аня", f[5])
    new = s.rotate(1)["rid"]
    assert new != rid
    with pytest.raises(core.Refused, match="gone"):
        s.answer(rid, 4, "x", f[0])
    s.wipe(3)
    assert s.mine(1)["list"] == []
    s.wipe(1)
    assert s.mine(1) == {"list": []}
    assert s.db.execute("SELECT COUNT(*) FROM owners").fetchone()[0] == 0


def test_limiter():
    now = [0.0]
    lim = core.Limiter(clock=lambda: now[0])
    for _ in range(3):
        lim.check("a", 3, 60)
    with pytest.raises(core.Refused):
        lim.check("a", 3, 60)
    now[0] = 61
    lim.check("a", 3, 60)


def test_api(js):
    sent = []

    async def notify(owner, name):
        sent.append((owner, name))

    async def scenario():
        app = make_app(core.Store(), TOKEN, SITE, lambda rid: f"https://t.me/b?start={rid}", notify)
        async with TestClient(TestServer(app)) as c:
            async def call(path, user=None, body=None, name="Аня"):
                head = {"Authorization": "tma " + init_data(user, name)} if user else {}
                r = await c.request("POST" if body is not None else "GET", path, headers=head, json=body)
                return r.status, await r.json(), r.headers

            assert (await call("/my"))[0] == 401
            status, data, head = await call("/request", 1, {"name": "Вася"})
            assert status == 200 and data["link"] == f"https://t.me/b?start={data['rid']}"
            assert head["Access-Control-Allow-Origin"] == "https://kochurin.github.io"
            rid = data["rid"]
            assert (await call(f"/request/{rid}", 2))[1] == {"name": "Вася"}
            assert (await call("/answer", 2, {"rid": rid, "face": js["faces"][0]}))[0] == 200
            assert (await call("/answer", 2, {"rid": rid, "face": js["faces"][0]}))[0] == 200
            assert sent == [(1, "Аня")], "повтор не присылает второе уведомление"
            version = (await call("/my", 1))[1]["list"][0]
            assert version["from"] == "Аня" and "sender" not in version
            assert (await call("/my", 2))[1] == {"list": []}
            assert (await call("/delete", 1, {"id": "1; DROP"}))[0] == 400
            assert (await call("/answer", 2, [1]))[0] == 400
            assert (await call("/block", 1, {"id": version["id"]}))[0] == 200
            assert (await call("/answer", 2, {"rid": rid, "face": js["faces"][1]}))[1] == {"error": "gone"}
            statuses = [(await call("/answer", 3, {"rid": rid, "face": f}))[0] for f in js["faces"][:7]]
            assert statuses.count(429) >= 2
            assert (await call("/wipe", 1, {}))[0] == 200
            assert (await call("/my", 1))[1] == {"list": []}
            r = await c.options("/answer")
            assert r.status == 204 and "Authorization" in r.headers["Access-Control-Allow-Headers"]
            big = await c.post("/answer", headers={"Authorization": "tma " + init_data(5)}, data=b"x" * 10000)
            assert big.status == 413

    asyncio.run(scenario())


def test_menu_and_links():
    cfg = {"webapp": SITE, "ad": True, "main_app": False, "server": True}
    rows = main.menu(cfg).inline_keyboard
    assert rows[0][0].web_app.url == SITE and rows[-1][0].url == main.AD_URL
    assert main.menu({**cfg, "ad": False}).inline_keyboard[-1][0].callback_data == "link"
    plain = main.menu({**cfg, "server": False}).inline_keyboard
    assert len(plain) == 2 and plain[0][0].web_app.url == SITE and plain[1][0].url == main.AD_URL
    assert len(main.SHORT) <= 120 and len(main.DESCRIPTION + main.AD_TEXT) <= 512
    assert not config.load(Path("нет"), {})["server"] and config.load(Path("нет"), {"API": "1"})["server"]
    assert main.request_link(cfg, "bot", "abc") == "https://t.me/bot?start=abc"
    assert main.request_link({**cfg, "main_app": True}, "bot", "abc") == "https://t.me/bot?startapp=abc"
    assert main.add_query(SITE + "?a=1", "z", "q") == SITE + "?a=1&z=q"


def test_no_token_no_start(tmp_path):
    assert config.load(tmp_path / "none", {})["token"] == ""
    env = {k: v for k, v in os.environ.items() if k != "BOT_TOKEN"}
    env["PYTHONIOENCODING"] = "utf-8"
    # Копия без .env: настоящий токен на этом компьютере тест не должен трогать
    shutil.copytree(ROOT / "bot", tmp_path / "bot", ignore=shutil.ignore_patterns(".env", "*.db", "*.log", "__pycache__"))
    r = subprocess.run([sys.executable, "bot/main.py"], cwd=tmp_path, env=env, capture_output=True, timeout=60)
    assert r.returncode == 1 and "BOT_TOKEN" in r.stderr.decode("utf-8")
