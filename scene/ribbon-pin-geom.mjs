// ribbon-pin-geom.mjs — 丝带交叉与钉子的单一事实来源（geometry + SVG figure）。
// 零依赖（类型见 ribbon-pin-geom.d.mts），可直接被 Node 与 vitest 引用。
//
// 丝带是一条三次贝塞尔弯线，四个点按叙述顺序即贝塞尔的四个控制点：
//   P0 起点 (0, 0)   —— 落在地面上
//   P1 拉点 (5, 5)   —— 控制柄，先被它拉高
//   P2 拉点 (-1, 4)  —— 控制柄，再被它拉向左边
//   P3 终点 (4, 0)   —— 落在地面上
//
// 带子自己叠上一次：交叉点（钉子）在 (1.9408, 2.4685)，
// 最高处在 (2.0408, 3.3854)，比交叉点更高、更靠右，但不钉。
// 所有给出的四位小数常数都由曲线自身解析求得，与题面误差远小于 0.001。

export const POINTS = {
  start: [0, 0],
  pullHigh: [5, 5],
  pullLeft: [-1, 4],
  end: [4, 0],
};

/** 题面给定、要求对得上的四位小数常数。 */
export const SPEC = {
  crossing: [1.9408, 2.4685],
  highest: [2.0408, 3.3854],
  dropY: 0.9168,
  dropX: 0.1,
  ends: [
    [0, 0],
    [4, 0],
  ],
  bendPolygonArea: 4.5,
};

export const STEPS = 2000;

/** 三次贝塞尔求值（二维），权重与 pts Curve.bezier 相同。 */
export function bezier(t, p = POINTS) {
  const u = 1 - t;
  const [p0, p1, p2, p3] = [p.start, p.pullHigh, p.pullLeft, p.end];
  const w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return [
    w[0] * p0[0] + w[1] * p1[0] + w[2] * p2[0] + w[3] * p3[0],
    w[0] * p0[1] + w[1] * p1[1] + w[2] * p2[1] + w[3] * p3[1],
  ];
}

/** 一阶导数 B'(t)。 */
export function bezierDeriv(t, p = POINTS) {
  const u = 1 - t;
  const [p0, p1, p2, p3] = [p.start, p.pullHigh, p.pullLeft, p.end];
  const a = 3 * u * u;
  const b = 6 * u * t;
  const d = 3 * t * t;
  return [
    a * (p1[0] - p0[0]) + b * (p2[0] - p1[0]) + d * (p3[0] - p2[0]),
    a * (p1[1] - p0[1]) + b * (p2[1] - p1[1]) + d * (p3[1] - p2[1]),
  ];
}

// 展开后的多项式（与 bezier 等价）：
//   x(t) = 15t - 33t² + 22t³
//   y(t) = 15t - 18t² + 3t³
export const xPoly = (t) => 15 * t - 33 * t * t + 22 * t * t * t;
export const yPoly = (t) => 15 * t - 18 * t * t + 3 * t * t * t;

/**
 * 解析求唯一自交点的两个参数 t1 < t2（两股穿过同一点）。
 *
 * 记 B(t) = P0 + c t + b t² + a t³，其中
 *   a = P3 - 3P2 + 3P1 - P0,  b = 3(P2 - 2P1 + P0),  c = 3(P1 - P0)
 * 两个不同参数 t、s 落在同一点，等价于 (t - s)[u + (t + s)] = 0（向量式），
 * 其中 u = -cross(a, c) / cross(a, b)。把 s = u - t 代回三次式，得到 t 的
 * 二次方程，两根正是两股各自的参数。
 */
export function solveCrossing(p = POINTS) {
  const [p0, p1, p2, p3] = [p.start, p.pullHigh, p.pullLeft, p.end];
  const a = [
    p3[0] - 3 * p2[0] + 3 * p1[0] - p0[0],
    p3[1] - 3 * p2[1] + 3 * p1[1] - p0[1],
  ];
  const b = [3 * (p2[0] - 2 * p1[0] + p0[0]), 3 * (p2[1] - 2 * p1[1] + p0[1])];
  const c = [3 * (p1[0] - p0[0]), 3 * (p1[1] - p0[1])];
  const cross = (u, v) => u[0] * v[1] - u[1] * v[0];
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1];
  const u = -cross(a, c) / cross(a, b);
  const v = u * u + (dot(a, b) * u + dot(a, c)) / dot(a, a);
  const disc = u * u - 4 * v;
  if (disc <= 0) return null;
  const root = Math.sqrt(disc);
  const t1 = (u - root) / 2;
  const t2 = (u + root) / 2;
  const leg1 = bezier(t1, p);
  const leg2 = bezier(t2, p);
  return {
    t1,
    t2,
    point: [(leg1[0] + leg2[0]) / 2, (leg1[1] + leg2[1]) / 2],
    leg1,
    leg2,
    deriv1: bezierDeriv(t1, p),
    deriv2: bezierDeriv(t2, p),
  };
}

