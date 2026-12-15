#!/usr/bin/env node
"use strict";
const fs = require("node:fs"),
  D = require("./dispatch.js"),
  now = require("./deadline/pairs.js");
const data = require("./evidence.json");
const usage =
  "node cli.cjs input.csv [base|fast|fine] [all|1..16] [normal|strict] [counts|rows]\nnode cli.cjs --sample";
function check(ok) {
  if (!ok) throw Error("usage");
}
try {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === "--sample") {
    process.stdout.write(D.TEMPLATE);
  } else if (args.length === 1 && args[0] === "--help") {
    console.log(usage);
  } else {
    const [path, v = "base", p = "all", mode = "normal", format = "counts"] = args;
    check(
      path &&
        args.length <= 5 &&
        Object.hasOwn(data.plants, v) &&
        /^(all|[1-9]|1[0-6])$/.test(p) &&
        ["normal", "strict"].includes(mode) &&
        ["counts", "rows"].includes(format),
    );
    const info = fs.statSync(path);
    if (!info.isFile() || info.size > now.BYTES) throw Error("size");
    const rows = D.parse(new TextDecoder("utf-8", { fatal: true }).decode(fs.readFileSync(path)));
    const pose = p === "all" ? 0 : +p,
      strict = mode === "strict";
    process.stdout.write(
      format === "counts"
        ? D.exportCounts(D.summary(data, rows, v, strict, pose), v, strict, pose)
        : D.exportRows(data, rows, v, strict, pose),
    );
  }
} catch (e) {
  const errors = [
    "shape",
    "size",
    "header",
    "csv",
    "quote",
    "columns",
    "cell",
    "rows",
    "expected",
    "answer",
    "time",
    "empty",
  ];
  console.error(
    e.message === "usage"
      ? usage
      : "Cannot read input. " +
          (errors.includes(e.message) ? e.message : "Check the file and UTF-8 format.") +
          (Number.isInteger(e.line) && e.line ? " (record " + e.line + ")" : ""),
  );
  process.exitCode = 2;
}
