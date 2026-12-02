// ribbon-pin.test.mjs —— 丝带交叉与钉子的数值与图面不变量测试（零依赖）。
// 运行：node --test scene/ribbon-pin.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  POINTS,
  SPEC,
  bezier,
  bezierDeriv,
  xPoly,
  yPoly,
  solveCrossing,
  solveHighest,
  stepPoints,
  bendPolygonArea,
  renderSvg,
  buildManifest,
} from "./ribbon-pin-geom.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const cross = solveCrossing();
const high = solveHighest();
const EPS = 1e-3; // 题面要求：与四位小数常数误差小于千分之一
const SPEC_PIN = "#b3261e"; // 与 geom 中一致的色值
const SPEC_APEX = "#0b6b3a";

test("曲线是四个点定义的三次贝塞尔，端点落在地面上", () => {
  assert.deepEqual(POINTS.start, [0, 0]);
  assert.deepEqual(POINTS.pullHigh, [5, 5]);
  assert.deepEqual(POINTS.pullLeft, [-1, 4]);
  assert.deepEqual(POINTS.end, [4, 0]);
  assert.deepEqual(bezier(0), [0, 0]);
  assert.deepEqual(bezier(1), [4, 0]);
  // 展开式与求值一致
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    const p = bezier(t);
    assert.ok(Math.abs(p[0] - xPoly(t)) < 1e-9);
    assert.ok(Math.abs(p[1] - yPoly(t)) < 1e-9);
  }
});

test("交叉只有一处，落在 (1.9408, 2.4685)，误差 < 0.001", () => {
  assert.ok(cross, "crossing must exist");
  assert.ok(Math.abs(cross.point[0] - SPEC.crossing[0]) < EPS);
  assert.ok(Math.abs(cross.point[1] - SPEC.crossing[1]) < EPS);
  assert.equal(cross.point[0].toFixed(4), "1.9408");
  assert.equal(cross.point[1].toFixed(4), "2.4685");
  // 两股参数不同，但落在同一点：交叉只有一个点，不是两个钉子
  assert.ok(cross.t1 < cross.t2);
  assert.ok(
    Math.hypot(cross.leg1[0] - cross.leg2[0], cross.leg1[1] - cross.leg2[1]) <
      1e-9,
  );
  // 一线先升后收
  assert.ok(bezierDeriv(cross.t1)[1] > 0);
  assert.ok(bezierDeriv(cross.t2)[1] < 0);
});

test("最高处在 (2.0408, 3.3854)，比交叉点更高也更靠右", () => {
  assert.ok(high);
  assert.ok(Math.abs(high.point[0] - SPEC.highest[0]) < EPS);
  assert.ok(Math.abs(high.point[1] - SPEC.highest[1]) < EPS);
  assert.equal(high.point[0].toFixed(4), "2.0408");
  assert.equal(high.point[1].toFixed(4), "3.3854");
  assert.ok(high.point[1] > cross.point[1], "highest is above the crossing");
  assert.ok(high.point[0] > cross.point[0], "highest is right of the crossing");
  assert.ok(Math.abs(high.point[1] - cross.point[1] - SPEC.dropY) < EPS);
  // 钉子不钉在最高处
  assert.ok(
    Math.hypot(high.point[0] - cross.point[0], high.point[1] - cross.point[1]) >
      0.5,
  );
});

test("两端 (0,0)、(4,0) 都在地面上，且不是钉子；右端横向更远", () => {
  const [s, e] = SPEC.ends;
  assert.deepEqual(s, [0, 0]);
  assert.deepEqual(e, [4, 0]);
  assert.deepEqual(bezier(0), s);
  assert.deepEqual(bezier(1), e);
  assert.ok(Math.hypot(cross.point[0], cross.point[1]) > 0.5);
  assert.ok(Math.hypot(4 - cross.point[0], -cross.point[1]) > 0.5);
  assert.ok(Math.abs(4 - cross.point[0]) > Math.abs(cross.point[0]));
});

