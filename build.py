"""Render the two-language field guide and challenge, with or without JavaScript."""

from pathlib import Path
from html import escape
import csv

ROOT = Path(__file__).resolve().parent
CSV = ROOT / "study" / "results"
SITE = "https://tryu-ai.github.io/conveyor-pick-lab/"
REPO = "https://github.com/tryu-ai/conveyor-pick-lab"
CODE = REPO + "/blob/main/study/"
ICON = """<svg viewBox="0 0 40 40" width="37" height="37" fill="none" aria-hidden="true"><rect width="40" height="40" rx="9" fill="#172643"/><path d="m6 8 16 7h10M6 32l16-7h10" stroke="#71e2c4" stroke-width="3.1" stroke-linejoin="round"/><path d="m11 14 10 3-3 10-10-3z" fill="#ff9a51"/></svg>"""


def link(name, zh):
    return (name + "/" if name else "") + ("zh/" if zh else "") + "index.html"


def bar(n, N):
    return (
        '<span class="meter" aria-hidden="true"><i style="width:'
        + f"{100 * n / N:.3f}"
        + '%"></i></span>'
    )


def read(f):
    with (CSV / f).open(encoding="ascii") as stream:
        return list(csv.DictReader(stream))


def build(zh, mode):
    def t(a, b):
        return a if zh else b

    game = mode == "gap"
    lang = t("zh-Hans", "en")
    filename = link(mode, zh)
    prefix = "../" * filename.count("/")

    def href(m):
        return prefix + link(m, zh)

    brand = t("抓取之前", "Before the Pick")
    title = (
        t("两根导轨，192 箱", "Two rails, 192 cartons")
        if game
        else t(
            "三条线都报 100%。谁少了 86 箱？",
            "Three perfect scores. Who lost 86 cartons?",
        )
    )
    desc = (
        t(
            "选定一个出口宽度，挑战一台只会瞄准中线的夹爪。96 个练习场景，192 个测试场景。",
            "Set a gap for a centerline gripper. Try 96 practice arrivals and carry one setting to 192 new starts.",
        )
        if game
        else t(
            "在浏览器拖动三维仿真回放。三套方案在过线后都能交付 100%，从进料端统计却得到三个不同结果。",
            "Scrub three synchronized 3D simulations. Each setup transfers every item that reaches the sensor, yet their total deliveries differ.",
        )
    )
    canonical = SITE + filename[:-10]
    image = SITE + ("gap/" if game else "") + "preview" + ("-zh" if zh else "") + ".png"
    navlinks = "".join(
        f'<a class="navitem" href="{href(k)}"'
        + (' aria-current="page"' if k == mode else "")
        + f">{v}</a>"
        for k, v in [("", t("回放", "Replay")), ("gap", t("调导轨", "Set the gap"))]
    )
    main = f'''<!doctype html><html lang="{lang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer"><meta name="theme-color" content="#f6f7fa">
<meta name="color-scheme" content="light">
<title>{title} · {brand}</title><meta name="description" content="{desc}">
<link rel="canonical" href="{canonical}">
<link rel="alternate" hreflang="zh-Hans" href="{SITE + link(mode, True)[:-10]}">
<link rel="alternate" hreflang="en" href="{SITE + link(mode, False)[:-10]}">
<meta property="og:title" content="{title}"><meta property="og:description" content="{desc}">
<meta property="og:type" content="website"><meta property="og:image" content="{image}">
<meta property="og:url" content="{canonical}"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="{prefix}web/mark.svg" type="image/svg+xml">
<link rel="stylesheet" href="{prefix}web/style.css">
{"".join(f'<script defer src="{prefix}web/{s}.js"></script>' for s in ["poses", "draw", "metrics", "challenge" if game else "cases", "app"])}</head>
<body data-page="{mode or "base"}">
<a class="skip" href="#main">{t("跳到正文", "Skip to content")}</a>
<header><div class="wrap mast"><a class="wordmark" href="{href("")}">{ICON}{brand}</a><nav aria-label="{t("主菜单", "Primary")}">{navlinks}
<a class="navitem" href="#methods">{t("数据", "Data")}</a><a class="navitem" href="{REPO}">GitHub ↗</a>
<a id="lang" class="pill" lang="{t("en", "zh-Hans")}" href="{prefix + link(mode, not zh)}">{t("English", "中文")}</a></nav></div></header>
<main class="wrap" id="main">
<noscript><p class="warn">{t("本页保留结果、原始数据和计算方法。交互回放需要启用 JavaScript。", "The results, data and methods are below. Enable JavaScript for interactive replay.")}</p></noscript>
'''
    if not game:
        main += f"""<div class="lead">
<div class="eyebrow"><span class="dot"></span>{t("输送带实验 01", "Conveyor lab 01")} <b> / </b> MuJoCo 4.1 <b> / </b> {t("合成场景", "Simulation")}</div>
<h1>{t("三条线都报 100%。<wbr>哪条少送了 86 箱？", "Three perfect scores. <wbr>Who lost 86 cartons?")}</h1>
<p>{t("三套方案各接到相同的 224 箱。只数按时越过白线的箱子，三套都能放稳。切换分母，看看没过线的去了哪。", "Each setup gets the same 224 arrivals. Every carton that reaches the sensor in time lands in the tray. Count the rest and the tie disappears.")}</p>
</div>"""
    else:
        main += game_start(t)
    main += f"""<p class="fine"><a href="{href("dispatch")}">{t("传送带不等 AI · 看机械臂怎样追上一次错误判断", "The belt won’t wait · Watch the arm catch up with a wrong call")} →</a></p>"""
    main += f'''<section id="player" class="block js" aria-label="{t("同步回放", "Synchronized replay")}">
<div class="toolbar">
<div class="caseinfo"><strong id="caseLabel"> </strong><span id="startLabel"></span></div>
<div class="segment" id="unit"><button data-unit="all" aria-pressed="true">{t("全部来料", "All arrivals")}</button><button data-unit="seen" aria-pressed="false">{t("仅看过线", "Triggered only")}</button></div>
</div>
<div class="deck" id="deck">'''
    for j, s in enumerate("ABC"):
        main += f'''<article class="panel" id="p{j}">
<div class="phead"><label class="method"><b>{s}</b><select id="m{j}" aria-label="{t("方案", "Setup")} {s}"></select></label>
<div class="score"><strong id="score{j}">—</strong><span id="count{j}"></span></div>
<span class="meter"><i id="fill{j}"></i></span></div>
<div class="monitor"><canvas id="v{j}" width="480" height="360" aria-label="{t("回放", "Replay")} {s}" role="img"></canvas>
<span class="phase" id="phase{j}"></span>
<button id="tap{j}" class="tap" disabled aria-label="{t("同步播放", "Play in sync")} {s}"><span aria-hidden="true">▶</span></button></div>
<div class="readout"><span id="indicator{j}"></span><span id="finish{j}"></span></div>
</article>'''
    main += f'''</div>
<div class="transport">
<button id="play" class="dark">{t("播放", "Play")}</button>
<output id="time" for="seek">0.00 s</output>
<input id="seek" type="range" min="0" max="7100" step="1" value="0" aria-label="{t("同步时间轴，毫秒", "Shared time in milliseconds")}">
<select id="speed" aria-label="{t("播放速度", "Playback speed")}"><option value=".25">¼×</option><option value=".5">½×</option><option value="1" selected>1×</option><option value="2">2×</option></select>
<select id="eye" aria-label="{t("视角", "View")}"><option>{t("全景", "3D view")}</option><option>{t("俯视", "Top")}</option><option>{t("跟箱", "Follow")}</option><option>{t("入口", "Infeed")}</option></select>
<button id="link">{t("复制回放", "Copy replay")}</button></div>
<div id="loading" role="status"></div>
<p class="fine">{t("点任一画面播放，或拖动时间轴。每栏在试验终点定格。白线变黄绿表示按时触发，俯视时隐藏支架和横梁。比例按所选批次计算。", "Tap a view to play or scrub the clock. Each run freezes at its last frame. The line turns lime at the trigger. Top view hides overhead hardware. The rates refer to the selected batch.")}</p>
<div id="picks" class="chips"></div>
<div id="explain" class="explain" aria-live="polite"></div>
<div class="fields"><label>{t("场景编号", "Case ID")} <input type="number" id="which" min="1" max="224" step="1" value="57"></label>'''
    if not game:
        main += f"""<label>{t("改变一项", "Change one setting")}<select id="setting">
<option value="base">{t("基准组", "Baseline")}</option>
<option value="fine">{t("仿真步长减半", "Half step")} · 0.5 ms</option>
<option value="faster">{t("带速提高", "Faster belt")} · 0.66 m/s</option>
<option value="rail">{t("导轨摩擦增大", "More rail friction")} · 0.48</option>
<option value="grip">{t("夹垫摩擦减小", "Less pad friction")} · 0.30</option>
<option value="noisy">{t("读数加扰动", "Perturbed pose")} · ±24 mm / ±8°</option></select></label>"""
    main += f'''<button id="prev" aria-label="{t("上一个场景", "Previous case")}">←</button><button id="next" aria-label="{t("下一个场景", "Next case")}">→</button>
<a class="action" href="{href("" if game else "gap")}">{(t("看三组满分", "Three perfect scores") if game else t("我来调导轨", "Set your own gap"))} →</a></div>
<details><summary>{t("查看这一次的记录", "Read this case")}</summary><div id="reading"></div></details>
</section>'''
    main += f"""<section id="matrix" class="block js">
<div class="eyebrow">{t("逐箱核对", "Item by item")}</div>
<h2>{t("多送到了哪些，又漏了哪些？", "Which cartons did the change help or hurt?")}</h2>
<div class="matrix-head"><p id="transition"></p><label>{t("箱型", "Shape")}<select id="shape">{opts_shape(t)}</select></label></div>
<div class="mapzone"><div><div id="grid"></div>
<p class="fine" id="gridcaption"></p></div>
<div class="legend"><h3>{t("从 A 换到 B", "Switch from A to B")}</h3><div id="totals"></div>
<p class="fine">{t("选任意格子，回到上面的同步回放。数字按当前箱型统计。", "Choose a cell to revisit the replay. Counts are for this shape.")}</p>
<button id="swap">{t("对调 A、B", "Swap A and B")} ⇄</button></div></div></section>"""
    if game:
        main += game_end(t, prefix)
    else:
        main += base_end(t, prefix)
        main += cost(t)
    main += notes(t, game, prefix)
    main += f'''</main><footer><div class="wrap"><a href="{REPO}">tryu-ai / conveyor-pick-lab ↗</a><span>{t("本地计算 · 无跟踪", "On device · No trackers")}</span>
<a href="#main">{t("回到顶部", "Back to top")} ↑</a></div></footer></body></html>'''
    f = ROOT / filename
    f.parent.mkdir(exist_ok=True, parents=True)
    f.write_text(main, encoding="utf8")


