import { useEffect, useState } from 'react';

/** Web 字体加载完成后返回一个递增计数，用于触发 canvas 重绘 */
export function useFontsReady(): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick((t) => t + 1);
    window.addEventListener('planner-fonts-ready', bump);
    if (typeof document !== 'undefined' && 'fonts' in document) {
      document.fonts.ready.then(bump).catch(() => {});
    }
    return () => window.removeEventListener('planner-fonts-ready', bump);
  }, []);
  return tick;
}
