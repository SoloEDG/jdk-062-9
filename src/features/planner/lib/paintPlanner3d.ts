import type { PoseEval, ScenarioDef } from '../model/types';
import type { Vec3 } from '../../../shared/types';
import { project } from '../../observer/lib/project';
import type { View } from '../../../shared/types';
import { roundedRectPoints } from './field';

export const P3D_W = 900;
export const P3D_H = 560;

interface Tri3 {
  ids: [number, number, number];
  fill: string;
  wire?: boolean;
}
interface Mesh3D {
  vertices: Vec3[];
  tris: Tri3[];
}

const to3 = (x: number, h: number, z: number): Vec3 => ({ x, y: h, z });

function addGridFilm(
  mesh: Mesh3D,
  fixed0: { x: number; y: number },
  fixed1: { x: number; y: number },
  move0: { x: number; y: number },
  move1: { x: number; y: number },
  hue: number,
  bow: number,
) {
  const NU = 9;
  const NV = 16;
  const base = mesh.vertices.length;
  const at = (u: number, v: number): Vec3 => {
    const fx = fixed0.x + (fixed1.x - fixed0.x) * v;
    const fy = fixed0.y + (fixed1.y - fixed0.y) * v;
    const mx = move0.x + (move1.x - move0.x) * v;
    const my = move0.y + (move1.y - move0.y) * v;
    const x = fx + (mx - fx) * u;
    const z = fy + (my - fy) * u;
    const h = bow * Math.sin(Math.PI * u) * (0.3 + 0.7 * Math.sin(Math.PI * v));
    return to3(x, h, z);
  };
  for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) mesh.vertices.push(at(i / NU, j / NV));
  const id = (i: number, j: number) => base + j * (NU + 1) + i;
  for (let j = 0; j < NV; j++) {
    for (let i = 0; i < NU; i++) {
      const a = id(i, j);
      const b = id(i + 1, j);
      const c = id(i, j + 1);
      const d = id(i + 1, j + 1);
      const light = 58 + ((i + j) % 3) * 4;
      mesh.tris.push({ ids: [a, c, b], fill: `hsla(${hue},72%,${light}%,0.52)` });
      mesh.tris.push({ ids: [b, c, d], fill: `hsla(${hue},72%,${light + 3}%,0.52)` });
    }
  }
}

function addNeckRibbon(mesh: Mesh3D, e: PoseEval) {
  const ma = { x: (e.p[0].x + e.p[1].x) / 2, y: (e.p[0].y + e.p[1].y) / 2 };
  const mb = { x: (e.p[1].x + e.p[2].x) / 2, y: (e.p[1].y + e.p[2].y) / 2 };
  const dx = mb.x - ma.x;
  const dy = mb.y - ma.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const waist = 0.09 + 0.18 * Math.max(0, Math.min(1, e.margin));
  const edgeW = 0.4;
  const N = 22;
  const base = mesh.vertices.length;
  for (let i = 0; i <= N; i++) {
    const z = i / N;
    const cx = ma.x + dx * z;
    const cy = ma.y + dy * z;
    const w = waist + (edgeW - waist) * Math.pow(Math.abs(2 * z - 1), 0.85);
    mesh.vertices.push(to3(cx + nx * w, 0.05, cy + ny * w));
    mesh.vertices.push(to3(cx - nx * w, 0.05, cy - ny * w));
  }
  for (let i = 0; i < N; i++) {
    const a = base + i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    mesh.tris.push({ ids: [a, c, b], fill: 'hsla(188,92%,76%,0.62)' });
    mesh.tris.push({ ids: [b, c, d], fill: 'hsla(196,90%,82%,0.55)' });
  }
}

export function buildPlannerMesh(scenario: ScenarioDef, e: PoseEval): Mesh3D {
  const mesh: Mesh3D = { vertices: [], tris: [] };
  const bow = 0.16 + 0.08 * Math.max(0, Math.min(2, e.curvature));
  const fL0 = { x: -scenario.frame.barX, y: scenario.frame.barY0 };
  const fL1 = { x: -scenario.frame.barX, y: scenario.frame.barY1 };
  const fR0 = { x: scenario.frame.barX, y: scenario.frame.barY0 };
  const fR1 = { x: scenario.frame.barX, y: scenario.frame.barY1 };
  addGridFilm(mesh, fL0, fL1, e.p[0], e.p[1], 172, bow);
  addGridFilm(mesh, e.p[1], e.p[2], fR0, fR1, 38, bow * 0.9);
  if (e.links.neck) addNeckRibbon(mesh, e);
  return mesh;
}