def opts_shape(t):
    return "".join(
        f'<option value="{i}">{label}</option>'
        for i, label in enumerate(
            [
                t("小箱", "Small"),
                t("中箱", "Medium"),
                t("长箱", "Long"),
                t("宽箱", "Wide"),
            ]
        )
    )


def game_start(t):
    return f'''<div class="lead short">
<div class="eyebrow"><span class="dot"></span>{t("输送带实验 02", "Conveyor lab 02")} <b> / </b> MuJoCo 4.1 <b> / </b> {t("合成场景", "Simulation")}</div>
<h1>{t("两根导轨，192 箱。<wbr>你留多宽？", "Two rails. 192 cartons. <wbr>Pick a gap.")}</h1>
<p>{t("夹爪只瞄中线。收得太窄，箱子过不来。放得太宽，夹爪可能抓空。先看 96 次练习，再决定下一批用哪个宽度。", "The gripper aims straight down the center. Go too narrow and cartons can stall. Go too wide and the fingers can miss. Inspect 96 practice runs, then commit to one gap.")}</p></div>
<section class="workbench block js" aria-label="{t("选择出口净宽", "Choose clear exit width")}">
<div class="instrument"><div class="blueprint">
<svg aria-hidden="true" viewBox="0 0 332 144" id="diagram">
<defs><pattern id="smallGrid" width="15" height="15" patternUnits="userSpaceOnUse"><path d="M15 0H0V15" stroke="#ffffff" opacity=".12" fill="none"/></pattern></defs>
<rect width="332" height="144" fill="url(#smallGrid)"/>
<path d="M4 72H330" stroke="#a5b2c7" stroke-dasharray="6 4"/><g transform="translate(55 66) rotate(23)"><rect x="-19" y="-13" width="38" height="26" rx="2" fill="#ffaa5b"/><path d="M-19 0H19" stroke="#ffe7be" stroke-width="4"/></g>
<path id="rails" stroke="#62e5c0" stroke-width="5" stroke-linejoin="round" fill="none"/>
<path id="arrows" stroke="white" stroke-width="1.75" fill="none"/>
<text id="mark" x="303" y="77" text-anchor="middle" font-family="monospace" fill="white" font-size="16">mm</text>
</svg></div>
<div class="tune"><label for="gap">{t("出口净宽", "Exit gap")} <strong id="width"></strong></label>
<input type="range" min="0" max="13" value="6" id="gap"><div class="ends"><span>220 mm</span><span>460 mm</span></div>
<button class="main" id="lock">{t("看新一批成绩", "Reveal the next batch")} →</button></div></div>
<div><div class="rowhead"><h2 id="group"></h2><button id="repeat">{t("回练习组", "Practice again")}</button></div>
<p id="result" role="status"></p>
<div id="chart" aria-label="{t("各档出口宽度的送达数量", "Deliveries by gap")}"></div>
<p class="fine">{t("档位取自 14 种已经实测的宽度，含单列的 291 毫米。图中按档位等距排列。绿色为所选档位。揭晓后点柱子可在 B 栏查看。可重试，分数不上传。", "14 simulated settings, including a separate 291 mm option. Equally spaced by index. Green marks your choice. After the reveal, tap a bar to see it in B. Retry anytime. No scores are sent.")}</p></div>
</section>'''


