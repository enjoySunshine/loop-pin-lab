#!/usr/bin/env node
/**
 * loop-pin-lab — stage scene generator (zero runtime dependencies).
 *
 * The ribbon is ONE cubic Bezier whose four pull-bend points, in order, are
 * exactly the script-specified anchors:
 *
 *   P0 = (0,0)  ->  P1 = (5,5)  ->  P2 = (-1,4)  ->  P3 = (4,0)
 *
 * The weights are the same cubic weights pts' `Curve.bezier` uses
 * (src/Op.ts), so the generated curve is identical to the library curve:
 *   B(t) = (1-t)^3 P0 + 3(1-t)^2 t P1 + 3(1-t) t^2 P2 + t^3 P3
 *
 * The ribbon leaves the ground at P0, arches up, swings left, then comes back
 * down to P3 — and crosses itself exactly once. That crossing, not the
 * highest point of the arch, is where the nail goes.
 *
 * Geometry lives in ./ribbon-pin-geom.mjs; this script adds the sampling
 * cross-checks and writes the deliverables:
 *   scene/ribbon-pin-scene.svg   the diagram per the stage notes
 *   scene/ribbon-pin-log.txt     the three-row continuity record (4 dp)
 *   scene/ribbon-pin-data.json   machine-readable verified geometry + checks
 *   index.html                   self-contained page with the same scene
 *
 * Raster preview: node scene/render-png.mjs
 * Run:            node scene/ribbon-pin-scene.mjs
 */

import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  POINTS,
  SPEC,
  STEPS,
  bezier,
  bezierDeriv,
  solveCrossing,
  solveHighest,
  stepPoints,
  bendPolygonArea,
  windingInside,
  fmt4,
  renderSvg,
} from "./ribbon-pin-geom.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");

const BEND = [POINTS.start, POINTS.pullHigh, POINTS.pullLeft, POINTS.end];

/* ------------------------------------------------------------------ */
/* Sampling cross-checks (the same polyline the library would draw)     */
/* ------------------------------------------------------------------ */

function sampleCurve(steps = STEPS) {
  const pts = [];
  for (let i = 0; i <= steps; i++) pts.push(bezier(i / steps));
  return pts;
}

/** Segment-segment intersection, same formulation as pts Line.intersectLine2D. */
function segIntersect(a, b, c, d) {
  const rx = b[0] - a[0];
  const ry = b[1] - a[1];
  const sx = d[0] - c[0];
  const sy = d[1] - c[1];
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-15) return undefined; // parallel / collinear
  const qpx = c[0] - a[0];
  const qpy = c[1] - a[1];
  const t = (qpx * sy - qpy * sx) / den;
  const u = (qpx * ry - qpy * rx) / den;
  if (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9) return undefined;
  return [a[0] + t * rx, a[1] + t * ry];
}

/** Every self-intersection of the sampled polyline, deduplicated by position. */
function sampledSelfIntersections(steps = STEPS) {
  const poly = sampleCurve(steps);
  const hits = [];
  for (let i = 0; i < poly.length - 1; i++) {
    for (let j = i + 2; j < poly.length - 1; j++) {
      const hit = segIntersect(poly[i], poly[i + 1], poly[j], poly[j + 1]);
      if (!hit) continue;
      if (hits.some((p) => Math.hypot(p[0] - hit[0], p[1] - hit[1]) < 1e-3))
        continue;
      hits.push(hit);
    }
  }
  return hits;
}

function sampledHighest(steps = STEPS) {
  let best = bezier(0);
  for (let i = 1; i <= steps; i++) {
    const p = bezier(i / steps);
    if (p[1] > best[1]) best = p;
  }
  return best;
}

/* ------------------------------------------------------------------ */
/* Compute the record                                                  */
/* ------------------------------------------------------------------ */

const cross = solveCrossing();
const high = solveHighest();
const crossSampled = sampledSelfIntersections();
const highSampled = sampledHighest();
const curvePts = sampleCurve();
const crossPoint = cross.point;
const highPoint = high.point;

