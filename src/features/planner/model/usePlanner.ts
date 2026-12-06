import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  MeasurementRecord,
  Plan,
  Q3,
  RunLogEntry,
} from './types';
import { SCENARIOS } from '../model/scenario';
import { buildCandidatePlans } from '../lib/path';
import { buildRoutePlan, buildTailPlan } from '../lib/router';
import { measureCurvature } from '../lib/measure';
import { spliceTail } from '../lib/splice';
import { evaluatePose } from '../lib/field';

const TICK_MS = 80;

function nowTime(): string {
  return new Date().toLocaleTimeString('zh-CN', { hour12: false });
}

function initialLogs(text: string): RunLogEntry[] {
  return [{ id: 0, atIndex: 0, time: nowTime(), text, tone: 'info' }];
}

export function usePlanner() {
  const [scenarioId, setScenarioId] = useState(SCENARIOS[0].id);
  const scenario = useMemo(() => SCENARIOS.find((s) => s.id === scenarioId) ?? SCENARIOS[0], [scenarioId]);

  const plans = useMemo<Plan[]>(() => {
    const base = buildCandidatePlans(scenario);
    const route = buildRoutePlan(scenario, scenario.kappaPlan);
    return route ? [...base, route] : base;
  }, [scenario]);

  const recommendedId = `cand-order-${scenario.recommendedOrder.join('')}`;
  const [selectedId, setSelectedId] = useState(recommendedId);
  const selectedPlan = useMemo<Plan>(
    () => plans.find((p) => p.id === selectedId) ?? plans.find((p) => p.id === recommendedId) ?? plans[0],
    [plans, selectedId, recommendedId],
  );

  const [spliced, setSpliced] = useState<Plan | null>(null);
  const activePlan: Plan = spliced ?? selectedPlan;

  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(3);
  const [measurement, setMeasurement] = useState<MeasurementRecord | null>(null);
  const [logs, setLogs] = useState<RunLogEntry[]>(() =>
    initialLogs('已生成六种移动顺序、直线与智能绕行方案。选择方案后播放，时间线会逐姿态记录连接。'),
  );
  const [probeQ, setProbeQState] = useState<Q3 | null>(null);
  const [notice, setNotice] = useState('移动前先比较顺序允许区域；金色标记为颈部断裂事件。');

  const [axisX, setAxisX] = useState(0);
  const [axisY, setAxisY] = useState(1);
  const [fixedVal, setFixedVal] = useState(0.5);

  const logId = useRef(1);
  const loggedEvents = useRef<Set<string>>(new Set());
  const cursorRef = useRef(0);
  const planRef = useRef(activePlan);
  cursorRef.current = cursor;
  planRef.current = activePlan;

  const addLog = useCallback((text: string, tone: RunLogEntry['tone'] = 'info', atIndex?: number) => {
    const entry: RunLogEntry = { id: logId.current++, atIndex: atIndex ?? cursorRef.current, time: nowTime(), text, tone };
    setLogs((l) => [entry, ...l].slice(0, 40));
  }, []);

  // 播放时钟
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      const p = planRef.current;
      const c = cursorRef.current;
      const nc = Math.min(c + speed, p.samples.length - 1);
      cursorRef.current = nc;
      setCursor(nc);
      if (nc >= p.samples.length - 1) {
        setPlaying(false);
        addLog(`播放完成：${p.name}（共 ${p.samples.length} 个姿态）`, 'good', nc);
      }
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [playing, speed, addLog]);

  // 跨过事件时写入运行日志（只前进时）
  const prevCursorRef = useRef(0);
  useEffect(() => {
    const prev = prevCursorRef.current;
    prevCursorRef.current = cursor;
    if (cursor <= prev) return;
    for (const ev of activePlan.events) {
      if (ev.fracIndex > prev + 0.01 && ev.fracIndex <= cursor + 0.5 && !loggedEvents.current.has(ev.uid)) {
        loggedEvents.current.add(ev.uid);
        if (ev.kind === 'rupture') addLog(`第 ${Math.round(ev.fracIndex)} 姿态：${ev.detail}`, 'bad', cursor);
        else if (ev.kind === 'rejoin') addLog(`第 ${Math.round(ev.fracIndex)} 姿态：${ev.detail}`, 'good', cursor);
        else if (ev.kind === 'tear') addLog(`第 ${Math.round(ev.fracIndex)} 姿态：${ev.detail}`, 'bad', cursor);
        else if (ev.kind === 'branchEnter') addLog(`第 ${Math.round(ev.fracIndex)} 姿态：${ev.detail}`, 'warn', cursor);
        else if (ev.kind === 'measure') addLog(ev.detail, 'gold', cursor);
      }
    }
  }, [cursor, activePlan, addLog]);

  const seek = useCallback((i: number) => {
    setPlaying(false);
    const nc = Math.max(0, Math.min(Math.round(i), planRef.current.samples.length - 1));
    cursorRef.current = nc;
    setCursor(nc);
  }, []);

  const step = useCallback(
    (dir: 1 | -1) => {
      setPlaying(false);
      const nc = Math.max(0, Math.min(cursorRef.current + dir, planRef.current.samples.length - 1));
      cursorRef.current = nc;
      setCursor(nc);
    },
    [],
  );

  const play = useCallback(() => {
    if (cursorRef.current >= planRef.current.samples.length - 1) {
      cursorRef.current = 0;
      setCursor(0);
      prevCursorRef.current = 0;
    }
    setPlaying(true);
  }, []);

  const pause = useCallback(() => setPlaying(false), []);
  const togglePlay = useCallback(() => setPlaying((p) => !p), []);

  const resetRun = useCallback(() => {
    setPlaying(false);
    setSpliced(null);
    setMeasurement(null);
    setProbeQState(null);
    loggedEvents.current.clear();
    cursorRef.current = 0;
    prevCursorRef.current = 0;
    setCursor(0);
    setLogs(initialLogs('已复位到起点：支点回到初始导轨位置，断裂记录清空，可重新规划播放。'));
    setNotice('已复位：所有支点与连接回到场景初始状态。');
  }, []);

  const selectPlan = useCallback(
    (id: string) => {
      if (id === selectedId && !spliced) return;
      const p = plans.find((x) => x.id === id);
      if (!p) return;
      setPlaying(false);
      setSelectedId(id);
      setSpliced(null);
      setMeasurement(null);
      setProbeQState(null);
      loggedEvents.current.clear();
      cursorRef.current = 0;
      prevCursorRef.current = 0;
      setCursor(0);
      setLogs(initialLogs(`已载入方案「${p.name}」：${p.metrics.verdict}。按播放开始连续移动。`));
      setNotice(`已选择方案：${p.name} —— ${p.metrics.verdict}`);
    },
    [plans, selectedId, spliced],
  );

  const switchScenario = useCallback(
    (id: string) => {
      const sc = SCENARIOS.find((s) => s.id === id);
      if (!sc) return;
      setPlaying(false);
      setScenarioId(id);
      setSpliced(null);
      setMeasurement(null);
      setProbeQState(null);
      loggedEvents.current.clear();
      cursorRef.current = 0;
      prevCursorRef.current = 0;
      setCursor(0);
      const rid = `cand-order-${sc.recommendedOrder.join('')}`;
      setSelectedId(rid);
      setFixedVal(0.5);
      setAxisX(0);
      setAxisY(1);
      setLogs(initialLogs(`场景「${sc.title}」已载入：${sc.tagline}`));
      setNotice(sc.tagline);
    },
    [],
  );

  /** 插入唯一一次实测曲率，并用实测场重算当前姿态之后的尾段 */
  const insertMeasurement = useCallback(() => {
    if (measurement) return;
    const p = planRef.current;
    const idx = cursorRef.current;
    const sample = p.samples[Math.min(idx, p.samples.length - 1)];
    const rec = measureCurvature(scenario, idx, sample.q, p.kappa);
    const tail = buildTailPlan(scenario, sample.q, rec.kappaMeas, idx);
    if (!tail) {
      addLog('实测曲率已记录，但在更新后的场中找不到通往目标的连续尾段。', 'bad', idx);
      setNotice('重规划失败：实测场下无可行尾段，请复位后改选其他顺序。');
      return;
    }
    const merged = spliceTail(scenario, p, idx, tail, p.kappa, rec.kappaMeas);
    setMeasurement(rec);
    setSpliced(merged);
    addLog(
      `插入实测曲率 κ ${rec.kappaPred.toFixed(3)} → ${rec.kappaMeas.toFixed(3)}（喉口曲率 ${rec.curvatureMeas.toFixed(2)}）；` +
        `当前姿态实测拓扑为${rec.correctedTopology === 'joined' ? '连接' : '断开'}（预测为${rec.predictedTopology === 'joined' ? '连接' : '断开'}）。` +
        '已从当前支点位置重算后续路线，已移动支点与已断连接不回滚。',
      'gold',
      idx,
    );
    setNotice('已插入实测曲率并更新后续路线；金色标记为测量点，旧尾段已替换。');
  }, [measurement, scenario, addLog]);

  const setProbeQ = useCallback((q: Q3 | null) => {
    setProbeQState(q);
    if (q) setPlaying(false);
  }, []);

  const changeAxes = useCallback((x: number, y: number) => {
    setAxisX(x);
    setAxisY(y === x ? (x + 1) % 3 : y);
  }, []);

  // 地图/面板当前应显示的姿态
  const viewEval = useMemo(() => {
    if (probeQ) return evaluatePose(scenario, probeQ, activePlan.kappa);
    return activePlan.samples[Math.min(cursor, activePlan.samples.length - 1)].eval;
  }, [probeQ, scenario, activePlan, cursor]);

  const fixedAxis = 3 - axisX - axisY;

  return {
    scenario,
    scenarioId,
    switchScenario,
    plans,
    selectedId,
    selectPlan,
    plan: activePlan,
    basePlan: selectedPlan,
    cursor,
    playing,
    speed,
    setSpeed,
    play,
    pause,
    togglePlay,
    step,
    seek,
    resetRun,
    measurement,
    insertMeasurement,
    logs,
    notice,
    probeQ,
    setProbeQ,
    viewEval,
    axisX,
    axisY,
    changeAxes,
    fixedAxis,
    fixedVal,
    setFixedVal,
  };
}

export type PlannerApi = ReturnType<typeof usePlanner>;
