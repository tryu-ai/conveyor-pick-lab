# Before the Pick

[New experiment · The belt won’t wait](https://tryu-ai.github.io/conveyor-pick-lab/dispatch/) — What if the arm catches up with a wrong decision? Watch two synchronized picks, replay three CSV columns or [compare two systems on deadlines alone](https://tryu-ai.github.io/conveyor-pick-lab/dispatch/deadline/). [Study and data](dispatch/README.md).

**Three setups deliver 100% of what reaches the sensor. One misses 86 of the 224 arrivals.** Scrub the same carton through three simulated workcells. Change the denominator, move the guides, or replace example counts with yours.

[Open the replay](https://tryu-ai.github.io/conveyor-pick-lab/) · [Play the gap challenge](https://tryu-ai.github.io/conveyor-pick-lab/gap/) · [Compare costs](https://tryu-ai.github.io/conveyor-pick-lab/#cost) · [中文](README.zh.md)

[![Three simulated conveyor cells deliver 138, 206 and 224 cartons](preview.png)](https://tryu-ai.github.io/conveyor-pick-lab/)

Each run starts with one rigid carton on a driven conveyor. A two-jaw gripper must lift the carton by contact, carry it, let go and leave it settled in the tray. The camera view is drawn from the recorded MuJoCo state. No adhesive, grasp flag, or snapping the object to the hand.

| Infeed and target | Triggered | Delivered among triggered | Delivered among assigned |
|---|---:|---:|---:|
| No guides, center | 224 | 38 / 224 | 38 / 224 |
| 218 mm guides, center | 138 | 138 / 138 | 138 / 224 |
| 291 mm guides, center | 206 | 206 / 206 | 206 / 224 |
| No guides, perfect pose once | 224 | 224 / 224 | 224 / 224 |

Those are **synthetic stress cases**. All setups know the crossing time and belt speed. Pose targeting also gets a noiseless lateral position and yaw once. There is no vision model. The wide carton is too large to fit the narrow exit upright. Exclude that shape everywhere and the last three totals become 138, 158 and 168 out of 168.

## Three ways to use it

- **Audit a claim.** [Carton #57](https://tryu-ai.github.io/conveyor-pick-lab/#batch=base&id=57&a=2&b=4&c=1&den=seen&ms=3470) fits the narrow opening in principle. Try “All arrivals”. Compare [a case where guides make things worse](https://tryu-ai.github.io/conveyor-pick-lab/#batch=base&id=193&a=0&b=2&c=4&ms=3600), or inspect #184 at [1 ms](https://tryu-ai.github.io/conveyor-pick-lab/#batch=base&id=184&a=4&b=5&c=1&ms=3344) and [0.5 ms](https://tryu-ai.github.io/conveyor-pick-lab/#batch=fine&id=184&a=4&b=5&c=1&ms=3344).
- **Make a choice before seeing the next batch.** [Set one exit width](https://tryu-ai.github.io/conveyor-pick-lab/gap/) on 96 practice starts. Keep it for 192 new arrivals of the same shapes. See which cartons get through but miss the lift. The public answer key allows retries.
- **Test the economics.** In the [cost worksheet](https://tryu-ai.github.io/conveyor-pick-lab/#cost), replace the simulation with six aggregate counts from two comparable trials. Price an upstream timeout separately from a later failure. Include changeover time and labor if relevant. Print a one-page scenario. No backend, account, telemetry, or upload. Counts and costs are excluded from shared replay links. Use no identifying or confidential inputs.

## Run or inspect

Open `index.html` from a complete copy in a current browser, or run `python -m http.server 8080 --bind 127.0.0.1` from this folder. WebGL 2 has a Canvas fallback. Compressed motion needs `DecompressionStream`. Summary data and methods are readable with JavaScript off. Only the selected batch of poses is loaded.

[Study and reproduction](STUDY.md) · [Stage counts](study/results/counts.csv) · [What changed item by item](study/results/changes.csv) · [Widths](study/results/gap-counts.csv) · [Scene](study/scene.py) · [Outcome gates](study/cycle.py)

```sh
python -m unittest discover -s tests
node tests/check.cjs
node tests/paths.cjs
```

Python 3.11+ and Node 22+ are sufficient for these checks. To rerun a case in a separate virtual environment, use the pinned simulator dependencies.

```sh
python -m pip install -r requirements.txt
python study/export.py 57 WC case57.xml
```

The resulting MJCF contains display keyframes. Select key 0 for the release pose. The default unkeyed pose does not initialize this scene. Keyframes alone do not implement the controller.

## Where this stops

Calibration, known cartons and an easy controller schedule favor successful lifts. No back-to-back flow, soft bags, damage model, field calibration or hardware validation. Never use these dimensions as settings for a real installation. The point is to ask for the number assigned, count failures before the sensor, and test a proposed intervention on the same arrivals.

A useful counterexample is a **synthetic** case where a different feed changes the decision. Include the gap, shape, stage that changed, and replay link. Please keep facility logs and personal information out of public issues.

Original code, graphics and synthetic logs under [Apache 2.0](LICENSE). See [NOTICE](NOTICE) for production and dependency notes.