def raw_table(head, rows):
    return (
        '<div class="scroll" role="region" aria-label="'
        + escape(head[0])
        + '" tabindex="0"><table><thead><tr>'
        + "".join(f'<th scope="col">{x}</th>' for x in head)
        + "</tr></thead><tbody>"
        + "".join(
            '<tr><th scope="row">'
            + str(r[0])
            + "</th>"
            + "".join(f"<td>{x}</td>" for x in r[1:])
            + "</tr>"
            for r in rows
        )
        + "</tbody></table></div>"
    )


def game_end(t, prefix):
    rows = read("gap-counts.csv")
    practice = {
        r["gap"]: r for r in rows if r["stage"] == "practice" and r["group"] == "all"
    }
    names = {
        "open": t("无导轨 · 中线", "Open · center"),
        "pose": t("无导轨 · 理想读数", "Open · ideal pose"),
    }
    by_gap = raw_table(
        [
            t("宽度或参考方案", "Gap or reference"),
            t("练习送达 / 96", "Practice / 96"),
            t("测试送达 / 192", "Check / 192"),
            t("未过线", "No trigger"),
            t("没抓起", "No lift"),
            t("切换到 300 后新增", "Gained at 300"),
            t("切换到 300 后损失", "Lost at 300"),
        ],
        [
            [
                names.get(r["gap"], r["gap"] + " mm"),
                practice[r["gap"]]["placed"],
                r["placed"],
                r["blocked"],
                r["miss"],
                r["gained_by_lock"],
                r["lost_by_lock"],
            ]
            for r in rows
            if r["group"] == "all" and r["stage"] == "check"
        ],
    )
    return f"""<section class="block">
<div class="eyebrow">{t("对照实验", "Reference choice")}</div>
<h2>{t("公开答案与反例", "Answer key and counterexample")}</h2>
<details id="answer"><summary>{t("展开后会看到测试组成绩", "Open to see check scores")}</summary>
<p>{t("按练习组送达最多、并列取窄的规则，选出 300 毫米。带到新一批，送达 174/192。无导轨瞄中线是 47/192，开放进料加理想位姿是 192/192。三个结果都用同一套夹爪，理想读数只在过线时取一次。", "The practice rule selected 300 mm by most deliveries, breaking ties toward smaller gaps. On the next batch it delivered 174/192, compared with 47/192 for open feed with a center target and 192/192 with a single perfect pose reading. Same gripper throughout.")}</p>
{by_gap}
<p>{t("从 291 换到 300 毫米，新增第 176、182 箱，丢掉第 179 箱。把步长减到 0.5 毫秒，291 毫米多送到第 176 箱，300 毫米多送到第 179 箱，分别达到 174 和 175 箱。只看 1 箱净差会掩盖边界的不稳定。", "Moving from 291 to 300 mm gains #176 and #182 and loses #179. Halving the time step lets 291 clear #176 and 300 clear #179, for 174 and 175 deliveries respectively. A one-carton margin conceals two sensitive cases.")}</p>
<p>{t("练习组与测试组使用相同的四种箱型，外加新的偏移、角度、带速和三个摩擦参数。公开所有成绩便于复核。玩家可以看到答案，也能重试，个人分数不构成盲测。", "Both batches use the same four shapes with new offsets, yaw angles, speeds and three friction settings. All results are public. Visitors can look up answers and retry. Personal scores are not a blind test.")}</p>
</details></section>"""


