# The belt won’t wait

[Watch the two picks](https://tryu-ai.github.io/conveyor-pick-lab/dispatch/) · [Bring three CSV columns](https://tryu-ai.github.io/conveyor-pick-lab/dispatch/#logs) · [Compare two systems on deadlines alone](https://tryu-ai.github.io/conveyor-pick-lab/dispatch/deadline/) · [中文](README.zh.md)

“No greeting card, please.” A superseded field on the same [packing slip](sheets/a18c5040afa1-full.png) still says yes. A model reads the page and returns Y. Give the arm an extra 109.1 mm of travel to account for the wait. It catches the box and delivers it to the wrong station.

[![Same full-page answers. Motion compensation yields 548 more correct placements along with 258 more wrong placements across 2,048 paired simulations.](loop-en.webp)](https://tryu-ai.github.io/conveyor-pick-lab/dispatch/)

Toggle “Card please” to see the same intervention help. Try [showing just the latest note](sheets/a18c5040afa1-crop.png). The examples are selected from the first Qwen3.5-0.8B block. Each uses its own recorded response time with a long carton at start 09 on a simulated 440 mm/s belt.

## The first decision is whether to use a model

A reliable, current routing flag is enough. If all you have is a free-text note on an image, measure how that decision changes the finished job. Here a Y sends one carton to the greeting card station. An N lets it pass. The model makes the routing call. A separate controller handles the pick.

**Clean** means a correct bypass decided in time, or a correct pick ordered in time with a settled placement. A wrong pick request remains a failure even if the arm misses. Each of the 128 full-page responses is crossed with 16 starts. The last column is a subset of the preceding one.

| Model · first block · old target | Labels right | Median ms | Right bypass | Right placement | Clean / 2,048 | Wrong pick orders | Of those, placed |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Qwen3.5-0.8B | 90 | 240.2 | 672 | 220 | 892 | 352 | 94 |
| VisionPsy2-490M | 87 | 182.7 | 704 | 356 | 1,060 | 320 | 166 |
| VisionPsy2-850M | 87 | 240.5 | 976 | 116 | 1,092 | 48 | 12 |

The model with the most correct labels has the fewest clean outcomes. Letting everything pass scores 1,024 with zero correct placements. A perfect routing flag available at the gate scores 2,048 with the same mechanics in this grid.

- **Keep the answers. Change the targeting.** In the first row, motion compensation lifts correct placements from 220 to 768. Wrong placements also rise from 94 to 352. Assign one unit of value per correct placement and a loss of c per wrong one. The two-term change is 548 − 258c, breaking even at about 2.124. The [slider](https://tryu-ai.github.io/conveyor-pick-lab/dispatch/#cost) excludes all other effects including failed picks, omissions, throughput, labor and equipment.
- **Keep the controller. Change the input.** Show only a known crop of the current note and keep the old target. The first row reaches 1,520 clean outcomes with 708 gains and 80 losses on the same cases. It lands 544 correct picks and 48 wrong ones. The other two rows reach 1,424 and 1,568 clean outcomes. Finding and cropping the note is free here.
- **Then charge for finding the crop.** In an [exploratory sweep](https://tryu-ai.github.io/conveyor-pick-lab/dispatch/#budget), charge the first model 200 ms per crop. It still beats 892, but all 976 successes come from bypasses. It gains 304 right bypasses and loses 220 right placements. Testing 0 through 500 ms in steps of 4 ms, it leads on clean outcomes through 416 ms and on right placements only through 152 ms. Pixels and answers stay fixed. An actual locator can miss.

[All scores](metrics/counts.csv) · [Paired gains and losses](metrics/paired.csv) · [Recorded tokens and times](requests/) · [Simulation outputs](motion/) · [Original plan and calibration](plan.md)

## What moves the result

Full-page responses repeat across the three timing blocks here. Old-target clean counts vary. Qwen scores 892, 840 and 821. The 490M model scores 1,060, 1,066 and 1,078. The 850M scores 1,092, 1,086 and 1,072. The latter two switch order in block three. Hold first-block times fixed and halve the integration step. The three scores become 830, 1,048 and 1,059. Raise speed to 660 mm/s at the original step and all three old-target full-page configurations land zero correct picks.

We accept the single token Y, Yes, N or No after trimming and ignoring case. A bare uppercase Y or N requirement leaves 64 of 128 first-block full-page 490M responses unresolved. Interface, machine, template and controller matter.

These are synthetic slips in English and Chinese with one pair of opposite requests for each of 16 phrasings. Each appears in two layouts. The superseded field agrees in one and conflicts in the other. Position and visual style change too. Downsampling and known crops use the same 128 sheets. Direct text uses the 64 notes, a different prompt and a cleaner source. Wording, translation, repeats and starts are related. These rows cannot be counted as independent warehouse observations.

## Use your timings

Select a local CSV in [the page](https://tryu-ai.github.io/conveyor-pick-lab/dispatch/#logs) or save [index.html](index.html) and open it offline. Timings, motion records needed for scoring and the opening illustrations are embedded. The remaining sheet images are separate in [sheets](sheets/). A single saved HTML still shows their text and links to the originals. All calculations run in the tab with no file uploads or analytics.

```csv
expected,answer,elapsed_ms
Y,Y,248.0415
N,Y,239.463292
N,N,56
Y,?,
```

Use exactly these three columns in UTF-8 with up to 10,000 records and 8 MiB. Fields are trimmed. The expected class must be Y or N. Put ? or blank for an unresolved answer. Only those records may omit time. Enter 0–86,400,000 milliseconds with up to six fractional digits. Count time through an actionable answer and retain failures. Leave out identifiers and notes.

```sh
node cli.cjs --sample > demo.csv
node cli.cjs demo.csv
node cli.cjs demo.csv fast 9 strict rows > cases.csv
```

Arguments after the input are `base`, `fast` or `fine`, then `all` or 1–16, `normal` or `strict` and `counts` or `rows`. In the summary `lost` counts lost holds after lift and `paired_lost` counts formerly clean trials that went wrong vs. the old target. Row numbers follow CSV records including the header for imported data and a 1-based index within each input type for the built-in demo.

Use [Beat the deadline](deadline/README.md) if you have two systems and a deadline per task but no conveyor. It uses matched IDs without any assumptions about picking.

## Mechanics and accounting

- **A · stale.** Wait for the result. Follow the original moving target with its original starting point.
- **B · track.** Same gate and response, advance the tracking x command by the known belt speed times the charged delay and blend out this offset during transfer.
- **C · early.** Start reading the identical input 60 mm upstream. Wait for both the answer and the pose gate. Use A for any remaining delay.
- **D · instant.** Charge zero response time as a reference. Invalid answers still fail.

A single ideal pose measurement is taken at x = 140 mm. Dispatch on the first 4 ms control tick when ready. Invalid tokens go to review, followed by waits over 500 ms after the gate. Delays end on a grid point. Each setting uses the corresponding recorded [physics outcome](motion/), without interpolating scores. The [placement checks](checker.py) retain the [original lift and settlement requirements](../study/experiment.md). Numerical flags remain failures. One of 4,032 grid entries is flagged in each of base and fast, none in fine. The browser interpolates only the illustrative poses at 20 ms spacing and holds each view at its end.

Speed is known and constant. No pose noise, grasp learning, collision between parcels, reset time or queue. The arm and scene are synthetic. Test your equipment separately before estimating volume or losses.

## Reproduction

Use the complete repository including the sibling `study` and `web` directories. Run the following from `dispatch`. Use new output directories. Replaying the measurements requires only Python 3.11+ and a modern Node.js (tested on 26). No model downloads are needed.

```sh
python3 score.py --output rerun/metrics
cmp rerun/metrics/counts.csv metrics/counts.csv
cmp rerun/metrics/paired.csv metrics/paired.csv
python3 assemble.py --output rerun/evidence.json
cmp rerun/evidence.json evidence.json
node --test test.cjs deadline/test.cjs
python3 build.py --output rerun/site
python3 deadline/build.py --output rerun/site/deadline
```

The static build embeds the committed evidence and tracks. The output option writes the HTML and the deadline example batch. Keep the original PNGs, cards and parent site alongside them for a full mirror. To rebuild thumbnails use `python3 cards.py`. For the animated preview use `python3 loop.py` with img2webp or add `--mp4` with FFmpeg for a talk. The optional illustration and sheet scripts use Playwright 1.66.0 with Chrome. Font rasterization may change sheet pixels. Use the committed PNGs for identical requests.

### New physics runs

Python 3.13, MuJoCo 4.1.0 and NumPy 2.5.5. The grid uses 16 starts × 126 delay ticks × 2 trajectories × 3 configurations = 12,096 simulated attempts. Scoring pairs those outcomes to the fixed decisions. Keep measured times rather than pooling timing blocks.

```sh
python3 grid.py --output rerun/motion --workers 3
python3 score.py --motion rerun/motion --output rerun/check
python3 trace.py --output rerun/poses.json
```

The trace script regenerates the opening examples against the committed outcomes. Solver versions, hardware and integration steps can change borderline classifications.

### New model runs

The optional model path was measured with Python 3.11 on Apple silicon, MLX 0.32.5, mlx-vlm 0.8.5, Transformers 5.27.1, Pillow 13.0.0, tokenizers 0.23.3 and NumPy 2.4.6. [The pins](recipe.py) refer to the original unquantized [490M](https://huggingface.co/qvac/VisionPsy2-490M/tree/505def2ebcbc5031e6bb185344f8f14efe8b248a), [850M](https://huggingface.co/qvac/VisionPsy2-850M/tree/f394118eec4441c9a3f3e282402778f550ca8241) and [0.8B](https://huggingface.co/Qwen/Qwen3.5-0.8B/tree/2fc06364715b967f1860aea9cf38778875588b17) checkpoints. This repository includes measurements and [checksums](models.json), no weights. Review each model's terms. The download step uses curl and transfers about 4.5 GB. Skip it if the verified files are already present.

```sh
python3 weights.py rerun/weights --download
python3 weights.py rerun/weights
python3 run_series.py --weights rerun/weights --output rerun/requests
python3 score.py --requests rerun/requests --output rerun/new-times
```

The [version-specific loader](pruned.py) honors the 490M checkpoint's explicit attention layout where it disagrees with the default periodic pattern. Run it only in an isolated process. It changes constructors during loading and restores them afterward.

Three blocks rotate model order. Each process warms up on 16 excluded requests. Each block per model then measures 128 sheets × three image modes + 64 texts. This gives 4,032 scored requests and 144 warm-ups. One greedy generated token per request, thinking disabled. Local wall time includes template assembly, reading the image, preprocessing, generation, synchronization and decoding. It excludes weight loading, image acquisition, network, locating the crop and queueing. Expect different times. See the [fixed protocol](plan.md) for design choices and calibration, and [measure.py](measure.py) for exact timing boundaries.
