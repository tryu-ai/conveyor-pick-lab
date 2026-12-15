"""Build a bilingual interactive study. No network, frameworks or model weights required."""

import argparse
import json
import re
from base64 import b64encode, encodebytes
from hashlib import sha256
from html import escape
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = "https://tryu-ai.github.io/conveyor-pick-lab/"
HOME = ROOT + "dispatch/"
REPO = "https://github.com/tryu-ai/conveyor-pick-lab/tree/main/dispatch/"
TITLES = {
    "en": "The belt won't wait · What happens after a model answers?",
    "zh": "传送带不等 AI · 抓得更准，怎么分错的箱子也多了？",
}
INTRO = {
    "en": "Follow a packing slip from one real model response to two simulated robot picks. Compare 4,032 timed requests or replay your own decisions locally.",
    "zh": "用一张装箱单和两段同步仿真，追踪模型答完后发生了什么。对照 4,032 次实测，也能用自己的记录在本机复算。",
}
ICON = (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">'
    '<rect width="48" height="48" rx="11" fill="#133b38"/>'
    '<path fill="#ffb353" d="m24 6 12 6-12 6-12-6zm-12 9 11 5v11l-11-5zm24 0-11 5v11l11-5z"/>'
    '<path stroke="#fffbec" stroke-width="4" stroke-linecap="round" d="M9 37h30"/></svg>'
)


def text(name):
    return (HERE / name).read_text(encoding="utf-8")


def safe(obj):
    return json.dumps(obj, separators=(",", ":"), ensure_ascii=False).replace(
        "<", "\\u003c"
    )


def payload():
    facts = json.loads(text("evidence.json"))
    clips = json.loads(text("poses.json"))
    samples = {}
    for key in clips["source"]:
        if not re.fullmatch(r"[0-9a-f]{12}", key):
            raise ValueError("invalid example name")
        for mode in ("full", "crop"):
            name = key + "-" + mode + ".png"
            png = (HERE / "sheets" / name).read_bytes()
            if name + "," + str(len(png)) + "," + sha256(
                png
            ).hexdigest() + "," not in text("sheets/index.csv"):
                raise ValueError("new example sheet")
            samples[name] = "data:image/png;base64," + encodebytes(png).decode("ascii")
    poses = text("../web/poses.js")
    begin = poses.index("  function at(")
    end = poses.index("  return { read, at };")
    position = poses[
        begin:end
    ]  # Reuse only interpolation, no browser-side request for motion.
    if not position.endswith("  }\n"):
        raise ValueError("pose library changed")
    return "\n".join(
        [
            text("deadline/pairs.js"),
            text("dispatch.js"),
            text("budget.js"),
            text("../web/draw.js"),
            "const Poses = (()=>{\n" + position + " return {at};})();",
            "const STUDY="
            + safe(dict(data=facts, poses=clips, sheets=samples, home=HOME))
            + ";",
            text("app.js"),
        ]
    )


def page(code, js):
    zh = code == "zh"

    def swap(m):
        return escape(m.group(2 if zh else 1), quote=False)

    lang = "zh-Hans" if zh else "en"
    path = "zh/" if zh else ""
    src = re.sub(r"⟪([^⟪⟫|]+)\|([^⟪⟫|]+)⟫", swap, text("page.html"))
    if "⟪" in src or "⟫" in src or "</script" in js.lower():
        raise ValueError("check page fragments")
    fields = {
        "LANG": lang,
        "TITLE": escape(TITLES[code]),
        "INTRO": escape(INTRO[code]),
        "URL": HOME + path,
        "EN": HOME,
        "ZH": HOME + "zh/",
        "TOGGLE": "English" if zh else "中文",
        "OTHER": "../" if zh else "zh/",
        "PARENT": "../../zh/" if zh else "../",
        "DEADLINE": "../deadline/zh/" if zh else "deadline/",
        "REPO": REPO,
        "METHOD": REPO + ("README.zh.md" if zh else "README.md"),
        "ICON": "data:image/svg+xml;base64," + b64encode(ICON.encode()).decode(),
        "CARD": HOME + "card-" + code + ".png",
        "CSS": text("style.css"),
        "JS": js,
    }
    return re.sub(r"__([A-Z]+)__", lambda m: fields[m.group(1)], src)


def build(out):
    script = payload()
    for code in TITLES:
        dest = out / ("zh" if code == "zh" else "") / "index.html"
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(page(code, script), encoding="utf-8", newline="\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=HERE)
    build(parser.parse_args().output)
