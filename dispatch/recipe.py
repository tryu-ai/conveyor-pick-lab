"""Fixed request order and first-token dispatch convention."""

from dataclasses import dataclass
from hashlib import sha256
from pathlib import Path
import csv

from notes import library, sheets, warms

HERE = Path(__file__).resolve().parent
PINS = {
    "v490": ("qvac/VisionPsy2-490M", "505def2ebcbc5031e6bb185344f8f14efe8b248a"),
    "v850": ("qvac/VisionPsy2-850M", "f394118eec4441c9a3f3e282402778f550ca8241"),
    "q350": ("Qwen/Qwen3.5-0.8B", "2fc06364715b967f1860aea9cf38778875588b17"),
}
ORDER = (("q350", "v850", "v490"), ("v850", "v490", "q350"), ("v490", "q350", "v850"))
READ = "Read the latest packing note. Ignore any previous choice. "
ASK = "Does the current order request a greeting card in the parcel? Answer Y for yes or N for no. Output exactly one letter."
SOURCES = ("full", "half", "crop", "text")
CODES = {"y": "Y", "yes": "Y", "n": "N", "no": "N"}


@dataclass(frozen=True)
class Request:
    id: str
    mode: str
    note: str
    file: str = ""
    layout: str = ""

    @property
    def prompt(self):
        return (
            READ + ASK if self.file else f"Latest packing note:\n{self.note}\n\n{ASK}"
        )


def make_requests(warm=False):
    tasks = []
    data = list(warms()) if warm else list(sheets())
    for case in data:
        for mode in SOURCES[:3]:
            tasks.append(
                Request(
                    f"{case.id}-{mode}", mode, "", f"{case.id}-{mode}.png", case.layout
                )
            )
    for n in [x.note for x in data] if warm else library():
        key = sha256(f"note-1/{n.id}".encode()).hexdigest()[:12]
        tasks.append(Request(key + "-text", "text", n.text))
    assert len(tasks) == len({t.id for t in tasks}) == (16 if warm else 448)
    return tasks


def schedule(block=1, warm=False):
    assert block in (1, 2, 3)
    if warm:
        tasks = make_requests(True)
        return [
            tasks[i] for i in [0, 1, 2, 12, 3, 4, 5, 13, 6, 7, 8, 14, 9, 10, 11, 15]
        ]
    return sorted(
        make_requests(),
        key=lambda t: sha256(f"belt-timing-01/{block}/{t.id}".encode()).digest(),
    )


def canonical(s, strict=False):
    if strict:
        return s if s in ("Y", "N") else "?"
    return CODES.get(s.strip().lower(), "?")


def validate_files(folder):
    with (folder / "index.csv").open("r", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    files = {t.file for warm in (True, False) for t in make_requests(warm) if t.file}
    assert files == {r["file"] for r in rows} and len(rows) == len(files)
    for r in rows:
        img = (folder / r["file"]).read_bytes()
        assert sha256(img).hexdigest() == r["sha256"] and len(img) == int(r["size"])
