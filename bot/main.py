"""Бот «Фоторобот друга»: открывает Mini App и доставляет ответы владельцу.

python bot/main.py     нужен BOT_TOKEN в bot/.env (см. bot/.env.example)
"""
import asyncio, logging, sys
from urllib.parse import urlsplit, urlunsplit

from aiohttp import web
from aiogram import Bot, Dispatcher, F, Router
from aiogram.exceptions import TelegramAPIError
from aiogram.filters import Command, CommandObject, CommandStart
from aiogram.types import BotCommand, CallbackQuery, InlineKeyboardButton, InlineKeyboardMarkup, Message, WebAppInfo

try:
    from . import config
    from .api import make_app
    from .core import RID, Refused, Store, clean_name
except ImportError:
    import config
    from api import make_app
    from core import RID, Refused, Store, clean_name

AD_URL = "https://t.me/SkyrimVPN_bot?start=fotorobot_bot"
AD_TEXT = "\n\nРеклама: SkyrimVPN, 3 дня бесплатно в Telegram"
ABOUT = ("Друзья за 40 секунд собирают твоё лицо по памяти, без фото. "
         "Из версий получается плакат «Разыскивается».")
HELP = (ABOUT + "\n\nПолучи свою ссылку и отправь друзьям лично. Их портреты придут сюда, "
        "первым их увидишь ты и сам решишь, что попадёт в плакат. Обидный портрет можно удалить, "
        "а отправителя заблокировать.\n\n/link моя ссылка\n/delete удалить мои данные")


def add_query(url, key, value):
    p = urlsplit(url)
    query = f"{p.query}&{key}={value}" if p.query else f"{key}={value}"
    return urlunsplit((p.scheme, p.netloc, p.path, query, p.fragment))


def ad_row(cfg):
    return [[InlineKeyboardButton(text="SkyrimVPN: 3 дня бесплатно (реклама)", url=AD_URL)]] if cfg["ad"] else []


def menu(cfg, url=None, text="Открыть мою папку"):
    rows = [[InlineKeyboardButton(text=text, web_app=WebAppInfo(url=url or cfg["webapp"]))],
            [InlineKeyboardButton(text="Моя ссылка для друзей", callback_data="link")]]
    return InlineKeyboardMarkup(inline_keyboard=rows + ad_row(cfg))


def request_link(cfg, username, rid):
    return f"https://t.me/{username}?{'startapp' if cfg['main_app'] else 'start'}={rid}"


def make_router(cfg, store, username):
    router = Router()
    router.message.filter(F.chat.type == "private")
    ad = AD_TEXT if cfg["ad"] else ""

    def my_link(user):
        data = store.mine(user.id)
        if "rid" not in data:
            data = store.request(user.id, user.first_name)
        return request_link(cfg, username, data["rid"])

    def link_text(user):
        return f"Отправь это друзьям, лучше каждому лично:\n\nСобери моё лицо по памяти. Без фото, 40 секунд:\n{my_link(user)}"

    @router.message(CommandStart())
    async def start(message: Message, command: CommandObject):
        rid = command.args or ""
        if RID.fullmatch(rid):
            try:
                owner = store.owner_of(rid, message.from_user.id)
            except Refused as e:
                text = "Это твоя ссылка, отправь её другу." if e.code == "self" else "Эта просьба уже закрыта."
                return await message.answer(text + ad, reply_markup=menu(cfg))
            name = owner["name"] or "друг"
            return await message.answer(
                f"Вспомни лицо: {name}. Без фото, 40 секунд. {name} увидит портрет и твоё имя в Telegram.{ad}",
                reply_markup=menu(cfg, add_query(cfg["webapp"], "z", rid), "Собрать фоторобот"))
        await message.answer(ABOUT + ad, reply_markup=menu(cfg))

    @router.message(Command("help"))
    async def help_(message: Message):
        await message.answer(HELP + ad, reply_markup=menu(cfg))

    @router.message(Command("link"))
    async def link(message: Message):
        await message.answer(link_text(message.from_user), reply_markup=menu(cfg), disable_web_page_preview=True)

    @router.callback_query(F.data == "link")
    async def link_button(query: CallbackQuery):
        await query.answer()
        await query.bot.send_message(query.from_user.id, link_text(query.from_user), disable_web_page_preview=True)

    @router.message(Command("delete"))
    async def delete(message: Message):
        await message.answer(
            "Удалю твою ссылку, все присланные тебе портреты, отправленные тобой и твой список блокировок. "
            "Вернуть их не получится.",
            reply_markup=InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text="Да, удалить всё", callback_data="wipe")]]))

    @router.callback_query(F.data == "wipe")
    async def wipe(query: CallbackQuery):
        store.wipe(query.from_user.id)
        await query.answer("Удалено")
        await query.bot.send_message(query.from_user.id, "Твои данные удалены.")

    return router


def make_notify(cfg, bot):
    async def notify(owner, sender_name):
        who = clean_name(sender_name) or "Друг"
        text = f"{who} прислал новую версию твоего лица. Пока её видишь только ты."
        try:
            await bot.send_message(owner, text + (AD_TEXT if cfg["ad"] else ""),
                                   reply_markup=menu(cfg, text="Посмотреть"))
        except TelegramAPIError as e:  # владелец остановил бота: версия всё равно ждёт в папке
            logging.warning("уведомление не доставлено: %s", type(e).__name__)
    return notify


async def serve(cfg):
    store = Store(cfg["db"])
    bot = Bot(cfg["token"])
    me = await bot.get_me()
    dp = Dispatcher()
    dp.include_router(make_router(cfg, store, me.username))
    await bot.set_my_commands([BotCommand(command="start", description="Начать"),
                               BotCommand(command="link", description="Моя ссылка для друзей"),
                               BotCommand(command="help", description="Как это работает"),
                               BotCommand(command="delete", description="Удалить мои данные")])
    app = make_app(store, cfg["token"], cfg["webapp"], lambda rid: request_link(cfg, me.username, rid), make_notify(cfg, bot))
    runner = web.AppRunner(app)
    await runner.setup()
    await web.TCPSite(runner, cfg["host"], cfg["port"]).start()
    try:
        await dp.start_polling(bot)
    finally:
        await runner.cleanup()


def main():
    cfg = config.load()
    if not cfg["token"]:
        sys.exit("Нет BOT_TOKEN. Скопируй bot/.env.example в bot/.env и впиши токен от @BotFather.")
    logging.basicConfig(level=logging.INFO)
    asyncio.run(serve(cfg))


if __name__ == "__main__":
    main()
