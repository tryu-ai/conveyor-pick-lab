"""Optional: render four link cards directly from the published scenes."""

import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
STYLE = """
.wrap{width:1116px}body{width:1200px;height:630px;background:#f4f6fa;overflow:hidden}
.mast{height:63px;min-height:63px}.mast nav{display:none}.mast .wordmark{font-size:23px}
header{background:transparent;border:none}.mast:after{content:"MUJOCO 4.1    /    TRYU-AI";font:650 16px var(--mono);color:#006657;letter-spacing:.08em}
#player{background:transparent;box-shadow:none;padding:0;margin:0;border:none}
#player>*:not(.deck),.lead .eyebrow,main>.block:not(#player),.phead,footer,.tap{display:none!important}
.lead,.lead.short{padding:0 0 16px}
.lead h1,.lead h1:lang(zh-Hans){font-size:49px;letter-spacing:-.045em;line-height:1.13;margin:3px 0 9px}
.lead p{font-size:20px;letter-spacing:-.01em;max-width:none}
.panel{background:white;border-radius:17px}
.panel .monitor canvas{aspect-ratio:1.36}
.cover{font-weight:750;font-size:20px;color:#172943;padding:12px 16px}
.phase{font-size:15px}
#player .deck{gap:16px}
#player .panel .readout{font-size:18px;line-height:1.14;padding:18px 14px}
.readout span:nth-child(2){color:#006657;font-weight:750;font-size:24px;letter-spacing:-.04em}
.readout span:nth-child(1){letter-spacing:-.02em}
#strap{font-size:17px;font-weight:640;letter-spacing:.018em;color:var(--muted);margin-top:15px}
"""


def cover(page, lang, gap, dest):
    def t(a, b):
        return a if lang else b

    file = ROOT / ("gap" if gap else "") / ("zh" if lang else "") / "index.html"
    start = (
        "#batch=check&id=4&a=14&b=5&c=15&gap=5&ms=4080"
        if gap
        else "#batch=base&id=57&a=2&b=4&c=1&ms=3890"
    )
    page.goto(file.as_uri() + start)
    page.wait_for_function("!document.getElementById('play').disabled")
    page.add_style_tag(content=STYLE)
    if gap:
        title = t("两根导轨，能多送到多少箱？", "How much can two rails change?")
        sub = t(
            "同一套夹爪。练习 96 次，选定一个出口，面对 192 个新场景。",
            "Same gripper. Choose one gap on 96 practice runs. Try it on 192 new arrivals.",
        )
        labels = [
            t("无导轨 · 瞄中线", "Open · center"),
            t("加导轨 · 瞄中线", "Guides · center"),
            t("无导轨 · 理想位姿", "Open · perfect pose"),
        ]
        scores = [47, 174, 192]
        totals = [192] * 3
        note = t(
            "按练习成绩选定宽度     ⁄     合成仿真     ⁄     单件试验",
            "Gap selected on practice results   /   Simulation   /   Isolated arrivals",
        )
    else:
        title = t(
            "三条线都报 100%。哪条少送了 86 箱？",
            "Three perfect scores. Who lost 86 cartons?",
        )
        sub = t(
            "只要按时过线，三个方案都能放稳。把分母换成全部来料，结果大不相同。",
            "All three deliver every carton that reaches the sensor on time. Now count every arrival.",
        )
        labels = [
            t("218 mm · 瞄中线", "218 mm · center"),
            t("291 mm · 瞄中线", "291 mm · center"),
            t("无导轨 · 理想位姿", "Open · perfect pose"),
        ]
        scores = [138, 206, 224]
        totals = [224] * 3
        note = t(
            "基准组     ⁄     合成仿真     ⁄     含一种过不了窄出口的宽箱",
            "Baseline   /   Simulation   /   Includes one shape too wide for the narrow exit",
        )
    page.evaluate(
        """([title,sub,labels,values,count,note])=>{
      document.querySelector("h1").textContent=title;
      document.querySelector(".lead p").textContent=sub;
      document.querySelectorAll(".panel").forEach((p,i)=>{
         const h=document.createElement('div');
         h.className='cover';h.textContent="ABC"[i]+"    /    "+labels[i];p.prepend(h);
         const value=document.getElementById("count"+i).textContent;
         if(value!==values[i]+" / "+count[i])throw Error("Score changed: "+value);
         p.querySelector(".readout span:first-child").textContent=document.documentElement.lang==="en"?"Delivered":"全部来料中放稳";
         p.querySelector(".readout span:last-child").textContent=value;
      });
      const n=document.createElement("p");n.id="strap";n.textContent=note;document.getElementById("main").appendChild(n);
      window.dispatchEvent(new Event("resize"));
    }""",
        [title, sub, labels, scores, totals, note],
    )
    page.evaluate("document.fonts.ready")
    assert page.locator("#strap").bounding_box()["y"] < 595
    page.screenshot(
        path=dest
        / ("gap" if gap else "")
        / ("preview-zh.png" if lang else "preview.png")
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--channel", default=None)
    parser.add_argument("--dest", type=Path, default=ROOT)
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=args.channel)
        p = browser.new_page(
            viewport=dict(width=1200, height=630), device_scale_factor=1
        )
        for language in (True, False):
            for game in (False, True):
                cover(p, language, game, args.dest)
        browser.close()
