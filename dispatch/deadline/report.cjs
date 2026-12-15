#!/usr/bin/env node
"use strict";
const fs = require("node:fs");
const time = require("./pairs.js");
function file(p) {
  const stat = fs.statSync(p);
  if (!stat.isFile() || stat.size > time.BYTES) throw new Error("file");
  return new TextDecoder("utf-8", { fatal: true }).decode(fs.readFileSync(p));
}
try {
  const args = process.argv.slice(2);
  if (args.length < 2 || args.length > 3) throw new Error("usage");
  const limit = args[0] === "row" ? null : time.ns(args[0]);
  const d = time.pair(file(args[1]), args.length === 3 ? file(args[2]) : undefined);
  const { a, b, both, aOnly, bOnly, neither, policy } = time.compare(d, limit);
  const slim = ({ ok, p95, missing }) => ({
    right: ok,
    p95_ms: p95 === null ? null : time.ms(p95),
    missing,
  });
  console.log(
    JSON.stringify(
      {
        n: d.n,
        limit_ms: limit === null ? "row" : time.ms(limit),
        a: { ...slim(d.sides[0]), on_time: a },
        b: { ...slim(d.sides[1]), on_time: b },
        both,
        aOnly,
        bOnly,
        neither,
        ...(policy
          ? {
              grouped: {
                fit: policy.fit,
                unseen: policy.unseen,
                routed_on_time: policy.onTime,
                max_extra_ms_to_beat_both: policy.headroom === null ? null : time.ms(policy.headroom),
                groups: policy.groups.map(({ fit, test, pick }, i) => ({
                  number: i + 1,
                  fit,
                  test,
                  pick,
                })),
              },
            }
          : {}),
        uniform_limit_intervals: d.runs.map((r) => ({
          from_inclusive_ms: time.ms(r.start),
          to_exclusive_ms: r.end === null ? null : time.ms(r.end),
          leader: r.lead > 0 ? "A" : r.lead < 0 ? "B" : "tie",
        })),
      },
      null,
      2,
    ),
  );
} catch (e) {
  const errors = [
    "usage",
    "file",
    "shape",
    "quotes",
    "time",
    "limit",
    "limits",
    "id",
    "field",
    "flag",
    "header",
    "duplicate",
    "unpaired",
    "rows",
    "group",
    "groups",
    "split",
    "metadata",
    "phase",
    "size",
    "empty",
  ];
  console.error("node report.cjs 200 paired.csv    |    node report.cjs row a.csv b.csv");
  console.error(errors.includes(e.message) ? e.message : "input", e.line || "", e.other || "");
  process.exitCode = 2;
}
