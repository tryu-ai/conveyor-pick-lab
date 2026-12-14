"""Recompute stage totals, paired transitions and the labels used in the replay. Standard library only."""

from collections import Counter
from itertools import combinations, product
import math
import csv
import hashlib
import io
import json
from pathlib import Path

HOME = Path(__file__).resolve().parent
DATA = HOME / "results"
VARIANTS = "base fine faster rail grip noisy".split()
SHAPES = "small medium long wide".split()
OFFSETS = [-185, -135, -85, -35, 35, 85, 135, 185]
ANGLES = list(range(-54, 55, 18))
CASES = list(product(SHAPES, OFFSETS, ANGLES))
CONFIGS = list(product(["open", "close", "wide"], ["center", "pose"]))
CODES = "OC OP NC NP WC WP".split()
LABELS = "placed blocked miss lost tray inspect".split()
GROUPS = {
    "all": range(224),
    "fits": range(168),
    **{shape: range(i * 56, i * 56 + 56) for i, shape in enumerate(SHAPES)},
}


def verify():
    for ln in (HOME / "experiment.sha256").read_text().splitlines():
        digest, rel = ln.split("  ")
        if hashlib.sha256((HOME / rel).read_bytes()).hexdigest() != digest:
            raise ValueError("frozen input changed: " + rel)


def read(variant):
    with (DATA / (variant + ".csv")).open(encoding="utf8", newline="") as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == 1344
    for num, r in enumerate(rows):
        ix, k = divmod(num, 6)
        shape, mm, deg = CASES[ix]
        assert r["variant"] == variant and int(r["id"]) == ix + 1
        assert (r["shape"], int(round(float(r["offset"]) * 1e3)), int(r["angle"])) == (
            shape,
            mm,
            deg,
        )
        assert (r["guide"], r["policy"]) == CONFIGS[k]
        assert r["outcome"] in LABELS
        assert all(
            math.isfinite(float(x))
            for key, x in r.items()
            if key not in ["shape", "guide", "policy", "variant", "outcome"] and x != ""
        )
        assert float(r["speed"]) == (0.66 if variant == "faster" else 0.44)
        if variant == "noisy" and k % 2:
            assert abs(float(r["shift"])) <= 0.024 and abs(float(r["turn"])) <= 8
            assert (r["shift"], r["turn"]) == (
                rows[ix * 6 + 1]["shift"],
                rows[ix * 6 + 1]["turn"],
            )
        else:
            assert float(r["shift"]) == float(r["turn"]) == 0
        dt, t = int(r["elapsed_ms"]), int(r["seen_ms"])
        assert dt % 4 == 0
        deadline = 2496 if variant == "faster" else 3344
        if k % 2:
            # At the trigger, both controllers have received the same item.
            assert all(
                r[key] == rows[num - 1][key]
                for key in ("seen_ms", "seen_mm", "seen_deg")
            )
        assert (t == -1) == (r["seen_mm"] == r["seen_deg"] == "")
        if r["outcome"] == "inspect":
            continue
        assert 0 <= float(r["overlap_mm"]) <= 6
        if t == -1:
            assert (
                r["outcome"] == "blocked"
                and dt == deadline
                and float(r["reach_mm"]) < 140.0001
            )
            continue
        assert 0 < t <= deadline and t % 4 == 0
        assert r["outcome"] != "blocked"
        if r["outcome"] == "miss":
            assert dt - t == 1640 and int(r["settled"]) == 0
            continue
        assert dt - t == 4080 and int(r["pad_ms"]) >= 80 and float(r["lift_mm"]) >= 120
        if r["outcome"] == "placed":
            assert int(r["unheld_ms"]) < 40 and int(r["settled"]) == 26
            assert (
                abs(float(r["reach_mm"]) - 830) < 215
                and abs(float(r["end_y_mm"]) + 681) < 202
            )
        if r["outcome"] == "tray":
            assert int(r["settled"]) < 26
    return [rows[i::6] for i in range(6)]


def summary(rows, variant):
    for group, indices in GROUPS.items():
        for method, seq in zip(CODES, rows):
            r = [seq[j] for j in indices]
            tally = Counter(x["outcome"] for x in r)
            delivered = tally["placed"]
            seen = sum(int(x["seen_ms"]) >= 0 for x in r)
            assert delivered <= seen <= len(r)
            yield dict(
                variant=variant,
                group=group,
                method=method,
                attempts=len(r),
                triggered=seen,
                **{label: tally[label] for label in LABELS},
                placed_all=round(delivered / len(r), 6),
                placed_triggered=round(delivered / seen, 6) if seen else "",
                max_overlap_mm=max(float(x["overlap_mm"]) for x in r),
            )


def changes(v1, a, v2, b):
    for group, indices in GROUPS.items():
        pairs = combinations(range(6), 2) if v1 == v2 else [(k, k) for k in range(6)]
        for x, y in pairs:
            if v1 == v2 and (x, y) == (1, 4):
                x, y = 4, 1  # planned direction

            def yes(r):
                return r["outcome"] == "placed"

            tally = Counter((yes(a[x][j]), yes(b[y][j])) for j in indices)
            gain = tally[False, True]
            loss = tally[True, False]
            assert sum(tally.values()) == len(indices)
            yield dict(
                before=v1,
                after=v2,
                group=group,
                start=CODES[x],
                end=CODES[y],
                attempts=len(indices),
                both=tally[True, True],
                gained=gain,
                lost=loss,
                neither=tally[False, False],
                net=gain - loss,
            )


def write_rows(target, seq):
    seq = list(seq)
    stream = io.StringIO()
    w = csv.DictWriter(stream, fieldnames=seq[0].keys(), lineterminator="\n")
    w.writeheader()
    w.writerows(seq)
    target.write_bytes(stream.getvalue().encode())


def render(where):
    verify()
    where.mkdir(exist_ok=True, parents=True)
    allrows = {v: read(v) for v in VARIANTS}
    for k in (0, 2, 4):
        for r, s in zip(allrows["base"][k], allrows["noisy"][k]):
            assert all(r[key] == s[key] for key in r if key != "variant")
    write_rows(
        where / "counts.csv", (row for v, a in allrows.items() for row in summary(a, v))
    )
    write_rows(
        where / "changes.csv",
        (row for v, a in allrows.items() for row in changes(v, a, v, a)),
    )
    write_rows(
        where / "sensitivity.csv",
        (
            row
            for v, a in allrows.items()
            if v != "base"
            for row in changes("base", allrows["base"], v, a)
        ),
    )
    # One character per start in grid order. 0 = placed. Never infer a trigger from a zero rate.
    payload = {
        v: ["".join(str(LABELS.index(r["outcome"])) for r in vec) for vec in a]
        for v, a in allrows.items()
    }
    return '"use strict";\nconst Outcomes=' + json.dumps(payload, indent=1) + ";\n"


if __name__ == "__main__":
    result = render(DATA)
    (HOME.parent / "web" / "cases.js").write_text(result, encoding="ascii")
    print(
        "Validated", len(VARIANTS) * 224 * 6, "attempts across", len(VARIANTS), "grids"
    )
