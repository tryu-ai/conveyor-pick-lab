"""Gap game, a separately frozen follow-up. Run from a fresh Python process."""

from argparse import ArgumentParser
import hashlib
import time
import csv
import json
from pathlib import Path
from collections import Counter
import scene
from cycle import run, Input
from run import GRID, COMMISSION, LABELS, seal, save
from replay import pack
import zlib, base64

HERE = Path(__file__).resolve().parent
GAPS = tuple(sorted([*range(220, 461, 20), 291]))
OPTIONS = (*GAPS, "open", "pose")


def setting(stage, shape, index):
    def v(field, low, high, n=6):
        key = f"before-pick/width-01/{stage}/{shape}/{index}/{field}".encode("ascii")
        u = int.from_bytes(hashlib.sha256(key).digest()[:6], "big") / (2**48 - 1)
        return round(low + (high - low) * u, n)

    args = Input(
        shape, v("offset", -0.19, 0.19), v("yaw", -90, 90, 4), v("speed", 0.36, 0.52)
    )
    contact = dict(
        guide_mu=v("guide", 0.14, 0.38),
        belt_mu=v("belt", 0.54, 0.78),
        grip=v("grip", 0.75, 1.55),
    )
    return args, contact


def cases(stage):
    assert stage in ("practice", "check")
    for shape in scene.BOX:
        for ix in range(24 if stage == "practice" else 48):
            yield setting(stage, shape, ix)


def validate():
    seal()
    for line in (HERE / "challenge.sha256").read_text().splitlines():
        h, file = line.split("  ")
        if hashlib.sha256((HERE / file).read_bytes()).hexdigest() != h:
            raise RuntimeError("challenge file changed: " + file)
    previous = {(s, m / 1000, d) for s, m, d in GRID}
    previous.update((s, m / 1000, d) for s in scene.BOX for m, d in COMMISSION)
    for stage in ("practice", "check"):
        for trial, _ in cases(stage):
            key = trial.shape, trial.offset, trial.angle
            assert key not in previous
            previous.add(key)
    assert len(previous) == 224 + 24 + 96 + 192


def test_one(trial, surface, gap, dt, record):
    if gap in GAPS:
        assert "game" not in scene.GUIDE
        scene.GUIDE["game"] = gap / 1000
        try:
            model = scene.setup(trial.shape, "game", dt=dt, **surface)
        finally:
            del scene.GUIDE["game"]
    else:
        assert gap in ("open", "pose")
        model = scene.setup(trial.shape, "open", dt=dt, **surface)
    return run(model, trial, "pose" if gap == "pose" else "center", record)


def choose(rows):
    scores = Counter(r["gap"] for r in rows if r["outcome"] == "placed")
    return min(GAPS, key=lambda g: (-scores[str(g)], g))


def load(path):
    with path.open(encoding="ascii", newline="") as f:
        return list(csv.DictReader(f))


def sample(stage, out, opt, dt=0.001, replay=False):
    split = "check" if stage == "half" else stage
    started = time.perf_counter()
    res = []
    data = []
    timings = []
    frames = 0
    fname = out / ("gap-" + stage + ".csv")
    if replay:
        first = load(fname)
    for n, (trial, surface) in enumerate(cases(split), 1):
        raw = bytearray()
        event = []
        for gap in opt:
            r, f = test_one(trial, surface, gap, dt, replay)
            assert r["outcome"] in LABELS
            row = dict(stage=stage, id=n, gap=gap, **surface, **r)
            if replay:
                if {k: str(x) for k, x in row.items()} != first[len(res)]:
                    raise ValueError((stage, n, gap))
                assert len(f) == (r["elapsed_ms"] + 19) // 20 + 1
                frames += len(f)
                raw.extend(pack(f))
                event.append([r["elapsed_ms"], r["seen_ms"]])
            res.append(row)
        if replay:
            data.append(base64.b64encode(zlib.compress(bytes(raw), 9)).decode("ascii"))
            timings.append(event)
        if n % 24 == 0:
            print(
                stage,
                n,
                "cases",
                round(time.perf_counter() - started, 1),
                "s",
                flush=True,
            )
    if replay:
        assert len(first) == len(res)
        text = json.dumps(dict(data=data, timing=timings), separators=(",", ":"))
        (out / ("motion-" + stage + ".js")).write_text(
            '"use strict";\nglobalThis.PickReplay["' + stage + '"]=' + text + ";\n",
            encoding="ascii",
        )
    else:
        save(fname, res)
    print(stage, len(res), "attempts", frames, "frames", flush=True)


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("dest", type=Path)
    parser.add_argument("--replay", action="store_true")
    args = parser.parse_args()
    validate()
    args.dest.mkdir(exist_ok=True, parents=True)
    sample("practice", args.dest, OPTIONS, replay=args.replay)
    chosen = choose(load(args.dest / "gap-practice.csv"))
    print("Fixed prior to check set", chosen, flush=True)
    sample("check", args.dest, OPTIONS, replay=args.replay)
    if not args.replay:
        sample(
            "half",
            args.dest,
            tuple(dict.fromkeys([chosen, 291, "open", "pose"])),
            dt=0.0005,
        )
