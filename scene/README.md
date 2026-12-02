# loop-pin-lab — 丝带 / 交叉 / 钉子 场景

按场记规格生成的舞台示意图。几何与 `pts` 库的 `Curve.bezier`（三次贝塞尔，
四个拉弯点即控制点）完全一致，脚本对全部锚点做了断言校验。

## 场景事实

| 元素 | 规格 |
| --- | --- |
| 四个拉弯点（空心圈） | `(0,0)` `(5,5)` `(-1,4)` `(4,0)`，顺序固定，不替换 |
| 丝带 | 一条连续三次贝塞尔曲线；四个点顺序即 `P0..P3` |
| 交叉点（钉子，实心点） | `(1.9408, 2.4685)`，带子在此穿过两次，**唯一**一处交叉 |
| 最高处（小圆，不钉） | `(2.0408, 3.3854)`，在交叉点右上方，高 `0.9168`、右 `0.1000` |
| 两端（地面） | `(0,0)`、`(4,0)`，都落在地面上，都不是钉子 |
| 两个拉点 | `(5,5)`、`(-1,4)`，人站在拉点上够不着交叉 |

曲线展开式（与 `bezier` 等价）：

```
x(t) = 15t − 33t² + 22t³
y(t) = 15t − 18t² +  3t³        0 ≤ t ≤ 1
```

- 自交：`t₁ = (95 − 5√105)/198 ≈ 0.2210366`，`t₂ = (95 + 5√105)/198 ≈ 0.7385594`，
  两个参数落在同一点 `(1.9408450385, 2.4685174364)`，四位小数 **1.9408 / 2.4685**。
- 最高处：`y′(t)=0` 在 `(0,1)` 的根 `t = 2 − √21/3 ≈ 0.4724748`，得
  `(2.0408290557, 3.3853532431)`，四位小数 **2.0408 / 3.3854**。
- 两股方向：`t₁` 处 `y′ > 0`（还在往上走），`t₂` 处 `y′ < 0`（已经往地面收）。

所有题面常数与计算值的绝对误差都小于 `5×10⁻⁴`，远小于要求的 `0.001`。

## 文件

- `ribbon-pin-geom.mjs` — 几何求解 + SVG 渲染的单一事实来源（零依赖，类型见 `.d.mts`）。
- `ribbon-pin-scene.mjs` — 采样复核（2000 步折线自交、最高点）并生成全部产物。
- `render-png.mjs` — 把 SVG 栅格化为位图（优先 resvg，回退 ImageMagick）。
- `NotoSansSC-subset.otf` — 只含图面所需字形的 Noto Sans SC 子集，供 resvg 渲染中文（SIL OFL 1.1，见 `NotoSansSC-OFL.txt`）。
- `ribbon-pin-scene.svg` — 独立矢量图（主交付物）。
- `ribbon-pin-scene.png` — 1920 px 宽位图（便于直接查看 / 评审）。
- `ribbon-pin-log.txt` — 场记三行：交叉点、最高处、两端，坐标四位小数。
- `ribbon-pin-data.json` — 机器可读的几何与 22 项校验结果。
- `ribbon-pin.test.mjs` — `node:test` 零依赖不变量测试（10 项）。
- `../src/test/LoopPinScene.spec.ts` — 同一套断言经仓库自身 API 的 vitest 入口。
- `../index.html` — 自包含页面，内嵌同一张 SVG + 三行场记 + 图面约定。

## 运行

```sh
node scene/ribbon-pin-scene.mjs          # 校验 + 生成 svg / log / json / index.html
node scene/render-png.mjs                # 生成 png
node --test scene/ribbon-pin.test.mjs    # npm run test:scene
npm test -- LoopPinScene                 # 经仓库 vitest 跑 src/test/LoopPinScene.spec.ts
```

`node scene/ribbon-pin-scene.mjs` 任一锚点不符会以非零状态退出。

## 不变项

仓库 `src/**/*.ts` 未改动：库的直线相交、多边形面积等行为保持原样。场景只新增
`scene/`、`src/test/LoopPinScene.spec.ts` 与 `index.html`，并在 `package.json`
增加 `scene` / `test:scene` 两个脚本。
