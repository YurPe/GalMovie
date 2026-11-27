import React, { useEffect, useMemo, useRef, useState } from 'react';
import { findAsset, findDistance, findPosition, useStore } from '../../store/useProject';
import type { Character, CharacterSprite, Project } from '../../types/project';
import { uid } from '../../types/defaults';
import { pickFiles, importAssetFiles } from '../../app/assetImport';
import { saveProjectJson } from '../../utils/persist';
import { Btn, ColorInput, Empty, Icon, IconBtn, Modal, NumberInput, Select, Slider, Toggle } from '../ui';
import '../../styles/managers.css';

// ---------------------------------------------------------------------------
// 工具
// ---------------------------------------------------------------------------

/** 「雨音_微笑.png」→「微笑」；没有下划线时取文件名 */
function exprNameFromFile(filename: string): string {
  const base = filename.replace(/\.[^.]+$/, '').trim();
  const parts = base.split(/[_\-—·\s]+/).filter(Boolean);
  const tail = parts.length > 1 ? parts[parts.length - 1] : base;
  return (tail || base || '表情').trim();
}

function uniqueExprName(sprites: CharacterSprite[], base: string): string {
  const used = new Set(sprites.map((s) => s.exprName));
  if (!used.has(base)) return base;
  let i = 2;
  while (used.has(`${base} ${i}`)) i++;
  return `${base} ${i}`;
}

function characterRefCount(project: Project, characterId: string): number {
  let n = 0;
  for (const b of project.blocks) {
    if (
      (b.type === 'dialogue' || b.type === 'showCharacter' || b.type === 'updateCharacter' || b.type === 'removeCharacter') &&
      b.characterId === characterId
    ) {
      n++;
    }
  }
  return n;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}

// ---------------------------------------------------------------------------
// 角色管理
// ---------------------------------------------------------------------------

