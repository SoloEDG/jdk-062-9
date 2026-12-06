import type { Plan, PoseEval, ScenarioDef, Vec2 } from '../model/types';
import { roundedRectPoints } from './field';

export const MAP_W = 1000;
export const MAP_H = 620;
export const WORLD_X = 3.55;
export const WORLD_Y = 2.25;

export interface MapTransform {
  scale: number;
  cx: number;
  cy: number;
  toScreen: (p: Vec2) => Vec2;
  toWorld: (px: number, py: number) => Vec2;
}

export function makeMapTransform(w = MAP_W, h = MAP_H): MapTransform {
  const scale = Math.min((w - 64) / (WORLD_X * 2), (h - 70) / (WORLD_Y * 2));
  const cx = w / 2;
  const cy = h / 2 + 8;
  return {
    scale,
    cx,
    cy,
    toScreen: (p) => ({ x: cx + p.x * scale, y: cy - p.y * scale }),
    toWorld: (px, py) => ({ x: (px - cx) / scale, y: -(py - cy) / scale }),
  };
}

function pathRoundRect(ctx: CanvasRenderingContext2D, pts: Vec2[], tr: MapTransform) {
  ctx.beginPath();
  pts.forEach((p, i) => {
    const s = tr.toScreen(p);
    if (i === 0) ctx.moveTo(s.x, s.y);
    else ctx.lineTo(s.x, s.y);
  });
  ctx.closePath();
}

