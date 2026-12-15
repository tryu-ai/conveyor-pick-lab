"use strict";
(() => {
  const D = Dispatch,
    { data: d, poses } = STUDY;
  const $ = (id) => document.getElementById(id),
    zh = document.documentElement.lang === "zh-Hans",
    l = (en, cn) => (zh ? cn : en);
  const code = zh ? "zh" : "en",
    remote = location.protocol === "https:" || location.protocol === "http:";
  const suffix = zh ? "zh/" : "";
  function el(tag, txt, cls) {
    const n = document.createElement(tag);
    if (txt !== undefined) n.textContent = txt;
    if (cls) n.className = cls;
    return n;
  }
  function put(k, s) {
    $(k).textContent = s;
  }
  function on(k, fn, event = "click") {
    $(k).addEventListener(event, fn);
  }
  function live(k, t) {
    if ($(k).textContent !== t) put(k, t);
  }
  function n(x) {
    return x.toLocaleString("en-US", { maximumFractionDigits: 2 });
  }
  function sign(x) {
    return x > 0 ? "+" + n(x) : x < 0 ? "−" + n(-x) : "0";
  }
  function save(v, name) {
    const a = el("a");
    a.href = URL.createObjectURL(new Blob([v], { type: "text/csv;charset=utf-8" }));
    a.download = name + ".csv";
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  if (!remote) {
    $("locale").href = STUDY.home + (zh ? "" : "zh/");
    $("deadline").href = STUDY.home + "deadline/" + suffix;
    $("parent").href = new URL("../" + suffix, STUDY.home).href;
  }
  const models = { q350: "Qwen3.5-0.8B", v490: "VisionPsy2-490M", v850: "VisionPsy2-850M" };
  const modes = {
    full: l("Full", "整页"),
    half: l("Half", "缩图"),
    crop: l("Crop", "裁切"),
    text: l("Text", "文本"),
  };
  const planNames = {
    stale: l("A · Old target", "A · 沿用原目标"),
    track: l("B · Compensate", "B · 补偿位移"),
    early: l("C · Read early", "C · 提前读单"),
    instant: l("D · Zero wait", "D · 不计等待"),
  };
  const plans = Object.keys(planNames);
  function label(r) {
    return (
      r.lang.toUpperCase() +
      " / " +
      String(r.pair).padStart(2, "0") +
      (r.layout ? " · " + r.layout.toUpperCase() : "")
    );
  }
  function raw(r) {
    return JSON.stringify(r.raw);
  }
  function input(model, block, src) {
    return D.rows(d, model, block, src);
  }
  function heroData(src, active) {
    return input("q350", 1, src).find((r) => r.uid === poses.examples[code][active]);
  }
  function see(list, caption) {
    const wrap = $("photos");
    wrap.replaceChildren();
    put("imageTitle", caption);
    put("imageHelp", "");
    for (const { r, src } of list) {
      const fig = el("figure"),
        k = r.uid + "-" + src + ".png",
        img = el("img");
      fig.append(
        el(
          "figcaption",
          modes[src] + " · " + l("First token ", "首词元 ") + raw(r) + " · " + OnTime.ms(r.ns) + " ms",
        ),
      );
      if (src === "text") {
        fig.append(el("p", r.text));
        wrap.append(fig);
        continue;
      }
      if (!/^[0-9a-f]{12}-(full|half|crop)\.png$/.test(k)) throw Error("sheet");
      img.alt =
        l("Latest note: ", "最新备注为 ") +
        r.text +
        (r.old ? l(" · previous ", " · 旧选择 ") + r.old : "");
      const link = el("a", l("Open original PNG ↗", "在原站看 PNG ↗"), "smalllink");
      link.href = STUDY.home + "sheets/" + k;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      function fallback() {
        img.hidden = true;
        put(
          "imageHelp",
          l(
            "Only the opening examples are embedded in this page. Open this sample on the project site to see other images.",
            "网页内嵌了开场示例图，其他图片请从项目站点查看。",
          ),
        );
      }
      img.addEventListener("error", fallback);
      if (STUDY.sheets[k]) img.src = STUDY.sheets[k].replaceAll("\n", "");
      else if (remote) img.src = (zh ? "../" : "") + "sheets/" + k;
      else fallback();
      fig.append(img, link);
      wrap.append(fig);
    }
    $("modal").showModal();
    $("modal").scrollTop = 0;
  }
  on("dismiss", () => $("modal").close());
  on("modal", (e) => {
    if (e.target === $("modal")) {
      const r = e.target.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        e.target.close();
    }
  });
  /* Two recorded trajectories use a common clock. Neither is time stretched. */
  function unpack(track) {
    const bytes = Uint8Array.from(atob(track.frames), (s) => s.charCodeAt(0)),
      view = new DataView(bytes.buffer);
    const n = bytes.byteLength / 28,
      end = track.end;
    if (!Number.isInteger(n) || n !== 1 + Math.ceil(end / 20)) throw Error("frames");
    const data = new Float64Array(n * 14);
    for (let i = 0; i < data.length; i++)
      data[i] = view.getInt16(2 * i, true) / (i % 14 === 0 ? 5000 : 10000);
    return { end, n, data };
  }
  let clip,
    tracks,
    active = 1,
    views = [],
    frame = 0,
    start = 0,
    offset = 0,
    shown = false,
    broken = false;
  const now = () => Number($("clock").value);
  function pause() {
    cancelAnimationFrame(frame);
    frame = 0;
    put("overlay", "▶");
    put("play", "▶ " + l("Play", "播放"));
  }
  function failed() {
    pause();
    broken = true;
    $("replayError").hidden = false;
    put(
      "replayError",
      l(
        "The replay is unavailable in this browser. All counts below still work.",
        "当前浏览器无法绘制回放。下方试算仍可使用。",
      ),
    );
    for (const k of ["clock", "play", "restart", "view", "rate", "overlay"]) $(k).disabled = true;
  }
  function draw() {
    if (broken) return;
    try {
      const t = now() + clip.read;
      tracks.forEach((tr, i) => {
        const ms = Math.min(t, tr.end);
        const phase =
          t >= tr.end
            ? l("End · held", "定格")
            : t < clip.read
              ? l("Approach", "接近测位线")
              : t < clip.action
                ? l("Reading", "读单中")
                : l("Moving", "执行中");
        live(i ? "phaseB" : "phaseA", phase);
        views[i].render(Poses.at(tr, ms), [296, 143, 108], 0, ms, clip.read, +$("view").value);
      });
      const ms = sign(now()) + " ms";
      live("t", ms);
      $("clock").setAttribute("aria-valuetext", ms);
    } catch (e) {
      failed();
    }
  }
  function tick(sec) {
    const t = offset + (sec - start) * Number($("rate").value);
    $("clock").value = Math.round(t);
    draw();
    if (t >= Number($("clock").max) || broken) {
      pause();
      put("play", "↺ " + l("Replay", "重放"));
    } else frame = requestAnimationFrame(tick);
  }
  function play(again = false) {
    pause();
    shown = true;
    if (again || now() >= Number($("clock").max)) $("clock").value = $("clock").min;
    if (broken) return;
    start = performance.now();
    offset = now();
    put("overlay", "Ⅱ");
    put("play", "Ⅱ " + l("Pause", "暂停"));
    draw();
    frame = requestAnimationFrame(tick);
  }

  function choose(which) {
    pause();
    shown = false;
    active = which;
    const r = heroData("full", active),
      c = heroData("crop", active);
    const omit = active === 1;
    $("no").setAttribute("aria-pressed", String(omit));
    $("yes").setAttribute("aria-pressed", String(!omit));
    put("request", "“" + r.text + "”");
    put("response", omit ? l("Y · Wrong call", "Y · 读错") : l("Y · Correct", "Y · 读对"));
    $("response").className = omit ? "bad" : "good";
    put(
      "captionA",
      omit
        ? l("Wrong command still counts", "错发指令仍然算错")
        : l("The right order misses out", "该加卡的没送到"),
    );
    put(
      "captionB",
      omit ? l("Sent to the wrong station", "送错工位") : l("Correct delivery", "正确送达"),
    );
    $("captionB").className = omit ? "bad" : "good";
    const match = poses.clips[poses.source[r.uid]];
    clip = match;
    tracks = match.tracks.map(unpack);
    const dt = match.action - match.read;
    put("duration", (r.ns / 1e6).toFixed(1) + " ms");
    put("distance", match.mm.toFixed(1) + " mm");
    put(
      "timing",
      l(
        `¹ Clock zero = pose gate. ${OnTime.ms(r.ns)} ms rounds up to ${dt} ms at the 4 ms control tick. Belt at 440 mm/s · start 09 · first block. Each view freezes at its recorded end.`,
        `¹ 以测位为零时刻。回答用时 ${OnTime.ms(r.ns)} 毫秒，按 4 毫秒控制周期向上取整到 ${dt} 毫秒。带速 440 毫米/秒 · 起点 09 · 第一轮。两侧各自在记录结束时定格。`,
      ),
    );
    put(
      "cropAnswer",
      l(
        `The old choice says yes. Showing just the latest note gives ${c.raw} in ${(c.ns / 1e6).toFixed(1)} ms. The replay uses the full page.`,
        `原单上有已失效的「是」。只给最新备注时，模型用 ${(c.ns / 1e6).toFixed(1)} 毫秒回答 ${c.raw}。上面回放的是读整页的结果。`,
      ),
    );
    $("clock").max = Math.max(...tracks.map((t) => t.end)) - match.read;
    $("clock").value = dt + 3790;
    draw();
  }
  function showSlip(both) {
    pause();
    see(
      (both ? ["full", "crop"] : ["full"]).map((src) => ({ src, r: heroData(src, active) })),
      l("Full page decision", "整页判断") + " · " + label(heroData("full", active)),
    );
  }
  on("slip", () => showSlip(false));
  on("compareSlips", () => showSlip(true));
  on("no", () => choose(1));
  on("yes", () => choose(0));
  for (const id of ["play", "overlay", "left", "right"]) on(id, () => (frame ? pause() : play(!shown)));
  on("restart", () => play(true));
  on(
    "clock",
    () => {
      pause();
      shown = true;
      draw();
    },
    "input",
  );
  on("view", draw, "change");
  on(
    "rate",
    () => {
      if (frame) play();
    },
    "change",
  );
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
  });
  try {
    views = ["left", "right"].map((k) => Factory.create($(k)));
    new ResizeObserver(() => {
      views.forEach((v) => v.reset());
      draw();
    }).observe($("left"));
    window.addEventListener("pageshow", () => {
      views.forEach((v) => v.reset());
      draw();
    });
  } catch (e) {
    failed();
  }
  choose(1);
  const fixed = D.summary(d, input("q350", 1, "full"), "base");
  function story() {
    const root = $("heroBars");
    for (const [field, title, kind] of [
      ["placed", l("Right placements", "正确入筐"), "good"],
      ["wrong_placed", l("Wrong placements", "错误入筐"), "bad"],
    ]) {
      const before = fixed.by.stale.counts[field],
        after = fixed.by.track.counts[field];
      const group = el("div", undefined, kind),
        top = el("div", undefined, "pairhead");
      top.append(el("b", title), el("b", sign(after - before)));
      group.append(top);
      for (const type of ["stale", "track"]) {
        const q = fixed.by[type].counts[field];
        const row = el("div", undefined, "barline"),
          bar = el("span", undefined, "rail"),
          fill = el("i");
        fill.style.width = (q / 1024) * 100 + "%";
        bar.append(fill);
        row.append(el("span", planNames[type]), bar, el("strong", q));
        group.append(row);
      }
      root.append(group);
    }
    root.append(
      el(
        "div",
        l(
          "Per 1,024 card requests and 1,024 bypass requests",
          "各以 1,024 次加卡和 1,024 次放行需求为分母",
        ),
        "fine",
      ),
    );
  }
  story();
  const descriptions = {
    full: l(
      "1,024 × 768. Latest note plus a superseded choice on the same page.",
      "1,024 × 768。最新备注和已作废的旧选择在同一页。",
    ),
    half: l("512 × 384. Same sheet, rescaled before timing.", "512 × 384。计时前将原图宽高各缩小一半。"),
    crop: l(
      "768 × 192. Known template. Locating and cutting the region cost zero in this replay.",
      "768 × 192。已知模板，事先裁好。此处没有计入寻找和裁切的开销。",
    ),
    text: l(
      "64 notes already in plain text. No reading from images. This changes both the input and the prompt.",
      "64 条已取得的纯文本，无需读图。输入和提示词都有变化。",
    ),
  };
  const shape = {
    small: l("Small", "小箱"),
    medium: l("Medium", "中箱"),
    long: l("Long", "长箱"),
    wide: l("Wide", "宽箱"),
  };
  d.cases.forEach(([kind, off, yaw], i) =>
    $("pose").add(
      new Option(
        `${String(i + 1).padStart(2, "0")} · ${shape[kind]} · ${sign(off)} mm · ${sign(yaw)}°`,
        i + 1,
      ),
    ),
  );
  let external = null,
    src = "full",
    current,
    paths = [],
    focus = 0,
    loading = 0;
  function metric(text, value, sub) {
    const unit = el("div");
    unit.append(el("span", text), el("strong", value), el("small", sub));
    return unit;
  }
  const f = (top, bottom) => n(top) + " / " + n(bottom);
  function stats() {
    const { s, k, block, variant, strict, pose } = current,
      t = s.totals,
      m = s.by.stale.counts;
    const notes = [
      external
        ? l("Local data", "本机数据")
        : models[k] + " · " + modes[src] + l(" · Block ", " · 第 ") + block + (zh ? " 轮" : ""),
      $("variant").selectedOptions[0].text,
      $("pose").selectedOptions[0].text,
      strict ? l("Strict", "严格解析") : l("Flexible", "一般解析"),
    ];
    put("caseID", notes.join("　/　"));
    $("stats").replaceChildren(
      metric(
        l("Correct labels", "回答正确"),
        f(t.labels, t.requests),
        l("Ignoring time and motion", "暂不看耗时和抓取"),
      ),
      metric(
        l("Need a pick", "应抓取"),
        f(t.positive, t.requests),
        l("Unresolved ", "无效回答 ") + n(t.unresolved),
      ),
      metric(
        l("Median / p95", "中位数 / p95"),
        t.p95_ms === null ? "—" : t.p50_ms.toFixed(1) + " / " + t.p95_ms.toFixed(1),
        t.p95_ms === null ? l("Missing time", "部分耗时缺失") : l("Milliseconds", "毫秒"),
      ),
      metric(
        l("Cases per plan", "每种执行法"),
        n(m.attempts),
        n(t.requests) + l(" records × ", " 条 × ") + (pose ? 1 : 16) + l(" starts", " 个起点"),
      ),
    );
    put("srcDesc", descriptions[src]);
    put(
      "extra",
      l(
        "Invalid first tokens go to review. " +
          (block === 1 || external ? "" : "Only block 1 was specified for speed and time-step checks."),
        "首词元无效即转复核。" + (block === 1 || external ? "" : "预先指定的带速和步长检验只用第一轮。"),
      ),
    );
  }
  function table(root, headers, body) {
    const grid = el("table"),
      head = grid.createTHead().insertRow(),
      list = grid.createTBody();
    for (const label of headers) {
      const th = el("th", label);
      th.scope = "col";
      head.append(th);
    }
    for (const row of body) {
      const line = list.insertRow();
      row.forEach((cell, i) => {
        const element = el(i ? "td" : "th");
        if (!i) element.scope = "row";
        element.append(cell);
        line.append(element);
      });
    }
    $(root).replaceChildren(grid);
  }

  function results() {
    const { s, variant, pose, records } = current,
      t = s.totals,
      p = d.plants[variant];
    const lead = p.lead[pose ? pose - 1 : 0] * d.period;
    const facts = {
      stale: l("Use the original target after the wait.", "等到回答，再沿用原目标。"),
      track: l("Add known belt travel to the target.", "加上等待期间的带面位移。"),
      early: l(`Start reading 60 mm earlier. Gain ${lead} ms.`, `提前 60 毫米读单，节省 ${lead} 毫秒。`),
      instant: l("Pretend every answer takes zero time.", "假设所有回答都无需等待。"),
    };
    const wrap = $("choices");
    wrap.replaceChildren();
    const keys = [
      l("Clean", "完整成功"),
      l("Right picks placed", "正确入筐"),
      l("Wrong picks placed", "错误入筐"),
      l("Gains / losses", "新增 / 丢失"),
    ];
    for (const plan of plans) {
      const z = s.by[plan].counts,
        comp = s.paired[plan],
        row = el("div", undefined, "choice");
      row.dataset.plan = plan;
      const title = el("div");
      title.append(el("b", planNames[plan]), el("small", facts[plan]));
      row.append(title);
      const values = [
        f(z.clean, z.attempts),
        n(z.placed),
        n(z.wrong_placed),
        plan === "stale" ? "—" : "+" + n(comp.gained) + " / −" + n(comp.lost),
      ];
      values.forEach((v, i) => {
        const item = el("div");
        item.append(el("small", keys[i]), el("b", v, i === 1 ? "good" : i === 2 ? "bad" : ""));
        row.append(item);
      });
      wrap.append(row);
    }
    const pass = (t.requests - t.positive) * (pose ? 1 : 16),
      tries = records.length * (pose ? 1 : 16);
    const first = pose ? pose - 1 : 0,
      last = pose || 16;
    let ideal = pass;
    for (let i = first; i < last; i++)
      if (d.arm[Number(p.outcomes[i][0][0])] === "placed") ideal += t.positive;
    put(
      "refs",
      l(
        `Clean references at zero wait · Pass every box: ${f(pass, tries)}. Perfect routing field: ${f(ideal, tries)}. The latter still has to land every requested pick.`,
        `零等待对照 · 全部放行能完成 ${f(pass, tries)}。上游给出完全正确的分流字段可完成 ${f(ideal, tries)}，仍计入实际仿真抓取结果。`,
      ),
    );
    const fields = {
      passed: l("Correct bypass", "正确放行"),
      placed: l("Right placement", "正确入筐"),
      omitted: l("Should pick, passed", "应抓却放行"),
      wrong_call: l("Wrong pick requested", "错误抓取指令"),
      invalid: l("Invalid token", "回答无效"),
      timeout: l("Over budget", "超过时限"),
      blocked: l("Pose gate not reached", "未到测位线"),
      miss: l("Did not lift", "没抓起"),
      lost: l("Lost after lift", "抓起后失去接触"),
      tray: l("Did not settle", "入筐未通过验收"),
      inspect: l("Simulation flagged", "仿真异常"),
      attempts: l("Total", "合计"),
      wrong_placed: l("Of wrong calls, placed", "错误指令中已入筐"),
    };
    table(
      "breakdown",
      [l("Outcome", "结果"), "A", "B", "C", "D"],
      Object.entries(fields).map(([key, txt]) => [txt, ...plans.map((p) => n(s.by[p].counts[key]))]),
    );
    put(
      "rowCount",
      n(tries * 4) +
        l(
          " rows. Includes decision, delay from gate, outcome and arm status for each plan. Record numbers refer to the input records.",
          " 行。含各执行法的判断、测位后等待、最终结果和机械状态。记录号对应输入。",
        ),
    );
  }
  function costs() {
    const by = current.s.by,
      a = by.stale.counts,
      b = by.track.counts;
    const gain = b.placed - a.placed,
      wrong = b.wrong_placed - a.wrong_placed,
      units = Math.round(10 * Number($("costRatio").value));
    const net = (10 * gain - units * wrong) / 10;
    put("unit", (units / 10).toFixed(1) + "×");
    put("net", sign(net) + l(" units", " 箱等值"));
    $("net").className = "net " + (net > 0 ? "good" : net < 0 ? "bad" : "");
    put(
      "formula",
      l(
        `Right placements ${sign(gain)} minus (${sign(wrong)} wrong placements × ${(units / 10).toFixed(1)}).`,
        `正确入筐变化 ${sign(gain)}，减去（错误入筐变化 ${sign(wrong)} × ${(units / 10).toFixed(1)}）。`,
      ),
    );
    const r = gain / wrong;
    put(
      "threshold",
      !wrong
        ? l(
            "Wrong placement count is unchanged. The ratio has no effect.",
            "两种方法的错误入筐数相同。比值不影响结果。",
          )
        : r < 0
          ? l("There is no break-even at a nonnegative cost.", "损失取非负数时，两者没有持平点。")
          : l(
              `Break-even at about ${r.toFixed(3)}×. ${wrong > 0 ? "Below" : "Above"} that, B scores higher.`,
              `两项合计约在 ${r.toFixed(3)} 倍持平。${wrong > 0 ? "低" : "高"}于这个比值时 B 得分更高。`,
            ),
    );
  }
  function matrix() {
    const { variant, pose, k, strict, method, block } = current;
    const out = [],
      map = {};
    for (const m of Object.keys(models)) {
      const row = [models[m]];
      map[m] = {};
      for (const srcType of Object.keys(modes)) {
        const ins = input(m, block, srcType);
        const result = (map[m][srcType] = D.evaluate(d, ins, variant, method, strict, pose));
        const a = result.counts,
          btn = el("button", f(a.clean, a.attempts));
        btn.append(el("small", ((100 * a.clean) / a.attempts).toFixed(1) + "%"));
        btn.setAttribute("aria-pressed", String(k === m && src === srcType));
        btn.setAttribute("aria-label", models[m] + " · " + modes[srcType] + " · " + btn.textContent);
        btn.onclick = () => {
          $("model").value = m;
          src = srcType;
          refresh();
          $("versus").querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
        };
        row.push(btn);
      }
      out.push(row);
    }
    table("versus", [l("Model", "模型"), ...Object.values(modes)], out);
    const res = map[k],
      t = D.delta(res.full.flags, res.crop.flags),
      change = res.crop.counts.wrong_placed - res.full.counts.wrong_placed;
    put(
      "cropPair",
      models[k] +
        " · " +
        planNames[method] +
        l(
          ` · Full → crop. Of ${n(t.pairs)} matched cases, ${n(t.gained)} turn clean and ${n(t.lost)} stop being clean (net ${sign(t.net)}). Wrong placements change by ${sign(change)}.`,
          ` · 整页 → 裁备注。在 ${n(t.pairs)} 个配对里，新增 ${n(t.gained)} 次成功，丢失 ${n(t.lost)} 次成功，净变动 ${sign(t.net)}。错误入筐变化 ${sign(change)}。`,
        ),
    );
  }

  let responseCurve;
  function updateBudget() {
    const { k, block, variant, method, strict, pose } = current;
    responseCurve = CropBudget.scan(d, k, block, variant, method, strict, pose);
    put(
      "sweepID",
      models[k] +
        " · " +
        planNames[method] +
        " · " +
        l(
          "Full page vs. crop. The execution method is selected in the table above.",
          "比较整页与裁图，执行法在上表选择。",
        ) +
        (method === "instant" ? l(" D ignores even the added time.", " D 连额外等待也会忽略。") : ""),
    );
    const tests = [
      [l("More clean outcomes", "总成功数更多"), (r, b) => r.clean > b.clean],
      [l("More right placements", "正确入筐更多"), (r, b) => r.placed > b.placed],
      [
        l("More right, no more wrong", "正确入筐更多且不增加错送"),
        (r, b) => r.placed > b.placed && r.wrong_placed <= b.wrong_placed,
      ],
    ];
    const box = $("intervals");
    box.replaceChildren();
    for (const [title, test] of tests) {
      const runs = CropBudget.bands(responseCurve, test);
      const part = el("div");
      part.append(
        el("span", title),
        el(
          "b",
          runs.length
            ? runs.map(([a, b]) => (a === b ? String(a) : a + "–" + b)).join(" · ") + " ms"
            : l("None", "无"),
        ),
      );
      box.append(part);
    }
    stress();
  }
  function stress() {
    if (!responseCurve) return;
    const extra = +$("delay").value;
    const b = responseCurve.baseline,
      r = responseCurve.series[extra / d.period];
    put("extraMS", extra + " ms");
    for (const node of $("tickChoices").children)
      node.setAttribute("aria-pressed", String(+node.dataset.ms === extra));
    table(
      "impact",
      [
        l("Input", "输入"),
        l("Clean", "总成功"),
        l("Correct bypasses", "正确放行"),
        l("Right placements", "正确入筐"),
        l("Wrong placements", "错误入筐"),
      ],
      [
        [l("Full", "整页"), b],
        [l("Crop", "裁图"), r],
      ].map(([name, o]) => [name, n(o.clean), n(o.passed), n(o.placed), n(o.wrong_placed)]),
    );
    const first = l(
      `Of ${n(b.attempts)} matched cases, the crop gains ${n(r.gained)} clean outcomes and loses ${n(r.lost)}.`,
      `${n(b.attempts)} 个配对里，裁图新增 ${n(r.gained)} 次成功，丢失 ${n(r.lost)} 次。`,
    );
    const second =
      r.clean > b.clean && r.placed === 0
        ? l(
            " It leads on clean outcomes without landing a single correct pick.",
            " 总成功数仍然领先，却连一箱该抓的都没有送到。",
          )
        : l(
            ` Right placements change by ${sign(r.placed - b.placed)} and wrong placements by ${sign(r.wrong_placed - b.wrong_placed)}.`,
            ` 正确入筐变化 ${sign(r.placed - b.placed)}，错误入筐变化 ${sign(r.wrong_placed - b.wrong_placed)}。`,
          );
    put("stress", first + second);
  }
  on("delay", stress, "input");
  on("tickChoices", (e) => {
    const b = e.target.closest("[data-ms]");
    if (b) {
      $("delay").value = b.dataset.ms;
      stress();
    }
  });
  on("budgetCsv", () =>
    save(CropBudget.asCsv(responseCurve), current.k + "-" + current.block + "-crop-budget"),
  );

  function logs() {
    const { records, k, block, variant, strict, pose } = current;
    const choices = $("filter"),
      flip = choices.querySelector('[value="flip"]');
    flip.disabled = src === "text";
    if (flip.disabled && choices.value === "flip") choices.value = "all";
    const pool = input(k, block, "full"),
      crop = input(k, block, "crop");
    paths = records
      .map((r, i) => {
        const a = D.evaluate(d, [r], variant, "stale", strict, pose).counts,
          b = D.evaluate(d, [r], variant, "track", strict, pose).counts;
        const token = D.decode(r.raw, strict);
        const ok = {
          all: true,
          wrong: token !== r.expect,
          harm: b.wrong_placed > 0,
          benefit: b.clean > a.clean,
          failed: token === "Y" && token === r.expect && a.placed < a.attempts,
          flip: src !== "text" && D.decode(pool[i].raw, strict) !== D.decode(crop[i].raw, strict),
        };
        return { r, a, b, keep: ok[choices.value], token };
      })
      .filter((x) => x.keep);
    focus = 0;
    if (choices.value === "all" && src !== "text")
      focus = Math.max(
        0,
        paths.findIndex((x) => x.r.uid === poses.examples[code][active]),
      );
    show();
  }
  function show() {
    const count = paths.length;
    put("which", f(count ? focus + 1 : 0, count));
    $("found").hidden = !count;
    $("empty").hidden = !!count;
    $("prev").disabled = $("next").disabled = count < 2;
    if (!count) return;
    const { r, a, b, token } = paths[focus];
    put("identifier", label(r) + " · " + r.uid + " · #" + r.idx);
    put("sentence", r.text);
    put(
      "truth",
      l("Expected ", "目标 ") + r.expect + (r.old ? l(" · Old choice ", " · 旧选择 ") + r.old : ""),
    );
    put("token", l("First token ", "首词元 ") + raw(r) + " → " + token);
    $("token").className = token === r.expect ? "good" : "bad";
    put("elapsed", OnTime.ms(r.ns) + " ms · " + r.tokens + l(" input tokens", " 个输入词元"));
    const role =
      token === "?"
        ? l("Review", "复核")
        : token === "N"
          ? token === r.expect
            ? l("Correct bypass", "正确放行")
            : l("Omission", "漏抓")
          : token === r.expect
            ? l("Right placement", "正确入筐")
            : l("Wrong placement", "错误入筐");
    const val = (z) => z.invalid + z.passed + z.omitted + z.placed + z.wrong_placed;
    put("exp", role + "　A " + f(val(a), a.attempts) + "　→　B " + f(val(b), b.attempts));
    put("picture", l("View input", "查看输入") + (src === "text" ? "" : " ↗"));
  }
  function refresh() {
    const k = $("model").value,
      block = +$("block").value,
      variant = $("variant").value,
      pose = +$("pose").value,
      strict = $("strict").checked,
      method = $("method").value;
    const records = external || input(k, block, src);
    current = {
      k,
      block,
      variant,
      pose,
      strict,
      method,
      records,
      s: D.summary(d, records, variant, strict, pose),
    };
    $("mine").hidden = !external;
    $("library").hidden = $("builtIn").hidden = !!external;
    if (external) put("localN", n(records.length) + l(" local decisions", " 条本机记录"));
    for (const btn of $("inputs").children)
      btn.setAttribute("aria-pressed", String(btn.dataset.src === src));
    stats();
    results();
    costs();
    if (!external) {
      matrix();
      updateBudget();
      logs();
    } else paths = [];
  }
  function clear() {
    loading++;
    external = null;
    $("file").value = "";
    put("uploadState", "");
    put("localN", "");
    $("choose").disabled = false;
  }
  function reset() {
    for (const k of ["model", "block", "variant", "pose", "filter", "method"]) $(k).selectedIndex = 0;
    $("strict").checked = false;
    $("costRatio").value = 1;
    $("delay").value = 200;
    src = "full";
    refresh();
  }
  on("reset", reset);
  on("forget", () => {
    clear();
    reset();
    $("model").focus({ preventScroll: true });
  });
  on("inputs", (evt) => {
    const k = evt.target.closest("[data-src]")?.dataset.src;
    if (Object.hasOwn(modes, k)) {
      src = k;
      refresh();
    }
  });
  for (const id of ["model", "block", "variant", "pose", "strict", "method"]) on(id, refresh, "change");
  on("costRatio", costs, "input");
  on("filter", logs, "change");
  on("prev", () => {
    if (paths.length) {
      focus = (focus + paths.length - 1) % paths.length;
      show();
    }
  });
  on("next", () => {
    if (paths.length) {
      focus = (focus + 1) % paths.length;
      show();
    }
  });
  on("opposite", () => {
    const { r } = paths[focus];
    $("filter").value = "all";
    logs();
    const i = paths.findIndex(
      ({ r: q }) =>
        r.pair === q.pair && r.lang === q.lang && r.layout === q.layout && r.expect !== q.expect,
    );
    if (i !== -1) {
      focus = i;
      show();
    }
  });
  on("picture", () => {
    const { r } = paths[focus];
    const list = (src === "text" ? [src] : [...new Set([src, "full", "crop"])]).map((mode) => ({
      src: mode,
      r: input(current.k, current.block, mode).find((i) => i.uid === r.uid),
    }));
    see(list, models[current.k] + " · " + label(r));
  });
  function tag() {
    return external ? "local" : [current.k, current.block, src].join("-");
  }
  on("sheets", () => {
    const rows = [
      "expected,answer,elapsed_ms",
      ...current.records.map((r) =>
        [r.expect, D.decode(r.raw) === "?" ? "?" : r.raw, OnTime.ms(r.ns)].join(","),
      ),
    ];
    save(rows.join("\n") + "\n", tag() + "-decisions");
  });
  on("totals", () => {
    const { s, variant, strict, pose } = current;
    save(D.exportCounts(s, variant, strict, pose), tag() + "-summary");
  });
  on("longRows", () => {
    const { records, variant, strict, pose } = current;
    save(D.exportRows(d, records, variant, strict, pose), tag() + "-cases");
  });
  on("sample", () => save(D.TEMPLATE, "dispatch-sample"));
  function errorMessage(e) {
    const desc = {
      size: l("File exceeds 8 MiB.", "文件超过 8 MiB。"),
      header: l("Use expected,answer,elapsed_ms only.", "请只保留 expected,answer,elapsed_ms 三列。"),
      shape: l("Check the number of columns.", "请检查列数。"),
      expected: l("Expected class must be Y or N.", "目标须为 Y 或 N。"),
      answer: l("Use Y, N, Yes, No, ? or a blank answer.", "请用 Y、N、Yes、No、? 或空白表示回答。"),
      time: l("Check elapsed milliseconds.", "请检查毫秒数。"),
      empty: l("No data rows.", "没有数据。"),
      rows: l("Over 10,000 records.", "超过 10,000 条记录。"),
      quotes: l("Check CSV quoting.", "请检查 CSV 引号。"),
    };
    return (
      (e.line ? l("Record ", "第 ") + e.line + l(". ", " 条记录。") : "") +
      (Object.hasOwn(desc, e.message)
        ? desc[e.message]
        : l("Cannot read this CSV. Check UTF-8 and quoting.", "无法读取。请检查 UTF-8 编码和引号。")) +
      (external ? l(" Previous results retained.", " 仍保留前一次的结果。") : "")
    );
  }
  function upload(records) {
    external = records;
    refresh();
    put(
      "uploadState",
      l("Loaded locally. Controls above use your file.", "已在本机载入。上方使用这批记录。"),
    );
    $("forget").focus({ preventScroll: true });
    $("lab").scrollIntoView();
  }
  on("choose", () => $("file").click());
  on("runTemplate", () => {
    clear();
    upload(D.parse(D.TEMPLATE));
  });
  on(
    "file",
    async () => {
      const file = $("file").files[0];
      $("file").value = "";
      if (!file) return;
      const id = ++loading;
      $("choose").disabled = true;
      try {
        if (file.size > OnTime.BYTES) throw Error("size");
        const buf = await file.arrayBuffer();
        if (id === loading) upload(D.parse(new TextDecoder("utf-8", { fatal: true }).decode(buf)));
      } catch (e) {
        if (id === loading) put("uploadState", errorMessage(e));
      } finally {
        if (id === loading) $("choose").disabled = false;
      }
    },
    "change",
  );
  reset();
})();
