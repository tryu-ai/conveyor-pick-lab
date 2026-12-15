"""Pack the recorded requests and measured delay table for offline use. Standard library."""

import argparse
import json
from hashlib import sha256
from pathlib import Path

from notes import sheets, library
from recipe import validate_files, PINS, HERE
from scheme import MODES, CASES, PERIOD, MAX_TICK
from score import check_plan, observe, motion, ARM, VARIANTS, score, rows

PIN = "85c0398a046c7b218e7b9e5adf8a1915bc9c56118c3dc32971f455deac9f3083"


def check_table(name, records):
    actual = list(rows(HERE / "metrics" / (name + ".csv")))
    if len(actual) != len(records):
        raise ValueError(name)
    for raw, record in zip(actual, records):
        if raw != {k: str(v) for k, v in record.items()}:
            raise ValueError(name + " differs. Recalculate metrics first.")


def assemble():
    if not __debug__:
        raise ValueError("Use Python without -O to keep protocol checks active")
    if sha256((HERE / "plan.sha256").read_bytes()).hexdigest() != PIN:
        raise ValueError("Check protocol")
    check_plan()
    validate_files(HERE / "sheets")
    calls = observe(HERE / "requests")
    plants = motion(HERE / "motion")
    totals, cross = score(calls, plants)
    check_table("counts", totals)
    check_table("paired", cross)
    lookup = {n.id: (n.note, n.layout) for n in sheets()}
    for n in library():
        lookup[sha256(f"note-1/{n.id}".encode()).hexdigest()[:12] + "-text"] = (n, "")

    def meta(c):
        n, layout = lookup[c.uid]
        return dict(
            uid=c.uid,
            lang=c.lang,
            group=c.group,
            expect=c.expect,
            old=c.old,
            layout=layout,
            text=n.text,
            pair=n.pair,
        )

    first = calls["q350", 1]
    meta_list = {
        "sheet": [meta(c) for c in first["full"]],
        "text": [meta(c) for c in first["text"]],
    }
    trials = {k: [] for k in PINS}
    for (key, block), by_source in calls.items():
        sample = {}
        for source in MODES:
            group = meta_list["text" if source == "text" else "sheet"]
            if group != [meta(t) for t in by_source[source]]:
                raise ValueError("request order")
            sample[source] = [[t.raw, t.ns, t.prompt_tokens] for t in by_source[source]]
        assert len(trials[key]) == block - 1
        trials[key].append(sample)
    tracks = {}
    for variant, (matrix, advance) in plants.items():
        tracks[variant] = dict(
            speed=VARIANTS[variant][0],
            step=VARIANTS[variant][1],
            lead=list(advance.values()),
            outcomes=[
                [
                    "".join(
                        str(ARM.index(matrix[i, f, t])) for t in range(MAX_TICK + 1)
                    )
                    for f in (0, 1)
                ]
                for i in advance
            ],
        )
    data = dict(
        period=PERIOD,
        last=MAX_TICK,
        cases=CASES,
        arm=ARM,
        metadata=meta_list,
        trials=trials,
        plants=tracks,
    )
    return (
        json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        + "\n"
    )


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--output", type=Path, default=HERE / "evidence.json")
    args = cli.parse_args()
    args.output.write_text(assemble(), encoding="utf-8", newline="\n")
    print("Packed", args.output.name)