function drawGrid(ctx: CanvasRenderingContext2D, tr: MapTransform) {
  ctx.lineWidth = 1;
  for (let x = -WORLD_X; x <= WORLD_X + 0.01; x += 0.5) {
    const a = tr.toScreen({ x, y: -WORLD_Y });
    const b = tr.toScreen({ x, y: WORLD_Y });
    ctx.strokeStyle = Math.abs(x - Math.round(x)) < 1e-6 ? 'rgba(125,160,205,0.13)' : 'rgba(125,160,205,0.06)';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  for (let y = -WORLD_Y; y <= WORLD_Y + 0.01; y += 0.5) {
    const a = tr.toScreen({ x: -WORLD_X, y });
    const b = tr.toScreen({ x: WORLD_X, y });
    ctx.strokeStyle = Math.abs(y - Math.round(y)) < 1e-6 ? 'rgba(125,160,205,0.13)' : 'rgba(125,160,205,0.06)';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
}

/** 绘制一张膜的参数网格（固定附着条 ↔ 支点边） */
function drawFilmGrid(
  ctx: CanvasRenderingContext2D,
  tr: MapTransform,
  fixed0: Vec2,
  fixed1: Vec2,
  move0: Vec2,
  move1: Vec2,
  color: string,
  fillAlpha: number,
) {
  const NU = 8;
  const NV = 14;
  const at = (u: number, v: number): Vec2 => {
    const f = { x: fixed0.x + (fixed1.x - fixed0.x) * v, y: fixed0.y + (fixed1.y - fixed0.y) * v };
    const m = { x: move0.x + (move1.x - move0.x) * v, y: move0.y + (move1.y - move0.y) * v };
    return { x: f.x + (m.x - f.x) * u, y: f.y + (m.y - f.y) * u };
  };
  // 填充
  ctx.beginPath();
  for (let j = 0; j <= NV; j++) {
    const s = tr.toScreen(at(0, j / NV));
    if (j === 0) ctx.moveTo(s.x, s.y);
    else ctx.lineTo(s.x, s.y);
  }
  for (let j = NV; j >= 0; j--) {
    const s = tr.toScreen(at(1, j / NV));
    ctx.lineTo(s.x, s.y);
  }
  ctx.closePath();
  const g0 = tr.toScreen(at(0.5, 0));
  const g1 = tr.toScreen(at(0.5, 1));
  const grad = ctx.createLinearGradient(g0.x, g0.y, g1.x, g1.y);
  grad.addColorStop(0, color.replace('ALPHA', String(fillAlpha * 0.55)));
  grad.addColorStop(1, color.replace('ALPHA', String(fillAlpha)));
  ctx.fillStyle = grad;
  ctx.fill();
  // 网格线
  ctx.strokeStyle = 'rgba(235,245,255,0.20)';
  ctx.lineWidth = 0.7;
  for (let i = 1; i < NU; i++) {
    ctx.beginPath();
    for (let j = 0; j <= NV; j++) {
      const s = tr.toScreen(at(i / NU, j / NV));
      if (j === 0) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    }
    ctx.stroke();
  }
  for (let j = 0; j <= NV; j += 2) {
    ctx.beginPath();
    for (let i = 0; i <= NU; i++) {
      const s = tr.toScreen(at(i / NU, j / NV));
      if (i === 0) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    }
    ctx.stroke();
  }
  // 移动边（膜的内缘）加粗
  ctx.beginPath();
  for (let j = 0; j <= NV; j++) {
    const s = tr.toScreen(at(1, j / NV));
    if (j === 0) ctx.moveTo(s.x, s.y);
    else ctx.lineTo(s.x, s.y);
  }
  ctx.strokeStyle = color.replace('ALPHA', '0.95');
  ctx.lineWidth = 2.4;
  ctx.stroke();
}

function drawNeckRibbon(ctx: CanvasRenderingContext2D, tr: MapTransform, e: PoseEval) {
  const ma = { x: (e.p[0].x + e.p[1].x) / 2, y: (e.p[0].y + e.p[1].y) / 2 };
  const mb = { x: (e.p[1].x + e.p[2].x) / 2, y: (e.p[1].y + e.p[2].y) / 2 };
  const dir = { x: mb.x - ma.x, y: mb.y - ma.y };
  const len = Math.hypot(dir.x, dir.y) || 1;
  const n = { x: -dir.y / len, y: dir.x / len };
  const waist = 0.1 + 0.2 * Math.max(0, Math.min(1, e.margin));
  const edgeW = 0.42;
  const N = 24;
  const left: Vec2[] = [];
  const right: Vec2[] = [];
  for (let i = 0; i <= N; i++) {
    const z = i / N;
    const c = { x: ma.x + dir.x * z, y: ma.y + dir.y * z };
    const w = waist + (edgeW - waist) * Math.pow(Math.abs(2 * z - 1), 0.85);
    left.push({ x: c.x + n.x * w, y: c.y + n.y * w });
    right.push({ x: c.x - n.x * w, y: c.y - n.y * w });
  }
  ctx.beginPath();
  left.forEach((p, i) => {
    const s = tr.toScreen(p);
    if (i === 0) ctx.moveTo(s.x, s.y);
    else ctx.lineTo(s.x, s.y);
  });
  for (let i = right.length - 1; i >= 0; i--) {
    const s = tr.toScreen(right[i]);
    ctx.lineTo(s.x, s.y);
  }
  ctx.closePath();
  const a = tr.toScreen(ma);
  const b = tr.toScreen(mb);
  const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
  grad.addColorStop(0, 'rgba(45,212,191,0.55)');
  grad.addColorStop(0.5, 'rgba(224,251,255,0.85)');
  grad.addColorStop(1, 'rgba(251,191,36,0.55)');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // 喉口
  const g = tr.toScreen(e.gapZone ? { x: e.gapZone.x, y: e.gapZone.y } : { x: (ma.x + mb.x) / 2, y: (ma.y + mb.y) / 2 });
  ctx.beginPath();
  ctx.arc(g.x, g.y, 4 + e.neckA * 3, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function drawGapZone(ctx: CanvasRenderingContext2D, tr: MapTransform, e: PoseEval) {
  if (!e.gapZone) return;
  const c = tr.toScreen({ x: e.gapZone.x, y: e.gapZone.y });
  const r = e.gapZone.r * tr.scale;
  ctx.save();
  ctx.beginPath();
  ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(244,63,94,0.16)';
  ctx.fill();
  ctx.clip();
  ctx.strokeStyle = 'rgba(251,113,133,0.55)';
  ctx.lineWidth = 1;
  for (let d = -r * 2; d < r * 2; d += 9) {
    ctx.beginPath();
    ctx.moveTo(c.x - r + d, c.y - r);
    ctx.lineTo(c.x + r + d, c.y + r);
    ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
  ctx.setLineDash([6, 5]);
  ctx.strokeStyle = '#fb7185';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#fecdd3';
  ctx.font = '600 13px "Noto Sans SC","PingFang SC",system-ui,sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('无膜区', c.x, c.y - r - 8);
  ctx.font = '11px "IBM Plex Mono",monospace';
  ctx.fillStyle = '#fda4af';
  ctx.fillText(`r=${e.gapZone.r.toFixed(2)}`, c.x, c.y + r + 16);
  ctx.textAlign = 'left';
}

function drawGapTrace(ctx: CanvasRenderingContext2D, tr: MapTransform, plan: Plan, cursor: number) {
  const pts = plan.samples.map((s) => s.eval.gapZone).filter((g): g is NonNullable<PoseEval['gapZone']> => !!g);
  if (pts.length < 2) return;
  const drawRun = (indices: number[], alpha: number, width: number) => {
    ctx.beginPath();
    let started = false;
    for (const i of indices) {
      const g = plan.samples[i].eval.gapZone;
      if (!g) {
        started = false;
        continue;
      }
      const s = tr.toScreen(g);
      if (!started) {
        ctx.moveTo(s.x, s.y);
        started = true;
      } else ctx.lineTo(s.x, s.y);
    }
    ctx.strokeStyle = `rgba(251,113,133,${alpha})`;
    ctx.lineWidth = width;
    ctx.setLineDash([7, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  const past: number[] = [];
  const future: number[] = [];
  plan.samples.forEach((s, i) => (i <= cursor ? past : future).push(i));
  drawRun(future, 0.3, 1.6);
  drawRun(past, 0.95, 2.6);
  // 无膜位置节点
  plan.samples.forEach((s, i) => {
    if (!s.eval.gapZone) return;
    const c = tr.toScreen(s.eval.gapZone);
    ctx.beginPath();
    ctx.arc(c.x, c.y, i <= cursor ? 3.2 : 2, 0, Math.PI * 2);
    ctx.fillStyle = i <= cursor ? '#fb7185' : 'rgba(251,113,133,0.4)';
    ctx.fill();
  });
}

function drawEventMarkers(ctx: CanvasRenderingContext2D, tr: MapTransform, plan: Plan, cursor: number) {
  for (const ev of plan.events) {
    if (ev.kind === 'measure') continue; // 测量点在时间线与控制区体现
    const s = tr.toScreen(ev.world);
    const passed = ev.fracIndex <= cursor + 0.5;
    const color =
      ev.kind === 'rupture' || ev.kind === 'tear' ? '#fb7185'
      : ev.kind === 'rejoin' || ev.kind === 'tearRepair' ? '#34d399'
      : ev.kind === 'branchEnter' ? '#a78bfa'
      : '#94a3b8';
    const r = passed ? 8 : 6;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.rect(-r / 2, -r / 2, r, r);
    ctx.fillStyle = passed ? color : 'rgba(14,29,52,0.85)';
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    if (passed) {
      ctx.fillStyle = color;
      ctx.font = '600 10px "IBM Plex Mono",monospace';
      ctx.textAlign = 'center';
      const label = ev.kind === 'rupture' ? '断颈' : ev.kind === 'rejoin' ? '融合' : ev.kind === 'branchEnter' ? '旁支' : '';
      if (label) ctx.fillText(label, s.x, s.y - 13);
      ctx.textAlign = 'left';
    }
  }
}

export function paintRailMap(
  ctx: CanvasRenderingContext2D,
  scenario: ScenarioDef,
  e: PoseEval,
  plan: Plan,
  cursor: number,
  probe: boolean,
) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const tr = makeMapTransform(W, H);
  ctx.clearRect(0, 0, W, H);
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0d1a30');
  bg.addColorStop(1, '#0a1426');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  drawGrid(ctx, tr);

  // 固定外框（跨框）
  const framePts = roundedRectPoints(scenario.frame, 12);
  pathRoundRect(ctx, framePts, tr);
  ctx.fillStyle = 'rgba(120,160,210,0.05)';
  ctx.fill();
  ctx.strokeStyle = '#7d9cc4';
  ctx.lineWidth = 3;
  ctx.stroke();
  pathRoundRect(ctx, framePts, tr);
  ctx.strokeStyle = 'rgba(190,215,245,0.35)';
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 7]);
  ctx.stroke();
  ctx.setLineDash([]);

  // 左右固定附着条
  for (const side of [-1, 1] as const) {
    const x = scenario.frame.barX * side;
    const a = tr.toScreen({ x, y: scenario.frame.barY0 });
    const b = tr.toScreen({ x, y: scenario.frame.barY1 });
    ctx.strokeStyle = '#a9c3e2';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.lineCap = 'butt';
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.5;
    for (let y = scenario.frame.barY0 + 0.12; y < scenario.frame.barY1; y += 0.22) {
      const p = tr.toScreen({ x, y });
      ctx.beginPath();
      ctx.moveTo(p.x - 7, p.y);
      ctx.lineTo(p.x + 7, p.y);
      ctx.stroke();
    }
    const label = tr.toScreen({ x, y: scenario.frame.barY1 + 0.28 });
    ctx.fillStyle = '#9fb8d8';
    ctx.font = '600 12px "Noto Sans SC","PingFang SC",system-ui,sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(side < 0 ? '左固定框缘' : '右固定框缘', label.x, label.y);
    ctx.textAlign = 'left';
  }

  drawGapTrace(ctx, tr, plan, cursor);

  // 导轨（底座 + 已移动覆盖段）
  scenario.rails.forEach((r, axis) => {
    const a = tr.toScreen(r.a);
    const b = tr.toScreen(r.b);
    ctx.strokeStyle = 'rgba(148,178,214,0.28)';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.lineCap = 'butt';
    // 刻度
    for (let t = 0; t <= 1.001; t += 0.25) {
      const p = tr.toScreen({ x: r.a.x + (r.b.x - r.a.x) * t, y: r.a.y + (r.b.y - r.a.y) * t });
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(180,205,235,0.5)';
      ctx.fill();
    }
    // 截至当前姿态该轴到达过的 q 区间
    let qmin = 1;
    let qmax = 0;
    for (let i = 0; i <= cursor && i < plan.samples.length; i++) {
      const qv = plan.samples[i].q[axis];
      qmin = Math.min(qmin, qv);
      qmax = Math.max(qmax, qv);
    }
    if (qmax >= qmin) {
      const pa = tr.toScreen({ x: r.a.x + (r.b.x - r.a.x) * qmin, y: r.a.y + (r.b.y - r.a.y) * qmin });
      const pb = tr.toScreen({ x: r.a.x + (r.b.x - r.a.x) * qmax, y: r.a.y + (r.b.y - r.a.y) * qmax });
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    const mid = tr.toScreen({ x: (r.a.x + r.b.x) / 2, y: (r.a.y + r.b.y) / 2 });
    ctx.font = '600 12px "Noto Sans SC","PingFang SC",system-ui,sans-serif';
    if (axis === 1) {
      // 中央导轨为竖直方向：名称放到中点左侧，避开沿导轨移动的 P2
      ctx.textAlign = 'right';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(9,20,40,0.85)';
      ctx.strokeText(r.name, mid.x - 12, mid.y + 4);
      ctx.fillStyle = r.color;
      ctx.fillText(r.name, mid.x - 12, mid.y + 4);
      ctx.textAlign = 'left';
    } else {
      ctx.textAlign = 'center';
      const off = axis === 0 ? 24 : -20;
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(9,20,40,0.85)';
      ctx.strokeText(r.name, mid.x, mid.y + off);
      ctx.fillStyle = r.color;
      ctx.fillText(r.name, mid.x, mid.y + off);
      ctx.textAlign = 'left';
    }
  });

  // 两张膜
  const fL0 = { x: scenario.frame.barX * -1, y: scenario.frame.barY0 };
  const fL1 = { x: scenario.frame.barX * -1, y: scenario.frame.barY1 };
  const fR0 = { x: scenario.frame.barX, y: scenario.frame.barY0 };
  const fR1 = { x: scenario.frame.barX, y: scenario.frame.barY1 };
  drawFilmGrid(ctx, tr, fL0, fL1, e.p[0], e.p[1], 'rgba(45,212,191,ALPHA)', 0.34);
  drawFilmGrid(ctx, tr, e.p[1], e.p[2], fR0, fR1, 'rgba(251,191,36,ALPHA)', 0.3);

  if (e.links.neck) drawNeckRibbon(ctx, tr, e);
  drawGapZone(ctx, tr, e);

  // 撕裂锯齿提示
  if (e.tear) {
    const edge = e.tear === 'A' ? [e.p[0], e.p[1]] : [e.p[1], e.p[2]];
    const a = tr.toScreen(edge[0]);
    const b = tr.toScreen(edge[1]);
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    const N = 10;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const x = a.x + (b.x - a.x) * t + (i % 2 ? 5 : -5);
      const y = a.y + (b.y - a.y) * t + (i % 2 ? -5 : 5);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  drawEventMarkers(ctx, tr, plan, cursor);

  // 支点
  scenario.rails.forEach((r, i) => {
    const s = tr.toScreen(e.p[i]);
    ctx.save();
    ctx.shadowColor = r.color;
    ctx.shadowBlur = probe ? 18 : 10;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 10, 0, Math.PI * 2);
    ctx.fillStyle = '#0b1730';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = r.color;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 3.4, 0, Math.PI * 2);
    ctx.fillStyle = r.color;
    ctx.fill();
    // 支点编号标签（带深色描边，避免压在膜面上看不清）
    ctx.font = '700 12px "IBM Plex Mono",monospace';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(8,18,36,0.9)';
    ctx.fillStyle = '#eaf2ff';
    if (i === 1) {
      ctx.textAlign = 'left';
      ctx.strokeText(r.short, s.x + 13, s.y + 4);
      ctx.fillText(r.short, s.x + 13, s.y + 4);
    } else {
      ctx.textAlign = 'center';
      ctx.strokeText(r.short, s.x, s.y - 15);
      ctx.fillText(r.short, s.x, s.y - 15);
    }
    ctx.textAlign = 'left';
    ctx.restore();
  });

  // 角标
  ctx.fillStyle = 'rgba(190,210,235,0.75)';
  ctx.font = '12px "Noto Sans SC","PingFang SC",system-ui,sans-serif';
  ctx.fillText('导轨平面 · 俯视（拖动金色支点可手动试探）', 18, H - 16);
  ctx.fillStyle = 'rgba(190,210,235,0.5)';
  ctx.textAlign = 'right';
  ctx.fillText(`κ=${e.kappa.toFixed(3)} · ${e.topology === 'joined' ? '连接' : '分离'}${e.branch !== 'none' ? ` · ${e.branch === 'main' ? '主支' : e.branch === 'alt' ? '旁支' : '双支叠合'}` : ''}`, W - 18, H - 16);
  ctx.textAlign = 'left';
}

/** 命中测试：返回被点中的支点轴或事件下标 */
export function hitTestMap(
  scenario: ScenarioDef,
  e: PoseEval,
  plan: Plan,
  cursor: number,
  px: number,
  py: number,
): { pinAxis: number | null; eventIndex: number | null } {
  const tr = makeMapTransform(MAP_W, MAP_H);
  for (let i = 0; i < 3; i++) {
    const s = tr.toScreen(e.p[i]);
    if (Math.hypot(s.x - px, s.y - py) <= 22) return { pinAxis: i, eventIndex: null };
  }
  for (const ev of plan.events) {
    if (ev.kind === 'measure') continue;
    const s = tr.toScreen(ev.world);
    if (Math.hypot(s.x - px, s.y - py) <= 16) return { pinAxis: null, eventIndex: ev.index };
  }
  return { pinAxis: null, eventIndex: null };
}

/** 屏幕坐标 → 某导轨上的归一化 q（拖动支点用） */
export function screenToRailQ(scenario: ScenarioDef, axis: number, px: number, py: number): number {
  const tr = makeMapTransform(MAP_W, MAP_H);
  const w = tr.toWorld(px, py);
  const r = scenario.rails[axis];
  const dx = r.b.x - r.a.x;
  const dy = r.b.y - r.a.y;
  const len2 = dx * dx + dy * dy || 1;
  const t = ((w.x - r.a.x) * dx + (w.y - r.a.y) * dy) / len2;
  return Math.max(0, Math.min(1, t));
}