def base_end(t, prefix):
    group = read("counts.csv")
    names = [
        t("无导轨 · 中线", "Open · center"),
        t("无导轨 · 位姿", "Open · pose"),
        "218 mm · " + t("中线", "center"),
        "218 mm · " + t("位姿", "pose"),
        "291 mm · " + t("中线", "center"),
        "291 mm · " + t("位姿", "pose"),
    ]
    stats = [r for r in group if r["variant"] == "base" and r["group"] == "all"]
    subset = [r for r in group if r["variant"] == "base" and r["group"] == "fits"]
    table = raw_table(
        [
            t("基准方案", "Baseline"),
            t("过线", "Trigger"),
            t("没抓起", "No lift"),
            t("过线后送达率", "Placed if triggered"),
            t("送达 / 224", "Placed / 224"),
            t("剔除宽箱 / 168", "Without wide / 168"),
        ],
        [
            [
                label,
                r["triggered"],
                r["miss"],
                f"{float(r['placed_triggered']) * 100:.1f}%",
                r["placed"],
                s["placed"],
            ]
            for label, r, s in zip(names, stats, subset)
        ],
    )
    return f"""<section class="block"><div class="eyebrow">{t("基准组 · 0.44 米/秒", "Baseline · 0.44 m/s")}</div>
<h2>{t("同一夹爪，换一条进料路径", "Same gripper, different infeed")}</h2>
<p>{t("不装导轨、瞄准中线，只送到 38 箱。装上出口为 291 毫米的导轨后，同一个控制器保住这 38 箱，还多送到 168 箱。再给它一次理想位姿读数，这组里一箱也没多送到。", "With open feed, aiming at the center delivered 38 cartons. Adding a 291 mm guide kept all 38 and delivered 168 more. Adding a precise pose reading to that guided setup did not deliver another carton on this grid.")}</p>
{table}
<div class="twotext"><div><h3>{t("宽箱本来就过不去", "One carton cannot fit")}</h3>
<p>{t("宽箱短边 237 毫米，直立时过不了 218 毫米的出口。统一去掉宽箱，窄导轨仍有 30/168 没按时过线，291 毫米有 10/168。不能把超时都当成永久卡死。", "The wide carton is 237 mm across the short side. It cannot pass the 218 mm opening upright. Exclude it from every setup and 30/168 still time out with tight guides, versus 10/168 at 291 mm. A timeout need not be a permanent jam.")}</p></div>
<div><h3>{t("摩擦改了，哪些结果会翻转？", "What if the rails are rougher?")}</h3>
<p>{t("把导轨滑动摩擦从 0.24 增至 0.48，291 毫米瞄中线新增 4 箱、损失 8 箱，净少 4 箱。单独将步长减半则新增 2 箱。基准组剩余的失败全在抓起前或抓起检查时。", "Increasing rail friction from 0.24 to 0.48 gains four and loses eight with the 291 mm center setting, a net loss of four. Halving the step alone adds two. Every baseline failure occurs before or at the lift check.")}</p></div></div>
</section>"""


