/**
 * GalMovie — 剧本卡片（BlockCard）
 *
 * 对齐 LetsGal Studio 的「Block 卡片」：
 *  - 左侧 74px 槽：行号 / 开始时间（可点改）/ 时长
 *  - 主体：类型彩色竖条 + 图标 + 中文名 + 类型专属预览
 *  - 对白：头像、角色名、差分表情切换浮层、台词原地编辑
 *
 * 性能：由 React.memo 包裹，只接收“必要且引用稳定”的 props；
 * 所有写操作通过 useStore.getState() 调用（不订阅 store，避免整列表重渲染）。
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Asset, Block, BlockType, Character, DistanceScheme } from '../types/project';
import { BLOCK_META, isPersistent } from '../types/blockMeta';
import { fmtDur, fmtTime } from '../utils/format';
import { useStore } from '../store/useProject';
import { Icon } from './ui';

// ---------------------------------------------------------------------------
// 类型 / 常量
// ---------------------------------------------------------------------------

export type BlockListContext = {
  characters: Character[];
  distances: DistanceScheme[];
  assets: Asset[];
};

export interface BlockCardProps extends BlockListContext {
  block: Block;
  /** 1 基行号 */
  rowNo: number;
  selected: boolean;
  /** 播放头所在卡片 */
  current: boolean;
  /** 正在原地编辑正文 */
  editing: boolean;
  /** 全局折叠（只显示一行摘要） */
  collapsed: boolean;
  showLineNo: boolean;
  onSelect: (id: string, e: React.MouseEvent) => void;
  onContextMenu: (id: string, e: React.MouseEvent) => void;
  onPointerDown: (id: string, e: React.PointerEvent) => void;
  onSeek: (id: string) => void;
}

const TRANSITIONS: Record<string, string> = {
  cut: '硬切',
  fade: '淡入',
  crossfade: '交叉溶解',
  wipeLeft: '左擦除',
  wipeRight: '右擦除',
  wipeUp: '上擦除',
  iris: '光圈',
  blur: '模糊',
};

const SOUND_KINDS: Record<string, string> = { bgm: 'BGM', se: '音效', voice: '语音' };

const PARTICLE_PRESETS: Record<string, string> = {
  snow: '雪',
  rain: '雨',
  sakura: '樱花',
  fireflies: '萤火',
  stars: '星',
  fog: '雾',
  bubbles: '气泡',
};

const CURTAIN_ACTIONS: Record<string, string> = { close: '合上', open: '打开', closeOpen: '合上再打开' };

const ENTER_ANIMS: Record<string, string> = {
  none: '无',
  fade: '淡入',
  fromLeft: '左侧滑入',
  fromRight: '右侧滑入',
  fromBottom: '底部升起',
  fromTop: '顶部落下',
  zoom: '缩放',
};

const EASING_LABELS: Record<string, string> = {
  linear: '线性',
  easeIn: '缓入',
  easeOut: '缓出',
  easeInOut: '缓入缓出',
  easeOutBack: '回弹',
};

/** 可原地编辑正文的 block 类型 */
const TEXT_BLOCK_TYPES = new Set<BlockType>(['dialogue', 'narration', 'paragraph', 'floatingText', 'comment']);

export function isTextEditableBlock(type: BlockType): boolean {
  return TEXT_BLOCK_TYPES.has(type);
}

// ---------------------------------------------------------------------------
// 小工具
// ---------------------------------------------------------------------------

function findChar(chars: Character[], id?: string): Character | undefined {
  if (!id) return undefined;
  return chars.find((c) => c.id === id);
}

function currentSprite(ch: Character | undefined, spriteId?: string) {
  if (!ch) return undefined;
  return ch.sprites.find((s) => s.id === spriteId) ?? ch.sprites.find((s) => s.id === ch.defaultSpriteId) ?? ch.sprites[0];
}

function findAsset(assets: Asset[], id?: string): Asset | undefined {
  if (!id) return undefined;
  return assets.find((a) => a.id === id);
}

