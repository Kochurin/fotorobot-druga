"""Сборка сайта в dist/. Без зависимостей: python build.py [--api URL] [--out DIR]

dist/         обычная версия (реклама включается ключом "ad" в sait.json)
dist/chisto/  та же версия всегда без рекламы, для площадок, где она запрещена
"""
import argparse, hashlib, json, re, shutil
from pathlib import Path

ROOT = Path(__file__).parent


def make(out: Path, base: str, api: str, ad: bool):
    out.mkdir(parents=True, exist_ok=True)
    src = ROOT / "src"
    cfg = {"base": base, "short": re.sub(r"^https?://|/$", "", base), "api": api, "ad": ad}
    js = {p.name: p.read_text("utf-8") for p in sorted(src.glob("*.js"))}
    js["config.js"] = f"export const CFG = {json.dumps(cfg)};\n"
    css = (src / "style.css").read_text("utf-8")
    v = hashlib.sha256("".join(js[k] for k in sorted(js)).encode() + css.encode()).hexdigest()[:8]
    # Метка версии в адресах: после обновления старые и новые модули не смешаются в кеше.
    for name, text in js.items():
        (out / name).write_text(re.sub(r"(from '\./[\w.]+\.js)'", rf"\1?v={v}'", text), "utf-8", newline="\n")
    (out / "style.css").write_text(css, "utf-8", newline="\n")
    html = (src / "index.html").read_text("utf-8").replace("%API%", api).replace("%BASE%", base)
    html = html.replace('"style.css"', f'"style.css?v={v}"').replace('"app.js"', f'"app.js?v={v}"')
    (out / "index.html").write_text(html, "utf-8", newline="\n")
    shutil.copytree(src / "fonts", out / "fonts", dirs_exist_ok=True)
    for f in (ROOT / "static").glob("*"):
        shutil.copy(f, out / f.name)


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--api"); a.add_argument("--out", default=str(ROOT / "dist"))
    a = a.parse_args()
    c = json.loads((ROOT / "sait.json").read_text("utf-8"))
    out, api = Path(a.out), (a.api if a.api is not None else c["api"])
    if out.exists():
        shutil.rmtree(out)
    make(out, c["base"], api, c["ad"])
    make(out / "chisto", c["base"] + "chisto/", api, False)
    print("Готово:", out)
