import os
from pathlib import Path

ROOT = Path(__file__).parent


def load(env_file=ROOT / ".env", environ=os.environ):
    values = {}
    if env_file.exists():
        for line in env_file.read_text("utf-8-sig").splitlines():
            key, sep, value = line.partition("=")
            if sep and not key.lstrip().startswith("#"):
                values[key.strip()] = value.strip().strip("\"'")
    values.update({k: environ[k] for k in ("BOT_TOKEN", "WEBAPP_URL", "API_HOST", "API_PORT", "DB_PATH", "MAIN_APP", "AD", "API") if k in environ})
    return {
        "token": values.get("BOT_TOKEN", ""),
        "webapp": values.get("WEBAPP_URL", "https://kochurin.github.io/fotorobot-druga/"),
        "host": values.get("API_HOST", "127.0.0.1"),
        "port": int(values.get("API_PORT", "8089")),
        "db": values.get("DB_PATH", str(ROOT / "fotorobot.db")),
        "main_app": values.get("MAIN_APP", "0") == "1",
        "ad": values.get("AD", "1") == "1",
        # 1: есть сервер с HTTPS и сайт собран с "api": бот сам доставляет ответы
        "server": values.get("API", "0") == "1",
    }
