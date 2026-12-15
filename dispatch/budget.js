"use strict";
/* Exploratory sensitivity check. Add only to the known crop, never to the full-page baseline. */
const CropBudget = ((D) => {
  function scan(data, model, block, variant, plan, strict, pose) {
    const raw = D.rows(data, model, block, "full"),
      crop = D.rows(data, model, block, "crop");
    if (
      raw.length !== crop.length ||
      raw.some((r, i) => r.uid !== crop[i].uid || r.expect !== crop[i].expect)
    )
      throw Error("unpaired");
    const run = (records) => D.evaluate(data, records, variant, plan, strict, pose);
    const base = run(raw);
    const series = [];
    for (let i = 0; i <= data.last; i++) {
      const extra = i * data.period;
      const test = run(crop.map((r) => ({ ...r, ns: r.ns + extra * 1e6 })));
      const { clean, placed, passed, wrong_placed, timeout } = test.counts;
      const { gained, lost } = D.delta(base.flags, test.flags);
      series.push({ extra, clean, placed, passed, wrong_placed, timeout, gained, lost });
    }
    return {
      baseline: base.counts,
      series,
      query: { model, block, variant, plan, parser: strict ? "strict" : "normal", pose: pose || "all" },
    };
  }
  // Return all contiguous runs of qualifying grid points, including singletons.
  function bands(view, test) {
    const output = [];
    let here = null;
    for (const row of view.series) {
      if (test(row, view.baseline)) {
        if (here === null) {
          here = [row.extra, row.extra];
          output.push(here);
        }
        here[1] = row.extra;
      } else here = null;
    }
    return output;
  }
  function asCsv(view) {
    const { query, baseline } = view;
    const rows = [];
    for (const p of view.series) {
      const r = {
        ...query,
        attempts: baseline.attempts,
        full_clean: baseline.clean,
        full_placed: baseline.placed,
        full_wrong_placed: baseline.wrong_placed,
        extra_ms: p.extra,
        crop_clean: p.clean,
        crop_placed: p.placed,
        crop_passed: p.passed,
        crop_wrong_placed: p.wrong_placed,
        crop_timeout: p.timeout,
        paired_gained: p.gained,
        paired_lost: p.lost,
      };
      if (!rows.length) rows.push(Object.keys(r).join(","));
      rows.push(Object.values(r).join(","));
    }
    return rows.join("\n") + "\n";
  }
  return { scan, bands, asCsv };
})(typeof module !== "undefined" && module.exports ? require("./dispatch.js") : Dispatch);
if (typeof module !== "undefined" && module.exports) module.exports = CropBudget;
