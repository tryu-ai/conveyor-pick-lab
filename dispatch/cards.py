"""Optional thumbnails: render two states from the built-in recorded simulation."""

from pathlib import Path
from playwright.sync_api import sync_playwright
import argparse

HERE = Path(__file__).resolve().parent
STYLE = """
body {width:1200px;height:630px;overflow:hidden;margin:0;background:#fbfaf6}
.wrap {width:1100px;margin:0 auto}
#top{padding:34px 0 0}
header,.playbar,#overlay,#timing,.readSide,.dispatch,.result,.dek,.spot,.lab,.methods,footer{display:none}
.intro{padding:0 0 20px}
h1,:lang(zh) h1{margin:11px 0 0;font-size:60px;letter-spacing:-.042em}
:lang(zh) h1{font-size:56px}
.kicker{font-size:18px;color:#194f46;letter-spacing:.06em}
.theater{box-shadow:none;border-radius:20px}
.screens{border:0}
.screenhead span{font-size:21px;padding-right:13px}
.screenhead small{display:none}
.tail{margin-top:22px;background:#113d38;color:white;height:99px;border-radius:14px;
display:flex;align-items:center;justify-content:space-evenly;font-weight:520;
font-size:24px;line-height:1.2}
.tail b{color:#b2f5d3;font-size:43px;font-weight:720;letter-spacing:-.03em}
.tail b:nth-of-type(2){color:#ffbd79}
.tail i{width:1px;height:44px;background:#69908a}
"""
PREPARE = """zh=>{
 const card=document.querySelector(".theater").parentNode;
 const tail=document.createElement("div");
 tail.className="tail";
 const values=[...document.querySelectorAll("#heroBars .pairhead b")].map(e=>e.textContent);
 for(const [i,t] of values.entries()){
   if(i===2)tail.append(document.createElement("i"));
   const part=document.createElement(i%2?"b":"span");
   part.textContent=t;tail.append(part);
 }
 card.append(tail);
 const kicker=document.querySelector(".kicker");
 kicker.textContent=zh ? "传送带不等 AI   /   模型实测 × 抓取仿真   /   2,048 组对照" :
 "The belt won’t wait   /   2,048 paired simulations   /   Real model timings";
 return new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(tail.getBoundingClientRect().bottom))))
}"""


def cards(dest):
    dest.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome")
        for lang in ("en", "zh"):
            page = browser.new_page(viewport={"width": 1200, "height": 630})
            source = HERE / ("zh" if lang == "zh" else "") / "index.html"
            page.goto(source.as_uri())
            page.add_style_tag(content=STYLE)
            bottom = page.evaluate(PREPARE, lang == "zh")
            assert 524 < bottom < 624, bottom
            assert page.locator("#replayError").is_hidden()
            assert page.locator(".tail").inner_text().split()[-1] == "+258"
            page.screenshot(path=dest / f"card-{lang}.png")
            page.close()
        browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=HERE)
    cards(parser.parse_args().output)
