import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../../store/useProject';
import type { Asset, Project, SceneBlock, SoundBlock, VideoBlock } from '../../types/project';
import { pickFiles, importAssetFiles } from '../../app/assetImport';
import { fmtBytes } from '../../utils/media';
import { fmtDur } from '../../utils/format';
import { Btn, Empty, Icon, IconBtn, Modal, Select, Tabs } from '../ui';
import '../../styles/managers.css';

type AssetTab = 'all' | 'image' | 'audio' | 'video';
type SortKey = 'added' | 'name' | 'size' | 'duration';

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'added', label: '最新添加' },
  { value: 'name', label: '名称 A→Z' },
  { value: 'size', label: '大小（大→小）' },
  { value: 'duration', label: '时长（长→短）' },
];

/** 统计素材被多少条 Block / 差分表情引用 */
function assetRefs(project: Project, assetId: string): { blocks: number; sprites: number } {
  let blocks = 0;
  let sprites = 0;
  for (const b of project.blocks) {
    if ('assetId' in b && b.assetId === assetId) blocks++;
    else if ('voiceAssetId' in b && b.voiceAssetId === assetId) blocks++;
  }
  for (const c of project.characters) {
    for (const s of c.sprites) if (s.assetId === assetId) sprites++;
  }
  return { blocks, sprites };
}

function sortAssets(list: Asset[], sort: SortKey): Asset[] {
  const out = [...list];
  switch (sort) {
    case 'name':
      return out.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
    case 'size':
      return out.sort((a, b) => (b.size ?? 0) - (a.size ?? 0));
    case 'duration':
      return out.sort((a, b) => (b.duration ?? 0) - (a.duration ?? 0));
    default:
      return out.sort((a, b) => b.addedAt - a.addedAt);
  }
}

// ---------------------------------------------------------------------------
// 资产管理
// ---------------------------------------------------------------------------

