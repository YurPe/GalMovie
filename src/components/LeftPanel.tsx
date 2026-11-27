import React, { useEffect, useMemo, useState } from 'react';
import { useStore, findAsset, deriveChapters, sortedBlocks, findCharacter } from '../store/useProject';
import type { Asset, Character, CharacterSprite } from '../types/project';
import { computeState } from '../engine/state';
import { audio } from '../engine/audio';
import { fmtTime, fmtDur } from '../utils/format';
import { fmtBytes } from '../utils/media';
import { pickFiles } from '../app/assetImport';
import { Icon, IconBtn, Btn, Empty } from './ui';

type LeftTab = 'chapters' | 'characters' | 'assets';

export function LeftPanel() {
  const width = useStore((s) => s.ui.leftWidth);
  const activePanel = useStore((s) => s.ui.activePanel);
  const setUI = useStore((s) => s.setUI);
  const [tab, setTab] = useState<LeftTab>('chapters');

  const effective = (activePanel === 'characters' ? 'characters' : activePanel === 'assets' ? 'assets' : tab) as LeftTab;

  return (
    <div className="left-panel" style={{ width }}>
      <div className="left-tabs">
        <button className={'left-tab' + (effective === 'chapters' ? ' on' : '')} onClick={() => { setTab('chapters'); setUI({ activePanel: 'chapters' }); }}>
          <Icon name="book" size={13} /> 场次
        </button>
        <button className={'left-tab' + (effective === 'characters' ? ' on' : '')} onClick={() => { setTab('characters'); setUI({ activePanel: 'characters' }); }}>
          <Icon name="users" size={13} /> 角色
        </button>
        <button className={'left-tab' + (effective === 'assets' ? ' on' : '')} onClick={() => { setTab('assets'); setUI({ activePanel: 'assets' }); }}>
          <Icon name="image" size={13} /> 素材
        </button>
      </div>
      <div className="left-body">
        {effective === 'chapters' && <ChapterList />}
        {effective === 'characters' && <CharacterList />}
        {effective === 'assets' && <AssetList />}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 场次
// ---------------------------------------------------------------------------

function ChapterList() {
  const project = useStore((s) => s.project);
  const playhead = useStore((s) => s.ui.playhead);
  const setPlayhead = useStore((s) => s.setPlayhead);
  const setPlaying = useStore((s) => s.setPlaying);
  const selectBlocks = useStore((s) => s.selectBlocks);
  const addBlock = useStore((s) => s.addBlock);
  const chapters = useMemo(() => deriveChapters(project), [project]);
  const blocks = useMemo(() => sortedBlocks(project), [project.blocks]);

  const currentIdx = useMemo(() => {
    let idx = 0;
    chapters.forEach((c, i) => {
      if (playhead + 0.001 >= c.start) idx = i;
    });
    return idx;
  }, [chapters, playhead]);

  return (
    <div className="left-scroll">
      <div className="left-section-title">
        场次 · Scenes
        <div className="spacer" />
        <IconBtn
          icon="plus"
          size={13}
          title="在当前播放头插入新场景"
          onClick={() => {
            const b = addBlock('scene', { start: playhead });
            selectBlocks([b.id]);
          }}
        />
      </div>
      {chapters.map((c, i) => {
        const scene = c.blockId ? project.blocks.find((b) => b.id === c.blockId) : undefined;
        const bgUrl = scene && scene.type === 'scene' ? findAsset(project, scene.bgAssetId)?.url : undefined;
        const next = chapters[i + 1];
        const endT = next ? next.start : Math.max(...blocks.map((b) => b.start + b.dur), 0);
        const count = blocks.filter((b) => b.start >= c.start && (!next || b.start < next.start)).length;
        const on = i === currentIdx;
        return (
          <div
            key={c.id}
            className={'chapter-item' + (on ? ' on' : '')}
            onClick={() => {
              setPlaying(false);
              audio.pause();
              setPlayhead(c.start);
              if (c.blockId) selectBlocks([c.blockId]);
            }}
          >
            <div className="chapter-thumb">
              {bgUrl ? <img src={bgUrl} alt="" draggable={false} /> : <div style={{ width: '100%', height: '100%', background: 'linear-gradient(135deg,#151a26,#0c1018)' }} />}
            </div>
            <div className="chapter-meta">
              <div className="chapter-name">{c.name}</div>
              <div className="chapter-time">
                {fmtTime(c.start, false)} · {count} 条 · {fmtDur(Math.max(0, endT - c.start))}
              </div>
            </div>
          </div>
        );
      })}
      {chapters.length === 0 && <Empty icon="book">还没有场次<br />添加一个「场景」即可开始</Empty>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 角色（含一键换表情）
// ---------------------------------------------------------------------------

function CharacterList() {
  const project = useStore((s) => s.project);
  const playhead = useStore((s) => s.ui.playhead);
  const selectedIds = useStore((s) => s.ui.selectedBlockIds);
  const selectedCharacterId = useStore((s) => s.ui.selectedCharacterId);
  const setUI = useStore((s) => s.setUI);
  const selectBlocks = useStore((s) => s.selectBlocks);
  const updateBlock = useStore((s) => s.updateBlock);
  const addBlock = useStore((s) => s.addBlock);
  const toast = useStore((s) => s.toast);

  const onStage = useMemo(() => {
    try {
      return new Set(computeState(project, playhead).characters.map((c) => c.characterId));
    } catch {
      return new Set<string>();
    }
  }, [project, playhead]);

  const spriteUrl = (a?: string) => findAsset(project, a)?.url;

  /** 点击缩略图 = 一键换表情：优先改选中的对白/立绘指令，否则在播放头插入更新立绘 */
  const applySprite = (ch: Character, sprite: CharacterSprite) => {    const st = useStore.getState();
    for (const id of st.ui.selectedBlockIds) {
      const b = st.project.blocks.find((x) => x.id === id);
      if (!b) continue;
      if ((b.type === 'dialogue' || b.type === 'showCharacter' || b.type === 'updateCharacter') && (b as any).characterId === ch.id) {
        st.updateBlock(id, { spriteId: sprite.id } as any);
        st.toast(`${ch.name} → ${sprite.exprName}（改选中的指令）`, 'ok');
        return;
      }
    }
    const isOn = onStage.has(ch.id);
    if (isOn) {
      const blk = st.addBlock('updateCharacter', { start: st.ui.playhead, characterId: ch.id, select: true });
      st.updateBlock(blk.id, { spriteId: sprite.id, dur: 0.3 } as any);
      st.toast(`${ch.name} → ${sprite.exprName}（已插入更新立绘）`, 'ok');
    } else {
      const blk = st.addBlock('showCharacter', { start: st.ui.playhead, characterId: ch.id, select: true });
      st.updateBlock(blk.id, { spriteId: sprite.id, dur: 0.35 } as any);
      st.toast(`${ch.name} 上场：${sprite.exprName}`, 'ok');
    }
  };

  // 数字键 1-9 快捷换表情（对齐 Studio 的快速差分切换手感）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      const idx = parseInt(e.key, 10);
      if (!isFinite(idx) || idx < 1) return;
      const ch = project.characters.find((c) => c.id === selectedCharacterId) ?? project.characters[0];
      if (!ch) return;
      const sp = ch.sprites[idx - 1];
      if (sp) {
        e.preventDefault();
        applySprite(ch, sp);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.characters, selectedCharacterId, onStage]);

  return (
    <div className="left-scroll">
      <div className="left-section-title">
        角色 · 点击表情一键切换
        <div className="spacer" />
        <IconBtn icon="settings" size={13} title="打开角色管理" onClick={() => setUI({ modal: 'characters' })} />
      </div>
      {project.characters.length === 0 && (
        <Empty icon="users">
          还没有角色
          <br />
          <Btn size="sm" icon="plus" style={{ marginTop: 8 }} onClick={() => setUI({ modal: 'characters' })}>
            角色管理
          </Btn>
        </Empty>
      )}
      {project.characters.map((ch) => {
        const on = selectedCharacterId === ch.id;
        return (
          <div key={ch.id} className={'char-block'}>
            <div
              className={'char-row' + (on ? ' on' : '')}
              onClick={() => {
                setUI({ selectedCharacterId: ch.id });
                // 选中该角色在播放头之前的最后一条指令
                const list = sortedBlocks(project).filter(
                  (b) => (b.type === 'dialogue' || b.type === 'showCharacter' || b.type === 'updateCharacter') && (b as any).characterId === ch.id && b.start <= playhead,
                );
                if (list.length) selectBlocks([list[list.length - 1].id]);
              }}
              title={`${ch.name} · ${ch.sprites.length} 个表情`}
            >
              <div className="char-avatar" style={{ borderColor: ch.color }}>
                {ch.sprites[0] && <CharacterAvatar assetId={ch.sprites[0].assetId} crop={ch.sprites[0].avatarCrop} />}
              </div>
              <div className="chapter-meta">
                <div className="chapter-name" style={{ color: ch.color }}>
                  {ch.name}
                </div>
                <div className="chapter-time">
                  {ch.sprites.length} 表情 · {onStage.has(ch.id) ? '在场上' : '未上场'}
                </div>
              </div>
              <IconBtn icon="chevronRight" size={13} title="编辑" onClick={(e) => { e.stopPropagation(); setUI({ modal: 'characters', selectedCharacterId: ch.id }); }} />
            </div>
            <div className="char-swatches" style={{ padding: '2px 0 8px 8px' }}>
              {ch.sprites.map((s, i) => (
                <button
                  key={s.id}
                  className="sprite-dot"
                  title={`${s.exprName}${i < 9 ? `（数字键 ${i + 1}）` : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    applySprite(ch, s);
                  }}
                >
                  <img src={spriteUrl(s.assetId)} alt={s.exprName} draggable={false} />
                </button>
              ))}
              {ch.sprites.length === 0 && (
                <span className="dim" style={{ fontSize: 11 }}>
                  暂无表情，点右上角进入角色管理导入
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function CharacterAvatar({ assetId, crop }: { assetId: string; crop?: [number, number, number, number] }) {
  const project = useStore((s) => s.project);
  const url = findAsset(project, assetId)?.url;
  if (!url) return null;
  const [cx, cy, cw, ch] = crop ?? [0.2, 0.06, 0.6, 0.6];
  return (
    <img
      src={url}
      alt=""
      draggable={false}
      style={{
        position: 'absolute',
        width: `${100 / cw}%`,
        height: `${100 / ch}%`,
        left: `${(-cx / cw) * 100}%`,
        top: `${(-cy / ch) * 100}%`,
        objectFit: 'cover',
      }}
    />
  );
}

// ---------------------------------------------------------------------------
// 素材
// ---------------------------------------------------------------------------

function AssetList() {
  const project = useStore((s) => s.project);
  const addBlock = useStore((s) => s.addBlock);
  const updateBlock = useStore((s) => s.updateBlock);
  const selectBlocks = useStore((s) => s.selectBlocks);
  const setUI = useStore((s) => s.setUI);
  const toast = useStore((s) => s.toast);
  const playhead = useStore((s) => s.ui.playhead);
  const [kind, setKind] = useState<'all' | Asset['kind']>('all');

  const assets = project.assets.filter((a) => kind === 'all' || a.kind === kind);

  const insertAudio = (a: Asset) => {
    const b = addBlock('sound', { start: playhead });
    updateBlock(b.id, {
      assetId: a.id,
      soundKind: a.duration && a.duration > 12 ? 'bgm' : 'se',
      loop: !!a.duration && a.duration > 12,
      label: a.name,
    } as any);
    selectBlocks([b.id]);
    toast(`已插入声音：${a.name}`, 'ok');
  };

  return (
    <div className="left-scroll">
      <div className="left-section-title">
        素材 · {project.assets.length}
        <div className="spacer" />
        <IconBtn icon="plus" size={13} title="导入素材" onClick={async () => {
          const files = await pickFiles('image/*,audio/*,video/*');
          if (!files.length) return;
          const { importAssetFiles } = await import('../app/assetImport');
          await importAssetFiles(files);
        }} />
        <IconBtn icon="folder" size={13} title="资产管理" onClick={() => setUI({ modal: 'assets' })} />
      </div>
      <div className="row gap-4" style={{ padding: '0 6px 8px' }}>
        {(['all', 'image', 'audio', 'video'] as const).map((k) => (
          <button key={k} className={'btn sm' + (kind === k ? ' active' : '')} onClick={() => setKind(k)} style={{ flex: 1, padding: '0 4px' }}>
            {k === 'all' ? '全部' : k === 'image' ? '图片' : k === 'audio' ? '音频' : '视频'}
          </button>
        ))}
      </div>
      {assets.map((a) => (
        <div
          key={a.id}
          className="asset-row"
          draggable
          onDragStart={(e) => e.dataTransfer.setData('text/galmovie-asset', a.id)}
          onClick={() => {
            if (a.kind === 'audio') insertAudio(a);
            else if (a.kind === 'image') {
              const b = addBlock('scene', { start: playhead });
              updateBlock(b.id, { bgAssetId: a.id, dur: 1, transitionDur: 1 } as any);
              selectBlocks([b.id]);
              toast('已插入场景', 'ok');
            } else {
              const b = addBlock('video', { start: playhead });
              updateBlock(b.id, { assetId: a.id } as any);
              selectBlocks([b.id]);
            }
          }}
          title={`${a.name}（点击插入到播放头）`}
        >
          <div className="asset-icon">
            {a.kind === 'image' && a.url ? (
              <img src={a.url} alt="" draggable={false} />
            ) : (
              <Icon name={a.kind === 'audio' ? 'music' : a.kind === 'video' ? 'video' : 'image'} size={14} />
            )}
          </div>
          <div className="chapter-meta" style={{ minWidth: 0, flex: 1 }}>
            <div className="asset-name">{a.name}</div>
            <div className="asset-meta">
              {a.kind === 'image' ? `${a.width}×${a.height}` : a.duration ? fmtDur(a.duration) : a.kind} · {fmtBytes(a.size)}
            </div>
          </div>
          {a.kind === 'audio' && a.duration && <span className="badge">{a.duration.toFixed(1)}s</span>}
        </div>
      ))}
      {assets.length === 0 && (
        <Empty icon="image">
          把图片 / 音频 / 视频拖进窗口
          <br />
          即可导入素材
        </Empty>
      )}
    </div>
  );
}
