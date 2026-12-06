import type { MeasurementRecord, Q3, ScenarioDef } from '../model/types';
import { evaluatePose } from './field';

function timeLabel(): string {
  return new Date().toLocaleTimeString('zh-CN', { hour12: false });
}

/**
 * 插入一次“实际曲率测量”。
 * 测量值由场景真值 κTrue 加一个确定性的微小测量噪声生成（同一光标位置结果稳定），
 * 并同时给出该姿态在实测 κ 下的真实拓扑——用于发现预测与实际的偏差。
 * 每次播放运行只允许插入一次（由调用方保证）。
 */
export function measureCurvature(
  scenario: ScenarioDef,
  atIndex: number,
  q: Q3,
  kappaPred: number,
): MeasurementRecord {
  const noise = 1 + 0.012 * Math.sin(atIndex * 1.37 + 0.6) + 0.006 * Math.cos(atIndex * 0.53);
  const kappaMeas = Math.round(scenario.kappaTrue * noise * 1000) / 1000;
  const predicted = evaluatePose(scenario, q, kappaPred);
  const measured = evaluatePose(scenario, q, kappaMeas);
  return {
    atIndex,
    q: [...q] as Q3,
    kappaPred,
    kappaMeas,
    curvatureMeas: measured.curvature,
    correctedTopology: measured.topology,
    predictedTopology: predicted.topology,
    time: timeLabel(),
  };
}
