/**
 * GalMovie — 剧本编辑器（ScriptEditor）
 *
 * 对齐 LetsGal Studio 的剧本面板：
 *  - 顶部工具条：当前场次 / 指令总数 / 插入指令 / 跳到播放头 / 折叠全部 / 卡片↔纯文本 / 编辑器设置
 *  - 主体：Block 卡片列表（行号 · 开始时间 · 时长 + 类型预览），可多选、右键菜单、拖拽排序
 *  - 纯文本视图：单行紧凑展示，可原地编辑文本类 Block 的正文
 *  - 快捷键：Tab 插入菜单、↑↓ 切换选中、Enter 编辑选中文本（Ctrl/⌘+D 由 App 处理）
 *
 * 性能：不订阅 playhead 高频变化；用 selector 只取「播放头所在 block id」与「场次名」两个原始值，
 * 卡片由 React.memo 包裹并只接收必要 props。
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Block } from '../types/project';
import { BLOCK_META } from '../types/blockMeta';
import type { StoreState } from '../store/useProject';
import { blockEnd, deriveChapters, sortedBlocks, useStore } from '../store/useProject';
import { uid } from '../types/defaults';
import { fmtDur, fmtTime } from '../utils/format';
import { Btn, Icon, IconBtn, NumberInput, Segmented, Toggle } from './ui';
import type { BlockListContext } from './BlockCard';
import { BlockCard, blockSummaryText, isTextEditableBlock } from './BlockCard';
import { InsertMenu } from './InsertMenu';
import '../styles/script.css';

// ---------------------------------------------------------------------------
// 编辑器设置（localStorage）
// ---------------------------------------------------------------------------

interface EditorSettings {
  fontSize: number;
  lineHeight: number;
  gap: number;
  showLineNo: boolean;
  view: 'card' | 'text';
  collapsedAll: boolean;
}

const SETTINGS_KEY = 'galmovie.script.editor';

const DEFAULT_SETTINGS: EditorSettings = {
  fontSize: 12.5,
  lineHeight: 1.66,
  gap: 6,
  showLineNo: true,
  view: 'card',
  collapsedAll: false,
};

function loadSettings(): EditorSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<EditorSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      view: parsed.view === 'text' ? 'text' : 'card',
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

// ---------------------------------------------------------------------------
// 高频 selector（只返回原始值，避免每帧整列表重渲染）
// ---------------------------------------------------------------------------

/** 播放头所在 block：start ≤ playhead 的最后一条（并列时取 id 较大者，与 sortedBlocks 一致） */
function findCurrentBlockId(state: StoreState): string | null {
  const t = state.ui.playhead;
  let best: Block | null = null;
  for (const b of state.project.blocks) {
    if (b.start > t + 1e-6) continue;
    if (!best || b.start > best.start || (b.start === best.start && b.id > best.id)) best = b;
  }
  return best ? best.id : null;
}

function selectCurrentBlockId(s: StoreState): string | null {
  return findCurrentBlockId(s);
}

function selectChapterLabel(s: StoreState): string {
  const chapters = deriveChapters(s.project);
  let label = chapters[0]?.name ?? '开场';
  for (const c of chapters) {
    if (c.start <= s.ui.playhead + 1e-6) label = c.name;
  }
  return label;
}

// ---------------------------------------------------------------------------
// 纯文本视图的单行
// ---------------------------------------------------------------------------

interface TextRowProps extends BlockListContext {
  block: Block;
  rowNo: number;
  selected: boolean;
  current: boolean;
  showLineNo: boolean;
  onSelect: (id: string, e: React.MouseEvent) => void;
  onContextMenu: (id: string, e: React.MouseEvent) => void;
}

