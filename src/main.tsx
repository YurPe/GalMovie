import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles/base.css';
import './styles/app.css';
import { useStore } from './store/useProject';
import { computeState, totalDuration } from './engine/state';
import { exportVideo } from './engine/export';
import { audio } from './engine/audio';

// 调试入口：控制台可直接读写工程状态与调用引擎（window.__gal）
(window as unknown as { __gal: unknown }).__gal = {
  store: useStore,
  engine: { computeState, totalDuration, exportVideo, audio },
};

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
