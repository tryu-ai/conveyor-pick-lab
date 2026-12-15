"""Optional share cards. Take a cropped, enlarged screenshot from each built-in demo."""

import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

HERE = Path(__file__).resolve().parent

CSS = """
body {width:1200px;height:630px;overflow:hidden}
main {width:1090px;margin:48px auto 0}
nav,.top,.picks,#deck,.tools,#sliderWrap,.control,.local-table,#scoreHint,.detail,.load,.basis,.groups{display:none}
.title {margin:0 0 32px}
.title>div:first-child {max-width:1090px}
.overline {font-size:18px}
h1 {font-size:59px;margin:14px 0 0}
.board {grid-template-columns:minmax(0,1.8fr) minmax(0,1fr)}
.chart,.result {padding:33px}
.charthead h2{font-size:25px}
.legend b{font-size:18px}
#plot {height:280px;margin-top:16px}
#scoreLabel {font-size:19px}
.duet strong {font-size:75px}
.duet {gap:12px;margin:15px 0 23px}
#winner{font-size:25px}
"""

if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--channel", help="e.g. chrome for installed Chrome")
    args = cli.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=args.channel)
        for lang in ["en", "zh"]:
            page = browser.new_page(
                viewport={"width": 1200, "height": 630}, device_scale_factor=1
            )
            page.goto((HERE / ("zh" if lang == "zh" else "") / "index.html").as_uri())
            expect(page.locator("#countA")).to_have_text("160")
            page.add_style_tag(content=CSS)
            page.evaluate(
                "()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))"
            )
            page.screenshot(path=HERE / f"card-{lang}.png")
            page.close()
        browser.close()
