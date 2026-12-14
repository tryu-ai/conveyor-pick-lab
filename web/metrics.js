"use strict";
const Score = (() => {
  const int = (x) => Number.isSafeInteger(x) && x >= 0;
  const p = (x) => Number.isFinite(x) && x >= 0;
  const meter = (v, max) => (max === 0 ? null : v / max);
  function tally(series) {
    if (!/^[0-4]+$/.test(series)) throw RangeError("Unresolved or unknown outcome");
    const bins = [0, 0, 0, 0, 0];
    for (const item of series) ++bins[+item];
    return { n: series.length, seen: series.length - bins[1], ok: bins[0], bins };
  }
  function pair(a, b) {
    if (!a.length || a.length !== b.length) throw RangeError("Unpaired");
    const k = [0, 0, 0, 0],
      cells = [];
    for (let i = 0; i < a.length; ++i) {
      const c = (a[i] === "0" ? 0 : 1) + (b[i] === "0" ? 0 : 2);
      k[c]++;
      cells.push(c);
    }
    return { counts: k, cells };
  }
  function rates(n, seen, ok) {
    if (![n, seen, ok].every(int) || !n || seen > n || ok > seen) throw RangeError("Order");
    return [(n - seen) / n, (seen - ok) / n, ok / n];
  }
  function weighted(series, w) {
    if (w.length !== 4 || !w.every(p) || series.length !== 224) throw RangeError("Weights");
    const denom = w.reduce((a, b) => a + b);
    if (!denom || !Number.isFinite(denom)) throw RangeError("Zero");
    const parts = w.map((weight, i) => {
      const { n, seen, ok } = tally(series.slice(i * 56, i * 56 + 56));
      return rates(n, seen, ok).map((x) => x * weight);
    });
    return parts[0].map((_, i) => parts.reduce((v, a) => v + a[i], 0) / denom);
  }
  function scenario(a, b, r) {
    if (!(a.length === 3 && b.length === 3 && [...a, ...b].every((x) => p(x) && x <= 1 + 1e-10)))
      throw RangeError("Rates");
    if ([a, b].some((arr) => Math.abs(1 - arr.reduce((x, y) => x + y)) > 1e-10))
      throw RangeError("Sum");
    const { early, late, attempts, fixed, events, price, stop, amin, astaff, bmin, bstaff } = r;
    if (
      ![attempts, events, astaff, bstaff].every(int) ||
      attempts === 0 ||
      ![early, late, fixed, price, stop, amin, bmin].every(p)
    )
      throw RangeError("Costs");
    const upstream = (a[0] - b[0]) * early * attempts;
    const downstream = (a[1] - b[1]) * late * attempts;
    const workers = (events * (amin * astaff - bmin * bstaff) * price) / 60;
    const downtime = events * (amin - bmin) * stop;
    const ceiling = upstream + downstream + workers + downtime;
    if (!Number.isFinite(ceiling)) throw RangeError("Amounts");
    return {
      upstream,
      downstream,
      workers,
      downtime,
      ceiling,
      net: ceiling - fixed,
      delta: (b[2] - a[2]) * attempts,
    };
  }
  return { meter, tally, pair, rates, weighted, scenario };
})();
if (typeof module !== "undefined") module.exports = Score;
