import { useState } from 'react';
import { FramePanel } from '../features/frames';
import { FilmPanel } from '../features/membrane';
import { SurfaceView,ViewControls } from '../features/observer';
import { ExperimentPanel } from '../features/experiment';
import { ArchivePanel } from '../features/archive';
import { useSculpture } from './useSculpture';
import { PlannerWorkbench } from '../features/planner';

function Studio() {
  const s=useSculpture();
  return <div className="studio"><aside><FramePanel {...s}/><FilmPanel surface={s.surface} rewet={s.rewet}/></aside>
    <div className="canvas-column"><section className="viewport">
        <header><h2>曲面观察</h2><span>{s.comparison?'当前形态 / 保存形态':'拖动旋转 · 支点拖动'}</span></header>
        <div className={s.comparison?'compare-views':''}><SurfaceView {...s} change={s.changeView}/>
          {s.comparison&&<SurfaceView surface={s.comparison.surface} frames={s.comparison.frames} view={s.view} selected={s.selected} change={s.changeView} dragFrame={()=>{}}/>}
        </div><ViewControls view={s.view} change={s.changeView}/>
        {s.comparison&&<div className="comparison-note">{s.comparison.title} · 面积差 {(s.surface.area-s.comparison.surface.area).toFixed(3)}<button onClick={()=>s.compare(null)}>结束对比</button></div>}
      </section><p role="status">{s.notice}</p><ExperimentPanel {...s} kick={s.kick} toggle={()=>s.setRunning(!s.running)}/><ArchivePanel {...s}/></div>
  </div>;
}

type Mode = 'planner' | 'studio';

export function Workspace() {
  const [mode,setMode]=useState<Mode>('planner');
  return <main>
    <header className="masthead">
      <div>
        <span className="wordmark">MEMBRANE STUDIO · PATH PLANNER</span>
        <h1>膜间 <small>三支点双膜 · 连续路径规划台</small></h1>
        <p>沿导轨移动三个支点，把两张膜接成跨框曲面；逐姿态核对连接，让颈部断裂与断后重组都在计划之内。</p>
      </div>
      <div className="mode-switch" role="tablist" aria-label="工作模式">
        <button role="tab" aria-selected={mode==='planner'} className={mode==='planner'?'active':''} onClick={()=>setMode('planner')}>路径规划台</button>
        <button role="tab" aria-selected={mode==='studio'} className={mode==='studio'?'active':''} onClick={()=>setMode('studio')}>肥皂膜雕塑台</button>
      </div>
    </header>
    {mode==='planner' ? <PlannerWorkbench/> : <Studio/>}
    <footer>离散曲面实验 · 规划场为简化的悬链面颈部稳定性模型（临界间距 d≈1.325·R·κ）· 彩色用于观察几何，不作为膜厚测量</footer>
  </main>;
}
