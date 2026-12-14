"""Cross-check scores with independent SQL queries and regenerated app data."""

import csv
from pathlib import Path
import sqlite3
import sys
from tempfile import TemporaryDirectory
import unittest
import json

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "study"))
from analyze import render, DATA, VARIANTS, CODES, LABELS  # noqa: E402
from compare import render as game_render  # noqa: E402


def rows(f):
    with (DATA / f).open(encoding="utf8", newline="") as f:
        return list(csv.DictReader(f))


class Delivery(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.sql = sqlite3.connect(":memory:")
        cls.sql.execute(
            "create table events(batch text,id int,shape text,method text,seen int,label text,ok int, primary key(batch,id,method))"
        )
        for name in VARIANTS + ["gap-practice", "gap-check", "gap-half"]:
            for r in rows(name + ".csv"):
                if name in VARIANTS:
                    m = (
                        dict(open="O", close="N", wide="W")[r["guide"]]
                        + r["policy"][0].upper()
                    )
                else:
                    m = r["gap"]
                cls.sql.execute(
                    "insert into events values (?,?,?,?,?,?,?)",
                    (
                        name,
                        int(r["id"]),
                        r["shape"],
                        m,
                        int(r["seen_ms"]) >= 0,
                        r["outcome"],
                        r["outcome"] == "placed",
                    ),
                )

    @classmethod
    def tearDownClass(cls):
        cls.sql.close()

    def test_number_of_trials(self):
        self.assertEqual(
            self.sql.execute(
                "select count(*),sum(ok),sum(label='blocked'),sum(label='miss') from events"
            ).fetchone(),
            (13440, 8699, 1703, 3038),
        )
        self.assertEqual(len(rows("counts.csv")), 216)
        self.assertEqual(len(rows("changes.csv")), 540)
        self.assertEqual(len(rows("sensitivity.csv")), 180)
        self.assertEqual(len(rows("gap-counts.csv")), 180)

    def test_counts(self):
        query = """select count(*),sum(seen),sum(ok),sum(label='blocked'),sum(label='miss'),
        sum(label='lost'),sum(label='tray'),sum(label='inspect') from events where batch=? and method=?
        and (?='all' or ?=shape or (?='fits' and shape!='wide'))"""
        for filename in ("counts.csv", "gap-counts.csv"):
            for r in rows(filename):
                game = filename.startswith("gap")
                v = "gap-" + r["stage"] if game else r["variant"]
                m = r["gap"] if game else r["method"]
                g = r["group"]
                count = self.sql.execute(query, (v, m, g, g, g)).fetchone()
                self.assertEqual(count[0], int(r["attempts"]))
                self.assertEqual(count[2:], tuple(int(r[k]) for k in LABELS))
                if not game:
                    self.assertEqual(count[1], int(r["triggered"]))
                    self.assertEqual(
                        round(count[2] / count[0], 6), float(r["placed_all"])
                    )
                    if count[1]:
                        self.assertEqual(
                            round(count[2] / count[1], 6), float(r["placed_triggered"])
                        )
                    else:
                        self.assertEqual(r["placed_triggered"], "")

    def test_all_pairs(self):
        query = """select sum(a.ok*b.ok),sum((1-a.ok)*b.ok),sum(a.ok*(1-b.ok)),sum((1-a.ok)*(1-b.ok))
        from events a join events b on a.id=b.id and a.shape=b.shape
        where a.batch=? and a.method=? and b.batch=? and b.method=?
        and (?='all' or ?=a.shape or (?='fits' and a.shape!='wide'))"""
        for r in rows("changes.csv") + rows("sensitivity.csv") + rows("gap-counts.csv"):
            g = r["group"]
            if "stage" in r:
                v = "gap-" + r["stage"]
                key = (v, r["gap"], v, r["locked"])
                fields = ("both", "gained_by_lock", "lost_by_lock", "neither")
            else:
                key = r["before"], r["start"], r["after"], r["end"]
                fields = ("both", "gained", "lost", "neither")
            actual = self.sql.execute(query, (*key, g, g, g)).fetchone()
            self.assertEqual(actual, tuple(int(r[k]) for k in fields))

    def test_rebuild(self):
        with TemporaryDirectory() as tmp:
            folder = Path(tmp)
            for func, name in [(render, "cases"), (game_render, "challenge")]:
                self.assertEqual(
                    func(folder), (ROOT / "web" / (name + ".js")).read_text()
                )
            for path in folder.glob("*.csv"):
                self.assertEqual(path.read_bytes(), (DATA / path.name).read_bytes())

    def test_replay_selection(self):
        for key in VARIANTS + ["practice", "check"]:
            f = ROOT / "web" / ("motion-" + key + ".js")
            x = json.loads(f.read_text().strip().split("=", 1)[1][:-1])
            for idx, times in enumerate(x["timing"], 1):
                for i, (end, seen) in enumerate(times):
                    self.assertGreater(end, seen)
                    self.assertEqual(end % 4, 0)
            if key in VARIANTS:
                self.assertEqual(len(x["data"]), 224)
                self.assertEqual(len(x["timing"][0]), len(CODES))


if __name__ == "__main__":
    unittest.main()
