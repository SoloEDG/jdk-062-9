import type { PlannerApi } from '../model/usePlanner';
import { SCENARIOS } from '../model/scenario';
import { LINK_ORDER, LINK_LABEL, type Q3 } from '../model/types';
import { Play, Pause, RotateCcw, SkipBack, SkipForward, Radar, Check, Crosshair } from 'lucide-react';

function ConnectionChips({ api }: { api: PlannerApi }) {
  const e = api.viewEval;
  return (
    <div className="conn-chips">
      {LINK_ORDER.map((id) => {
        const on = e.links[id];
        const critical = id === 'neck';
        return (
          <span key={id} className={`conn-chip ${on ? 'on' : 'off'} ${critical ? 'critical' : ''}`} title={LINK_LABEL[id]}>
            <i />{LINK_LABEL[id]}
          </span>
        );
      })}
    </div>
  );
}

export function PlannerControls({ api }: { api: PlannerApi }) {
  const {
    scenarioId, switchScenario, scenario, playing, play, pause, step, resetRun,
    speed, setSpeed, measurement, insertMeasurement, probeQ, setProbeQ, cursor, plan, seek,
  } = api;
  const e = api.viewEval;
  const atEnd = cursor >= plan.samples.length - 1;
  const peakRiskIndex = plan.samples.reduce((best, s, i) => (s.eval.risk > plan.samples[best].eval.risk ? i : best), 0);

  const locatePeak = () => seek(peakRiskIndex);
  const moveSupport = (axis: number, value: number) => {
    const base: Q3 = probeQ ? ([...probeQ] as Q3) : ([...e.q] as Q3);
    base[axis] = value;
    setProbeQ(base);
  };

  return (
    <section className="panel controls-panel">
      <h2>场景与移动控制</h2>
      <div className="scenario-switch">
        {SCENARIOS.map((s) => (
          <button
            key={s.id}
            className={s.id === scenarioId ? 'scenario-btn active' : 'scenario-btn'}
            aria-pressed={s.id === scenarioId}
            onClick={() => switchScenario(s.id)}
          >
            <strong>{s.title}</strong>
            <small>{s.tagline}</small>
          </button>
        ))}
      </div>
      <p className="scenario-story">{scenario.story}</p>
      <ul className="highlights">
        {scenario.highlights.map((h) => <li key={h}>{h}</li>)}
      </ul>

      <div className="transport">
        <button className="primary play-btn" onClick={() => (playing ? pause() : play())} aria-label={playing ? '暂停播放' : '播放规划'}>
          {playing ? <Pause size={16} /> : <Play size={16} />}
          {playing ? '暂停' : atEnd ? '重新播放' : '播放规划'}
        </button>
        <button onClick={() => step(-1)} aria-label="上一个姿态" disabled={cursor === 0}><SkipBack size={14} />单步</button>
        <button onClick={() => step(1)} aria-label="下一个姿态" disabled={atEnd}>单步<SkipForward size={14} /></button>
        <button className="reset-btn" onClick={resetRun} aria-label="复位到起点"><RotateCcw size={14} />复位</button>
      </div>
      <div className="speed-row">
        <span>播放速度</span>
        {[
          { v: 1, label: '慢' },
          { v: 3, label: '标准' },
          { v: 6, label: '快' },
        ].map((s) => (
          <button key={s.v} className={speed === s.v ? 'speed-btn active' : 'speed-btn'} aria-pressed={speed === s.v} onClick={() => setSpeed(s.v)}>
            {s.label}
          </button>
        ))}
      </div>

      <div className="rail-sliders">
        <span className="rail-sliders-title">支点导轨位置（拖动即进入手动试探，播放不会覆盖）</span>
        {scenario.rails.map((r, axis) => (
          <label key={r.id} className="rail-slider-row">
            <span className="rail-slider-name" style={{ color: r.color }}>{r.short}</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={probeQ ? probeQ[axis] : e.q[axis]}
              onChange={(ev) => moveSupport(axis, +ev.target.value)}
              aria-label={`${r.name}导轨位置`}
              style={{ accentColor: r.color }}
            />
            <output>{(probeQ ? probeQ[axis] : e.q[axis]).toFixed(2)}</output>
          </label>
        ))}
      </div>

      <button
        className={`measure-btn ${measurement ? 'done' : ''}`}
        onClick={insertMeasurement}
        disabled={!!measurement}
      >
        {measurement ? <Check size={16} /> : <Radar size={16} />}
        {measurement ? `已插入实测曲率 κ=${measurement.kappaMeas.toFixed(3)}（本次仅一次）` : '插入一次实际测量曲率'}
      </button>
      {!measurement && (
        <button className="locate-peak" onClick={locatePeak} title="跳转到当前方案中风险最高的姿态，便于在颈部临界处插入测量">
          <Crosshair size={13} />
          定位最高风险姿态（第 {peakRiskIndex} 姿态，风险 {plan.samples[peakRiskIndex].eval.risk.toFixed(2)}）
        </button>
      )}
      {measurement && (
        <p className="measure-hint">后续路线已按实测场重算；已移动支点与已断连接保持不回滚。</p>
      )}

      {probeQ && (
        <div className="probe-banner">
          <span>手动试探姿态：Q=({probeQ.map((q) => q.toFixed(2)).join(', ')})</span>
          <button onClick={() => setProbeQ(null)}>返回播放姿态</button>
        </div>
      )}

      <div className="pose-status">
        <div className="pose-badges">
          <span className={`topo-badge ${e.topology}`}>{e.topology === 'joined' ? '● 两膜连接' : '○ 两膜分离'}</span>
          {e.branch !== 'none' && (
            <span className={`branch-badge ${e.branch}`}>
              {e.branch === 'main' ? '跨框主支' : e.branch === 'alt' ? '折颈旁支（另一稳定解）' : '主/旁支叠合'}
            </span>
          )}
          {e.tear && <span className="tear-badge">旧膜{e.tear} 侧撕裂</span>}
        </div>
        <ConnectionChips api={api} />
        <dl className="pose-metrics">
          <div><dt>颈部间距 d</dt><dd>{e.d.toFixed(2)}</dd></div>
          <div><dt>临界 dc</dt><dd>{e.dc.toFixed(2)}</dd></div>
          <div><dt>颈部半径 a</dt><dd>{e.neckA ? e.neckA.toFixed(2) : '—'}</dd></div>
          <div><dt>风险</dt><dd className={e.risk > 1 ? 'bad' : e.risk > 0.6 ? 'warn' : 'ok'}>{e.risk.toFixed(2)}</dd></div>
        </dl>
        <p className="pose-warning">{e.warnings[0] ?? '当前姿态连接集合稳定。'}</p>
      </div>
    </section>
  );
}
