import React from 'react';
import { useStore } from '../store/useProject';
import { Btn, Icon, IconBtn } from './ui';

export function TopBar({ onCinema }: { onCinema: () => void }) {
  const project = useStore((s) => s.project);
  const ui = useStore((s) => s.ui);
  const setUI = useStore((s) => s.setUI);
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  const newProject = useStore((s) => s.newProject);

  return (
    <div className="topbar">
      <div className="brand">
        <div className="brand-logo">G</div>
        <div className="brand-name">GalMovie</div>
      </div>
      <div className="topbar-sep" />
      <button className="project-name-btn" onClick={() => setUI({ modal: 'settings' })} title="项目设置">
        <span className="save-dot" />
        <span className="ellipsis" style={{ maxWidth: 200 }}>
          {project.name}
        </span>
        <Icon name="chevronDown" size={12} />
      </button>

      <div className="topnav" style={{ marginLeft: 8 }}>
        <button className={'topnav-item' + (ui.activePanel === 'chapters' ? ' on' : '')} onClick={() => setUI({ activePanel: 'chapters', panelOpen: true })}>
          <Icon name="book" size={14} /> 剧本
        </button>
        <button className="topnav-item" onClick={() => setUI({ modal: 'assets' })}>
          <Icon name="image" size={14} /> 资产
        </button>
        <button className="topnav-item" onClick={() => setUI({ modal: 'characters' })}>
          <Icon name="users" size={14} /> 角色
        </button>
        <button className="topnav-item" onClick={() => setUI({ modal: 'scenes' })}>
          <Icon name="layers" size={14} /> 场景
        </button>
        <button className="topnav-item" onClick={onCinema}>
          <Icon name="maximize" size={14} /> 预览
        </button>
      </div>

      <div className="topbar-right">
        <IconBtn icon="undo" title="撤销 (Ctrl+Z)" onClick={undo} disabled={!canUndo} />
        <IconBtn icon="redo" title="重做 (Ctrl+Shift+Z)" onClick={redo} disabled={!canRedo} />
        <div className="topbar-sep" />
        <Btn size="sm" icon="plus" onClick={() => newProject({ demo: true })} title="新建演示工程">
          示例工程
        </Btn>
        <Btn size="sm" icon="keyboard" onClick={() => setUI({ modal: 'shortcuts' })} title="快捷键" />
        <Btn size="sm" icon="settings" onClick={() => setUI({ modal: 'settings' })} title="设置" />
        <Btn variant="primary" size="sm" icon="download" onClick={() => setUI({ modal: 'export' })}>
          导出视频
        </Btn>
      </div>
    </div>
  );
}