/** 解析求最高点：y'(t) = 0 在 (0,1) 内的根。 */
export function solveHighest(p = POINTS) {
  const [p0, p1, p2, p3] = [p.start, p.pullHigh, p.pullLeft, p.end];
  const a = 3 * (p3[1] - 3 * p2[1] + 3 * p1[1] - p0[1]);
  const b = 6 * (p2[1] - 2 * p1[1] + p0[1]);
  const c = 3 * (p1[1] - p0[1]);
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  const root = Math.sqrt(disc);
  const ts = [(-b - root) / (2 * a), (-b + root) / (2 * a)]
    .filter((t) => t > 0 && t < 1)
    .sort((u, v) => u - v);
  if (ts.length === 0) return null;
  return { t: ts[0], point: bezier(ts[0], p) };
}

/** 沿参数等步长采样的“步数点”（旧点，保持不动）。 */
export function stepPoints(steps = 12, p = POINTS) {
  const out = [];
  for (let k = 1; k < steps; k++)
    out.push({ k, t: k / steps, point: bezier(k / steps, p) });
  return out;
}

/** 四个拉弯点围成的多边形面积（与 Polygon.area 同式）。 */
export function bendPolygonArea() {
  const pts = [POINTS.start, POINTS.pullHigh, POINTS.pullLeft, POINTS.end];
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a / 2);
}

/** 非零环绕规则下点是否在多边形内。 */
export function windingInside(poly, x, y) {
  let w = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const cr = (b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1]);
    if (a[1] <= y && b[1] > y && cr > 0) w++;
    if (a[1] > y && b[1] <= y && cr < 0) w--;
  }
  return w;
}

export const fmt4 = (n) => n.toFixed(4);

/** 生成 data 坐标下的三次贝塞尔 path 片段（M … C …）。 */
export function ribbonPathData(p = POINTS) {
  const f = (q) => `${q[0].toFixed(6)} ${q[1].toFixed(6)}`;
  return `M ${f(p.start)} C ${f(p.pullHigh)} ${f(p.pullLeft)} ${f(p.end)}`;
}

// ---------------------------------------------------------------------------
// SVG 渲染
// ---------------------------------------------------------------------------

const S = 100; // 像素 / 数据单位（横纵同尺度，不变形）
const OX = 280; // 数据 (0,0) 的屏幕 x
const OY = 650; // 数据 (0,0) 的屏幕 y（y 轴向上）
const W = 960;
const H = 820;

const X = (x) => OX + S * x;
const Y = (y) => OY - S * y;

const INK = "#151515";
const MUTED = "#5b6472";
const RULE = "#d8dde3";
const PIN = "#b3261e";
const APEX = "#0b6b3a";
const FONT =
  "'PingFang SC','Hiragino Sans GB','Microsoft YaHei','Noto Sans CJK SC','Noto Sans SC','Source Han Sans SC',system-ui,-apple-system,'DejaVu Sans',sans-serif";

