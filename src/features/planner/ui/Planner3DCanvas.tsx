import { useEffect, useRef, useState } from 'react';
import type { PlannerApi } from '../model/usePlanner';
import type { View } from '../../../shared/types';
import { P3D_W, P3D_H, paintPlanner3D } from '../lib/paintPlanner3d';
import { useFontsReady } from './useFontsReady';

const DEFAULT_VIEW: View = { yaw: 0.62, pitch: 0.34, zoom: 1, wire: false };

export function Planner3DCanvas({ api }: { api: PlannerApi }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState<View>(DEFAULT_VIEW);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const fontTick = useFontsReady();

  const { scenario, viewEval } = api;

  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (ctx) paintPlanner3D(ctx, scenario, viewEval, view);
  }, [scenario, viewEval, view, fontTick]);

  return (
    <div className="p3d">
      <canvas
        ref={ref}
        width={P3D_W}
        height={P3D_H}
        className="p3d-canvas"
        aria-label="两张膜接成跨框曲面的三维预览"
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, y: e.clientY };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const dx = e.clientX - d.x;
          const dy = e.clientY - d.y;
          drag.current = { x: e.clientX, y: e.clientY };
          setView((v) => ({
            ...v,
            yaw: v.yaw + dx * 0.008,
            pitch: Math.max(-1.1, Math.min(1.1, v.pitch + dy * 0.008)),
          }));
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onWheel={(e) => {
          setView((v) => ({ ...v, zoom: Math.max(0.7, Math.min(1.5, v.zoom - e.deltaY * 0.001)) }));
        }}
      />
      <div className="p3d-controls">
        <button onClick={() => setView({ ...DEFAULT_VIEW, yaw: 0, pitch: 0 })}>正视</button>
        <button onClick={() => setView({ ...DEFAULT_VIEW, yaw: Math.PI / 2, pitch: 0 })}>侧视</button>
        <button onClick={() => setView({ ...DEFAULT_VIEW, yaw: 0, pitch: 1.15 })}>俯视</button>
        <button onClick={() => setView(DEFAULT_VIEW)}>复位视角</button>
        <label className="p3d-zoom">缩放
          <input type="range" min={0.7} max={1.5} step={0.05} value={view.zoom} onChange={(e) => setView((v) => ({ ...v, zoom: +e.target.value }))} aria-label="三维缩放" />
        </label>
      </div>
    </div>
  );
}
