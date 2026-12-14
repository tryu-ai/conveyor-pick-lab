"""Convert numeric motion logs to hexadecimal web bundles. No native code or object deserialization."""

from pathlib import Path
from argparse import ArgumentParser
import base64
import csv
import json
import struct
import zlib

KEYS = "base fine faster rail grip noisy practice check".split()
TRIALS = Path(__file__).resolve().parent / "results"


def bundle(src, key):
    gap = key in ("practice", "check")
    with (TRIALS / (("gap-" if gap else "") + key + ".csv")).open(
        encoding="ascii"
    ) as f:
        rows = list(csv.DictReader(f))
    prefix = '"use strict";\nglobalThis.PickReplay["' + key + '"]='
    txt = (src / ("motion-" + key + ".js")).read_text(encoding="ascii")
    data = json.loads(txt.removeprefix(prefix).removesuffix(";\n"))
    width = 16 if gap else 6
    assert (
        set(data) == {"data", "timing"}
        and len(data["data"]) == len(data["timing"]) == len(rows) // width
    )
    output = []
    total = 0
    for i, (text, ts) in enumerate(zip(data["data"], data["timing"])):
        assert len(ts) == width
        packed = base64.b64decode(text, validate=True)
        decoder = zlib.decompressobj()
        block = decoder.decompress(packed, 1 << 20)
        assert decoder.eof and not decoder.unused_data and not decoder.unconsumed_tail
        offset = 0
        for j, pair in enumerate(ts):
            r = rows[width * i + j]
            assert pair == [int(r["elapsed_ms"]), int(r["seen_ms"])]
            n = struct.unpack_from("<H", block, offset)[0]
            assert n == 1 + (pair[0] + 19) // 20
            offset += 2
            # Exactly 14 delta-coded int16 columns. Check decoded range and pose endpoints.
            for k in range(14):
                q = struct.unpack_from("<" + str(n) + "h", block, offset)
                offset += 2 * n
                scale = 5000 if k == 0 else 10000
                last = ((sum(q) + 32768) % 65536 - 32768) / scale
                if k == 7:
                    assert (
                        abs(q[0] / scale + 0.98) < 0.000051
                        and abs(last - float(r["reach_mm"]) / 1000) < 0.000051
                    )
                if k == 8:
                    assert (
                        abs(q[0] / scale - float(r["offset"])) < 0.000051
                        and abs(last - float(r["end_y_mm"]) / 1000) < 0.000051
                    )
                if k == 9:
                    assert abs(last - float(r["end_z_mm"]) / 1000) < 0.000051
            total += n
        assert offset == len(block)
        # Group into 64-byte blocks to make long dumps searchable in text tools.
        code = packed.hex(" ", -64)
        assert zlib.decompress(bytes.fromhex(code)) == block
        output.append(code)
    print(key, len(rows), "runs", total, "frames")
    return (
        prefix
        + json.dumps(dict(data=output, timing=data["timing"]), separators=(",", ":"))
        + ";\n"
    )


if __name__ == "__main__":
    p = ArgumentParser(description=__doc__)
    p.add_argument("grid", type=Path)
    p.add_argument("gaps", type=Path)
    p.add_argument("dest", type=Path)
    cfg = p.parse_args()
    cfg.dest.mkdir(exist_ok=True, parents=True)
    assert cfg.dest.resolve() not in {cfg.grid.resolve(), cfg.gaps.resolve()}
    for key in KEYS:
        src = cfg.gaps if key in ("practice", "check") else cfg.grid
        value = bundle(src, key)
        (cfg.dest / ("motion-" + key + ".js")).write_bytes(value.encode("ascii"))