const checks = [];
const check = (name, ok, detail) => {
  checks.push({ name, ok: Boolean(ok), detail });
  if (!ok) console.error(`FAIL: ${name} — ${JSON.stringify(detail)}`);
};

check(
  "exactly one self-intersection on the ribbon",
  crossSampled.length === 1,
  crossSampled.length,
);
check(
  "crossing rounds to (1.9408, 2.4685)",
  fmt4(crossPoint[0]) === "1.9408" && fmt4(crossPoint[1]) === "2.4685",
  [fmt4(crossPoint[0]), fmt4(crossPoint[1])],
);
check(
  "crossing within 0.001 of the brief",
  Math.abs(crossPoint[0] - SPEC.crossing[0]) < 0.001 &&
    Math.abs(crossPoint[1] - SPEC.crossing[1]) < 0.001,
  crossPoint,
);
check(
  "crossing is one point, not two nails",
  Math.hypot(cross.leg1[0] - cross.leg2[0], cross.leg1[1] - cross.leg2[1]) <
    1e-9,
  [cross.leg1, cross.leg2],
);
check(
  "sampled ribbon reproduces the crossing",
  crossSampled.length === 1 &&
    Math.hypot(
      crossSampled[0][0] - crossPoint[0],
      crossSampled[0][1] - crossPoint[1],
    ) < 2e-3,
  crossSampled.map((p) => p.map((n) => +n.toFixed(6))),
);
check(
  "highest point rounds to (2.0408, 3.3854)",
  fmt4(highPoint[0]) === "2.0408" && fmt4(highPoint[1]) === "3.3854",
  [fmt4(highPoint[0]), fmt4(highPoint[1])],
);
check(
  "highest point within 0.001 of the brief",
  Math.abs(highPoint[0] - SPEC.highest[0]) < 0.001 &&
    Math.abs(highPoint[1] - SPEC.highest[1]) < 0.001,
  highPoint,
);
check(
  "sampled ribbon reaches the highest point",
  Math.hypot(highSampled[0] - highPoint[0], highSampled[1] - highPoint[1]) <
    2e-3,
  highSampled,
);
check(
  "highest point is above and right of the crossing",
  highPoint[0] > crossPoint[0] && highPoint[1] > crossPoint[1],
  [highPoint[0] - crossPoint[0], highPoint[1] - crossPoint[1]],
);
check(
  "the nail is at the crossing, not the highest point",
  Math.hypot(highPoint[0] - crossPoint[0], highPoint[1] - crossPoint[1]) > 0.5,
  Math.hypot(highPoint[0] - crossPoint[0], highPoint[1] - crossPoint[1]),
);
check(
  "highest-to-crossing drop is 0.9168 vertically",
  Math.abs(highPoint[1] - crossPoint[1] - SPEC.dropY) < 0.001,
  highPoint[1] - crossPoint[1],
);
check("crossing sits above the ground", crossPoint[1] > 0.5, crossPoint[1]);
check(
  "both ends rest on the ground",
  Math.hypot(curvePts[0][0] - 0, curvePts[0][1] - 0) < 1e-12 &&
    Math.hypot(curvePts.at(-1)[0] - 4, curvePts.at(-1)[1] - 0) < 1e-12,
  [curvePts[0], curvePts.at(-1)],
);
check(
  "ends are not the nail",
  Math.hypot(crossPoint[0], crossPoint[1]) > 0.5 &&
    Math.hypot(4 - crossPoint[0], 0 - crossPoint[1]) > 0.5,
  [crossPoint[0], 4 - crossPoint[0]],
);
check(
  "right end is farther from the pin horizontally than the left end",
  Math.abs(4 - crossPoint[0]) > Math.abs(crossPoint[0]),
  [Math.abs(4 - crossPoint[0]), Math.abs(crossPoint[0])],
);
check(
  "the two pull points cannot reach the crossing",
  Math.hypot(crossPoint[0] - 5, crossPoint[1] - 5) > 1 &&
    Math.hypot(crossPoint[0] + 1, crossPoint[1] - 4) > 1,
  [
    Math.hypot(crossPoint[0] - 5, crossPoint[1] - 5),
    Math.hypot(crossPoint[0] + 1, crossPoint[1] - 4),
  ],
);
check(
  "crossing lies within the pull-point quad",
  windingInside(BEND, crossPoint[0], crossPoint[1]) !== 0,
  windingInside(BEND, crossPoint[0], crossPoint[1]),
);
check(
  "bend points' polygon area is 4.5 (unchanged)",
  Math.abs(bendPolygonArea() - SPEC.bendPolygonArea) < 1e-12,
  bendPolygonArea(),
);
check(
  "the four bend points are fixed",
  JSON.stringify(BEND) ===
    JSON.stringify([
      [0, 0],
      [5, 5],
      [-1, 4],
      [4, 0],
    ]),
  BEND,
);
check(
  "strand through the crossing climbs on one pass and descends on the other",
  bezierDeriv(cross.t1)[1] > 0 && bezierDeriv(cross.t2)[1] < 0,
  [bezierDeriv(cross.t1)[1], bezierDeriv(cross.t2)[1]],
);
check(
  "the crossing divides the ribbon into two strands (before / after)",
  cross.t1 > 0 && cross.t1 < cross.t2 && cross.t2 < 1,
  [cross.t1, cross.t2],
);
check(
  "step points stay put on the ribbon",
  stepPoints(12).length === 11 &&
    stepPoints(12).every((s) => {
      const p = bezier(s.t);
      return Math.hypot(p[0] - s.point[0], p[1] - s.point[1]) < 1e-12;
    }),
  stepPoints(12).length,
);

