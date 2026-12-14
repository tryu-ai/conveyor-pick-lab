"use strict";
// Independent cross-check of all browser-decoded poses against the trial logs.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const pose = require("../web/poses.js");
const root = path.resolve(__dirname, "..");
const text = (f) => fs.readFileSync(path.join(root, f), "utf-8").trim();
const sizes = {
  small: [160, 110, 92],
  medium: [206, 164, 104],
  long: [296, 143, 108],
  wide: [267, 237, 110],
};
const labels = "placed blocked miss lost tray inspect".split(" ");
const safeCsv = (f) => {
  const raw = text(f);
  assert(!raw.includes('"'));
  const [h, ...rows] = raw.split(/\r?\n/).map((s) => s.split(","));
  return rows.map((fields) => Object.fromEntries(h.map((k, i) => [k, fields[i]])));
};
const unpack = (name) =>
  JSON.parse(
    text("web/" + name + ".js")
      .split("=")
      .slice(1)
      .join("=")
      .slice(0, -1),
  );
function near(a, b, eps = 0.000051) {
  assert(Math.abs(a - b) < eps, [a, b, eps].join(","));
}
function corner(q, size) {
  const [w, x, y, z] = q.slice(10);
  const x0 = 1 - 2 * (y * y + z * z),
    x1 = 2 * (x * y - z * w),
    x2 = 2 * (x * z + y * w);
  const y0 = 2 * (x * y + z * w),
    y1 = 1 - 2 * (x * x + z * z),
    y2 = 2 * (y * z - x * w);
  const z0 = 2 * (x * z - y * w),
    z1 = 2 * (x * w + y * z),
    z2 = 1 - 2 * (x * x + y * y);
  let margin = 1e6,
    low = 1;
  for (const dx of [-1, 1])
    for (const dy of [-1, 1])
      for (const dz of [-1, 1]) {
        const X = (dx * size[0]) / 2e3,
          Y = (dy * size[1]) / 2e3,
          Z = (dz * size[2]) / 2e3;
        const sx = q[7] + x0 * X + x1 * Y + x2 * Z;
        const sy = q[8] + y0 * X + y1 * Y + y2 * Z;
        const sz = q[9] + z0 * X + z1 * Y + z2 * Z;
        margin = Math.min(margin, 0.215 - Math.abs(sx - 0.83), 0.202 - Math.abs(sy + 0.681));
        low = Math.min(low, sz);
      }
  return { margin, low, up: z2 };
}
async function main() {
  const grid = unpack("cases");
  const game = unpack("challenge");
  let total = 0,
    frames = 0,
    ok = 0;
  let worst = Infinity,
    height = Infinity;
  for (const key of [...Object.keys(grid), "practice", "check"]) {
    const gap = !(key in grid);
    const records = safeCsv("study/results/" + (gap ? "gap-" : "") + key + ".csv");
    require("../web/motion-" + key + ".js");
    const n = gap ? 16 : 6;
    assert.equal(records.length, PickReplay[key].data.length * n);
    for (let i = 0; i < records.length / n; ++i) {
      const tracks = await pose.read(key, i + 1);
      assert.equal(tracks.length, n);
      for (let j = 0; j < n; ++j) {
        const r = records[i * n + j],
          tr = tracks[j];
        const series = gap ? game[key].outcomes[game.choices[j]] : grid[key][j];
        assert.equal(+r.id, i + 1);
        if (gap) assert.equal(r.gap, game.choices[j]);
        assert.equal(labels[+series[i]], r.outcome);
        assert.equal(tr.end, +r.elapsed_ms);
        assert.equal(tr.trigger, +r.seen_ms);
        const from = pose.at(tr, 0),
          last = pose.at(tr, tr.end);
        near(from[7], -0.98);
        near(from[8], +r.offset);
        near(from[9], sizes[r.shape][2] / 2000 + 0.00005);
        near(2 * Math.atan2(from[13], from[10]), (Math.PI * r.angle) / 180, 0.00017);
        near(last[7], r.reach_mm / 1000);
        near(last[8], r.end_y_mm / 1000);
        near(last[9], r.end_z_mm / 1000);
        assert.deepEqual(pose.at(tr, tr.end + 500), last);
        for (let k = 0; k < tr.data.length; k += 14) {
          near(
            Math.hypot(tr.data[k + 10], tr.data[k + 11], tr.data[k + 12], tr.data[k + 13]),
            1,
            0.000105,
          );
          for (let z = 0; z < 14; ++z) assert(Number.isFinite(tr.data[k + z]));
          if (k) assert(tr.data[k] >= tr.data[k - 14]);
        }
        if (r.outcome === "placed") {
          const size = sizes[r.shape];
          for (let t = tr.end - 100; t <= tr.end; t += 4) {
            const c = corner(pose.at(tr, t), size);
            assert(c.margin >= -0.00022 && c.up >= Math.cos(0.088));
            assert(c.low >= -0.003 && c.low <= 0.003);
            worst = Math.min(worst, c.margin);
          }
          const lift = corner(pose.at(tr, tr.trigger + 1640), size);
          assert(lift.low > 0.118);
          height = Math.min(height, lift.low);
          ++ok;
        }
        ++total;
        frames += tr.n;
      }
    }
    delete PickReplay[key];
  }
  assert.equal(total, 12672);
  assert.equal(frames, 3587584);
  console.log({ total, frames, ok, minTrayMarginMm: 1000 * worst, minLiftMm: height * 1000 });
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
