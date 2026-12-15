"""Single-image greedy inference on MLX. This runner never downloads a model."""

from pathlib import Path
import argparse
import csv
import json
import os
import time
import statistics

os.environ.update(
    HF_HUB_OFFLINE="1",
    DO_NOT_TRACK="1",
    HF_HUB_DISABLE_TELEMETRY="1",
    TOKENIZERS_PARALLELISM="false",
)

from recipe import HERE, PINS, SOURCES, canonical, schedule, validate_files
from pruned import open_model


def measure(weights, images, output, key, block=1, pilot=False):
    import mlx.core as mx
    from mlx_vlm import generate
    from mlx_vlm.prompt_utils import apply_chat_template

    validate_files(images)
    a = weights / key
    print("Loading", PINS[key][0], flush=True)
    loaded = time.perf_counter_ns()
    model, processor = open_model(a)
    mx.synchronize()
    print("Loader ms", round((time.perf_counter_ns() - loaded) / 1e6, 2), flush=True)
    output.mkdir(parents=True, exist_ok=True)
    path = output / f"{key}-{block}.csv"
    with path.open("x", encoding="utf-8", newline="") as f:
        writer = None
        for kind in ("warm",) if pilot else ("warm", "test"):
            clock = []
            for i, req in enumerate(schedule(block, kind == "warm")):
                image = [str((images / req.file).resolve())] if req.file else None
                mx.synchronize()
                start = time.perf_counter_ns()
                prompt = apply_chat_template(
                    processor,
                    model.config,
                    req.prompt,
                    num_images=int(bool(image)),
                    enable_thinking=False,
                )
                out = generate(
                    model,
                    processor,
                    prompt,
                    image=image,
                    max_tokens=1,
                    temperature=0.0,
                    verbose=False,
                )
                mx.synchronize()
                raw = out.text
                decision = canonical(raw)
                elapsed = time.perf_counter_ns() - start
                row = dict(
                    model=key,
                    block=block,
                    phase=kind,
                    seq=i + 1,
                    request=req.id,
                    source=req.mode,
                    prompt_tokens=out.prompt_tokens,
                    generated=out.generation_tokens,
                    token_json=json.dumps(raw, ensure_ascii=True),
                    decision=decision,
                    elapsed_ns=elapsed,
                )
                if writer is None:
                    writer = csv.DictWriter(
                        f, fieldnames=list(row), lineterminator="\n"
                    )
                    writer.writeheader()
                writer.writerow(row)
                f.flush()
                clock.append((req.mode, elapsed / 1e6))
                if pilot:
                    print(
                        req.id,
                        repr(raw),
                        out.prompt_tokens,
                        round(elapsed / 1e6, 2),
                        flush=True,
                    )
                if (i + 1) % 112 == 0:
                    print(kind, i + 1, flush=True)
            print(
                key,
                block,
                kind,
                {
                    s: round(statistics.median(t for m, t in clock if m == s), 2)
                    for s in SOURCES
                },
                flush=True,
            )


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("key", choices=PINS)
    p.add_argument("block", type=int, choices=(1, 2, 3))
    p.add_argument("--pilot", action="store_true")
    p.add_argument("--weights", type=Path, required=True)
    p.add_argument("--images", type=Path, default=HERE / "sheets")
    p.add_argument("--output", type=Path, default=HERE / "rerun")
    opts = p.parse_args()
    measure(opts.weights, opts.images, opts.output, opts.key, opts.block, opts.pilot)
