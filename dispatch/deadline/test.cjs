"use strict";
const { test } = require("node:test"),
  fs = require("node:fs"),
  path = require("node:path");
const assert = require("node:assert/strict");
const T = require("./pairs");
const header = "id,ok_a,ms_a,ok_b,ms_b\n",
  one = "id,ok,ms\n";
const strict = (s, t) => assert.throws(s, (e) => e.message === t);
test("timing precision and equality", () => {
  for (const text of ["0", "0.000001", "0.1", "1.299999", "500", "86400000"])
    assert.equal(T.ms(T.ns(text)), text);
  for (const x of [
    "0.0000001",
    "",
    "NaN",
    "Inf",
    "1e6",
    "1.",
    ".2",
    "-1",
    "-0",
    "86400000.000001",
    "0x10",
    "1,5",
  ])
    strict(() => T.ns(x), "time");
  const x = T.pair(header + "q,1,234.123456,1,234.123455\nr,0,0,1,234.123456");
  assert.deepEqual(T.counts(x, 234123455), [0, 1]);
  assert.deepEqual(T.counts(x, 234123456), [1, 2]);
  assert.equal(x.runs.length, 2);
  assert.equal(T.compare(x, 234123456).both, 1);
});
test("pair by exact trimmed identifiers and reorder columns", () => {
  const x = T.pair(
    '\ufeffOK,id,MS\r\n1,"row,1",10\r\n0,"row""2",',
    one + '\"row\"\"2\",1,20\n\"row,1\",1,11\n',
  );
  const r = T.compare(x, T.ns("10"));
  assert.equal(r.aOnly, 1);
  assert.equal(r.neither, 1);
  assert.equal(r.changed[0].rowB, 3);
  assert.equal(x.sides[0].p95, null);
  assert.equal(x.sides[0].missing, 1);
  const privacy = T.compare(x, 0, true).csv;
  assert.ok(!privacy.includes("row,1"));
  assert.ok(privacy.includes("2,3,0,1,10,1,11,0,0"));
  const p = T.pair(header + "=2+3,1,1,1,2\n__proto__,1,0,1,0\n");
  assert.equal(p.n, 2);
  assert.ok(!JSON.stringify(p).includes("=2+3"));
});
test("missing and mismatched keys cannot inflate success by shrinking the sample", () => {
  strict(() => T.pair(header + "abc,1,2,1,1\n abc ,0,,0,"), "duplicate");
  strict(() => T.pair(header + ",1,1,1,1"), "id");
  strict(() => T.pair(one + "a,1,2", one + "b,1,2"), "unpaired");
  strict(() => T.pair(one + "a,1,2", one + "a,1,2\nb,1,2"), "unpaired");
  strict(() => T.pair(one + "a,1,2", one + "a,1,2\na,1,3"), "duplicate");
  strict(() => T.pair(one + "a,1,2", one.trim() + ",limit_ms\na,1,2,3"), "limits");
});
test("row-specific budget is explicit and symmetric", () => {
  const x = T.pair(T.TEMPLATE),
    r = T.compare(x);
  assert.equal(x.cap, true);
  assert.deepEqual([r.a, r.b, r.both, r.neither], [3, 2, 1, 0]);
  assert.deepEqual(T.counts(x, T.ns("154")), [3, 2]);
  assert.deepEqual(T.counts(x, T.ns("162")), [3, 3]);
  const p = one.trim() + ",limit_ms\n";
  strict(() => T.pair(p + "a,1,10,5", p + "a,0,2,6"), "limits");
  const y = T.pair(p + "a,1,10,10.0", p + "a,0,2,10");
  assert.equal(T.compare(y).a, 1);
  strict(() => T.compare(T.pair(header + "a,1,10,0,")), "limits");
});
test("malformed input, missing times and partial answers fail explicitly", () => {
  for (const [bad, code] of [
    ['x,"partial', "quotes"],
    ['x"y,1,1,1,1', "quotes"],
    ['"x"y,1,1,1,1', "quotes"],
    ["x,1,,0,2", "time"],
    ["x,0,4,0,-1", "time"],
    ["x,1,0,0", "shape"],
    ["x,1,3,0,4,5", "shape"],
    ["x,true,3,1,4", "flag"],
    ['"x\ny",1,1,1,1', "id"],
    ["x".repeat(513) + ",1,0,1,0", "field"],
  ])
    strict(() => T.pair(header + bad), code);
  strict(() => T.pair("id,id,ok_a,ms_a,ok_b,ms_b\na,a,1,2,1,3"), "header");
  strict(() => T.pair(header + "\n\n"), "empty");
  strict(() => T.pair("x".repeat(T.BYTES + 1)), "size");
});
test("all crossings match row-level brute force, including ties and reversals", () => {
  let seed = 84;
  function rand(n) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed % n;
  }
  for (let rep = 0; rep < 85; rep++) {
    const rows = Array.from({ length: 1 + rand(130) }, (_, i) => [
      i,
      +(rand(7) > 2),
      rand(91),
      +(rand(9) > 1),
      rand(87),
    ]);
    const d = T.pair(header + rows.map((r) => r.join(",")).join("\n"));
    for (let m = 0; m <= 95; m++) {
      const a = rows.filter((r) => r[1] && r[2] <= m).length,
        b = rows.filter((r) => r[3] && r[4] <= m).length;
      const n = m * 1e6;
      assert.deepEqual(T.counts(d, n), [a, b]);
      const s = T.compare(d, n);
      assert.equal(s.aOnly - s.bOnly, a - b);
      assert.equal(s.both + s.aOnly + s.bOnly + s.neither, d.n);
      const segments = d.runs.filter((x) => n >= x.start && (x.end === null || n < x.end));
      assert.equal(segments.length, 1);
      assert.equal(segments[0].lead, Math.sign(a - b));
    }
  }
});
test("both published batches match the per-request answer table", () => {
  for (const [key, exp] of [
    ["first", [171, 142, 104, 67, 38, 79, 176, 235, "243.828"]],
    ["fresh", [160, 106, 82, 78, 24, 104, 163, 230, "246.196"]],
  ]) {
    const d = T.pair(fs.readFileSync(path.join(__dirname, key + ".csv"), "utf8"));
    assert.equal(d.n, 288);
    const r = T.compare(d, T.ns("200"));
    assert.deepEqual(
      [
        r.a,
        r.b,
        r.both,
        r.aOnly,
        r.bOnly,
        r.neither,
        d.sides[0].ok,
        d.sides[1].ok,
        T.ms(d.runs.at(-1).start),
      ],
      exp,
    );
  }
});
test("100,000 data rows, no silent truncation", () => {
  const x =
    header +
    Array.from({ length: T.MAX }, (_, i) => i + ",1," + i + ",1," + (T.MAX - i) + "\n").join("");
  const d = T.pair(x);
  assert.equal(d.n, 100000);
  assert.equal(T.compare(d, 0).aOnly, 1);
  assert.equal(T.compare(d, 99999e6).bOnly, 0);
  assert.equal(d.sides[0].p95, 94999e6);
  strict(() => T.pair(x + "other,1,0,0,"), "rows");
});

