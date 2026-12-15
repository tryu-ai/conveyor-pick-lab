"use strict";
const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { test } = require("node:test");
const D = require("./dispatch.js"),
  T = require("./deadline/pairs.js"),
  d = require("./evidence.json"),
  clips = require("./poses.json");
const cache = new Map();
function get(r, k) {
  const [mode, plan] = k.split("/"),
    code = [r.model, r.block, r.parser, r.variant, mode, plan].join("/");
  if (!cache.has(code)) {
    const q = D.rows(d, r.model, +r.block, mode),
      strict = r.parser === "strict";
    cache.set(code, { ...D.evaluate(d, q, r.variant, plan, strict), labels: D.classify(q, strict) });
  }
  return cache.get(code);
}
function table(name) {
  const [header, ...data] = [
    ...T.csv(fs.readFileSync(path.join(__dirname, "metrics", name + ".csv"), "utf8"), 32),
  ];
  return data.map((r) => Object.fromEntries(header.cells.map((k, i) => [k, r.cells[i]])));
}
test("all 864 count rows agree with the independent Python scorer", () => {
  const t = table("counts");
  assert.equal(t.length, 864);
  for (const rec of t) {
    const { counts, labels, flags } = get(rec, rec.source + "/" + rec.plan);
    for (const [k, v] of Object.entries({ ...labels, ...counts })) {
      if (k.endsWith("_ms")) assert.ok(Math.abs(v - Number(rec[k])) <= 0.00000051, k);
      else assert.equal(v, Number(rec[k]), k);
    }
    assert.equal(
      counts.clean,
      flags.reduce((x, y) => x + y),
    );
    assert.equal(counts.clean, counts.passed + counts.placed);
    assert.ok(counts.wrong_call >= counts.wrong_placed);
    assert.equal(
      counts.attempts,
      counts.invalid +
        counts.timeout +
        counts.passed +
        counts.omitted +
        counts.wrong_call +
        d.arm.reduce((a, k) => a + counts[k], 0),
    );
  }
});
test("all 1080 paired comparisons match the same-order deltas", () => {
  const t = table("paired");
  assert.equal(t.length, 1080);
  for (const rec of t) {
    const result = D.delta(get(rec, rec.a).flags, get(rec, rec.b).flags);
    for (const k of Object.keys(result)) assert.equal(result[k], Number(rec[k]));
  }
});
test("same Y, different true instructions, three distinct recorded waits", () => {
  const calls = D.rows(d, "q350", 1, "full"),
    crop = D.rows(d, "q350", 1, "crop");
  assert.equal(clips.pose, 9);
  assert.equal(Object.keys(clips.clips).length, 3);
  for (const lang of ["en", "zh"])
    for (const [i, uid] of clips.examples[lang].entries()) {
      const r = calls.find((c) => c.uid === uid);
      assert.equal(r.expect, i ? "N" : "Y");
      assert.equal(r.raw, "Y");
      assert.equal(r.old, "Y");
      assert.equal(crop.find((c) => c.uid === uid).raw, r.expect);
      const a = D.detail(d, d.plants.base, r, 8, "stale", false),
        b = D.detail(d, d.plants.base, r, 8, "track", false);
      assert.deepEqual([a.mechanical, b.mechanical], ["miss", "placed"]);
      assert.deepEqual([a.label, b.label], i ? ["wrong_call", "wrong_call"] : ["miss", "placed"]);
      const clip = clips.clips[clips.source[uid]];
      assert.equal(clip.action - clip.read, b.tick * 4);
      for (const track of clip.tracks) {
        const bytes = Buffer.from(track.frames, "base64");
        assert.equal(bytes.length, (1 + Math.ceil(track.end / 20)) * 28);
        for (let j = 0; j < bytes.length; j += 28)
          assert.ok(
            Math.abs(Math.hypot(...[20, 22, 24, 26].map((k) => bytes.readInt16LE(j + k) / 1e4)) - 1) <
              0.00012,
          );
      }
    }
});
test("boundary, late response, invalid, per-pose, strict and normal parsing", () => {
  const r = D.parse(D.TEMPLATE);
  const s = D.summary(d, r, "base");
  assert.equal(s.by.stale.counts.attempts, 96);
  assert.equal(s.by.stale.counts.invalid, 16);
  assert.equal(s.by.stale.counts.timeout, 16);
  assert.equal(s.totals.p95_ms, null);
  assert.equal(s.totals.labels, 4);
  assert.equal(D.summary(d, r, "base", true, 3).by.track.counts.invalid, 2);
  const x = D.parse("answer,elapsed_ms,expected\nN,500,N\nN,500.000001,N\nN,636,N\nN,636.000001,N");
  const m = D.summary(d, x, "base", false, 9);
  assert.equal(m.by.stale.counts.passed, 1);
  assert.equal(m.by.early.counts.passed, 3);
  assert.equal(m.by.instant.counts.passed, 4);
  const rows = D.exportRows(d, x, "base", false, 9);
  assert.equal(rows.trim().split("\n").length, 17);
  assert.ok(rows.includes("9,stale,N,N,500.000001,504,timeout,"));
  assert.equal(D.exportCounts(m, "base", false, 9).trim().split("\n").length, 5);
});
test("import rejects missing, unrecognized, fractional, duplicate and excess fields", () => {
  for (const [s, k] of [
    ["N,N,", "time"],
    ["Y,0.6,40", "answer"],
    ["1,N,0", "expected"],
    ["N,Y,0.1212121", "time"],
    ["A,B", "shape"],
    ["", "empty"],
    ["N,?,9999999999", "time"],
  ]) {
    assert.throws(
      () => D.parse("expected,answer,elapsed_ms\n" + s),
      (e) => e.message === k,
    );
  }
  assert.throws(() => D.parse("expected,expected,answer\nY,Y,Y"));
  assert.throws(() => D.parse("expected,answer,elapsed_ms,email\nY,Y,0,xyz"));
  assert.throws(
    () => D.parse("expected,answer,elapsed_ms\n" + "N,N,0\n".repeat(10001)),
    (e) => e.message === "rows",
  );
});
test("all pass and perfect field baselines, all three physical grids", () => {
  for (const variant of Object.keys(d.plants)) {
    const trials = D.rows(d, "q350", 1, "full");
    const pass = D.evaluate(
      d,
      trials.map((r) => ({ ...r, raw: "N" })),
      variant,
      "stale",
    );
    assert.equal(pass.counts.clean, 1024);
    const oracle = D.evaluate(
      d,
      trials.map((r) => ({ ...r, raw: r.expect, ns: 0 })),
      variant,
      "stale",
    );
    assert.ok(oracle.counts.clean >= 1024);
  }
});

