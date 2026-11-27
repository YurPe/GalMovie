import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { blockTrackId, buildTracks, useStore } from '../store/useProject';
import type { StoreState, TrackDef } from '../store/useProject';
import type { Asset, Block, BlockType, ParticlePreset, Project, SoundKind } from '../types/project';
import { BLOCK_META, CATEGORY_ORDER, effectiveDuration, isPersistent } from '../types/blockMeta';
import { snapToFrame, totalDuration } from '../engine/state';
import { clamp, fmtDur, fmtTime, fmtTimecode } from '../utils/format';
import { baseName } from '../utils/media';
import { Btn, Icon, IconBtn } from './ui';
import { RULER_HEIGHT, TimelineRuler, chooseRulerStep } from './TimelineRuler';
import { TimelineClip } from './TimelineClip';
import type { ClipDragMode } from './TimelineClip';
import '../styles/timeline.css';

// ---------------------------------------------------------------------------
// 常量
// ---------------------------------------------------------------------------

const ROW_H = 34;
/** 影片末尾留白（秒） */
const TAIL_PAD = 2;
const MIN_CONTENT = 12;
const MIN_DUR = 0.1;
const SNAP_PX = 7;
const MIN_ZOOM = 20;
const MAX_ZOOM = 400;
const LS_HEAD_WIDTH = 'galmovie.timeline.headWidth';
const HEAD_MIN = 96;
const HEAD_MAX = 280;

const SOUND_KIND_LABEL: Record<SoundKind, string> = { bgm: 'BGM', se: '音效', voice: '语音' };

const PARTICLE_LABEL: Record<ParticlePreset, string> = {
  snow: '雪',
  rain: '雨',
  sakura: '樱花',
  fireflies: '萤火',
  stars: '星光',
  fog: '雾',
  bubbles: '气泡',
};

const INSERT_TYPES: BlockType[] = (Object.keys(BLOCK_META) as BlockType[]).filter((t) => BLOCK_META[t].timeline);

// ---------------------------------------------------------------------------
// 纯函数
// ---------------------------------------------------------------------------

function loadHeadWidth(): number {
  try {
    const raw = window.localStorage.getItem(LS_HEAD_WIDTH);
    const v = raw ? Number(raw) : NaN;
    if (isFinite(v) && v >= HEAD_MIN && v <= HEAD_MAX) return Math.round(v);
  } catch {
    /* ignore */
  }
  return 132;
}

function truncateText(text: string, n = 12): string {
  const one = String(text ?? '').replace(/\s+/g, ' ').trim();
  return one.length > n ? `${one.slice(0, n)}…` : one;
}

interface ClipSummary {
  summary: string;
  prefix?: string;
  prefixColor?: string;
  peaks?: number[];
}

/** 指令条上的一行摘要（对白 = 角色名 + 正文前 12 字；声音 = 素材名） */
function makeClipSummary(b: Block, project: Project): ClipSummary {
  switch (b.type) {
    case 'dialogue': {
      const ch = project.characters.find((c) => c.id === b.characterId);
      return {
        prefix: ch?.name || '未指定角色',
        prefixColor: ch?.color,
        summary: truncateText(b.text) || '（空台词）',
      };
    }
    case 'narration':
      return { summary: truncateText(b.text) || '（空旁白）' };
    case 'paragraph':
      return { summary: truncateText(b.text) || '（空段落）' };
    case 'comment':
      return { summary: truncateText(b.text) || '注释' };
    case 'floatingText':
      return { summary: truncateText(b.text) || '浮动文字' };
    case 'sound': {
      const asset = project.assets.find((a) => a.id === b.assetId);
      return { summary: truncateText(b.label || asset?.name || '未选择音频', 16), peaks: asset?.peaks };
    }
    case 'stopSound':
      return { summary: b.target === 'all' ? '停止全部声音' : '停止声音' };
    case 'scene': {
      const asset = project.assets.find((a) => a.id === b.bgAssetId);
      return { summary: asset ? baseName(asset.name) : '场景 · 纯色' };
    }
    case 'camera':
      return { summary: b.reset ? '镜头复位' : `镜头 ${b.params.zoom.toFixed(2)}×` };
    case 'showCharacter':
    case 'updateCharacter':
    case 'removeCharacter': {
      const ch = project.characters.find((c) => c.id === b.characterId);
      const label = b.type === 'showCharacter' ? '显示立绘' : b.type === 'updateCharacter' ? '更新立绘' : '移除立绘';
      return { prefix: ch?.name, prefixColor: ch?.color, summary: label };
    }
    case 'curtain':
      return { summary: b.action === 'close' ? '幕布合上' : b.action === 'open' ? '幕布打开' : '幕布合开' };
    case 'particle':
      return { summary: PARTICLE_LABEL[b.preset] ?? '粒子' };
    case 'video': {
      const asset = project.assets.find((a) => a.id === b.assetId);
      return { summary: asset ? baseName(asset.name) : '视频' };
    }
    case 'illustration': {
      const asset = project.assets.find((a) => a.id === b.assetId);
      return { summary: asset ? baseName(asset.name) : '演出插图' };
    }
    case 'wait':
      return { summary: `等待 ${fmtDur(b.dur)}` };
    case 'closeDialogue':
      return { summary: '关闭对话框' };
  }
  return { summary: '' };
}

/** 持续型声音被哪条 stopSound 停掉（秒）；取其后最近的一条 */
function soundStopEnd(block: Block, blocks: Block[]): number | null {
  if (block.type !== 'sound') return null;
  let end: number | null = null;
  for (const b of blocks) {
    if (b.type !== 'stopSound' || !b.enabled) continue;
    if (b.start <= block.start + 1e-6) continue;
    if (b.target === 'all' || b.target === block.id || b.target === block.soundKind) {
      if (end == null || b.start < end) end = b.start;
    }
  }
  return end;
}

interface ClipEntry {
  block: Block;
  summary: string;
  prefix?: string;
  prefixColor?: string;
  peaks?: number[];
  /** 持续型指令的虚线尾巴长度（秒） */
  tailDur: number;
  canResize: boolean;
}

