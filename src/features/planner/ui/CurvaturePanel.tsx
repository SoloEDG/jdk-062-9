import type { PlannerApi } from '../model/usePlanner';
import type { PoseEval } from '../model/types';

function CatenaryProfile({ e }: { e: PoseEval }) {
  const W = 340;
  const H = 168;
  const padL = 34;
  const padR = 14;
  const padT = 16;
  const padB = 26;
  const iw = W - padL - padR;
  const ih = H - padT - padB;

  if (!e.links.neck) {
    // 断开态：两张膜的内缘退化为两段弧线，中间为空
    const xOf = (z: number) => padL + ((z + e.d) / (2 * e.d)) * iw;
    const yOf = (r: number) => padT + ih - (r / Math.max(e.R * 1.25, 0.6)) * ih;
    const arc = (side: -1 | 1) => {
      const pts: string[] = [];
      for (let i = 0; i <= 24; i++) {
        const t = i / 24;
        const z = side < 0 ? -e.d / 2 + t * (e.d * 0.34) : e.d / 2 - t * (e.d * 0.34);
        const r = e.R * (0.92 - 0.35 * Math.sin((t * Math.PI) / 2));
        pts.push(`${i === 0 ? 'M' : 'L'}${xOf(z).toFixed(1)},${yOf(r).toFixed(1)}`);
      }
      return pts.join(' ');
    };
    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="profile-svg" role="img" aria-label="颈部断开剖面">
        <line x1={padL} y1={padT + ih} x2={W - padR} y2={padT + ih} stroke="rgba(160,190,230,.35)" />
        <path d={arc(-1)} fill="none" stroke="#2dd4bf" strokeWidth={2.4} />
        <path d={arc(1)} fill="none" stroke="#fbbf24" strokeWidth={2.4} />
        <rect x={padL + iw * 0.36} y={padT + 6} width={iw * 0.28} height={ih - 6} rx={6} fill="rgba(244,63,94,.14)" stroke="#fb7185" strokeDasharray="5 4" />
        <text x={W / 2} y={padT + ih / 2} textAnchor="middle" fill="#fda4af" fontSize={13} fontWeight={700}>颈部缺失 · 无膜剖面</text>
        <text x={W / 2} y={H - 8} textAnchor="middle" fill="#9fb8d8" fontSize={11}>d={e.d.toFixed(2)} ≥ dc={e.dc.toFixed(2)}（κ={e.kappa.toFixed(3)}）</text>
      </svg>
    );
  }

  const a = e.neckA;
  const aThin = e.neckAthin || a;
  const Rb = e.rEff;
  const zMax = e.d / 2 * 1.12;
  const rMax = Math.max(Rb * 1.12, aThin * 1.2, 0.8);
  const xOf = (z: number) => padL + ((z + zMax) / (2 * zMax)) * iw;
  const yOf = (r: number) => padT + ih - (r / rMax) * ih;
  const profile = (neckR: number) => {
    const pts: string[] = [];
    const half = e.d / 2;
    for (let i = 0; i <= 60; i++) {
      const z = -half + (2 * half * i) / 60;
      const r = neckR * Math.cosh(z / Math.max(neckR, 1e-3));
      pts.push(`${i === 0 ? 'M' : 'L'}${xOf(z).toFixed(1)},${yOf(r).toFixed(1)}`);
    }
    return pts.join(' ');
  };

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="profile-svg" role="img" aria-label="悬链颈部曲率剖面与两个稳定根">
      <line x1={padL} y1={padT + ih} x2={W - padR} y2={padT + ih} stroke="rgba(160,190,230,.35)" />
      {[0.25, 0.5, 0.75, 1].map((t) => (
        <line key={t} x1={padL} y1={padT + ih * (1 - t)} x2={W - padR} y2={padT + ih * (1 - t)} stroke="rgba(160,190,230,.08)" />
      ))}
      {/* 细颈不稳支 */}
      <path d={profile(aThin)} fill="none" stroke="#a78bfa" strokeWidth={1.6} strokeDasharray="5 4" opacity={0.9} />
      {/* 粗颈稳定支 */}
      <path d={profile(a)} fill="none" stroke="#38bdf8" strokeWidth={2.6} />
      {/* 边界点 */}
      {[-1, 1].map((s) => (
        <g key={s}>
          <circle cx={xOf(s * e.d / 2)} cy={yOf(Rb)} r={4} fill="#ffd3a0" />
          <line x1={xOf(s * e.d / 2)} y1={yOf(Rb)} x2={xOf(s * e.d / 2)} y2={padT + ih} stroke="rgba(255,211,160,.3)" strokeDasharray="3 3" />
        </g>
      ))}
      {/* 喉口 */}
      <circle cx={xOf(0)} cy={yOf(a)} r={4.5} fill="#e0fbff" stroke="#38bdf8" strokeWidth={2} />
      <text x={xOf(0) + 8} y={yOf(a) - 6} fill="#bae6fd" fontSize={11} fontFamily="monospace">喉口 a={a.toFixed(2)}</text>
      <text x={xOf(0)} y={padT + 12} textAnchor="middle" fill="#7dd3fc" fontSize={11}>κ_喉={e.curvature.toFixed(2)}</text>
      <text x={xOf(-e.d / 2)} y={H - 8} textAnchor="middle" fill="#9fb8d8" fontSize={10}>-d/2</text>
      <text x={xOf(e.d / 2)} y={H - 8} textAnchor="middle" fill="#9fb8d8" fontSize={10}>+d/2</text>
      <text x={padL + 4} y={padT + 12} fill="#c4b5fd" fontSize={10}>虚线：细颈不稳根</text>
      <text x={W - padR - 4} y={padT + 12} textAnchor="end" fill="#7dd3fc" fontSize={10}>实线：粗颈稳定根</text>
    </svg>
  );
}

