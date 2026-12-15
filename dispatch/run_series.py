"""Run three rotated blocks, each with a fresh interpreter per model."""

from pathlib import Path
import argparse
import subprocess
import sys
from recipe import ORDER, HERE
from hashlib import sha256


def check_plan():
    for s in (HERE / "plan.sha256").read_text().splitlines():
        expected, k = s.split("  ", 1)
        if sha256((HERE / k).read_bytes()).hexdigest() != expected:
            raise RuntimeError(f"Inputs changed: {k}")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--weights", type=Path, required=True)
    p.add_argument("--output", type=Path, default=HERE / "rerun")
    p.add_argument("--block", type=int, choices=[1, 2, 3])
    args = p.parse_args()
    check_plan()
    for block, keys in enumerate(ORDER, 1):
        if args.block and args.block != block:
            continue
        for k in keys:
            subprocess.run(
                [
                    sys.executable,
                    str(HERE / "measure.py"),
                    k,
                    str(block),
                    "--weights",
                    str(args.weights),
                    "--output",
                    str(args.output),
                ],
                check=True,
            )
