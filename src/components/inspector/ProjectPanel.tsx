/**
 * 检查器「工程」页：工程概览 / 快捷操作 / 项目设置入口 + 对话框样式
 */

import type { Project } from '../../types/project';
import { projectDuration, useStore } from '../../store/useProject';
import { Btn, Segmented } from '../ui';
import { fmtTime } from '../../utils/format';
import { Hint, Section } from './fields';
import { StyleFields } from './StyleFields';

export type ProjectView = 'overview' | 'styles';

export function ProjectPanel({
  view,
  onChangeView,
}: {
  view: ProjectView;
  onChangeView: (v: ProjectView) => void;
}) {
  const project = useStore((s) => s.project);

  return (
    <>
      <div className="inspector-subtabs">
        <Segmented<ProjectView>
          value={view}
          options={[
            { value: 'overview', label: '工程概览' },
            { value: 'styles', label: '对话框样式' },
          ]}
          onChange={onChangeView}
        />
      </div>
      {view === 'overview' ? <ProjectOverview project={project} /> : <StyleFields project={project} />}
    </>
  );
}

function ProjectOverview({ project }: { project: Project }) {
  const setUI = useStore((s) => s.setUI);
  const duration = projectDuration(project);
  const images = project.assets.filter((a) => a.kind === 'image').length;
  const audio = project.assets.filter((a) => a.kind === 'audio').length;
  const videos = project.assets.filter((a) => a.kind === 'video').length;

  return (
    <>
      <Section title="工程概览" icon="film">
        <div className="inspector-kv">
          <span>画布</span>
          <b className="mono">
            {project.canvas.width} × {project.canvas.height}
          </b>
        </div>
        <div className="inspector-kv">
          <span>帧率</span>
          <b className="mono">{project.canvas.fps} fps</b>
        </div>
        <div className="inspector-kv">
          <span>总时长</span>
          <b className="mono">{fmtTime(duration, false)}</b>
        </div>
        <div className="inspector-kv">
          <span>指令</span>
          <b className="mono">{project.blocks.length} 条</b>
        </div>
        <div className="inspector-kv">
          <span>角色</span>
          <b className="mono">{project.characters.length} 位</b>
        </div>
        <div className="inspector-kv">
          <span>素材</span>
          <b className="mono">{project.assets.length} 个</b>
        </div>
        <div className="inspector-sub-line">
          图片 {images} · 音频 {audio} · 视频 {videos}
        </div>
      </Section>

      <Section title="快捷操作" icon="keyboard">
        <div className="inspector-kv">
          <span className="kbd">Tab</span>
          <span>在选中指令后插入新指令</span>
        </div>
        <div className="inspector-kv">
          <span className="kbd">空格</span>
          <span>播放 / 暂停预览</span>
        </div>
        <div className="inspector-kv">
          <span className="kbd">Ctrl+Z</span>
          <span>撤销上一步</span>
        </div>
        <div className="inspector-kv">
          <span className="kbd">Ctrl+D</span>
          <span>复制选中指令</span>
        </div>
        <div className="inspector-kv">
          <span className="kbd">Delete</span>
          <span>删除选中指令</span>
        </div>
        <Hint>选中一条指令后，这里会切换为该指令的参数检查器。</Hint>
      </Section>

      <Section title="项目设置" icon="settings">
        <div className="row gap-6">
          <Btn icon="settings" onClick={() => setUI({ modal: 'settings' })}>
            项目设置
          </Btn>
          <Btn icon="palette" onClick={() => setUI({ modal: 'shortcuts' })}>
            快捷键
          </Btn>
        </div>
        <Hint>默认打字速度、音频总线、吸附与安全框等全局设置都在项目设置中调整。</Hint>
      </Section>
    </>
  );
}
