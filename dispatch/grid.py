"""Replay measured delays by indexing this checked table of interventions."""

import argparse
import csv
from concurrent.futures import ProcessPoolExecutor
from collections import Counter
from pathlib import Path

from checker import divert
from cycle import Input, run
from scene import setup
from scheme import PERIOD, MAX_TICK, CASES, SPEEDS, SHIFTS
from run_series import check_plan

VARIANTS = {
    "base": (SPEEDS[0], 1000),
    "fast": (SPEEDS[1], 1000),
    "fine": (SPEEDS[0], 500),
}
HERE = Path(__file__).resolve().parent


def init_case(variant, case):
    speed, step = VARIANTS[variant]
    shape, mm, yaw = CASES[case]
    return setup(shape, "open", dt=step / 1e6), Input(
        shape, mm / 1000, yaw, speed / 1000
    )


def grid(unit):
    variant, case = unit
    model, trial = init_case(variant, case)
    speed, step = VARIANTS[variant]
    shape, mm, yaw = CASES[case]
    # Derive the lead from two gates sampled by the controller.
    original, old = run(model, trial, "pose", True)
    base, zero = divert(model, trial, 0, False, True, SHIFTS[1])
    assert old == zero and all(
        base[k] == original[k] for k in set(base) & set(original)
    )
    assert base["seen_ms"] >= base["read_ms"] >= 0
    start, early = base["seen_ms"], (base["seen_ms"] - base["read_ms"]) // PERIOD
    records = []
    for follow in (False, True):
        for tick in range(MAX_TICK + 1):
            compare = (not follow and tick in (0, 1, 18, 47, 77, 125)) or tick == 0
            result, frames = divert(model, trial, tick, follow, compare)
            assert result["read_ms"] == result["seen_ms"] == start
            assert result["action_ms"] == start + tick * PERIOD
            if tick == 0:
                assert frames == old
            if compare:
                earlier, positions = divert(
                    model, trial, tick + early, follow, True, SHIFTS[1]
                )
                assert frames == positions
                assert earlier.pop("read_ms") == base["read_ms"]
                assert earlier == {k: v for k, v in result.items() if k != "read_ms"}
            records.append(
                dict(
                    case=case + 1,
                    shape=shape,
                    lateral_mm=mm,
                    yaw_deg=yaw,
                    speed_mm_s=speed,
                    step_us=step,
                    advance_ticks=early,
                    follow=int(follow),
                    lag_ticks=tick,
                    **result,
                )
            )
    return records


def write(folder, variant, workers):
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / (variant + ".csv")
    if path.exists():
        raise FileExistsError(path)
    jobs = [(variant, i) for i in range(len(CASES))]
    arr = []
    with ProcessPoolExecutor(max_workers=workers) as pool:
        for i, part in enumerate(pool.map(grid, jobs), 1):
            arr.extend(part)
            print(variant, "completed", i, "of", len(jobs), flush=True)
    with path.open("x", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(arr[0]), lineterminator="\n")
        w.writeheader()
        w.writerows(arr)
    print(variant, len(arr), Counter(r["outcome"] for r in arr), flush=True)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--output", type=Path, default=HERE / "rerun")
    p.add_argument("--workers", type=int, default=2, choices=range(1, 9))
    p.add_argument("--variant", choices=VARIANTS)
    a = p.parse_args()
    check_plan()
    for v in [a.variant] if a.variant else VARIANTS:
        write(a.output, v, a.workers)