test("summary export distinguishes dropped objects from paired losses on every row", () => {
  let checked = 0;
  for (const m of Object.keys(d.trials))
    for (let b = 1; b <= 3; b++)
      for (const mode of Object.keys(d.trials[m][b - 1]))
        for (const v of Object.keys(d.plants))
          for (const strict of [false, true]) {
            const x = D.summary(d, D.rows(d, m, b, mode), v, strict);
            const [head, ...rest] = [...T.csv(D.exportCounts(x, v, strict, 0), 48)].map((r) => r.cells);
            assert.equal(new Set(head).size, head.length);
            for (const line of rest) {
              const r = Object.fromEntries(head.map((k, i) => [k, line[i]]));
              const a = x.by[r.plan].counts,
                p = x.paired[r.plan];
              assert.equal(head.length, line.length);
              for (const [k, value] of Object.entries(a)) assert.equal(+r[k], value);
              assert.equal(+r.paired_lost, p.lost);
              assert.equal(+r.paired_gained, p.gained);
              assert.equal(+r.paired_net, p.net);
              assert.equal(+r.pairs, p.pairs);
              if (
                m === "q350" &&
                b === 1 &&
                v === "base" &&
                mode === "full" &&
                r.plan === "stale" &&
                !strict
              ) {
                assert.equal(+r.lost, 5);
                assert.equal(+r.paired_lost, 0);
              }
              checked++;
            }
          }
  assert.equal(checked, 864);
});
test("CLI verifies expressions and never echoes supplied paths or contents", () => {
  const { spawnSync } = require("node:child_process"),
    os = require("node:os"),
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "dispatch-"));
  const invoke = (...args) =>
    spawnSync(process.execPath, [path.join(__dirname, "cli.cjs"), ...args], { encoding: "utf8" });
  try {
    const p = path.join(dir, "private-path.csv");
    const data = invoke("--sample");
    assert.equal(data.stdout, D.TEMPLATE);
    fs.writeFileSync(p, data.stdout);
    assert.equal(
      invoke(p).stdout,
      D.exportCounts(D.summary(d, D.parse(data.stdout), "base"), "base", false, 0),
    );
    assert.equal(
      invoke(p, "fine", "9", "strict", "rows").stdout,
      D.exportRows(d, D.parse(data.stdout), "fine", true, 9),
    );
    for (const k of ["bad", "constructor", "toString"]) assert.equal(invoke(p, k).status, 2);
    fs.writeFileSync(p, "answer,expected,elapsed_ms\nsecret,N,1");
    const err = invoke(p);
    assert.equal(err.status, 2);
    assert.ok(!/private-path|secret/.test(err.stderr));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("crop budget can win on bypasses only and intervals can have gaps", () => {
  const B = require("./budget.js");
  const view = B.scan(d, "q350", 1, "base", "stale", false, 0);
  assert.equal(view.series.length, 126);
  assert.deepEqual(view.series[50], {
    extra: 200,
    clean: 976,
    placed: 0,
    passed: 976,
    wrong_placed: 0,
    timeout: 0,
    gained: 304,
    lost: 220,
  });
  assert.deepEqual(
    B.bands(view, (r, b) => r.clean > b.clean),
    [[0, 416]],
  );
  assert.deepEqual(
    B.bands(view, (r, b) => r.placed > b.placed),
    [[0, 152]],
  );
  assert.deepEqual(
    B.bands(view, (r) => [0, 4, 8, 16, 496, 500].includes(r.extra)),
    [
      [0, 8],
      [16, 16],
      [496, 500],
    ],
  );
  assert.equal(B.asCsv(view).trim().split("\n").length, 127);
});
test("every grid delay shifts the crop only, including early and instant decisions", () => {
  const B = require("./budget.js");
  for (const [index, m] of Object.keys(d.trials).entries())
    for (const [j, v] of Object.keys(d.plants).entries())
      for (const [i, p] of D.plans.entries()) {
        const pose = (i + j) % 2 ? 0 : 9,
          strict = (index + i) % 2 > 0,
          block = j + 1;
        const x = B.scan(d, m, block, v, p, strict, pose);
        const zero = D.evaluate(d, D.rows(d, m, block, "crop"), v, p, strict, pose).counts;
        assert.equal(x.series[0].clean, zero.clean);
        for (const r of x.series) {
          assert.equal(r.gained - r.lost, r.clean - x.baseline.clean);
          assert.equal(r.passed + r.placed, r.clean);
          if (p === "instant") assert.equal(r.placed, zero.placed);
        }
      }
});
