"use strict";
// Pure paired deadline analysis. Count times as integer ns to avoid moving a boundary.
const OnTime = (() => {
  const MAX = 100000,
    BYTES = 8 * 1024 * 1024;
  const UNITS = 1e6;
  class Fault extends Error {
    constructor(code, line = 0, two = 0) {
      super(code);
      this.line = line;
      this.other = two;
    }
  }
  function need(ok, what, row, other) {
    if (!ok) throw new Fault(what, row, other);
  }
  function ns(value, row = 0) {
    const s = String(value).trim();
    need(/^\d{1,8}(\.\d{1,6})?$/.test(s), "time", row);
    const [a, b = ""] = s.split("."),
      n = Number(a) * UNITS + Number(b.padEnd(6, "0"));
    need(Number.isSafeInteger(n) && n >= 0 && n <= 86400000 * UNITS, "time", row);
    return n;
  }
  function ms(n) {
    need(Number.isSafeInteger(n) && n >= 0, "time", 0);
    const f = String(n % UNITS)
      .padStart(6, "0")
      .replace(/0+$/, "");
    return String(Math.floor(n / UNITS)) + (f ? "." + f : "");
  }
  function* csv(text, width = 8) {
    need(
      typeof text === "string" &&
        text.length <= BYTES &&
        new TextEncoder().encode(text).byteLength <= BYTES,
      "size",
    );
    if (text.startsWith("\ufeff")) text = text.slice(1);
    let field = "",
      cells = [],
      start = true,
      quoted = false,
      closed = false,
      record = 1;
    for (let i = 0; i <= text.length; ++i) {
      const ch = text[i];
      if (quoted) {
        need(ch !== undefined, "quotes", record);
        if (ch === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            quoted = false;
            closed = true;
          }
        } else field += ch;
      } else if (ch === undefined || ch === "," || ch === "\r" || ch === "\n") {
        cells.push(field.trim());
        need(cells.length <= width, "shape", record);
        if (ch !== ",") {
          if (cells.length > 1 || cells[0].length || closed) yield { cells, record };
          if (ch === "\r" && text[i + 1] === "\n") i++;
          record++;
          cells = [];
        }
        field = "";
        start = true;
        closed = false;
      } else if (ch === '"') {
        need(start && !closed, "quotes", record);
        quoted = true;
        start = false;
      } else if (!closed) {
        field += ch;
        start = false;
      } else need(ch === " " || ch === "\t", "quotes", record);
      need(field.length <= 512, "field", record);
    }
  }
  function read(text, single = false) {
    const base = single ? ["id", "ok", "ms"] : ["id", "ok_a", "ms_a", "ok_b", "ms_b"];
    const seen = new Map();
    let names, limits, grouped, phased;
    const labels = new Set();
    function result(o, t, line) {
      need(o === "0" || o === "1", "flag", line);
      const time = t === "" && o === "0" ? null : ns(t, line);
      return { ok: o === "1", time };
    }
    for (const { cells, record: i } of csv(text)) {
      if (!names) {
        names = cells.map((k) => k.toLowerCase());
        limits = names.includes("limit_ms");
        grouped = names.includes("group");
        phased = names.includes("phase");
        need(
          (!phased || grouped) &&
            names.length === base.length + Number(limits) + Number(grouped) + Number(phased) &&
            base.every((k) => names.includes(k)),
          "header",
          i,
        );
        continue;
      }
      need(cells.length === names.length, "shape", i);
      const get = (k) => cells[names.indexOf(k)],
        id = get("id");
      need(id.length > 0 && !/[\0-\x1F\x7F]/.test(id), "id", i);
      need(!seen.has(id), "duplicate", i, seen.get(id)?.row);
      need(seen.size < MAX, "rows", i);
      const a = single ? result(get("ok"), get("ms"), i) : result(get("ok_a"), get("ms_a"), i);
      const b = single ? null : result(get("ok_b"), get("ms_b"), i);
      const group = grouped ? get("group") : null;
      const phase = phased ? get("phase") : null;
      if (grouped) {
        need(/^[\p{L}\p{N}_-]{1,40}$/u.test(group), "group", i);
        labels.add(group);
        need(labels.size <= 32, "groups", i);
      }
      if (phased) need(phase === "fit" || phase === "test", "phase", i);
      seen.set(id, { a, b, row: i, group, phase, limit: limits ? ns(get("limit_ms"), i) : null });
    }
    need(seen.size > 0, "empty");
    return seen;
  }
  function pair(left, right) {
    const separate = right !== undefined;
    function input(text, side) {
      try {
        return read(text, separate);
      } catch (e) {
        if (separate) e.side = side;
        throw e;
      }
    }
    const set = input(left, "A");
    const rows = [];
    if (separate) {
      const two = input(right, "B");
      let only = 0;
      for (const key of set.keys()) if (!two.has(key)) only++;
      const other = two.size - set.size + only;
      need(only === 0 && other === 0, "unpaired", only, other);
      for (const [id, d] of set) {
        const b = two.get(id);
        need(d.limit === b.limit, "limits", d.row, b.row);
        need(d.group === b.group && d.phase === b.phase, "metadata", d.row, b.row);
        rows.push({ ...d, b: b.a, rowB: b.row });
      }
    } else for (const d of set.values()) rows.push({ ...d, rowB: d.row });
    if (rows[0].phase !== null) {
      const prior = rows.filter((r) => r.phase === "fit");
      need(prior.length > 0 && prior.length < rows.length, "split");
      const d = analyze(rows.filter((r) => r.phase === "test"));
      d.prior = prior;
      return d;
    }
    return analyze(rows);
  }
  function analyze(rows) {
    need(rows.length > 0 && rows.length <= MAX, "rows");
    const changes = new Map([[0, [0, 0]]]),
      cap = rows[0].limit !== null;
    let largest = 0;
    const sides = ["a", "b"].map((side, i) => {
      let ok = 0;
      const times = [];
      for (const d of rows) {
        const x = d[side];
        need(
          typeof x.ok === "boolean" &&
            ((!x.ok && x.time === null) ||
              (Number.isSafeInteger(x.time) && x.time >= 0 && x.time <= 86400 * 1e9)),
          "time",
          d.row,
        );
        need(
          cap
            ? Number.isSafeInteger(d.limit) && d.limit >= 0 && d.limit <= 86400 * 1e9
            : d.limit === null,
          "limits",
          d.row,
        );
        if (x.time !== null) {
          times.push(x.time);
          largest = Math.max(largest, x.time);
        }
        if (x.ok) {
          ok++;
          if (!changes.has(x.time)) changes.set(x.time, [0, 0]);
          changes.get(x.time)[i]++;
        }
      }
      times.sort((a, b) => a - b);
      return {
        ok,
        missing: rows.length - times.length,
        p95: times.length === rows.length ? times[Math.ceil(0.95 * times.length) - 1] : null,
      };
    });
    // Apply all equal-time events in a single step. An interval is [start,end).
    let a = 0,
      b = 0;
    const runs = [],
      curve = [];
    for (const t of [...changes.keys()].sort((a, b) => a - b)) {
      const z = changes.get(t);
      a += z[0];
      b += z[1];
      curve.push([t, a, b]);
      const lead = Math.sign(a - b),
        last = runs.at(-1);
      if (!last || last.lead !== lead) {
        if (last) last.end = t;
        runs.push({ start: t, end: null, lead });
      }
    }
    return { rows, n: rows.length, sides, curve, runs, cap, largest };
  }
  function counts(data, limit) {
    need(Number.isSafeInteger(limit) && limit >= 0 && limit <= 86400 * 1e9, "time");
    const points = data.curve;
    let lo = 0,
      hi = points.length;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (points[mid][0] <= limit) lo = mid;
      else hi = mid;
    }
    return points[lo].slice(1);
  }
  function policy(data, limit, best) {
    if (data.rows[0].group == null) return null;
    const groups = new Map();
    function add(d, fit) {
      if (!groups.has(d.group))
        groups.set(d.group, { label: d.group, fit: { n: 0, a: 0, b: 0 }, test: { n: 0, a: 0, b: 0 } });
      const g = groups.get(d.group),
        s = fit ? g.fit : g.test,
        t = limit === null ? d.limit : limit;
      s.n++;
      s.a += +(d.a.ok && d.a.time <= t);
      s.b += +(d.b.ok && d.b.time <= t);
    }
    for (const d of data.prior || []) add(d, true);
    for (const d of data.rows) add(d, false);
    let routed = 0,
      unseen = 0;
    for (const g of groups.values()) {
      g.pick = data.prior ? (g.fit.a >= g.fit.b ? "A" : "B") : null;
      if (data.prior) {
        routed += g.pick === "A" ? g.test.a : g.test.b;
        if (!g.fit.n) unseen += g.test.n;
      }
    }
    // The mix needs best+1 successes. Among those correct in time, the
    // (best+1)-th largest slack is the last feasible common extra delay.
    let headroom = null;
    if (data.prior && routed > best) {
      const slack = [];
      for (const d of data.rows) {
        const s = groups.get(d.group).pick === "A" ? d.a : d.b;
        const budget = limit === null ? d.limit : limit;
        if (s.ok && s.time <= budget) slack.push(budget - s.time);
      }
      slack.sort((x, y) => y - x);
      headroom = slack[best];
    }
    return {
      headroom,
      groups: [...groups.values()],
      fit: data.prior?.length || 0,
      unseen,
      onTime: data.prior ? routed : null,
    };
  }
  function compare(data, limit = null, save = false) {
    const useRow = limit === null;
    if (useRow) need(data.cap, "limits");
    else need(Number.isSafeInteger(limit) && limit >= 0 && limit <= 86400 * 1e9, "time");
    let both = 0,
      aOnly = 0,
      bOnly = 0,
      neither = 0;
    const exportRows = save
      ? ["record_a,record_b,limit_ms,ok_a,ms_a,ok_b,ms_b,on_time_a,on_time_b"]
      : null;
    const changed = [];
    for (const d of data.rows) {
      const l = useRow ? d.limit : limit;
      const a = d.a.ok && d.a.time <= l,
        b = d.b.ok && d.b.time <= l;
      if (a && b) both++;
      else if (a) aOnly++;
      else if (b) bOnly++;
      else neither++;
      if (a !== b && changed.length < 8) changed.push({ row: d.row, rowB: d.rowB, a, b });
      if (save)
        exportRows.push(
          [
            d.row,
            d.rowB,
            ms(l),
            +d.a.ok,
            d.a.time === null ? "" : ms(d.a.time),
            +d.b.ok,
            d.b.time === null ? "" : ms(d.b.time),
            +a,
            +b,
          ].join(","),
        );
    }
    const a = both + aOnly,
      b = both + bOnly;
    return {
      a,
      b,
      both,
      aOnly,
      bOnly,
      neither,
      delta: b - a,
      changed,
      policy: policy(data, limit, Math.max(a, b)),
      csv: save ? exportRows.join("\n") + "\n" : null,
    };
  }
  const TEMPLATE =
    "id,ok_a,ms_a,ok_b,ms_b,limit_ms\nr1,1,82,1,162,120\nr2,0,97,1,154,220\nr3,1,76,0,,110\nr4,1,105,1,154,180\n";
  return { pair, analyze, counts, compare, read, ms, ns, TEMPLATE, BYTES, MAX, csv };
})();
if (typeof module !== "undefined" && module.exports) module.exports = OnTime;
