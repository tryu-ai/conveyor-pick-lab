"""Check local model files, or explicitly download pinned public files to a separate directory."""

from pathlib import Path
import argparse
from hashlib import file_digest
import json
import re
import subprocess
import tempfile
from recipe import HERE, PINS


def verify(file, size, digest):
    if file.is_symlink() or not file.is_file() or file.stat().st_size != size:
        raise ValueError(f"File missing or unexpected size for {file.name}")
    with file.open("rb") as f:
        if file_digest(f, "sha256").hexdigest() != digest:
            raise ValueError(f"Checksum mismatch for {file.name}")


def ensure(base, key, fetch):
    model, revision = PINS[key]
    table = json.loads((HERE / "models.json").read_bytes())[key]
    dest = base / key
    if fetch:
        dest.mkdir(parents=True, exist_ok=True)
    if dest.is_symlink():
        raise ValueError("Use a regular model directory")
    for name, (size, digest) in table.items():
        if not re.fullmatch(r"[A-Za-z0-9_-]+\.[A-Za-z0-9_.-]+", name) or Path(
            name
        ).suffix not in (".txt", ".json", ".jinja", ".safetensors"):
            raise ValueError("Unexpected model component")
        p = dest / name
        if fetch and not p.exists() and not p.is_symlink():
            with tempfile.TemporaryDirectory(dir=dest) as folder:
                tmp = Path(folder) / "partial"
                subprocess.run(
                    [
                        "curl",
                        "-q",
                        "--fail",
                        "-sSL",
                        "--proto",
                        "=https",
                        "--proto-redir",
                        "=https",
                        "--connect-timeout",
                        "25",
                        "--max-time",
                        "1500",
                        "--retry",
                        "2",
                        "--max-filesize",
                        str(max(size, 65536)),
                        "-o",
                        str(tmp),
                        f"https://huggingface.co/{model}/resolve/{revision}/{name}",
                    ],
                    check=True,
                )
                verify(tmp, size, digest)
                p.hardlink_to(tmp)
        else:
            verify(p, size, digest)
        if name.endswith("config.json") and json.loads(p.read_bytes()).get("auto_map"):
            raise ValueError("Unexpected model code")
    if {f.name for f in dest.iterdir()}.difference(
        set(table) | {"README.md", "ATTRIBUTIONS.md", "LICENSE"}
    ):
        raise ValueError("Use a clean folder with the pinned files")
    print(key, "verified", len(table), "files")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dir", type=Path)
    parser.add_argument(
        "--download",
        action="store_true",
        help="Fetch missing files from Hugging Face, about 4.47 GB total",
    )
    parser.add_argument("--key", choices=PINS)
    args = parser.parse_args()
    for k in [args.key] if args.key else PINS:
        ensure(args.dir, k, args.download)
