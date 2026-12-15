"""Cross-check both example batches using Decimal and an optional pinned reference ledger."""

from collections import Counter
import argparse
import csv
from decimal import Decimal
from hashlib import sha256
from pathlib import Path

HERE = Path(__file__).resolve().parent
LEDGER = "957d9d63202d600c9be1cc178bc328864f41dce8db3f4133db820205c03e41a6"
BATCHES = {
    "first": (
        "4f2abfb04c7a33f4ac60f1a8371152bfd8b0d3d32e3e127bad1cce7e501b77f3",
        (176, 235),
        (171, 142, 104, 67, 38, 79),
        ("71.165", "243.714", "243.828"),
    ),
    "fresh": (
        "879dad06d20259c39714cd874ef1037f9e4f4f3f615d822c93ce02801c99612c",
        (163, 230),
        (160, 106, 82, 78, 24, 104),
        ("72.206", "246.134", "246.196"),
    ),
}


def require(x, msg):
    if not x:
        raise ValueError(msg)


def read(path, digest):
    require(sha256(path.read_bytes()).hexdigest() == digest, "check file hash")
    with path.open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def check(batch, ledger):
    digest, correct, score, bounds = BATCHES[batch]
    rows = read(HERE / f"{batch}.csv", digest)
    ids = {r["id"] for r in rows}
    require(len(ids) == len(rows) == 288, "job pair count")
    sides = []
    for prefix, model in zip("ab", "mb"):
        flags = {r["id"]: int(r["ok_" + prefix]) for r in rows}
        if ledger is not None:
            expected = [
                r for r in ledger if r["batch"] == batch and r["model"] == model
            ]
            require(
                len(expected) == 288
                and {r["case_id"]: int(r["correct"]) for r in expected} == flags,
                "reference mapping",
            )
            require(all(r["fence"] == "0" for r in expected), "check format flags")
        side = {r["id"]: Decimal(r["ms_" + prefix]) for r in rows if flags[r["id"]]}
        sides.append(side)
    a, b = sides
    require((len(a), len(b)) == correct, "correctness totals")

    def hits(side, t):
        return {k for k, when in side.items() if when <= t}

    ma, mb = [hits(s, 200) for s in sides]
    result = (
        len(ma),
        len(mb),
        len(ma & mb),
        len(ma - mb),
        len(mb - ma),
        len(ids - ma - mb),
    )
    require(score == result, "200 ms pairs")
    # All measured times, including wrong answers. Check leadership by scanning at each one.
    timeline = {Decimal(r["ms_" + k]) for k in "ab" for r in rows}
    changes = []
    prev = 0
    for t in sorted(timeline):
        diff = len(hits(a, t)) - len(hits(b, t))
        lead = (diff > 0) - (diff < 0)
        if lead != prev:
            changes.append((str(t), lead))
            prev = lead
    require(changes == list(zip(bounds, [1, 0, -1])), "boundary sweep")
    # A single task family can dominate the crossover. Make the mix visible.
    families = Counter(k.split("-")[0] for k in ids)
    print(batch, "n", len(ids), "at 200 ms", score, "changes", changes)
    for family in sorted(families):
        subset = {k for k in ids if k.split("-")[0] == family}
        print(
            " ",
            family,
            len(subset),
            len(ma & subset),
            len(mb & subset),
            len(a.keys() & subset),
            len(b.keys() & subset),
        )


def check_split():
    import io

    published = (HERE / "batches.csv").read_text(encoding="utf-8")
    rows = list(csv.DictReader(io.StringIO(published)))
    require(len(rows) == len({r["id"] for r in rows}) == 576, "two-batch join")
    for name, part in [("first", "fit"), ("fresh", "test")]:
        base = read(HERE / f"{name}.csv", BATCHES[name][0])
        subset = [r for r in rows if r["phase"] == part]
        require(len(base) == len(subset) == 288, "batch size")
        for orig, r in zip(base, subset):
            require(
                orig.items() <= r.items() and r["group"] == orig["id"].split("-")[0],
                "batch data",
            )
    for deadline, want in [
        (200, (160, 106, 160, None)),
        (250, (162, 177, 192, Decimal("46.684"))),
    ]:

        def ok(r, k, extra=0):
            return r["ok_" + k] == "1" and Decimal(r["ms_" + k]) + extra <= deadline

        old = [r for r in rows if r["phase"] == "fit"]
        new = [r for r in rows if r["phase"] == "test"]
        pick = {
            g: max("ab", key=lambda k: sum(ok(r, k) for r in old if r["group"] == g))
            for g in {r["group"] for r in old}
        }
        single = [sum(ok(r, k) for r in new) for k in "ab"]

        def hits(extra):
            return sum(ok(r, pick[r["group"]], extra) for r in new)

        # Verify the maximal extra time using a monotone search in integer nanoseconds.
        lo, hi = -1, (deadline + 1) * 1000000
        while hi - lo > 1:
            mid = (lo + hi) // 2
            if hits(Decimal(mid) / 1000000) > max(single):
                lo = mid
            else:
                hi = mid
        result = (*single, hits(0), Decimal(lo) / 1000000 if lo >= 0 else None)
        require(result == want, "earlier-batch choice")
        print("test at", deadline, "ms", result)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--ledger", type=Path, help="Optional pinned runs.csv from Rollout Weight"
    )
    path = parser.parse_args().ledger
    ledger = read(path, LEDGER) if path else None
    for name in BATCHES:
        check(name, ledger)
    check_split()
