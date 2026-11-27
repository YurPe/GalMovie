/**
 * GalMovie — 属性检查器
 *
 * 单选：类型头部（图标 / 中文名 / 彩色点 / 开始 / 时长 / 启用 / 删除）+ 通用备注 + 按类型参数区
 * 多选（同类型）：批量提示条 + 改动同时写入选中的全部同类指令
 * 多选（混合类型）：类型分组，点击分组可只选中该类型
 * 无选中：工程概览 / 快捷操作 / 项目设置 / 对话框样式
 */

import { useEffect, useMemo, useState } from 'react';
import type { Block, BlockType, Project } from '../types/project';
import { BLOCK_META } from '../types/blockMeta';
import { autoTextDuration, useStore } from '../store/useProject';
import { Btn, Icon, IconBtn, NumberInput, Tabs, Toggle } from './ui';
import '../styles/inspector.css';

import { NoteFields, WaitFields } from './inspector/CommonFields';
import { DialogueFields, NarrationFields, ParagraphFields, CommentFields, CloseDialogueFields } from './inspector/DialogueFields';
import { SceneFields } from './inspector/SceneFields';
import { CameraFields } from './inspector/CameraFields';
import { SoundFields, StopSoundFields } from './inspector/SoundFields';
import { CurtainFields } from './inspector/CurtainFields';
import { ParticleFields } from './inspector/ParticleFields';
import { VideoFields, IllustrationFields, FloatingTextFields } from './inspector/OverlayFields';
import { ShowCharacterFields, UpdateCharacterFields, RemoveCharacterFields } from './inspector/CharacterFields';
import { ProjectPanel } from './inspector/ProjectPanel';
import type { ProjectView } from './inspector/ProjectPanel';

type InspectorTab = 'props' | 'project';

/** 时长由类型自己的参数区控制的 block */
const DUR_OWNED: BlockType[] = ['sound', 'particle', 'video', 'illustration', 'curtain', 'floatingText', 'wait'];
/** 文本类：可一键按台词重算时长 */
const TEXT_TYPES: BlockType[] = ['dialogue', 'narration', 'paragraph'];