def cost(t):
    def num(id_, label, value, high=1000000, integer=False):
        return f'<label>{label}<input type="number" id="{id_}" value="{value}" min="0" max="{high}" step="{1 if integer else "any"}"></label>'

    sel = "".join(
        f'<label>{name}<select id="{fld}"></select></label>'
        for fld, name in [("from", t("当前", "Current")), ("to", t("拟换", "Proposed"))]
    )
    mix = "".join(
        num("w" + str(i), name, 1, 100000)
        for i, name in enumerate(
            [
                t("小箱", "Small"),
                t("中箱", "Medium"),
                t("长箱", "Long"),
                t("宽箱", "Wide"),
            ]
        )
    )
    actual = ""
    for s, name, example in [
        ("a", t("当前", "Current"), [1000, 944, 920]),
        ("b", t("拟换", "Proposed"), [1000, 962, 951]),
    ]:
        actual += (
            "<fieldset><legend>"
            + name
            + '</legend><div class="numeric three">'
            + "".join(
                num(s + str(i), label, example[i], 10**9, True)
                for i, label in enumerate(
                    [
                        t("总到件", "Arrivals"),
                        t("按时过线", "Triggered"),
                        t("按时放稳", "Delivered"),
                    ]
                )
            )
            + "</div></fieldset>"
        )
    change = ""
    for s, name, example in [
        ("a", t("当前", "Current"), [8, 1]),
        ("b", t("拟换", "Proposed"), [5, 1]),
    ]:
        change += (
            '<div class="numeric two">'
            + num(s + "min", name + t(" · 分钟/次", " · min/change"), example[0], 10080)
            + num(s + "staff", name + t(" · 人数", " · workers"), example[1], 500, True)
            + "</div>"
        )
    return f"""<section class="block js" id="cost">
<div class="eyebrow">{t("可替换数字的试算", "Editable scenario")}</div><h2>{t("改造多花多少钱还划算？", "How much extra could a change cost?")}</h2>
<p>{t("用相同的计划来料量比较两套方案。可以切换为自己的汇总数。所有金额使用同一货币，初始值仅用于演示。输入留在本页，复制回放链接不会带上这些数。", "Use the same forecast volume for both options. Switch to your own aggregate counts if available. Use one currency throughout. Starting costs are examples. Inputs stay on this page and are excluded from replay links.")}</p>
<div class="segment"><button id="sim" aria-pressed="true">{t("基准组", "Baseline")}</button><button id="own" aria-pressed="false">{t("填汇总数", "My counts")}</button></div>
<div class="estimate"><div class="numbers">
<div id="fromsim"><div class="numeric two">{sel}</div>
<p class="fine">{t("箱型相对权重。1、1、1、0 表示三种等量，不含宽箱。每种沿用基准组 56 个初始位置的等权分布。", "Relative weights. Use 1, 1, 1, 0 to omit wide cartons. Within each shape, keep the 56 baseline starts equally weighted.")}</p>
<div class="numeric four">{mix}</div></div>
<div id="fromown" hidden>{actual}
<p class="fine">{t("示例数可改。只用可比的同类来料，每件只计一次。总到件 ≥ 按时过线 ≥ 按时放稳。没有过线机会的件也要计入总到件。", "Replace the sample counts. Use comparable mixes with one count per assigned item. Arrivals ≥ triggers ≥ deliveries. Count items with no chance to trigger as arrivals.")}</p></div>
<div class="numeric two">
{num("attempts", t("计划到件量", "Planned arrivals"), 10000, 10**9, True)}
{num("fixed", t("一次性新增成本", "Additional fixed cost"), 2500, 10**12)}
{num("early", t("未过线 · 每件损失", "No trigger · loss/item"), 3)}
{num("late", t("过线未送达 · 每件损失", "Later failure · loss/item"), 3)}
</div>
<details id="switches"><summary>{t("再计入换型人工和停机", "Include changeover labor and downtime")}</summary>
<p class="fine">{t("同一计划期、同样换型次数。若停机损失已含操作人工或处理异常的成本，请把重复项填零。", "Same horizon and number of changes. Enter zero for anything already counted, such as labor included in downtime.")}</p>
{num("events", t("期间换型次数", "Number of changes"), 0, 10**6, True)}
{change}
<div class="numeric two">{num("price", t("每人每小时成本", "Hourly labor per person"), 60)}{num("stop", t("每停机分钟损失", "Loss per idle minute"), 0)}</div>
</details>
<div class="fields"><button id="restore">{t("恢复示例", "Reset example")}</button><button id="print">{t("打印试算单", "Print scenario")}</button></div>
</div>
<div class="receipt" id="receipt" role="status"></div></div>
<p class="fine">{t("净额 = 计划量 × 每件期望损失的减少 + 换型节省 − 一次性新增成本。未建模的维护、检测、损伤、排队、重试和停机都可能改变结论。不同箱型、时段、班组之间的汇总差不能直接归因于改造。", "Net = planned volume × reduction in mean loss per item + changeover savings − additional fixed cost. Unmodeled maintenance, sensing, damage, queues, retries and downtime may change the answer. Different item mixes or shifts can explain differences between totals.")}</p>
<div id="printout"></div></section>"""


