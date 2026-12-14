"""Rerun one baseline-grid case, verify the CSV, export an MJCF with replay keyframes.

The frames are for inspection, not states to resume contact integration from.
"""

import argparse
import csv
from pathlib import Path
import xml.etree.ElementTree as ET

import mujoco as mj
import numpy as np

from run import attempt, control, GRID, GUIDE, POLICIES, VARIANTS, seal, world
from scene import BOX, start, xml

HERE = Path(__file__).resolve().parent
METHODS = dict(
    zip("OC OP NC NP WC WP".split(), [(g, p) for g in GUIDE for p in POLICIES])
)


def export(case, method, var):
    seal()
    guide, target = METHODS[method]
    result, frames = attempt(case, guide, target, var, True)
    with (HERE / "results" / (var + ".csv")).open(encoding="utf8") as f:
        row = next(
            r
            for r in csv.DictReader(f)
            if int(r["id"]) == case and r["guide"] == guide and r["policy"] == target
        )
    if any(row[k] != str(v) for k, v in result.items()):
        raise ValueError(
            "This rerun differs from the included log. Compare the raw CSV before exporting."
        )
    a = control(*GRID[case - 1], var, target)
    model = world(a.shape, guide, var)
    d = start(model, a.shape, a.speed, a.offset, a.angle)
    root = ET.fromstring(
        xml(
            BOX[a.shape],
            guide,
            dt=model.opt.timestep,
            grip=0.30 if var == "grip" else 1.15,
            guide_mu=0.48 if var == "rail" else 0.24,
        )
    )
    section = ET.SubElement(root, "keyframe")

    def fmt(q):
        return " ".join(format(x, ".17g") for x in q)

    for i, frame in enumerate(frames):
        stamp = min(i * 20, result["elapsed_ms"])
        # Only key 0 includes the release velocity and actuator commands.
        fields = {
            "name": f"frame_{i:04d}",
            "time": format(stamp / 1000, ".10g"),
            "qpos": fmt(frame),
        }
        if i == 0:
            fields.update(qvel=fmt(d.qvel), ctrl=fmt(d.ctrl))
        ET.SubElement(section, "key", fields)
    ET.indent(root, space="  ")
    text = ET.tostring(root, encoding="unicode") + "\n"
    check = mj.MjModel.from_xml_string(text)
    assert len(frames) == check.nkey
    np.testing.assert_allclose(check.key_qpos, frames, atol=1e-12, rtol=0)
    np.testing.assert_allclose(check.key_ctrl[0], d.ctrl, atol=1e-12)
    np.testing.assert_allclose(check.key_qvel[0], d.qvel, atol=1e-12)
    assert np.all(np.diff(check.key_time) > 0)
    return text, result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("case", type=int, help="1–224")
    parser.add_argument("method", choices=METHODS)
    parser.add_argument("file", type=Path, help="New .xml file")
    parser.add_argument("--variant", default="base", choices=VARIANTS)
    args = parser.parse_args()
    if not 1 <= args.case <= 224 or args.file.suffix.lower() != ".xml":
        parser.error("Choose a case from 1 to 224 and a new .xml destination")
    text, stats = export(args.case, args.method, args.variant)
    with args.file.open("x", encoding="ascii") as f:
        f.write(text)
    print(
        args.file.name,
        args.case,
        args.method,
        args.variant,
        stats["outcome"],
        stats["elapsed_ms"],
        "ms",
    )