const allOk = checks.every((c) => c.ok);

/* ------------------------------------------------------------------ */
/* Three-row continuity record (场记)                                   */
/* ------------------------------------------------------------------ */

const log1 = `交叉点（钉子就钉在这里，带子在此穿过两次）：(${fmt4(crossPoint[0])}, ${fmt4(crossPoint[1])})`;
const log2 = `最高处（比交叉点更高、更靠右；钉子不钉在这里）：(${fmt4(highPoint[0])}, ${fmt4(highPoint[1])})`;
const log3 = `两端（都落在地面上，不是钉子）：(${fmt4(curvePts[0][0])}, ${fmt4(curvePts[0][1])})  (${fmt4(curvePts.at(-1)[0])}, ${fmt4(curvePts.at(-1)[1])})`;
const shotLog = [log1, log2, log3].join("\n") + "\n";

writeFileSync(join(HERE, "ribbon-pin-log.txt"), shotLog, "utf8");

/* ------------------------------------------------------------------ */
/* SVG figure, manifest, page                                          */
/* ------------------------------------------------------------------ */

const svg = renderSvg();
writeFileSync(join(HERE, "ribbon-pin-scene.svg"), svg, "utf8");

const data = {
  title: "loop-pin-lab",
  bendPoints: BEND.map((p) => ({ x: p[0], y: p[1] })),
  curve: {
    kind: "cubic-bezier",
    weights: "pts Curve.bezier",
    steps: STEPS,
    selfIntersections: 1,
    crossing: {
      x: crossPoint[0],
      y: crossPoint[1],
      x4: fmt4(crossPoint[0]),
      y4: fmt4(crossPoint[1]),
      t1: cross.t1,
      t2: cross.t2,
      nailed: true,
    },
    highest: {
      x: highPoint[0],
      y: highPoint[1],
      x4: fmt4(highPoint[0]),
      y4: fmt4(highPoint[1]),
      t: high.t,
      nailed: false,
    },
    drop: {
      dx: highPoint[0] - crossPoint[0],
      dy: highPoint[1] - crossPoint[1],
    },
  },
  ends: [
    { x: 0, y: 0, onGround: true, nailed: false },
    { x: 4, y: 0, onGround: true, nailed: false },
  ],
  pullPoints: [
    { x: 5, y: 5, onRibbon: false, canReachCrossing: false },
    { x: -1, y: 4, onRibbon: false, canReachCrossing: false },
  ],
  bendPolygonArea: bendPolygonArea(),
  stepPoints: stepPoints(12).map((s) => ({
    k: s.k,
    t: s.t,
    point: s.point,
  })),
  sampledSelfIntersections: crossSampled.map((p) => ({ x: p[0], y: p[1] })),
  shotLog: shotLog.trimEnd().split("\n"),
  checks,
};
writeFileSync(
  join(HERE, "ribbon-pin-data.json"),
  JSON.stringify(data, null, 2) + "\n",
  "utf8",
);

