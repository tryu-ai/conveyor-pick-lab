"use strict";
(() => {
  const $ = (id) => document.getElementById(id);
  const game = document.body.dataset.page === "gap";
  const zh = document.documentElement.lang.startsWith("zh");
  const t = (a, b) => (zh ? a : b);
  const put = (id, value) => ($(id).textContent = String(value));
  const listen = (id, kind, fn) => $(id).addEventListener(kind, fn);
  const click = (id, fn) => listen(id, "click", fn);
  const fill = (node, tag, content, klass) => {
    const el = document.createElement(tag);
    if (klass) el.className = klass;
    el.textContent = content;
    node.appendChild(el);
    return el;
  };
  const boxNames = zh ? ["小箱", "中箱", "长箱", "宽箱"] : ["Small", "Medium", "Long", "Wide"];
  const boxes = [
    [160, 110, 92],
    [206, 164, 104],
    [296, 143, 108],
    [267, 237, 110],
  ];
  const offsets = [-185, -135, -85, -35, 35, 85, 135, 185];
  const angles = [-54, -36, -18, 0, 18, 36, 54];
  const targets = zh ? ["中线", "位姿"] : ["center", "pose"];
  const open = t("无导轨", "Open");
  const names = game
    ? Challenge.choices.map((d) =>
        ["open", "pose"].includes(d)
          ? open + " · " + targets[+(d === "pose")]
          : d + " mm · " + targets[0],
      )
    : [0, 0, 218, 218, 291, 291].map(
        (gap, m) => (gap ? gap + " mm" : open) + " · " + targets[m % 2],
      );
  const gaps = game ? Challenge.choices.map((k) => Number(k) || 0) : [0, 0, 218, 218, 291, 291];
  const outcomes = zh
    ? ["放稳", "过线超时", "没抓起", "转移掉落", "未放稳", "需检查"]
    : ["Placed", "Timed out", "No lift", "Dropped", "Not settled", "Review"];
  const colors = ["ok", "bad", "warn", "bad", "bad", "bad"];
  const signs = ["=", "+", "−", "×"];
  const pairs = zh
    ? ["都送到", "B 新增", "换 B 后丢失", "都没送到"]
    : ["Both deliver", "B gains", "B loses", "Neither"];
  const pct = (n) => (n === null ? "—" : (n * 100).toFixed(1).replace(/\.0$/, "") + "%");
  const signed = (n, p = 0) => (n > 0 ? "+" : "") + n.toFixed(p);
  const seconds = (ms) => (ms / 1000).toFixed(3) + " s";
  const controls = () => document.querySelectorAll("#unit button");
  const slots = [0, 1, 2];
  const last = [null, null, null];
  const base = game ? "practice" : "base";
  const defaultStart = game ? 14 : 57;
  const initial = game ? [14, 6, 15] : [2, 4, 1];
  const state = {
    cluster: base,
    id: defaultStart,
    order: [...initial],
    lens: 0,
    unit: "all",
    elapsed: 3630,
    gap: 6,
  };
  let tracks = null,
    playing = false,
    valid = null,
    token = 0,
    max = 7000,
    tick = 0,
    frame = 0;
  let busy = false;
  const nCases = () => (game ? (state.cluster === "practice" ? 96 : 192) : 224);
  const shape = () => Math.floor(((state.id - 1) * 4) / nCases());
  const spec = () =>
    game
      ? Challenge[state.cluster].spec[state.id - 1]
      : [
          shape(),
          offsets[Math.floor(((state.id - 1) % 56) / 7)],
          angles[(state.id - 1) % 7],
          state.cluster === "faster" ? 0.66 : 0.44,
        ];
  const series = (m) =>
    game ? Challenge[state.cluster].outcomes[Challenge.choices[m]] : Outcomes[state.cluster][m];
  function setOptions(node, list) {
    node.replaceChildren(...list.map((str, i) => new Option(str, String(i))));
  }
  function param(k, def, max, min = 0) {
    const s = new URLSearchParams(location.hash.slice(1)).get(k);
    return s && /^\d{1,7}$/.test(s) && +s >= min && +s <= max ? Number(s) : def;
  }
  function readHash() {
    const h = new URLSearchParams(location.hash.slice(1)),
      g = h.get("batch");
    state.cluster = (game ? ["practice", "check"] : Object.keys(Outcomes)).includes(g) ? g : base;
    state.lens = param("eye", 0, 3);
    state.unit = h.get("den") === "seen" ? "seen" : "all";
    state.elapsed = param("ms", 3630, 8000);
    state.id = param("id", defaultStart, nCases(), 1);
    state.gap = param("gap", 6, 13);
    state.order = initial.map((v, i) =>
      param("abc"[i], game && i === 1 ? state.gap : v, names.length - 1),
    );
  }
  function hash() {
    const q = new URLSearchParams({
      batch: state.cluster,
      id: state.id,
      a: state.order[0],
      b: state.order[1],
      c: state.order[2],
      eye: state.lens,
      den: state.unit,
      ms: Math.round(state.elapsed),
    });
    if (game) q.set("gap", String(state.gap));
    return "#" + q;
  }
  function shareLanguage() {
    $("lang").hash = hash();
  }
  function pickView(i) {
    let canvas = $("v" + i);
    try {
      return Factory.create(canvas);
    } catch {
      const alt = canvas.cloneNode();
      canvas.replaceWith(alt);
      return Factory.create(alt, true);
    }
  }
  const views = slots.map(pickView);

  function gameChart() {
    const practice = state.cluster === "practice";
    const idx = state.gap,
      score = Score.tally(series(idx));
    const ref = Score.tally(series(14)),
      pose = Score.tally(series(15)),
      w = gaps[idx];
    const h = w * 0.082;
    $("gap").value = idx;
    $("gap").setAttribute("aria-valuetext", w + " mm");
    $("gap").disabled = !practice;
    $("repeat").hidden = practice;
    $("lock").hidden = !practice;
    put("width", w + " mm");
    put("mark", w);
    $("rails").setAttribute("d", `M8 10L189 ${72 - h}H255 M8 134L189 ${72 + h}H255`);
    $("arrows").setAttribute(
      "d",
      `M270 ${72 - h}v${2 * h} M264 ${78 - h}l6 -6 6 6 M264 ${66 + h}l6 6 6 -6`,
    );
    put(
      "group",
      practice
        ? t("练习组 · 96 箱", "Practice · 96 cartons")
        : t("新一批 · 192 箱", "New batch · 192 cartons"),
    );
    const gain = score.ok - ref.ok;
    put(
      "result",
      t(
        `${w} 毫米送到 ${score.ok} 箱。${score.bins[1]} 箱未过线，${score.bins[2]} 箱没抓起。相比无导轨瞄中线，送达数变化 ${signed(gain)}。理想位姿组送到 ${pose.ok} 箱。`,
        `${w} mm delivers ${score.ok}. ${score.bins[1]} time out and ${score.bins[2]} miss the lift. Change vs open center ${signed(gain)}. Perfect pose delivers ${pose.ok}.`,
      ),
    );
    const bars = $("chart");
    if (!bars.childElementCount)
      gaps.slice(0, 14).forEach((width, j) => {
        const btn = fill(bars, "button", "");
        fill(btn, "i", "");
        fill(btn, "strong", "");
        fill(btn, "span", width);
        btn.onclick = () => {
          if (state.cluster === "practice") selectGap(j);
          else {
            state.order[1] = j;
            setCase(state.id, 3500, true);
          }
        };
      });
    Array.from(bars.children).forEach((btn, j) => {
      let r = Score.tally(series(j));
      btn.querySelector("strong").textContent = r.ok;
      btn.querySelector("i").style.height = (r.ok / r.n) * 100 + "%";
      btn.title = gaps[j] + " mm · " + r.ok + "/" + r.n;
      btn.setAttribute(
        "aria-description",
        btn.title +
          (practice
            ? t(" · 选用这个宽度", " · select this gap")
            : t(" · 在 B 栏查看", " · show in B")),
      );
      btn.setAttribute("aria-pressed", String(j === idx));
      btn.classList.toggle("observed", !practice && j === state.order[1]);
    });
  }
  function selectGap(index) {
    state.gap = index;
    state.order[1] = index;
    repaint();
  }
  function jump(id, order, ms = 3650) {
    state.order = [...order];
    setCase(id, ms, true);
  }
  function jumps() {
    const area = $("picks");
    area.replaceChildren();
    const offer = (text, fn) => {
      fill(area, "button", text).onclick = fn;
    };
    if (game) {
      const on = state.cluster === "check";
      offer(t("看我选的宽度", "My gap"), () => jump(state.id, [14, state.gap, 15]));
      offer(t("320 为什么漏抓", "A 320 mm miss"), () => jump(4, [14, 5, 6], 3990));
      offer(t("三种出口", "Three openings"), () => jump(on ? 176 : 50, [4, 5, 6], 3180));
      if (on) offer(t("#179 精度翻转", "#179 flips"), () => jump(179, [4, 5, 6], 3100));
      const a = series(14),
        b = series(state.gap);
      const example = Array.from(a).findIndex((c, i) => c !== "0" && b[i] === "0");
      if (example >= 0)
        offer(t("导轨挽回一箱", "A rail saves one"), () =>
          jump(example + 1, [14, state.gap, 15], 4000),
        );
    } else {
      for (const [id, order, ms, label] of [
        [57, [2, 4, 1], 3530, t("三份满分", "Three perfect scores")],
        [1, [0, 4, 1], 3910, t("装导轨前后", "Add two guides")],
        [113, [2, 4, 1], 3510, t("两组都超时", "Both time out")],
        [193, [0, 2, 4], 3360, t("加了反而差", "A guide hurts")],
        [184, [4, 5, 1], 3344, t("精度翻转", "Step-size flip")],
      ]) {
        offer(label, () => {
          state.cluster = "base";
          jump(id, order, ms);
        });
      }
      if (state.id === 184 || state.id === 209)
        offer(
          state.cluster === "fine" ? t("看原步长", "Original step") : t("看半步长", "Half step"),
          () => {
            state.cluster = state.cluster === "fine" ? "base" : "fine";
            setCase(state.id, 3344, true);
          },
        );
    }
  }

  function scores() {
    const s = spec();
    put("caseLabel", "#" + String(state.id).padStart(3, "0") + " · " + boxNames[s[0]]);
    put(
      "startLabel",
      boxes[s[0]].join("×") +
        " mm   /   " +
        signed(s[1], game ? 1 : 0) +
        " mm   /   " +
        signed(s[2], game ? 1 : 0) +
        "°",
    );
    for (const btn of controls())
      btn.setAttribute("aria-pressed", String(btn.dataset.unit === state.unit));
    const target = state.unit === "seen";
    for (let i of slots) {
      const m = state.order[i],
        seq = series(m),
        counts = Score.tally(seq);
      const d = target ? counts.seen : counts.n,
        rate = Score.meter(counts.ok, d);
      put("score" + i, pct(rate));
      put("count" + i, counts.ok + " / " + d);
      $("fill" + i).style.width = (rate || 0) * 100 + "%";
      $("m" + i).value = m;
      const result = +seq[state.id - 1];
      put("finish" + i, outcomes[result]);
      $("finish" + i).className = colors[result];
      $("v" + i).setAttribute(
        "aria-label",
        "ABC"[i] + " · " + names[m] + " · #" + state.id + " · " + outcomes[result],
      );
      put("indicator" + i, t("最终结果", "Final outcome"));
    }
    $("which").max = nCases();
    $("which").value = state.id;
    $("eye").selectedIndex = state.lens;
    if (!game) $("setting").value = state.cluster;
    $("shape").value = shape();
  }

  function explain() {
    const [m, n] = state.order;
    const a = series(m),
      b = series(n);
    const {
      counts: [, gain, loss],
    } = Score.pair(a, b);
    const dropped = Score.tally(a).bins[1];
    const x = Score.tally(a),
      y = Score.tally(b);
    const excluded = t(
      `只看过线时，A 没计入 ${dropped} 箱，B 没计入 ${y.bins[1]} 箱。`,
      `Condition on the trigger and A excludes ${dropped} cartons, B excludes ${y.bins[1]}. `,
    );
    let body =
      t(
        `同一批 ${a.length} 箱，从 A 换到 B，救回 ${gain} 箱，丢掉 ${loss} 箱，净变化 ${signed(y.ok - x.ok)} 箱。`,
        `Of ${a.length} starts, switching from A to B gains ${gain} and loses ${loss} for a net change of ${signed(y.ok - x.ok)}. `,
      ) + excluded;
    if (game && state.cluster === "check" && [176, 179].includes(state.id)) {
      let which = state.id === 179 ? 300 : 291;
      body +=
        " " +
        t(
          `#${state.id} 在 ${which} 毫米处的结果受步长影响。这里演示 1 毫秒时的超时，半步长会送到。`,
          `#${state.id} times out at ${which} mm with a 1 ms step but succeeds with a half step.`,
        );
    }
    if (!game && [184, 209].includes(state.id))
      body +=
        " " +
        t(
          "本箱在 291 毫米出口下，基准步长超时，半步长送达。",
          "At 291 mm this carton times out on the baseline grid and is delivered at half step.",
        );
    if (!game && shape() === 3 && state.order.some((i) => gaps[i] === 218))
      body +=
        " " +
        t("宽箱短边比窄出口多 19 毫米。", "The wide carton exceeds the narrow opening by 19 mm.");
    if (state.order.some((i) => (game ? i === 15 : i % 2 === 1))) {
      body +=
        " " +
        (!game && state.cluster === "noisy"
          ? t("位姿读数加了固定扰动。", "The single pose reading includes a fixed perturbation.")
          : t(
              "位姿方案在过线时获得一次无误差的位置和角度。",
              "Pose targeting gets one perfect lateral and angle reading at crossing.",
            ));
    }
    put("explain", body);
  }

  function matrix() {
    const n = nCases() / 4,
      group = shape(),
      low = group * n;
    const [a, b] = state.order.map((i) => series(i).slice(low, low + n));
    const { counts, cells } = Score.pair(a, b);
    const area = $("grid"),
      cols = game ? (n === 24 ? 6 : 8) : 7;
    area.replaceChildren();
    area.style.gridTemplateColumns =
      (game ? "" : "minmax(43px,.92fr) ") + `repeat(${cols},minmax(0,1fr))`;
    if (!game) {
      fill(area, "span", "mm/°", "axis");
      for (const deg of angles) fill(area, "span", signed(deg) + "°", "axis");
    }
    for (let j = 0; j < n; j++) {
      const id = j + low + 1,
        key = cells[j];
      if (!game && j % 7 === 0) fill(area, "span", signed(offsets[j / 7]), "axis");
      const s = fill(area, "button", signs[key], "cell k" + key);
      if (game) fill(s, "small", id);
      s.title = `#${id} · A ${outcomes[+a[j]]} · B ${outcomes[+b[j]]}`;
      s.setAttribute("aria-label", s.title);
      s.setAttribute("aria-pressed", String(id === state.id));
      s.onclick = () => setCase(id, 3500, true);
    }
    put("transition", names[state.order[0]] + "  →  " + names[state.order[1]]);
    put(
      "gridcaption",
      game
        ? t(
            "每格是同一箱型下的一次来料，按编号排列。",
            "One start of this shape per cell, ordered by case ID.",
          )
        : t(
            "行是起始横向偏移（毫米），列是起始偏航角（度）。",
            "Rows show lateral offset in mm, columns initial yaw in degrees.",
          ),
    );
    const dest = $("totals");
    dest.replaceChildren();
    counts.forEach((value, i) => {
      const row = fill(dest, "div", "", "pairrow");
      fill(row, "span", signs[i], "symbol k" + i);
      fill(row, "span", pairs[i]);
      fill(row, "b", value);
    });
  }

  function readout() {
    const box = $("reading");
    box.replaceChildren();
    const [id, offset, angle, speed, guide, belt, grip] = spec();
    const txt =
      boxNames[id] +
      " · " +
      boxes[id].join(" × ") +
      " mm · " +
      signed(offset, game ? 3 : 0) +
      " mm · " +
      signed(angle, game ? 4 : 0) +
      "° · " +
      speed +
      " m/s";
    fill(box, "p", txt);
    if (game)
      fill(
        box,
        "p",
        t("导轨 / 皮带 / 夹垫的滑动摩擦系数", "Sliding friction for rails / belt / pads") +
          "   " +
          [guide, belt, grip].join(" / "),
      );
    if (!tracks) return;
    for (let j of slots) {
      const m = state.order[j],
        track = tracks[m],
        seen = track.trigger;
      const line = fill(box, "p", "");
      fill(line, "strong", "ABC"[j] + " · " + names[m] + "  ");
      fill(
        line,
        "span",
        (seen < 0 ? t("未过线", "No crossing") : t("过线 ", "Trigger ") + seconds(seen)) +
          "   →   " +
          outcomes[+series(m)[state.id - 1]] +
          "   " +
          seconds(track.end),
      );
    }
  }

  function draw() {
    if (!tracks) return;
    const dims = boxes[shape()];
    const e = state.elapsed;
    $("seek").value = Math.round(e);
    $("seek").setAttribute("aria-valuetext", seconds(e));
    put("time", seconds(e));
    for (let i of slots) {
      const m = state.order[i],
        trk = tracks[m],
        r = +series(m)[state.id - 1];
      let label;
      if (e >= trk.end) label = outcomes[r];
      else if (trk.trigger < 0 || e < trk.trigger) label = t("进料", "Infeed");
      else if (e - trk.trigger < 1640) label = t("抓取", "Picking");
      else if (e - trk.trigger < 2740) label = t("搬运", "Carrying");
      else label = t("放下", "Setting down");
      if (last[i] !== label) {
        put("phase" + i, label);
        $("phase" + i).className = "phase" + (e >= trk.end ? " end" + r : "");
        last[i] = label;
      }
      views[i].render(Poses.at(trk, e), dims, gaps[m], e, trk.trigger, state.lens);
    }
  }

  function reflectPlayback() {
    slots.forEach((j) => {
      const btn = $("tap" + j);
      btn.firstElementChild.textContent = playing ? "Ⅱ" : state.elapsed >= max ? "↻" : "▶";
      btn.setAttribute(
        "aria-label",
        $("play").textContent + " · " + "ABC"[j] + " · " + t("三组同步", "all three"),
      );
    });
  }
  function stop() {
    playing = false;
    cancelAnimationFrame(frame);
    put("play", state.elapsed >= max ? t("重播", "Replay") : t("播放", "Play"));
    reflectPlayback();
    shareLanguage();
  }
  function step(now) {
    if (!playing) return;
    if (now - tick >= 1000 / 42) {
      state.elapsed = Math.min(max, state.elapsed + Math.min(220, now - tick) * +$("speed").value);
      tick = now;
      draw();
    }
    if (state.elapsed >= max) stop();
    else frame = requestAnimationFrame(step);
  }
  function start() {
    if (!tracks || busy) return;
    if (state.elapsed >= max) state.elapsed = 0;
    tick = performance.now();
    playing = true;
    put("play", t("暂停", "Pause"));
    reflectPlayback();
    frame = requestAnimationFrame(step);
  }

  function paintTime() {
    max = Math.max(...state.order.map((k) => tracks[k].end));
    state.elapsed = Math.min(max, Math.max(0, state.elapsed));
    $("seek").max = max;
    stop();
    readout();
    draw();
  }
  function repaint() {
    stop();
    scores();
    explain();
    matrix();
    if (game) gameChart();
    if (tracks) paintTime();
  }
  async function setCase(id, at, bring = false) {
    stop();
    const num = ++token;
    if (!Number.isSafeInteger(id) || id < 1 || id > nCases()) id = 1;
    state.id = id;
    state.elapsed = at;
    busy = true;
    $("play").disabled = $("seek").disabled = true;
    slots.forEach((j) => ($("tap" + j).disabled = true));
    const key = state.cluster + "|" + state.id;
    if (key !== valid) {
      tracks = null;
      valid = null;
    }
    $("deck").classList.add("pending");
    repaint();
    jumps();
    readout();
    put("loading", t("正在解码本组回放…", "Decoding this replay…"));
    if (bring) {
      $("player").setAttribute("tabindex", "-1");
      $("player").focus({ preventScroll: true });
      $("player").scrollIntoView({ block: "start" });
    }
    try {
      const group = tracks || (await Poses.read(state.cluster, state.id));
      if (token !== num) return;
      tracks = group;
      valid = key;
      paintTime();
      $("deck").classList.remove("pending");
      put(
        "loading",
        views.some((s) => s.canvas.dataset.mode === "canvas")
          ? t("本机使用兼容绘图模式。", "Using the compatibility renderer.")
          : "",
      );
      $("play").disabled = $("seek").disabled = false;
      slots.forEach((j) => ($("tap" + j).disabled = false));
    } catch {
      if (token !== num) return;
      valid = null;
      tracks = null;
      put(
        "loading",
        t(
          "回放未载入。请用支持解压流的新版浏览器，离线打开时保留完整文件夹。仍可使用统计表与逐箱对照。",
          "Replay unavailable. Use a current browser with DecompressionStream and keep the entire folder offline. Counts and item comparisons remain available.",
        ),
      );
      const btn = fill($("loading"), "button", t("重试", "Retry"));
      btn.onclick = () => setCase(state.id, state.elapsed);
    } finally {
      if (num === token) busy = false;
    }
  }
  function bind() {
    slots.forEach((j) => click("tap" + j, () => (playing ? stop() : start())));
    slots.forEach((j) => {
      setOptions($("m" + j), names);
      listen("m" + j, "change", () => {
        state.order[j] = +$("m" + j).value;
        repaint();
      });
    });
    for (const btn of controls())
      btn.onclick = () => {
        state.unit = btn.dataset.unit;
        scores();
        shareLanguage();
      };
    if (game) {
      listen("gap", "input", () => selectGap(+$("gap").value));
      click("lock", () => {
        state.cluster = "check";
        state.order = [14, state.gap, 15];
        let a = series(14),
          b = series(state.gap);
        const id = Array.from(a).findIndex((s, i) => s !== b[i]) + 1;
        setCase(id || 4, 3600);
        $("repeat").focus({ preventScroll: true });
      });
      click("repeat", () => {
        state.cluster = "practice";
        state.order = [14, state.gap, 15];
        setCase(defaultStart, 3650);
        $("gap").focus({ preventScroll: true });
      });
    } else {
      listen("setting", "change", () => {
        state.cluster = $("setting").value;
        setCase(state.id, 3200);
      });
      calculator();
    }
    listen("shape", "change", () => setCase(1 + (nCases() / 4) * +$("shape").value, 3650));
    listen("which", "change", () => {
      let id = $("which").valueAsNumber;
      if (!Number.isInteger(id) || id < 1 || id > nCases()) {
        $("which").value = state.id;
        return;
      }
      setCase(id, 3500);
    });
    click("prev", () => setCase(((state.id - 2 + nCases()) % nCases()) + 1, 3500));
    click("next", () => setCase((state.id % nCases()) + 1, 3500));
    click("swap", () => {
      [state.order[0], state.order[1]] = [state.order[1], state.order[0]];
      repaint();
    });
    listen("seek", "input", () => {
      state.elapsed = +$("seek").value;
      stop();
      draw();
    });
    listen("eye", "change", () => {
      state.lens = $("eye").selectedIndex;
      draw();
      shareLanguage();
    });
    click("play", () => (playing ? stop() : start()));
    click("link", async () => {
      stop();
      const u = new URL(location.href);
      u.search = "";
      u.hash = hash();
      // A local file name or development host must never travel in a copied URL.
      if (u.protocol !== "https:" || u.hostname !== "tryu-ai.github.io") {
        u.href =
          "https://tryu-ai.github.io/conveyor-pick-lab/" +
          (game ? "gap/" : "") +
          (zh ? "zh/" : "") +
          hash();
      }
      try {
        await navigator.clipboard.writeText(u.href);
        put("loading", t("已复制本次回放链接。", "Replay link copied."));
      } catch {
        put("loading", t("复制链接", "Copy this link"));
        const field = fill($("loading"), "input", "");
        field.type = "text";
        field.readOnly = true;
        field.value = u.href;
        field.setAttribute("aria-label", t("回放链接", "Replay link"));
        field.select();
      }
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stop();
    });
    window.addEventListener("resize", () => {
      for (const v of views) v.reset();
      draw();
    });
    window.addEventListener("hashchange", () => {
      if (!location.hash.startsWith("#batch=")) return;
      readHash();
      setCase(state.id, state.elapsed, true);
    });
  }

  function calculator() {
    const cost = $("cost"),
      receipt = $("receipt");
    const fields = Array.from(cost.querySelectorAll('input[type="number"]'));
    const fmt = new Intl.NumberFormat(zh ? "zh-CN" : "en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    let manual = false;
    setOptions($("from"), names);
    setOptions($("to"), names);
    const value = (k) => {
      const field = $(k);
      if (!field.validity.valid || field.value === "" || !Number.isFinite(field.valueAsNumber))
        throw RangeError("Numeric");
      return field.valueAsNumber;
    };
    const money = (n) => fmt.format(Math.abs(n) < 0.005 ? 0 : n);
    function recalc() {
      receipt.replaceChildren();
      $("printout").replaceChildren();
      try {
        let a, b, source;
        if (!manual) {
          const w = [0, 1, 2, 3].map((i) => value("w" + i));
          a = Score.weighted(Outcomes.base[+$("from").value], w);
          b = Score.weighted(Outcomes.base[+$("to").value], w);
          source =
            t("基准组 · ", "Baseline · ") + names[+$("from").value] + " → " + names[+$("to").value];
        } else {
          a = Score.rates(...[0, 1, 2].map((i) => value("a" + i)));
          b = Score.rates(...[0, 1, 2].map((i) => value("b" + i)));
          source = t("自填汇总 · 请检查两组来料是否可比", "Entered counts · Check comparability");
        }
        const keys = [
          "attempts",
          "fixed",
          "early",
          "late",
          "events",
          "amin",
          "astaff",
          "bmin",
          "bstaff",
          "price",
          "stop",
        ];
        const r = Object.fromEntries(keys.map((k) => [k, value(k)]));
        const ans = Score.scenario(a, b, r);
        const make = (k, n, f = "") => {
          const row = fill(receipt, "div", "", "item " + f);
          fill(row, "span", k);
          fill(row, "b", n);
        };
        fill(receipt, "p", source, "ticket");
        make(t("送达率", "Delivery"), pct(a[2]) + " → " + pct(b[2]));
        make(t("预计多送达", "Delivery change"), money(ans.delta));
        make(t("未过线损失减少", "Missed triggers saved"), money(ans.upstream));
        make(t("过线后损失减少", "Later losses saved"), money(ans.downstream));
        make(t("换型人工节省", "Labor saved"), money(ans.workers));
        make(t("停机节省", "Downtime saved"), money(ans.downtime));
        make(t("新增成本上限", "Break-even spend"), money(ans.ceiling), "rule");
        make(t("预期新增成本", "Extra fixed cost"), money(r.fixed));
        make(t("扣除后净额", "Net change"), money(ans.net), "bottom");
        fill(
          receipt,
          "p",
          ans.ceiling < -0.005
            ? t(
                "即使改造免费，这组假设下损失也会上升。",
                "Even a free change would increase losses under these assumptions.",
              )
            : ans.net < -0.005
              ? t("超出这组假设支持的投入。", "Cost exceeds the modeled savings.")
              : t("这是情景假设，仍需现场复核。", "Scenario only. Validate on site."),
          "ticket",
        );
        const summary = $("printout");
        fill(summary, "h3", t("输入与假设", "Inputs and assumptions"));
        const rows = fill(summary, "div", "", "printrows");
        for (const fld of fields) {
          if (fld.closest("[hidden]")) continue;
          const legend = fld.closest("fieldset")?.querySelector("legend")?.textContent || "";
          const base = legend + " " + fld.closest("label").textContent;
          const cell = fill(rows, "div", base.trim() + " ");
          fill(cell, "b", String(value(fld.id)));
        }
        $("print").disabled = false;
      } catch (err) {
        const error = err.message;
        fill(
          receipt,
          "p",
          error === "Zero"
            ? t("至少给一种箱型非零权重。", "Give at least one shape a positive weight.")
            : error === "Order"
              ? t(
                  "每组总到件须大于零且不少于过线数量，过线数量不能少于送达数量。",
                  "Arrivals must be positive and at least as large as triggers. Deliveries cannot exceed triggers.",
                )
              : t(
                  "请检查每个数字、单位和取值范围。计划量必须是正整数，金额不能为负。",
                  "Check the inputs and ranges. Use a positive whole number of planned arrivals and nonnegative costs.",
                ),
          "warn",
        );
        $("print").disabled = true;
      }
    }
    const mode = (own) => {
      manual = own;
      $("fromown").hidden = !own;
      $("fromsim").hidden = own;
      for (const id of ["sim", "own"])
        $(id).setAttribute("aria-pressed", String((id === "own") === own));
      recalc();
    };
    function reset() {
      fields.forEach((f) => (f.value = f.defaultValue));
      $("from").value = 2;
      $("to").value = 4;
      $("switches").open = false;
      mode(false);
    }
    for (const f of fields) f.addEventListener("input", recalc);
    for (const f of ["from", "to"]) listen(f, "change", recalc);
    click("sim", () => mode(false));
    click("own", () => mode(true));
    click("restore", reset);
    click("print", () => window.print());
    window.addEventListener("beforeprint", recalc);
    reset();
  }

  readHash();
  bind();
  document.documentElement.classList.add("enhanced");
  setCase(state.id, state.elapsed);
})();
