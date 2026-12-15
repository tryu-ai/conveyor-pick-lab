"""Render the fixture pack with a local Chrome. Use the recorded PNGs for exact reruns."""

from pathlib import Path
import argparse
import base64
import csv
import hashlib
from playwright.sync_api import sync_playwright

from notes import sheets, warms

HERE = Path(__file__).resolve().parent
DOWNSAMPLE = """async args => {
  const pic = new Image();
  pic.src = 'data:image/png;base64,' + args.img;
  await pic.decode();
  if(pic.naturalWidth !== 1024 || pic.naturalHeight !== 768) throw new Error('source dimensions');
  const clip = args.clip;
  function convert(x,y,w,h,width,height) {
    const cnv = document.createElement('canvas');
    cnv.width = width;
    cnv.height = height;
    const g = cnv.getContext('2d', {alpha:false});
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(pic, x,y,w,h,0,0,width,height);
    return cnv.toDataURL('image/png').split(',')[1];
  }
  return [convert(0,0,1024,768,512,384),convert(clip.x,clip.y,clip.width,clip.height,768,192)];
}"""


def print_pack(folder, pilots):
    cases = list(warms()) if pilots else [*warms(), *sheets()]
    if folder.exists() and list(folder.iterdir()):
        raise FileExistsError(folder)
    folder.mkdir(exist_ok=True, parents=True)
    rows = []
    with sync_playwright() as p:
        browser = p.chromium.launch(
            channel="chrome", args=["--force-color-profile=srgb"]
        )
        print("Chrome", browser.version, flush=True)
        tab = browser.new_page(
            viewport={"width": 1024, "height": 768},
            device_scale_factor=1,
            color_scheme="light",
            locale="en-US",
            offline=True,
        )
        tab.set_content((HERE / "slip.html").read_text("utf-8"))
        tab.evaluate("document.fonts.ready")
        for case in cases:
            clip = tab.evaluate("prepare", case.fields())
            assert not clip.pop("out"), (case.id, clip)
            assert list(clip.values()) == [
                208,
                288 if case.layout == "a" else 496,
                768,
                192,
            ]
            full = tab.screenshot()
            small, roi = tab.evaluate(
                DOWNSAMPLE,
                {"img": base64.b64encode(full).decode("ascii"), "clip": clip},
            )
            n = case.note
            for mode, png in [
                ("full", full),
                ("half", base64.b64decode(small)),
                ("crop", base64.b64decode(roi)),
            ]:
                name = f"{case.id}-{mode}.png"
                (folder / name).write_bytes(png)
                rows.append(
                    dict(
                        file=name,
                        size=len(png),
                        sha256=hashlib.sha256(png).hexdigest(),
                        note=n.id,
                        layout=case.layout,
                        pair=n.pair,
                        expect=n.expect,
                        lang=n.lang,
                        previous="Y" if case.fields()["old"] else "N",
                        group=n.group,
                        text=n.text,
                    )
                )
        browser.close()
    assert len(set(r["sha256"] for r in rows)) == len(rows)
    with (folder / "index.csv").open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator="\n")
        w.writeheader()
        w.writerows(rows)
    print("files", len(rows), "PNG bytes", sum(r["size"] for r in rows))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("folder", type=Path)
    ap.add_argument("--pilot", action="store_true")
    args = ap.parse_args()
    print_pack(args.folder, args.pilot)