test("picks use fit only, test-only groups default A, no raw group or ID in saved CSV", () => {
  const h = "id,ok,ms,limit_ms,group,phase\n";
  const a = h + "c,1,5,5,G,test\nq,0,3,10,中文,fit\nt,1,9,10,中文,test";
  const b = h + "q,1,3,10,中文,fit\nt,0,,10,中文,test\nc,0,1,5,G,test";
  const d = T.pair(a, b),
    r = T.compare(d, null, true);
  assert.equal(d.n, 2);
  assert.equal(r.policy.groups[0].pick, "B");
  assert.equal(r.policy.fit, 1);
  assert.equal(r.policy.unseen, 1);
  assert.equal(r.policy.onTime, 1);
  assert.equal(r.a, 2);
  assert.equal(r.policy.headroom, null);
  assert.equal(d.sides[1].missing, 1);
  assert.ok(!r.csv.includes("中文") && !r.csv.includes("G") && r.csv.split("\n").length === 4);
  strict(() => T.pair(a, b.replace("中文", "H")), "metadata");
  strict(() => T.pair(a, b.replace("fit", "test")), "metadata");
  strict(() => T.pair(a, b.replace("fit", "other")), "phase");
  strict(() => T.pair(a.replace("fit", "test"), b.replace("fit", "test")), "split");
  strict(() => T.pair(a.replace("test", "fit"), b.replace("G", "!")), "group");
  strict(() => T.pair(h.replace("group,", ""), b), "header");
  strict(
    () =>
      T.pair(
        header.trimEnd() +
          ",group\n" +
          Array.from({ length: 33 }, (_, i) => i + ",0,,1,1,f" + i).join("\n"),
      ),
    "groups",
  );
});
test("later batch kept separate and fixed incremental cost boundary inclusive", () => {
  const d = T.pair(fs.readFileSync(path.join(__dirname, "batches.csv"), "utf8"));
  const z = T.compare(d, T.ns("200"));
  assert.deepEqual([z.a, z.b, z.policy.onTime, z.policy.headroom], [160, 106, 160, null]);
  const r = T.compare(d, T.ns("250"));
  assert.deepEqual([r.a, r.b, r.policy.onTime, r.policy.headroom], [162, 177, 192, 46684000]);
  assert.deepEqual(
    r.policy.groups.map((g) => g.pick),
    ["B", "B", "A"],
  );
  for (let u = 0; u < 610; u += 3) {
    const at = T.ns(u),
      q = T.compare(d, at),
      choices = new Map(q.policy.groups.map((g) => [g.label, g.pick]));
    const scores = (c) =>
      d.rows.filter((row) => {
        const target = choices.get(row.group) === "A" ? row.a : row.b;
        return target.ok && target.time + c <= at;
      }).length;
    const one = Math.max(q.a, q.b),
      h = q.policy.headroom;
    assert.equal(scores(0), q.policy.onTime);
    if (h === null) assert.ok(scores(0) <= one);
    else {
      assert.ok(scores(h) > one);
      assert.ok(scores(h + 1) <= one);
    }
  }
});
test("zero spare time differs from no advantage, ties pick A", () => {
  const s =
    header.trimEnd() +
    ",group,phase,limit_ms\n" +
    "1,1,1,1,0,x,fit,1\n2,0,,1,9,y,fit,10\n3,1,2,0,,x,test,2\n4,0,,1,2,y,test,3";
  const r = T.compare(T.pair(s));
  assert.equal(r.policy.onTime, 2);
  assert.equal(r.policy.headroom, 0);
  assert.equal(r.policy.groups[0].pick, "A");
  const single = T.pair(header.trimEnd() + ",group\nq,1,1,0,,A");
  assert.equal(T.compare(single, T.ns(5)).policy.onTime, null);
});
