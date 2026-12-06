import { createRoot } from 'react-dom/client';
import { Workspace } from './app/Workspace';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/600.css';
import '@fontsource/noto-sans-sc/400.css';
import '@fontsource/noto-sans-sc/500.css';
import '@fontsource/noto-sans-sc/700.css';
import './styles.css';

// 字体加载完成后通知画布重绘，避免首帧中文回退为方块
if (typeof document !== 'undefined' && 'fonts' in document) {
  document.fonts.ready.then(() => window.dispatchEvent(new Event('planner-fonts-ready'))).catch(() => {});
}

createRoot(document.getElementById('root')!).render(<Workspace/>);