interface RowEntry {
  def: TrackDef;
  clips: ClipEntry[];
  ids: string[];
  count: number;
  allDisabled: boolean;
}

interface TimelineModel {
  rows: RowEntry[];
  /** 时间轴内容总长（含末尾留白），秒 */
  contentEnd: number;
  /** totalDuration(project) —— 状态栏/时间码使用的影片总长 */
  total: number;
}

function buildTimelineModel(project: Project): TimelineModel {
  const total = totalDuration(project);
  let filmEnd = total;
  for (const b of project.blocks) {
    filmEnd = Math.max(filmEnd, b.start + Math.max(0, b.dur), b.start + Math.max(0, effectiveDuration(b)));
  }
  const contentEnd = Math.max(MIN_CONTENT, filmEnd + TAIL_PAD);

  const grouped = new Map<string, Block[]>();
  for (const b of project.blocks) {
    const tid = blockTrackId(b);
    const list = grouped.get(tid);
    if (list) list.push(b);
    else grouped.set(tid, [b]);
  }

  // buildTracks 只列出存在的角色；角色被删除后 characterId 变空的指令会落在 char:none，
  // 兜底造一条「未分配角色」轨道，避免这些指令在时间轴上凭空消失。
  const tracks = buildTracks(project);
  const known = new Set(tracks.map((t) => t.id));
  for (const tid of grouped.keys()) {
    if (known.has(tid)) continue;
    tracks.push({
      id: tid,
      label: '未分配角色',
      category: 'character',
      color: '#818da4',
      hint: '角色已删除的立绘 / 对白指令',
    });
    known.add(tid);
  }

  const rows: RowEntry[] = tracks.map((def) => {
    const list = (grouped.get(def.id) ?? []).slice().sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
    const clips: ClipEntry[] = list.map((block) => {
      const info = makeClipSummary(block, project);
      const persistent = isPersistent(block);
      let tailDur = 0;
      if (persistent) {
        const stopAt = soundStopEnd(block, project.blocks);
        const end = stopAt != null ? stopAt : filmEnd;
        tailDur = Math.max(0.4, end - block.start);
      }
      const eff = effectiveDuration(block);
      return {
        block,
        summary: info.summary,
        prefix: info.prefix,
        prefixColor: info.prefixColor,
        peaks: info.peaks,
        tailDur,
        canResize: !persistent && eff > 0.0001,
      };
    });
    const ids = list.map((b) => b.id);
    return {
      def,
      clips,
      ids,
      count: list.length,
      allDisabled: list.length > 0 && list.every((b) => !b.enabled),
    };
  });

  return { rows, contentEnd, total };
}

function trackIcon(def: TrackDef): string {
  switch (def.category) {
    case 'character':
      return 'user';
    case 'camera':
      return 'camera';
    case 'scene':
      return 'image';
    case 'audio':
      return def.id === 'voice' ? 'mic' : def.id === 'se' ? 'wave' : 'music';
    case 'fx':
      return 'sparkles';
    default:
      return 'book';
  }
}

/** tooltip 正文：类型 + 开始/时长 + 指令内容 */
function describeBlock(b: Block, project: Project): { meta: string; body: string } {
  const eff = effectiveDuration(b);
  const persistent = isPersistent(b);
  const durText = persistent ? '持续（直到停止）' : eff <= 0.0001 ? '瞬时' : `时长 ${fmtDur(eff)}`;
  const head = `开始 ${fmtTime(b.start, true)} · ${durText}`;
  let body = '';
  switch (b.type) {
    case 'dialogue': {
      const ch = project.characters.find((c) => c.id === b.characterId);
      body = `${ch?.name ?? '未指定角色'}：${b.text}`;
      break;
    }
    case 'narration':
    case 'paragraph':
    case 'comment':
    case 'floatingText':
      body = b.text;
      break;
    case 'sound': {
      const asset = project.assets.find((a) => a.id === b.assetId);
      body = `${b.label || asset?.name || '未选择音频'} · ${SOUND_KIND_LABEL[b.soundKind]}`;
      break;
    }
    case 'scene': {
      const asset = project.assets.find((a) => a.id === b.bgAssetId);
      body = asset ? asset.name : '纯色背景';
      break;
    }
    case 'showCharacter':
    case 'updateCharacter':
    case 'removeCharacter': {
      const ch = project.characters.find((c) => c.id === b.characterId);
      const label = b.type === 'showCharacter' ? '立绘上场' : b.type === 'updateCharacter' ? '更新立绘' : '立绘退场';
      body = `${label}${ch ? ` · ${ch.name}` : '（未指定角色）'}`;
      break;
    }
    case 'camera':
      body = b.reset ? '镜头复位' : `缩放 ${b.params.zoom.toFixed(2)}× · 偏移 ${b.params.x.toFixed(2)}, ${b.params.y.toFixed(2)}`;
      break;
    case 'curtain':
      body = b.action === 'close' ? '幕布合上' : b.action === 'open' ? '幕布打开' : '幕布合上再打开';
      break;
    case 'particle':
      body = `${PARTICLE_LABEL[b.preset] ?? '粒子'} · 密度 ${b.density}`;
      break;
    case 'video': {
      const asset = project.assets.find((a) => a.id === b.assetId);
      body = asset?.name ?? '未选择视频';
      break;
    }
    case 'illustration': {
      const asset = project.assets.find((a) => a.id === b.assetId);
      body = asset?.name ?? '未选择插图';
      break;
    }
    case 'wait':
      body = `等待 ${fmtDur(b.dur)}`;
      break;
    case 'closeDialogue':
      body = '收起对话框，保留立绘与背景';
      break;
    case 'stopSound':
      body = b.target === 'all' ? '停止全部声音' : `停止声音 · ${b.target}`;
      break;
    default:
      break;
  }
  return { meta: head, body };
}