export function Inspector() {
  const project = useStore((s) => s.project);
  const ids = useStore((s) => s.ui.selectedBlockIds);
  const updateBlock = useStore((s) => s.updateBlock);
  const updateBlocks = useStore((s) => s.updateBlocks);
  const removeBlocks = useStore((s) => s.removeBlocks);
  const selectBlocks = useStore((s) => s.selectBlocks);
  const setUI = useStore((s) => s.setUI);

  const [tab, setTab] = useState<InspectorTab>('props');
  const [projectView, setProjectView] = useState<ProjectView>('overview');
  const hasSelection = ids.length > 0;

  useEffect(() => {
    setTab(hasSelection ? 'props' : 'project');
  }, [hasSelection]);

  const selected = useMemo<Block[]>(() => {
    const map = new Map(project.blocks.map((b) => [b.id, b]));
    return ids.map((id) => map.get(id)).filter((b): b is Block => !!b);
  }, [project.blocks, ids]);

  const primary = selected.length ? selected[selected.length - 1] : undefined;
  const sameType = selected.length > 1 && selected.every((b) => b.type === selected[0].type);
  const batchIds = sameType ? selected.map((b) => b.id) : [];

  const edit = (patch: Partial<Block>) => {
    if (!primary) return;
    if (batchIds.length > 1) updateBlocks(batchIds, patch);
    else updateBlock<Block>(primary.id, patch);
  };
  const removeSelected = () => removeBlocks(selected.map((b) => b.id));
  const openStyles = () => {
    setTab('project');
    setProjectView('styles');
  };

  const meta = primary ? BLOCK_META[primary.type] : undefined;
  const showDur = primary ? !DUR_OWNED.includes(primary.type) : false;
  const textType = primary ? TEXT_TYPES.includes(primary.type) : false;

  const timeBar = primary ? (
    <div className="inspector-timebar">
      <span className="inspector-time-label">开始</span>
      <NumberInput
        value={primary.start}
        onChange={(v) => edit({ start: v })}
        min={0}
        max={86400}
        step={0.05}
        precision={2}
        drag
        style={{ width: 84 }}
      />
      {showDur ? (
        <>
          <span className="inspector-time-label">时长</span>
          <NumberInput
            value={primary.dur}
            onChange={(v) => edit({ dur: v, durLocked: true })}
            min={0}
            max={3600}
            step={0.05}
            precision={2}
            drag
            style={{ width: 84 }}
          />
          <span className="inspector-unit">秒</span>
        </>
      ) : (
        <span className="badge">时长在下方参数中设置</span>
      )}
      <div className="spacer" />
      {textType && primary.durLocked ? (
        <button
          type="button"
          className="inspector-link"
          title="按台词长度与打字速度重新计算时长"
          onClick={() => updateBlock<Block>(primary.id, { dur: autoTextDuration(primary, project), durLocked: false })}
        >
          按台词重算
        </button>
      ) : null}
    </div>
  ) : null;

  const groups = useMemo<[BlockType, Block[]][]>(() => {
    const map = new Map<BlockType, Block[]>();
    for (const b of selected) {
      const list = map.get(b.type);
      if (list) list.push(b);
      else map.set(b.type, [b]);
    }
    return [...map.entries()];
  }, [selected]);

  return (
    <div className="panel inspector-panel">
      <div className="panel-head">
        <Icon name="panelRight" size={14} />
        <span>属性检查器</span>
        <div className="spacer" />
        <IconBtn
          icon="palette"
          title="对话框样式"
          active={tab === 'project' && projectView === 'styles'}
          onClick={openStyles}
        />
        <IconBtn icon="settings" title="项目设置" onClick={() => setUI({ modal: 'settings' })} />
      </div>

      <Tabs<InspectorTab>
        value={tab}
        tabs={[
          { value: 'props', label: '属性', icon: 'settings' },
          { value: 'project', label: '工程', icon: 'film' },
        ]}
        onChange={setTab}
      />

      <div className="inspector-scroll">
        {tab === 'project' ? <ProjectPanel view={projectView} onChangeView={setProjectView} /> : null}

        {tab === 'props' && !primary ? (
          <div className="inspector-empty-state">
            <Icon name="settings" size={26} />
            <div>选择一条指令以编辑参数</div>
            <div className="inspector-dim">也可以切到「工程」页查看工程概览与对话框样式。</div>
          </div>
        ) : null}

        {tab === 'props' && primary && meta ? (
          sameType ? (
            <>
              <div className="inspector-batchbar">
                <Icon name="layers" size={13} />
                <span>
                  批量编辑 <b>{selected.length}</b> 条「{meta.label}」指令
                </span>
                <div className="spacer" />
                <Toggle value={primary.enabled} onChange={(v) => edit({ enabled: v })} />
                <IconBtn icon="trash" title="删除选中的指令" onClick={removeSelected} />
              </div>
              {timeBar}
              <NoteFields block={primary} update={edit} batchCount={selected.length} />
              {primary.type === 'camera' ? (
                <div className="inspector-hint">批量编辑镜头时，选中镜头的参数会同步为同一套。</div>
              ) : null}
              {renderFields(primary, edit, project)}
            </>
          ) : selected.length > 1 ? (
            <>
              <div className="inspector-batchbar mixed">
                <Icon name="layers" size={13} />
                <span>
                  已选中 <b>{selected.length}</b> 条不同类型的指令
                </span>
                <div className="spacer" />
                <IconBtn icon="trash" title="删除选中的指令" onClick={removeSelected} />
              </div>
              <div className="inspector-hint">
                批量编辑只对同类型指令生效。点击下面的类型分组可只选中该类型，再统一修改参数。
              </div>
              <div className="inspector-type-groups">
                {groups.map(([type, list]) => (
                  <button
                    type="button"
                    key={type}
                    className="inspector-type-group"
                    onClick={() => selectBlocks(list.map((b) => b.id))}
                  >
                    <span className="inspector-type-dot" style={{ background: BLOCK_META[type].color }} />
                    <Icon name={BLOCK_META[type].icon} size={13} />
                    <span>{BLOCK_META[type].label}</span>
                    <span className="badge">×{list.length}</span>
                  </button>
                ))}
              </div>
              <div className="row gap-6" style={{ marginTop: 10 }}>
                <Btn variant="danger" icon="trash" onClick={removeSelected}>
                  删除全部
                </Btn>
                <Btn variant="ghost" icon="x" onClick={() => selectBlocks([])}>
                  取消选择
                </Btn>
              </div>
            </>
          ) : (
            <>
              <div className="inspector-head">
                <span
                  className="inspector-icon"
                  style={{ color: meta.color, background: meta.color + '22', borderColor: meta.color + '55' }}
                >
                  <Icon name={meta.icon} size={16} />
                </span>
                <div className="inspector-head-main">
                  <div className="inspector-title-row">
                    <span className="inspector-title">{meta.label}</span>
                    <span className="inspector-dot" style={{ background: meta.color, color: meta.color }} />
                    <span className="badge">{meta.category}</span>
                    <div className="spacer" />
                    <Toggle value={primary.enabled} onChange={(v) => edit({ enabled: v })} />
                    <IconBtn icon="trash" title="删除指令 (Delete)" onClick={removeSelected} />
                  </div>
                  <div className="inspector-sub">{meta.summary}</div>
                </div>
              </div>
              {timeBar}
              <NoteFields block={primary} update={edit} />
              {renderFields(primary, edit, project)}
            </>
          )
        ) : null}
      </div>
    </div>
  );
}

function renderFields(block: Block, update: (patch: Partial<Block>) => void, project: Project) {
  switch (block.type) {
    case 'dialogue':
      return <DialogueFields block={block} update={update} project={project} />;
    case 'narration':
      return <NarrationFields block={block} update={update} project={project} />;
    case 'paragraph':
      return <ParagraphFields block={block} update={update} project={project} />;
    case 'comment':
      return <CommentFields block={block} update={update} />;
    case 'closeDialogue':
      return <CloseDialogueFields />;
    case 'scene':
      return <SceneFields block={block} update={update} project={project} />;
    case 'showCharacter':
      return <ShowCharacterFields block={block} update={update} project={project} />;
    case 'updateCharacter':
      return <UpdateCharacterFields block={block} update={update} project={project} />;
    case 'removeCharacter':
      return <RemoveCharacterFields block={block} update={update} project={project} />;
    case 'camera':
      return <CameraFields block={block} update={update} />;
    case 'sound':
      return <SoundFields block={block} update={update} project={project} />;
    case 'stopSound':
      return <StopSoundFields block={block} update={update} project={project} />;
    case 'curtain':
      return <CurtainFields block={block} update={update} />;
    case 'particle':
      return <ParticleFields block={block} update={update} />;
    case 'video':
      return <VideoFields block={block} update={update} project={project} />;
    case 'illustration':
      return <IllustrationFields block={block} update={update} project={project} />;
    case 'floatingText':
      return <FloatingTextFields block={block} update={update} />;
    case 'wait':
      return <WaitFields block={block} update={update} />;
    default:
      return null;
  }
}