export function CharacterManager({ onClose }: { onClose: () => void }) {
  const project = useStore((s) => s.project);
  const setUI = useStore((s) => s.setUI);
  const addCharacter = useStore((s) => s.addCharacter);
  const updateCharacter = useStore((s) => s.updateCharacter);
  const removeCharacter = useStore((s) => s.removeCharacter);
  const addSprite = useStore((s) => s.addSprite);
  const updateSprite = useStore((s) => s.updateSprite);
  const removeSprite = useStore((s) => s.removeSprite);
  const reorderSprites = useStore((s) => s.reorderSprites);
  const toast = useStore((s) => s.toast);

  const [activeId, setActiveId] = useState<string | undefined>(() => useStore.getState().ui.selectedCharacterId);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string; refs: number } | null>(null);
  const [editingSpriteId, setEditingSpriteId] = useState<string | null>(null);
  const [spriteDraft, setSpriteDraft] = useState('');
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dropIdx, setDropIdx] = useState<number | null>(null);
  const [charDragIdx, setCharDragIdx] = useState<number | null>(null);
  const [charDropIdx, setCharDropIdx] = useState<number | null>(null);
  const [cropId, setCropId] = useState<string | null>(null);
  const [pickOpen, setPickOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [previewSpriteId, setPreviewSpriteId] = useState<string | undefined>(undefined);

  const characters = project.characters;
  const active = characters.find((c) => c.id === activeId) ?? characters[0];
  const activeRefs = active ? characterRefCount(project, active.id) : 0;
  const spriteCount = characters.reduce((n, c) => n + c.sprites.length, 0);
  const activeSprite = active
    ? active.sprites.find((s) => s.id === previewSpriteId) ??
      active.sprites.find((s) => s.id === active.defaultSpriteId) ??
      active.sprites[0]
    : undefined;
  const cropSprite = active && cropId ? active.sprites.find((s) => s.id === cropId) : undefined;

  // 切换角色时重置本地预览/编辑状态
  useEffect(() => {
    setPreviewSpriteId(undefined);
    setEditingSpriteId(null);
    setDragIdx(null);
    setDropIdx(null);
    setPickOpen(false);
    setCropId(null);
  }, [active?.id]);

  // 右键菜单：点击任意位置关闭
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener('mousedown', close);
    window.addEventListener('blur', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('blur', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [menu]);

  const selectCharacter = (id: string) => {
    setActiveId(id);
    setUI({ selectedCharacterId: id });
  };

  const createCharacter = () => {
    const c = addCharacter();
    setActiveId(c.id);
    toast(`已新建角色「${c.name}」`, 'ok');
  };

  const duplicateCharacter = (ch: Character) => {
    const defaultIdx = ch.sprites.findIndex((s) => s.id === ch.defaultSpriteId);
    const sprites = ch.sprites.map((s) => ({ ...s, id: uid('spr') }));
    const copy = addCharacter({
      name: `${ch.name} 副本`,
      color: ch.color,
      baseHeightRatio: ch.baseHeightRatio,
      sprites,
      showAvatar: ch.showAvatar,
      flip: ch.flip,
      note: ch.note,
      dialogueStyleId: ch.dialogueStyleId,
      defaultDistanceId: ch.defaultDistanceId,
      defaultPositionId: ch.defaultPositionId,
      defaultSpriteId: defaultIdx >= 0 ? sprites[defaultIdx].id : sprites[0]?.id,
    });
    setActiveId(copy.id);
    toast(`已复制角色「${ch.name}」`, 'ok');
  };

  /** Store 暂未提供 reorderCharacters：最小侵入地重排，并手动补历史与存档 */
  const reorderCharacters = (from: number, to: number) => {
    const st = useStore.getState();
    const total = st.project.characters.length;
    if (from === to || from < 0 || to < 0 || from >= total || to >= total) return;
    const chars = [...st.project.characters];
    const [moved] = chars.splice(from, 1);
    if (!moved) return;
    chars.splice(to, 0, moved);
    const next: Project = { ...st.project, characters: chars, updatedAt: Date.now() };
    useStore.setState({
      project: next,
      past: [...st.past, st.project].slice(-120),
      future: [],
      savedAt: Date.now(),
    });
    void saveProjectJson(JSON.stringify(next)).catch(() => undefined);
  };

  const moveCharacter = (id: string, dir: -1 | 1) => {
    const st = useStore.getState();
    const idx = st.project.characters.findIndex((c) => c.id === id);
    if (idx < 0) return;
    reorderCharacters(idx, idx + dir);
  };

  const requestDelete = (ch: Character) => {
    setPendingDelete({ id: ch.id, name: ch.name || '未命名角色', refs: characterRefCount(project, ch.id) });
  };

  const confirmDelete = () => {
    if (!pendingDelete) return;
    removeCharacter(pendingDelete.id);
    toast(`已删除角色「${pendingDelete.name}」`, 'ok');
    setPendingDelete(null);
  };

  const changeDistance = (distanceId: string) => {
    if (!active) return;
    const d = findDistance(project, distanceId);
    const pos = d.positions[Math.floor(d.positions.length / 2)] ?? d.positions[0];
    updateCharacter(active.id, { defaultDistanceId: d.id, defaultPositionId: pos?.id ?? '' });
  };

  const commitSpriteName = () => {
    if (!active || !editingSpriteId) return;
    const name = spriteDraft.trim();
    if (name) updateSprite(active.id, editingSpriteId, { exprName: name });
    setEditingSpriteId(null);
  };

  const importLocal = async () => {
    if (!active || importing) return;
    const files = await pickFiles('image/*');
    if (!files.length) return;
    setImporting(true);
    try {
      const created = await importAssetFiles(files);
      let sprites = active.sprites;
      for (const a of created) {
        const name = uniqueExprName(sprites, exprNameFromFile(a.name));
        addSprite(active.id, { exprName: name, assetId: a.id });
        sprites = [...sprites, { id: `tmp-${a.id}`, exprName: name, assetId: a.id }];
      }
      if (created.length) toast(`已添加 ${created.length} 个表情差分`, 'ok');
    } catch {
      toast('导入失败：无法读取这些图片', 'warn');
    } finally {
      setImporting(false);
    }
  };

  const distanceOptions = project.distances.map((d) => ({ value: d.id, label: `${d.name} ×${d.scale}` }));
  const activeDistance = active ? findDistance(project, active.defaultDistanceId) : project.distances[0];
  const positionOptions = activeDistance ? activeDistance.positions.map((p) => ({ value: p.id, label: p.name })) : [];

  return (
    <Modal
      title={
        <span className="row gap-8">
          角色管理
          <span className="badge">{characters.length} 个角色</span>
          <span className="badge">{spriteCount} 个差分表情</span>
        </span>
      }
      icon="users"
      width={1080}
      height={720}
      onClose={onClose}
      footer={
        <>
          <span className="cm-foot-hint">
            <Icon name="info" size={13} /> 右键角色可复制 / 排序 / 删除；拖动表情缩略图可排序，双击表情名可重命名
          </span>
          <div className="spacer" />
          <span className="cm-foot-stat">
            角色 <b>{characters.length}</b> · 表情 <b>{spriteCount}</b>
          </span>
          <Btn variant="primary" icon="check" onClick={onClose}>
            完成
          </Btn>
        </>
      }
    >
      <div className="cm-root">
        {/* ---------------- 左：角色列表 ---------------- */}
        <aside className="cm-list">
          <div className="cm-list-head">
            <span className="cm-list-title">角色</span>
            <span className="badge">{characters.length}</span>
            <div className="spacer" />
            <Btn size="sm" variant="primary" icon="plus" onClick={createCharacter}>
              新建
            </Btn>
          </div>
          <div className="cm-list-scroll">
            {characters.map((ch, i) => {
              const on = active?.id === ch.id;
              const cls = [
                'cm-char',
                on ? 'on' : '',
                charDragIdx === i ? 'dragging' : '',
                charDropIdx === i && charDragIdx !== null && charDragIdx !== i ? 'drop-target' : '',
              ]
                .join(' ')
                .trim();
              return (
                <div
                  key={ch.id}
                  className={cls}
                  draggable
                  onClick={() => selectCharacter(ch.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    selectCharacter(ch.id);
                    setMenu({ id: ch.id, x: e.clientX, y: e.clientY });
                  }}
                  onDragStart={(e) => {
                    setCharDragIdx(i);
                    e.dataTransfer.effectAllowed = 'move';
                    try {
                      e.dataTransfer.setData('text/plain', ch.id);
                    } catch {
                      /* ignore */
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (charDropIdx !== i) setCharDropIdx(i);
                  }}
                  onDragLeave={() => setCharDropIdx((cur) => (cur === i ? null : cur))}
                  onDrop={(e) => {
                    e.preventDefault();
                    const from = charDragIdx;
                    setCharDragIdx(null);
                    setCharDropIdx(null);
                    if (from != null && from !== i) reorderCharacters(from, i);
                  }}
                  onDragEnd={() => {
                    setCharDragIdx(null);
                    setCharDropIdx(null);
                  }}
                  title={`${ch.name} · ${ch.sprites.length} 个表情（拖动可排序）`}
                >
                  <span className="cm-dot" style={{ background: ch.color }} />
                  <div className="cm-char-meta">
                    <div className="cm-char-name ellipsis">{ch.name || '未命名角色'}</div>
                    <div className="cm-char-sub">
                      {ch.sprites.length} 个表情 · {findDistance(project, ch.defaultDistanceId).name}
                    </div>
                  </div>
                  <div className="cm-char-actions">
                    <IconBtn
                      icon="copy"
                      size={13}
                      title="复制角色"
                      onClick={(e) => {
                        e.stopPropagation();
                        duplicateCharacter(ch);
                      }}
                    />
                    <IconBtn
                      icon="trash"
                      size={13}
                      title="删除角色"
                      onClick={(e) => {
                        e.stopPropagation();
                        requestDelete(ch);
                      }}
                    />
                  </div>
                </div>
              );
            })}
            {characters.length === 0 && (
              <div className="cm-list-empty">
                <Icon name="users" size={22} />
                <div>还没有角色</div>
                <Btn size="sm" icon="plus" onClick={createCharacter}>
                  新建角色
                </Btn>
              </div>
            )}
          </div>
          <div className="cm-list-foot">
            <span className="dim">拖动角色可排序 · 右键复制 / 删除 · 点击切换当前角色</span>
          </div>
        </aside>

        {/* ---------------- 中：角色详情 ---------------- */}
        <section className="cm-detail">
          {!active ? (
            <Empty icon="users">
              还没有角色
              <br />
              先新建一个角色，再导入立绘差分
              <Btn size="sm" variant="primary" icon="plus" style={{ marginTop: 10 }} onClick={createCharacter}>
                新建角色
              </Btn>
            </Empty>
          ) : (
            <div className="cm-detail-scroll">
              {/* 基本信息 */}
              <div className="cm-sec">
                <div className="cm-sec-head">
                  <Icon name="settings" size={13} />
                  <span className="cm-sec-title">基本信息</span>
                  <span className="badge">{activeRefs} 条引用</span>
                  <span className="badge">{active.sprites.length} 个表情</span>
                </div>
                <div className="cm-form-grid">
                  <div className="cm-field">
                    <label className="cm-label">角色名</label>
                    <CharacterNameEditor
                      key={active.id}
                      value={active.name}
                      onCommit={(v) => updateCharacter(active.id, { name: v })}
                    />
                  </div>
                  <div className="cm-field">
                    <label className="cm-label">主题色</label>
                    <ColorInput value={active.color} onChange={(v) => updateCharacter(active.id, { color: v })} />
                  </div>
                  <div className="cm-field">
                    <label className="cm-label">默认距离</label>
                    <Select value={active.defaultDistanceId} options={distanceOptions} onChange={changeDistance} />
                  </div>
                  <div className="cm-field">
                    <label className="cm-label">默认位置</label>
                    <Select
                      value={active.defaultPositionId}
                      options={positionOptions}
                      onChange={(v) => updateCharacter(active.id, { defaultPositionId: v })}
                    />
                  </div>
                  <div className="cm-field span-2">
                    <label className="cm-label">
                      基准立绘高度
                      <span className="hint">1 = 立绘高度等于画面高度；宽度按素材宽高比自动计算</span>
                    </label>
                    <div className="cm-slider-row">
                      <Slider
                        value={active.baseHeightRatio}
                        min={0.2}
                        max={1.5}
                        step={0.01}
                        onChange={(v) => updateCharacter(active.id, { baseHeightRatio: v })}
                      />
                      <div className="cm-slider-num">
                        <NumberInput
                          value={active.baseHeightRatio}
                          min={0.2}
                          max={1.5}
                          step={0.01}
                          precision={2}
                          suffix="×"
                          onChange={(v) => updateCharacter(active.id, { baseHeightRatio: v })}
                        />
                      </div>
                      <span className="badge accent">{Math.round(active.baseHeightRatio * 100)}%</span>
                    </div>
                  </div>
                  <div className="cm-field span-2">
                    <label className="cm-label">专属对话框</label>
                    <Select
                      value={active.dialogueStyleId ?? ''}
                      options={[
                        { value: '', label: '跟随工程默认对话框' },
                        ...project.dialogueStyles.map((s) => ({ value: s.id, label: s.name })),
                      ]}
                      onChange={(v) => updateCharacter(active.id, { dialogueStyleId: v || undefined })}
                    />
                  </div>
                  <div className="cm-field span-2">
                    <label className="cm-label">舞台设置</label>
                    <div className="cm-toggles">
                      <Toggle
                        value={active.flip}
                        onChange={(v) => updateCharacter(active.id, { flip: v })}
                        label="立绘左右翻转"
                      />
                      <Toggle
                        value={active.showAvatar}
                        onChange={(v) => updateCharacter(active.id, { showAvatar: v })}
                        label="显示对白头像"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* 差分表情 */}
              <div className="cm-sec cm-sec-sprite">
                <div className="cm-sec-head">
                  <Icon name="image" size={13} />
                  <span className="cm-sec-title">差分表情</span>
                  <span className="badge">{active.sprites.length}</span>
                  <div className="spacer" />
                  <Btn size="sm" icon="upload" disabled={importing} onClick={() => void importLocal()}>
                    {importing ? '导入中…' : '从本地导入'}
                  </Btn>
                  <Btn size="sm" icon="image" onClick={() => setPickOpen(true)}>
                    从项目素材添加
                  </Btn>
                </div>
                <div className="cm-sprite-hint">
                  缩略图拖动排序 · 双击表情名重命名 · 点击星标设为默认表情 · 剪刀标记为头像裁剪
                </div>
                <div className="cm-sprite-grid">
                  {active.sprites.map((s, i) => {
                    const asset = findAsset(project, s.assetId);
                    const on = activeSprite?.id === s.id;
                    const isDefault = active.defaultSpriteId === s.id;
                    const cls = [
                      'cm-sprite',
                      on ? 'on' : '',
                      dragIdx === i ? 'dragging' : '',
                      dropIdx === i && dragIdx !== null && dragIdx !== i ? 'drop-target' : '',
                    ]
                      .join(' ')
                      .trim();
                    return (
                      <div
                        key={s.id}
                        className={cls}
                        draggable={editingSpriteId !== s.id}
                        onClick={() => setPreviewSpriteId(s.id)}
                        onDoubleClick={() => {
                          setEditingSpriteId(s.id);
                          setSpriteDraft(s.exprName);
                        }}
                        onDragStart={(e) => {
                          setDragIdx(i);
                          e.dataTransfer.effectAllowed = 'move';
                          try {
                            e.dataTransfer.setData('text/plain', s.id);
                          } catch {
                            /* ignore */
                          }
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (dropIdx !== i) setDropIdx(i);
                        }}
                        onDragLeave={() => setDropIdx((cur) => (cur === i ? null : cur))}
                        onDrop={(e) => {
                          e.preventDefault();
                          const from = dragIdx;
                          setDragIdx(null);
                          setDropIdx(null);
                          if (from != null && from !== i) reorderSprites(active.id, from, i);
                        }}
                        onDragEnd={() => {
                          setDragIdx(null);
                          setDropIdx(null);
                        }}
                      >
                        <div className="cm-sprite-thumb">
                          {asset?.url ? (
                            <img src={asset.url} alt={s.exprName} draggable={false} />
                          ) : (
                            <div className="cm-sprite-missing">
                              <Icon name="image" size={18} />
                              <span>素材缺失</span>
                            </div>
                          )}
                          <button
                            className={'cm-star' + (isDefault ? ' on' : '')}
                            title={isDefault ? '当前默认表情' : '设为默认表情'}
                            onClick={(e) => {
                              e.stopPropagation();
                              updateCharacter(active.id, { defaultSpriteId: s.id });
                            }}
                          >
                            {isDefault ? (
                              <Icon name="star" size={13} fill="currentColor" />
                            ) : (
                              <Icon name="star" size={13} />
                            )}
                          </button>
                          <div className="cm-sprite-actions">
                            <IconBtn
                              icon="crop"
                              size={13}
                              title="头像裁剪"
                              onClick={(e) => {
                                e.stopPropagation();
                                setCropId(s.id);
                              }}
                            />
                            <IconBtn
                              icon="trash"
                              size={13}
                              title="删除这个表情"
                              onClick={(e) => {
                                e.stopPropagation();
                                removeSprite(active.id, s.id);
                                toast(`已删除表情「${s.exprName}」`, 'ok');
                              }}
                            />
                          </div>
                          {s.heightRatio != null && <span className="cm-sprite-badge">×{s.heightRatio}</span>}
                        </div>
                        <div className="cm-sprite-foot">
                          {editingSpriteId === s.id ? (
                            <input
                              className="cm-sprite-input"
                              autoFocus
                              value={spriteDraft}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => setSpriteDraft(e.target.value)}
                              onBlur={commitSpriteName}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitSpriteName();
                                if (e.key === 'Escape') setEditingSpriteId(null);
                              }}
                            />
                          ) : (
                            <span className="cm-sprite-name ellipsis" title={s.exprName}>
                              {s.exprName}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {active.sprites.length === 0 && (
                    <div className="cm-sprite-empty">
                      <Icon name="image" size={22} />
                      <div>还没有差分表情</div>
                      <div className="dim">从本地导入立绘图片；文件名「角色_表情.png」会自动取表情名</div>
                      <div className="row gap-6">
                        <Btn size="sm" icon="upload" onClick={() => void importLocal()}>
                          从本地导入
                        </Btn>
                        <Btn size="sm" icon="image" onClick={() => setPickOpen(true)}>
                          从项目素材添加
                        </Btn>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* ---------------- 右：实时预览 ---------------- */}
        <aside className="cm-preview">
          {active ? (
            <CharacterPreview
              key={active.id}
              character={active}
              spriteId={activeSprite?.id}
              onSpriteChange={setPreviewSpriteId}
            />
          ) : (
            <div className="cm-preview-empty">
              <Icon name="eye" size={22} />
              <span>选择角色后在这里预览立绘</span>
            </div>
          )}
        </aside>

        {/* ---------------- 右键菜单 ---------------- */}
        {menu &&
          (() => {
            const ch = characters.find((c) => c.id === menu.id);
            if (!ch) return null;
            const idx = characters.findIndex((c) => c.id === menu.id);
            return (
              <div
                className="cm-menu"
                style={{ left: menu.x, top: menu.y }}
                onMouseDown={(e) => e.stopPropagation()}
                onContextMenu={(e) => e.preventDefault()}
              >
                <button
                  className="cm-menu-item"
                  onClick={() => {
                    duplicateCharacter(ch);
                    setMenu(null);
                  }}
                >
                  <Icon name="copy" size={13} /> 复制角色
                </button>
                <button
                  className="cm-menu-item"
                  disabled={idx <= 0}
                  onClick={() => {
                    moveCharacter(ch.id, -1);
                    setMenu(null);
                  }}
                >
                  <Icon name="chevronUp" size={13} /> 上移
                </button>
                <button
                  className="cm-menu-item"
                  disabled={idx >= characters.length - 1}
                  onClick={() => {
                    moveCharacter(ch.id, 1);
                    setMenu(null);
                  }}
                >
                  <Icon name="chevronDown" size={13} /> 下移
                </button>
                <div className="cm-menu-sep" />
                <button
                  className="cm-menu-item danger"
                  onClick={() => {
                    requestDelete(ch);
                    setMenu(null);
                  }}
                >
                  <Icon name="trash" size={13} /> 删除角色
                </button>
              </div>
            );
          })()}

        {/* ---------------- 删除确认 ---------------- */}
        {pendingDelete && (
          <div
            className="cm-overlay"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setPendingDelete(null);
            }}
          >
            <div className="cm-dialog">
              <div className="cm-dialog-head">
                <Icon name="alert" size={16} /> 删除角色
              </div>
              <div className="cm-dialog-body">
                确定删除角色「<b>{pendingDelete.name}</b>」吗？
                {pendingDelete.refs > 0 ? (
                  <div className="cm-dialog-warn">
                    该角色正在被 <b>{pendingDelete.refs}</b> 条 Block 引用；删除后这些 Block 的角色引用会被清空，需要在检查器里重新指定。
                  </div>
                ) : (
                  <div className="dim">该角色没有被任何 Block 引用。</div>
                )}
              </div>
              <div className="cm-dialog-foot">
                <Btn onClick={() => setPendingDelete(null)}>取消</Btn>
                <Btn variant="danger" icon="trash" onClick={confirmDelete}>
                  删除角色
                </Btn>
              </div>
            </div>
          </div>
        )}

        {/* ---------------- 素材选择 ---------------- */}
        {active && pickOpen && <SpritePickerOverlay character={active} onClose={() => setPickOpen(false)} />}

        {/* ---------------- 头像裁剪 ---------------- */}
        {active && cropSprite && (
          <SpriteCropOverlay character={active} sprite={cropSprite} onClose={() => setCropId(null)} />
        )}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// 角色名编辑（本地草稿，失焦/回车时提交，避免逐字写历史）
// ---------------------------------------------------------------------------

function CharacterNameEditor({ value, onCommit }: { value: string; onCommit: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <input
      className="input"
      value={draft}
      placeholder="角色名"
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        const text = draft.trim();
        if (text && text !== value) onCommit(text);
        else setDraft(value);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') {
          setDraft(value);
          (e.target as HTMLInputElement).blur();
        }
      }}
    />
  );
}

// ---------------------------------------------------------------------------
// 实时预览（16:9 画布 + 距离 × 位置 + 基准高度）
// ---------------------------------------------------------------------------

function CharacterPreview({
  character,
  spriteId,
  onSpriteChange,
}: {
  character: Character;
  spriteId?: string;
  onSpriteChange: (id: string) => void;
}) {
  const project = useStore((s) => s.project);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [distanceId, setDistanceId] = useState(character.defaultDistanceId);
  const [positionId, setPositionId] = useState(character.defaultPositionId);
  const [img, setImg] = useState<HTMLImageElement | null>(null);

  const sprite =
    character.sprites.find((s) => s.id === spriteId) ??
    character.sprites.find((s) => s.id === character.defaultSpriteId) ??
    character.sprites[0];
  const asset = sprite ? findAsset(project, sprite.assetId) : undefined;
  const url = asset?.url;
  const distance = findDistance(project, distanceId);
  const position = findPosition(project, distance.id, positionId);

  // 角色默认值变化时同步预览下拉
  useEffect(() => setDistanceId(character.defaultDistanceId), [character.defaultDistanceId]);
  useEffect(() => setPositionId(character.defaultPositionId), [character.defaultPositionId]);
  useEffect(() => {
    if (!distance.positions.some((p) => p.id === positionId)) {
      const center = distance.positions[Math.floor(distance.positions.length / 2)] ?? distance.positions[0];
      setPositionId(center?.id ?? '');
    }
  }, [distance, positionId]);

  // 加载图片
  useEffect(() => {
    setImg(null);
    if (!url) return;
    const el = new Image();
    el.onload = () => setImg(el);
    el.onerror = () => setImg(null);
    el.src = url;
    return () => {
      el.onload = null;
      el.onerror = null;
    };
  }, [url]);

  const canvasW = project.canvas.width;
  const canvasH = project.canvas.height;
  const spriteRatio = sprite?.heightRatio ?? 1;
  const finalScale = character.baseHeightRatio * distance.scale * spriteRatio;
  const aspect = img
    ? img.naturalWidth / Math.max(1, img.naturalHeight)
    : asset?.width && asset?.height
      ? asset.width / asset.height
      : 0.62;
  const finalH = canvasH * finalScale;
  const finalW = finalH * aspect;

  // 绘制 16:9 预览
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const W = 640;
    const H = 360;
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    // 背景：工程默认背景色 + 压暗
    ctx.fillStyle = project.defaultBgColor;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(4, 6, 11, 0.55)';
    ctx.fillRect(0, 0, W, H);

    // 网格
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    for (let x = 40; x < W; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, H);
      ctx.stroke();
    }
    for (let y = 40; y < H; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(W, y + 0.5);
      ctx.stroke();
    }

    // 三分线
    ctx.strokeStyle = 'rgba(124, 156, 255, 0.22)';
    ctx.setLineDash([5, 5]);
    for (const x of [W / 3, (W * 2) / 3]) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (const y of [H / 3, (H * 2) / 3]) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // 对话框占位
    const boxH = H * 0.22;
    const boxY = H - H * 0.05 - boxH;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.fillRect(W * 0.06, boxY, W * 0.88, boxH);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.13)';
    ctx.strokeRect(W * 0.06 + 0.5, boxY + 0.5, W * 0.88 - 1, boxH - 1);

    // 立绘
    if (img && sprite) {
      const dh = H * finalScale;
      const dw = dh * aspect;
      const px = position.x * W;
      const py = position.y * H;
      // 超出画布的部分用虚线标出
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = character.color;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(px - dw / 2, py - dh / 2, dw, dh);
      ctx.restore();
      ctx.save();
      if (character.flip) {
        ctx.translate(px, 0);
        ctx.scale(-1, 1);
        ctx.translate(-px, 0);
      }
      ctx.drawImage(img, px - dw / 2, py - dh / 2, dw, dh);
      ctx.restore();
    } else {
      ctx.fillStyle = 'rgba(233, 237, 247, 0.4)';
      ctx.font = '13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(sprite ? '立绘素材缺失' : '选择表情后预览', W / 2, H / 2);
    }

    // 画布边框
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, W - 1, H - 1);
  }, [
    img,
    sprite,
    asset,
    character.flip,
    character.color,
    distance.scale,
    position.x,
    position.y,
    finalScale,
    aspect,
    project.defaultBgColor,
  ]);

  const overCanvas = finalH > canvasH + 0.5;

  return (
    <div className="cm-prev">
      <div className="cm-prev-head">
        <Icon name="eye" size={13} />
        <span className="cm-sec-title">实时预览</span>
        <div className="spacer" />
        {character.flip && <span className="badge">镜像</span>}
        <span className="badge accent">16:9</span>
      </div>
      <div className="cm-stage">
        <canvas ref={canvasRef} />
        <div className="cm-stage-tag">{canvasW}×{canvasH}</div>
      </div>
      <div className="cm-prev-controls">
        <div className="cm-field">
          <label className="cm-label">表情</label>
          <Select
            value={sprite?.id ?? ''}
            options={character.sprites.map((s) => ({ value: s.id, label: s.exprName }))}
            placeholder={character.sprites.length ? undefined : '还没有表情'}
            onChange={onSpriteChange}
          />
        </div>
        <div className="cm-prev-row">
          <div className="cm-field">
            <label className="cm-label">距离</label>
            <Select
              value={distance.id}
              options={project.distances.map((d) => ({ value: d.id, label: `${d.name} ×${d.scale}` }))}
              onChange={(v) => setDistanceId(v)}
            />
          </div>
          <div className="cm-field">
            <label className="cm-label">位置</label>
            <Select
              value={position.id}
              options={distance.positions.map((p) => ({ value: p.id, label: p.name }))}
              onChange={(v) => setPositionId(v)}
            />
          </div>
        </div>
      </div>
      <div className="cm-prev-info">
        <div className="cm-kv">
          <span>表情</span>
          <b>{sprite?.exprName ?? '—'}</b>
        </div>
        <div className="cm-kv">
          <span>素材</span>
          <b className="mono">{asset ? `${asset.width ?? '?'}×${asset.height ?? '?'}` : '缺失'}</b>
        </div>
        <div className="cm-kv">
          <span>位置</span>
          <b className="mono">
            {Math.round(position.x * 100)}%, {Math.round(position.y * 100)}%
          </b>
        </div>
        <div className="cm-kv">
          <span>高度</span>
          <b className="mono">
            {Math.round(finalH)} px · {Math.round(finalScale * 100)}%
          </b>
        </div>
        <div className="cm-kv">
          <span>宽度</span>
          <b className="mono">{Math.round(finalW)} px</b>
        </div>
        <div className="cm-kv">
          <span>可见范围</span>
          <b className="mono">
            {Math.max(0, Math.round((position.y * canvasH - finalH / 2) * -1))}px 溢出上 ·{' '}
            {Math.max(0, Math.round(position.y * canvasH + finalH / 2 - canvasH))}px 溢出下
          </b>
        </div>
      </div>
      {overCanvas && (
        <div className="cm-prev-warn">
          <Icon name="alert" size={12} /> 立绘高度超过画布，超出部分会被裁掉
        </div>
      )}
      <div className="cm-prev-note dim">
        预览使用角色默认距离 / 位置，仅用于查看效果，不会修改 Block。比例 = 基准高度 {character.baseHeightRatio.toFixed(2)} ×
        距离 {distance.scale} = {finalScale.toFixed(2)}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 从项目素材添加（多选）
// ---------------------------------------------------------------------------

function SpritePickerOverlay({ character, onClose }: { character: Character; onClose: () => void }) {
  const project = useStore((s) => s.project);
  const addSprite = useStore((s) => s.addSprite);
  const toast = useStore((s) => s.toast);
  const [selected, setSelected] = useState<string[]>([]);

  const used = useMemo(() => {
    const set = new Set<string>();
    for (const c of project.characters) for (const s of c.sprites) set.add(s.assetId);
    return set;
  }, [project.characters]);

  const images = project.assets.filter((a) => a.kind === 'image' && !used.has(a.id));

  const toggle = (id: string) => {
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  };

  const confirm = () => {
    if (!selected.length) return;
    let sprites = character.sprites;
    for (const id of selected) {
      const asset = project.assets.find((a) => a.id === id);
      if (!asset) continue;
      const name = uniqueExprName(sprites, exprNameFromFile(asset.name));
      addSprite(character.id, { exprName: name, assetId: id });
      sprites = [...sprites, { id: `tmp-${id}`, exprName: name, assetId: id }];
    }
    toast(`已添加 ${selected.length} 个表情差分`, 'ok');
    onClose();
  };

  return (
    <div
      className="cm-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cm-sheet" style={{ width: 660 }}>
        <div className="cm-sheet-head">
          <Icon name="image" size={15} />
          <span className="cm-sheet-title">从项目素材添加表情</span>
          <span className="badge">未使用 {images.length}</span>
          <div className="spacer" />
          <IconBtn icon="x" onClick={onClose} title="关闭 (Esc)" />
        </div>
        <div className="cm-pick-grid scroll">
          {images.map((a) => {
            const on = selected.includes(a.id);
            return (
              <button key={a.id} className={'cm-pick-item' + (on ? ' on' : '')} onClick={() => toggle(a.id)} title={a.name}>
                {a.url ? (
                  <img src={a.url} alt={a.name} draggable={false} />
                ) : (
                  <div className="cm-pick-missing">
                    <Icon name="image" size={18} />
                  </div>
                )}
                <span className="cm-pick-name ellipsis">{a.name}</span>
                {on && (
                  <span className="cm-pick-check">
                    <Icon name="check" size={11} />
                  </span>
                )}
              </button>
            );
          })}
          {images.length === 0 && (
            <Empty icon="image">
              没有可用的图片素材
              <br />
              先导入图片，或使用「从本地导入」
            </Empty>
          )}
        </div>
        <div className="cm-sheet-foot">
          <span className="dim">已选 {selected.length} 张 · 表情名取文件名下划线后段</span>
          <div className="spacer" />
          <Btn onClick={onClose}>取消</Btn>
          <Btn variant="primary" icon="plus" disabled={!selected.length} onClick={confirm}>
            添加{selected.length ? ` ${selected.length} 个表情` : ''}
          </Btn>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 头像裁剪（可拖拽的正方形取景框，写入归一化 avatarCrop）
// ---------------------------------------------------------------------------

interface CropRect {
  x: number;
  y: number;
  s: number;
}

function initialCropRect(
  crop: [number, number, number, number] | undefined,
  iw: number,
  ih: number,
  dw: number,
  dh: number,
  scale: number,
): CropRect {
  const [cx, cy, cw, ch] = crop ?? [0.12, 0.02, 0.76, 0.62];
  const sideImg = Math.min(cw * iw, ch * ih);
  const s = clamp(sideImg * scale, 28, Math.min(dw, dh));
  const centerX = (cx + cw / 2) * dw;
  const centerY = (cy + ch / 2) * dh;
  return { x: clamp(centerX - s / 2, 0, dw - s), y: clamp(centerY - s / 2, 0, dh - s), s };
}

function SpriteCropOverlay({
  character,
  sprite,
  onClose,
}: {
  character: Character;
  sprite: CharacterSprite;
  onClose: () => void;
}) {
  const project = useStore((s) => s.project);
  const updateSprite = useStore((s) => s.updateSprite);
  const toast = useStore((s) => s.toast);
  const asset = findAsset(project, sprite.assetId);

  const iw = asset?.width && asset.width > 0 ? asset.width : 800;
  const ih = asset?.height && asset.height > 0 ? asset.height : 1200;
  const scale = Math.min(470 / iw, 340 / ih);
  const dw = Math.max(1, Math.round(iw * scale));
  const dh = Math.max(1, Math.round(ih * scale));

  const [rect, setRect] = useState<CropRect>(() => initialCropRect(sprite.avatarCrop, iw, ih, dw, dh, scale));
  const dragRef = useRef<{ mode: 'move' | 'resize'; sx: number; sy: number; ox: number; oy: number; os: number } | null>(null);

  const beginDrag = (e: React.MouseEvent, mode: 'move' | 'resize') => {
    e.preventDefault();
    e.stopPropagation();
    dragRef.current = { mode, sx: e.clientX, sy: e.clientY, ox: rect.x, oy: rect.y, os: rect.s };
    const onMove = (ev: MouseEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const dx = ev.clientX - d.sx;
      const dy = ev.clientY - d.sy;
      if (d.mode === 'move') {
        setRect({ x: clamp(d.ox + dx, 0, dw - d.os), y: clamp(d.oy + dy, 0, dh - d.os), s: d.os });
      } else {
        const maxSide = Math.min(dw - d.ox, dh - d.oy);
        setRect({ x: d.ox, y: d.oy, s: clamp(d.os + Math.max(dx, dy), 28, maxSide) });
      }
    };
    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const sideImg = rect.s / scale;
  const avatarPx = 96;
  const k = avatarPx / sideImg;

  const save = () => {
    const crop: [number, number, number, number] = [
      round4(rect.x / dw),
      round4(rect.y / dh),
      round4(rect.s / dw),
      round4(rect.s / dh),
    ];
    updateSprite(character.id, sprite.id, { avatarCrop: crop });
    toast('头像裁剪已更新', 'ok');
    onClose();
  };

  const maxSquare = () => {
    const s = Math.min(dw, dh);
    setRect({ x: (dw - s) / 2, y: (dh - s) / 2, s });
  };

  return (
    <div
      className="cm-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cm-sheet" style={{ width: 780 }}>
        <div className="cm-sheet-head">
          <Icon name="crop" size={15} />
          <span className="cm-sheet-title">头像裁剪</span>
          <span className="badge accent">{sprite.exprName}</span>
          <span className="badge">{asset?.name ?? '素材缺失'}</span>
          <div className="spacer" />
          <IconBtn icon="x" onClick={onClose} title="关闭 (Esc)" />
        </div>
        <div className="cm-crop-body">
          <div className="cm-crop-stage-wrap">
            <div className="cm-crop-stage" style={{ width: dw, height: dh }}>
              {asset?.url ? (
                <>
                  <img className="cm-crop-img" src={asset.url} alt="" draggable={false} />
                  <div
                    className="cm-crop-sel"
                    style={{ left: rect.x, top: rect.y, width: rect.s, height: rect.s }}
                    onMouseDown={(e) => beginDrag(e, 'move')}
                    title="拖动移动取景框"
                  >
                    <div className="cm-crop-thirds" />
                    <div className="cm-crop-handle" onMouseDown={(e) => beginDrag(e, 'resize')} title="拖动缩放" />
                  </div>
                </>
              ) : (
                <div className="cm-crop-missing">素材文件缺失，无法裁剪</div>
              )}
            </div>
          </div>
          <div className="cm-crop-side">
            <div className="cm-crop-avatar" style={{ width: avatarPx, height: avatarPx }}>
              {asset?.url && (
                <img
                  src={asset.url}
                  alt=""
                  draggable={false}
                  style={{
                    position: 'absolute',
                    width: iw * k,
                    height: ih * k,
                    left: -(rect.x / scale) * k,
                    top: -(rect.y / scale) * k,
                    maxWidth: 'none',
                  }}
                />
              )}
            </div>
            <div className="cm-crop-label">对话框头像预览</div>
            <div className="cm-crop-meta mono">
              裁剪 {Math.round(sideImg)} × {Math.round(sideImg)} px
            </div>
            <div className="cm-crop-meta mono">占原图 {Math.round((rect.s / dw) * 100)}%</div>
            <div className="cm-crop-note">
              头像在对话框里按圆形显示；裁剪值以归一化 [x, y, w, h] 保存，与引擎渲染一致。
            </div>
            <div className="cm-crop-btns">
              <Btn size="sm" icon="refresh" onClick={() => setRect(initialCropRect(undefined, iw, ih, dw, dh, scale))}>
                恢复默认
              </Btn>
              <Btn size="sm" icon="maximize" onClick={maxSquare}>
                取最大方形
              </Btn>
            </div>
          </div>
        </div>
        <div className="cm-sheet-foot">
          <span className="dim">拖动方框移动 · 拖动右下角手柄缩放</span>
          <div className="spacer" />
          <Btn onClick={onClose}>取消</Btn>
          <Btn variant="primary" icon="check" disabled={!asset?.url} onClick={save}>
            保存裁剪
          </Btn>
        </div>
      </div>
    </div>
  );
}
