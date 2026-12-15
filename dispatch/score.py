"""Score stored calls against measured counterfactuals. Only the standard library is required."""

import argparse
from collections import Counter
import csv
from dataclasses import dataclass
from itertools import product
import json
import math
from pathlib import Path
from statistics import median

from recipe import HERE, PINS, canonical, make_requests, schedule, validate_files
from notes import library, sheets
from scheme import CASES, MAX_TICK, MODES, PERIOD, PLANS, request_outcome, tick_after
from run_series import check_plan

ARM = ("placed", "blocked", "miss", "lost", "tray", "inspect")
CATEGORIES = ("invalid", "timeout", "omitted", "wrong_call", "passed", *ARM)
OK = {"passed", "placed"}
VARIANTS = {"base": (440, 1000), "fast": (660, 1000), "fine": (440, 500)}


@dataclass(frozen=True)
class Call:
    uid: str  # layout + intent for images, intent for text
    request: str
    lang: str
    group: str
    old: str
    expect: str
    raw: str
    ns: int
    prompt_tokens: int


def rows(path):
    with Path(path).open("r", encoding="utf-8", newline="") as f:
        yield from csv.DictReader(f)


def keys():
    result = {}
    for d in sheets():
        for m in MODES[:3]:
            result[f"{d.id}-{m}"] = (d.id, d.note, "Y" if d.fields()["old"] else "N")
    plain = [t for t in make_requests() if t.mode == "text"]
    for t, n in zip(plain, library(), strict=True):
        assert t.note == n.text
        result[t.id] = (t.id, n, "")
    assert set(result) == {q.id for q in make_requests()}
    return result


def load_sheet(path, key, block):
    truth = keys()
    data = list(rows(path / f"{key}-{block}.csv"))
    assert len(data) == 464
    modes = {k: [] for k in MODES}
    for kind, subset in [("warm", data[:16]), ("test", data[16:])]:
        for i, (r, req) in enumerate(
            zip(subset, schedule(block, kind == "warm"), strict=True)
        ):
            assert (
                r["phase"],
                r["model"],
                int(r["block"]),
                int(r["seq"]),
                r["request"],
                r["source"],
            ) == (kind, key, block, i + 1, req.id, req.mode)
            raw = json.loads(r["token_json"])
            assert (
                type(raw) is str
                and int(r["generated"]) in (0, 1)
                and canonical(raw) == r["decision"]
            )
            ns, tokens = int(r["elapsed_ns"]), int(r["prompt_tokens"])
            assert ns > 0 and tokens > 0
            if kind == "test":
                uid, n, old = truth[req.id]
                modes[req.mode].append(
                    Call(uid, req.id, n.lang, n.group, old, n.expect, raw, ns, tokens)
                )
    for m, arr in modes.items():
        arr.sort(key=lambda v: v.uid)
        assert len({t.uid for t in arr}) == len(arr) == (64 if m == "text" else 128)
        assert Counter(t.expect for t in arr) == {
            "Y": len(arr) // 2,
            "N": len(arr) // 2,
        }
    return modes


def observe(path):
    return {(key, b): load_sheet(path, key, b) for key, b in product(PINS, range(1, 4))}


def load_motion(path, variant):
    matrix = {}
    lead = {}
    for r in rows(path / f"{variant}.csv"):
        case = int(r["case"])
        f = int(r["follow"])
        t = int(r["lag_ticks"])
        assert (int(r["speed_mm_s"]), int(r["step_us"])) == VARIANTS[variant]
        assert 1 <= case <= len(CASES) and f in (0, 1) and 0 <= t <= MAX_TICK
        assert (r["shape"], int(r["lateral_mm"]), int(r["yaw_deg"])) == CASES[case - 1]
        assert int(r["action_ms"]) == int(r["seen_ms"]) + t * PERIOD
        assert int(r["elapsed_ms"]) >= int(r["action_ms"])
        assert r["outcome"] in ARM and (case, f, t) not in matrix
        matrix[case, f, t] = r["outcome"]
        early = int(r["advance_ticks"])
        assert 0 < early < MAX_TICK and lead.setdefault(case, early) == early
    assert len(matrix) == len(CASES) * 2 * (MAX_TICK + 1)
    assert all(matrix[i, 0, 0] == matrix[i, 1, 0] for i in lead)
    return matrix, dict(sorted(lead.items()))


