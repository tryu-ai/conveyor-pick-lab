"use strict";
(() => {
  const $ = (id) => document.getElementById(id);
  let zh = document.documentElement.lang.startsWith("zh");
  const say = (en, cn) => (zh ? cn : en);
  const put = (id, value) => {
    $(id).textContent = value;
  };
  const ms = OnTime.ms;
  const ceiling = 86400e9;
  const fmt = (n) => n.toLocaleString(zh ? "zh-CN" : "en-US");
  const badge = (element, value) => element.setAttribute("aria-pressed", String(value));
  const demos = { fresh: OnTime.pair(DEMO.grouped), first: OnTime.pair(DEMO.first) };
  for (const row of demos.first.rows) row.group = demos.fresh.prior[row.row - 2].group;
  const equal = ["id,ok_a,ms_a,ok_b,ms_b"];
  for (let i = 0; i < 20; i++) {
    const t = i < 14 ? 50 : 200;
    equal.push(["j" + (i + 1), +(i < 14), t, +(i >= 6), t].join(","));
  }
  demos.tie = OnTime.pair(equal.join("\n"));
  let active,
    data,
    local = null,
    limit,
    byRow = false,
    invalid = false;
  let max,
    zoom = false,
    geometry = null,
    page = 0,
    token = 0,
    split = false,
    error = null;
  const PAGE = 6,
    palette = ["#006e60", "#aa421f"];
  function scale(t) {
    if (t <= 0) return 100e6;
    const base = 10 ** Math.floor(Math.log10(t));
    const step = Math.max(1, base / (t / base >= 3 ? 2 : 10));
    return Math.min(ceiling, Math.ceil(t / step) * step);
  }
  function axis(t) {
    const v = t / 1e6;
    if (t === 0) return "0";
    if (v >= 1e6) return +(v / 1e6).toFixed(3) + "M";
    if (v >= 1e4) return +(v / 1e3).toFixed(3) + "k";
    return +v.toPrecision(5) + "";
  }
  function renderGraph() {
    const canvas = $("lines"),
      w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (w <= 0 || h <= 0 || !data) return;
    const d = Math.min(window.devicePixelRatio || 1, 3),
      ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
    ctx.scale(d, d);
    ctx.lineJoin = "round";
    ctx.font = '12px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif';
    const left = Math.ceil(ctx.measureText(fmt(data.n)).width) + 12,
      right = w - 24,
      top = 10,
      bottom = h - 29;
    const dx = (t) => left + (t / max) * (right - left);
    const dy = (n) => bottom - (n / data.n) * (bottom - top);
    geometry = { left, right, top, bottom, dx, dy };
    ctx.fillStyle = "#4e6565";
    ctx.strokeStyle = "#d9e2dc";
    ctx.lineWidth = 1;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    const levels = Math.min(4, data.n);
    for (let j = 0; j <= levels; j++) {
      const n = Math.round((j * data.n) / levels),
        y = dy(n);
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(right, y);
      ctx.stroke();
      ctx.fillText(fmt(n), left - 9, y);
    }
    const stepCount = Math.max(1, Math.min(6, Math.floor((right - left) / (max < 1e6 ? 92 : 70)), max));
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (let i = 0; i <= stepCount; i++) {
      const t = Math.round((max * i) / stepCount),
        x = dx(t);
      const label = axis(t) + (i === stepCount ? " ms" : "");
      ctx.fillText(label, Math.min(x, w - ctx.measureText(label).width / 2 - 1), bottom + 9);
    }
    for (let k = 1; k <= 2; k++) {
      ctx.strokeStyle = palette[k - 1];
      ctx.lineWidth = 2.6;
      ctx.setLineDash(k === 1 ? [] : [6, 4]);
      ctx.beginPath();
      let prev = data.curve[0][k],
        lastPixel = -1,
        point = null;
      ctx.moveTo(left, dy(prev));
      const flush = () => {
        if (!point) return;
        const x = dx(point[0]);
        ctx.lineTo(x, dy(prev));
        prev = point[k];
        ctx.lineTo(x, dy(prev));
      };
      // Merge only events that land on the very same display pixel. Scores use every event.
      for (const p of data.curve) {
        if (p[0] > max) break;
        const px = Math.floor(dx(p[0]) * d);
        if (px !== lastPixel) {
          flush();
          lastPixel = px;
        }
        point = p;
      }
      flush();
      ctx.lineTo(right, dy(prev));
      ctx.stroke();
    }
    $("sliderWrap").style.marginLeft = left - 8 + "px";
    $("sliderWrap").style.marginRight = w - right - 8 + "px";
    pointer();
  }
  function pointer() {
    const marker = $("pointer");
    marker.hidden = true;
    if (!geometry || byRow || invalid || limit > max) return;
    const { top, bottom, dx, dy } = geometry,
      counts = OnTime.counts(data, limit);
    Object.assign(marker.style, {
      left: dx(limit) + "px",
      top: top + "px",
      height: bottom - top + "px",
    });
    $("aDot").style.top = dy(counts[0]) - top + "px";
    $("bDot").style.top = dy(counts[1]) - top + "px";
    marker.hidden = false;
  }
  function measure(v) {
    if (v === null) return "—";
    return ms(v);
  }
  function grouped(r) {
    const policy = r.policy;
    $("groups").hidden = !policy;
    const body = $("gBody");
    body.replaceChildren();
    put("gCopy", "");
    put("gHint", "");
    put("gRoom", "");
    $("gRoom").hidden = true;
    if (!policy) return;
    const fit = policy.fit > 0,
      n = fmt(data.n),
      a = fmt(r.a),
      b = fmt(r.b);
    $("groupExample").hidden = active === "local";
    put(
      "gTitle",
      fit
        ? say("Would the earlier choice travel?", "上一批的选择，下一批还管用吗？")
        : say("Look inside the task mix", "拆开看任务类型"),
    );
    for (const id of ["fitA", "fitB", "chosen"]) $(id).hidden = !fit;
    const names = new Map([
      ["amend", say("Updates", "改单")],
      ["receive", say("Receipts", "收货核对")],
      ["bid", say("Bids", "比价")],
    ]);
    for (const g of policy.groups) {
      const tr = document.createElement("tr");
      const c = document.createElement("th");
      c.scope = "row";
      c.textContent = active === "local" ? g.label : names.get(g.label);
      tr.append(c);
      const fraction = (d, k) => (d.n ? fmt(d[k]) + " / " + fmt(d.n) : "—");
      if (fit) {
        tr.insertCell().textContent = fraction(g.fit, "a");
        tr.insertCell().textContent = fraction(g.fit, "b");
        const e = tr.insertCell();
        e.textContent = g.pick + (g.fit.n ? "" : " *");
        e.className = g.pick === "A" ? "ta" : "tb";
      }
      for (const key of ["a", "b"]) {
        const cell = tr.insertCell();
        cell.textContent = fraction(g.test, key);
        if (key.toUpperCase() === g.pick) cell.className = "picked";
      }
      body.append(tr);
    }
    if (fit) {
      $("gRoom").hidden = false;
      if (policy.headroom === null) {
        put(
          "gRoom",
          say(
            "Even with no added time, this mix does not beat both individual systems on the current batch.",
            "本批即使分配任务不耗时，组合也没有超过两套系统中表现更好的那套。",
          ),
        );
      } else {
        const extra = ms(policy.headroom);
        put(
          "gRoom",
          say(
            "Freeze these choices and add the same delay to every mixed request. In this replay the mix stays ahead of both systems up to " +
              extra +
              " ms extra per job.",
            "固定这套选择，给组合的每条记录都加上相同的分配耗时。按这批记录回算，每条最多还能多花 " +
              extra +
              " 毫秒，仍能同时超过 A 和 B。",
          ),
        );
      }
      const picked = fmt(policy.onTime);
      put(
        "gCopy",
        say(
          "Choose by task on " +
            fmt(policy.fit) +
            " earlier jobs. On the " +
            n +
            " jobs above, the mix delivers " +
            picked +
            " correct answers on time, versus " +
            a +
            " with A alone or " +
            b +
            " with B alone.",
          "按前 " +
            fmt(policy.fit) +
            " 条记录分任务选模型。上面计分的 " +
            n +
            " 条里，这个组合按时答对 " +
            picked +
            " 条，全用 A 为 " +
            a +
            " 条，全用 B 为 " +
            b +
            " 条。",
        ),
      );
      const extra = policy.unseen
        ? say(
            " * New types use A on " + fmt(policy.unseen) + " jobs.",
            " * 新类型默认使用 A，共 " + fmt(policy.unseen) + " 条。",
          )
        : "";
      put(
        "gHint",
        say(
          "Correct in time / total. Each task uses the earlier winner, with ties going to A. Changing the limit recomputes those choices. The model runs are unchanged. Routing overhead is assumed zero. This is a retrospective comparison. For a new test, choose the limit and groups first.",
          "表中为按时答对数 / 总数。各类沿用前批赢家，平局选 A。调整时限会重算前批选择。假设分配任务不耗时，两边的原始耗时不变。这是回看，正式比较前请先定好时限和分组。",
        ) + extra,
      );
    } else {
      put(
        "gCopy",
        say(
          "Correct answers in time / total jobs for that task.",
          "每一类任务按时答对的条数 / 该类总数。",
        ),
      );
      put(
        "gHint",
        say(
          "Add a phase column with fit and test to check a choice from an earlier batch.",
          "可加入 phase 列，标记 fit 和 test，检验上一批的选择。",
        ),
      );
    }
  }
  function score() {
    $("waiting").hidden = !invalid;
    $("outcome").hidden = invalid;
    $("detail").hidden = invalid;
    $("timeError").hidden = !invalid;
    $("budget").setAttribute("aria-invalid", String(invalid));
    if (invalid) {
      $("groups").hidden = true;
      put(
        "timeError",
        say(
          "Enter 0–86,400,000 ms with up to six decimals, e.g. 0.5.",
          "请输入 0 到 86,400,000 之间的毫秒数，最多六位小数，如 0.5。",
        ),
      );
      pointer();
      return;
    }
    const r = OnTime.compare(data, byRow ? null : limit);
    grouped(r);
    const values = [r.a, r.b],
      N = fmt(data.n),
      unit = byRow ? say("Per row", "逐行时限") : ms(limit) + " ms";
    put(
      "scoreLabel",
      say("A vs B · " + unit + " · " + N + " jobs", "A 与 B · " + unit + " · 共 " + N + " 条"),
    );
    document.querySelector(".duet").classList.toggle("big", Math.max(...values) >= 10000);
    for (const [i, id] of ["A", "B"].entries()) {
      const side = data.sides[i];
      put("count" + id, fmt(values[i]));
      put("lab" + id, id + " · " + fmt(values[i]));
      put("late" + id, fmt(side.ok - values[i]));
      put("bad" + id, fmt(data.n - side.ok));
      put("right" + id, fmt(side.ok));
      put("p95" + id, measure(side.p95));
    }
    const who = r.delta > 0 ? "B" : "A",
      diff = fmt(Math.abs(r.delta));
    put(
      "winner",
      r.delta === 0
        ? say("Tied on this batch", "本批两者打平")
        : say(
            who + " delivered " + diff + " more correct answers in time",
            who + " 按时多答对 " + diff + " 条",
          ),
    );
    const pct = values.map((x) => ((100 * x) / data.n).toFixed(1) + "%");
    const miss = data.sides.map((s) => s.missing);
    put(
      "scoreHint",
      say(
        "On-time accuracy: A " + pct[0] + ", B " + pct[1] + ".",
        "按时答对率为 A " + pct[0] + "，B " + pct[1] + "。",
      ) +
        (miss.some(Boolean)
          ? say(
              " Missing times: A " + miss[0] + ", B " + miss[1] + ".",
              "缺失耗时为 A " + miss[0] + " 条，B " + miss[1] + " 条。",
            )
          : ""),
    );
    put("net", say("Net ", "净变化 ") + (r.delta > 0 ? "+" : "") + fmt(r.delta));
    put("gained", fmt(r.bOnly));
    put("lost", fmt(r.aOnly));
    put(
      "other",
      say(
        "Both succeeded on " + fmt(r.both) + ". Neither on " + fmt(r.neither) + ".",
        "两边都达标 " + fmt(r.both) + " 条，都未达标 " + fmt(r.neither) + " 条。",
      ),
    );
    const list = $("changed");
    list.replaceChildren();
    for (const x of r.changed) {
      const e = document.createElement("li");
      e.textContent =
        "A #" + x.row + " · B #" + x.rowB + " → " + (x.a ? "A" : "B") + say(" only", " 单独达标");
      list.append(e);
    }
    if (!r.changed.length) {
      const e = document.createElement("li");
      e.textContent = say("No changes.", "无差异。");
      list.append(e);
    }
    pointer();
  }
  function rowMode() {
    $("perRow").checked = byRow;
    $("budget").disabled = byRow;
    $("slide").setAttribute(
      "aria-valuetext",
      ms(limit) + " ms" + (byRow ? say(", uniform preview", "，统一时限预览") : ""),
    );
    put(
      "hint",
      byRow
        ? say(
            "Scores use individual limits. The chart shows a single deadline. Move the slider to try one.",
            "当前按每行时限计分。图中仍为统一时限，拖动即可切回。",
          )
        : say("Drag or tap the chart to try a shared deadline.", "拖动滑块或轻点图，试试统一时限。"),
    );
    put("zoom", zoom ? say("Full range", "看全程") : say("Zoom to limit", "放大时限附近"));
    $("zoom").hidden = !zoom && (byRow || limit === 0 || limit * 1.25 >= max || invalid);
    $("slide").max = String(max);
    $("slide").value = String(limit);
  }
  function set(t, options = {}) {
    limit = t;
    byRow = options.row === true && data.cap;
    invalid = false;
    if (!options.edit) $("budget").value = ms(limit);
    if (limit > max || options.reset) {
      max = scale(Math.max(data.largest, limit));
      zoom = false;
      renderGraph();
    }
    rowMode();
    score();
  }
  function go(t) {
    set(t);
    $("compare").scrollIntoView({ block: "start" });
    $("budget").focus({ preventScroll: true });
  }
  function intervals() {
    const runs = data.runs;
    const label = (r) => (r.lead === 0 ? say("Tie", "打平") : r.lead === 1 ? "A" : "B");
    put(
      "runsTitle",
      say("Explore all " + fmt(runs.length) + " intervals", "查看全部 " + fmt(runs.length) + " 个区间"),
    );
    const tb = $("breaks");
    tb.replaceChildren();
    for (const r of runs.slice(page * PAGE, (page + 1) * PAGE)) {
      const tr = document.createElement("tr");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "minor";
      btn.textContent = ms(r.start);
      btn.onclick = () => go(r.start);
      tr.insertCell().append(btn);
      tr.insertCell().textContent = r.end === null ? "∞" : ms(r.end);
      tr.insertCell().textContent = label(r);
      tb.append(tr);
    }
    const pages = Math.ceil(runs.length / PAGE);
    put("pos", page + 1 + " / " + pages);
    $("prev").disabled = page === 0;
    $("next").disabled = page + 1 === pages;
    $("prev").parentElement.hidden = pages === 1;
    let first = null,
      last = null,
      n = 0;
    for (const r of runs) {
      if (!r.lead) continue;
      if (last && last.lead !== r.lead) {
        if (!first) first = [last, r];
        n++;
      }
      last = r;
    }
    $("jump").hidden = !first;
    let note;
    if (first) {
      const next = ms(first[1].start),
        old = label(first[0]),
        leader = label(first[1]);
      const stop = ms(first[0].end);
      note = say(
        old + " loses its first lead at " + stop + " ms. " + leader + " moves ahead at " + next + " ms.",
        old + " 在 " + stop + " 毫秒结束首次领先，" + leader + " 从 " + next + " 毫秒起反超。",
      );
      if (n > 1)
        note += say(" The lead changes hands " + n + " times here.", "本批共 " + n + " 次换位。");
      put("jump", say("Try " + next + " ms", "试试 " + next + " 毫秒"));
      $("jump").onclick = () => go(first[1].start);
    } else {
      note = last
        ? say(
            "Only " + label(last) + " ever pulls ahead. Ties can still hide gains and losses.",
            "只有 " + label(last) + " 领先过。打平时，两边答对的记录也可能不同。",
          )
        : say(
            "Tied at every deadline. Compare the rows for differences.",
            "所有时限都打平，仍可逐行核对差异。",
          );
      $("jump").onclick = null;
    }
    put("swap", note);
  }
  function presets() {
    const bar = $("steps");
    bar.replaceChildren();
    const arr =
      active === "local"
        ? [0.25, 0.5, 0.75].map((f) => Math.floor(data.largest * f))
        : active === "tie"
          ? [50e6, 100e6]
          : [100e6, 200e6, 250e6];
    for (const t of new Set([...arr, data.largest])) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = t === data.largest ? say("All times", "看全程") : ms(t);
      btn.title = ms(t) + " ms";
      btn.onclick = () => set(t);
      bar.append(btn);
    }
  }
  function copy() {
    const own = active === "local",
      tie = active === "tie",
      batch = !own && !tie;
    put(
      "tag",
      own
        ? say("Local · paired records", "本机计算 · 逐条配对")
        : tie
          ? say("Constructed example · 20 tasks", "构造例子 · 20 个任务")
          : say("Measured generation · 288 synthetic tasks", "本地实测生成时间 · 288 道合成题"),
    );
    put(
      "headline",
      tie
        ? say("Same accuracy. Same p95. Same result?", "正确率和 p95 都一样，结果呢？")
        : own
          ? say("Which system finishes in time?", "你的任务，谁来得及？")
          : say("Which model is right in time?", "来得及答对的，有几题？"),
    );
    put(
      "deck",
      tie
        ? say(
            "Both get 14 out of 20 right. The full timing distributions match. Only the pairing of time and correctness differs.",
            "两边都答对 14 题，连整组耗时分布都相同。区别只在于，快的是哪些题。",
          )
        : own
          ? say(
              "Same tasks on both sides. Each timeout or failure still counts in the total.",
              "同一批任务在两边逐一对齐。超时、失败都计入分母。",
            )
          : say(
              "The 4B model gets more right overall. Change the time limit and see how many answers actually arrive in time.",
              "不设时限时，4B 模型答对得更多。给它们同样长的时间，看看各自能交付多少个正确答案。",
            ),
    );
    put("nameA", batch ? "A · 1.7B" : "A");
    put("nameB", batch ? "B · 4B" : "B");
    document
      .querySelectorAll("[data-source]")
      .forEach((btn) => badge(btn, btn.dataset.source === active));
    $("private").hidden = !local;
    $("capLabel").hidden = !data.cap;
    presets();
    intervals();
    rowMode();
    score();
    renderGraph();
  }
  function choose(name) {
    cancel();
    active = name;
    data = name === "local" ? local : demos[name];
    page = 0;
    zoom = false;
    invalid = false;
    byRow = data.cap;
    limit = name === "local" ? Math.ceil(data.largest / 2) : name === "tie" ? 100e6 : 200e6;
    max = scale(Math.max(limit, data.largest));
    $("budget").value = ms(limit);
    $("intervals").open = false;
    document.querySelector("#detail details").open = false;
    copy();
  }
  function lang() {
    document.documentElement.lang = say("en", "zh-Hans");
    document.title = say(DEMO.en, DEMO.zh);
    put("language", say("中文", "English"));
    document.querySelector(".picks").setAttribute("aria-label", say("Data source", "数据来源"));
    document.querySelectorAll("[data-e]").forEach((el) => {
      el.textContent = say(el.dataset.e, el.dataset.z);
    });
    $("belt").href = DEMO.home + (zh ? "zh/" : "");
    if (error) warn(error);
  }
  function warn(e) {
    error = e;
    $("feedback").hidden = !e;
    if (!e) {
      put("feedback", "");
      return;
    }
    const i = e.line || 0,
      j = e.other || 0;
    const notes = {
      size: ["Each file must be 8 MiB or less.", "每份文件最多 8 MiB。"],
      header: ["Check the headers and the selected format.", "请核对表头和所选格式。"],
      rows: ["Up to 100,000 data rows.", "每份最多 10 万条数据。"],
      id: ["IDs must be nonempty, without control characters.", "编号不能为空或含控制字符。"],
      shape: ["Check the number of fields.", "字段数与表头不符。"],
      quotes: ["Check CSV quoting.", "请检查 CSV 引号配对。"],
      field: ["Each field may hold at most 512 UTF-16 units.", "单个字段最多 512 个 UTF-16 单元。"],
      time: [
        "Check milliseconds, including times for all correct rows. Use up to six decimals.",
        "请检查毫秒值和答对记录的耗时，最多六位小数。",
      ],
      empty: ["Add at least one data row.", "请提供至少一条数据。"],
      duplicate: ["Duplicate ID, first used in record " + j + ".", "编号与第 " + j + " 条重复。"],
      limits: [
        "Deadlines differ or are missing in A #" + i + " and B #" + j + ".",
        "A 第 " + i + " 条和 B 第 " + j + " 条的时限缺失或不同。",
      ],
      group: [
        "Use short generic group labels with letters, numbers, - or _.",
        "请用文字、数字、连字符或下划线作为分组代号。",
      ],
      groups: ["Use at most 32 task groups.", "最多 32 个任务组。"],
      metadata: [
        "Groups or phases differ in A #" + i + " and B #" + j + ".",
        "A 第 " + i + " 条与 B 第 " + j + " 条的分组或批次不一致。",
      ],
      phase: ["For phase use fit or test.", "phase 列只接受 fit 或 test。"],
      split: ["Include at least one fit and one test record.", "请同时提供 fit 和 test 记录。"],
      unpaired: [
        i + " IDs only in A and " + j + " only in B. Check the pairings.",
        "仅 A 有 " + i + " 个编号，仅 B 有 " + j + " 个。请补齐。",
      ],
      flag: ["Use 0 or 1 for correctness.", "正确与否请填 0 或 1。"],
      select: ["Choose both files.", "请同时选择两份文件。"],
      file: ["Check that the file is readable UTF-8 CSV.", "请检查文件是否为可读的 UTF-8 CSV。"],
    };
    const prefix = e.side ? e.side + " · " : "";
    const num =
      i && !["limits", "unpaired", "metadata"].includes(e.message)
        ? say("Record " + i + ". ", "第 " + i + " 条。")
        : "";
    put(
      "feedback",
      prefix +
        num +
        say(...(notes[e.message] || notes.file)) +
        say(" No local results shown.", " 当前未显示本地结果。"),
    );
  }
  async function readFile(f, side) {
    try {
      if (f.size > OnTime.BYTES) throw Error("size");
      return new TextDecoder("utf-8", { fatal: true }).decode(await f.arrayBuffer());
    } catch (e) {
      throw Object.assign(Error(e.message === "size" ? "size" : "file"), { side });
    }
  }
  function clearFields() {
    for (const id of ["paste", "paired", "fileA", "fileB"]) $(id).value = "";
  }
  function cancel() {
    token++;
    $("load").disabled = false;
    $("use").setAttribute("aria-busy", "false");
  }
  async function upload() {
    $("load").disabled = true;
    $("use").setAttribute("aria-busy", "true");
    const job = ++token;
    warn(null);
    try {
      let d;
      if (split) {
        const a = $("fileA").files[0],
          b = $("fileB").files[0];
        if (!a || !b) throw Error("select");
        const [u, v] = await Promise.all([readFile(a, "A"), readFile(b, "B")]);
        if (job !== token) return;
        d = OnTime.pair(u, v);
      } else {
        const f = $("paired").files[0],
          t = f ? await readFile(f, "") : $("paste").value;
        if (job !== token) return;
        d = OnTime.pair(t);
      }
      local = d;
      clearFields();
      choose("local");
      $("headline").focus({ preventScroll: true });
      $("headline").scrollIntoView({ block: "start" });
    } catch (e) {
      if (job !== token) return;
      local = null;
      choose("fresh");
      warn(e);
      $("feedback").focus();
    }
  }
  function download(name, content) {
    const a = document.createElement("a");
    const href = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
    a.href = href;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 30000);
  }
  function tab(two) {
    split = two;
    cancel();
    warn(null);
    $("singleSource").hidden = two;
    $("doubleSource").hidden = !two;
    badge($("one"), !two);
    badge($("two"), two);
  }
  $("language").onclick = () => {
    zh = !zh;
    lang();
    copy();
  };
  document.querySelectorAll("[data-source]").forEach(
    (btn) =>
      (btn.onclick = () => {
        warn(null);
        choose(btn.dataset.source);
      }),
  );
  $("perRow").onchange = () => set(limit, { row: $("perRow").checked });
  $("budget").oninput = () => {
    const v = $("budget").value;
    let t;
    try {
      t = OnTime.ns(v);
    } catch {
      invalid = true;
      rowMode();
      score();
      return;
    }
    set(t, { edit: true });
  };
  $("budget").onkeydown = (e) => {
    if (e.key === "Escape") set(limit);
    if (e.key === "Enter" && !invalid) {
      set(limit);
      $("budget").blur();
    }
  };
  $("slide").oninput = (e) => set(Math.round(e.target.valueAsNumber));
  $("slide").onkeydown = (e) => {
    const sign = ["ArrowUp", "ArrowRight"].includes(e.key)
      ? 1
      : ["ArrowDown", "ArrowLeft"].includes(e.key)
        ? -1
        : 0;
    if (sign) {
      e.preventDefault();
      set(Math.min(max, Math.max(0, limit + sign * Math.max(1, Math.round(max / 600)))));
    }
  };
  $("zoom").onclick = () => {
    zoom = !zoom;
    max = zoom ? scale(Math.ceil(limit * 1.25)) : scale(Math.max(limit, data.largest));
    rowMode();
    renderGraph();
  };
  function move(e) {
    if (!geometry || e.button > 0) return;
    const x = e.clientX - $("plot").getBoundingClientRect().left;
    const f = Math.max(0, Math.min(1, (x - geometry.left) / (geometry.right - geometry.left)));
    set(Math.round(f * max));
  }
  $("plot").onpointerdown = (e) => {
    if (e.button === 0) {
      $("plot").setPointerCapture(e.pointerId);
      move(e);
    }
  };
  $("plot").onpointermove = (e) => {
    if ($("plot").hasPointerCapture(e.pointerId)) move(e);
  };
  $("prev").onclick = () => {
    if (page > 0) {
      page--;
      intervals();
    }
  };
  $("next").onclick = () => {
    if ((page + 1) * PAGE < data.runs.length) {
      page++;
      intervals();
    }
  };
  $("one").onclick = () => tab(false);
  $("two").onclick = () => tab(true);
  $("load").onclick = upload;
  $("paste").oninput = () => {
    cancel();
    $("paired").value = "";
    warn(null);
  };
  for (const id of ["paired", "fileA", "fileB"])
    $(id).onchange = () => {
      cancel();
      if (id === "paired") $("paste").value = "";
      warn(null);
    };
  $("clear").onclick = () => {
    local = null;
    clearFields();
    warn(null);
    choose("fresh");
  };
  $("sample").onclick = () => download("paired-template.csv", OnTime.TEMPLATE);
  $("batchCSV").onclick = () => download("paired-first-batch.csv", DEMO.first);
  $("batchPair").onclick = () => download("paired-batches.csv", DEMO.grouped);
  $("groupExample").onclick = () => {
    warn(null);
    choose("fresh");
    set(250e6);
    $("groups").scrollIntoView({ block: "center" });
  };
  $("results").onclick = () => {
    if (!invalid) download("paired-scores.csv", OnTime.compare(data, byRow ? null : limit, true).csv);
  };
  $("offline").hidden = location.protocol === "file:";
  if ("ResizeObserver" in window) new ResizeObserver(renderGraph).observe($("plot"));
  window.addEventListener("resize", renderGraph);
  window.addEventListener("beforeprint", renderGraph);
  lang();
  choose("fresh");
})();
