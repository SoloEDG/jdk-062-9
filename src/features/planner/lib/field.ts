import type { PoseEval, Q3, ScenarioDef, Vec2, LinkId } from '../model/types';
import { LINK_ORDER } from '../model/types';

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const lerp2 = (a: Vec2, b: Vec2, t: number): Vec2 => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
export const dist2 = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

export function railPoint(scenario: ScenarioDef, railIndex: number, q: number): Vec2 {
  const r = scenario.rails[railIndex];
  return lerp2(r.a, r.b, clamp(q, 0, 1));
}

/**
 * 悬链面颈部方程：R = a·cosh(d/(2a))。
 * 给定边界间距 d 与边界半径 R，返回两个根：
 *  thick —— 粗颈（稳定极小面支）；thin —— 细颈（不稳支）。
 * exists=false 表示 d 超过临界间距（约 1.3254·R），颈部无法维持 → 膜断为两片。
 */
export function catenoidRoots(d: number, R: number): { exists: boolean; thick: number; thin: number } {
  if (d < 1e-7) return { exists: true, thick: R, thin: R };
  const f = (a: number) => a * Math.cosh(d / (2 * a));
  // 扫描找到 f(a) 的极小值括号（临界根位置）
  let bestA = R * 0.5;
  let bestF = f(bestA);
  for (let i = 1; i <= 160; i++) {
    const a = R * (0.06 + 1.25 * (i / 160));
    const v = f(a);
    if (v < bestF) {
      bestF = v;
      bestA = a;
    }
  }
  if (R < bestF - 1e-9) return { exists: false, thick: 0, thin: 0 };
  // 粗根：[bestA, R]（f(R) = R·cosh(d/2R) > R）
  let lo = bestA;
  let hi = R;
  for (let k = 0; k < 60; k++) {
    const m = (lo + hi) / 2;
    if (f(m) > R) hi = m;
    else lo = m;
  }
  const thick = (lo + hi) / 2;
  // 细根：[很小, bestA]
  lo = R * 0.015;
  hi = bestA;
  for (let k = 0; k < 60; k++) {
    const m = (lo + hi) / 2;
    if (f(m) > R) lo = m;
    else hi = m;
  }
  return { exists: true, thick, thin: (lo + hi) / 2 };
}

export function zoneContains(zone: { center: Q3; radii: Q3 }, q: Q3): boolean {
  let s = 0;
  for (let i = 0; i < 3; i++) {
    const u = (q[i] - zone.center[i]) / zone.radii[i];
    s += u * u;
  }
  return s <= 1;
}

export interface CheapClass {
  topo: 'joined' | 'separate';
  branch: PoseEval['branch'];
  tear: boolean;
  margin: number;
}

/** 供允许区域栅格使用的轻量分类（不做根求解） */
export function classifyCheap(scenario: ScenarioDef, q: Q3, kappa: number): CheapClass {
  const p0 = railPoint(scenario, 0, q[0]);
  const p2 = railPoint(scenario, 2, q[2]);
  const p1 = railPoint(scenario, 1, q[1]);
  const d = dist2(p0, p2);
  const R = scenario.rBase + scenario.rK * Math.abs(p1.y - scenario.frame.cy);
  const dc = 1.32539 * R * kappa;
  const tear =
    dist2(p1, p0) > scenario.tearA || dist2(p2, p1) > scenario.tearB;
  const neck = d < dc && !tear;
  const inMain = zoneContains(scenario.zones[0], q);
  const inAlt = zoneContains(scenario.zones[1], q);
  const branch = inMain && inAlt ? 'bistable' : inMain ? 'main' : inAlt ? 'alt' : 'none';
  return { topo: neck ? 'joined' : 'separate', branch, tear, margin: (dc - d) / dc };
}

const LINK_KEYS: LinkId[] = LINK_ORDER;

