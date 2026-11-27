import React, { useEffect, useState } from 'react';
import { useStore } from './store/useProject';
import { TopBar } from './components/TopBar';
import { LeftPanel } from './components/LeftPanel';
import { ScriptEditor } from './components/ScriptEditor';
import { Timeline } from './components/Timeline';
import { StagePreview } from './components/StagePreview';
import { Inspector } from './components/Inspector';
import { StatusBar } from './components/StatusBar';
import { Modals } from './components/Modals';
import { Splitter } from './components/ui';
import { bootstrapProject } from './app/bootstrap';

export default function App() {
  const layout = useStore((s) => s.ui.layout);
  const timelineHeight = useStore((s) => s.ui.timelineHeight);
  const showTimeline = useStore((s) => s.ui.showTimeline);
  const rightWidth = useStore((s) => s.ui.rightWidth);
  const leftWidth = useStore((s) => s.ui.leftWidth);
  const toast = useStore((s) => s.ui.toast);
  const [cinema, setCinema] = useState(false);

  useEffect(() => {
    void bootstrapProject();
  }, []);

  // 全局快捷键
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inField =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
      const st = useStore.getState();
      const mod = e.ctrlKey || e.metaKey;

      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) st.redo();
        else st.undo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        st.redo();
        return;
      }
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        st.toast('已自动保存到本地浏览器', 'ok');
        return;
      }
      if (mod && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        st.setUI({ modal: 'export' });
        return;
      }
      if (inField) return;

      if (e.code === 'Space') {
        e.preventDefault();
        st.togglePlay();
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (st.ui.selectedBlockIds.length) {
          e.preventDefault();
          st.removeBlocks(st.ui.selectedBlockIds);
        }
        return;
      }
      if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        if (st.ui.selectedBlockIds.length) st.duplicateBlocks(st.ui.selectedBlockIds);
        return;
      }
      if (e.key === 'Escape') {
        if (cinema) setCinema(false);
        else {
          st.selectBlocks([]);
          st.setUI({ inlineEditId: null, modal: null });
        }
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const dir = e.key === 'ArrowLeft' ? -1 : 1;
        const step = e.shiftKey ? 1 : 1 / st.project.canvas.fps;
        st.setPlayhead(Math.max(0, st.ui.playhead + dir * step));
        st.setPlaying(false);
        return;
      }
      if (e.key === 'Home') {
        st.setPlayhead(0);
        return;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cinema]);

  return (
    <div className="app">
      <TopBar onCinema={() => setCinema(true)} />
      <div className="app-main">
        <LeftPanel />
        <Splitter
          direction="vertical"
          onDelta={(d) => useStore.getState().setUI({ leftWidth: Math.max(190, Math.min(400, leftWidth + d)) })}
        />
        <div className="center-col">
          <ScriptEditor />
          {showTimeline && (
            <>
              <Splitter
                direction="horizontal"
                onDelta={(d) => useStore.getState().setUI({ timelineHeight: Math.max(160, Math.min(640, timelineHeight - d)) })}
              />
              <div style={{ height: timelineHeight, flexShrink: 0, display: 'flex', minHeight: 0 }}>
                <Timeline />
              </div>
            </>
          )}
        </div>
        <Splitter
          direction="vertical"
          onDelta={(d) => useStore.getState().setUI({ rightWidth: Math.max(300, Math.min(760, rightWidth - d)) })}
        />
        <div className="right-col" style={{ width: rightWidth }}>
          <StagePreview onCinema={() => setCinema(true)} />
          {layout === 'advanced' && <Inspector />}
        </div>
      </div>
      <StatusBar />
      <Modals cinema={cinema} onCinema={(v) => setCinema(v)} />
      {toast && <div className={'toast ' + (toast.kind === 'ok' ? 'ok' : toast.kind === 'warn' ? 'warn' : '')}>{toast.text}</div>}
    </div>
  );
}