function esc(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function text(x, y, str, opts = {}) {
  const {
    size = 13,
    fill = "#1f2937",
    anchor = "start",
    weight = 400,
    halo = true,
    italic = false,
  } = opts;
  const haloAttr = halo
    ? ` paint-order="stroke" stroke="#ffffff" stroke-width="4" stroke-linejoin="round"`
    : "";
  return `  <text x="${x.toFixed(2)}" y="${y.toFixed(2)}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}"${italic ? ' font-style="italic"' : ""}${haloAttr}>${esc(str)}</text>`;
}

const circle = (cx, cy, r, attrs) =>
  `  <circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${r}" ${attrs}/>`;

const line = (x1, y1, x2, y2, attrs) =>
  `  <line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" ${attrs}/>`;

/** 生成完整独立 SVG 字符串。 */
export function renderSvg() {
  const cross = solveCrossing();
  const high = solveHighest();
  const P = [POINTS.start, POINTS.pullHigh, POINTS.pullLeft, POINTS.end].map(
    ([bx, by]) => [X(bx), Y(by)],
  );
  const crossPx = [X(cross.point[0]), Y(cross.point[1])];
  const highPx = [X(high.point[0]), Y(high.point[1])];

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img"`,
    `     aria-label="One ribbon crosses itself once at 1.9408, 2.4685 where the nail sits; its highest point 2.0408, 3.3854 is above and right of the nail">`,
    `  <title>loop-pin-lab — ribbon self-crossing (nail) and highest point</title>`,
    `  <desc>One cubic Bezier through (0,0), (5,5), (-1,4), (4,0). It crosses itself at (1.9408, 2.4685), where the single nail sits. The highest point (2.0408, 3.3854) is 0.9168 above the nail and is not nailed.</desc>`,
    `  <rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>`,
    ``,
    `  <!-- title -->`,
    text(W / 2, 42, "丝带只交叉一次，钉子钉在交叉上", {
      size: 24,
      weight: 700,
      anchor: "middle",
      fill: INK,
      halo: false,
    }),
    text(
      W / 2,
      68,
      "四个拉弯点 (0,0) (5,5) (-1,4) (4,0) 拉出的三次贝塞尔 —— 交叉在拱顶下方",
      { size: 14, anchor: "middle", fill: MUTED, halo: false },
    ),
    ``,
    `  <!-- ground at y=0: only the two ribbon ends rest on it -->`,
    line(X(-0.75), Y(0), X(4.75), Y(0), `stroke="${MUTED}" stroke-width="2.5"`),
    text(X(-0.72), Y(0) + 26, "地面", {
      size: 12,
      fill: MUTED,
      italic: true,
    }),
    ``,
    `  <!-- the ribbon: one continuous cubic Bezier; it overlaps itself once -->`,
    `  <path d="M ${P[0][0].toFixed(2)} ${P[0][1].toFixed(2)}`,
    `           C ${P[1][0].toFixed(2)} ${P[1][1].toFixed(2)},`,
    `             ${P[2][0].toFixed(2)} ${P[2][1].toFixed(2)},`,
    `             ${P[3][0].toFixed(2)} ${P[3][1].toFixed(2)}"`,
    `        fill="none" stroke="${INK}" stroke-width="4.5"`,
    `        stroke-linecap="round" stroke-linejoin="round"/>`,
    ``,
    `  <!-- hollow rings: the four pull-bend points (coordinates unchanged) -->`,
    ...P.map(([px, py]) =>
      circle(px, py, 9, `fill="#ffffff" stroke="${INK}" stroke-width="2.4"`),
    ),
    ``,
    `  <!-- solid dot: the single self-crossing; the nail is driven here -->`,
    circle(
      crossPx[0],
      crossPx[1],
      7.5,
      `fill="${PIN}" stroke="#ffffff" stroke-width="2"`,
    ),
    circle(crossPx[0], crossPx[1], 2.2, `fill="#ffffff"`),
    ``,
    `  <!-- small ring: the highest point, above and right of the nail, not nailed -->`,
    circle(
      highPx[0],
      highPx[1],
      6.5,
      `fill="#ffffff" stroke="${APEX}" stroke-width="2.6"`,
    ),
    circle(highPx[0], highPx[1], 1.8, `fill="${APEX}"`),
    ``,
    `  <!-- leader lines and 4-decimal labels (kept clear of the strands near the nail) -->`,
    line(
      crossPx[0] + 8,
      crossPx[1] + 5,
      520,
      434,
      `stroke="${MUTED}" stroke-width="1"`,
    ),
    text(
      526,
      438,
      `交叉点＝钉子 (${fmt4(cross.point[0])}, ${fmt4(cross.point[1])})`,
      { size: 14, weight: 700, fill: PIN },
    ),
    line(
      highPx[0] + 6,
      highPx[1] - 5,
      516,
      280,
      `stroke="${MUTED}" stroke-width="1"`,
    ),
    text(522, 276, `最高处 (${fmt4(high.point[0])}, ${fmt4(high.point[1])})`, {
      size: 14,
      weight: 700,
      fill: APEX,
    }),
    text(522, 296, "比钉子高 0.9168 —— 不钉", {
      size: 12,
      fill: MUTED,
    }),
    text(P[0][0] - 18, P[0][1] - 8, "起点 (0, 0)", {
      size: 13,
      weight: 600,
      anchor: "end",
      fill: "#1f2937",
    }),
    text(P[3][0] + 18, P[3][1] - 8, "终点 (4, 0)", {
      size: 13,
      weight: 600,
      fill: "#1f2937",
    }),
    text(P[1][0] - 16, P[1][1] - 8, "拉点 (5, 5)", {
      size: 13,
      weight: 600,
      anchor: "end",
      fill: "#1f2937",
    }),
    text(P[2][0] + 16, P[2][1] - 6, "拉点 (-1, 4)", {
      size: 13,
      weight: 600,
      fill: "#1f2937",
    }),
    ``,
    `  <!-- legend -->`,
    `  <rect x="30" y="700" width="${W - 60}" height="92" rx="12" fill="#fbfcfe" stroke="${RULE}" stroke-width="1.4"/>`,
    circle(58, 728, 7, `fill="#ffffff" stroke="${INK}" stroke-width="2.2"`),
    text(74, 733, "拉弯点（空心圈，坐标不换）", {
      size: 12.5,
      fill: "#1f2937",
    }),
    circle(58, 758, 6.5, `fill="${PIN}" stroke="#ffffff" stroke-width="1.6"`),
    text(74, 763, "钉子：唯一的自交点（实心）", {
      size: 12.5,
      fill: "#1f2937",
    }),
    circle(330, 728, 6.5, `fill="#ffffff" stroke="${APEX}" stroke-width="2.2"`),
    text(346, 733, "最高处（小圆，在右上方）", {
      size: 12.5,
      fill: "#1f2937",
    }),
    line(
      330,
      758,
      370,
      758,
      `stroke="${INK}" stroke-width="4.5" stroke-linecap="round"`,
    ),
    text(380, 763, "丝带：一条自己叠上一次的弯线", {
      size: 12.5,
      fill: "#1f2937",
    }),
    text(W - 46, 733, "钉子 ≠ 最高处", {
      size: 13,
      weight: 700,
      anchor: "end",
      fill: PIN,
      halo: false,
    }),
    text(
      W - 46,
      763,
      `落差 dx ${fmt4(high.point[0] - cross.point[0])}，dy ${fmt4(high.point[1] - cross.point[1])}`,
      { size: 12, anchor: "end", fill: MUTED, halo: false },
    ),
    `</svg>`,
    ``,
  ].join("\n");
}

