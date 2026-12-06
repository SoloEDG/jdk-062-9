import type {
  Plan,
  PlanEvent,
  PlanMetrics,
  PlanSample,
  Q3,
  ScenarioDef,
  Vec2,
  LinkId,
  EventKind,
} from '../model/types';
import { evaluatePose, linkSignature, presentLinks, clamp, lerp, dist2 } from './field';
import { orderName } from '../model/scenario';

let eventUid = 0;
const nextUid = () => `ev-${Date.now().toString(36)}-${eventUid++}`;

export function lerpQ(a: Q3, b: Q3, t: number): Q3 {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

export function qLength(a: Q3, b: Q3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** 直线（三点同步）候选轨迹 */
export function straightPathQS(scenario: ScenarioDef, segments = 360): Q3[] {
  const out: Q3[] = [];
  for (let i = 0; i <= segments; i++) out.push(lerpQ(scenario.start, scenario.goal, i / segments));
  return out;
}

/** 按移动顺序生成轴对齐连续路径：每条腿只动一个支点 */
export function orderPathQS(scenario: ScenarioDef, order: number[], perLeg = 120): Q3[] {
  const q: Q3 = [...scenario.start] as Q3;
  const out: Q3[] = [[...q] as Q3];
  for (const axis of order) {
    const from = q[axis];
    const to = scenario.goal[axis];
    for (let i = 1; i <= perLeg; i++) {
      q[axis] = lerp(from, to, i / perLeg);
      out.push([...q] as Q3);
    }
  }
  return out;
}

function buildSamples(scenario: ScenarioDef, qs: Q3[], kappa: number): PlanSample[] {
  const samples: PlanSample[] = [];
  let acc = 0;
  for (let i = 0; i < qs.length; i++) {
    if (i > 0) acc += qLength(qs[i - 1], qs[i]);
    samples.push({ q: qs[i], eval: evaluatePose(scenario, qs[i], kappa), s: acc, t: 0 });
  }
  const total = acc || 1;
  for (const s of samples) s.t = s.s / total;
  return samples;
}

/** 沿相邻样本的 q 段二分，精修颈部/撕裂/分支边界的发生位置 */
function refineBoundary(
  scenario: ScenarioDef,
  qa: Q3,
  qb: Q3,
  kappa: number,
  probe: (e: ReturnType<typeof evaluatePose>) => number,
  wantSign: 1 | -1,
): { q: Q3; value: number } {
  let lo = 0;
  let hi = 1;
  let va = probe(evaluatePose(scenario, qa, kappa));
  for (let k = 0; k < 24; k++) {
    const mid = (lo + hi) / 2;
    const qm = lerpQ(qa, qb, mid);
    const vm = probe(evaluatePose(scenario, qm, kappa));
    // 目标：找到 probe 值穿越 0 的位置；用与 a 同侧收敛
    if ((vm >= 0 ? 1 : -1) === (va >= 0 ? 1 : -1)) {
      lo = mid;
      va = vm;
    } else {
      hi = mid;
    }
  }
  const t = (lo + hi) / 2;
  void wantSign;
  return { q: lerpQ(qa, qb, t), value: probe(evaluatePose(scenario, lerpQ(qa, qb, t), kappa)) };
}

function worldMarker(e: ReturnType<typeof evaluatePose>, kind: EventKind): Vec2 {
  if ((kind === 'rupture' || kind === 'rejoin') && e.gapZone) return { x: e.gapZone.x, y: e.gapZone.y };
  return { x: e.p[1].x, y: e.p[1].y };
}

function detectEvents(
  scenario: ScenarioDef,
  samples: PlanSample[],
  kappa: number,
): PlanEvent[] {
  const events: PlanEvent[] = [];
  let prev = samples[0].eval;
  let prevSig = linkSignature(prev);
  let prevInAlt = prev.inAlt;

  for (let i = 1; i < samples.length; i++) {
    const cur = samples[i].eval;
    const curSig = linkSignature(cur);
    const qa = samples[i - 1].q;
    const qb = samples[i].q;

    if (curSig !== prevSig) {
      const neckBefore = prev.links.neck;
      const neckAfter = cur.links.neck;
      const tearBefore = prev.tear;
      const tearAfter = cur.tear;
      let kind: EventKind;
      let detail: string;
      let refinedQ = qb;
      let markerEval = cur;

      if (neckBefore && !neckAfter) {
        kind = 'rupture';
        const r = refineBoundary(scenario, qa, qb, kappa, (e) => e.margin, 1);
        refinedQ = r.q;
        markerEval = evaluatePose(scenario, refinedQ, kappa);
        detail = `颈部在第 ${i} 段附近越过临界间距 d=${markerEval.d.toFixed(2)} ≥ dc=${markerEval.dc.toFixed(2)}，融合连接断开`;
      } else if (!neckBefore && neckAfter) {
        kind = 'rejoin';
        const r = refineBoundary(scenario, qa, qb, kappa, (e) => e.margin, -1);
        refinedQ = r.q;
        markerEval = evaluatePose(scenario, refinedQ, kappa);
        detail = `两膜在新姿态重新接近，颈部恢复融合（d=${markerEval.d.toFixed(2)} < dc=${markerEval.dc.toFixed(2)}）`;
      } else if (tearAfter && !tearBefore) {
        kind = 'tear';
        const which = tearAfter;
        const r = refineBoundary(
          scenario,
          qa,
          qb,
          kappa,
          (e) => (which === 'A' ? e.edgeA - scenario.tearA : e.edgeB - scenario.tearB),
          1,
        );
        refinedQ = r.q;
        markerEval = evaluatePose(scenario, refinedQ, kappa);
        detail = `${which === 'A' ? '左' : '右'}膜边张超过阈值 ${scenario.tearA.toFixed(2)}，旧膜片发生撕裂`;
      } else if (tearBefore && !tearAfter) {
        kind = 'tearRepair';
        detail = '膜片边张回到阈值内，牵拉解除（已撕裂的连接仍记为历史事件）';
      } else {
        kind = 'rupture';
        detail = '连接集合发生变化';
      }

      events.push({
        uid: nextUid(),
        kind,
        index: i,
        fracIndex: i - 1 + (refinedQ === qb ? 1 : 0.5),
        q: refinedQ,
        world: worldMarker(markerEval, kind),
        detail,
        linksBefore: presentLinks(prev),
        linksAfter: presentLinks(cur),
        kappa,
      });
    }

    // 旁支稳定区穿越（即使拓扑不变也要显式标出；进入主支是预期结果，不发警告事件）
    if (cur.inAlt !== prevInAlt) {
      const entering = cur.inAlt;
      events.push({
        uid: nextUid(),
        kind: entering ? 'branchEnter' : 'branchLeave',
        index: i,
        fracIndex: i,
        q: qb,
        world: { x: cur.p[1].x, y: cur.p[1].y },
        detail: entering
          ? `轨迹进入「${scenario.zones[1].name}」稳定区，朴素求解可能被另一支稳定解捕获`
          : `轨迹离开「${scenario.zones[1].name}」区域`,
        linksBefore: presentLinks(prev),
        linksAfter: presentLinks(cur),
        kappa,
      });
    }

    prev = cur;
    prevSig = curSig;
    prevInAlt = cur.inAlt;
  }
  return events.sort((a, b) => a.fracIndex - b.fracIndex);
}

export function computeMetrics(
  scenario: ScenarioDef,
  samples: PlanSample[],
  events: PlanEvent[],
  _order?: number[],
): PlanMetrics {
  const n = samples.length || 1;
  let allowed = 0;
  let joined = 0;
  let riskSum = 0;
  let maxRisk = 0;
  let alt = 0;
  let main = 0;
  let tearSamples = 0;
  let gapTrace = 0;
  let worldTravel = 0;
  for (let i = 0; i < samples.length; i++) {
    const e = samples[i].eval;
    if (e.links.neck && !e.tear) allowed++;
    if (e.topology === 'joined') joined++;
    riskSum += e.risk;
    maxRisk = Math.max(maxRisk, e.risk);
    if (e.inAlt) alt++;
    if (e.inMain) main++;
    if (e.tear) tearSamples++;
    if (i > 0 && e.gapZone && samples[i - 1].eval.gapZone) {
      gapTrace += dist2(e.gapZone!, samples[i - 1].eval.gapZone!);
    }
  }
  // 每个支点沿自身导轨的世界路程（按 q 差 × 导轨长度）
  for (let axis = 0; axis < 3; axis++) {
    const r = scenario.rails[axis];
    const railLen = dist2(r.a, r.b);
    for (let i = 1; i < samples.length; i++) {
      worldTravel += Math.abs(samples[i].q[axis] - samples[i - 1].q[axis]) * railLen;
    }
  }
  const qLenTotal = samples.reduce((sum, s, i) => (i === 0 ? 0 : sum + qLength(samples[i - 1].q, s.q)), 0);
  const ruptures = events.filter((e) => e.kind === 'rupture').length;
  const rejoins = events.filter((e) => e.kind === 'rejoin').length;
  const branchCross = events.some((e) => e.kind === 'branchEnter');

  const allowedFrac = allowed / n;
  // 评分：允许区域占比为主，惩罚断裂/风险/旁支穿越
  let score = allowedFrac * 100;
  score -= ruptures * 14;
  score -= tearSamples * 0.6;
  score -= (riskSum / n) * 8;
  score -= branchCross ? 10 : 0;
  score -= gapTrace * 3;
  score = clamp(score, 0, 100);

  let verdict: string;
  const hasTear = tearSamples > 0;
  const requiresBreak = ruptures > 0;
  if (hasTear) verdict = '含旧膜撕裂风险，不建议';
  else if (!requiresBreak && !branchCross) verdict = '全程保持连接 · 推荐';
  else if (!requiresBreak && branchCross) verdict = '拓扑不断但穿越旁支稳定区';
  else if (requiresBreak && gapTrace < 0.35) verdict = '中途短暂断颈，可接受';
  else verdict = '必须断后重组，含明确无膜段';

  return {
    samples: samples.length,
    allowedFrac,
    joinedFrac: joined / n,
    breakFrac: 1 - joined / n,
    ruptureCount: ruptures,
    rejoinCount: rejoins,
    tearSamples,
    riskAvg: riskSum / n,
    maxRisk,
    gapTraceLength: gapTrace,
    altSteps: alt,
    mainSteps: main,
    qLength: qLenTotal,
    worldTravel,
    score: Math.round(score * 10) / 10,
    verdict,
    requiresBreak,
    branchCross,
  };
}

export interface BuildPlanOptions {
  id: string;
  name: string;
  kind: Plan['kind'];
  kappa: number;
  order?: number[];
  tone?: Plan['tone'];
}

export function toneForMetrics(m: PlanMetrics): Plan['tone'] {
  if (m.tearSamples > 0) return 'bad';
  if (m.ruptureCount > 0 || m.branchCross) return 'warn';
  if (m.allowedFrac > 0.999) return 'good';
  return 'info';
}

export function buildPlan(scenario: ScenarioDef, qs: Q3[], opts: BuildPlanOptions): Plan {
  const samples = buildSamples(scenario, qs, opts.kappa);
  const events = detectEvents(scenario, samples, opts.kappa);
  const metrics = computeMetrics(scenario, samples, events, opts.order);
  const tone: Plan['tone'] = opts.tone ?? toneForMetrics(metrics);
  return { id: opts.id, name: opts.name, kind: opts.kind, order: opts.order, kappa: opts.kappa, samples, events, metrics, tone };
}

/** 生成全部候选方案：直线 + 六种顺序（均在移动前用预测 κ 规划） */
export function buildCandidatePlans(scenario: ScenarioDef): Plan[] {
  const plans: Plan[] = [];
  plans.push(
    buildPlan(scenario, straightPathQS(scenario), {
      id: 'cand-straight',
      name: '三点直线（最短构型轨迹）',
      kind: 'straight',
      kappa: scenario.kappaPlan,
    }),
  );
  for (const order of PERMUTATION_LIST) {
    plans.push(
      buildPlan(scenario, orderPathQS(scenario, order), {
        id: `cand-order-${order.join('')}`,
        name: `顺序 ${orderName(order)}`,
        kind: 'order',
        order,
        kappa: scenario.kappaPlan,
      }),
    );
  }
  return plans;
}

const PERMUTATION_LIST: number[][] = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
];

export function linksOfEvent(e: PlanEvent): LinkId[] {
  return e.linksAfter;
}
