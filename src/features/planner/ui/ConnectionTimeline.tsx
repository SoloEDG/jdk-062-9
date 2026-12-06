import type { PlannerApi } from '../model/usePlanner';
import { LINK_ORDER, type LinkId, type PlanEvent } from '../model/types';
import { SkipBack, SkipForward } from 'lucide-react';

const LANE_LABEL: Record<LinkId, string> = {
  frameL: '左膜·框',
  pinA1: '左膜·P1',
  pinA2: '左膜·P2',
  neck: '两膜颈部',
  pinB2: '右膜·P2',
  pinB3: '右膜·P3',
  frameR: '右膜·框',
};

const EVENT_STYLE: Record<PlanEvent['kind'], { color: string; label: string }> = {
  rupture: { color: '#fb7185', label: '颈部先断' },
  rejoin: { color: '#34d399', label: '断后融合' },
  tear: { color: '#f97316', label: '旧膜撕裂' },
  tearRepair: { color: '#fbbf24', label: '牵拉解除' },
  branchEnter: { color: '#a78bfa', label: '进入旁支区' },
  branchLeave: { color: '#94a3b8', label: '离开旁支区' },
  measure: { color: '#fde047', label: '实测曲率' },
};

function LaneStrip({ api }: { api: PlannerApi }) {
  const { plan, cursor, seek } = api;
  const n = plan.samples.length;
  const W = 1000;
  const LANE_H = 22;
  const H = LINK_ORDER.length * LANE_H + 8;
  const X0 = 118;
  const X1 = W - 8;
  const xOf = (i: number) => X0 + (i / Math.max(1, n - 1)) * (X1 - X0);

  const onSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = e.currentTarget;
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) * W) / r.width;
    const t = (px - X0) / (X1 - X0);
    seek(Math.round(Math.max(0, Math.min(1, t)) * (n - 1)));
  };

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="lane-svg" onClick={onSvgClick} role="img" aria-label="各中间姿态的连接存在情况条带">
      {LINK_ORDER.map((link, li) => {
        const y = li * LANE_H + 4;
        // 游程压缩
        const runs: Array<{ on: boolean; i0: number; i1: number }> = [];
        let runOn = plan.samples[0]?.eval.links[link] ?? false;
        let start = 0;
        for (let i = 1; i < n; i++) {
          const on = plan.samples[i].eval.links[link];
          if (on !== runOn) {
            runs.push({ on: runOn, i0: start, i1: i - 1 });
            runOn = on;
            start = i;
          }
        }
        runs.push({ on: runOn, i0: start, i1: n - 1 });
        return (
          <g key={link}>
            <text x={4} y={y + 13} className="lane-label" fill={link === 'neck' ? '#ffd3a0' : '#9fb8d8'} fontSize={12} fontWeight={link === 'neck' ? 700 : 400}>
              {LANE_LABEL[link]}
            </text>
            <rect x={X0} y={y} width={X1 - X0} height={15} rx={3} fill="rgba(255,255,255,0.05)" />
            {runs.map((r, k) => {
              const x = xOf(r.i0);
              const w = Math.max(2, xOf(r.i1) - x + (X1 - X0) / Math.max(1, n - 1));
              return (
                <rect
                  key={k}
                  x={x}
                  y={y + 1.5}
                  width={w}
                  height={12}
                  rx={2}
                  fill={r.on ? (link === 'neck' ? '#38bdf8' : '#2dd4bf') : 'rgba(244,63,94,0.55)'}
                  opacity={r.on ? 0.9 : 0.8}
                />
              );
            })}
          </g>
        );
      })}
      {/* 事件刻度 */}
      {plan.events.filter((e) => e.kind !== 'measure').map((ev) => {
        const x = xOf(Math.min(n - 1, Math.round(ev.fracIndex)));
        const st = EVENT_STYLE[ev.kind];
        return (
          <g key={ev.uid} onClick={(e) => { e.stopPropagation(); seek(ev.index); }} className="lane-event">
            <line x1={x} y1={0} x2={x} y2={H} stroke={st.color} strokeWidth={1.6} strokeDasharray="3 3" opacity={0.9} />
            <circle cx={x} cy={H - 2} r={4} fill={st.color} />
          </g>
        );
      })}
      {plan.events.filter((e) => e.kind === 'measure').map((ev) => {
        const x = xOf(Math.min(n - 1, Math.round(ev.fracIndex)));
        return <line key={ev.uid} x1={x} y1={0} x2={x} y2={H} stroke="#fde047" strokeWidth={2.4} />;
      })}
      {/* 光标 */}
      <line x1={xOf(cursor)} y1={0} x2={xOf(cursor)} y2={H} stroke="#ffffff" strokeWidth={1.4} />
      <polygon points={`${xOf(cursor) - 5},0 ${xOf(cursor) + 5},0 ${xOf(cursor)},7`} fill="#ffffff" />
    </svg>
  );
}

export function ConnectionTimeline({ api }: { api: PlannerApi }) {
  const { plan, cursor, seek } = api;
  const n = plan.samples.length;
  const events = [...plan.events].sort((a, b) => a.fracIndex - b.fracIndex);

  return (
    <section className="panel timeline-panel">
      <div className="panel-head">
        <h2>连续路径 · 连接台账</h2>
        <span className="timeline-count">姿态 {Math.min(cursor + 1, n)} / {n} · 每一行是一条连接在全部中间姿态的存在情况</span>
      </div>
      <div className="scrub-row">
        <button className="mini-btn" onClick={() => seek(0)} aria-label="跳到起点"><SkipBack size={15} /></button>
        <input
          type="range"
          min={0}
          max={n - 1}
          step={1}
          value={cursor}
          onChange={(e) => seek(+e.target.value)}
          aria-label="路径姿态进度"
          className="scrub"
        />
        <button className="mini-btn" onClick={() => seek(n - 1)} aria-label="跳到终点"><SkipForward size={15} /></button>
      </div>
      <LaneStrip api={api} />
      <div className="event-list">
        {events.length === 0 && <p className="hint">该方案全程连接集合不变，没有颈部事件。</p>}
        {events.map((ev) => {
          const st = EVENT_STYLE[ev.kind];
          const active = Math.abs(cursor - ev.index) <= 2;
          return (
            <button
              key={ev.uid}
              className={`event-item ${active ? 'active' : ''}`}
              style={{ borderLeftColor: st.color }}
              onClick={() => seek(ev.index)}
              title="跳转到该事件姿态"
            >
              <span className="event-tag" style={{ background: st.color }}>{st.label}</span>
              <span className="event-text">第 {Math.round(ev.fracIndex)} 姿态 · {ev.detail}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
