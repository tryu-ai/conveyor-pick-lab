"""Run the locked grid. Requires MuJoCo, NumPy and Python 3.11+."""

from pathlib import Path
from itertools import product
from functools import lru_cache
import argparse
import csv
import hashlib
import time
from scene import BOX, GUIDE, setup
from cycle import Input, run

HERE = Path(__file__).resolve().parent
POLICIES = ("center", "pose")
OFFSETS = (-185, -135, -85, -35, 35, 85, 135, 185)
ANGLES = (-54, -36, -18, 0, 18, 36, 54)
GRID = tuple(product(BOX, OFFSETS, ANGLES))
VARIANTS = ("base", "fine", "faster", "rail", "grip", "noisy")
LABELS = ("placed", "blocked", "miss", "lost", "tray", "inspect")
COMMISSION = ((0, 0), (24, -17), (-73, 23), (114, 0), (148, -32), (-159, -31))
assert not (set(product(OFFSETS, ANGLES)) & set(COMMISSION))
assert len(GRID) == 224


def seal():
    for line in (HERE / "experiment.sha256").read_text().splitlines():
        h, file = line.split("  ", 1)
        if hashlib.sha256((HERE / file).read_bytes()).hexdigest() != h:
            raise RuntimeError("experiment file changed — " + file)


def control(shape, mm, deg, variant, policy):
    perturb = (0.0, 0.0)
    if variant == "noisy" and policy == "pose":
        key = f"perturb-01/{shape}/{mm}/{deg}".encode("ascii")
        b = hashlib.sha256(key).digest()
        perturb = tuple(
            (int.from_bytes(b[i : i + 4], "big") / (2**32 - 1) * 2 - 1) * scale
            for i, scale in [(0, 0.024), (4, 8)]
        )
    return Input(shape, mm / 1000, deg, 0.66 if variant == "faster" else 0.44, *perturb)


@lru_cache(maxsize=12)
def world(shape, guide, variant):
    return setup(
        shape,
        guide,
        dt=0.0005 if variant == "fine" else 0.001,
        grip=0.30 if variant == "grip" else 1.15,
        guide_mu=0.48 if variant == "rail" else 0.24,
    )


def attempt(n, guide, policy, variant, record=False):
    assert 1 <= n <= len(GRID) and variant in VARIANTS
    trial = control(*GRID[n - 1], variant, policy)
    return run(world(trial.shape, guide, variant), trial, policy, record)


def measure(variant, examples=False):
    use = list(product(BOX, COMMISSION)) if examples else GRID
    for n, condition in enumerate(use, 1):
        for guide, policy in product(GUIDE, POLICIES):
            if examples:
                shape, (mm, deg) = condition
                r, _ = run(
                    world(shape, guide, variant),
                    control(shape, mm, deg, variant, policy),
                    policy,
                )
            else:
                r, _ = attempt(n, guide, policy, variant)
            assert r["outcome"] in LABELS
            yield dict(variant=variant, id=n, guide=guide, **r)


def save(path, rows):
    with path.open("w", encoding="utf8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=rows[0].keys(), lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "dest", type=Path, help="Output directory, compare with the supplied results"
    )
    parser.add_argument("--variant", choices=VARIANTS, action="append")
    parser.add_argument("--commission", action="store_true")
    args = parser.parse_args()
    seal()
    args.dest.mkdir(exist_ok=True, parents=True)
    for variant in args.variant or VARIANTS:
        now = time.perf_counter()
        rows = list(measure(variant, args.commission))
        assert len(rows) == (144 if args.commission else 1344)
        save(args.dest / (variant + ".csv"), rows)
        print(variant, len(rows), round(time.perf_counter() - now, 1), "s", flush=True)
