"""Rerun every scored trajectory. Save poses only after matching the result CSV."""

from argparse import ArgumentParser
from pathlib import Path
from collections import Counter
import csv
import base64
import json
import struct
import zlib
import numpy as np
from scene import GUIDE
from run import POLICIES, GRID, VARIANTS, seal, attempt

HERE = Path(__file__).resolve().parent


def pack(frames):
    mat = np.array(frames, dtype=np.float64)
    assert mat.ndim == 2 and mat.shape[1] == 14 and np.isfinite(mat).all()
    assert np.max(np.abs(np.linalg.norm(mat[:, 10:], axis=1) - 1)) < 1.0e-8
    scales = np.array([5000] + [10000] * 13)
    raw = np.rint(mat * scales)
    assert raw.min() >= -32768 and raw.max() <= 32767
    quant = raw.astype("<i2")
    # Per-coordinate deltas. All operations are modulo 65536.
    delta = quant.copy()
    delta[1:] = quant[1:] - quant[:-1]
    data = struct.pack("<H", len(frames)) + delta.T.astype("<i2").tobytes()
    check = (
        np.frombuffer(data[2:], dtype="<i2")
        .reshape(14, -1)
        .cumsum(axis=1, dtype=np.int16)
        .T
    )
    assert np.max(abs(check.astype(float) - mat * scales)) < 0.50001
    return data


def make(base, dest):
    var = base.stem
    assert var in VARIANTS
    seal()
    with base.open() as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == len(GRID) * 6
    scenes = []
    events = []
    times = Counter()
    verified = frames = 0
    for i, trial in enumerate(GRID, 1):
        packed = bytearray()
        meta = []
        for rail in GUIDE:
            for target in POLICIES:
                r, f = attempt(i, rail, target, var, True)
                actual = dict(variant=var, id=i, guide=rail, **r)
                recorded = rows[verified]
                mismatch = {
                    k: (str(v), recorded[k])
                    for k, v in actual.items()
                    if str(v) != recorded[k]
                }
                if mismatch:
                    raise ValueError((i, rail, target, mismatch))
                verified += 1
                assert len(f) == (r["elapsed_ms"] + 19) // 20 + 1
                meta.append([r["elapsed_ms"], r["seen_ms"]])
                frames += len(f)
                times[r["outcome"]] += 1
                packed.extend(pack(f))
        zipped = zlib.compress(bytes(packed), level=9)
        assert zlib.decompress(zipped) == packed
        scenes.append(base64.b64encode(zipped).decode("ascii"))
        events.append(meta)
        if i % 28 == 0:
            print(i, "cases rechecked", flush=True)
    dest.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(dict(data=scenes, timing=events), separators=(",", ":"))
    (dest / f"motion-{var}.js").write_text(
        '"use strict";\nglobalThis.PickReplay["' + var + '"]=' + payload + ";\n",
        encoding="ascii",
    )
    print(
        "Verified", verified, dict(times), frames, "frames", len(payload), "characters"
    )


if __name__ == "__main__":
    p = ArgumentParser(description=__doc__)
    p.add_argument("base", type=Path)
    p.add_argument("dest", type=Path)
    opts = p.parse_args()
    for var in VARIANTS if opts.base.is_dir() else [opts.base.stem]:
        print(var, flush=True)
        make(opts.base / (var + ".csv") if opts.base.is_dir() else opts.base, opts.dest)
