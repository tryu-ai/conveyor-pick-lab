"""Regenerate six 20 ms pose recordings for the paired illustration from the base simulator."""

from pathlib import Path
from base64 import b64encode
import json
import math
import struct
import argparse
from checker import divert
from grid import init_case
from score import HERE, rows, observe, check_plan, canonical
from scheme import tick_after

POSE = 9
EXAMPLES = {
    "en": ["033eb77da9d8", "a18c5040afa1"],
    "zh": ["8c6af6425c22", "aeca134b838e"],
}


def pack(values):
    samples = bytearray()
    for q in values:
        if len(q) != 14:
            raise ValueError("invalid state size")
        for i, x in enumerate(q):
            scale = 5000 if i == 0 else 10000
            k = round(scale * x)
            if not abs(x - k / scale) <= 0.5001 / scale:
                raise ValueError("rounding")
            samples.extend(struct.pack("<h", k))
    return b64encode(samples).decode("ascii")


def replay():
    check_plan()
    requests = observe(HERE / "requests")["q350", 1]
    motion = {
        (int(r["lag_ticks"]), int(r["follow"])): r
        for r in rows(HERE / "motion/base.csv")
        if int(r["case"]) == POSE
    }
    model, trial = init_case("base", POSE - 1)
    clips = {}
    index = {}
    for lang, batch in EXAMPLES.items():
        for expect, uid in zip("YN", batch):
            call = next(c for c in requests["full"] if c.uid == uid)
            crop = next(c for c in requests["crop"] if c.uid == uid)
            if (
                call.expect,
                call.lang,
                call.old,
                canonical(call.raw),
                canonical(crop.raw),
            ) != (expect, lang, "Y", "Y", expect):
                raise ValueError("verify illustration")
            lag = tick_after(call.ns, "stale", 0)
            index[uid] = lag
            if lag in clips:
                continue
            tracks = []
            for following in (0, 1):
                stored = motion[lag, following]
                actual, values = divert(model, trial, lag, bool(following), True)
                for key, value in actual.items():
                    if stored[key] != str(value):
                        raise ValueError(f"baseline differs for {uid} at {key}")
                if actual["outcome"] != ("miss", "placed")[following]:
                    raise ValueError("outcome")
                end = actual["elapsed_ms"]
                if len(values) != 1 + math.ceil(end / 20):
                    raise ValueError("frame count")
                tracks.append(dict(end=end, frames=pack(values)))
            clips[lag] = dict(
                read=actual["seen_ms"],
                action=actual["action_ms"],
                mm=actual["travel_mm"],
                tracks=tracks,
            )
    return dict(pose=POSE, examples=EXAMPLES, source=index, clips=clips)


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("--output", type=Path, default=HERE / "poses.json")
    file = args.parse_args().output
    file.write_text(
        json.dumps(replay(), separators=(",", ":")) + "\n", encoding="ascii"
    )
    print("Wrote", file.name)