export function CurvaturePanel({ api }: { api: PlannerApi }) {
  const { viewEval, measurement, scenario } = api;
  return (
    <section className="panel curvature-panel">
      <h2>颈部曲率剖面</h2>
      <CatenaryProfile e={viewEval} />
      <dl className="curvature-metrics">
        <div><dt>等效间距 d</dt><dd>{viewEval.d.toFixed(3)}</dd></div>
        <div><dt>临界 dc</dt><dd>{viewEval.dc.toFixed(3)}</dd></div>
        <div><dt>稳定裕度</dt><dd className={viewEval.margin > 0.12 ? 'ok' : viewEval.margin > 0 ? 'warn' : 'bad'}>
          {viewEval.margin >= 0 ? '+' : ''}{(viewEval.margin * 100).toFixed(1)}%
        </dd></div>
        <div><dt>模型 κ</dt><dd>{api.plan.kappa.toFixed(3)}</dd></div>
      </dl>
      {measurement ? (
        <div className="measure-record">
          <strong>已插入一次实测曲率 · {measurement.time}</strong>
          <p>
            预测 κ {measurement.kappaPred.toFixed(3)} → 实测 κ <b>{measurement.kappaMeas.toFixed(3)}</b>；
            实测喉口曲率 {measurement.curvatureMeas.toFixed(2)}。
            当前姿态实测拓扑：<b className={measurement.correctedTopology === 'joined' ? 'ok' : 'bad'}>
              {measurement.correctedTopology === 'joined' ? '连接' : '断开'}
            </b>
            （原预测：{measurement.predictedTopology === 'joined' ? '连接' : '断开'}）。
          </p>
          <small>后续路线已按实测场重算；本次运行不能再次测量，复位后可重新测量。</small>
        </div>
      ) : (
        <p className="hint">
          播放过程中在目标姿态点击「插入实测曲率」：系统从当前颈部剖面估计真实曲率系数，
          用它更新稳定性场并重算剩余路线。场景真值 κ={scenario.kappaTrue.toFixed(2)}（模拟实测来源）。
        </p>
      )}
    </section>
  );
}
