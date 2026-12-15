# 抓取之前

[新实验 · 传送带不等 AI](https://tryu-ai.github.io/conveyor-pick-lab/dispatch/zh/)　模型读错了，机械臂却追上了。同步回放两次抓取，或用三列记录在本机复算。还有[不含机器人的两套系统时限对照](https://tryu-ai.github.io/conveyor-pick-lab/dispatch/deadline/zh/)和[原始数据](dispatch/README.zh.md)。

**三条线都能说“过线后 100% 放稳”。如果从入口开始数，有一条少送了 86 箱。** 拖动时间轴，把同一件来料同时放到三套方案里，看看问题发生在哪一步。

[同步回放](https://tryu-ai.github.io/conveyor-pick-lab/zh/) · [两根导轨挑战](https://tryu-ai.github.io/conveyor-pick-lab/gap/zh/) · [用自己的汇总数试算](https://tryu-ai.github.io/conveyor-pick-lab/zh/#cost) · [English](README.md)

[![三个模拟工位分别送达 138、206 和 224 箱](preview-zh.png)](https://tryu-ai.github.io/conveyor-pick-lab/zh/)

驱动带送来一个刚性箱子，双指夹爪靠接触抓起、搬运、松开，最后还要确认箱子在托盘里放稳。三维画面读取 MuJoCo 仿真记录。指尖没有吸附开关，也没有把箱子固定在夹爪上。

| 进料和瞄准方式 | 按时过线 | 只看过线后放稳 | 全部来料中放稳 |
|---|---:|---:|---:|
| 无导轨，瞄中线 | 224 | 38 / 224 | 38 / 224 |
| 出口 218 毫米，瞄中线 | 138 | 138 / 138 | 138 / 224 |
| 出口 291 毫米，瞄中线 | 206 | 206 / 206 | 206 / 224 |
| 无导轨，过线时读一次理想位姿 | 224 | 224 / 224 | 224 / 224 |

这是**合成场景**的压力测试。所有方案都知道过线时刻和带速，位姿组额外获得精确的横向位置与朝向，未运行视觉模型。四种箱型中有一种宽箱，直立时通过不了 218 毫米的出口。四组统一剔除宽箱后，表中后三组在其余 168 个起点上分别送达 138、158 和 168 箱。

## 可以怎么用

1. [从第 57 箱开始看](https://tryu-ai.github.io/conveyor-pick-lab/zh/#batch=base&id=57&a=2&b=4&c=1&den=seen&ms=3470)。它的短边小于三个通道的宽度。切换到“全部来料”，再看[加了导轨反而丢失的一箱](https://tryu-ai.github.io/conveyor-pick-lab/zh/#batch=base&id=193&a=0&b=2&c=4&ms=3600)。第 184 箱在 [1 毫秒](https://tryu-ai.github.io/conveyor-pick-lab/zh/#batch=base&id=184&a=4&b=5&c=1&ms=3344)和 [0.5 毫秒](https://tryu-ai.github.io/conveyor-pick-lab/zh/#batch=fine&id=184&a=4&b=5&c=1&ms=3344)下会出现不同结果。
2. [只动两根导轨](https://tryu-ai.github.io/conveyor-pick-lab/gap/zh/)。每档先试 96 个场景，从 14 档中选一档，再看同样四种箱型、192 个新起点上的表现。可以重试，答案和原始记录都公开。
3. [自己算一次成本](https://tryu-ai.github.io/conveyor-pick-lab/zh/#cost)。两套方案各填到件、过线、放稳三个汇总数。未过线、过线后失败可设不同损失，还能计换型人工和停机。先确认两批来料可比。浏览器本地计算，可打印试算单，分享回放不会带入自填数字。请勿输入敏感数据。

## 在本地打开

完整下载后，用新版浏览器打开 `zh/index.html`，也可以在根目录运行 `python -m http.server 8080 --bind 127.0.0.1`。不需要装 MuJoCo 就能看回放。浏览器需要支持 `DecompressionStream`。WebGL 2 不可用时切到 Canvas 绘图。关闭脚本仍能查汇总结果。

[实验说明与复现](STUDY.md) · [分阶段统计](study/results/counts.csv) · [逐项增减](study/results/changes.csv) · [调宽度结果](study/results/gap-counts.csv) · [原始场景](study/scene.py) · [计分代码](study/cycle.py)

```sh
python -m unittest discover -s tests
node tests/check.cjs
node tests/paths.cjs
```

检查需要 Python 3.11 以上和 Node 22 以上。若需重新仿真，在独立虚拟环境中安装 `requirements.txt`，运行 `python study/export.py 57 WC case57.xml` 可导出带关键帧的场景。请选第 0 帧查看释放姿态，不能直接从默认姿态启动。其余帧用于查看运动，闭环控制由 Python 完成。

## 使用边界

已用另一批小样调过参数。每次只有一个刚性箱，未验证连续堵塞、软包、破损、标定和现场设备。不要把这里的尺寸照搬到实际产线。采购或复测时更值得追问的是每个环节原本分到了多少件，失败去了哪，更换方案后哪些件从成功变成失败。

欢迎提供合成案例、复现步骤和回放链接。不要在公开讨论里贴工厂记录或私人信息。原创代码、图形和仿真结果采用 [Apache 2.0](LICENSE)，来源见 [NOTICE](NOTICE)。
