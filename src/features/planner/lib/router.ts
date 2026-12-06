import type { Plan, Q3, ScenarioDef } from '../model/types';
import { evaluatePose, clamp, lerp } from './field';
import { buildPlan, lerpQ } from './path';

interface AStarOptions {
  n?: number;
  preferMain?: boolean;
  avoidAlt?: boolean;
}

/** 安全视线判定：一段 q 直线上不得出现撕裂，且风险/旁支受控 */
function segmentClear(
  scenario: ScenarioDef,
  a: Q3,
  b: Q3,
  kappa: number,
  opts: Required<Pick<AStarOptions, 'preferMain' | 'avoidAlt'>>,
): boolean {
  const steps = 28;
  for (let i = 1; i < steps; i++) {
    const q = lerpQ(a, b, i / steps);
    const e = evaluatePose(scenario, q, kappa);
    if (e.tear) return false;
    if (e.risk > 0.95) return false;
    if (opts.avoidAlt && e.inAlt && e.topology === 'joined') return false;
  }
  return true;
}

/**
 * 三维构型网格 A*（26 邻域）。
 * 代价 = 步长 + 场风险惩罚 + 旁支惩罚；断裂格可通行但代价很高，
 * 因此只有在不存在保连走廊时才会把“无膜段”纳入路径。
 */
export function planRouteQS(
  scenario: ScenarioDef,
  start: Q3,
  goal: Q3,
  kappa: number,
  opts: AStarOptions = {},
): Q3[] | null {
  const N = opts.n ?? 22;
  const preferMain = opts.preferMain ?? true;
  const avoidAlt = opts.avoidAlt ?? true;
  const W = N + 1;
  const key = (i: number, j: number, k: number) => i * W * W + j * W + k;
  const fromKey = (k: number): [number, number, number] => [
    Math.floor(k / (W * W)),
    Math.floor(k / W) % W,
    k % W,
  ];
  const toQ = (i: number, j: number, k: number): Q3 => [i / N, j / N, k / N];

  const si = [Math.round(clamp(start[0], 0, 1) * N), Math.round(clamp(start[1], 0, 1) * N), Math.round(clamp(start[2], 0, 1) * N)];
  const gi = [Math.round(clamp(goal[0], 0, 1) * N), Math.round(clamp(goal[1], 0, 1) * N), Math.round(clamp(goal[2], 0, 1) * N)];
  const sKey = key(si[0], si[1], si[2]);
  const gKey = key(gi[0], gi[1], gi[2]);

  const gScore = new Map<number, number>([[sKey, 0]]);
  const came = new Map<number, number>();
  const fScore = new Map<number, number>([[sKey, qDist(toQ(si[0], si[1], si[2]), goal) * 0.9]]);
  const open = new Set<number>([sKey]);

  const dirs: Array<[number, number, number]> = [];
  for (let di = -1; di <= 1; di++)
    for (let dj = -1; dj <= 1; dj++)
      for (let dk = -1; dk <= 1; dk++) if (di || dj || dk) dirs.push([di, dj, dk]);

  let guard = 0;
  let found = false;
  while (open.size > 0 && guard++ < 300000) {
    let current = -1;
    let bestF = Infinity;
    for (const k of open) {
      const f = fScore.get(k) ?? Infinity;
      if (f < bestF) {
        bestF = f;
        current = k;
      }
    }
    if (current === gKey) {
      found = true;
      break;
    }
    open.delete(current);
    const [ci, cj, ck] = fromKey(current);
    for (const [di, dj, dk] of dirs) {
      const ni = ci + di;
      const nj = cj + dj;
      const nk = ck + dk;
      if (ni < 0 || nj < 0 || nk < 0 || ni > N || nj > N || nk > N) continue;
      const nk2 = key(ni, nj, nk);
      const q = toQ(ni, nj, nk);
      const e = evaluatePose(scenario, q, kappa);
      if (e.tear) continue; // 旧膜撕裂 = 硬禁
      const stepLen = Math.hypot(di, dj, dk) / N;
      const riskCost = e.topology === 'joined' ? e.risk * e.risk * 1.15 : 3.4 + e.risk;
      const branchPen = preferMain && e.branch === 'alt' ? 2.4 : preferMain && e.branch === 'bistable' ? 1.2 : 0;
      const tentative = (gScore.get(current) ?? Infinity) + stepLen * (1 + riskCost * 2.1 + branchPen);
      if (tentative < (gScore.get(nk2) ?? Infinity)) {
        came.set(nk2, current);
        gScore.set(nk2, tentative);
        fScore.set(nk2, tentative + qDist(q, goal) * 0.9);
        open.add(nk2);
      }
    }
  }

  if (!found) return null;
  const keys: number[] = [gKey];
  let cur = gKey;
  while (came.has(cur)) {
    cur = came.get(cur)!;
    keys.push(cur);
  }
  keys.reverse();
  const gridQS = keys.map((k) => {
    const [i, j, c] = fromKey(k);
    return toQ(i, j, c);
  });

  // 安全贪心捷径（不穿越高风险/旁支/撕裂）
  const smooth: Q3[] = [gridQS[0]];
  let i = 0;
  while (i < gridQS.length - 1) {
    let j = gridQS.length - 1;
    for (; j > i + 1; j--) {
      if (segmentClear(scenario, gridQS[i], gridQS[j], kappa, { preferMain, avoidAlt })) break;
    }
    smooth.push(gridQS[j]);
    i = j;
  }

  // 密化后按弧长均匀重采样，保证尾段在时间线上有足够分辨率
  const dense: Q3[] = [];
  for (let s = 0; s < smooth.length - 1; s++) {
    const steps = 30;
    for (let t = 0; t <= steps; t++) {
      if (s > 0 && t === 0) continue;
      dense.push(lerpQ(smooth[s], smooth[s + 1], t / steps));
    }
  }
  return resampleArc(dense, 220);
}