/**
 * 调整时长。大多数指令直接 resizeBlock；
 * 但演出插图（holdDur 非空）与浮动文字以 holdDur 决定可见时长，需同步写 holdDur，
 * 否则拖动手柄在画面上没有效果。
 */
function applyResizeDuration(st: StoreState, id: string, dur: number) {
  const b = st.project.blocks.find((x) => x.id === id);
  if (!b) return;
  if (b.type === 'floatingText') {
    const holdDur = Math.max(0.05, dur - b.enterDur - b.exitDur);
    st.updateBlock(id, { holdDur, dur } as any, { history: false });
    return;
  }
  if (b.type === 'illustration' && b.holdDur != null) {
    st.updateBlock(id, { holdDur: dur, dur } as any, { history: false });
    return;
  }
  st.resizeBlock(id, dur, true);
}

// ---------------------------------------------------------------------------
// 拖动会话
// ---------------------------------------------------------------------------

interface DragMoveItem {
  id: string;
  start: number;
  dur: number;
  /** 有效时长（用于吸附尾边缘） */
  eff: number;
}

interface DragSession {
  mode: ClipDragMode;
  primaryId: string;
  startX: number;
  zoom: number;
  fps: number;
  snap: boolean;
  items: DragMoveItem[];
  edges: number[];
  moved: boolean;
  lastStart: number;
  lastEnd: number;
  finish: (cancel: boolean) => void;
}

// ---------------------------------------------------------------------------
// 小块：时间码、播放头、跟随滚动（各自只订阅 playhead，避免整树每帧重渲染）
// ---------------------------------------------------------------------------

const TimecodeReadout = React.memo(function TimecodeReadout({ fps, total }: { fps: number; total: number }) {
  const playhead = useStore((s) => s.ui.playhead);
  return (
    <span className="tl-time" title="播放头时间码 / 影片总长">
      <span className="tl-time-cur">{fmtTimecode(playhead, fps)}</span>
      <span className="tl-time-total">/ {fmtTimecode(total, fps)}</span>
    </span>
  );
});

const PlayheadHandle = React.memo(function PlayheadHandle({
  zoom,
  onScrubStart,
}: {
  zoom: number;
  onScrubStart: (clientX: number) => void;
}) {
  const playhead = useStore((s) => s.ui.playhead);
  return (
    <div
      className="tl-playhead-handle"
      style={{ left: playhead * zoom }}
      title="拖动播放头"
      onMouseDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        onScrubStart(e.clientX);
      }}
    >
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
        <path d="M1 1.2h10L6 10.6z" fill="var(--tl-playhead)" />
      </svg>
    </div>
  );
});

const PlayheadLine = React.memo(function PlayheadLine({ zoom }: { zoom: number }) {
  const playhead = useStore((s) => s.ui.playhead);
  return <div className="tl-playhead-line" style={{ left: playhead * zoom }} />;
});

const PlaybackFollower = React.memo(function PlaybackFollower({
  scrollRef,
  zoom,
}: {
  scrollRef: React.RefObject<HTMLDivElement>;
  zoom: number;
}) {
  const playhead = useStore((s) => s.ui.playhead);
  const playing = useStore((s) => s.ui.playing);
  useEffect(() => {
    if (!playing) return;
    const el = scrollRef.current;
    if (!el) return;
    const x = playhead * zoom;
    if (x < el.scrollLeft + 32) el.scrollLeft = Math.max(0, x - 32);
    else if (x > el.scrollLeft + el.clientWidth - 96) el.scrollLeft = Math.max(0, x - (el.clientWidth - 96));
  }, [playhead, playing, scrollRef, zoom]);
  return null;
});

// ---------------------------------------------------------------------------
// 空状态
// ---------------------------------------------------------------------------

