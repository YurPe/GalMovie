import React, { useMemo, useState } from 'react';
import { findAsset, useStore } from '../../store/useProject';
import type { Asset, SceneBlock, TransitionType } from '../../types/project';
import { fmtDur, fmtTime } from '../../utils/format';
import { Btn, Empty, Icon, IconBtn, Modal, NumberInput, Select } from '../ui';
import '../../styles/managers.css';

const TRANSITIONS: { value: TransitionType; label: string }[] = [
  { value: 'cut', label: '硬切' },
  { value: 'fade', label: '淡入淡出' },
  { value: 'crossfade', label: '交叉淡化' },
  { value: 'wipeLeft', label: '向左擦除' },
  { value: 'wipeRight', label: '向右擦除' },
  { value: 'wipeUp', label: '向上擦除' },
  { value: 'iris', label: '光圈' },
  { value: 'blur', label: '模糊' },
];

function transitionLabel(t: TransitionType): string {
  return TRANSITIONS.find((x) => x.value === t)?.label ?? t;
}

// ---------------------------------------------------------------------------
// 场景管理
// ---------------------------------------------------------------------------

export function SceneManager({ onClose }: { onClose: () => void }) {
  const project = useStore((s) => s.project);
  const playhead = useStore((s) => s.ui.playhead);
  const addBlock = useStore((s) => s.addBlock);
  const updateBlock = useStore((s) => s.updateBlock);
  const removeBlocks = useStore((s) => s.removeBlocks);
  const selectBlocks = useStore((s) => s.selectBlocks);
  const setPlayhead = useStore((s) => s.setPlayhead);
  const setPlaying = useStore((s) => s.setPlaying);
  const toast = useStore((s) => s.toast);

  const [query, setQuery] = useState('');
  const [preview, setPreview] = useState<Asset | null>(null);

  const backgrounds = useMemo(() => {
    const q = query.trim().toLowerCase();
    return project.assets.filter((a) => a.kind === 'image' && (!q || a.name.toLowerCase().includes(q)));
  }, [project.assets, query]);

  const scenes = useMemo(() => {
    const list = project.blocks.filter((b): b is SceneBlock => b.type === 'scene');
    return list.sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
  }, [project.blocks]);

  const selectedIds = useStore((s) => s.ui.selectedBlockIds);

  /** 每个背景被多少条场景指令使用 */
  const usage = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of scenes) {
      if (!s.bgAssetId) continue;
      map.set(s.bgAssetId, (map.get(s.bgAssetId) ?? 0) + 1);
    }
    return map;
  }, [scenes]);

  const locate = (s: SceneBlock) => {
    setPlaying(false);
    setPlayhead(s.start);
    selectBlocks([s.id]);
  };

  const insertSceneWithBg = (a: Asset) => {
    setPlaying(false);
    const b = addBlock('scene', { start: playhead });
    updateBlock(b.id, {
      bgAssetId: a.id,
      transition: 'fade',
      transitionDur: 1,
      dur: 1,
      color: project.defaultBgColor,
    } as Partial<SceneBlock>);
    selectBlocks([b.id]);
    toast(`已在 ${fmtTime(playhead)} 插入场景：${a.name}`, 'ok');
  };

  const createScene = () => {
    setPlaying(false);
    const b = addBlock('scene', { start: playhead });
    updateBlock(b.id, {
      transition: 'fade',
      transitionDur: 1,
      dur: 1,
      color: project.defaultBgColor,
    } as Partial<SceneBlock>);
    selectBlocks([b.id]);
    toast('已插入空场景：在右侧时间线选择背景，或在检查器里设置纯色', 'ok');
  };

  return (
    <Modal
      title={
        <span className="row gap-8">
          场景管理
          <span className="badge">{scenes.length} 条场景指令</span>
          <span className="badge">{project.assets.filter((a) => a.kind === 'image').length} 张背景图</span>
        </span>
      }
      icon="layers"
      width={1080}
      height={720}
      onClose={onClose}
      footer={
        <>
          <span className="cm-foot-hint">
            <Icon name="info" size={13} /> 场景之间会做转场；第一个场景之前的内容使用工程默认背景色
          </span>
          <span className="scn-default-color" title={`工程默认背景色 ${project.defaultBgColor}`}>
            <span className="scn-chip" style={{ background: project.defaultBgColor }} />
            <span className="mono">{project.defaultBgColor}</span>
          </span>
          <div className="spacer" />
          <span className="cm-foot-stat">
            场景 <b>{scenes.length}</b> · 播放头 <b className="mono">{fmtTime(playhead)}</b>
          </span>
          <Btn variant="primary" icon="check" onClick={onClose}>
            完成
          </Btn>
        </>
      }
    >
      <div className="scn-root">
        {/* ---------------- 左：可用背景 ---------------- */}
        <div className="scn-main">
          <div className="scn-head">
            <span className="cm-sec-title">可用背景</span>
            <span className="badge">{project.assets.filter((a) => a.kind === 'image').length}</span>
            <div className="am-search">
              <Icon name="search" size={13} />
              <input value={query} placeholder="按名称搜索背景图…" onChange={(e) => setQuery(e.target.value)} />
              {query && <IconBtn icon="x" size={12} title="清空搜索" onClick={() => setQuery('')} />}
            </div>
            <div className="spacer" />
            <Btn variant="primary" icon="plus" onClick={createScene}>
              新建场景
            </Btn>
          </div>
          <div className="scn-hint">
            <Icon name="info" size={13} />
            <span>
              场景 = 一条 scene 指令（背景 + 转场）。双击背景可预览大图；点击「插入场景」会在播放头处新建一条场景指令。
            </span>
          </div>
          <div className="scn-bg-grid scroll">
            {backgrounds.map((a) => {
              const used = usage.get(a.id) ?? 0;
              return (
                <div
                  key={a.id}
                  className="scn-bg"
                  onDoubleClick={() => setPreview(a)}
                  title="双击预览大图"
                >
                  <div className="scn-bg-thumb">
                    {a.url ? (
                      <img src={a.url} alt={a.name} draggable={false} />
                    ) : (
                      <div className="scn-bg-missing">
                        <Icon name="image" size={20} />
                        <span>文件缺失</span>
                      </div>
                    )}
                    {used > 0 && (
                      <span className="scn-bg-used" title={`被 ${used} 条场景指令使用`}>
                        <Icon name="layers" size={11} /> {used}
                      </span>
                    )}
                    <div className="scn-bg-hover">
                      <Btn size="sm" variant="primary" icon="plus" onClick={() => insertSceneWithBg(a)}>
                        插入场景
                      </Btn>
                      <IconBtn icon="maximize" size={13} title="预览大图" onClick={() => setPreview(a)} />
                    </div>
                  </div>
                  <div className="scn-bg-name ellipsis" title={a.name}>
                    {a.name}
                  </div>
                  <div className="scn-bg-meta mono">
                    {a.width ?? '?'}×{a.height ?? '?'}
                  </div>
                </div>
              );
            })}
            {backgrounds.length === 0 && (
              <div className="scn-bg-empty">
                <Empty icon="image">
                  {project.assets.some((a) => a.kind === 'image') ? (
                    <>
                      没有匹配的背景图
                      <br />
                      换个关键词试试
                    </>
                  ) : (
                    <>
                      还没有背景图
                      <br />
                      先到「资产管理」导入图片
                    </>
                  )}
                </Empty>
              </div>
            )}
          </div>
        </div>

        {/* ---------------- 右：场景时间线 ---------------- */}
        <aside className="scn-side">
          <div className="scn-side-head">
            <Icon name="timeline" size={13} />
            <span className="cm-sec-title">场景时间线</span>
            <span className="badge">{scenes.length}</span>
            <div className="spacer" />
            <span className="dim mono">按开始时间排序</span>
          </div>
          <div className="scn-list scroll">
            {scenes.map((s, i) => {
              const bg = findAsset(project, s.bgAssetId);
              const on = selectedIds.includes(s.id);
              const next = scenes[i + 1];
              const gap = next ? Math.max(0, next.start - (s.start + Math.max(s.dur, 0))) : 0;
              return (
                <div key={s.id} className={'scn-row' + (on ? ' on' : '')} onClick={() => locate(s)}>
                  <div className="scn-row-idx mono">{i + 1}</div>
                  <div className="scn-row-thumb">
                    {bg?.url ? (
                      <img src={bg.url} alt="" draggable={false} />
                    ) : (
                      <span className="scn-row-color" style={{ background: s.color || project.defaultBgColor }} />
                    )}
                  </div>
                  <div className="scn-row-main">
                    <div className="scn-row-title ellipsis" title={bg?.name ?? '纯色场景'}>
                      {bg?.name ?? '纯色场景'}
                      {!s.enabled && <span className="badge scn-badge-off">已停用</span>}
                    </div>
                    <div className="scn-row-sub mono">
                      {fmtTime(s.start)} · {transitionLabel(s.transition)} {fmtDur(s.transitionDur)} · 停留 {fmtDur(s.dur)}
                      {gap > 0.01 ? ` · 空档 ${fmtDur(gap)}` : ''}
                    </div>
                    <div className="scn-row-controls" onClick={(e) => e.stopPropagation()}>
                      <div className="scn-ctl">
                        <label>转场</label>
                        <Select<TransitionType>
                          value={s.transition}
                          options={TRANSITIONS}
                          onChange={(v) => updateBlock(s.id, { transition: v } as Partial<SceneBlock>)}
                        />
                      </div>
                      <div className="scn-ctl scn-ctl-num">
                        <label>转场时长</label>
                        <NumberInput
                          value={s.transitionDur}
                          min={0}
                          max={20}
                          step={0.1}
                          precision={2}
                          suffix="s"
                          onChange={(v) => updateBlock(s.id, { transitionDur: v } as Partial<SceneBlock>)}
                        />
                      </div>
                      <div className="scn-ctl scn-ctl-num">
                        <label>停留</label>
                        <NumberInput
                          value={s.dur}
                          min={0}
                          max={120}
                          step={0.1}
                          precision={2}
                          suffix="s"
                          onChange={(v) => updateBlock(s.id, { dur: v } as Partial<SceneBlock>)}
                        />
                      </div>
                    </div>
                  </div>
                  <IconBtn
                    icon="trash"
                    size={13}
                    title="删除这条场景指令"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeBlocks([s.id]);
                      toast('已删除场景指令', 'ok');
                    }}
                  />
                </div>
              );
            })}
            {scenes.length === 0 && (
              <Empty icon="layers">
                还没有场景指令
                <br />
                在左侧点击「插入场景」，或新建一条空场景
              </Empty>
            )}
          </div>
          <div className="scn-side-foot">
            <div className="scn-legend">
              <span className="scn-legend-line" />
              <span>场景之间的空档会沿用上一张背景；第一条场景之前使用默认背景色</span>
            </div>
            <div className="scn-legend">
              <span className="scn-chip" style={{ background: project.defaultBgColor }} />
              <span className="mono">{project.defaultBgColor}</span>
              <span className="dim">工程默认背景</span>
            </div>
          </div>
        </aside>

        {/* ---------------- 大图预览 ---------------- */}
        {preview && (
          <div
            className="cm-overlay"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setPreview(null);
            }}
          >
            <div className="cm-sheet scn-preview-sheet">
              <div className="cm-sheet-head">
                <Icon name="image" size={15} />
                <span className="cm-sheet-title ellipsis">{preview.name}</span>
                <span className="badge mono">
                  {preview.width ?? '?'}×{preview.height ?? '?'}
                </span>
                <span className="badge">{preview.size ? `${Math.round(preview.size / 1024)} KB` : '—'}</span>
                <div className="spacer" />
                <Btn size="sm" variant="primary" icon="plus" onClick={() => { insertSceneWithBg(preview); setPreview(null); }}>
                  插入场景
                </Btn>
                <IconBtn icon="x" onClick={() => setPreview(null)} title="关闭" />
              </div>
              <div className="scn-preview-body">
                {preview.url ? <img src={preview.url} alt={preview.name} draggable={false} /> : <Empty icon="image">文件缺失</Empty>}
              </div>
              <div className="cm-sheet-foot">
                <span className="dim">双击背景卡片可再次打开大图预览</span>
                <div className="spacer" />
                <Btn onClick={() => setPreview(null)}>关闭</Btn>
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
