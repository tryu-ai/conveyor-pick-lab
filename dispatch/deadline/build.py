"""Build self-contained English and simplified Chinese pages from the same code."""

from base64 import b64encode
from html import escape
from pathlib import Path
import argparse
import json
import re

HERE = Path(__file__).resolve().parent
HOME = "https://tryu-ai.github.io/conveyor-pick-lab/dispatch/"
ROOT = HOME + "deadline/"
NAMES = {
    "en": "Beat the deadline · Compare on-time correctness",
    "zh": "及时才算对 · 两套系统的逐条时限对照",
}
DESC = {
    "en": "Compare correct answers that arrive in time. Change the deadline on two local model runs, or match two CSV logs privately in your browser.",
    "zh": "四位量化模型各跑两批文本题，答案晚来一步还算对吗？调一调时限，也可用自己的 CSV 逐条配对，本地处理。",
}
ICON = (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">'
    '<rect width="40" height="40" rx="9" fill="#163536"/>'
    '<circle cx="20" cy="21" r="14" fill="none" stroke="#d6f79b" stroke-width="3"/>'
    '<path d="M16 3h8m-4 10v8l6 3" stroke="#d6f79b" fill="none" stroke-width="3" stroke-linecap="round"/>'
    '<circle cx="20" cy="21" r="3" fill="#ee7449"/></svg>'
)


def text(file):
    return (HERE / file).read_text(encoding="utf-8")


def combined():
    lines = ["id,ok_a,ms_a,ok_b,ms_b,group,phase"]
    for name, phase in (("first", "fit"), ("fresh", "test")):
        fields = text(name + ".csv").splitlines()
        if fields[0] != "id,ok_a,ms_a,ok_b,ms_b":
            raise ValueError("check batch header")
        for row in fields[1:]:
            group = row.split("-", 1)[0]
            if group not in ("amend", "bid", "receive"):
                raise ValueError("unexpected sample group")
            lines.append(f"{row},{group},{phase}")
    return "\n".join(lines) + "\n"


def page(code):
    zh = code == "zh"
    path = "zh/" if zh else ""
    metadata = dict(NAMES, home=HOME, grouped=combined(), first=text("first.csv"))
    demo = json.dumps(metadata, ensure_ascii=False, separators=(",", ":")).replace(
        "<", "\\u003c"
    )
    js = text("pairs.js") + "\nconst DEMO=" + demo + ";\n" + text("app.js")
    if "</script" in js.lower():
        raise ValueError("unexpected script tag")
    replacements = {
        "TITLE": NAMES[code],
        "DESC": DESC[code],
        "LANG": "zh-Hans" if zh else "en",
        "URL": ROOT + path,
        "HOME": HOME + path,
        "ICON": "data:image/svg+xml;base64," + b64encode(ICON.encode()).decode(),
        "OG": ROOT + "card-" + code + ".png",
        "TOGGLE": "English" if zh else "中文",
        "BATCH": "数据来源" if zh else "Data source",
        "CSS": text("style.css"),
        "JS": js,
    }

    def swap(m):
        en, cn = map(escape, m.groups())
        return f'<span data-e="{en}" data-z="{cn}">{cn if zh else en}</span>'

    src = re.sub(r"⟪([^⟪⟫|]+)\|([^⟪⟫|]+)⟫", swap, text("page.html"))
    if "⟪" in src or "⟫" in src:
        raise ValueError("unresolved copy")
    return re.sub(r"__([A-Z]+)__", lambda m: replacements[m.group(1)], src)


def build(output):
    output.mkdir(exist_ok=True, parents=True)
    (output / "batches.csv").write_text(combined(), encoding="utf-8", newline="\n")
    for code in NAMES:
        dest = output / ("zh" if code == "zh" else "") / "index.html"
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(page(code), encoding="utf-8", newline="\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=HERE)
    build(parser.parse_args().output)
