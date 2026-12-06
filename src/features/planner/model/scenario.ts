import type { ScenarioDef } from './types';

/**
 * 导轨平面坐标（画布世界单位）。
 * P1 下导轨、P3 上导轨反向布置（q 增大时 P1 向右、P3 向左），
 * 因此“先动哪一个外侧支点”会以不同顺序穿过颈部失稳峡谷；
 * P2 为中央横向导轨，q2 抬升等效缘半径、扩大稳定裕度。
 */
export const SCENARIOS: ScenarioDef[] = [
  {
    id: 'order-compare',
    title: '旧支改道 · 顺序比较',
    tagline: '起终点都连着，直线却穿过另一稳定支',
    story:
      '起点是右下方的旧融合姿态（两张膜仍完整相连），目标是把融合区移到左上方、形成跨整框的主曲面。' +
      '三点直线插值会同步协调三个支点，物理上颈部不断，却正好穿过中央的「折颈旁支」稳定区；' +
      '而先动 P1/P3 的顺序会在中途把颈部拉过临界，只有先抬升中央 P2 的顺序能全程保连。',
    frame: { cx: 0, cy: 0, rx: 3.05, ry: 2.0, corner: 0.85, barX: 2.55, barY0: -1.25, barY1: 1.25 },
    rails: [
      { id: 1, name: '支点 P1', short: 'P1', a: { x: -1.6, y: -0.7 }, b: { x: 1.0, y: -0.7 }, color: '#5eead4', role: '下导轨 · 左膜内缘' },
      { id: 2, name: '支点 P2', short: 'P2', a: { x: 0, y: -1.2 }, b: { x: 0, y: 1.2 }, color: '#7dd3fc', role: '中央导轨 · 融合尺度' },
      { id: 3, name: '支点 P3', short: 'P3', a: { x: 1.6, y: 0.7 }, b: { x: -1.0, y: 0.7 }, color: '#c4b5fd', role: '上导轨 · 右膜内缘' },
    ],
    start: [0.85, 0.5, 0.15],
    goal: [0.15, 1.0, 0.85],
    kappaPlan: 1.0,
    kappaTrue: 0.86,
    tearA: 3.1,
    tearB: 3.1,
    rBase: 1.5,
    rK: 0.3,
    zones: [
      { id: 'main', name: '跨框主支', center: [0.15, 0.92, 0.85], radii: [0.3, 0.3, 0.3], color: '#2dd4bf' },
      { id: 'alt', name: '折颈旁支', center: [0.5, 0.72, 0.5], radii: [0.2, 0.2, 0.2], color: '#a78bfa' },
    ],
    recommendedOrder: [1, 2, 0],
    highlights: [
      '直线轨迹端点拓扑相同，但中段穿过「折颈旁支」稳定盆，播放时可能被另一支解捕获。',
      '顺序 P2→P3→P1 的允许区域全程覆盖，是推荐的保连顺序。',
      '顺序 P1→P2→P3 会在中途发生颈部先断，时间线保留断裂事件与无膜区轨迹。',
    ],
  },
  {
    id: 'break-rejoin',
    title: '断后重组 · 无膜段入账',
    tagline: '所有顺序都必须先断开，再在新位置融合',
    story:
      '目标姿态与起点呈对角互换，且中央导轨的稳定增益偏弱：六种移动顺序都无法全程保住颈部。' +
      '规划把断裂区间作为路径的正式阶段——逐样本记录连接缺失与「无膜位置」，' +
      '播放时画布只绘制两张独立膜与红色空区，绝不自动搭桥穿越；重新接近后产生新的融合事件。',
    frame: { cx: 0, cy: 0, rx: 3.05, ry: 2.0, corner: 0.85, barX: 2.55, barY0: -1.25, barY1: 1.25 },
    rails: [
      { id: 1, name: '支点 P1', short: 'P1', a: { x: -1.6, y: -0.7 }, b: { x: 1.0, y: -0.7 }, color: '#5eead4', role: '下导轨 · 左膜内缘' },
      { id: 2, name: '支点 P2', short: 'P2', a: { x: 0, y: -1.2 }, b: { x: 0, y: 1.2 }, color: '#7dd3fc', role: '中央导轨 · 融合尺度' },
      { id: 3, name: '支点 P3', short: 'P3', a: { x: 1.6, y: 0.7 }, b: { x: -1.0, y: 0.7 }, color: '#c4b5fd', role: '上导轨 · 右膜内缘' },
    ],
    start: [0.95, 0.5, 0.05],
    goal: [0.05, 1.0, 0.95],
    kappaPlan: 1.0,
    kappaTrue: 1.18,
    tearA: 3.3,
    tearB: 3.3,
    rBase: 1.3,
    rK: 0.12,
    zones: [
      { id: 'main', name: '跨框主支', center: [0.05, 0.95, 0.95], radii: [0.26, 0.26, 0.26], color: '#2dd4bf' },
      { id: 'alt', name: '折颈旁支', center: [0.5, 0.6, 0.5], radii: [0.18, 0.18, 0.18], color: '#a78bfa' },
    ],
    recommendedOrder: [1, 2, 0],
    highlights: [
      '六种顺序均含断裂段；比较表按无膜段长度与风险排序，推荐断裂最短的 P2→P3→P1。',
      '断裂期间的无膜区中心被逐点连成轨迹，作为路径的一部分参与播放与计量。',
      '插入实测曲率（本场景实测 κ 偏高）后，后续路线会提前/延后重融合并改道。',
    ],
  },
];

export const PERMUTATIONS: number[][] = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
];

export function orderName(order: number[]): string {
  return order.map((i) => `P${i + 1}`).join(' → ');
}

export function orderCode(order: number[]): string {
  return order.map((i) => i + 1).join('');
}
