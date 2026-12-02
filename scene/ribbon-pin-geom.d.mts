// ribbon-pin-geom.d.mts —— ribbon-pin-geom.mjs 的类型声明（该模块零依赖，供 TS/vitest 引用）。
export type Point = [number, number];

export interface RibbonPoints {
  start: Point;
  pullHigh: Point;
  pullLeft: Point;
  end: Point;
}

export interface SpecConstants {
  crossing: Point;
  highest: Point;
  dropY: number;
  dropX: number;
  ends: Point[];
  bendPolygonArea: number;
}

export interface CrossingSolution {
  t1: number;
  t2: number;
  point: Point;
  leg1: Point;
  leg2: Point;
  deriv1: Point;
  deriv2: Point;
}

export interface HighestSolution {
  t: number;
  point: Point;
}

export interface StepPoint {
  k: number;
  t: number;
  point: Point;
}

export interface CheckItem {
  name: string;
  got: number;
  want: number;
  absError: number;
  ok: boolean;
}

export interface RibbonPinManifest {
  model: string;
  points: RibbonPoints;
  steps: number;
  computed: {
    crossing: {
      x: number;
      y: number;
      rounded: [string, string];
      t1: number;
      t2: number;
    };
    highest: {
      x: number;
      y: number;
      rounded: [string, string];
      t: number;
    };
    drop: { dx: number; dy: number };
    ends: { x: number; y: number; onGround: boolean }[];
    stepPoints: StepPoint[];
    bendPolygonArea: number;
  };
  checks: CheckItem[];
}

export const POINTS: RibbonPoints;
export const SPEC: SpecConstants;
export const STEPS: number;

export function bezier(t: number, p?: RibbonPoints): Point;
export function bezierDeriv(t: number, p?: RibbonPoints): Point;
export function xPoly(t: number): number;
export function yPoly(t: number): number;
export function solveCrossing(p?: RibbonPoints): CrossingSolution | null;
export function solveHighest(p?: RibbonPoints): HighestSolution | null;
export function stepPoints(steps?: number, p?: RibbonPoints): StepPoint[];
export function bendPolygonArea(): number;
export function windingInside(poly: Point[], x: number, y: number): number;
export function fmt4(v: number): string;
export function ribbonPathData(p?: RibbonPoints): string;
export function renderSvg(): string;
export function buildManifest(): RibbonPinManifest;