function qDist(a: Q3, b: Q3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** 按弧长把折线均匀重采样为 count 个点，保证播放节奏与时间线条带密度一致 */
function resampleArc(qs: Q3[], count: number): Q3[] {
  if (qs.length < 2) return qs;
  const segLen: number[] = [];
  let total = 0;
  for (let i = 1; i < qs.length; i++) {
    const l = qDist(qs[i - 1], qs[i]);
    segLen.push(l);
    total += l;
  }
  if (total < 1e-9) return qs;
  const out: Q3[] = [qs[0]];
  let seg = 0;
  let segStart = 0;
  for (let k = 1; k < count - 1; k++) {
    const target = (k / (count - 1)) * total;
    while (seg < segLen.length - 1 && segStart + segLen[seg] < target) {
      segStart += segLen[seg];
      seg++;
    }
    const l = segLen[seg] || 1;
    const t = Math.max(0, Math.min(1, (target - segStart) / l));
    out.push(lerpQ(qs[seg], qs[seg + 1], t));
  }
  out.push(qs[qs.length - 1]);
  return out;
}

/** 生成一条智能绕行方案（移动前） */
export function buildRoutePlan(scenario: ScenarioDef, kappa: number): Plan | null {
  const qs = planRouteQS(scenario, scenario.start, scenario.goal, kappa, { preferMain: true, avoidAlt: true });
  if (!qs) return null;
  return buildPlan(scenario, qs, { id: 'cand-route', name: '智能绕行（场代价 A*）', kind: 'route', kappa, tone: 'good' });
}

/**
 * 曲率实测后的尾部重规划：从当前真实构型出发到目标，使用更新后的 κ。
 * 已移动支点的位置由 startQ 固定，已发生的断裂历史不在此回滚。
 */
export function buildTailPlan(
  scenario: ScenarioDef,
  startQ: Q3,
  kappaMeas: number,
  cursorIndex: number,
): Plan | null {
  const qs = planRouteQS(scenario, startQ, scenario.goal, kappaMeas, { preferMain: true, avoidAlt: true });
  if (!qs) return null;
  const plan = buildPlan(scenario, qs, {
    id: `tail-${cursorIndex}-${Math.round(kappaMeas * 1000)}`,
    name: `实测 κ=${kappaMeas.toFixed(3)} 后的更新路线`,
    kind: 'route',
    kappa: kappaMeas,
    tone: 'info',
  });
  return plan;
}

export { clamp };