def motion(path):
    return {v: load_motion(path, v) for v in VARIANTS}


def classify(calls, strict):
    times = sorted(x.ns for x in calls)
    n = len(times)
    return dict(
        requests=n,
        positive=sum(x.expect == "Y" for x in calls),
        labels=sum(canonical(x.raw, strict) == x.expect for x in calls),
        unresolved=sum(canonical(x.raw, strict) == "?" for x in calls),
        p50_ms=round(median(times) / 1e6, 6),
        p95_ms=round(times[math.ceil(0.95 * n) - 1] / 1e6, 6),
        max_ms=round(max(times) / 1e6, 6),
    )


def evaluate(calls, plant, plan, strict=False):
    matrix, lead = plant
    flags = {}
    tallies = Counter()
    wrong_placed = 0
    for r in calls:
        y = canonical(r.raw, strict)
        for pose, ahead in lead.items():
            tick = tick_after(r.ns, plan, ahead)
            arm = matrix[pose, int(plan == "track"), tick] if tick <= MAX_TICK else ""
            name = request_outcome(r.expect, y, tick, arm)
            flags[r.uid, pose] = name in OK
            tallies[name] += 1
            if name == "wrong_call" and arm == "placed":
                wrong_placed += 1
    total = len(flags)
    clean = sum(flags.values())
    assert total == sum(tallies.values()) == len(calls) * len(CASES)
    assert clean == tallies["placed"] + tallies["passed"]
    assert not set(tallies).difference(CATEGORIES)
    return dict(
        attempts=total,
        clean=clean,
        **{k: tallies[k] for k in CATEGORIES},
        wrong_placed=wrong_placed,
    ), flags


def delta(a, b):
    assert a.keys() == b.keys()
    gain = sum(not a[k] and v for k, v in b.items())
    loss = sum(a[k] and not v for k, v in b.items())
    assert sum(b.values()) - sum(a.values()) == gain - loss
    return dict(pairs=len(a), gained=gain, lost=loss, net=gain - loss)


def score(data, plants):
    totals = []
    cross = []
    for (model, b), d in data.items():
        for strict, (variant, plant) in product((False, True), plants.items()):
            context = dict(
                model=model,
                block=b,
                parser="strict" if strict else "normal",
                variant=variant,
            )
            flags = {}
            for mode, calls in d.items():
                labels = classify(calls, strict)
                for plan in PLANS:
                    outcome, flags[mode, plan] = evaluate(calls, plant, plan, strict)
                    totals.append(
                        dict(**context, source=mode, plan=plan, **labels, **outcome)
                    )
            for m in MODES:
                for p in ("instant", "track", "early"):
                    cross.append(
                        dict(
                            **context,
                            a=f"{m}/stale",
                            b=f"{m}/{p}",
                            **delta(flags[m, "stale"], flags[m, p]),
                        )
                    )
            for p in PLANS:
                for m in ("crop", "half"):
                    cross.append(
                        dict(
                            **context,
                            a=f"full/{p}",
                            b=f"{m}/{p}",
                            **delta(flags["full", p], flags[m, p]),
                        )
                    )
    return totals, cross


def save(path, data):
    with path.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(data[0]), lineterminator="\n")
        w.writeheader()
        w.writerows(data)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--requests", type=Path, default=HERE / "requests")
    p.add_argument("--motion", type=Path, default=HERE / "motion")
    p.add_argument("--output", type=Path, default=HERE / "rerun")
    opts = p.parse_args()
    check_plan()
    validate_files(HERE / "sheets")
    data = observe(opts.requests)
    plants = motion(opts.motion)
    totals, cross = score(data, plants)
    opts.output.mkdir(parents=True, exist_ok=True)
    save(opts.output / "counts.csv", totals)
    save(opts.output / "paired.csv", cross)
    print(len(totals), "rows", len(cross), "paired comparisons")
    for row in totals:
        if (row["block"], row["parser"], row["variant"], row["plan"]) == (
            1,
            "normal",
            "base",
            "stale",
        ):
            print(*(row[k] for k in ("model", "source", "labels", "clean", "attempts")))


if __name__ == "__main__":
    main()
