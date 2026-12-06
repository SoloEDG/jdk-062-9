import type { Plan, PlanEvent, PlanSample, ScenarioDef } from '../model/types';
import { evaluatePose, presentLinks } from './field';
import { computeMetrics, toneForMetrics, qLength } from './path';

/**
 * 把“已播放前缀（旧模型下的真实记录）”与“实测 κ 下重算出的尾段”拼接成新计划。
 * - 前缀样本与事件原样保留：已移动的支点、已发生的断裂都不回滚；
 * - 拼接点的当前姿态用实测 κ 重新评估（测量纠正当下认知）；
 * - 尾段事件下标整体平移到拼接后的坐标系。
 */
export function spliceTail(
  scenario: ScenarioDef,
  prefix: Plan,
  cursor: number,
  tail: Plan,
  kappaFrom: number,
  kappaTo: number,
): Plan {
  const c = Math.max(0, Math.min(cursor, prefix.samples.length - 1));
  const head = prefix.samples.slice(0, c); // 不含拼接点
  const junctionQ = prefix.samples[c].q;
  const junctionEval = evaluatePose(scenario, junctionQ, kappaTo);
  const junction: PlanSample = { q: [...junctionQ] as PlanSample['q'], eval: junctionEval, s: 0, t: 0 };
  const tailRest = tail.samples.slice(1); // tail.samples[0] 与拼接点同 q，用 junction 代替

  const samples: PlanSample[] = [...head, junction, ...tailRest];

  // 重新累计弧长/进度
  let acc = 0;
  for (let i = 0; i < samples.length; i++) {
    if (i > 0) acc += qLength(samples[i - 1].q, samples[i].q);
    samples[i].s = acc;
  }
  const total = acc || 1;
  for (const s of samples) s.t = s.s / total;

  // 旧事件保留到拼接点之前（fracIndex <= c），尾段事件平移 c+1
  const events: PlanEvent[] = prefix.events
    .filter((e) => e.fracIndex <= c + 0.001)
    .map((e) => ({ ...e }));
  for (const e of tail.events) {
    events.push({ ...e, index: e.index + c + 1, fracIndex: e.fracIndex + c + 1 });
  }
  events.push({
    uid: `measure-splice-${c}-${Math.round(kappaTo * 1000)}`,
    kind: 'measure',
    index: c,
    fracIndex: c + 0.5,
    q: [...junctionQ] as PlanEvent['q'],
    world: { x: junctionEval.p[1].x, y: junctionEval.p[1].y },
    detail: `插入实测曲率：κ ${kappaFrom.toFixed(3)} → ${kappaTo.toFixed(3)}，后续路线已按实测场重规划；此前支点位置与断裂记录保留`,
    linksBefore: presentLinks(prefix.samples[c].eval),
    linksAfter: presentLinks(junctionEval),
    kappa: kappaTo,
  });
  events.sort((a, b) => a.fracIndex - b.fracIndex);

  const metrics = computeMetrics(scenario, samples, events);
  return {
    id: `${prefix.id}__splice-${c}-${Math.round(kappaTo * 1000)}`,
    name: `${prefix.name} · 实测更新尾段`,
    kind: 'spliced',
    order: prefix.order,
    kappa: kappaTo,
    samples,
    events,
    metrics,
    splice: { atIndex: c, kappaFrom, kappaTo },
    tone: toneForMetrics(metrics),
  };
}