def notes(t, game, prefix):
    links = (
        [
            ("gap-practice", t("练习", "Practice")),
            ("gap-check", t("测试", "Check")),
            ("gap-half", t("半步长", "Half step")),
            ("gap-counts", t("按箱型汇总", "Counts by shape")),
            ("gap-sensitivity", t("结果变化", "Flips")),
        ]
        if game
        else [
            ("base", t("基准", "Baseline")),
            ("fine", t("半步长", "Half step")),
            ("faster", t("加速", "Faster")),
            ("rail", t("导轨", "Rails")),
            ("grip", t("夹持", "Grip")),
            ("noisy", t("误差", "Pose error")),
            ("counts", t("统计", "Summary")),
            ("changes", t("对照", "Comparisons")),
            ("sensitivity", t("扰动", "Changes")),
        ]
    )
    return f'''<section id="methods" class="block"><div class="eyebrow">{t("可复现资料", "Reproduce")}</div><h2>{t("结果是怎么算的？", "What counts as a delivery?")}</h2>
<p>{t("一次放一个刚性纸箱。箱心必须在按带速计算的名义时间加 0.80 秒内越过 x = 140 毫米，期限向下取整到 4 毫秒。夹爪要靠接触把箱子抬离带面至少 120 毫米，转移时不掉落，在托盘内完全松开并通过最后 26 个采样点的检查。", "One rigid carton at a time. Its center must reach x = 140 mm within nominal travel time plus 0.80 seconds, rounded down to a 4 ms sample. The gripper must lift it at least 120 mm by contact, carry it without a drop, then let go with the carton fully inside the tray and settled at all 26 final checks.")}</p>
<p>{t("中线方案只知道带速和过线时刻。位姿方案过线时再读一次横向位置和朝向，基准组读数理想。导轨与箱子真实接触由物理引擎计算，支架、包装胶带、灯和传送带外框用来示意。回放用 50 Hz 轨迹插值，计分用原精度仿真。", "Center targeting uses speed and passage time. Pose targeting also reads lateral position and yaw once at the trigger, exactly in the baseline. The physics engine resolves contact. Supports, tape, lights and the visible frame are illustrative. Rendering interpolates 50 Hz samples. Scoring uses uncompressed simulation states.")}</p>
<details><summary>{t("适用范围与不能推出的结论", "Limits and assumptions")}</summary>
<p>{t("先用独立小样调整过夹爪、控制和场景。每个分组重复使用相同起点。成功率只描述这些场景，不能换算成工厂节拍、故障概率或真实视觉精度。仿真中没有多件堵塞、多次补抓、软包或现场标定。所有结果均来自合成仿真，不连接设备。", "The gripper, controls and scene were tuned on separate commissioning cases. Comparisons reuse starts. Results describe these cases only. They do not estimate line throughput, failure probability or real vision accuracy. No queues, retries, soft bags or site calibration. Fully synthetic, with no hardware connection.")}</p>
<p>{t("检查包括法向载荷、离带高度、持续接触、边界、倾角和速度。数值异常或接触重叠超过 6 毫米列入复核并计失败。本次没有触发复核项。", "Checks include normal loads, clearance, contact duration, tray bounds, tilt and velocities. Numerical warnings or more than 6 mm of overlap require review and count as failures. None were flagged.")}</p></details>
<h3>{t("下载数据", "Download data")} <small>CSV</small></h3>
<div class="downloads">{"".join(f'<a href="{prefix}study/results/{name}.csv" download>{label} ↓</a>' for name, label in links)}</div>
<p class="fine"><a href="{CODE}experiment.md">{t("计分规则", "Scoring protocol")} ↗</a>　<a href="{CODE}challenge.md">{t("挑战规则", "Challenge rules")} ↗</a>　<a href="{REPO}">{t("开源代码与复现", "Source and reproduction")} ↗</a></p></section>'''


if __name__ == "__main__":
    (ROOT / "web" / "mark.svg").write_text(
        ICON.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" '),
        encoding="utf8",
    )
    (ROOT / ".nojekyll").touch()
    for mode in ("", "gap"):
        for language in (True, False):
            build(language, mode)
    (ROOT / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + "".join(
            "<url><loc>" + SITE + link(m, z)[:-10] + "</loc></url>\n"
            for m in ("", "gap", "dispatch", "dispatch/deadline")
            for z in (True, False)
        )
        + "</urlset>\n",
        encoding="ascii",
    )
