import { usePlanner } from '../model/usePlanner';
import { PlannerControls } from './PlannerControls';
import { RailMapCanvas } from './RailMapCanvas';
import { ConfigMapCanvas } from './ConfigMapCanvas';
import { Planner3DCanvas } from './Planner3DCanvas';
import { ConnectionTimeline } from './ConnectionTimeline';
import { OrderCompare } from './OrderCompare';
import { CurvaturePanel } from './CurvaturePanel';
import { EventLog } from './EventLog';

export function PlannerWorkbench() {
  const api = usePlanner();
  return (
    <div className="planner-layout">
      <aside className="planner-side">
        <PlannerControls api={api} />
        <CurvaturePanel api={api} />
        <EventLog api={api} />
      </aside>
      <div className="planner-main">
        <section className="panel rail-panel">
          <div className="panel-head rail-head">
            <h2>导轨平面 · 三支点与两张膜</h2>
            <div className="rail-legend">
              <span><i className="lg-dot" style={{ background: '#5eead4' }} />P1</span>
              <span><i className="lg-dot" style={{ background: '#7dd3fc' }} />P2</span>
              <span><i className="lg-dot" style={{ background: '#c4b5fd' }} />P3</span>
              <span><i className="lg-film" style={{ background: 'rgba(45,212,191,.6)' }} />膜 A</span>
              <span><i className="lg-film" style={{ background: 'rgba(251,191,36,.6)' }} />膜 B</span>
              <span><i className="lg-diamond" style={{ background: '#fb7185' }} />断颈事件</span>
            </div>
          </div>
          <RailMapCanvas api={api} />
          <p role="status" className="planner-notice">{api.notice}</p>
        </section>

        <div className="planner-duo">
          <section className="panel config-panel">
            <div className="panel-head"><h2>构型空间 · 允许区域比较场</h2></div>
            <ConfigMapCanvas api={api} />
          </section>
          <section className="panel p3d-panel">
            <div className="panel-head"><h2>跨框曲面 · 形态预览</h2></div>
            <Planner3DCanvas api={api} />
          </section>
        </div>

        <ConnectionTimeline api={api} />
        <OrderCompare api={api} />
      </div>
    </div>
  );
}