const TextRow = React.memo(function TextRow(props: TextRowProps) {
  const { block, rowNo, selected, current, showLineNo, characters, distances, assets, onSelect, onContextMenu } = props;
  const meta = BLOCK_META[block.type];
  const editable = isTextEditableBlock(block.type);
  const text = (block as { text?: string }).text ?? '';
  const speaker = block.type === 'dialogue' ? characters.find((c) => c.id === block.characterId) : undefined;

  const [draft, setDraft] = useState(text);
  const focused = useRef(false);
  const cancelled = useRef(false);

  useEffect(() => {
    if (!focused.current) setDraft(text);
  }, [text]);

  const commit = () => {
    if (cancelled.current) {
      cancelled.current = false;
      return;
    }
    const st = useStore.getState();
    const cur = st.project.blocks.find((b) => b.id === block.id);
    if (cur && (cur as { text?: string }).text !== draft) {
      st.updateBlock(block.id, { text: draft } as Partial<Block>);
    }
  };

  const className = [
    'sc-trow',
    selected ? 'is-selected' : '',
    current ? 'is-current' : '',
    !block.enabled ? 'is-disabled' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={className}
      data-block-id={block.id}
      style={{ '--blk-color': meta.color } as React.CSSProperties}
      onClick={(e) => onSelect(block.id, e)}
      onContextMenu={(e) => onContextMenu(block.id, e)}
    >
      <span className="sc-tno mono">{showLineNo ? rowNo : ''}</span>
      <span className="sc-ttime mono">{fmtTime(block.start, false)}</span>
      <span className="sc-ttype" style={{ color: meta.color }}>
        <Icon name={meta.icon} size={11} /> {meta.label}
      </span>
      {editable ? (
        <>
          {speaker && (
            <span className="sc-tspeaker ellipsis" style={{ color: speaker.color }}>
              {speaker.name}
            </span>
          )}
          <input
            className="sc-tinput"
            value={draft}
            spellCheck={false}
            onFocus={(e) => {
              focused.current = true;
              cancelled.current = false;
              e.currentTarget.select();
            }}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => {
              focused.current = false;
              commit();
            }}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') {
                e.preventDefault();
                commit();
                e.currentTarget.blur();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                cancelled.current = true;
                setDraft(text);
                e.currentTarget.blur();
              }
            }}
          />
        </>
      ) : (
        <span className="sc-tsum ellipsis">{blockSummaryText(block, { characters, distances, assets })}</span>
      )}
      {!editable && block.dur > 0 && <span className="sc-tdur mono">{fmtDur(block.dur)}</span>}
    </div>
  );
});

// ---------------------------------------------------------------------------
// 主组件
// ---------------------------------------------------------------------------