function EmptyHint({ onAudio, onDialogue }: { onAudio: () => void; onDialogue: () => void }) {
  return (
    <div className="tl-empty-hint">
      <Icon name="timeline" size={26} />
      <div>双击任意轨道插入第一条指令</div>
      <div className="tl-empty-actions">
        <Btn
          size="sm"
          icon="music"
          onClick={(e) => {
            e.stopPropagation();
            onAudio();
          }}
        >
          插入示例音频
        </Btn>
        <Btn
          size="sm"
          icon="text"
          onClick={(e) => {
            e.stopPropagation();
            onDialogue();
          }}
        >
          插入示例对白
        </Btn>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 悬浮 tooltip
// ---------------------------------------------------------------------------

function ClipTooltip({ x, y, block, project }: { x: number; y: number; block: Block; project: Project }) {
  const meta = BLOCK_META[block.type];
  const info = describeBlock(block, project);
  const width = 300;
  const left = Math.max(8, Math.min(x + 14, window.innerWidth - width - 10));
  const below = y < 170;
  return (
    <div
      className="tl-tooltip"
      style={{
        left,
        top: below ? y + 18 : y - 12,
        width,
        transform: below ? undefined : 'translateY(-100%)',
      }}
    >
      <div className="tl-tt-head">
        <span className="tl-tt-dot" style={{ background: meta?.color ?? '#7c9cff' }} />
        {meta?.label ?? block.type}
        <span className="tl-tt-en">{meta?.en ?? ''}</span>
      </div>
      <div className="tl-tt-meta">{info.meta}</div>
      {info.body && <div className="tl-tt-body">{info.body}</div>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 时间轴
// ---------------------------------------------------------------------------

export function Timeline() {
  const project = useStore((s) => s.project);
  const zoom = useStore((s) => s.ui.zoom);
  const playing = useStore((s) => s.ui.playing);
  const snap = useStore((s) => s.project.settings.snap);
  const selectedIds = useStore((s) => s.ui.selectedBlockIds);
  const setUI = useStore((s) => s.setUI);
  const setSettings = useStore((s) => s.setSettings);
  const fps = project.canvas.fps;

  const model = useMemo(() => buildTimelineModel(project), [project]);
  const modelRef = useRef(model);
  modelRef.current = model;

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  // ---- 布局 / refs ----
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const headsRef = useRef<HTMLDivElement>(null);
  const rowsRef = useRef<HTMLDivElement>(null);
  const insertWrapRef = useRef<HTMLDivElement>(null);

  const [headWidth, setHeadWidth] = useState<number>(loadHeadWidth);
  const [viewW, setViewW] = useState(0);

  // ---- 交互状态 ----
  const [dragIds, setDragIds] = useState<string[]>([]);
  const [dragTip, setDragTip] = useState<string | null>(null);
  const [hover, setHover] = useState<{ x: number; y: number; block: Block } | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; blockId: string } | null>(null);
  const [insertOpen, setInsertOpen] = useState(false);
  const [dropTrack, setDropTrack] = useState<string | null>(null);

  const dragRef = useRef<DragSession | null>(null);
  const dragSet = useMemo(() => new Set(dragIds), [dragIds]);
  const hoverTimer = useRef<number | undefined>(undefined);
  const pendingScroll = useRef<{ time: number; screenX: number } | { reset: true } | null>(null);

  // 轨道头宽度持久化
  useEffect(() => {
    try {
      window.localStorage.setItem(LS_HEAD_WIDTH, String(Math.round(headWidth)));
    } catch {
      /* ignore */
    }
  }, [headWidth]);

  // 测量时间区可视宽度
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = () => setViewW(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // 卸载时终止进行中的拖动
  useEffect(
    () => () => {
      const session = dragRef.current;
      if (session) session.finish(true);
    },
    [],
  );

  // ---- 缩放（以鼠标位置为锚点） ----
  const applyZoom = useCallback((raw: number, anchorClientX?: number) => {
    const st = useStore.getState();
    const cur = st.ui.zoom;
    const next = Math.round(clamp(raw, MIN_ZOOM, MAX_ZOOM));
    if (Math.abs(next - cur) < 0.5) return;
    const el = scrollRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      const localX =
        anchorClientX != null
          ? clamp(anchorClientX - rect.left, 0, el.clientWidth)
          : clamp(st.ui.playhead * cur - el.scrollLeft, 0, el.clientWidth);
      // 连续滚轮缩放时，用上一次的锚点时间，避免 scrollLeft 尚未更新导致的抖动
      const prev = pendingScroll.current;
      const stable = prev && !('reset' in prev) && Math.abs(prev.screenX - localX) < 1.5;
      const time = stable && prev && !('reset' in prev) ? prev.time : (el.scrollLeft + localX) / cur;
      pendingScroll.current = { time, screenX: localX };
    }
    st.setUI({ zoom: next });
  }, []);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    const pending = pendingScroll.current;
    if (!el || !pending) return;
    pendingScroll.current = null;
    if ('reset' in pending) el.scrollLeft = 0;
    else el.scrollLeft = Math.max(0, pending.time * zoom - pending.screenX);
  }, [zoom]);

  const fitZoom = useCallback(() => {
    const el = scrollRef.current;
    const st = useStore.getState();
    const width = el?.clientWidth ?? 640;
    const next = Math.round(clamp((width - 28) / Math.max(1, modelRef.current.contentEnd), MIN_ZOOM, MAX_ZOOM));
    if (Math.abs(next - st.ui.zoom) < 0.5) {
      if (el) el.scrollLeft = 0;
      pendingScroll.current = null;
      return;
    }
    pendingScroll.current = { reset: true };
    st.setUI({ zoom: next });
  }, []);

  // Ctrl / ⌘ + 滚轮缩放；Shift + 滚轮横向滚动；普通滚轮竖直滚动轨道
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const scroll = scrollRef.current;
      if (!scroll) return;
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        applyZoom(useStore.getState().ui.zoom * Math.exp(-e.deltaY * 0.0016), e.clientX);
        return;
      }
      if (e.shiftKey) {
        e.preventDefault();
        scroll.scrollLeft += Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        return;
      }
      // 没有纵向滚动空间时，让滚轮承担横向滚动（剪辑软件常见手感）
      if (scroll.scrollHeight <= scroll.clientHeight + 1 && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        scroll.scrollLeft += e.deltaY;
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [applyZoom]);

  // Tab：打开「插入指令」菜单（仅当时间轴处于可交互上下文，避免和剧本编辑器的 Tab 冲突）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      const panel = document.querySelector('.tl-panel');
      const overTimeline = !!panel?.matches(':hover');
      const focusedInside = !!(panel && document.activeElement && panel.contains(document.activeElement));
      if (!overTimeline && !focusedInside) return;
      e.preventDefault();
      e.stopPropagation();
      setInsertOpen((v) => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // 点击外部关闭插入菜单
  useEffect(() => {
    if (!insertOpen) return;
    const onDown = (e: MouseEvent) => {
      const el = insertWrapRef.current;
      if (el && e.target instanceof Node && el.contains(e.target)) return;
      setInsertOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [insertOpen]);

  // 右键菜单：点击外部 / Esc 关闭
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && t.closest('.tl-menu')) return;
      setMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(null);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  // ---- 时间换算 / seek ----
  const timeAtClientX = useCallback((clientX: number): number => {
    const el = scrollRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const z = useStore.getState().ui.zoom;
    return clamp((clientX - rect.left + el.scrollLeft) / z, 0, modelRef.current.contentEnd);
  }, []);

  const seekTo = useCallback((t: number) => {
    const st = useStore.getState();
    st.setPlaying(false);
    st.setPlayhead(clamp(t, 0, modelRef.current.contentEnd));
  }, []);

  const startScrub = useCallback(
    (clientX: number) => {
      seekTo(timeAtClientX(clientX));
      const move = (ev: MouseEvent) => seekTo(timeAtClientX(ev.clientX));
      const up = () => {
        window.removeEventListener('mousemove', move);
        window.removeEventListener('mouseup', up);
      };
      window.addEventListener('mousemove', move);
      window.addEventListener('mouseup', up);
    },
    [seekTo, timeAtClientX],
  );

  const scrollToTime = useCallback((t: number) => {
    const el = scrollRef.current;
    if (!el) return;
    const x = Math.max(0, t) * useStore.getState().ui.zoom;
    if (x < el.scrollLeft + 24 || x > el.scrollLeft + el.clientWidth - 80) el.scrollLeft = Math.max(0, x - 80);
  }, []);

  const onScroll = useCallback(() => {
    const el = scrollRef.current;
    if (el && headsRef.current) headsRef.current.scrollTop = el.scrollTop;
  }, []);

  // ---- 拖动 ----
  const startDrag = useCallback((clientX: number, primaryId: string, mode: ClipDragMode, ids: string[]) => {
    if (dragRef.current) return;
    const st = useStore.getState();
    const p = st.project;
    const movingSet = new Set(ids);
    const items: DragMoveItem[] = [];
    for (const id of ids) {
      const b = p.blocks.find((x) => x.id === id);
      if (b) items.push({ id: b.id, start: b.start, dur: b.dur, eff: effectiveDuration(b) });
    }
    if (!items.some((i) => i.id === primaryId)) {
      const b = p.blocks.find((x) => x.id === primaryId);
      if (!b) return;
      items.push({ id: b.id, start: b.start, dur: b.dur, eff: effectiveDuration(b) });
    }
    if (!items.length) return;

    // 吸附候选：其他 clip 的首尾 + 0 秒 + 播放头
    const edges: number[] = [0, st.ui.playhead];
    for (const b of p.blocks) {
      if (movingSet.has(b.id)) continue;
      edges.push(b.start, b.start + Math.max(0, effectiveDuration(b)));
    }

    const session: DragSession = {
      mode,
      primaryId,
      startX: clientX,
      zoom: st.ui.zoom,
      fps: p.canvas.fps,
      snap: p.settings.snap,
      items,
      edges,
      moved: false,
      lastStart: 0,
      lastEnd: 0,
      finish: () => undefined,
    };

    const move = (ev: MouseEvent) => {
      const dxPx = ev.clientX - session.startX;
      if (!session.moved) {
        if (Math.abs(dxPx) <= 1.5) return;
        session.moved = true;
      }
      const s = useStore.getState();
      const dx = dxPx / session.zoom;
      const alt = ev.altKey;

      if (session.mode === 'move') {
        const primary = session.items.find((i) => i.id === session.primaryId);
        if (!primary) return;
        let target = primary.start + dx;
        if (session.snap && !alt) {
          const thr = SNAP_PX / session.zoom;
          let best = target;
          let bestDist = thr;
          for (const edge of session.edges) {
            const dStart = Math.abs(edge - target);
            if (dStart < bestDist) {
              bestDist = dStart;
              best = edge;
            }
            const dEnd = Math.abs(edge - (target + primary.eff));
            if (dEnd < bestDist) {
              bestDist = dEnd;
              best = edge - primary.eff;
            }
            const dCenter = Math.abs(edge - (target + primary.eff / 2));
            if (dCenter < bestDist) {
              bestDist = dCenter;
              best = edge - primary.eff / 2;
            }
          }
          // 播放头
          const dHead = Math.abs(session.edges[1] - target);
          if (dHead < bestDist) best = session.edges[1];
          target = best;
        }
        target = snapToFrame(target, session.fps);
        let delta = target - primary.start;
        const minStart = Math.min(...session.items.map((i) => i.start));
        if (minStart + delta < 0) delta = -minStart;
        for (const item of session.items) s.moveBlockTime(item.id, item.start + delta, true);
        session.lastStart = primary.start + delta;
        session.lastEnd = session.lastStart + primary.eff;
        setDragTip(`${fmtTime(session.lastStart, true)} · 时长 ${fmtDur(primary.eff)}`);
      } else {
        const item = session.items[0];
        if (!item) return;
        let dur = Math.max(MIN_DUR, item.dur + dx);
        if (session.snap && !alt) {
          const thr = SNAP_PX / session.zoom;
          let end = item.start + dur;
          let bestDist = thr;
          for (const edge of session.edges) {
            const d = Math.abs(edge - end);
            if (d < bestDist) {
              bestDist = d;
              end = edge;
            }
          }
          dur = Math.max(MIN_DUR, end - item.start);
        }
        dur = Math.max(MIN_DUR, snapToFrame(dur, session.fps));
        applyResizeDuration(s, item.id, dur);
        session.lastStart = item.start;
        session.lastEnd = item.start + dur;
        setDragTip(`${fmtTime(item.start, true)} → 时长 ${fmtDur(dur)}`);
      }
    };

    const finish = (cancel: boolean) => {
      if (dragRef.current !== session) return;
      dragRef.current = null;
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      document.removeEventListener('keydown', key, true);
      window.removeEventListener('blur', blur);
      setDragIds([]);
      setDragTip(null);
      const s = useStore.getState();
      if (cancel || !session.moved) s.cancelDrag();
      else s.commitDrag();
    };
    const up = () => finish(false);
    const key = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      ev.preventDefault();
      ev.stopPropagation();
      finish(true);
    };
    const blur = () => finish(true);
    session.finish = finish;

    st.beginDrag();
    dragRef.current = session;
    setHover(null);
    setMenu(null);
    setDragIds(ids);
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
    document.addEventListener('keydown', key, true);
    window.addEventListener('blur', blur);
  }, []);

  const onClipMouseDown = useCallback(
    (e: React.MouseEvent, block: Block, mode: ClipDragMode) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      const st = useStore.getState();
      if (mode === 'move' && (e.ctrlKey || e.metaKey || e.shiftKey)) {
        st.selectBlocks([block.id], true);
        return;
      }
      let ids = st.ui.selectedBlockIds;
      if (mode === 'resize') {
        ids = [block.id];
      } else if (!ids.includes(block.id)) {
        st.selectBlocks([block.id]);
        ids = [block.id];
      }
      startDrag(e.clientX, block.id, mode, ids);
    },
    [startDrag],
  );

  const openMenu = useCallback((e: React.MouseEvent, block: Block) => {
    e.preventDefault();
    e.stopPropagation();
    const st = useStore.getState();
    if (!st.ui.selectedBlockIds.includes(block.id)) st.selectBlocks([block.id]);
    setHover(null);
    setMenu({
      x: Math.max(8, Math.min(e.clientX, window.innerWidth - 210)),
      y: Math.max(8, Math.min(e.clientY, window.innerHeight - 150)),
      blockId: block.id,
    });
  }, []);

  // ---- 悬浮 tooltip ----
  const onHoverStart = useCallback((e: React.MouseEvent, block: Block) => {
    if (dragRef.current) return;
    const x = e.clientX;
    const y = e.clientY;
    if (hoverTimer.current !== undefined) window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(() => setHover({ x, y, block }), 320);
  }, []);

  const onHoverEnd = useCallback(() => {
    if (hoverTimer.current !== undefined) {
      window.clearTimeout(hoverTimer.current);
      hoverTimer.current = undefined;
    }
    setHover(null);
  }, []);

  useEffect(
    () => () => {
      if (hoverTimer.current !== undefined) window.clearTimeout(hoverTimer.current);
    },
    [],
  );

  // ---- 双击空白轨道：按轨道类型插入 ----
  const insertOnTrack = useCallback((def: TrackDef, start: number) => {
    const st = useStore.getState();
    const t = Math.max(0, start);
    let created: Block | undefined;
    switch (def.category) {
      case 'script':
        created = st.addBlock('narration', { start: t });
        break;
      case 'character':
        created = st.addBlock('showCharacter', { start: t, characterId: def.characterId });
        break;
      case 'camera':
        created = st.addBlock('camera', { start: t });
        break;
      case 'scene':
        created = st.addBlock('scene', { start: t });
        break;
      case 'audio': {
        created = st.addBlock('sound', { start: t });
        st.setBlockTrack(created.id, def.id);
        const audioAsset = st.project.assets.find((a) => a.kind === 'audio');
        const isBgm = def.id === 'bgm';
        if (audioAsset) {
          st.updateBlock(created.id, {
            assetId: audioAsset.id,
            label: baseName(audioAsset.name),
            soundKind: def.id === 'voice' ? 'voice' : def.id === 'se' ? 'se' : 'bgm',
            loop: isBgm,
            dur: isBgm ? 0 : Math.min(8, audioAsset.duration ?? 3),
          } as any);
        } else {
          st.updateBlock(created.id, { dur: isBgm ? 0 : 2 } as any);
        }
        break;
      }
      case 'fx':
      default:
        created = st.addBlock('floatingText', { start: t });
        break;
    }
    if (!created) return;
    st.selectBlocks([created.id]);
    st.setPlayhead(t);
    st.setPlaying(false);
  }, []);

  const onRowClick = useCallback(
    (e: React.MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('.tl-clip, .tl-empty-hint')) return;
      const st = useStore.getState();
      st.setPlaying(false);
      st.setPlayhead(timeAtClientX(e.clientX));
      if (!e.ctrlKey && !e.metaKey) st.selectBlocks([]);
    },
    [timeAtClientX],
  );

  const onRowDoubleClick = useCallback(
    (e: React.MouseEvent, def: TrackDef) => {
      const target = e.target as HTMLElement;
      if (target.closest('.tl-clip, .tl-empty-hint')) return;
      e.preventDefault();
      insertOnTrack(def, timeAtClientX(e.clientX));
    },
    [insertOnTrack, timeAtClientX],
  );

  /** 点击轨道下方的空白区（如果轨道不满一屏）也 seek */
  const onInnerMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (e.button !== 0) return;
      const target = e.target as HTMLElement;
      if (target.closest('.tl-clip, .tl-row, .tl-ruler, .tl-playhead-handle, .tl-empty-hint')) return;
      e.preventDefault();
      startScrub(e.clientX);
    },
    [startScrub],
  );

  // ---- 工具条「+ 指令」在播放头插入 ----
  const insertBlock = useCallback((type: BlockType) => {
    const st = useStore.getState();
    const start = st.ui.playhead;
    const opts: { start: number; characterId?: string } = { start };
    if (type === 'dialogue' || type === 'showCharacter' || type === 'updateCharacter' || type === 'removeCharacter') {
      opts.characterId = st.ui.selectedCharacterId || st.project.characters[0]?.id;
    }
    const b = st.addBlock(type, opts);
    st.selectBlocks([b.id]);
    setInsertOpen(false);
  }, []);

  // ---- 空工程快捷插入 ----
  const insertSampleAudio = useCallback(() => {
    const st = useStore.getState();
    const asset = st.project.assets.find((a) => a.kind === 'audio');
    if (!asset) {
      st.toast('还没有音频素材，先在左侧素材面板导入', 'warn');
      return;
    }
    const b = st.addBlock('sound', { start: 0 });
    st.updateBlock(b.id, { assetId: asset.id, label: baseName(asset.name), soundKind: 'bgm', loop: true, dur: 0 } as any);
    st.selectBlocks([b.id]);
    st.toast('已插入示例音频', 'ok');
  }, []);

  const insertSampleDialogue = useCallback(() => {
    const st = useStore.getState();
    let ch = st.project.characters[0];
    if (!ch) ch = st.addCharacter({ name: '女主角' });
    const b = st.addBlock('dialogue', { start: 0, characterId: ch.id });
    st.updateBlock(b.id, { text: '……你终于来了。' } as any);
    st.selectBlocks([b.id]);
    st.toast('已插入示例对白', 'ok');
  }, []);

  // ---- 从素材面板拖入 ----
  const dropAssetOnTrack = useCallback((asset: Asset, def: TrackDef, start: number) => {
    const st = useStore.getState();
    const t = Math.max(0, start);
    if (asset.kind === 'audio') {
      const b = st.addBlock('sound', { start: t });
      const isBgm = def.id === 'bgm';
      st.updateBlock(b.id, {
        assetId: asset.id,
        label: baseName(asset.name),
        soundKind: def.id === 'voice' ? 'voice' : def.id === 'se' ? 'se' : 'bgm',
        loop: isBgm,
        dur: isBgm ? 0 : Math.min(12, asset.duration ?? 3),
      } as any);
      if (def.category === 'audio') st.setBlockTrack(b.id, def.id);
      st.selectBlocks([b.id]);
      st.setPlayhead(t);
      st.toast(`已插入声音：${asset.name}`, 'ok');
      return;
    }
    if (asset.kind === 'image') {
      if (def.id === 'scene') {
        const b = st.addBlock('scene', { start: t });
        st.updateBlock(b.id, { bgAssetId: asset.id, dur: 1, transitionDur: 1 } as any);
        st.selectBlocks([b.id]);
        st.setPlayhead(t);
        return;
      }
      const b = st.addBlock('illustration', { start: t });
      st.updateBlock(b.id, { assetId: asset.id } as any);
      st.selectBlocks([b.id]);
      st.setPlayhead(t);
      return;
    }
    const b = st.addBlock('video', { start: t });
    st.updateBlock(b.id, { assetId: asset.id } as any);
    st.selectBlocks([b.id]);
    st.setPlayhead(t);
  }, []);

  const onRowsDragOver = useCallback((e: React.DragEvent) => {
    if (!Array.from(e.dataTransfer.types).includes('text/galmovie-asset')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    const el = rowsRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const idx = Math.floor((e.clientY - rect.top) / ROW_H);
    const id = modelRef.current.rows[idx]?.def.id ?? null;
    setDropTrack((cur) => (cur === id ? cur : id));
  }, []);

  const onRowsDragLeave = useCallback(() => setDropTrack(null), []);

  const onRowsDrop = useCallback(
    (e: React.DragEvent) => {
      setDropTrack(null);
      const assetId = e.dataTransfer.getData('text/galmovie-asset');
      if (!assetId) return;
      e.preventDefault();
      e.stopPropagation();
      const el = rowsRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const idx = Math.floor((e.clientY - rect.top) / ROW_H);
      const row = modelRef.current.rows[idx];
      const asset = useStore.getState().project.assets.find((a) => a.id === assetId);
      if (!row || !asset) return;
      dropAssetOnTrack(asset, row.def, timeAtClientX(e.clientX));
    },
    [dropAssetOnTrack, timeAtClientX],
  );

  // ---- 轨道头分隔条 ----
  const onSplitterDown = useCallback(
    (e: React.MouseEvent) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const startX = e.clientX;
      const startW = headWidth;
      const move = (ev: MouseEvent) => setHeadWidth(clamp(startW + ev.clientX - startX, HEAD_MIN, HEAD_MAX));
      const up = () => {
        window.removeEventListener('mousemove', move);
        window.removeEventListener('mouseup', up);
      };
      window.addEventListener('mousemove', move);
      window.addEventListener('mouseup', up);
    },
    [headWidth],
  );

  // ---- 渲染数据 ----
  const contentWidth = Math.max(Math.ceil(model.contentEnd * zoom) + 48, viewW);
  const gridStep = chooseRulerStep(zoom) * zoom;
  const rowsStyle: React.CSSProperties = {
    height: model.rows.length * ROW_H,
    ...(gridStep >= 48
      ? { backgroundImage: `repeating-linear-gradient(to right, rgba(255,255,255,0.045) 0 1px, transparent 1px ${gridStep}px)` }
      : {}),
  };
  const menuIds = () => {
    const st = useStore.getState();
    return st.ui.selectedBlockIds.length ? st.ui.selectedBlockIds : menu ? [menu.blockId] : [];
  };

  return (
    <div
      ref={rootRef}
      className={'panel tl-panel' + (dragIds.length ? ' tl-dragging' : '')}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* ---------- 工具条 ---------- */}
      <div className="tl-toolbar">
        <IconBtn
          icon={playing ? 'pause' : 'play'}
          title="播放 / 暂停 (空格)"
          active={playing}
          onClick={() => useStore.getState().togglePlay()}
        />
        <IconBtn
          icon="skipBack"
          title="回到开头 (Home)"
          onClick={() => {
            const st = useStore.getState();
            st.setPlaying(false);
            st.setPlayhead(0);
          }}
        />
        <span className="tl-sep" />
        <TimecodeReadout fps={fps} total={model.total} />
        <span className="tl-sep" />
        <IconBtn icon="zoomOut" title="缩小时间轴（Ctrl/⌘ + 滚轮）" onClick={() => applyZoom(zoom / 1.25)} />
        <span className="tl-zoom-val" title="时间轴缩放（像素 / 秒）">
          {Math.round(zoom)} px/s
        </span>
        <IconBtn icon="zoomIn" title="放大时间轴（Ctrl/⌘ + 滚轮）" onClick={() => applyZoom(zoom * 1.25)} />
        <Btn size="sm" variant="ghost" onClick={fitZoom} title="缩放到刚好显示全部内容">
          适配
        </Btn>
        <span className="tl-sep" />
        <IconBtn
          icon="magnet"
          title={snap ? '吸附：开（拖动时按住 Alt 临时关闭）' : '吸附：关'}
          active={snap}
          onClick={() => setSettings({ snap: !snap })}
        />
        <span className="tl-hint">
          {model.rows.length} 条轨道 · {project.blocks.length} 条指令 · 双击轨道插入
        </span>
        <div className="tl-insert-wrap" ref={insertWrapRef}>
          <Btn size="sm" variant="primary" icon="plus" onClick={() => setInsertOpen((v) => !v)} title="在播放头插入指令 (Tab)">
            指令
          </Btn>
          {insertOpen && (
            <div className="tl-popover">
              {CATEGORY_ORDER.map((cat) => {
                const types = INSERT_TYPES.filter((t) => BLOCK_META[t].category === cat);
                if (!types.length) return null;
                return (
                  <React.Fragment key={cat}>
                    <div className="tl-pop-label">{cat}</div>
                    {types.map((t) => (
                      <button key={t} type="button" className="tl-pop-item" onClick={() => insertBlock(t)}>
                        <span className="tl-pop-dot" style={{ background: BLOCK_META[t].color }} />
                        <Icon name={BLOCK_META[t].icon} size={12} />
                        {BLOCK_META[t].label}
                        <span className="tl-pop-en">{BLOCK_META[t].en}</span>
                      </button>
                    ))}
                  </React.Fragment>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ---------- 主体 ---------- */}
      <div className="tl-main">
        {/* 轨道头 */}
        <div className="tl-heads" style={{ width: headWidth }}>
          <div className="tl-heads-gap" style={{ height: RULER_HEIGHT }} />
          <div className="tl-heads-scroll" ref={headsRef}>
            {model.rows.map((row, i) => (
              <div
                key={row.def.id}
                className={'tl-track-head' + (i % 2 ? ' alt' : '') + (row.allDisabled ? ' disabled' : '')}
                style={{ height: ROW_H }}
                title={row.def.hint}
              >
                <span
                  className="tl-track-dot"
                  style={{ background: row.def.color, opacity: row.def.category === 'character' ? 1 : 0.55 }}
                />
                <Icon
                  name={trackIcon(row.def)}
                  size={12}
                  className="tl-track-icon"
                  style={row.def.category === 'character' ? { color: row.def.color } : undefined}
                />
                <span className="tl-track-name">{row.def.label}</span>
                {row.count > 0 && <span className="tl-track-count">{row.count}</span>}
                {row.count > 0 && (
                  <button
                    type="button"
                    className="tl-track-eye"
                    title={row.allDisabled ? '启用整轨' : '禁用整轨'}
                    onClick={() => useStore.getState().toggleBlockEnabled(row.ids)}
                  >
                    <Icon name={row.allDisabled ? 'eyeOff' : 'eye'} size={12} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="tl-heads-splitter splitter-v" onMouseDown={onSplitterDown} title="拖动调整轨道头宽度" />

        {/* 时间区（标尺 + 轨道共用一个滚动容器） */}
        <div className="tl-scroll" ref={scrollRef} onScroll={onScroll}>
          <div
            className="tl-inner"
            style={{ width: contentWidth, height: RULER_HEIGHT + model.rows.length * ROW_H, minHeight: '100%' }}
            onMouseDown={onInnerMouseDown}
          >
            <div className="tl-ruler-wrap" style={{ height: RULER_HEIGHT }}>
              <TimelineRuler zoom={zoom} duration={model.contentEnd + 48 / Math.max(1, zoom)} onSeekStart={startScrub} />
              <PlayheadHandle zoom={zoom} onScrubStart={startScrub} />
            </div>

            <div
              className="tl-rows"
              ref={rowsRef}
              style={rowsStyle}
              onDragOver={onRowsDragOver}
              onDragLeave={onRowsDragLeave}
              onDrop={onRowsDrop}
            >
              {model.rows.map((row, i) => (
                <div
                  key={row.def.id}
                  className={'tl-row' + (i % 2 ? ' alt' : '') + (dropTrack === row.def.id ? ' drop' : '')}
                  style={{ height: ROW_H }}
                  onClick={onRowClick}
                  onDoubleClick={(e) => onRowDoubleClick(e, row.def)}
                >
                  {row.clips.map((c) => (
                    <TimelineClip
                      key={c.block.id}
                      block={c.block}
                      zoom={zoom}
                      selected={selectedSet.has(c.block.id)}
                      dragging={dragSet.has(c.block.id)}
                      summary={c.summary}
                      prefix={c.prefix}
                      prefixColor={c.prefixColor}
                      peaks={c.peaks}
                      tailDur={c.tailDur}
                      canResize={c.canResize}
                      disabled={!c.block.enabled}
                      onPointerDown={onClipMouseDown}
                      onContextMenu={openMenu}
                      onHoverStart={onHoverStart}
                      onHoverEnd={onHoverEnd}
                    />
                  ))}
                </div>
              ))}
              {project.blocks.length === 0 && <EmptyHint onAudio={insertSampleAudio} onDialogue={insertSampleDialogue} />}
            </div>

            <PlayheadLine zoom={zoom} />
          </div>
        </div>
      </div>

      {/* ---------- 拖动时间提示 ---------- */}
      {dragTip && (
        <div className="tl-drag-tip">
          {dragTip}
          {dragIds.length > 1 ? ` · ${dragIds.length} 条` : ''}
        </div>
      )}

      {/* ---------- 悬停 tooltip ---------- */}
      {hover && !dragRef.current && <ClipTooltip x={hover.x} y={hover.y} block={hover.block} project={project} />}

      {/* ---------- 右键菜单 ---------- */}
      {menu && (
        <div className="tl-menu" style={{ left: menu.x, top: menu.y }}>
          <button
            type="button"
            className="tl-menu-item"
            onClick={() => {
              const st = useStore.getState();
              st.duplicateBlocks(menuIds());
              setMenu(null);
            }}
          >
            <Icon name="copy" size={13} />
            复制
            <span className="kbd">Ctrl+D</span>
          </button>
          <button
            type="button"
            className="tl-menu-item danger"
            onClick={() => {
              const st = useStore.getState();
              st.removeBlocks(menuIds());
              setMenu(null);
            }}
          >
            <Icon name="trash" size={13} />
            删除
            <span className="kbd">Del</span>
          </button>
          <div className="tl-menu-sep" />
          <button
            type="button"
            className="tl-menu-item"
            onClick={() => {
              const st = useStore.getState();
              const b = st.project.blocks.find((x) => x.id === menu.blockId);
              st.selectBlocks([menu.blockId]);
              if (b) {
                st.setPlaying(false);
                st.setPlayhead(b.start);
                scrollToTime(b.start);
              }
              setMenu(null);
            }}
          >
            <Icon name="flag" size={13} />
            在剧本中定位
          </button>
        </div>
      )}

      <PlaybackFollower scrollRef={scrollRef} zoom={zoom} />
    </div>
  );
}
