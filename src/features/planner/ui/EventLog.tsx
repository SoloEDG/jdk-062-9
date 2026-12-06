import type { PlannerApi } from '../model/usePlanner';

const TONE_COLOR: Record<string, string> = {
  info: '#8fa8c8',
  good: '#34d399',
  warn: '#fbbf24',
  bad: '#fb7185',
  gold: '#fde047',
};

export function EventLog({ api }: { api: PlannerApi }) {
  return (
    <section className="panel event-log-panel">
      <h2>规划运行日志</h2>
      <ul className="log-list">
        {api.logs.map((l) => (
          <li key={l.id} className={`log-entry tone-${l.tone}`}>
            <span className="log-time">{l.time}</span>
            <i style={{ background: TONE_COLOR[l.tone] }} />
            <p>{l.text}</p>
          </li>
        ))}
      </ul>
      <p className="hint">规则：已移动的支点保持在当前导轨位置；已记录的断颈/撕裂事件不回滚；只有显式「复位」才回到场景起点。</p>
    </section>
  );
}