export function ScriptEditor() {
  const project = useStore((s) => s.project);
  const selectedIds = useStore((s) => s.ui.selectedBlockIds);
  const inlineEditId = useStore((s) => s.ui.inlineEditId);
  const currentBlockId = useStore(selectCurrentBlockId);
  const chapterLabel = useStore(selectChapterLabel);
  const modalOpen = useStore((s) => s.ui.modal);

  const [settings, setSettings] = useState<EditorSettings>(loadSettings);
  const [insertOpen, setInsertOpen] = useState(false);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; id: string } | null>(null);
  const [settingsPop, setSettingsPop] = useState<{ x: number; y: number } | null>(null);
  const [dragLine, setDragLine] = useState<{ top: number; left: number; width: number } | null>(null);
  const [tailOpen, setTailOpen] = useState(true);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const clipboardRef = useRef<Block[]>([]);
  const suppressClickRef = useRef(false);
  const dragInfoRef = useRef<{ id: string; active: boolean } | null>(null);
  const selectAnchorRef = useRef<string | null>(null);

  const blocks = useMemo(() => sortedBlocks(project), [project.blocks]);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const lastEnd = useMemo(() => blocks.reduce((max, b) => Math.max(max, blockEnd(b)), 0), [blocks]);

  const patchSettings = useCallback((patch: Partial<EditorSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
      } catch {
        /* localStorage 不可用时静默忽略 */
      }
      return next;
    });
  }, []);

  // -------------------------------------------------------------------------
  // 选择 / 定位
  // -------------------------------------------------------------------------

  const handleSelect = useCallback((id: string, e: React.MouseEvent) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    const st = useStore.getState();
    const list = sortedBlocks(st.project);

    if (e.shiftKey && selectAnchorRef.current) {
      const a = list.findIndex((b) => b.id === selectAnchorRef.current);
      const bIdx = list.findIndex((b) => b.id === id);
      if (a >= 0 && bIdx >= 0) {
        const [lo, hi] = a <= bIdx ? [a, bIdx] : [bIdx, a];
        st.selectBlocks(list.slice(lo, hi + 1).map((b) => b.id));
        return;
      }
    }
    if (e.ctrlKey || e.metaKey) {
      st.selectBlocks([id], true);
      selectAnchorRef.current = id;
      return;
    }
    st.selectBlocks([id]);
    selectAnchorRef.current = id;
  }, []);

  const scrollToBlock = useCallback((id: string, center = false) => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const el = scroller.querySelector<HTMLElement>(`[data-block-id="${id}"]`);
    if (!el) return;
    el.scrollIntoView({ block: center ? 'center' : 'nearest', behavior: 'smooth' });
  }, []);

  const handleSeek = useCallback(
    (id: string) => {
      const st = useStore.getState();
      const b = st.project.blocks.find((x) => x.id === id);
      if (!b) return;
      st.selectBlocks([id]);
      selectAnchorRef.current = id;
      if (st.ui.followSelection) {
        st.setPlaying(false);
        st.setPlayhead(b.start);
      }
    },
    [],
  );

  const jumpToPlayhead = useCallback(() => {
    const st = useStore.getState();
    const id = findCurrentBlockId(st);
    if (!id) {
      scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    scrollToBlock(id, true);
  }, [scrollToBlock]);

  // 外部（时间轴等）改变选中时，把卡片滚进视野
  const prevSelKey = useRef('');
  useEffect(() => {
    const key = selectedIds.join(',');
    if (key === prevSelKey.current) return;
    prevSelKey.current = key;
    if (!key) return;
    const last = selectedIds[selectedIds.length - 1];
    requestAnimationFrame(() => scrollToBlock(last));
  }, [selectedIds, scrollToBlock]);

  // -------------------------------------------------------------------------
  // 右键菜单
  // -------------------------------------------------------------------------

  const openContextMenu = useCallback((id: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const st = useStore.getState();
    if (!st.ui.selectedBlockIds.includes(id)) {
      st.selectBlocks([id]);
      selectAnchorRef.current = id;
    }
    setSettingsPop(null);
    setCtxMenu({
      x: Math.max(6, Math.min(e.clientX, window.innerWidth - 216)),
      y: Math.max(6, Math.min(e.clientY, window.innerHeight - 340)),
      id,
    });
  }, []);

  // 菜单打开时：点外部 / Esc 关闭
  useEffect(() => {
    if (!ctxMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCtxMenu(null);
    };
    const onScroll = () => setCtxMenu(null);
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [ctxMenu]);

  // 设置浮层：Esc 关闭
  useEffect(() => {
    if (!settingsPop) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSettingsPop(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [settingsPop]);

  // 组件卸载时清理拖拽时的全局光标
  useEffect(
    () => () => {
      document.body.classList.remove('sc-dragging');
    },
    [],
  );

  const ctxTargetIds = useCallback((): string[] => {
    const st = useStore.getState();
    if (ctxMenu && st.ui.selectedBlockIds.length) {
      return st.ui.selectedBlockIds.includes(ctxMenu.id) ? st.ui.selectedBlockIds : [ctxMenu.id];
    }
    return ctxMenu ? [ctxMenu.id] : [];
  }, [ctxMenu]);

  const copySelection = (cut: boolean) => {
    const st = useStore.getState();
    const ids = new Set(ctxTargetIds());
    const picked = sortedBlocks(st.project).filter((b) => ids.has(b.id));
    clipboardRef.current = picked.map((b) => ({ ...b }));
    if (cut) {
      st.removeBlocks([...ids]);
      st.toast(`已剪切 ${picked.length} 条指令`);
    } else {
      st.toast(`已复制 ${picked.length} 条指令`);
    }
    setCtxMenu(null);
  };

  const pasteClipboard = () => {
    const st = useStore.getState();
    const clips = clipboardRef.current;
    if (!clips.length) {
      st.toast('剪贴板是空的，先复制几条指令吧', 'warn');
      setCtxMenu(null);
      return;
    }
    const sel = new Set(st.ui.selectedBlockIds);
    const selectedBlocks = sortedBlocks(st.project).filter((b) => sel.has(b.id));
    const base = selectedBlocks.length ? Math.max(...selectedBlocks.map(blockEnd)) : st.ui.playhead;
    const minStart = Math.min(...clips.map((b) => b.start));
    const copies = clips.map((b) => ({ ...b, id: uid(b.type), start: Math.max(0, base + (b.start - minStart)) })) as Block[];
    st.insertBlocks(copies);
    st.toast(`已粘贴 ${copies.length} 条指令`);
    setCtxMenu(null);
  };

  // -------------------------------------------------------------------------
  // 拖拽排序：beginDrag → 连续 moveBlockTime(transient) → commitDrag
  // -------------------------------------------------------------------------

  const handleCardPointerDown = useCallback((id: string, e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const info: { id: string; active: boolean } = { id, active: false };
    dragInfoRef.current = info;

    // 捕获指针：拖拽时即使指针离开卡片/窗口也能收到 pointerup
    const cardEl = e.currentTarget as HTMLElement;
    try {
      cardEl.setPointerCapture(e.pointerId);
    } catch {
      /* 某些浏览器不支持，忽略 */
    }

    /** 其它卡片在「拖拽开始时」的位置快照：拖动过程中列表会重排，不能用实时位置判定 */
    type DragItem = { id: string; start: number; top: number; bottom: number; mid: number };
    let snapshot: DragItem[] | null = null;

    const captureSnapshot = () => {
      const scroller = scrollRef.current;
      const listEl = listRef.current;
      if (!scroller || !listEl) return null;
      const listTop = listEl.getBoundingClientRect().top;
      const blocksNow = useStore.getState().project.blocks;
      const items: DragItem[] = [];
      scroller.querySelectorAll<HTMLElement>('[data-block-id]').forEach((el) => {
        const bid = el.dataset.blockId;
        if (!bid || bid === id) return;
        const b = blocksNow.find((x) => x.id === bid);
        if (!b) return;
        const r = el.getBoundingClientRect();
        const top = r.top - listTop;
        items.push({ id: bid, start: b.start, top, bottom: top + r.height, mid: top + r.height / 2 });
      });
      return items;
    };

    const computeDrop = (clientY: number) => {
      const scroller = scrollRef.current;
      const listEl = listRef.current;
      const dinfo = dragInfoRef.current;
      if (!scroller || !listEl || !dinfo || !snapshot || !snapshot.length) return;

      // 靠近上下边缘时自动滚动
      const sr = scroller.getBoundingClientRect();
      if (clientY < sr.top + 36) scroller.scrollTop -= Math.max(6, (sr.top + 36 - clientY) * 0.8);
      else if (clientY > sr.bottom - 36) scroller.scrollTop += Math.max(6, (clientY - (sr.bottom - 36)) * 0.8);

      const listRect = listEl.getBoundingClientRect();
      const contentY = clientY - listRect.top;
      let slot = snapshot.findIndex((item) => contentY < item.mid);
      if (slot < 0) slot = snapshot.length;

      const starts = snapshot.map((item) => item.start);
      let startVal: number;
      if (slot <= 0) {
        startVal = Math.max(0, starts[0] - 0.001);
      } else if (slot >= starts.length) {
        startVal = starts[starts.length - 1] + 0.001;
      } else {
        const prev = starts[slot - 1];
        const next = starts[slot];
        startVal = next - prev > 0.002 ? (prev + next) / 2 : prev + 0.0005;
      }
      useStore.getState().moveBlockTime(dinfo.id, Math.round(startVal * 1000) / 1000, true);

      // 插入指示线（相对 .sc-list 的坐标系）
      const last = snapshot[snapshot.length - 1];
      const top = slot >= snapshot.length ? last.bottom : snapshot[slot].top;
      setDragLine({ top: Math.max(0, top - 1), left: 6, width: Math.max(60, listRect.width - 16) });
    };

    const onMove = (ev: PointerEvent) => {
      const dinfo = dragInfoRef.current;
      if (!dinfo || dinfo.id !== id) return;
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!dinfo.active) {
        if (Math.abs(dy) < 5 || Math.abs(dy) < Math.abs(dx)) return;
        dinfo.active = true;
        useStore.getState().beginDrag();
        suppressClickRef.current = true;
        document.body.classList.add('sc-dragging');
        snapshot = captureSnapshot();
        if (!snapshot || !snapshot.length) {
          // 只有一条指令：直接归零，无需指示线
          useStore.getState().moveBlockTime(id, 0, true);
          return;
        }
      }
      computeDrop(ev.clientY);
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKeyCapture, true);
      window.removeEventListener('blur', onCancel);
      try {
        cardEl.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      dragInfoRef.current = null;
      setDragLine(null);
      document.body.classList.remove('sc-dragging');
    };

    const onUp = () => {
      const dinfo = dragInfoRef.current;
      if (dinfo?.active) {
        useStore.getState().commitDrag();
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 0);
      }
      cleanup();
    };

    const onCancel = () => {
      const dinfo = dragInfoRef.current;
      if (dinfo?.active) useStore.getState().cancelDrag();
      suppressClickRef.current = false;
      cleanup();
    };

    const onKeyCapture = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        onCancel();
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKeyCapture, true);
    window.addEventListener('blur', onCancel);
  }, []);

  // -------------------------------------------------------------------------
  // 键盘：Tab / ↑↓ / Enter（输入框内不触发；Ctrl/⌘ 组合交给 App）
  // -------------------------------------------------------------------------

  const moveSelection = useCallback((dir: -1 | 1) => {
    const st = useStore.getState();
    const list = sortedBlocks(st.project);
    if (!list.length) return;
    const ids = st.ui.selectedBlockIds;
    const primary = ids[ids.length - 1];
    const idx = primary ? list.findIndex((b) => b.id === primary) : -1;
    let next: number;
    if (idx < 0) next = dir > 0 ? 0 : list.length - 1;
    else next = Math.max(0, Math.min(list.length - 1, idx + dir));
    const target = list[next];
    st.selectBlocks([target.id]);
    selectAnchorRef.current = target.id;
    const scroller = scrollRef.current;
    requestAnimationFrame(() => {
      scroller?.querySelector<HTMLElement>(`[data-block-id="${target.id}"]`)?.scrollIntoView({ block: 'nearest' });
    });
  }, []);

  const editSelected = useCallback((): boolean => {
    const st = useStore.getState();
    const ids = st.ui.selectedBlockIds;
    if (ids.length !== 1) return false;
    const b = st.project.blocks.find((x) => x.id === ids[0]);
    if (!b || !isTextEditableBlock(b.type)) return false;
    st.setUI({ inlineEditId: b.id });
    scrollRef.current
      ?.querySelector<HTMLElement>(`[data-block-id="${b.id}"]`)
      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    return true;
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inField =
        !!target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
      if (inField) return;
      if (modalOpen) return;
      if (insertOpen || ctxMenu || settingsPop) {
        // 自己的浮层打开时，不让 Tab 触发其它面板的插入菜单
        if (e.key === 'Tab') e.preventDefault();
        return;
      }
      if (document.body.querySelector('.cinema-mask')) {
        if (e.key === 'Tab') e.preventDefault();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'Tab') {
        if (e.shiftKey) return; // Shift+Tab 保留焦点遍历
        // 时间轴面板自己也有 Tab 入口：鼠标停留在时间轴上时交给它，避免同时弹出两个菜单
        let overTimeline = false;
        try {
          overTimeline = !!document.querySelector('.tl-panel:hover');
        } catch {
          overTimeline = false;
        }
        if (overTimeline) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        setInsertOpen(true);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        moveSelection(-1);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        moveSelection(1);
      } else if (e.key === 'Enter') {
        if (editSelected()) e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [insertOpen, ctxMenu, settingsPop, modalOpen, moveSelection, editSelected]);

  // -------------------------------------------------------------------------
  // 视图变量
  // -------------------------------------------------------------------------

  const view = settings.view;
  const listVars = {
    '--sc-font': `${settings.fontSize}px`,
    '--sc-leading': settings.lineHeight,
    '--sc-gap': `${settings.gap}px`,
  } as React.CSSProperties;

  const targetLabel = useMemo(() => {
    if (selectedIds.length) {
      const id = selectedIds[selectedIds.length - 1];
      const b = project.blocks.find((x) => x.id === id);
      if (b) return `插入到「${BLOCK_META[b.type].label}」之后`;
    }
    return '插入到播放头';
  }, [selectedIds, project.blocks]);
  const ctxBlocks = useMemo(() => {
    const ids = new Set(selectedIds);
    return project.blocks.filter((b) => ids.has(b.id));
  }, [project.blocks, selectedIds]);
  const ctxPrimary = useMemo(
    () => (ctxMenu ? project.blocks.find((b) => b.id === ctxMenu.id) : undefined),
    [ctxMenu, project.blocks],
  );
  const ctxAllDisabled = ctxBlocks.length > 0 && ctxBlocks.every((b) => !b.enabled);
  const ctxSingleText = ctxBlocks.length === 1 && isTextEditableBlock(ctxBlocks[0].type);
  const ctxTitle =
    ctxBlocks.length > 1
      ? `已选 ${ctxBlocks.length} 条指令`
      : BLOCK_META[ctxPrimary?.type ?? 'dialogue'].label;

  const closeCtx = () => setCtxMenu(null);

  const tailNode = (
    <div
      className={'sc-tail' + (tailOpen ? '' : ' is-collapsed')}
      title="点击空白处插入指令"
      onClick={() => setInsertOpen(true)}
    >
      <div className="sc-tail-head">
        <button
          className="sc-tail-toggle"
          title={tailOpen ? '折叠「后续流程」' : '展开「后续流程」'}
          onClick={(e) => {
            e.stopPropagation();
            setTailOpen((v) => !v);
          }}
        >
          <Icon name={tailOpen ? 'chevronDown' : 'chevronRight'} size={12} />
        </button>
        <span className="sc-tail-title">后续流程</span>
        <span className="sc-tail-end mono">最后结束于 {fmtTime(lastEnd, false)}</span>
        <span className="spacer" />
        {tailOpen && (
          <span className="sc-tail-hint">
            <Icon name="plus" size={11} /> 点击空白处插入指令
          </span>
        )}
      </div>
      {tailOpen && <div className="sc-tail-body" />}
    </div>
  );

  const emptyNode = (
    <div className="sc-empty">
      <div className="sc-empty-icon">
        <Icon name="book" size={30} />
      </div>
      <div className="sc-empty-title">这场戏还没有任何指令</div>
      <div className="sc-empty-sub">
        按 <span className="kbd">Tab</span> 或点击下方按钮插入第一条指令
      </div>
      <Btn variant="primary" icon="plus" onClick={() => setInsertOpen(true)}>
        插入第一条指令
      </Btn>
    </div>
  );

  // -------------------------------------------------------------------------
  // 渲染
  // -------------------------------------------------------------------------

  return (
    <div className="panel sc-panel">
      <div className="panel-head sc-toolbar">
        <div className="sc-toolbar-left">
          <span className="sc-scene" title="当前场次（由场景指令推算）">
            <Icon name="flag" size={13} />
            <span className="ellipsis">{chapterLabel}</span>
          </span>
          <span className="sc-count">
            {project.blocks.length} 条指令
          </span>
        </div>
        <span className="spacer" />
        <div className="sc-toolbar-right">
          <Btn
            size="sm"
            icon="plus"
            className="sc-insert-btn"
            title={`插入指令（${targetLabel}）`}
            onClick={() => setInsertOpen(true)}
          >
            插入指令
          </Btn>
          <IconBtn icon="enter" title="跳到播放头" onClick={jumpToPlayhead} />
          <IconBtn
            icon={settings.collapsedAll ? 'chevronDown' : 'chevronUp'}
            title={settings.collapsedAll ? '展开全部卡片' : '折叠全部卡片'}
            active={settings.collapsedAll}
            onClick={() => patchSettings({ collapsedAll: !settings.collapsedAll })}
          />
          <span className="sc-toolbar-sep" />
          <Segmented
            value={view}
            onChange={(v) => patchSettings({ view: v })}
            options={[
              {
                value: 'card',
                label: (
                  <span className="row gap-4">
                    <Icon name="grid" size={12} />
                    卡片
                  </span>
                ),
              },
              {
                value: 'text',
                label: (
                  <span className="row gap-4">
                    <Icon name="list" size={12} />
                    纯文本
                  </span>
                ),
              },
            ]}
          />
          <IconBtn
            icon="settings"
            title="编辑器设置（字号 / 行距 / 块间距 / 行号）"
            active={!!settingsPop}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              setSettingsPop({
                x: Math.max(8, r.right - 252),
                y: Math.max(8, Math.min(r.bottom + 6, window.innerHeight - 300)),
              });
            }}
          />
        </div>
      </div>

      <div className="panel-body sc-scroll" ref={scrollRef}>
        {view === 'card' ? (
          <div className="sc-list" ref={listRef} style={listVars}>
            {blocks.map((b, i) => (
              <BlockCard
                key={b.id}
                block={b}
                rowNo={i + 1}
                selected={selectedSet.has(b.id)}
                current={b.id === currentBlockId}
                editing={inlineEditId === b.id}
                collapsed={settings.collapsedAll}
                showLineNo={settings.showLineNo}
                characters={project.characters}
                distances={project.distances}
                assets={project.assets}
                onSelect={handleSelect}
                onContextMenu={openContextMenu}
                onPointerDown={handleCardPointerDown}
                onSeek={handleSeek}
              />
            ))}
            {!blocks.length && emptyNode}
            {dragLine && (
              <div className="sc-drag-line" style={{ top: dragLine.top, left: dragLine.left, width: dragLine.width }} />
            )}
            {blocks.length > 0 && tailNode}
          </div>
        ) : (
          <div className="sc-textlist" ref={listRef} style={listVars}>
            {blocks.map((b, i) => (
              <TextRow
                key={b.id}
                block={b}
                rowNo={i + 1}
                selected={selectedSet.has(b.id)}
                current={b.id === currentBlockId}
                showLineNo={settings.showLineNo}
                characters={project.characters}
                distances={project.distances}
                assets={project.assets}
                onSelect={handleSelect}
                onContextMenu={openContextMenu}
              />
            ))}
            {!blocks.length && emptyNode}
            {blocks.length > 0 && tailNode}
          </div>
        )}
      </div>

      {insertOpen && <InsertMenu onClose={() => setInsertOpen(false)} />}

      {/* 右键菜单 */}
      {ctxMenu &&
        createPortal(
          <div
            className="sc-ctx-mask"
            onPointerDown={() => setCtxMenu(null)}
            onContextMenu={(e) => {
              e.preventDefault();
              setCtxMenu(null);
            }}
          >
            <div
              className="sc-ctx"
              style={{ left: ctxMenu.x, top: ctxMenu.y }}
              onPointerDown={(e) => e.stopPropagation()}
              onContextMenu={(e) => e.preventDefault()}
            >
              <div className="sc-ctx-title">{ctxTitle}</div>
              {ctxSingleText && (
                <button
                  className="sc-ctx-item"
                  onClick={() => {
                    closeCtx();
                    handleSeek(ctxTargetIds()[0]);
                    useStore.getState().setUI({ inlineEditId: ctxTargetIds()[0] });
                  }}
                >
                  <Icon name="text" size={13} />
                  <span>编辑正文</span>
                </button>
              )}
              <button className="sc-ctx-item" onClick={() => copySelection(false)}>
                <Icon name="copy" size={13} />
                <span>复制</span>
              </button>
              <button className="sc-ctx-item" onClick={() => copySelection(true)}>
                <Icon name="scissors" size={13} />
                <span>剪切</span>
              </button>
              <button className="sc-ctx-item" onClick={pasteClipboard}>
                <Icon name="copy" size={13} />
                <span>粘贴</span>
              </button>
              <button
                className="sc-ctx-item"
                onClick={() => {
                  const st = useStore.getState();
                  st.duplicateBlocks(ctxTargetIds());
                  closeCtx();
                }}
              >
                <Icon name="layers" size={13} />
                <span>创建副本</span>
                <span className="kbd">Ctrl+D</span>
              </button>
              <div className="sc-ctx-sep" />
              <button
                className="sc-ctx-item"
                onClick={() => {
                  useStore.getState().toggleBlockEnabled(ctxTargetIds());
                  closeCtx();
                }}
              >
                <Icon name={ctxAllDisabled ? 'eye' : 'eyeOff'} size={13} />
                <span>{ctxAllDisabled ? '启用' : '禁用'}指令</span>
              </button>
              <button
                className="sc-ctx-item"
                onClick={() => {
                  const st = useStore.getState();
                  const id = ctxMenu.id;
                  const b = st.project.blocks.find((x) => x.id === id);
                  if (b) {
                    st.setPlaying(false);
                    st.setPlayhead(b.start);
                    scrollToBlock(id, true);
                  }
                  closeCtx();
                }}
              >
                <Icon name="timeline" size={13} />
                <span>在时间轴中定位</span>
              </button>
              <div className="sc-ctx-sep" />
              <button
                className="sc-ctx-item danger"
                onClick={() => {
                  useStore.getState().removeBlocks(ctxTargetIds());
                  closeCtx();
                }}
              >
                <Icon name="trash" size={13} />
                <span>删除</span>
                <span className="kbd">Del</span>
              </button>
            </div>
          </div>,
          document.body,
        )}

      {/* 编辑器设置浮层 */}
      {settingsPop &&
        createPortal(
          <div className="sc-pop-mask" onPointerDown={() => setSettingsPop(null)}>
            <div
              className="sc-pop"
              style={{ left: settingsPop.x, top: settingsPop.y }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <div className="sc-pop-title">
                <Icon name="settings" size={13} />
                编辑器设置
              </div>
              <div className="sc-pop-row">
                <span className="sc-pop-label">字号</span>
                <NumberInput
                  value={settings.fontSize}
                  min={10}
                  max={20}
                  step={0.5}
                  precision={1}
                  onChange={(v) => patchSettings({ fontSize: v })}
                  style={{ width: 96 }}
                />
                <span className="sc-pop-unit">px</span>
              </div>
              <div className="sc-pop-row">
                <span className="sc-pop-label">行距</span>
                <NumberInput
                  value={settings.lineHeight}
                  min={1.2}
                  max={2.4}
                  step={0.02}
                  precision={2}
                  onChange={(v) => patchSettings({ lineHeight: v })}
                  style={{ width: 96 }}
                />
                <span className="sc-pop-unit">倍</span>
              </div>
              <div className="sc-pop-row">
                <span className="sc-pop-label">块间距</span>
                <NumberInput
                  value={settings.gap}
                  min={0}
                  max={24}
                  step={1}
                  precision={0}
                  onChange={(v) => patchSettings({ gap: v })}
                  style={{ width: 96 }}
                />
                <span className="sc-pop-unit">px</span>
              </div>
              <div className="sc-pop-row">
                <span className="sc-pop-label">显示行号</span>
                <span className="spacer" />
                <Toggle value={settings.showLineNo} onChange={(v) => patchSettings({ showLineNo: v })} />
              </div>
              <div className="sc-pop-foot">
                <Btn size="sm" icon="refresh" onClick={() => patchSettings(DEFAULT_SETTINGS)}>
                  恢复默认
                </Btn>
                <span className="spacer" />
                <span className="dim">自动保存到本地</span>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
