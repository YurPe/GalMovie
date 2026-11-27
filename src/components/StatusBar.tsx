import React from 'react';
import { useStore } from '../store/useProject';
import { totalDuration } from '../engine/state';
import { fmtTime, fmtTimecode } from '../utils/format';
import { Icon } from './ui';

export function StatusBar() {
  const project = useStore((s) => s.project);
  const playhead = useStore((s) => s.ui.playhead);
  const savedAt = useStore((s) => s.savedAt);
  const zoom = useStore((s) => s.ui.zoom);
  const duration = totalDuration(project);
  const images = project.assets.filter((a) => a.kind === 'image').length;
  const sounds = project.assets.filter((a) => a.kind === 'audio').length;

  const savedText = savedAt ? `已保存 · ${new Date(savedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : '未保存';

  return (
    <div className="statusbar">
      <span className="pill">
        <span className="dot" />
        {savedText}
      </span>
      <span className="pill">
        <Icon name="clock" size={11} /> {fmtTimecode(playhead, project.canvas.fps)}
      </span>
      <span className="pill">总长 {fmtTime(duration)}</span>
      <span className="pill">{project.blocks.length} 条指令</span>
      <span className="pill">{project.characters.length} 角色</span>
      <span className="pill">
        {images} 图 / {sounds} 音频
      </span>
      <span className="spacer" />
      <span className="pill">时间轴 {Math.round(zoom)} px/s</span>
      <span className="pill">
        {project.canvas.width}×{project.canvas.height} @ {project.canvas.fps}fps
      </span>
      <span className="pill dim">空格 播放 · Tab 插入指令 · Ctrl+Z 撤销</span>
    </div>
  );
}
