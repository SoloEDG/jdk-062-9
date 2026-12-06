import type { PlannerApi } from '../model/usePlanner';
import type { Plan, PoseEval } from '../model/types';

function ribbonColor(e: PoseEval): string {
  if (e.tear) return '#d97706';
  if (e.topology === 'separate') return '#9f1239';
  if (e.branch === 'main') return '#0d9488';
  if (e.branch === 'alt') return '#7c3aed';
  if (e.branch === 'bistable') return '#a855f7';
  return '#2dd4bf';
}

function PhaseRibbon({ plan }: { plan: Plan }) {
  const W = 320;
  const H = 16;
  const n = plan.samples.length;
  // 按类别游程压缩
  const runs: Array<{ color: string; i0: number; i1: number }> = [];
  let cur = ribbonColor(plan.samples[0].eval);
  let start = 0;
  for (let i = 1; i < n; i++) {
    const c = ribbonColor(plan.samples[i].eval);
    if (c !== cur) {
      runs.push({ color: cur, i0: start, i1: i - 1 });
      cur = c;
      start = i;
    }
  }
  runs.push({ color: cur, i0: start, i1: n - 1 });
  const xOf = (i: number) => (i / Math.max(1, n - 1)) * W;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="phase-ribbon" preserveAspectRatio="none" aria-label="该方案沿途允许区域颜色条">
      <rect x={0} y={0} width={W} height={H} rx={3} fill="rgba(255,255,255,0.06)" />
      {runs.map((r, k) => (
        <rect key={k} x={xOf(r.i0)} y={1} width={Math.max(1.5, xOf(r.i1) - xOf(r.i0) + W / Math.max(1, n - 1))} height={H - 2} rx={2} fill={r.color} />
      ))}
      {plan.events.filter((e) => e.kind === 'rupture').map((ev) => (
        <line key={ev.uid} x1={xOf(Math.min(n - 1, Math.round(ev.fracIndex)))} y1={-1} x2={xOf(Math.min(n - 1, Math.round(ev.fracIndex)))} y2={H + 1} stroke="#fecdd3" strokeWidth={1.4} />
      ))}
    </svg>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone?: 'good' | 'bad' | 'warn' }) {
  return (
    <span className={`metric-chip ${tone ?? ''}`}>
      <em>{label}</em><strong>{value}</strong>
    </span>
  );
}

export function OrderCompare({ api }: { api: PlannerApi }) {
  const { plans, selectedId, selectPlan, scenario } = api;
  const recommendedId = `cand-order-${scenario.recommendedOrder.join('')}`;
  const sorted = [...plans].sort((a, b) => b.metrics.score - a.metrics.score);

  return (
    <section className="panel compare-panel">
      <div className="panel-head">
        <h2>移动顺序 · 允许区域比较</h2>
        <span className="hint-inline">同一构型场：六种顺序 + 直线 + 智能绕行；色条为沿途姿态分类</span>
      </div>
      <div className="ribbon-legend">
        <span><i style={{ background: '#0d9488' }} />主支保连</span>
        <span><i style={{ background: '#2dd4bf' }} />一般连接</span>
        <span><i style={{ background: '#7c3aed' }} />旁支稳定区</span>
        <span><i style={{ background: '#9f1239' }} />断颈无膜</span>
        <span><i style={{ background: '#d97706' }} />旧膜撕裂</span>
        <span><i className="ribbon-tick" />断裂事件</span>
      </div>
      <div className="plan-rows">
        {sorted.map((p) => {
          const active = p.id === selectedId;
          const isRec = p.id === recommendedId;
          const m = p.metrics;
          return (
            <article key={p.id} className={`plan-row tone-${p.tone} ${active ? 'selected' : ''}`}>
              <div className="plan-row-head">
                <div className="plan-name">
                  <strong>{p.name}</strong>
                  <span className="plan-kind">{p.kind === 'order' ? '顺序路径' : p.kind === 'straight' ? '直线基准' : p.kind === 'route' ? 'A* 场代价' : '拼接尾段'}</span>
                  {isRec && <span className="rec-badge">场景推荐</span>}
                  {active && <span className="active-badge">已载入播放</span>}
                </div>
                <button className={active ? 'primary' : ''} onClick={() => selectPlan(p.id)} disabled={active && !api.plan.splice}>
                  {active ? '当前方案' : '载入规划'}
                </button>
              </div>
              <PhaseRibbon plan={p} />
              <div className="plan-metrics">
                <Metric label="允许区域" value={`${(m.allowedFrac * 100).toFixed(0)}%`} tone={m.allowedFrac > 0.999 ? 'good' : m.allowedFrac < 0.6 ? 'bad' : 'warn'} />
                <Metric label="断颈" value={`${m.ruptureCount} 次`} tone={m.ruptureCount ? 'bad' : 'good'} />
                <Metric label="无膜轨迹" value={`${m.gapTraceLength.toFixed(2)}`} tone={m.gapTraceLength > 0.5 ? 'bad' : m.gapTraceLength > 0.05 ? 'warn' : 'good'} />
                <Metric label="风险均值" value={m.riskAvg.toFixed(2)} tone={m.riskAvg > 0.8 ? 'bad' : m.riskAvg > 0.4 ? 'warn' : 'good'} />
                <Metric label="旁支穿越" value={m.branchCross ? '是' : '否'} tone={m.branchCross ? 'warn' : 'good'} />
                <Metric label="评分" value={m.score.toFixed(0)} tone={m.score >= 80 ? 'good' : m.score >= 55 ? 'warn' : 'bad'} />
              </div>
              <p className="plan-verdict">{m.verdict}</p>
            </article>
          );
        })}
      </div>
    </section>
  );
}
