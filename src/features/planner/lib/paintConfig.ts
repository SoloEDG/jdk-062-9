import type { Plan, Q3, ScenarioDef } from '../model/types';
import { classifyCheap } from './field';

export const CFG_W = 1000;
export const CFG_H = 620;

export interface QTransform {
  x0: number;
  y0: number;
  size: number;
  toScreen: (qx: number, qy: number) => { x: number; y: number };
  toQ: (px: number, py: number) => { qx: number; qy: number };
}

export function makeQTransform(w = CFG_W, h = CFG_H): QTransform {
  const size = Math.min(w - 150, h - 96);
  const x0 = Math.round((w - size) / 2) + 8;
  const y0 = 34;
  return {
    x0,
    y0,
    size,
    toScreen: (qx, qy) => ({ x: x0 + qx * size, y: y0 + (1 - qy) * size }),
    toQ: (px, py) => ({ qx: (px - x0) / size, qy: 1 - (py - y0) / size }),
  };
}

function cellColor(topo: string, branch: string, tear: boolean): string {
  if (tear) return 'rgba(217,119,6,0.80)';
  if (topo === 'separate') return 'rgba(159,18,57,0.62)';
  if (branch === 'main') return 'rgba(13,148,136,0.72)';
  if (branch === 'alt') return 'rgba(124,58,237,0.66)';
  if (branch === 'bistable') return 'rgba(168,85,247,0.85)';
  return 'rgba(45,212,191,0.40)';
}

export interface ConfigPaintState {
  scenario: ScenarioDef;
  axisX: number;
  axisY: number;
  fixedAxis: number;
  fixedVal: number;
  kappa: number;
  plan: Plan;
  straight: Plan | null;
  cursor: number;
  probeQ: Q3 | null;
}

export function paintConfig(ctx: CanvasRenderingContext2D, st: ConfigPaintState) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const tr = makeQTransform(W, H);
  const { scenario, axisX, axisY, fixedAxis, fixedVal, kappa, plan, straight, cursor, probeQ } = st;

  ctx.fillStyle = '#0c1830';
  ctx.fillRect(0, 0, W, H);

  // 允许区域栅格
  const N = 46;
  const cell = tr.size / N;
  for (let ix = 0; ix < N; ix++) {
    for (let iy = 0; iy < N; iy++) {
      const qx = (ix + 0.5) / N;
      const qy = (iy + 0.5) / N;
      const q: Q3 = [0.5, 0.5, 0.5];
      q[axisX] = qx;
      q[axisY] = qy;
      q[fixedAxis] = fixedVal;
      const c = classifyCheap(scenario, q, kappa);
      const s = tr.toScreen(qx, qy);
      ctx.fillStyle = cellColor(c.topo, c.branch, c.tear);
      ctx.fillRect(s.x - cell / 2 + 0.4, s.y - cell / 2 + 0.4, cell - 0.8, cell - 0.8);
    }
  }

  // 边框与刻度
  ctx.strokeStyle = 'rgba(160,190,230,0.5)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(tr.x0, tr.y0, tr.size, tr.size);
  ctx.fillStyle = '#9fb8d8';
  ctx.font = '11px "IBM Plex Mono",monospace';
  ctx.textAlign = 'center';
  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    const sx = tr.toScreen(t, 0).x;
    ctx.fillText(t.toFixed(2), sx, tr.y0 + tr.size + 18);
    const sy = tr.toScreen(0, t).y;
    ctx.textAlign = 'right';
    ctx.fillText(t.toFixed(2), tr.x0 - 8, sy + 4);
    ctx.textAlign = 'center';
  }
  ctx.fillStyle = '#cfe0f6';
  ctx.font = '600 13px "Noto Sans SC","PingFang SC",system-ui,sans-serif';
  const ax = tr.toScreen(0.5, -0.08);
  ctx.fillText(`q${axisX + 1} · ${scenario.rails[axisX].short}（${scenario.rails[axisX].role}）`, ax.x, H - 18);
  ctx.save();
  ctx.translate(18, tr.y0 + tr.size / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText(`q${axisY + 1} · ${scenario.rails[axisY].short}`, 0, 0);
  ctx.restore();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8fa8c8';
  ctx.font = '12px "Noto Sans SC","PingFang SC",system-ui,sans-serif';
  ctx.fillText(`切片固定 q${fixedAxis + 1} = ${fixedVal.toFixed(2)}`, tr.x0 + 6, tr.y0 - 12);

  // 直线基准（淡虚线）
  if (straight && straight.id !== plan.id) {
    ctx.beginPath();
    straight.samples.forEach((s, i) => {
      const p = tr.toScreen(s.q[axisX], s.q[axisY]);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.strokeStyle = 'rgba(203,213,225,0.55)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([7, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 当前方案投影
  ctx.beginPath();
  plan.samples.forEach((s, i) => {
    const p = tr.toScreen(s.q[axisX], s.q[axisY]);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.strokeStyle = 'rgba(255,211,160,0.95)';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // 事件投影
  for (const ev of plan.events) {
    if (ev.kind === 'measure') continue;
    const p = tr.toScreen(ev.q[axisX], ev.q[axisY]);
    const passed = ev.fracIndex <= cursor + 0.5;
    const color =
      ev.kind === 'rupture' || ev.kind === 'tear' ? '#fb7185'
      : ev.kind === 'rejoin' ? '#34d399'
      : ev.kind === 'branchEnter' ? '#a78bfa'
      : '#94a3b8';
    ctx.beginPath();
    ctx.arc(p.x, p.y, passed ? 5.5 : 4, 0, Math.PI * 2);
    ctx.fillStyle = passed ? color : 'rgba(12,24,48,0.9)';
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  // 当前光标位置
  const curQ = plan.samples[Math.min(cursor, plan.samples.length - 1)].q;
  const cp = tr.toScreen(curQ[axisX], curQ[axisY]);
  ctx.beginPath();
  ctx.arc(cp.x, cp.y, 9, 0, Math.PI * 2);
  ctx.strokeStyle = '#ffd3a0';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cp.x, cp.y, 3.5, 0, Math.PI * 2);
  ctx.fillStyle = '#ffd3a0';
  ctx.fill();

  // 手动试探点
  if (probeQ) {
    const pp = tr.toScreen(probeQ[axisX], probeQ[axisY]);
    ctx.beginPath();
    ctx.arc(pp.x, pp.y, 11, 0, Math.PI * 2);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

export function configPointerQ(px: number, py: number, axisX: number, axisY: number, fixedAxis: number, fixedVal: number): Q3 {
  const tr = makeQTransform();
  const { qx, qy } = tr.toQ(px, py);
  const q: Q3 = [0.5, 0.5, 0.5];
  q[axisX] = Math.max(0, Math.min(1, qx));
  q[axisY] = Math.max(0, Math.min(1, qy));
  q[fixedAxis] = fixedVal;
  return q;
}