test("交叉点离地还有一截，且处在两个拉点围出的范围里", () => {
  assert.ok(cross.point[1] > 0.5);
  // 两个拉点都够不着交叉
  assert.ok(Math.hypot(cross.point[0] - 5, cross.point[1] - 5) > 1);
  assert.ok(Math.hypot(cross.point[0] + 1, cross.point[1] - 4) > 1);
});

test("四个拉弯点的多边形面积保持在 4.5", () => {
  assert.ok(Math.abs(bendPolygonArea() - SPEC.bendPolygonArea) < 1e-12);
  assert.equal(bendPolygonArea(), 4.5);
});

test("步数点沿带采样且数量固定（旧点不动）", () => {
  const pts = stepPoints(12);
  assert.equal(pts.length, 11);
  for (const sp of pts) {
    const on = bezier(sp.t);
    assert.ok(Math.hypot(on[0] - sp.point[0], on[1] - sp.point[1]) < 1e-12);
  }
});

test("manifest 全部检查通过且可序列化", () => {
  const m = buildManifest();
  assert.ok(
    m.checks.every((c) => c.ok),
    m.checks
      .filter((c) => !c.ok)
      .map((c) => c.name)
      .join(","),
  );
  assert.equal(m.computed.crossing.rounded[0], "1.9408");
  assert.equal(m.computed.highest.rounded[1], "3.3854");
  JSON.stringify(m);
});

test("SVG 图面包含全部规定元素与样式", () => {
  const svg = renderSvg();
  // 标题只讲一处交叉
  assert.match(svg, /丝带只交叉一次/);
  // 四个空心拉点圈
  const hollow = (
    svg.match(/fill="#ffffff" stroke="#151515" stroke-width="2\.4"/g) || []
  ).length;
  assert.equal(hollow, 4, "应有四个空心拉点圈");
  // 实心交叉点（钉子）：以数据坐标定位的那一个点
  const crossPx = [
    (280 + 100 * cross.point[0]).toFixed(2),
    (650 - 100 * cross.point[1]).toFixed(2),
  ];
  assert.ok(
    svg.includes(
      `cx="${crossPx[0]}" cy="${crossPx[1]}" r="7.5" fill="${SPEC_PIN}"`,
    ),
    "应有实心钉点",
  );
  assert.ok(svg.includes(`交叉点＝钉子 (1.9408, 2.4685)`));
  // 小圆单独一个最高处
  assert.ok(svg.includes(`stroke="${SPEC_APEX}"`));
  // 贝塞尔弯线
  assert.match(svg, /<path d="M /);
  // 关键四位小数标注
  for (const s of ["1.9408", "2.4685", "2.0408", "3.3854", "0.9168"]) {
    assert.ok(svg.includes(s), `SVG 缺少标注 ${s}`);
  }
});

test("已生成的 svg / log / data / index.html 与当前源一致", () => {
  const svgOnDisk = readFileSync(join(here, "ribbon-pin-scene.svg"), "utf8");
  assert.equal(svgOnDisk, renderSvg());

  const log = readFileSync(join(here, "ribbon-pin-log.txt"), "utf8")
    .trimEnd()
    .split("\n");
  assert.equal(log.length, 3, "场记应为三行");
  assert.ok(log[0].includes("1.9408") && log[0].includes("2.4685"));
  assert.ok(log[1].includes("2.0408") && log[1].includes("3.3854"));
  assert.ok(log[2].includes("0.0000") && log[2].includes("4.0000"));
  // 交叉只写成一行：只有第一行带交叉点坐标
  assert.equal(log.filter((l) => l.includes("1.9408")).length, 1);

  const data = JSON.parse(
    readFileSync(join(here, "ribbon-pin-data.json"), "utf8"),
  );
  assert.ok(data.checks.every((c) => c.ok));
  assert.equal(data.sampledSelfIntersections.length, 1);

  const html = readFileSync(join(here, "..", "index.html"), "utf8");
  assert.ok(html.includes(svgOnDisk));

  // 位图是可读的 PNG（若已生成）
  const png = join(here, "ribbon-pin-scene.png");
  const head = readFileSync(png).subarray(0, 8);
  assert.deepEqual([...head], [137, 80, 78, 71, 13, 10, 26, 10]);
});
