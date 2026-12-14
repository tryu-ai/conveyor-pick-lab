"""Recompute the gap challenge scores and inputs with the standard library."""

import csv
import hashlib
import math
import json
from collections import Counter
from analyze import DATA, HOME, LABELS, SHAPES, verify, write_rows

WIDTHS = [220, 240, 260, 280, 291, 300, 320, 340, 360, 380, 400, 420, 440, 460]
ALL = [*map(str, WIDTHS), "open", "pose"]


def rows_for(split, options, n):
    with (DATA / ("gap-" + split + ".csv")).open(encoding="ascii") as f:
        seq = list(csv.DictReader(f))
    assert len(seq) == len(options) * n
    held = "check" if split == "half" else split
    for i, r in enumerate(seq):
        case, method = divmod(i, len(options))
        shape, row = divmod(case, n // 4)
        assert (
            r["stage"] == split
            and int(r["id"]) == case + 1
            and r["gap"] == options[method]
        )
        assert r["shape"] == SHAPES[shape] and r["policy"] == (
            "pose" if r["gap"] == "pose" else "center"
        )
        assert r["outcome"] in LABELS
        for col, field, vmin, vmax, digits in [
            ("offset", "offset", -0.19, 0.19, 6),
            ("angle", "yaw", -90, 90, 4),
            ("speed", "speed", 0.36, 0.52, 6),
            ("guide_mu", "guide", 0.14, 0.38, 6),
            ("belt_mu", "belt", 0.54, 0.78, 6),
            ("grip", "grip", 0.75, 1.55, 6),
        ]:
            key = f"before-pick/width-01/{held}/{r['shape']}/{row}/{field}"
            u = int(hashlib.sha256(key.encode()).hexdigest()[:12], 16) / (16**12 - 1)
            assert float(r[col]) == round(vmin + (vmax - vmin) * u, digits)
        assert float(r["shift"]) == float(r["turn"]) == 0
        if r["outcome"] == "inspect":
            continue
        assert float(r["overlap_mm"]) <= 6
        final, seen = map(int, (r["elapsed_ms"], r["seen_ms"]))
        limit = 4 * math.floor(250 * (1.12 / float(r["speed"]) + 0.8) + 1e-10)
        if seen < 0:
            assert final == limit and r["outcome"] == "blocked"
        else:
            assert seen <= limit and final - seen == (
                1640 if r["outcome"] == "miss" else 4080
            )
            if r["outcome"] == "placed":
                assert (
                    int(r["settled"]) == 26
                    and int(r["pad_ms"]) >= 80
                    and int(r["unheld_ms"]) < 40
                )
    return {gap: seq[i :: len(options)] for i, gap in enumerate(options)}


def passed(seq):
    return {int(r["id"]) for r in seq if r["outcome"] == "placed"}


def summarize(stage, table, lock):
    for group in ["all", *SHAPES]:
        for gap, seq in table.items():
            sub = [r for r in seq if group == "all" or r["shape"] == group]
            counts = Counter(r["outcome"] for r in sub)
            us = passed(
                [r for r in table[lock] if group == "all" or r["shape"] == group]
            )
            them = passed(sub)
            yield dict(
                stage=stage,
                group=group,
                gap=gap,
                attempts=len(sub),
                **{k: counts[k] for k in LABELS},
                locked=lock,
                both=len(us & them),
                gained_by_lock=len(us - them),
                lost_by_lock=len(them - us),
                neither=len(sub) - len(us | them),
                max_overlap_mm=max(float(r["overlap_mm"]) for r in sub),
            )


def render(dest):
    verify()
    for ln in (HOME / "challenge.sha256").read_text().splitlines():
        key, f = ln.split("  ")
        assert hashlib.sha256((HOME / f).read_bytes()).hexdigest() == key
    p = rows_for("practice", ALL, 96)
    chosen = min(ALL[:-2], key=lambda k: (-len(passed(p[k])), int(k)))
    t = rows_for("check", ALL, 192)
    h = rows_for("half", list(dict.fromkeys([chosen, "291", "open", "pose"])), 192)
    sources = {"practice": p, "check": t, "half": h}
    dest.mkdir(exist_ok=True, parents=True)
    write_rows(
        dest / "gap-counts.csv",
        (row for s, data in sources.items() for row in summarize(s, data, chosen)),
    )
    flips = []
    for k, seq in h.items():
        old, new = passed(t[k]), passed(seq)
        flips.append(
            dict(
                gap=k,
                coarse=len(old),
                fine=len(new),
                more=len(new - old),
                fewer=len(old - new),
                gain_ids=" ".join(map(str, sorted(new - old))),
                loss_ids=" ".join(map(str, sorted(old - new))),
            )
        )
    write_rows(dest / "gap-sensitivity.csv", flips)
    game = dict(choices=ALL, locked=chosen)
    for s, table in sources.items():
        game[s] = dict(
            outcomes={
                k: "".join(str(LABELS.index(r["outcome"])) for r in seq)
                for k, seq in table.items()
            }
        )
        if s != "half":
            game[s]["spec"] = [
                [
                    SHAPES.index(r["shape"]),
                    round(float(r["offset"]) * 1000, 3),
                    float(r["angle"]),
                    float(r["speed"]),
                    float(r["guide_mu"]),
                    float(r["belt_mu"]),
                    float(r["grip"]),
                ]
                for r in table["open"]
            ]
    return (
        '"use strict";\nconst Challenge='
        + json.dumps(game, ensure_ascii=True, separators=(",", ":"))
        + ";\n"
    )


if __name__ == "__main__":
    text = render(DATA)
    (HOME.parent / "web" / "challenge.js").write_text(text, encoding="ascii")
    print("Recounted practice, check and step-size controls")
