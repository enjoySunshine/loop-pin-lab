import { describe, expect, it } from "vitest";
import { Curve, Line, Polygon } from "../Op";
import { Group, Pt } from "../Pt";

/**
 * loop-pin-lab — the stage brief as an executable geometry contract.
 *
 * The brief fixes one continuous ribbon (a single cubic Bezier pulled through
 * exactly four points). The ribbon crosses itself once; that crossing is where
 * the single nail goes. The highest point of the arch is above and right of
 * the nail and is NOT nailed.
 *
 * These checks go through the library's own unchanged operations:
 *   - Curve.bezier: points scattered on the ribbon by step count
 *   - Line.intersectLine2D: self-intersections of the sampled ribbon
 *   - Polygon.area: area of the four bend points as a polygon
 *   - Polygon.hasIntersectPoint: the crossing sits inside the pull-point quad
 *
 * The library source is not modified; only this scene contract is added.
 */

const BEND: Array<[number, number]> = [
  [0, 0],
  [5, 5],
  [-1, 4],
  [4, 0],
];

const STEPS = 2000;
const ROUND4 = (n: number) => n.toFixed(4);

/** Every self-intersection of the sampled ribbon, deduped by position. */
function selfHits(steps = STEPS): Array<[number, number]> {
  const curve = Curve.bezier(Group.fromArray(BEND), steps);
  const hits: Array<[number, number]> = [];
  for (let i = 0; i < curve.length - 1; i++) {
    const a = curve[i];
    const b = curve[i + 1];
    // cheap AABB pre-reject before the exact segment test
    const ax0 = Math.min(a[0], b[0]);
    const ax1 = Math.max(a[0], b[0]);
    const ay0 = Math.min(a[1], b[1]);
    const ay1 = Math.max(a[1], b[1]);
    for (let j = i + 2; j < curve.length - 1; j++) {
      const c = curve[j];
      const d = curve[j + 1];
      const bx0 = Math.min(c[0], d[0]);
      const bx1 = Math.max(c[0], d[0]);
      if (ax1 < bx0 || bx1 < ax0) continue;
      const by0 = Math.min(c[1], d[1]);
      const by1 = Math.max(c[1], d[1]);
      if (ay1 < by0 || by1 < ay0) continue;
      const hit = Line.intersectLine2D([a, b], [c, d]);
      if (!hit) continue;
      const p: [number, number] = [hit.x, hit.y];
      if (hits.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-3))
        continue;
      hits.push(p);
    }
  }
  return hits;
}

/** The highest sampled point of the ribbon. */
function highest(steps = STEPS): [number, number] {
  const curve = Curve.bezier(Group.fromArray(BEND), steps);
  let best = curve[0];
  for (const p of curve) if (p[1] > best[1]) best = p;
  return [best.x, best.y];
}

describe("loop-pin-lab scene", () => {
  it("keeps the four pull-bend points in the fixed order", () => {
    expect(BEND).toEqual([
      [0, 0],
      [5, 5],
      [-1, 4],
      [4, 0],
    ]);
  });

  it("scatters the ribbon by steps; ends rest on the ground", () => {
    const curve = Curve.bezier(Group.fromArray(BEND), STEPS);
    expect(curve).toHaveLength(STEPS + 1);

    const start = curve[0];
    const end = curve[curve.length - 1];
    expect(start.x).toBeCloseTo(0, 9);
    expect(start.y).toBeCloseTo(0, 9);
    expect(end.x).toBeCloseTo(4, 5);
    expect(end.y).toBeCloseTo(0, 9);
  });

  it("crosses itself exactly once, at (1.9408, 2.4685), one point not two", () => {
    const hits = selfHits();
    expect(hits).toHaveLength(1);

    const [x, y] = hits[0];
    expect(ROUND4(x)).toBe("1.9408");
    expect(ROUND4(y)).toBe("2.4685");
    // the logged coordinates may differ from the brief by < 0.001
    expect(Math.abs(x - 1.9408)).toBeLessThan(0.001);
    expect(Math.abs(y - 2.4685)).toBeLessThan(0.001);
    // a single crossing, not two nails
    expect(Math.hypot(x, y)).toBeGreaterThan(0.5);
    expect(Math.hypot(4 - x, -y)).toBeGreaterThan(0.5);
  });

  it("puts the highest point at (2.0408, 3.3854), above and right of the nail", () => {
    const hits = selfHits();
    const [cx, cy] = hits[0];
    const [hx, hy] = highest();

    expect(ROUND4(hx)).toBe("2.0408");
    expect(ROUND4(hy)).toBe("3.3854");
    expect(Math.abs(hx - 2.0408)).toBeLessThan(0.001);
    expect(Math.abs(hy - 3.3854)).toBeLessThan(0.001);

    // higher and slightly further right than the crossing
    expect(hy).toBeGreaterThan(cy);
    expect(hx).toBeGreaterThan(cx);
    // the drop from highest to crossing is 0.9168 vertically
    expect(Math.abs(hy - cy - 0.9168)).toBeLessThan(0.001);
    // the nail is NOT at the highest point
    expect(Math.hypot(hx - cx, hy - cy)).toBeGreaterThan(0.5);
  });

  it("keeps the crossing above ground, inside the pull-point quad, unreachable from the pulls", () => {
    const [cx, cy] = selfHits()[0];
    const quad = Group.fromArray(BEND);
    expect(cy).toBeGreaterThan(0.5);
    expect(Polygon.hasIntersectPoint(quad, new Pt(cx, cy))).toBe(true);
    // neither pull point is within reach of the crossing
    expect(Math.hypot(cx - 5, cy - 5)).toBeGreaterThan(1);
    expect(Math.hypot(cx + 1, cy - 4)).toBeGreaterThan(1);
  });

  it("keeps the right end farther from the pin horizontally than the left end", () => {
    const [cx] = selfHits()[0];
    expect(Math.abs(4 - cx)).toBeGreaterThan(Math.abs(cx));
  });

  it("keeps the bend-point polygon area at 4.5", () => {
    expect(Polygon.area(Group.fromArray(BEND))).toBeCloseTo(4.5, 10);
  });

  it("keeps the ribbon's step points fixed on the curve", () => {
    const controls = Group.fromArray(BEND);
    const sampled = Curve.bezier(controls, 12);
    const steps = Curve.getSteps(12);
    const window = Curve.controlPoints(controls, 0);
    for (let k = 1; k < 12; k++) {
      const p = Curve.bezierStep(steps[k], window);
      expect(p.x).toBeCloseTo(sampled[k].x, 5);
      expect(p.y).toBeCloseTo(sampled[k].y, 5);
    }
  });
});
