# Beat the deadline

[Open the calculator](https://tryu-ai.github.io/conveyor-pick-lab/dispatch/deadline/) · [中文](README.zh.md) · [Conveyor replay](../README.md)

Two systems can both get 14 of 20 answers right and have the exact same latency distribution. Give both 100 ms. One delivers 14 correct answers in time, the other 8. Select **Same p95** to see the constructed pairs.

Compare two engines on the same jobs. Drag a shared deadline, enter a precise limit or use deadlines in the file. Find every interval where the lead changes, see which jobs you lose by switching and test a choice from an earlier batch. A late correct answer stays separate from a failure. Each job has weight one.

[Save this file](index.html) and open it locally. The HTML includes the code and examples. It does not send your data anywhere or use persistent browser storage. The command line uses only Node's standard library.

## Two measured batches

The [first](first.csv) and [next](fresh.csv) batches each have 288 synthetic tasks. A is [Qwen3-1.7B](https://huggingface.co/mlx-community/Qwen3-1.7B-4bit/tree/3b1b1768f8f8cf8351c712464f906e86c2b8269e) and B is [Qwen3-4B-Instruct-2507](https://huggingface.co/mlx-community/Qwen3-4B-Instruct-2507-4bit/tree/50d427756c6b1b2fe0c0a10f67fbda1fc8e82c1b). Both ran locally at 4 bits. The two deadlines below were chosen retrospectively.

| Batch | All correct A / B | By 200 ms A / B | Both | A only | B only | Neither | B first leads |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| First | 176 / 235 | 171 / 142 | 104 | 67 | 38 | 79 | 243.828 ms |
| Next | 163 / 230 | 160 / 106 | 82 | 78 | 24 | 104 | 246.196 ms |

In the next batch the counts tie from 246.134 ms through just before 246.196 ms. These boundaries describe the rounded observations. Load, order, prompt length, the output format and hardware can move them.

**Would yesterday's choice help?** Choose the system that delivered more in time for each type of task in the earlier batch. Use A for ties and unseen types. Apply those choices to the next batch without using its answers to choose the engines.

| 250 ms | First A / B | Choose | Next A / B | Kept |
| --- | --- | --- | --- | ---: |
| Order updates | 67 / 84 | B | 67 / 87 | 87 |
| Bids | 47 / 54 | B | 34 / 44 | 44 |
| Receiving | 62 / 47 | A | 61 / 46 | 61 |
| Total | 176 / 185 | | 162 / 177 | 192 |

The mix beats both single systems at 250 ms and ties A at 200 ms. At 250 ms, keep the choices fixed and charge only the mix an extra delay per request. Its 178th largest slack among correct responses is 46.684 ms. At that extra delay it still beats 177. Beyond it, it cannot. This assumes the same added delay for every job, unchanged engine latencies and no queue interaction. A different batch can lose. Pick groups and deadlines **before** evaluating a fresh workload.

The forms in this particular exercise are stable. A [short parser written for them](https://github.com/tryu-ai/rollout-weight/blob/f429bef92df0786cec77a490d982f701f3b45f6e/fallback/study/plain.py) solved 576/576. Test a simple deterministic route first when the input permits one. This comparison contains no parser timings.

## Compare your logs

One row per job, same timing boundaries on both sides. Use end-to-end completion times when a real user is waiting. Score correctness before applying the time limit. Include timeouts, rejected outputs and missing responses. A missing time is permitted only for a failure. Keep prompts, customer data and answers out.

```csv
id,ok_a,ms_a,ok_b,ms_b,limit_ms
r1,1,82,1,162,120
r2,0,97,1,154,220
r3,1,76,0,,110
r4,1,105,1,154,180
```

Or give two files, each with `id,ok,ms`. Optional columns must agree per ID across files. Row order can differ. Missing partners, duplicate IDs and conflicting limits fail the comparison. Example data are [here](batches.csv).

- UTF-8 CSV, up to 100,000 data records and 8 MiB per file. Unique IDs after trimming, case-sensitive, no control characters. Fields up to 512 UTF-16 code units. Headings are case-insensitive, with no extra columns. Use 0 or 1 for each correctness flag.
- Times in milliseconds from 0 to 86,400,000. Write `0.125` with a leading zero and up to six decimals. The comparison uses integer nanoseconds. Equal-time events move together. Every interval includes its start and excludes its end. The p95 is rank `ceil(0.95 × n)` among all known times, only when the side has no missing values.
- `limit_ms` supplies one deadline per request. The curve and the interval table always show shared limits. Equality counts. The graph can merge events on the same display pixel. The scores and tables use the full data.
- `group` is an optional task type known before routing. Use up to 32 generic tags of 1–40 Unicode letters, digits, hyphens or underscores. Tags appear on screen. The CLI numbers groups by first appearance in A, earlier rows first.
- With `group` you can add `phase` and mark rows `fit` or `test`. Each must occur at least once. IDs must be distinct across the two sets. Only test rows enter counts, curves and exports. Changing the deadline updates the earlier choices as well. Use genuinely separate jobs and avoid grouping by information learned from the answer.
- CSV results contain record positions including the header as 1, timings, correctness and both outcomes. IDs and group tags stay out. Keep the results private, too. The new demo's positions refer to [batches.csv](batches.csv). Blank records count toward positions. Browser extensions and a synced clipboard can still see input on your device.

## Verify

```sh
node report.cjs 200 fresh.csv
node report.cjs 250 batches.csv
node --test test.cjs
python3 audit.py
python3 build.py
```

For two files with per-row budgets run `node report.cjs row a.csv b.csv`. For one paired file use `node report.cjs row paired.csv`. A missing value for `max_extra_ms_to_beat_both` means the rule has no strict lead at zero added cost, or no rule was evaluated. Zero means it wins even though it has no time to spare. Errors go to standard error and exit 2.

The [original study](https://github.com/tryu-ai/rollout-weight/tree/f429bef92df0786cec77a490d982f701f3b45f6e/fallback/study) includes model pins, synthetic generators and the inference code. This analysis uses the `m` and `b` rows of `runs.csv`. The earlier study calls its 0.6B system A in some examples. Here the letter A always describes the 1.7B example. The 1,152 selected answers match the public IDs, hashes, correctness flags and input/output lengths. The newly published times come from those original generation logs. Only flags and timings are needed here. Running `python3 audit.py --ledger path/to/runs.csv` checks the pinned file and the mapping of IDs and flags. The public ledger has no per-job clock, so that check cannot independently authenticate original timings.

Generation was measured after input tokenization until generation finished and the device was synchronized, rounded to 0.001 ms. One job at a time, greedy decoding with thinking disabled, up to 96 generated tokens. MLX 0.32.5, mlx-lm 0.32.2 and Transformers 5.27.1. These single observations omit tokenization, admission, networks, downstream work and cold start. The order was not randomized for this question. No rates here estimate production reliability or economic loss.

The pages build with Python's standard library. Node 22+ supports the comparison and tests. Optional `python3 cards.py --channel chrome` uses Playwright with an installed browser to capture the preview cards from the built pages. No model download is necessary to inspect the records.
