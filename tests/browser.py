"""Real Chrome/Chromium smoke tests with local files. No external services."""

import argparse
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def ready(p):
    p.wait_for_function(
        """!document.getElementById("play").disabled && !document.getElementById("deck").classList.contains("pending")"""
    )
    assert p.locator("#loading").inner_text().lower().find("unavailable") == -1


def fits(p):
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth"), p.url
    for name in ("#deck", "#player", "#chart", ".mapzone", ".receipt", "#grid"):
        item = p.locator(name)
        if item.count() and item.is_visible():
            assert item.evaluate("e=>e.scrollWidth<=e.clientWidth+2"), (name, p.url)
    assert p.evaluate(
        "Array.from(document.querySelectorAll('#chart button')).every(e=>e.offsetWidth>=24)"
    ), p.url


def run(page, base):
    def el(sel):
        return page.locator("#" + sel)

    def set_value(k, v):
        el(k).fill(str(v))

    def seek(t):
        el("seek").evaluate(
            "(el,t)=>{el.value=t;el.dispatchEvent(new Event('input'))}", t
        )

    def change(key, v):
        el(key).select_option(str(v))
        ready(page)

    def viewOptions():
        return [el(f"m{j}").input_value() for j in range(3)]

    def fields(key):
        return [el(f"{key}{j}").inner_text() for j in range(3)]

    def scene(x):
        set_value("which", x)
        el("which").press("Enter")
        el("which").blur()
        ready(page)
        assert int(el("which").input_value()) == x

    def assertFits():
        for w in (
            320,
            360,
            390,
            432,
            436,
            536,
            620,
            740,
            741,
            792,
            808,
            870,
            1040,
            1440,
        ):
            page.set_viewport_size(dict(width=w, height=923))
            fits(page)

    for path in ["zh/index.html", "index.html"]:
        page.goto(base + path)
        ready(page)
        assertFits()
        assert fields("score") == ["61.6%", "92%", "100%"]
        assert fields("count") == ["138 / 224", "206 / 224", "224 / 224"]
        page.locator('[data-unit="seen"]').click()
        assert fields("score") == ["100%"] * 3 and fields("count")[0] == "138 / 138"
        page.locator('[data-unit="all"]').click()
        el("tap1").click()
        page.wait_for_function('Number(document.getElementById("seek").value)>3680')
        el("tap0").click()
        seek(99000)
        assert fields("phase") == fields("finish")
        seek(0)
        assert fields("phase")[0] == fields("phase")[1]
        for ix in range(4):
            el("eye").select_option(index=ix)
        page.locator("#picks button").nth(4).click()
        ready(page)
        assert el("which").input_value() == "184"
        assert el("finish0").inner_text() != el("finish2").inner_text()
        page.locator("#picks button").nth(5).click()
        ready(page)
        assert el("setting").input_value() == "fine"
        assert len(set(fields("finish"))) == 1
        for variant in ("faster", "rail", "grip", "noisy", "base"):
            change("setting", variant)
            assert el("setting").input_value() == variant
        scene(224)
        el("next").click()
        ready(page)
        assert el("which").input_value() == "1"
        el("prev").click()
        ready(page)
        assert el("which").input_value() == "224"
        change("shape", 0)
        assert el("which").input_value() == "1"
        page.locator("#grid .cell").nth(27).click()
        ready(page)
        assert el("which").input_value() == "28"
        choice = viewOptions()
        el("swap").click()
        ready(page)
        assert viewOptions() == [choice[1], choice[0], choice[2]]
        change("m0", 0)
        change("m1", 4)
        change("m2", 1)
        seek(2781)
        assert "6,607.14" in el("receipt").inner_text()
        el("own").click()
        set_value("a0", 0)
        assert el("print").is_disabled()
        set_value("a0", 87041)
        set_value("a1", 0)
        set_value("a2", 0)
        assert el("print").is_enabled()
        set_value("a2", 1)
        assert el("print").is_disabled()
        for k, v in [("a1", 87041), ("a2", 87041), ("b0", 1000), ("b1", 0), ("b2", 0)]:
            set_value(k, v)
        assert "-32,500.00" in el("receipt").inner_text()
        page.locator("#switches summary").click()
        set_value("events", 12)
        assert "-32,464.00" in el("receipt").inner_text()
        el("link").click()
        page.wait_for_function(
            "window.copied || document.querySelector('#loading input')"
        )
        url = page.evaluate(
            "window.copied || document.querySelector('#loading input').value"
        )
        parsed = urlparse(url)
        assert parsed.hostname == "tryu-ai.github.io" and not parsed.query
        assert "87041" not in url and str(ROOT) not in url
        params = parse_qs(parsed.fragment)
        assert params["ms"] == ["2781"] and params["id"] == ["28"]
        assert set(params) == set("batch id a b c eye den ms".split())
        el("lang").click()
        ready(page)
        assert el("seek").input_value() == "2781" and viewOptions() == ["0", "4", "1"]
        assert el("eye").evaluate("e=>e.selectedIndex") == 3
        el("restore").click()
        for k in range(4):
            set_value("w" + str(k), 0)
        assert el("print").is_disabled()
        set_value("w3", 1)
        assert el("print").is_enabled()

    for path in ["gap/index.html", "gap/zh/index.html"]:
        page.goto(base + path)
        ready(page)
        assertFits()
        assert el("which").get_attribute("max") == "96"
        assert el("gap").input_value() == "6"
        assert fields("count") == ["21 / 96", "70 / 96", "96 / 96"]
        page.locator("#chart button").nth(5).click()
        assert fields("count")[1] == "87 / 96"
        el("lock").click()
        ready(page)
        assert el("which").get_attribute("max") == "192" and el("gap").is_disabled()
        assert fields("count") == ["47 / 192", "174 / 192", "192 / 192"]
        page.locator("#picks button").nth(3).click()
        ready(page)
        assert el("which").input_value() == "179"
        assert "179" in el("explain").inner_text()
        assert viewOptions() == ["4", "5", "6"]
        assert fields("finish")[0] == fields("finish")[2] != fields("finish")[1]
        seek(3033)
        el("lang").click()
        ready(page)
        assert (
            viewOptions() == ["4", "5", "6"]
            and el("seek").input_value() == "3033"
            and el("gap").is_disabled()
        )
        el("repeat").click()
        ready(page)
        assert el("gap").is_enabled()
        page.goto(base + path + "#batch=invalid&id=99999999&a=99&ms=-10&gap=100&eye=9")
        ready(page)
        assert el("which").input_value() == "14" and viewOptions() == ["14", "6", "15"]


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("--channel", default=None)
    cfg = args.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=cfg.channel)
        errors = []
        external = []
        file_base = ROOT.as_uri() + "/"
        page = browser.new_page()
        page.set_default_timeout(12000)
        page.add_init_script(
            "Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{window.copied=s}}})"
        )
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on(
            "request",
            lambda r: (
                external.append(r.url) if not r.url.startswith(file_base) else None
            ),
        )
        run(page, file_base)
        page.close()
        for scripts in (False, True):
            p = browser.new_page(
                java_script_enabled=scripts, viewport=dict(width=375, height=812)
            )
            p.on("pageerror", lambda e: errors.append(str(e)))
            if scripts:
                p.add_init_script("""const get=HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:get.call(this,type,...args)};""")
            for d in ("", "zh/", "gap/", "gap/zh/"):
                p.goto(file_base + d + "index.html")
                assert p.locator("table").count() == 1
                if scripts:
                    ready(p)
                    assert p.locator("#v0").get_attribute("data-mode") == "canvas"
                    p.locator("#next").click()
                    ready(p)
                else:
                    assert not p.locator("#player").is_visible()
            p.close()
        browser.close()
        assert not errors and not external, (errors, external)
        print(
            "Bilingual replays, mobile layouts, gap challenge, isolated cost inputs, Canvas fallback, no JS and no third-party requests passed"
        )