/** 汇总为可序列化的数据清单（供测试 / 外部核对）。 */
export function buildManifest() {
  const cross = solveCrossing();
  const high = solveHighest();
  const e = (name, got, want) => ({
    name,
    got,
    want,
    absError: Math.abs(got - want),
    ok: Math.abs(got - want) < 1e-3,
  });
  return {
    model: "cubic-bezier",
    points: POINTS,
    steps: STEPS,
    computed: {
      crossing: {
        x: cross.point[0],
        y: cross.point[1],
        rounded: [fmt4(cross.point[0]), fmt4(cross.point[1])],
        t1: cross.t1,
        t2: cross.t2,
      },
      highest: {
        x: high.point[0],
        y: high.point[1],
        rounded: [fmt4(high.point[0]), fmt4(high.point[1])],
        t: high.t,
      },
      drop: {
        dx: high.point[0] - cross.point[0],
        dy: high.point[1] - cross.point[1],
      },
      ends: [
        { x: POINTS.start[0], y: POINTS.start[1], onGround: true },
        { x: POINTS.end[0], y: POINTS.end[1], onGround: true },
      ],
      stepPoints: stepPoints(12),
      bendPolygonArea: bendPolygonArea(),
    },
    checks: [
      e("交叉点 x", cross.point[0], SPEC.crossing[0]),
      e("交叉点 y", cross.point[1], SPEC.crossing[1]),
      e("最高处 x", high.point[0], SPEC.highest[0]),
      e("最高处 y", high.point[1], SPEC.highest[1]),
      e("最高处比交叉点高", high.point[1] - cross.point[1], SPEC.dropY),
    ],
  };
}
