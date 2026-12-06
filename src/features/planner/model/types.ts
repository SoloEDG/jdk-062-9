// 路径规划台 · 领域类型
// 构型坐标 q = (q1,q2,q3)，每个分量是对应支点在其导轨上的归一化位置 [0,1]。
export type Q3 = [number, number, number];
export type Vec2 = { x: number; y: number };

/** 连接台账中的七条连接（两张膜 × 固定框 / 支点 / 颈部融合） */
export type LinkId =
  | 'frameL' // 膜 A（左膜）与固定框左缘
  | 'frameR' // 膜 B（右膜）与固定框右缘
  | 'pinA1' // 膜 A — 支点 P1
  | 'pinA2' // 膜 A — 支点 P2（左缘侧）
  | 'pinB2' // 膜 B — 支点 P2（右缘侧）
  | 'pinB3' // 膜 B — 支点 P3
  | 'neck'; // 两膜在颈部的融合连接（最先可能断开）

export const LINK_ORDER: LinkId[] = [
  'frameL',
  'pinA1',
  'pinA2',
  'neck',
  'pinB2',
  'pinB3',
  'frameR',
];

export const LINK_LABEL: Record<LinkId, string> = {
  frameL: '左膜—固定框',
  frameR: '右膜—固定框',
  pinA1: '左膜—P1',
  pinA2: '左膜—P2',
  pinB2: '右膜—P2',
  pinB3: '右膜—P3',
  neck: '两膜颈部融合',
};

export type Topology = 'joined' | 'separate';
export type BranchKind = 'main' | 'alt' | 'bistable' | 'none';
export type EventKind =
  | 'rupture' // 颈部先断
  | 'rejoin' // 断后重新融合
  | 'tear' // 旧膜片自身牵拉断裂
  | 'tearRepair'
  | 'branchEnter' // 进入另一稳定支区域
  | 'branchLeave'
  | 'measure'; // 实测曲率插入点（非拓扑事件，用于时间线标记）

export interface RailDef {
  id: number;
  name: string;
  short: string;
  a: Vec2; // q=0 端点（导轨平面世界坐标）
  b: Vec2; // q=1 端点
  color: string;
  role: string;
}

export interface FrameDef {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  corner: number;
  barX: number; // 左右固定附着条的 x
  barY0: number;
  barY1: number;
}

/** 构型空间中的稳定支椭球区（q 坐标） */
export interface BranchZone {
  id: 'main' | 'alt';
  name: string;
  center: Q3;
  radii: Q3;
  color: string;
}

export interface ScenarioDef {
  id: string;
  title: string;
  tagline: string;
  story: string;
  frame: FrameDef;
  rails: [RailDef, RailDef, RailDef];
  start: Q3;
  goal: Q3;
  /** 移动前规划采用的预测曲率系数 κ */
  kappaPlan: number;
  /** 模拟“真实膜”的曲率系数：插入实测时以此生成测量值 */
  kappaTrue: number;
  /** 膜片边张断裂阈值（P1-P2 / P2-P3 长度） */
  tearA: number;
  tearB: number;
  /** 等效缘半径基线与中央支点横向偏移的增益 */
  rBase: number;
  rK: number;
  zones: [BranchZone, BranchZone];
  /** 该场景推荐的顺序（轴索引排列），用于默认选中 */
  recommendedOrder: number[];
  /** 场景要点（UI 提示） */
  highlights: string[];
}

/** 某一姿态的完整评估结果 */
export interface PoseEval {
  q: Q3;
  p: [Vec2, Vec2, Vec2]; // P1,P2,P3 世界坐标
  edgeA: number; // |P2-P1|
  edgeB: number; // |P3-P2|
  d: number; // 两膜内缘等效间距（悬链面跨度）
  R: number; // 等效缘半径（含中央支点尺度）
  rEff: number; // R*κ（进入临界判据的有效半径）
  dc: number; // 临界间距 1.32539*R*κ
  margin: number; // (dc-d)/dc，>0 颈部存在
  neckA: number; // 粗颈（稳定根）半径；断开为 0
  neckAthin: number; // 细颈（不稳根）半径
  kappa: number;
  links: Record<LinkId, boolean>;
  topology: Topology;
  branch: BranchKind;
  inMain: boolean;
  inAlt: boolean;
  risk: number; // 0..约 2.7，越大越危险
  tear: 'A' | 'B' | null;
  /** 断裂期间“没有膜”的位置（世界坐标 + 半径）；连接时为 null */
  gapZone: { x: number; y: number; r: number } | null;
  /** 颈部喉口曲率 1/neckA */
  curvature: number;
  warnings: string[];
}

export interface PlanSample {
  q: Q3;
  eval: PoseEval;
  /** 构型空间累计弧长 */
  s: number;
  /** 0..1 弧长进度 */
  t: number;
}

export interface PlanEvent {
  uid: string;
  kind: EventKind;
  /** 所在样本下标（插入式重规划后为拼接计划中的下标） */
  index: number;
  /** 细分后的小数下标 */
  fracIndex: number;
  q: Q3;
  world: Vec2;
  detail: string;
  linksBefore: LinkId[];
  linksAfter: LinkId[];
  kappa: number;
}

export interface PlanMetrics {
  samples: number;
  allowedFrac: number; // 全部要求连接仍存在（含颈部）的样本占比
  joinedFrac: number;
  breakFrac: number;
  ruptureCount: number;
  rejoinCount: number;
  tearSamples: number;
  riskAvg: number;
  maxRisk: number;
  gapTraceLength: number; // 断裂期间无膜区中心的世界轨迹长度
  altSteps: number;
  mainSteps: number;
  qLength: number; // 构型空间路径长度
  worldTravel: number; // 三支点沿导轨移动的世界路程之和
  score: number;
  verdict: string;
  requiresBreak: boolean;
  branchCross: boolean;
}

export type PlanKind = 'order' | 'straight' | 'route' | 'spliced';

export interface Plan {
  id: string;
  name: string;
  kind: PlanKind;
  order?: number[];
  kappa: number;
  samples: PlanSample[];
  events: PlanEvent[];
  metrics: PlanMetrics;
  /** 拼接重规划标记：前缀样本使用旧 κ，尾部使用新 κ */
  splice?: { atIndex: number; kappaFrom: number; kappaTo: number };
  tone: 'good' | 'warn' | 'bad' | 'info';
}

export interface MeasurementRecord {
  atIndex: number;
  q: Q3;
  kappaPred: number;
  kappaMeas: number;
  curvatureMeas: number;
  correctedTopology: Topology;
  predictedTopology: Topology;
  time: string;
}

export interface RunLogEntry {
  id: number;
  atIndex: number;
  time: string;
  text: string;
  tone: 'info' | 'good' | 'warn' | 'bad' | 'gold';
}
