import { useEffect, useRef } from 'react';
import type { PlannerApi } from '../model/usePlanner';
import { MAP_W, MAP_H, paintRailMap, hitTestMap, screenToRailQ } from '../lib/paintMap';
import type { Q3 } from '../model/types';
import { useFontsReady } from './useFontsReady';

export function RailMapCanvas({ api }: { api: PlannerApi }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ axis: number; pointerId: number } | null>(null);
  const fontTick = useFontsReady();

  const { scenario, viewEval, plan, cursor, probeQ, setProbeQ, seek } = api;

  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (ctx) paintRailMap(ctx, scenario, viewEval, plan, cursor, !!probeQ);
  }, [scenario, viewEval, plan, cursor, probeQ, fontTick]);

  const toCanvas = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) * MAP_W) / r.width,
      y: ((e.clientY - r.top) * MAP_H) / r.height,
    };
  };

  return (
    <canvas
      ref={ref}
      width={MAP_W}
      height={MAP_H}
      className="rail-map-canvas"
      aria-label="三支点导轨平面与两张膜的连接状态"
      onPointerDown={(e) => {
        const p = toCanvas(e);
        const hit = hitTestMap(scenario, viewEval, plan, cursor, p.x, p.y);
        if (hit.pinAxis !== null) {
          drag.current = { axis: hit.pinAxis, pointerId: e.pointerId };
          e.currentTarget.setPointerCapture(e.pointerId);
          const q = screenToRailQ(scenario, hit.pinAxis, p.x, p.y);
          const base: Q3 = [...viewEval.q] as Q3;
          base[hit.pinAxis] = q;
          setProbeQ(base);
        } else if (hit.eventIndex !== null) {
          seek(hit.eventIndex);
        }
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const p = toCanvas(e);
        const q = screenToRailQ(scenario, d.axis, p.x, p.y);
        const base: Q3 = [...viewEval.q] as Q3;
        base[d.axis] = q;
        setProbeQ(base);
      }}
      onPointerUp={(e) => {
        if (drag.current) {
          try {
            e.currentTarget.releasePointerCapture(drag.current.pointerId);
          } catch {
            /* noop */
          }
          drag.current = null;
        }
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
    />
  );
}
