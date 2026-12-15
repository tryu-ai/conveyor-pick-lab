"use strict";
// The browser and CLI replay observed outcomes. No physics or model inference runs here.
const Dispatch = ((io) => {
  const plans = ["stale", "early", "track", "instant"];
  const good = (x) => x === "placed" || x === "passed";
  function need(ok, reason, line = 0) {
    if (!ok) throw Object.assign(Error(reason), { line });
  }
  function decode(raw, strict = false) {
    if (strict) return raw === "Y" || raw === "N" ? raw : "?";
    const s = raw.trim().toLowerCase();
    return s === "y" || s === "yes" ? "Y" : s === "n" || s === "no" ? "N" : "?";
  }
  function rows(d, key, block, mode) {
    const sample = d.trials[key][block - 1][mode];
    const notes = d.metadata[mode === "text" ? "text" : "sheet"];
    return sample.map(([raw, ns, tokens], i) => ({ ...notes[i], raw, ns, tokens, idx: i + 1 }));
  }
  function parse(text) {
    const records = [];
    let names;
    const keys = ["expected", "answer", "elapsed_ms"];
    for (const { cells, record } of io.csv(text)) {
      if (!names) {
        names = cells.map((x) => x.toLowerCase());
        need(names.length === 3 && keys.every((k) => names.includes(k)), "header", record);
        continue;
      }
      need(cells.length === 3, "shape", record);
      need(records.length < 10000, "rows", record);
      const [expect, raw, time] = keys.map((k) => cells[names.indexOf(k)]);
      need(expect === "Y" || expect === "N", "expected", record);
      need(["", "?"].includes(raw) || decode(raw) !== "?", "answer", record);
      const ns = time === "" && decode(raw) === "?" ? null : io.ns(time, record);
      records.push({ expect, raw, ns, idx: record });
    }
    need(records.length > 0, "empty");
    return records;
  }
  function detail(d, plant, r, pose, plan, strict) {
    const choice = decode(r.raw, strict);
    const t = r.ns === null ? null : Math.ceil(r.ns / (d.period * 1e6));
    const tick =
      t === null
        ? null
        : plan === "instant"
          ? 0
          : Math.max(0, t - (plan === "early" ? plant.lead[pose] : 0));
    let label;
    let mechanical = "";
    if (choice === "?") label = "invalid";
    else if (tick === null || tick > d.last) label = "timeout";
    else {
      if (choice === "Y") {
        const line = plant.outcomes[pose][Number(plan === "track")];
        mechanical = d.arm[Number(line[tick])];
        need(Boolean(mechanical), "pose");
      }
      if (choice !== r.expect) label = choice === "Y" ? "wrong_call" : "omitted";
      else label = choice === "Y" ? mechanical : "passed";
    }
    return { label, tick, choice, mechanical };
  }
  function classify(input, strict) {
    let labels = 0,
      unresolved = 0,
      positive = 0;
    const times = [];
    for (const r of input) {
      if (r.ns !== null) times.push(r.ns);
      positive += +(r.expect === "Y");
      const y = decode(r.raw, strict);
      labels += +(y === r.expect);
      unresolved += +(y === "?");
    }
    const n = input.length;
    need(n > 0, "empty");
    const complete = times.length === n;
    times.sort((a, b) => a - b);
    const mid = (times[Math.floor(n / 2)] + times[Math.floor((n - 1) / 2)]) / 2;
    return {
      requests: n,
      positive,
      labels,
      unresolved,
      p50_ms: complete ? mid / 1e6 : null,
      p95_ms: complete ? times[Math.ceil(0.95 * n) - 1] / 1e6 : null,
      max_ms: complete ? times.at(-1) / 1e6 : null,
    };
  }
  function setup(d, variant, pose) {
    const plant = d.plants[variant];
    need(plant && Number.isInteger(pose) && pose >= 0 && pose <= d.cases.length, "pose");
    return { plant, from: pose ? pose - 1 : 0, to: pose || d.cases.length };
  }
  function evaluate(d, input, variant, plan, strict = false, pose = 0) {
    need(plans.includes(plan), "plan");
    const { plant, from, to } = setup(d, variant, pose);
    const counts = {
      attempts: input.length * (to - from),
      clean: 0,
      invalid: 0,
      timeout: 0,
      omitted: 0,
      wrong_call: 0,
      passed: 0,
    };
    for (const key of d.arm) counts[key] = 0;
    counts.wrong_placed = 0;
    const flags = new Uint8Array(counts.attempts);
    let cursor = 0;
    for (const r of input)
      for (let i = from; i < to; i++) {
        const item = detail(d, plant, r, i, plan, strict);
        counts[item.label]++;
        if (item.label === "wrong_call" && item.mechanical === "placed") counts.wrong_placed++;
        flags[cursor++] = +good(item.label);
      }
    counts.clean = counts.placed + counts.passed;
    return { counts, flags };
  }
  function delta(a, b) {
    need(a.length === b.length, "length");
    let gained = 0,
      lost = 0;
    for (let i = 0; i < a.length; i++) {
      if (b[i] > a[i]) gained++;
      if (b[i] < a[i]) lost++;
    }
    return { pairs: a.length, gained, lost, net: gained - lost };
  }
  function summary(d, input, variant, strict = false, pose = 0) {
    const totals = classify(input, strict);
    const by = {};
    for (const plan of plans) by[plan] = evaluate(d, input, variant, plan, strict, pose);
    const paired = {};
    for (const plan of plans) paired[plan] = delta(by.stale.flags, by[plan].flags);
    return { totals, by, paired };
  }
  function exportCounts(s, variant, strict, pose) {
    const lines = [];
    for (const plan of plans) {
      const line = {
        variant,
        parser: strict ? "strict" : "normal",
        pose: pose || "all",
        plan,
        ...s.totals,
        ...s.by[plan].counts,
        pairs: s.paired[plan].pairs,
        paired_gained: s.paired[plan].gained,
        paired_lost: s.paired[plan].lost,
        paired_net: s.paired[plan].net,
      };
      if (!lines.length) lines.push(Object.keys(line).join(","));
      lines.push(Object.values(line).join(","));
    }
    return lines.join("\n") + "\n";
  }
  function exportRows(d, input, variant, strict, pose) {
    const { plant, from, to } = setup(d, variant, pose);
    const list = ["record,variant,parser,pose,plan,expected,decision,elapsed_ms,delay_ms,outcome,arm"];
    for (const r of input)
      for (let i = from; i < to; i++)
        for (const plan of plans) {
          const x = detail(d, plant, r, i, plan, strict);
          list.push(
            [
              r.idx,
              variant,
              strict ? "strict" : "normal",
              i + 1,
              plan,
              r.expect,
              x.choice,
              r.ns === null ? "" : io.ms(r.ns),
              x.tick === null ? "" : x.tick * d.period,
              x.label,
              x.mechanical,
            ].join(","),
          );
        }
    return list.join("\n") + "\n";
  }
  const TEMPLATE =
    "expected,answer,elapsed_ms\nY,Y,248.0415\nN,Y,239.463292\nN,N,56\nY,Yes,88\nY,?,\nN,N,501\n";
  return {
    plans,
    decode,
    rows,
    parse,
    detail,
    classify,
    evaluate,
    delta,
    summary,
    exportCounts,
    exportRows,
    good,
    TEMPLATE,
  };
})(typeof module !== "undefined" && module.exports ? require("./deadline/pairs.js") : OnTime);
if (typeof module !== "undefined" && module.exports) module.exports = Dispatch;