const rows = [
  [
    "交叉点（钉子）",
    `(${fmt4(crossPoint[0])}, ${fmt4(crossPoint[1])})`,
    "带子在这里穿过两次；钉在这里",
  ],
  [
    "最高处（不钉）",
    `(${fmt4(highPoint[0])}, ${fmt4(highPoint[1])})`,
    "比交叉点高 0.9168、靠右 0.1000",
  ],
  [
    "两端（地面）",
    `(${fmt4(curvePts[0][0])}, ${fmt4(curvePts[0][1])})  (${fmt4(curvePts.at(-1)[0])}, ${fmt4(curvePts.at(-1)[1])})`,
    "落在地面上，都不当钉子",
  ],
]
  .map(
    ([a, b, c]) =>
      `<tr><td>${a}</td><td class="num">${b}</td><td>${c}</td></tr>`,
  )
  .join("\n");

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>丝带交叉与钉子 · 交叉 (1.9408, 2.4685) vs 最高处 (2.0408, 3.3854)</title>
<style>
  :root { --ink:#111827; --muted:#5b6472; --line:#d8dde3; --pin:#b3261e; --apex:#0b6b3a; }
  * { box-sizing: border-box; }
  body { margin:0; background:#f4f6f9; color:var(--ink);
    font-family:'PingFang SC','Hiragino Sans GB','Microsoft YaHei','Noto Sans CJK SC',system-ui,-apple-system,'Segoe UI',sans-serif;
    line-height:1.7; }
  .wrap { max-width:1180px; margin:0 auto; padding:28px 20px 56px; }
  header h1 { font-size:27px; margin:0 0 6px; }
  header p { margin:0; color:var(--muted); font-size:15px; }
  .figure-card { background:#fff; border:1px solid var(--line); border-radius:18px; padding:12px; margin:22px 0;
    box-shadow:0 8px 30px rgba(17,24,39,.06); overflow:auto; }
  .figure-card svg { display:block; width:100%; height:auto; min-width:760px; }
  .grid2 { display:grid; grid-template-columns:repeat(auto-fit,minmax(340px,1fr)); gap:18px; }
  .card { background:#fff; border:1px solid var(--line); border-radius:16px; padding:20px 22px; }
  .card h2 { font-size:18px; margin:0 0 12px; }
  table { border-collapse:collapse; width:100%; font-size:14px; }
  th,td { border-bottom:1px solid #eef1f5; padding:8px; text-align:left; vertical-align:top; }
  th { color:var(--muted); font-weight:600; font-size:13px; }
  td.num { font-variant-numeric:tabular-nums; white-space:nowrap; }
  ul { margin:8px 0; padding-left:1.3em; }
  li { margin:7px 0; }
  .tag { display:inline-block; font-size:12.5px; font-weight:700; border-radius:999px; padding:1px 10px; margin-right:6px; }
  .tag.ring { background:#fff; color:#111827; border:2.5px solid #111827; }
  .tag.dot { background:var(--pin); color:#fff; }
  .tag.apex { background:#fff; color:var(--apex); border:2.5px solid var(--apex); }
  code { background:#eef1f5; padding:1px 6px; border-radius:6px; font-size:13px; }
  footer { color:var(--muted); font-size:13px; margin-top:24px; }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <h1>丝带交叉一次，钉子钉在交叉上 —— 不是最高处</h1>
    <p>丝带按四个点拉弯：起点 <b>(0,0)</b> → 拉点 <b>(5,5)</b> → 拉点 <b>(-1,4)</b> → 终点 <b>(4,0)</b>。
    带子是一条自己叠上的三次贝塞尔弯线，相邻两点之间不走直边。</p>
  </header>

  <section class="figure-card" aria-label="丝带交叉与钉子示意图">
${svg}
  </section>

  <div class="grid2">
    <section class="card">
      <h2>单子（场记）三行</h2>
      <table>
        <thead><tr><th>项目</th><th>坐标</th><th>说明</th></tr></thead>
        <tbody>
${rows}
        </tbody>
      </table>
      <p style="margin:14px 0 0;color:var(--muted);font-size:13.5px">
        交叉只有一个点，不写成两个钉子；最高处与两个端点都不钉。
      </p>
    </section>

    <section class="card">
      <h2>图面约定</h2>
      <ul>
        <li><span class="tag ring">空心圈</span>四个拉弯点坐标不换：(0,0)、(5,5)、(-1,4)、(4,0)。其中 (5,5) 与 (-1,4) 是拉点，人站在拉点上够不着交叉，也都不落在带子上。</li>
        <li><span class="tag dot">实心点</span>带子唯一的一处交叉 <b>(1.9408, 2.4685)</b>，钉子就钉在这里。交叉在两个拉点围出来的范围里面，离地面还有一截。</li>
        <li><span class="tag apex">小圆</span>最高处 <b>(2.0408, 3.3854)</b>，比实心点更高、更靠右（高 0.9168、右 0.1000），单独悬在钉子上方，不挨着钉子。</li>
        <li>实心点处带子叠成两股：一股还在往上走，一股已经往地面收；两股分开的空档就在钉子周围。</li>
        <li>夜场从左侧看：带子离开 (0,0) 后先被 (5,5) 拉高，再被 (-1,4) 拉向左边，然后收到 (4,0)；交叉发生在升高和收回这两股叠在一起的地方。</li>
        <li>右边的端点 (4,0) 离交叉点横向 2.0592，左边的端点 (0,0) 离交叉点横向 1.9408；两端都在地面上。</li>
        <li>按步数撒在丝带上的旧点、别的直线相交与多边形面积都保持不动；四个拉弯的点不换。</li>
      </ul>
    </section>
  </div>

  <footer>
    生成物：<code>scene/ribbon-pin-scene.svg</code>（独立矢量图）、<code>scene/ribbon-pin-scene.png</code>（位图）、
    <code>scene/ribbon-pin-log.txt</code>（三行场记）、<code>scene/ribbon-pin-data.json</code>（核对清单）。
    重新生成：<code>node scene/ribbon-pin-scene.mjs &amp;&amp; node scene/render-png.mjs</code>；
    测试：<code>npm test -- LoopPinScene</code>。
  </footer>
</div>
</body>
</html>
`;

writeFileSync(join(ROOT, "index.html"), html, "utf8");

/* ------------------------------------------------------------------ */
/* Console report                                                      */
/* ------------------------------------------------------------------ */

console.log("=== loop-pin-lab scene verification ===");
console.log(shotLog.trimEnd());
console.log("");
for (const c of checks)
  console.log(
    `${c.ok ? "PASS" : "FAIL"}  ${c.name}${c.ok ? "" : `  -> ${JSON.stringify(c.detail)}`}`,
  );
console.log("");
console.log(
  `crossing exact = (${crossPoint[0].toFixed(12)}, ${crossPoint[1].toFixed(12)})`,
);
console.log(
  `highest  exact = (${highPoint[0].toFixed(12)}, ${highPoint[1].toFixed(12)})`,
);
console.log(
  `drop  = dx ${(highPoint[0] - crossPoint[0]).toFixed(6)}, dy ${(highPoint[1] - crossPoint[1]).toFixed(6)}`,
);
console.log(`outputs written to ${HERE} and ${join(ROOT, "index.html")}`);
if (!allOk) {
  console.error("Scene verification failed.");
  process.exit(1);
}
console.log("All checks passed.");
