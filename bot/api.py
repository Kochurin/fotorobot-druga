"""HTTP для Mini App. Каждый запрос подписан initData; чужие данные не отдаются."""
from urllib.parse import urlsplit

from aiohttp import web

try:
    from .core import Limiter, Refused, check_init_data
except ImportError:
    from core import Limiter, Refused, check_init_data


def make_app(store, token, webapp, link, notify, limiter=None):
    limiter = limiter or Limiter()
    u = urlsplit(webapp)
    origin = f"{u.scheme}://{u.netloc}"
    cors = {"Access-Control-Allow-Origin": origin, "Access-Control-Allow-Headers": "Authorization, Content-Type",
            "Access-Control-Allow-Methods": "GET, POST", "Vary": "Origin", "Cache-Control": "no-store"}

    @web.middleware
    async def guard(request, handler):
        if request.method == "OPTIONS":
            return web.Response(status=204, headers=cors)
        try:
            scheme, _, raw = request.headers.get("Authorization", "").partition(" ")
            user = check_init_data(raw if scheme == "tma" else "", token)
            limiter.check(("any", user["id"]), 60, 60)
            body = {}
            if request.method == "POST":
                try:
                    body = await request.json()
                    assert isinstance(body, dict)
                except (ValueError, AssertionError):
                    raise Refused("body") from None
            response = web.json_response(await handler(request, user, body))
        except Refused as e:
            response = web.json_response({"error": e.code}, status=e.status)
        response.headers.update(cors)
        return response

    def with_link(data):
        return {**data, "link": link(data["rid"])} if "rid" in data else data

    def number(body):
        v = body.get("id")
        if type(v) is not int or not 0 < v < 2**62:
            raise Refused("body")
        return v

    async def my(request, user, body):
        return with_link(store.mine(user["id"]))

    async def create(request, user, body):
        limiter.check(("new", user["id"]), 10, 3600)
        return with_link(store.request(user["id"], body.get("name") or user["name"]))

    async def who(request, user, body):
        return {"name": store.owner_of(request.match_info["rid"], user["id"])["name"]}

    async def answer(request, user, body):
        limiter.check(("answer", user["id"]), 5, 60)
        limiter.check(("answer-day", user["id"]), 40, 86400)
        rid, face = body.get("rid"), body.get("face")
        if not isinstance(rid, str) or not isinstance(face, str):
            raise Refused("body")
        owner, new = store.answer(rid, user["id"], user["name"], face)
        if new:
            await notify(owner, user["name"])
        return {"ok": True}

    async def rotate(request, user, body):
        limiter.check(("new", user["id"]), 10, 3600)
        return with_link(store.rotate(user["id"]))

    async def delete(request, user, body):
        store.delete(user["id"], number(body))
        return {"ok": True}

    async def block(request, user, body):
        store.delete(user["id"], number(body), block=True)
        return {"ok": True}

    async def wipe(request, user, body):
        store.wipe(user["id"])
        return {"ok": True}

    app = web.Application(middlewares=[guard], client_max_size=4096)
    app.router.add_get("/my", my)
    app.router.add_get("/request/{rid}", who)
    for path, handler in (("/request", create), ("/answer", answer), ("/rotate", rotate),
                          ("/delete", delete), ("/block", block), ("/wipe", wipe)):
        app.router.add_post(path, handler)
    app.router.add_route("OPTIONS", "/{tail:.*}", my)
    return app