/** 评估一个构型姿态下的全部几何与连接状态（规划、播放、测量、地图共用） */
export function evaluatePose(scenario: ScenarioDef, q: Q3, kappa: number): PoseEval {
  const p: [Vec2, Vec2, Vec2] = [
    railPoint(scenario, 0, q[0]),
    railPoint(scenario, 1, q[1]),
    railPoint(scenario, 2, q[2]),
  ];
  const edgeA = dist2(p[1], p[0]);
  const edgeB = dist2(p[2], p[1]);
  const d = dist2(p[0], p[2]);
  const R = scenario.rBase + scenario.rK * Math.abs(p[1].y - scenario.frame.cy);
  const rEff = R * kappa;
  const dc = 1.32539 * rEff;
  const roots = catenoidRoots(d, rEff);
  const tearA = edgeA > scenario.tearA;
  const tearB = edgeB > scenario.tearB;
  const neck = d < dc && roots.exists && !tearA && !tearB;

  const links: Record<LinkId, boolean> = {
    frameL: true,
    frameR: true,
    pinA1: !tearA,
    pinA2: !tearA,
    pinB2: !tearB,
    pinB3: !tearB,
    neck,
  };

  const inMain = zoneContains(scenario.zones[0], q);
  const inAlt = zoneContains(scenario.zones[1], q);
  const branch: PoseEval['branch'] = inMain && inAlt ? 'bistable' : inMain ? 'main' : inAlt ? 'alt' : 'none';

  const margin = (dc - d) / dc;
  let risk: number;
  if (neck) risk = clamp(1 - margin / 0.3, 0.05, 1);
  else risk = clamp(1 + ((d - dc) / Math.max(dc, 1e-6)) * 0.55, 1, 1.7);
  if (tearA || tearB) risk += 1.3;

  // 断裂期间“没有膜”的位置：四支点加权中心附近的空区
  const gapCenter: Vec2 = {
    x: (p[0].x + 2 * p[1].x + p[2].x) / 4,
    y: (p[0].y + 2 * p[1].y + p[2].y) / 4,
  };
  const gapZone = neck
    ? null
    : { x: gapCenter.x, y: gapCenter.y, r: clamp(0.18 + 0.42 * Math.max(0, d / dc - 1), 0.18, 0.9) };

  const warnings: string[] = [];
  if (tearA) warnings.push('左膜边张超过断裂阈值，旧膜有撕裂风险');
  if (tearB) warnings.push('右膜边张超过断裂阈值，膜片可能撕裂');
  if (!neck && !tearA && !tearB) warnings.push('颈部越过悬链面临界间距，两膜已分离');
  if (neck && margin < 0.12) warnings.push('颈部接近临界，裕度不足 12%');
  if (branch === 'alt' || branch === 'bistable') warnings.push('位于折颈旁支稳定区，解可能被另一稳定支捕获');

  return {
    q: [...q] as Q3,
    p,
    edgeA,
    edgeB,
    d,
    R,
    rEff,
    dc,
    margin,
    neckA: neck ? roots.thick : 0,
    neckAthin: roots.thin,
    kappa,
    links,
    topology: neck ? 'joined' : 'separate',
    branch,
    inMain,
    inAlt,
    risk,
    tear: tearA ? 'A' : tearB ? 'B' : null,
    gapZone,
    curvature: neck ? 1 / Math.max(roots.thick, 1e-3) : 0,
    warnings,
  };
}

export function presentLinks(e: PoseEval): LinkId[] {
  return LINK_KEYS.filter((k) => e.links[k]);
}

export function linkSignature(e: PoseEval): string {
  return LINK_KEYS.filter((k) => e.links[k]).join('|');
}

/** 圆角矩形框轮廓点（用于地图与 3D 绘制） */
export function roundedRectPoints(frame: ScenarioDef['frame'], segments = 10): Vec2[] {
  const { cx, cy, rx, ry, corner } = frame;
  const c = Math.min(corner, rx, ry);
  const pts: Vec2[] = [];
  const arcs: Array<[number, number, number, number]> = [
    [cx + rx - c, cy + ry - c, 0, Math.PI / 2],
    [cx - rx + c, cy + ry - c, Math.PI / 2, Math.PI],
    [cx - rx + c, cy - ry + c, Math.PI, Math.PI * 1.5],
    [cx + rx - c, cy - ry + c, Math.PI * 1.5, Math.PI * 2],
  ];
  for (const [ax, ay, a0, a1] of arcs) {
    for (let i = 0; i <= segments; i++) {
      const a = lerp(a0, a1, i / segments);
      pts.push({ x: ax + Math.cos(a) * c, y: ay + Math.sin(a) * c });
    }
  }
  return pts;
}
