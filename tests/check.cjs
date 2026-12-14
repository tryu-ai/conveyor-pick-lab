"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path");
const M = require("../web/metrics.js");
const inputs = (name) =>
  JSON.parse(
    fs
      .readFileSync(path.resolve(__dirname, "../web/" + name + ".js"), "utf8")
      .trim()
      .split("=")[1]
      .slice(0, -1),
  );
const trials = inputs("cases"),
  game = inputs("challenge");
const near = (x, y) => assert(Math.abs(x - y) < 0.00001, [x, y].join(" vs "));
const matched = (a, b) => {
  const [both, plus, minus, neither] = M.pair(a, b).counts;
  assert.equal(both + plus + minus + neither, a.length);
  assert.equal(both + plus, M.tally(b).ok);
  assert.equal(both + minus, M.tally(a).ok);
};
for (const all of [
  ...Object.values(trials),
  Object.values(game.check.outcomes),
  Object.values(game.practice.outcomes),
])
  for (const a of all) for (const b of all) matched(a, b);
assert.deepEqual(
  trials.base.map((seq) => M.tally(seq).ok),
  [38, 224, 138, 138, 206, 206],
);
assert.deepEqual(
  M.pair(game.check.outcomes["291"], game.check.outcomes["300"]).counts,
  [172, 2, 1, 17],
);
assert.equal(game.locked, "300");
assert.equal(M.meter(0, 0), null);
assert.throws(() => M.tally("05"));
assert.throws(() => M.pair("000", "00"));
for (const pair of [
  [0, 0, 0],
  [1, 1, 2],
  [10, 11, 10],
  [1, 0, 1],
  [1, 0, -1],
  [100, 1.3, 1],
  [10, NaN, 1],
])
  assert.throws(() => M.rates(...pair));
assert.deepEqual(M.rates(100, 0, 0), [1, 0, 0]);
for (const w of [
  [1, 2, 3],
  [0, 0, 0, 0],
  [1, -1, 0, 1],
  [1, Infinity, 1, 1],
])
  assert.throws(() => M.weighted(trials.base[1], w));
assert.deepEqual(M.weighted(trials.base[2], [0, 0, 0, 1]), [1, 0, 0]);
const perfect = M.rates(1, 1, 1),
  blocked = M.rates(1, 0, 0);
const r = {
  attempts: 10000,
  early: 3,
  late: 3,
  fixed: 2500,
  events: 0,
  price: 60,
  stop: 0,
  amin: 8,
  astaff: 1,
  bmin: 5,
  bstaff: 1,
};
assert.equal(M.scenario(perfect, blocked, r).net, -32500);
assert.throws(() => M.scenario(perfect, blocked, { ...r, attempts: 0 }));
assert.throws(() => M.scenario(perfect, blocked, { ...r, early: -1 }));
let seed = 62049;
const next = (limit) => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % limit;
function roll() {
  const n = next(1000) + 1,
    seen = next(n + 1),
    delivered = next(seen + 1);
  return [n, seen, delivered];
}
for (let i = 0; i < 20000; i++) {
  for (const k of Object.keys(r)) r[k] = next(k === "attempts" ? 10000 : 90) + 1;
  const a = roll(),
    b = roll();
  const s = M.scenario(M.rates(...a), M.rates(...b), r);
  // Independently cost each alternative as a total.
  const cost = ([n, h, p], mins, crew) => {
    const u = (n - h) * r.early + (h - p) * r.late;
    return (u / n) * r.attempts + mins * r.events * ((crew * r.price) / 60 + r.stop);
  };
  near(s.net, cost(a, r.amin, r.astaff) - cost(b, r.bmin, r.bstaff) - r.fixed);
  const w = [next(10) + 1, next(100), next(10), next(5)],
    seq = trials.base[next(6)];
  const q = M.weighted(seq, w);
  let n = 0,
    h = 0,
    d = 0;
  for (let j = 0; j < 224; j++) {
    const f = w[Math.floor(j / 56)];
    n += f;
    h += seq[j] !== "1" ? f : 0;
    d += seq[j] === "0" ? f : 0;
  }
  const compare = M.rates(n, h, d);
  q.forEach((x, k) => near(x, compare[k]));
}
console.log("Paired counts, zero and invalid inputs, 20,000 cost and weight checks passed");
