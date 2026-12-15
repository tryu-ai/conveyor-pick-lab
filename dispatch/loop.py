"""Render the synchronized demo for a README or a talk. Use local Chrome and img2webp."""

import argparse
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess

from cards import STYLE, PREPARE, HERE
from playwright.sync_api import sync_playwright

UPDATE = """t=>{
 const slider=document.querySelector("#clock");
 slider.value=t;
 slider.dispatchEvent(new Event("input"));
 const e=document.querySelector("#replayError");
 if(!e.hidden)throw Error("failed to render a frame");
 return new Promise(r=>requestAnimationFrame(()=>r(Number(slider.value))))
}"""
HOLD_MS = 1280


def render(dest, lang, mp4):
    dest.mkdir(parents=True, exist_ok=True)
    file = HERE / ("zh" if lang == "zh" else "") / "index.html"
    with TemporaryDirectory() as tmp:
        frames = []
        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel="chrome")
            page = browser.new_page(viewport={"width": 1200, "height": 630})
            page.goto(file.as_uri())
            page.add_style_tag(content=STYLE)
            assert 524 < page.evaluate(PREPARE, lang == "zh") < 624
            end = int(page.locator("#clock").get_attribute("max"))
            step = 40 if mp4 else 80
            for i, t in enumerate(range(-640, end + step, step)):
                frame = Path(tmp) / f"{i:04}.png"
                assert page.evaluate(UPDATE, t) == min(t, end)
                page.screenshot(path=frame)
                frames.append(str(frame))
            browser.close()
        args = [
            "img2webp",
            "-loop",
            "0",
            "-kmax",
            "0",
            "-lossy",
            "-q",
            "83",
            "-m",
            "5",
            "-d",
            "80",
        ]
        args.extend(frames[: -1 : 80 // step])
        args.extend(
            ["-d", str(HOLD_MS), frames[-1], "-o", str(dest / f"loop-{lang}.webp")]
        )
        subprocess.run(args, check=True)
        if mp4:
            name = dest / f"loop-{lang}.mp4"
            subprocess.run(
                [
                    "ffmpeg",
                    "-hide_banner",
                    "-loglevel",
                    "error",
                    "-n",
                    "-framerate",
                    "25",
                    "-i",
                    str(Path(tmp) / "%04d.png"),
                    "-vf",
                    f"tpad=stop_mode=clone:stop_duration={(HOLD_MS - 40) / 1000}",
                    "-movflags",
                    "+faststart",
                    "-map_metadata",
                    "-1",
                    "-pix_fmt",
                    "yuv420p",
                    "-c:v",
                    "libx264",
                    "-crf",
                    "15",
                    str(name),
                ],
                check=True,
            )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=HERE)
    parser.add_argument("--mp4", action="store_true")
    parser.add_argument("--lang", choices=("en", "zh"))
    options = parser.parse_args()
    for key in [options.lang] if options.lang else ["zh", "en"]:
        render(options.output, key, options.mp4)