function strokeLoop(ctx: CanvasRenderingContext2D, pts: Vec3[], view: View, w: number, color: string, close = true) {
  ctx.beginPath();
  pts.forEach((p, i) => {
    const q = project(p, view, P3D_W, P3D_H);
    if (i === 0) ctx.moveTo(q.x, q.y);
    else ctx.lineTo(q.x, q.y);
  });
  if (close) ctx.closePath();
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.stroke();
}

export function paintPlanner3D(ctx: CanvasRenderingContext2D, scenario: ScenarioDef, e: PoseEval, view: View) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  ctx.clearRect(0, 0, W, H);
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#10213d');
  bg.addColorStop(1, '#0a1528');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  // 屏幕网格
  ctx.strokeStyle = 'rgba(110,150,200,0.10)';
  ctx.lineWidth = 1;
  for (let x = 0; x < W; x += 42) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = 0; y < H; y += 42) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  const mesh = buildPlannerMesh(scenario, e);
  const pts = mesh.vertices.map((p) => project(p, view, W, H));
  const sorted = mesh.tris
    .map((t) => ({ t, z: t.ids.reduce((s, id) => s + pts[id].z, 0) / 3 }))
    .sort((a, b) => a.z - b.z);
  for (const { t } of sorted) {
    const [a, b, c] = t.ids;
    ctx.beginPath();
    ctx.moveTo(pts[a].x, pts[a].y);
    ctx.lineTo(pts[b].x, pts[b].y);
    ctx.lineTo(pts[c].x, pts[c].y);
    ctx.closePath();
    ctx.fillStyle = t.fill;
    ctx.fill();
    ctx.strokeStyle = 'rgba(220,240,255,0.16)';
    ctx.lineWidth = 0.5;
    ctx.stroke();
  }

  // 无膜空区（3D 圆盘）
  if (e.gapZone) {
    const g = e.gapZone;
    const circle: Vec3[] = [];
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      circle.push(to3(g.x + Math.cos(a) * g.r, 0.02, g.y + Math.sin(a) * g.r));
    }
    ctx.beginPath();
    circle.forEach((p, i) => {
      const q = project(p, view, W, H);
      if (i === 0) ctx.moveTo(q.x, q.y);
      else ctx.lineTo(q.x, q.y);
    });
    ctx.closePath();
    ctx.fillStyle = 'rgba(244,63,94,0.18)';
    ctx.fill();
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
    const cq = project(to3(g.x, 0.05, g.y), view, W, H);
    ctx.fillStyle = '#fecdd3';
    ctx.font = '600 12px "Noto Sans SC","PingFang SC",sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('无膜区', cq.x, cq.y - 12);
    ctx.textAlign = 'left';
  }

  // 外框
  const frame = roundedRectPoints(scenario.frame, 10).map((p) => to3(p.x, 0, p.y));
  strokeLoop(ctx, frame, view, 2.6, '#8fb0d6');
  // 固定附着条
  for (const side of [-1, 1]) {
    const x = scenario.frame.barX * side;
    strokeLoop(
      ctx,
      [to3(x, 0, scenario.frame.barY0), to3(x, 0, scenario.frame.barY1)],
      view,
      6,
      '#a9c3e2',
      false,
    );
  }
  // 导轨
  scenario.rails.forEach((r) => {
    strokeLoop(ctx, [to3(r.a.x, 0, r.a.y), to3(r.b.x, 0, r.b.y)], view, 4, r.color + 'aa', false);
  });
  // 支点
  scenario.rails.forEach((r, i) => {
    const q = project(to3(e.p[i].x, 0.12, e.p[i].y), view, W, H);
    const rad = Math.max(6, 9 * (5 / (5 - q.z)));
    ctx.beginPath();
    ctx.arc(q.x, q.y, rad, 0, Math.PI * 2);
    ctx.fillStyle = '#0b1730';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = r.color;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(q.x, q.y, rad * 0.32, 0, Math.PI * 2);
    ctx.fillStyle = r.color;
    ctx.fill();
    ctx.fillStyle = '#eaf2ff';
    ctx.font = '700 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(r.short, q.x, q.y - rad - 6);
    ctx.textAlign = 'left';
  });

  ctx.fillStyle = 'rgba(190,210,235,0.7)';
  ctx.font = '12px "Noto Sans SC","PingFang SC",sans-serif';
  ctx.fillText('曲面预览 · 拖动旋转 / 滚轮缩放', 14, H - 14);
}
