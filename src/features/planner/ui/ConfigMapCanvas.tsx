import { useEffect, useRef } from 'react';
import type { PlannerApi } from '../model/usePlanner';
import { CFG_W, CFG_H, paintConfig, configPointerQ } from '../lib/paintConfig';
import { useFontsReady } from './useFontsReady';

const AXIS_NAMES = ['q1 · P1 下导轨', 'q2 · P2 中央导轨', 'q3 · P3 上导轨'];

export function ConfigMapCanvas({ api }: { api: PlannerApi }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const dragging = useRef(false);
  const fontTick = useFontsReady();

  const { scenario, plan, cursor, probeQ, setProbeQ, axisX, axisY, changeAxes, fixedAxis, fixedVal, setFixedVal, plans } = api;
  const straight = plans.find((p) => p.id === 'cand-straight') ?? null;

  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (ctx) {
      paintConfig(ctx, {
        scenario,
        axisX,
        axisY,
        fixedAxis,
        fixedVal,
        kappa: plan.kappa,
        plan,
        straight,
        cursor,
        probeQ,
      });
    }
  }, [scenario, axisX, axisY, fixedAxis, fixedVal, plan, straight, cursor, probeQ, fontTick]);

  const toCanvas = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * CFG_W) / r.width, y: ((e.clientY - r.top) * CFG_H) / r.height };
  };

  const probeAt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = toCanvas(e);
    setProbeQ(configPointerQ(p.x, p.y, axisX, axisY, fixedAxis, fixedVal));
  };

  return (
    <div className="config-map">
      <div className="config-controls">
        <label className="axis-pick">横轴
          <select value={axisX} onChange={(e) => changeAxes(+e.target.value, axisY)}>
            {AXIS_NAMES.map((n, i) => <option key={n} value={i}>{n}</option>)}
          </select>
        </label>
        <label className="axis-pick">纵轴
          <select value={axisY} onChange={(e) => changeAxes(axisX, +e.target.value)}>
            {AXIS_NAMES.map((n, i) => <option key={n} value={i}>{n}</option>)}
          </select>
        </label>
        <label className="axis-pick slice-pick">切片 {AXIS_NAMES[fixedAxis].split(' ')[0]}
          <input type="range" min={0} max={1} step={0.01} value={fixedVal} onChange={(e) => setFixedVal(+e.target.value)} aria-label="切片坐标" />
          <output>{fixedVal.toFixed(2)}</output>
        </label>
      </div>
      <canvas
        ref={ref}
        width={CFG_W}
        height={CFG_H}
        className="config-map-canvas"
        aria-label="构型空间允许区域栅格与路径投影"
        onPointerDown={(e) => {
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          probeAt(e);
        }}
        onPointerMove={(e) => {
          if (dragging.current) probeAt(e);
        }}
        onPointerUp={() => {
          dragging.current = false;
        }}
        onPointerCancel={() => {
          dragging.current = false;
        }}
      />
      <div className="map-legend">
        <span><i style={{ background: 'rgba(13,148,136,.9)' }} />主支允许</span>
        <span><i style={{ background: 'rgba(124,58,237,.9)' }} />折颈旁支</span>
        <span><i style={{ background: 'rgba(159,18,57,.85)' }} />颈部断裂·无膜</span>
        <span><i style={{ background: 'rgba(217,119,6,.9)' }} />旧膜撕裂</span>
        <span><i style={{ background: '#ffd3a0' }} />当前方案</span>
        <span><i className="legend-dash" />直线基准</span>
        <span className="legend-hint">点击/拖动栅格可手动试探该构型</span>
      </div>
    </div>
  );
}