export function AssetManager({ onClose }: { onClose: () => void }) {
  const project = useStore((s) => s.project);
  const playhead = useStore((s) => s.ui.playhead);
  const addBlock = useStore((s) => s.addBlock);
  const updateBlock = useStore((s) => s.updateBlock);
  const updateAsset = useStore((s) => s.updateAsset);
  const removeAsset = useStore((s) => s.removeAsset);
  const selectBlocks = useStore((s) => s.selectBlocks);
  const toast = useStore((s) => s.toast);

  const [tab, setTab] = useState<AssetTab>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>('added');
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState<Asset | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setPlayingId(null);
    setProgress(0);
  };

  useEffect(() => () => stopAudio(), []);

  const assets = project.assets;
  const counts = useMemo(() => {
    const c: Record<AssetTab, number> = { all: assets.length, image: 0, audio: 0, video: 0 };
    for (const a of assets) c[a.kind]++;
    return c;
  }, [assets]);

  const totalSize = useMemo(() => assets.reduce((n, a) => n + (a.size ?? 0), 0), [assets]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = assets.filter(
      (a) => (tab === 'all' || a.kind === tab) && (!q || a.name.toLowerCase().includes(q)),
    );
    return sortAssets(list, sort);
  }, [assets, tab, query, sort]);

  const togglePlay = (a: Asset) => {
    if (playingId === a.id) {
      stopAudio();
      return;
    }
    stopAudio();
    if (!a.url) {
      toast('素材文件缺失，无法试听', 'warn');
      return;
    }
    const el = new Audio(a.url);
    el.volume = 0.85;
    el.ontimeupdate = () => setProgress(el.duration > 0 ? el.currentTime / el.duration : 0);
    el.onended = () => {
      setPlayingId((cur) => (cur === a.id ? null : cur));
      setProgress(0);
    };
    el.play().catch(() => toast('无法播放这段音频', 'warn'));
    audioRef.current = el;
    setPlayingId(a.id);
    setProgress(0);
  };

  const insertImage = (a: Asset) => {
    const b = addBlock('scene', { start: playhead, select: true });
    updateBlock(b.id, {
      bgAssetId: a.id,
      transition: 'fade',
      transitionDur: 1,
      dur: 1,
      color: project.defaultBgColor,
    } as Partial<SceneBlock>);
    selectBlocks([b.id]);
    toast(`已在播放头插入场景：${a.name}`, 'ok');
  };

  const insertSound = (a: Asset, kind: 'bgm' | 'se') => {
    const b = addBlock('sound', { start: playhead, select: true });
    updateBlock(b.id, {
      assetId: a.id,
      soundKind: kind,
      loop: kind === 'bgm',
      fadeIn: kind === 'bgm' ? 0.6 : 0,
      fadeOut: kind === 'bgm' ? 1 : 0.3,
      volume: kind === 'bgm' ? 0.8 : 0.9,
      label: a.name,
      dur: kind === 'bgm' ? 0 : (a.duration ?? 0),
    } as Partial<SoundBlock>);
    selectBlocks([b.id]);
    toast(kind === 'bgm' ? `已插入 BGM：${a.name}` : `已插入音效：${a.name}`, 'ok');
  };

  const insertVideo = (a: Asset) => {
    const b = addBlock('video', { start: playhead, select: true });
    updateBlock(b.id, { assetId: a.id, volume: 0.8 } as Partial<VideoBlock>);
    selectBlocks([b.id]);
    toast(`已在播放头插入视频：${a.name}`, 'ok');
  };

  const startRename = (a: Asset) => {
    setRenameId(a.id);
    setRenameValue(a.name);
  };

  const commitRename = () => {
    if (!renameId) return;
    const name = renameValue.trim();
    const target = assets.find((a) => a.id === renameId);
    if (target && name && name !== target.name) updateAsset(renameId, { name });
    setRenameId(null);
  };

  const deleteAssetNow = (a: Asset) => {
    if (playingId === a.id) stopAudio();
    removeAsset(a.id);
    toast(`已删除素材：${a.name}`, 'ok');
  };

  const requestDelete = (a: Asset) => {
    const refs = assetRefs(project, a.id);
    if (refs.blocks === 0 && refs.sprites === 0) {
      deleteAssetNow(a);
      return;
    }
    setConfirmDelete(a);
  };

  const confirmDeleteNow = () => {
    if (!confirmDelete) return;
    deleteAssetNow(confirmDelete);
    setConfirmDelete(null);
  };

  const closePanel = () => {
    stopAudio();
    onClose();
  };

  const doImport = async (files: File[] | FileList) => {
    if (!files.length || busy) return;
    setBusy(true);
    try {
      await importAssetFiles(files);
    } finally {
      setBusy(false);
    }
  };

  const importFromDisk = async () => {
    const files = await pickFiles('image/*,audio/*,video/*');
    if (files.length) await doImport(files);
  };

  const confirmRefs = confirmDelete ? assetRefs(project, confirmDelete.id) : null;

  return (
    <Modal
      title={
        <span className="row gap-8">
          资产管理
          <span className="badge">{assets.length} 个素材</span>
          <span className="badge">{fmtBytes(totalSize)}</span>
        </span>
      }
      icon="folder"
      width={1080}
      height={720}
      onClose={closePanel}
      footer={
        <>
          <span className="cm-foot-hint">
            <Icon name="info" size={13} /> 双击文件名可重命名；卡片会显示被引用的次数
          </span>
          <div className="spacer" />
          <span className="cm-foot-stat">
            素材 <b>{assets.length}</b> · 总大小 <b>{fmtBytes(totalSize)}</b>
          </span>
          <Btn variant="primary" icon="check" onClick={closePanel}>
            完成
          </Btn>
        </>
      }
    >
      <div className="am-root">
        <div className="am-tabs">
          <Tabs<AssetTab>
            value={tab}
            tabs={[
              { value: 'all', label: `全部 ${counts.all}`, icon: 'layers' },
              { value: 'image', label: `图片 ${counts.image}`, icon: 'image' },
              { value: 'audio', label: `音频 ${counts.audio}`, icon: 'music' },
              { value: 'video', label: `视频 ${counts.video}`, icon: 'video' },
            ]}
            onChange={setTab}
          />
        </div>

        <div className="am-toolbar">
          <Btn variant="primary" icon="upload" size="sm" disabled={busy} onClick={() => void importFromDisk()}>
            {busy ? '导入中…' : '导入文件'}
          </Btn>
          <div className="am-search">
            <Icon name="search" size={13} />
            <input
              value={query}
              placeholder="按名称搜索素材…"
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && <IconBtn icon="x" size={12} title="清空搜索" onClick={() => setQuery('')} />}
          </div>
          <div className="am-sort">
            <span className="am-sort-label">排序</span>
            <Select<SortKey> value={sort} options={SORT_OPTIONS} onChange={setSort} />
          </div>
          <div className="spacer" />
          <span className="badge">
            筛选 <b>{filtered.length}</b> / {assets.length}
          </span>
          <span className="badge">总大小 {fmtBytes(totalSize)}</span>
        </div>

        <div
          className={'am-drop' + (dragOver ? ' on' : '')}
          onClick={() => void importFromDisk()}
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
            if (!dragOver) setDragOver(true);
          }}
          onDragLeave={(e) => {
            if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
            setDragOver(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const files = e.dataTransfer.files;
            if (files && files.length) void doImport(files);
          }}
        >
          <div className="am-drop-icon">
            <Icon name="upload" size={18} />
          </div>
          <div className="am-drop-text">
            <b>{dragOver ? '松开鼠标即可导入' : '拖到这里导入'}</b>
            <span>支持 PNG / JPG / WebP 图片、MP3 / WAV 音频、MP4 / WebM 视频；也可以点击选择文件</span>
          </div>
          <Btn
            size="sm"
            icon="folder"
            disabled={busy}
            onClick={(e) => {
              e.stopPropagation();
              void importFromDisk();
            }}
          >
            选择文件
          </Btn>
        </div>

        <div className="am-grid scroll">
          {filtered.map((a) => {
            const refs = assetRefs(project, a.id);
            const playing = playingId === a.id;
            return (
              <div key={a.id} className={'am-card' + (playing ? ' playing' : '')}>
                <div className="am-thumb">
                  {a.kind === 'image' &&
                    (a.url ? (
                      <img src={a.url} alt={a.name} draggable={false} />
                    ) : (
                      <div className="am-thumb-missing">
                        <Icon name="image" size={20} />
                        <span>文件缺失</span>
                      </div>
                    ))}
                  {a.kind === 'audio' && (
                    <div className="am-wave-wrap" onClick={() => togglePlay(a)} title={playing ? '暂停' : '试听'}>
                      <Waveform peaks={a.peaks} />
                      <div className="am-wave-progress" style={{ width: `${playing ? progress * 100 : 0}%` }} />
                      <div className="am-wave-play">
                        <Icon name={playing ? 'pause' : 'play'} size={14} fill="currentColor" />
                      </div>
                    </div>
                  )}
                  {a.kind === 'video' &&
                    (a.url ? (
                      <video
                        className="am-video"
                        src={a.url}
                        muted
                        playsInline
                        preload="metadata"
                        onLoadedMetadata={(e) => {
                          const v = e.currentTarget;
                          if (isFinite(v.duration) && v.duration > 0.4) {
                            try {
                              v.currentTime = Math.min(0.3, v.duration * 0.2);
                            } catch {
                              /* ignore */
                            }
                          }
                        }}
                      />
                    ) : (
                      <div className="am-thumb-missing">
                        <Icon name="video" size={20} />
                        <span>文件缺失</span>
                      </div>
                    ))}
                  <div className="am-thumb-actions">
                    <IconBtn icon="text" size={13} title="重命名" onClick={() => startRename(a)} />
                    <IconBtn icon="trash" size={13} title="删除素材" onClick={() => requestDelete(a)} />
                  </div>
                  <span className={'am-kind ' + a.kind}>
                    {a.kind === 'image' ? '图片' : a.kind === 'audio' ? '音频' : '视频'}
                  </span>
                  {refs.blocks + refs.sprites > 0 && (
                    <span className="am-used" title={`被 ${refs.blocks} 条 Block、${refs.sprites} 个差分表情引用`}>
                      <Icon name="layers" size={11} /> {refs.blocks + refs.sprites}
                    </span>
                  )}
                </div>
                <div className="am-body">
                  {renameId === a.id ? (
                    <input
                      className="input am-rename"
                      autoFocus
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onBlur={commitRename}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename();
                        if (e.key === 'Escape') setRenameId(null);
                      }}
                    />
                  ) : (
                    <div className="am-name ellipsis" title={a.name} onDoubleClick={() => startRename(a)}>
                      {a.name}
                    </div>
                  )}
                  <div className="am-meta mono">
                    {a.kind === 'image'
                      ? `${a.width ?? '?'}×${a.height ?? '?'}`
                      : a.duration
                        ? fmtDur(a.duration)
                        : a.kind === 'video'
                          ? '视频'
                          : '音频'}
                    {a.size ? ` · ${fmtBytes(a.size)}` : ''}
                  </div>
                  <div className="am-actions">
                    {a.kind === 'image' && (
                      <Btn size="sm" icon="image" onClick={() => insertImage(a)} title="在播放头插入场景">
                        插入场景
                      </Btn>
                    )}
                    {a.kind === 'audio' && (
                      <>
                        <Btn size="sm" icon={playing ? 'pause' : 'play'} onClick={() => togglePlay(a)}>
                          {playing ? '暂停' : '试听'}
                        </Btn>
                        <Btn size="sm" icon="music" onClick={() => insertSound(a, 'bgm')} title="在播放头插入 BGM">
                          BGM
                        </Btn>
                        <Btn size="sm" icon="volume" onClick={() => insertSound(a, 'se')} title="在播放头插入音效">
                          音效
                        </Btn>
                      </>
                    )}
                    {a.kind === 'video' && (
                      <Btn size="sm" icon="video" onClick={() => insertVideo(a)}>
                        插入视频
                      </Btn>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          {filtered.length === 0 && (
            <div className="am-empty">
              <Empty icon="image">
                {assets.length === 0 ? (
                  <>
                    还没有素材
                    <br />
                    把图片 / 音频 / 视频拖进来，或点击上方「导入文件」
                  </>
                ) : (
                  <>
                    没有匹配的素材
                    <br />
                    换个关键词或切换分类试试
                  </>
                )}
              </Empty>
            </div>
          )}
        </div>

        {confirmDelete && confirmRefs && (
          <div
            className="cm-overlay"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setConfirmDelete(null);
            }}
          >
            <div className="cm-dialog">
              <div className="cm-dialog-head">
                <Icon name="alert" size={16} /> 删除素材
              </div>
              <div className="cm-dialog-body">
                确定删除「<b>{confirmDelete.name}</b>」吗？
                <div className="cm-dialog-warn">
                  该素材正在被 <b>{confirmRefs.blocks}</b> 条 Block 和 <b>{confirmRefs.sprites}</b>{' '}
                  个差分表情引用，删除后这些引用会失效（不会自动清理）。
                </div>
              </div>
              <div className="cm-dialog-foot">
                <Btn onClick={() => setConfirmDelete(null)}>取消</Btn>
                <Btn variant="danger" icon="trash" onClick={confirmDeleteNow}>
                  仍然删除
                </Btn>
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// 波形（asset.peaks → SVG 多边形）
// ---------------------------------------------------------------------------

function Waveform({ peaks }: { peaks?: number[] }) {
  const points = useMemo(() => {
    if (!peaks || peaks.length < 2) return '';
    const n = peaks.length;
    const top: string[] = [];
    const bottom: string[] = [];
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 100;
      const p = Math.max(0.03, Math.min(1, peaks[i]));
      top.push(`${x.toFixed(2)},${(18 - p * 16).toFixed(2)}`);
    }
    for (let i = n - 1; i >= 0; i--) {
      const x = (i / (n - 1)) * 100;
      const p = Math.max(0.03, Math.min(1, peaks[i]));
      bottom.push(`${x.toFixed(2)},${(18 + p * 16).toFixed(2)}`);
    }
    return [...top, ...bottom].join(' ');
  }, [peaks]);

  if (!points) {
    return (
      <div className="am-wave-empty">
        <Icon name="wave" size={16} />
        <span>无波形数据</span>
      </div>
    );
  }
  return (
    <svg className="am-wave" viewBox="0 0 100 36" preserveAspectRatio="none">
      <line x1="0" y1="18" x2="100" y2="18" className="am-wave-axis" />
      <polygon points={points} />
    </svg>
  );
}