function distanceLabel(distances: DistanceScheme[], id?: string): string | undefined {
  if (!id) return undefined;
  return distances.find((d) => d.id === id)?.name;
}

function positionLabel(distances: DistanceScheme[], distanceId?: string, positionId?: string): string | undefined {
  if (!positionId) return undefined;
  const dist = distances.find((d) => d.id === distanceId) ?? distances[0];
  return dist?.positions.find((p) => p.id === positionId)?.name;
}

function durLabel(block: Block): string {
  if (isPersistent(block)) return '持续';
  if (block.dur <= 0.0001) return '瞬时';
  return fmtDur(block.dur);
}

function cropStyle(crop?: [number, number, number, number]): React.CSSProperties {
  if (!crop) return { width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 22%' };
  const [x, y, w, h] = crop;
  const kw = 100 / Math.max(0.05, w);
  const kh = 100 / Math.max(0.05, h);
  return {
    position: 'absolute',
    left: `${-x * kw}%`,
    top: `${-y * kh}%`,
    width: `${kw}%`,
    height: `${kh}%`,
    maxWidth: 'none',
    maxHeight: 'none',
  };
}

/** 解析时间输入：支持 "1.5"、"0:03.200"、"01:02.5" */
function parseTimeInput(raw: string): number | null {
  const text = raw.trim();
  if (!text) return null;
  const m = text.match(/^(\d+):([0-5]?\d(?:\.\d+)?)$/);
  if (m) return Math.max(0, parseInt(m[1], 10) * 60 + parseFloat(m[2]));
  const v = parseFloat(text);
  return isFinite(v) && v >= 0 ? v : null;
}

/** 卡片是否可拖动排序（输入框、按钮等交互元素除外） */
function isInteractiveTarget(el: EventTarget | null): boolean {
  return (
    el instanceof HTMLElement &&
    !!el.closest('button, input, textarea, select, a, [contenteditable="true"], .sc-sprite-pop, .sc-inline-editor')
  );
}

// ---------------------------------------------------------------------------
// 头像 / 迷你波形
// ---------------------------------------------------------------------------

function Avatar({
  url,
  crop,
  color,
  name,
  size = 26,
}: {
  url?: string;
  crop?: [number, number, number, number];
  color?: string;
  name?: string;
  size?: number;
}) {
  return (
    <span
      className="sc-avatar"
      style={{ width: size, height: size, borderColor: color ? color + '99' : undefined }}
      title={name}
    >
      {url ? (
        <img src={url} alt="" style={cropStyle(crop)} draggable={false} />
      ) : (
        <span className="sc-avatar-fallback" style={{ color: color ?? 'var(--text-3)' }}>
          {(name ?? '?').slice(0, 1)}
        </span>
      )}
    </span>
  );
}

function MiniWave({ peaks, seed }: { peaks?: number[]; seed: string }) {
  const bars = useMemo(() => {
    const n = 34;
    if (peaks && peaks.length > 1) {
      const out: number[] = [];
      for (let i = 0; i < n; i++) {
        const from = Math.floor((i * peaks.length) / n);
        const to = Math.max(from + 1, Math.floor(((i + 1) * peaks.length) / n));
        let max = 0;
        for (let k = from; k < to; k++) max = Math.max(max, peaks[k] ?? 0);
        out.push(Math.max(0.05, Math.min(1, max)));
      }
      return out;
    }
    // 还没有波形数据：用稳定哈希画一排淡淡的占位波形，避免空荡
    let h = 2166136261;
    for (let i = 0; i < seed.length; i++) {
      h ^= seed.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const out: number[] = [];
    for (let i = 0; i < n; i++) {
      h = Math.imul(h ^ (h >>> 15), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      out.push(0.12 + ((h >>> 9) % 100) / 100 * 0.5);
    }
    return out;
  }, [peaks, seed]);

  const hasPeaks = !!peaks && peaks.length > 1;
  return (
    <svg
      className={'sc-wave' + (hasPeaks ? '' : ' sc-wave-empty')}
      viewBox={`0 0 ${bars.length * 3} 16`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <title>{hasPeaks ? '音频波形' : '波形待生成'}</title>
      {bars.map((v, i) => {
        const h = Math.max(1.6, v * 15);
        return <rect key={i} x={i * 3} y={(16 - h) / 2} width={2} height={h} rx={1} fill="currentColor" />;
      })}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// 原地文本编辑
// ---------------------------------------------------------------------------

function InlineTextEditor({
  initial,
  rows,
  onCommit,
  onCancel,
}: {
  initial: string;
  rows: number;
  onCommit: (text: string) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const taRef = useRef<HTMLTextAreaElement | null>(null);
  const cancelled = useRef(false);

  useEffect(() => {
    cancelled.current = false;
    const ta = taRef.current;
    if (ta) {
      ta.focus();
      const len = ta.value.length;
      ta.setSelectionRange(len, len);
    }
  }, []);

  return (
    <div className="sc-inline-editor">
      <textarea
        ref={taRef}
        className="textarea sc-inline"
        rows={rows}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onPointerDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            onCommit(draft);
          } else if (e.key === 'Escape') {
            e.preventDefault();
            cancelled.current = true;
            onCancel();
          }
        }}
        onBlur={() => {
          if (cancelled.current) {
            cancelled.current = false;
            return;
          }
          onCommit(draft);
        }}
      />
      <div className="sc-inline-hint">
        <span>
          <b>Ctrl</b> + <b>Enter</b> 保存
        </span>
        <span>
          <b>Esc</b> 取消
        </span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 摘要文本（用于折叠 / 纯文本视图）
// ---------------------------------------------------------------------------

function cameraChips(block: Extract<Block, { type: 'camera' }>): string[] {
  const p = block.params;
  const chips: string[] = [];
  if (block.reset) chips.push('复位');
  if (Math.abs(p.zoom - 1) > 0.001) chips.push(p.zoom > 1 ? `推近 ${p.zoom.toFixed(2)}×` : `拉远 ${p.zoom.toFixed(2)}×`);
  if (Math.abs(p.x) > 0.001 || Math.abs(p.y) > 0.001) {
    chips.push(`偏移 ${Math.round(p.x * 100)}%,${Math.round(p.y * 100)}%`);
  }
  if (Math.abs(p.rotate) > 0.01) chips.push(`旋转 ${p.rotate.toFixed(1)}°`);
  if (p.blur > 0.01) chips.push(`虚化 ${p.blur.toFixed(0)}`);
  if (p.shake > 0.01) chips.push(`震屏 ${p.shake.toFixed(0)}`);
  if (Math.abs(p.brightness - 1) > 0.001 || Math.abs(p.contrast - 1) > 0.001 || Math.abs(p.saturation - 1) > 0.001 || Math.abs(p.hue) > 0.01) {
    chips.push('滤镜');
  }
  if (!chips.length) chips.push('无变化');
  return chips;
}

function stopSoundTarget(target: string): string {
  if (target === 'all') return '全部声音';
  if (target === 'bgm') return 'BGM';
  if (target === 'se') return '音效';
  if (target === 'voice') return '语音';
  return '指定声音';
}

export function blockSummaryText(block: Block, ctx: BlockListContext): string {
  switch (block.type) {
    case 'dialogue': {
      const ch = findChar(ctx.characters, block.characterId);
      return `${ch?.name ?? '未指定角色'}：${block.text}`;
    }
    case 'narration':
      return block.text;
    case 'paragraph':
      return `段落 · ${block.text}`;
    case 'comment':
      return `注释 · ${block.text}`;
    case 'floatingText':
      return `浮字 · ${block.text}`;
    case 'scene': {
      const a = findAsset(ctx.assets, block.bgAssetId);
      return `场景 · ${a?.name ?? '纯色背景'} · ${TRANSITIONS[block.transition] ?? block.transition}`;
    }
    case 'sound': {
      const a = findAsset(ctx.assets, block.assetId);
      return `声音 · ${block.label ?? a?.name ?? '未选择素材'} · ${SOUND_KINDS[block.soundKind] ?? ''}`;
    }
    case 'stopSound':
      return `声音控制 · 停止${stopSoundTarget(block.target)} · 淡出 ${block.fade.toFixed(1)}s`;
    case 'showCharacter': {
      const ch = findChar(ctx.characters, block.characterId);
      const sp = currentSprite(ch, block.spriteId);
      const dist = distanceLabel(ctx.distances, block.distanceId);
      const pos = positionLabel(ctx.distances, block.distanceId, block.positionId);
      return `显示立绘 · ${ch?.name ?? '未指定角色'}${sp ? ` · ${sp.exprName}` : ''}${dist ? ` · ${dist}` : ''}${pos ? ` · ${pos}` : ''}`;
    }
    case 'updateCharacter': {
      const ch = findChar(ctx.characters, block.characterId);
      const sp = currentSprite(ch, block.spriteId);
      const dist = distanceLabel(ctx.distances, block.distanceId);
      const pos = positionLabel(ctx.distances, block.distanceId, block.positionId);
      const parts = [sp?.exprName, dist, pos].filter(Boolean);
      return `更新立绘 · ${ch?.name ?? '未指定角色'}${parts.length ? ` · ${parts.join(' / ')}` : ' · 无变化'}`;
    }
    case 'removeCharacter': {
      const ch = findChar(ctx.characters, block.characterId);
      return `移除立绘 · ${ch?.name ?? '未指定角色'} · ${ENTER_ANIMS[block.exit] ?? block.exit}`;
    }
    case 'camera':
      return `镜头 · ${cameraChips(block).join(' · ')}`;
    case 'curtain':
      return `幕布 · ${CURTAIN_ACTIONS[block.action] ?? block.action}`;
    case 'particle':
      return `粒子 · ${PARTICLE_PRESETS[block.preset] ?? block.preset} · 密度 ${block.density}${block.holdDur == null ? ' · 持续' : ''}`;
    case 'video': {
      const a = findAsset(ctx.assets, block.assetId);
      return `视频 · ${a?.name ?? '未选择视频'}${block.holdDur == null ? ' · 持续' : ''}`;
    }
    case 'illustration': {
      const a = findAsset(ctx.assets, block.assetId);
      return `插图 · ${a?.name ?? '未选择图片'}${block.holdDur == null ? ' · 持续' : ''}`;
    }
    case 'wait':
      return block.dur > 0 ? `等待 ${block.dur.toFixed(2)} 秒` : '等待';
    case 'closeDialogue':
      return '关闭对话框 · 保留立绘与背景';
    default:
      return '指令';
  }
}

// ---------------------------------------------------------------------------
// 卡片
// ---------------------------------------------------------------------------

function BlockCardImpl(props: BlockCardProps) {
  const {
    block,
    rowNo,
    selected,
    current,
    editing,
    collapsed,
    showLineNo,
    characters,
    distances,
    assets,
    onSelect,
    onContextMenu,
    onPointerDown,
    onSeek,
  } = props;

  const meta = BLOCK_META[block.type];
  const [timeDraft, setTimeDraft] = useState<string | null>(null);
  const [picker, setPicker] = useState<{ x: number; y: number } | null>(null);
  const timeInputRef = useRef<HTMLInputElement | null>(null);
  const timeCancelRef = useRef(false);

  const endEdit = useCallback(() => useStore.getState().setUI({ inlineEditId: null }), []);

  const commitText = useCallback(
    (text: string) => {
      const st = useStore.getState();
      const cur = st.project.blocks.find((b) => b.id === block.id);
      if (cur && (cur as { text?: string }).text !== text) {
        st.updateBlock(block.id, { text } as Partial<Block>);
      }
      st.setUI({ inlineEditId: null });
    },
    [block.id],
  );

  const commitTime = useCallback(
    (raw: string) => {
      const parsed = parseTimeInput(raw);
      if (parsed != null) {
        const st = useStore.getState();
        const cur = st.project.blocks.find((b) => b.id === block.id);
        if (cur && Math.abs(cur.start - parsed) > 1e-6) st.updateBlock(block.id, { start: parsed } as Partial<Block>);
      }
      setTimeDraft(null);
    },
    [block.id],
  );

  // 打开差分表情浮层
  const openPicker = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const width = 236;
    setPicker({
      x: Math.max(8, Math.min(r.left, window.innerWidth - width - 12)),
      y: Math.max(8, Math.min(r.bottom + 6, window.innerHeight - 268)),
    });
  }, []);

  // 浮层外部：Esc / 滚动关闭
  useEffect(() => {
    if (!picker) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPicker(null);
    };
    const onScroll = () => setPicker(null);
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [picker]);

  useEffect(() => {
    if (timeDraft !== null) timeInputRef.current?.focus();
  }, [timeDraft]);

  const textClick = (e: React.MouseEvent) => {
    if (e.shiftKey || e.ctrlKey || e.metaKey) return; // 交给卡片做多选
    e.stopPropagation();
    onSelect(block.id, e);
    if (isTextEditableBlock(block.type)) useStore.getState().setUI({ inlineEditId: block.id });
  };

  const chars = characters;
  const ctx: BlockListContext = { characters: chars, distances, assets };

  // ---- 各类型内容 ----
  const renderContent = (): React.ReactNode => {
    switch (block.type) {
      case 'dialogue': {
        const ch = findChar(chars, block.characterId);
        const sprite = currentSprite(ch, block.spriteId);
        const url = findAsset(assets, sprite?.assetId)?.url;
        return (
          <div className="sc-dialogue">
            <div className="sc-dlg-top">
              <Avatar url={url} crop={sprite?.avatarCrop} color={ch?.color} name={ch?.name} size={26} />
              <span className="sc-cname" style={{ color: ch?.color ?? 'var(--text-3)' }}>
                {ch?.name || '未指定角色'}
              </span>
              {ch && (
                <button className="sc-expr" onClick={openPicker} title="点击切换差分表情">
                  {sprite?.exprName ?? '默认表情'}
                  <Icon name="chevronDown" size={9} />
                </button>
              )}
              {block.voiceAssetId && (
                <span className="badge accent sc-voice-badge">
                  <Icon name="mic" size={9} /> 语音
                </span>
              )}
              {block.hidePortrait && <span className="badge">隐藏立绘</span>}
            </div>
            {editing ? (
              <InlineTextEditor initial={block.text} rows={2} onCommit={commitText} onCancel={endEdit} />
            ) : (
              <div className="sc-text sc-dlg-text" onClick={textClick}>
                {block.text || <span className="sc-placeholder">点击输入台词…</span>}
              </div>
            )}
          </div>
        );
      }
      case 'narration':
        return editing ? (
          <InlineTextEditor initial={block.text} rows={2} onCommit={commitText} onCancel={endEdit} />
        ) : (
          <div className="sc-text sc-narration" onClick={textClick}>
            {block.text || <span className="sc-placeholder">点击输入旁白…</span>}
          </div>
        );
      case 'paragraph':
        return (
          <div className="sc-para">
            <span className="badge">段落</span>
            {editing ? (
              <InlineTextEditor initial={block.text} rows={3} onCommit={commitText} onCancel={endEdit} />
            ) : (
              <div className="sc-text sc-paragraph" onClick={textClick}>
                {block.text || <span className="sc-placeholder">点击输入段落正文…</span>}
              </div>
            )}
          </div>
        );
      case 'comment':
        return editing ? (
          <InlineTextEditor initial={block.text} rows={2} onCommit={commitText} onCancel={endEdit} />
        ) : (
          <div className="sc-text sc-comment" onClick={textClick}>
            <Icon name="info" size={11} /> {block.text || '点击输入注释…'}
          </div>
        );
      case 'scene': {
        const asset = findAsset(assets, block.bgAssetId);
        return (
          <div className="sc-scene">
            {asset?.url ? (
              <img className="sc-thumb" src={asset.url} alt="" draggable={false} />
            ) : (
              <span className="sc-thumb sc-thumb-color" style={{ background: block.color }} />
            )}
            <span className="sc-scene-name ellipsis">{asset?.name ?? '纯色背景'}</span>
            <span className="sc-chip">转场 · {TRANSITIONS[block.transition] ?? block.transition}</span>
            {block.transitionDur > 0 && <span className="sc-chip dim">{fmtDur(block.transitionDur)}</span>}
          </div>
        );
      }
      case 'sound': {
        const asset = findAsset(assets, block.assetId);
        return (
          <div className="sc-sound">
            <span className={'sc-sound-ic ' + block.soundKind}>
              <Icon name={block.soundKind === 'voice' ? 'mic' : block.soundKind === 'se' ? 'volume' : 'music'} size={13} />
            </span>
            <span className="sc-sound-name ellipsis">{block.label ?? asset?.name ?? '未选择音频素材'}</span>
            <span className={'badge ' + (block.soundKind === 'bgm' ? 'amber' : '')}>{SOUND_KINDS[block.soundKind]}</span>
            {block.loop && <span className="sc-chip dim">循环</span>}
            <MiniWave peaks={asset?.peaks} seed={block.assetId || block.id} />
            <span className="sc-sound-vol dim">{Math.round(block.volume * 100)}%</span>
          </div>
        );
      }
      case 'showCharacter':
      case 'updateCharacter': {
        const ch = findChar(chars, block.characterId);
        const sprite = currentSprite(ch, block.spriteId);
        const url = findAsset(assets, sprite?.assetId)?.url;
        const dist = distanceLabel(distances, block.distanceId);
        const pos = positionLabel(distances, block.distanceId, block.positionId);
        const chips: string[] = [];
        if (sprite) chips.push(`${sprite.exprName}`);
        if (dist) chips.push(dist);
        if (pos) chips.push(pos);
        if (block.opacity != null && block.opacity < 1) chips.push(`透明度 ${Math.round(block.opacity * 100)}%`);
        if (block.scale != null && Math.abs(block.scale - 1) > 0.001) chips.push(`缩放 ${block.scale.toFixed(2)}×`);
        if (block.type === 'updateCharacter' && block.easing) chips.push(EASING_LABELS[block.easing] ?? block.easing);
        return (
          <div className="sc-char">
            <Avatar url={url} crop={sprite?.avatarCrop} color={ch?.color} name={ch?.name} size={26} />
            <span className="sc-cname" style={{ color: ch?.color ?? 'var(--text-3)' }}>
              {ch?.name || '未指定角色'}
            </span>
            {chips.length ? (
              chips.map((c, i) => (
                <span key={i} className="sc-chip">
                  {c}
                </span>
              ))
            ) : (
              <span className="sc-chip dim">无参数变更</span>
            )}
          </div>
        );
      }
      case 'removeCharacter': {
        const ch = findChar(chars, block.characterId);
        const sprite = currentSprite(ch);
        const url = findAsset(assets, sprite?.assetId)?.url;
        return (
          <div className="sc-char">
            <Avatar url={url} crop={sprite?.avatarCrop} color={ch?.color} name={ch?.name} size={26} />
            <span className="sc-cname" style={{ color: ch?.color ?? 'var(--text-3)' }}>
              {ch?.name || '未指定角色'}
            </span>
            <span className="sc-chip">退场 · {ENTER_ANIMS[block.exit] ?? block.exit}</span>
            {block.exitDur > 0 && <span className="sc-chip dim">{fmtDur(block.exitDur)}</span>}
          </div>
        );
      }
      case 'camera':
        return <div className="sc-summary">{cameraChips(block).join(' · ')}</div>;
      case 'stopSound':
        return (
          <div className="sc-summary">
            <Icon name="mute" size={12} /> 停止 {stopSoundTarget(block.target)}
            <span className="sc-chip dim">淡出 {block.fade.toFixed(1)}s</span>
          </div>
        );
      case 'curtain':
        return (
          <div className="sc-summary">
            <Icon name="layers" size={12} /> {CURTAIN_ACTIONS[block.action] ?? block.action}
            <span className="sc-swatch" style={{ background: block.color }} />
            <span className="sc-chip dim">
              {block.closeDur.toFixed(1)}s / {block.openDur.toFixed(1)}s
            </span>
          </div>
        );
      case 'particle':
        return (
          <div className="sc-summary">
            <Icon name="sparkles" size={12} /> {PARTICLE_PRESETS[block.preset] ?? block.preset}
            <span className="sc-chip dim">密度 {block.density}</span>
            <span className="sc-chip dim">{block.holdDur == null ? '持续' : `限时 ${fmtDur(block.holdDur)}`}</span>
          </div>
        );
      case 'video': {
        const asset = findAsset(assets, block.assetId);
        return (
          <div className="sc-summary">
            <Icon name="video" size={12} /> {asset?.name ?? '未选择视频'}
            <span className="sc-chip dim">
              {Math.round(block.width * 100)}% × {Math.round(block.height * 100)}%
            </span>
            <span className="sc-chip dim">{block.holdDur == null ? '持续' : `限时 ${fmtDur(block.holdDur)}`}</span>
          </div>
        );
      }
      case 'illustration': {
        const asset = findAsset(assets, block.assetId);
        return (
          <div className="sc-summary">
            <Icon name="image" size={12} /> {asset?.name ?? '未选择图片'}
            <span className="sc-chip dim">
              {Math.round(block.width * 100)}% × {Math.round(block.height * 100)}%
            </span>
            <span className="sc-chip dim">{block.holdDur == null ? '持续' : `限时 ${fmtDur(block.holdDur)}`}</span>
          </div>
        );
      }
      case 'floatingText':
        return editing ? (
          <InlineTextEditor initial={block.text} rows={2} onCommit={commitText} onCancel={endEdit} />
        ) : (
          <div className="sc-float-row">
            <div className="sc-text sc-float" onClick={textClick}>
              {block.text || <span className="sc-placeholder">点击输入浮动文字…</span>}
            </div>
            <span className="sc-chip dim">字号 {Math.round(block.size)}</span>
            <span className="sc-swatch" style={{ background: block.color }} />
          </div>
        );
      case 'wait':
        return (
          <div className="sc-summary">
            <Icon name="clock" size={12} /> 等待 {block.dur.toFixed(2)} 秒
          </div>
        );
      case 'closeDialogue':
        return (
          <div className="sc-summary">
            <Icon name="minus" size={12} /> 收起对话框，保留立绘与背景
          </div>
        );
      default:
        return null;
    }
  };

  // ---- 差分表情选择浮层 ----
  const ch = block.type === 'dialogue' ? findChar(chars, block.characterId) : undefined;
  const activeSprite = block.type === 'dialogue' ? currentSprite(ch, block.spriteId) : undefined;
  const spritePicker =
    picker && ch
      ? createPortal(
          <div
            className="sc-sprite-mask"
            onPointerDown={(e) => {
              e.stopPropagation();
              setPicker(null);
            }}
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            onContextMenu={(e) => e.stopPropagation()}
          >
            <div
              className="sc-sprite-pop"
              style={{ left: picker.x, top: picker.y }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <div className="sc-sprite-pop-head">
                <Icon name="user" size={12} />
                切换差分表情
                <span className="spacer" />
                <span className="dim ellipsis">{ch.name}</span>
              </div>
              <div className="sc-sprite-grid">
                {ch.sprites.length ? (
                  ch.sprites.map((sp) => {
                    const url = findAsset(assets, sp.assetId)?.url;
                    return (
                      <button
                        key={sp.id}
                        className={'sc-sprite-opt' + (sp.id === activeSprite?.id ? ' active' : '')}
                        title={sp.exprName}
                        onClick={() => {
                          useStore.getState().updateBlock(block.id, { spriteId: sp.id } as Partial<Block>);
                          setPicker(null);
                        }}
                      >
                        <Avatar url={url} crop={sp.avatarCrop} color={ch.color} name={sp.exprName} size={34} />
                        <span className="sc-sprite-name ellipsis">{sp.exprName}</span>
                      </button>
                    );
                  })
                ) : (
                  <div className="sc-sprite-empty dim">该角色还没有差分表情，请在角色面板中添加</div>
                )}
              </div>
              <div className="sc-sprite-pop-foot dim">选中即切换本句表情</div>
            </div>
          </div>,
          document.body,
        )
      : null;

  const className = [
    'sc-card',
    selected ? 'is-selected' : '',
    current ? 'is-current' : '',
    !block.enabled ? 'is-disabled' : '',
    editing ? 'is-editing' : '',
    collapsed ? 'is-collapsed' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={className}
      data-block-id={block.id}
      style={{ '--blk-color': meta.color } as React.CSSProperties}
      onClick={(e) => {
        if (isInteractiveTarget(e.target)) return;
        onSelect(block.id, e);
      }}
      onDoubleClick={(e) => {
        if (isInteractiveTarget(e.target)) return;
        onSeek(block.id);
      }}
      onContextMenu={(e) => onContextMenu(block.id, e)}
      onPointerDown={(e) => {
        if (e.button !== 0 || isInteractiveTarget(e.target)) return;
        onPointerDown(block.id, e);
      }}
    >
      {renderTimeGutter()}
      <div className="sc-main">
        <span className="sc-bar" />
        <div className="sc-body">
          <div className="sc-head">
            <span className="sc-ticon">
              <Icon name={meta.icon} size={13} />
            </span>
            <span className="sc-tname">{meta.label}</span>
            {collapsed && <span className="sc-collapsed-text ellipsis">{blockSummaryText(block, ctx)}</span>}
            <span className="spacer" />
            {editing && <span className="badge accent">编辑中</span>}
            {!block.enabled && <span className="badge">已禁用</span>}
            {block.note && (
              <span className="sc-note" title={block.note}>
                <Icon name="info" size={11} />
              </span>
            )}
            {block.durLocked && (
              <span className="sc-note" title="时长已手动锁定">
                <Icon name="lock" size={10} />
              </span>
            )}
          </div>
          {!collapsed && <div className="sc-content">{renderContent()}</div>}
        </div>
      </div>
      {spritePicker}
    </div>
  );

  // 左侧 74px 槽：行号 / 开始时间 / 时长
  function renderTimeGutter() {
    return (
      <div className="sc-gutter">
        {showLineNo && (
          <span className="sc-lineno" title="拖动卡片可调整顺序">
            {rowNo}
          </span>
        )}
        {timeDraft !== null ? (
          <input
            ref={timeInputRef}
            className="sc-time-input mono"
            value={timeDraft}
            onChange={(e) => setTimeDraft(e.target.value)}
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') {
                e.preventDefault();
                commitTime(timeDraft);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                timeCancelRef.current = true;
                setTimeDraft(null);
              }
            }}
            onBlur={() => {
              if (timeCancelRef.current) {
                timeCancelRef.current = false;
                return;
              }
              if (timeDraft !== null) commitTime(timeDraft);
            }}
          />
        ) : (
          <button
            className="sc-time mono"
            title="点击输入开始时间（秒，或 分:秒）"
            onClick={(e) => {
              e.stopPropagation();
              timeCancelRef.current = false;
              setTimeDraft(block.start.toFixed(3));
            }}
          >
            {fmtTime(block.start)}
          </button>
        )}
        <span className="sc-dur">{durLabel(block)}</span>
      </div>
    );
  }
}

/** 只传必要 props；引用稳定时跳过重渲染 */
export const BlockCard = React.memo(BlockCardImpl);
