# A delivery starts before the sensor

A rigid box is assigned to a conveyor. If it never reaches the sensor in time, can the station claim to have delivered it? This study keeps the denominator fixed while changing the infeed and the information supplied to a parallel-jaw gripper.

**Scope.** An illustrative engineering comparison in a single synthetic scene with known objects, perfect belt speed and one isolated arrival per run. It cannot establish a field success rate, line capacity, real vision accuracy or a safe machine configuration. It is independent of commercial systems.

[Question and prior work](study/intent.md) · [Protocol](study/experiment.md) · [Additional width exercise](study/challenge.md) · [Replay](https://tryu-ai.github.io/conveyor-pick-lab/)

## Main experiment

Four shapes, eight lateral offsets, seven yaws. Every configuration sees all 224 starts. Each gets one crossing event at x ≥ 0.14 m and belt speed. Center targeting aims at y = 0 with zero yaw. Pose targeting uses one lateral and orientation reading at that crossing. No later updates to those two targets.

| Method | Feed | Target | No trigger | No lift | Placed | Placed on three fitting shapes / 168 |
|---|---|---|---:|---:|---:|---:|
| OC | open | center | 0 | 186 | 38 | 36 |
| OP | open | pose | 0 | 0 | 224 | 168 |
| NC | 218 mm | center | 86 | 0 | 138 | 138 |
| NP | 218 mm | pose | 86 | 0 | 138 | 138 |
| WC | 291 mm | center | 18 | 0 | 206 | 158 |
| WP | 291 mm | pose | 18 | 0 | 206 | 158 |

All groups had zero post-lift loss, tray-check failure and numerical-review counts. A 100% conditional placement fraction is undefined for the wide carton alone with 218 mm guides. No such carton crossed. The CSV leaves the conditional cell blank. The primary denominator always includes every assigned arrival.

| From → to | Both deliver | Newly delivered | Lost | Neither |
|---|---:|---:|---:|---:|
| OC → NC | 36 | 102 | 2 | 84 |
| OC → WC | 38 | 168 | 0 | 18 |
| NC → WC | 138 | 68 | 0 | 18 |
| WC → OP | 206 | 18 | 0 | 0 |
| WC → WP | 206 | 0 | 0 | 18 |

With guided feed there are arrivals that never trigger. No pose reading taken at the sensor can affect their approach. In this calibrated scene both guided center controllers already place every arrival they see. The result does not generalize to other jaw spacing, targets, speeds or materials.

### Change one assumption at a time

| Variation | OC | OP | NC | NP | WC | WP |
|---|---:|---:|---:|---:|---:|---:|
| Baseline | 38 | 224 | 138 | 138 | 206 | 206 |
| Integration step 0.5 ms | 38 | 224 | 138 | 138 | 208 | 208 |
| Speed 0.66 m/s | 38 | 224 | 138 | 138 | 210 | 210 |
| Guide friction 0.48 | 38 | 224 | 128 | 128 | 202 | 202 |
| Pad friction 0.30 | 38 | 224 | 138 | 138 | 206 | 206 |
| Bounded pose perturbation | 38 | 224 | 138 | 138 | 206 | 206 |

At higher guide friction WC gains 4 and loses 8. At half step WC and WP gain starts 184 and 209 and lose none. Nothing flips in the reduced pad-friction or perturbed pose grids. The perturbation is deterministic and small enough for this setup to tolerate. None of these variations is a measured distribution. The fast-belt arm still uses the actual speed and adjusts the trigger deadline.

The outcome code `blocked` means no passage by the deadline. It includes late arrivals. `miss` means not securing a qualifying lift. Neither label diagnoses why the failure occurred. See the [gates, thresholds and commissioning disclosure](study/experiment.md). There are no statistical intervals over the designed starts.

## Separate exercise after seeing the grids

Choose one of 14 fixed gaps by most placements on 96 new practice starts. Break ties toward the smaller gap. Then check it on 192 different starts of the **same four shapes**. Friction, speed, offsets and angles vary by start and are held fixed across methods. Every width uses center targeting. The two controls have no guides. The second batch and all scores are public, so a visitor's choice is a game result.

| Width or control | Practice delivered / 96 | Check delivered / 192 | No trigger on check | No lift on check |
|---|---:|---:|---:|---:|
| Open, center | 21 | 47 | 0 | 145 |
| 291 mm | 86 | 173 | 19 | 0 |
| **300 mm, practice winner** | **87** | **174** | **18** | **0** |
| 320 mm | 70 | 144 | 4 | 44 |
| Open, perfect pose | 96 | 192 | 0 | 0 |

300 mm also placed the most among the 14 tested settings on the check batch. Relative to open center, 127 starts improve and none regress. Relative to 320 mm, 31 improve and one regresses. Relative to 291 mm, starts 176 and 182 improve, 179 regresses. At half step 291 mm gains #176 and 300 mm gains #179. At that resolution the totals are 174 and 175. The two open controls are unchanged. A one-carton margin does not support a universal gap recommendation. [All settings by shape](study/results/gap-counts.csv) · [Step changes](study/results/gap-sensitivity.csv)

## Data map and checks

- Six files `study/results/{base,fine,faster,rail,grip,noisy}.csv` contain 1,344 rows each. Keys are variant, ID, guide and policy. ID is local to the grid. `offset` and `shift` use meters, speed uses m/s, and `angle` and `turn` use degrees. `seen_ms = −1` indicates no trigger and blank trigger measurements. `reach_mm` is the final center x. `lift_mm` is peak bottom height measured from the lift checks onward. `pad_ms` is the longest fully loaded sequence while clear at lift. `unheld_ms` is the longest interruption of bilateral loading in the transfer checks. `settled` counts valid final samples out of 26. `overlap_mm` is the worst reported contact overlap.
- `gap-practice.csv` and `gap-check.csv` contain 1,536 and 3,072 rows. `gap-half.csv` repeats 768 trials for the fixed choice, 291 and both open controls. Keys are split, ID and gap. IDs do not refer to the earlier grid. No results from different batches are pooled as independent evidence.
- There are 13,440 labeled rows including sensitivity runs. None crossed the numerical warning gate. The largest recorded overlap is about 5.20 mm, below the 6 mm check but large enough to warrant caution with millimeter differences. The controller was calibrated and no outcome exercises the post-lift loss or unstable tray paths. The tests do not establish that these gates detect every failure.
- 12,672 runs were repeated for replay. All their scalar log fields matched on the recorded platform. The extra 768 half-step challenge checks are tables only. The browser has 3,587,584 frames sampled at 50 Hz plus exact endpoints. Pose precision is 0.1 mm for box and tool translations and 0.2 mm for belt displacement, with rotation components rounded to four decimals. Streams use delta coding and DEFLATE. The web bundle uses hexadecimal strings. The browser interpolates positions and normalizes the quaternion blend. These decoded poses are for inspection. Forces and outcomes use the original state, before rounding.
- The viewer uses an illustrative machine frame, short visible belt window, tape, coloring and trigger indicator. These details have no effect on the simulated objects. The top view hides the overhead carriage. A trial freezes on its last frame.
- Score tables are rebuilt with Python. Independent SQL checks compare all counts and paired margins. Node checks every browser-decoded start and end against its log and tests tray corners of successful transfers. They do not recover contact forces from a movie.

## Reproduction

Recorded with CPython 3.13.18, NumPy 2.5.5 and MuJoCo 4.1.0. Use a fresh virtual environment. Files are local. The Web app has no external dependencies. Run commands from the repository root.

```sh
python -m pip install -r requirements.txt
python study/run.py rerun --variant base
python study/run.py commissioning --commission --variant base --variant fine
python study/run.py rerun
python study/replay.py rerun replayed
python study/challenge.py gaps
python study/challenge.py gaps --replay
python study/bundle.py replayed gaps bundled
python study/export.py 57 WC case57.xml
```

Compare `rerun/*.csv` and `gaps/*.csv` with `study/results/`. Compare `bundled/motion-*.js` with `web/`. The frozen replay scripts output intermediate base64. Bundling verifies framing and pose endpoints against the included CSV rows and converts the compressed streams to hex. Compression output can differ by version. The replay scripts compare scalar fields against the locally supplied rerun CSV before saving frames. If different builds change a verdict, keep the discrepant case. Check solver version, geometry, initial values and raw logs. The protocol digests detect changed inputs locally without attesting when they were created.

To regenerate just the tables and pages from the included rows, run the following.

```sh
python study/analyze.py
python study/compare.py
python build.py
python -m unittest discover -s tests
node tests/check.cjs
node tests/paths.cjs
```

For optional browser QA, install Playwright for Python with Chromium and run `python tests/browser.py`. Use `--channel chrome` to select an installed Chrome. `python tests/cover.py` regenerates the four preview cards in a WebGL-enabled browser.

## Using the worksheet

For each setup, form the fractions of assignments that miss the trigger and that trigger but fail later. Multiply by their respective avoidable losses per item. For simulated inputs, mix the four shape-specific fractions using the entered relative weights. In manual mode, use all assigned arrivals as the denominator. Zero arrivals and inconsistent counts are invalid.

The one-period ceiling on extra fixed spending equals planned volume times the reduction in average loss plus the difference in labor and downtime costs across the planned changes. Subtract the proposed extra fixed cost to get the modeled net. A negative ceiling means even a free change is unfavorable under these assumptions. Use consistent units. Do not count the same time or labor twice. There is no discounting, queueing, damage allowance, financing, cost of false measurements or full model of marginal capacity. Changeover examples are hypothetical. The [reported case of a beverage plant changing lane settings](https://www.packworld.com/trends/controls-machine-components/article/22976101/bottler-cuts-lane-changeover-from-48-adjustment-points-to-two) illustrates why operators may account for setup time separately. No numbers from that facility were used as defaults.
