/**
 * GalMovie — 插入指令菜单（InsertMenu）
 *
 * 交互对齐 LetsGal Studio 的「插入 Block」命令面板：
 *  - 顶部搜索框：支持中文名 / 英文名 / 拼音全拼 / 拼音首字母
 *  - 按 CATEGORY_ORDER 分列展示全部 18 种 Block
 *  - ↑↓ 移动、←→ 跨列、Enter 插入、Esc 关闭、点击插入
 *  - 插入位置：有选中 Block 时接在其后（addBlock atSelection），否则插到播放头
 *
 * 通过 portal 渲染到 body，避免被脚本面板的滚动容器裁剪。
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { BlockMeta, BlockCategory } from '../types/blockMeta';
import { BLOCK_META, CATEGORY_COLOR, CATEGORY_ORDER } from '../types/blockMeta';
import type { BlockType } from '../types/project';
import { useStore } from '../store/useProject';
import { fmtTime } from '../utils/format';
import { Empty, Icon } from './ui';

// ---------------------------------------------------------------------------
// 搜索：中文 / 英文 / 拼音
// ---------------------------------------------------------------------------

const PINYIN: Record<BlockType, string> = {
  dialogue: 'duibai db',
  narration: 'pangbai pb',
  paragraph: 'duanluo dl',
  closeDialogue: 'guanbiduihuakuang gbdhk',
  showCharacter: 'xianshilihui xslh',
  updateCharacter: 'gengxinlihui gxlh',
  removeCharacter: 'yichulihui yclh',
  camera: 'jingtou jt',
  scene: 'changjing cj',
  sound: 'shengyin sy',
  stopSound: 'shengyinkongzhi sykz',
  curtain: 'mubu mb',
  particle: 'lizi lz',
  video: 'shipin sp',
  illustration: 'yanchuchatu ycct',
  floatingText: 'fudongwenzi fdwz',
  wait: 'dengdai dd',
  comment: 'zhushi zs',
};

function matchMeta(meta: BlockMeta, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase().replace(/\s+/g, '');
  if (!q) return true;
  if (meta.label.toLowerCase().includes(q)) return true;
  if (meta.en.toLowerCase().replace(/\s+/g, '').includes(q)) return true;
  const py = PINYIN[meta.type] ?? '';
  if (py.replace(/\s+/g, '').includes(q)) return true;
  if (py.split(/\s+/).some((p) => p.startsWith(q))) return true;
  if (meta.category.includes(rawQuery.trim())) return true;
  return false;
}

/** 按 CATEGORY_ORDER + BLOCK_META 声明顺序拍平的完整列表 */
const ALL_METAS: BlockMeta[] = CATEGORY_ORDER.flatMap((cat) =>
  (Object.values(BLOCK_META) as BlockMeta[]).filter((m) => m.category === cat),
);

interface Column {
  category: BlockCategory;
  items: BlockMeta[];
}

// ---------------------------------------------------------------------------
// 组件
// ---------------------------------------------------------------------------

export function InsertMenu({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);

  // 打开时快照插入位置提示（菜单打开期间遮罩挡住其它操作，不会变化）
  const [insertHint] = useState(() => {
    const st = useStore.getState();
    if (st.ui.selectedBlockIds.length) {
      const id = st.ui.selectedBlockIds[st.ui.selectedBlockIds.length - 1];
      const b = st.project.blocks.find((x) => x.id === id);
      if (b) return `插入到「${BLOCK_META[b.type].label}」之后`;
    }
    return `插入到播放头 ${fmtTime(st.ui.playhead, false)}`;
  });

  const columns: Column[] = useMemo(() => {
    return CATEGORY_ORDER.map((cat) => ({
      category: cat,
      items: ALL_METAS.filter((m) => m.category === cat && matchMeta(m, query)),
    })).filter((c) => c.items.length > 0);
  }, [query]);

  /** 拍平后的可见项（键盘导航顺序） */
  const flat = useMemo(() => columns.flatMap((c) => c.items), [columns]);
  const flatIndex = useMemo(() => {
    const map = new Map<BlockType, number>();
    flat.forEach((m, i) => map.set(m.type, i));
    return map;
  }, [flat]);

  // 查询变化时把高亮收敛到合法范围
  useEffect(() => {
    setActive((i) => (flat.length ? Math.min(i, flat.length - 1) : 0));
  }, [flat.length]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // 高亮项滚动进视野
  useEffect(() => {
    const el = bodyRef.current?.querySelector<HTMLElement>(`[data-ins-idx="${active}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const insert = useCallback(
    (type: BlockType) => {
      const st = useStore.getState();
      if (st.ui.selectedBlockIds.length) {
        st.addBlock(type, { atSelection: true });
      } else {
        st.addBlock(type, { start: st.ui.playhead });
      }
      onClose();
    },
    [onClose],
  );

  // 列边界：用于 ←→ 跨列
  const columnRanges = useMemo(() => {
    let cursor = 0;
    return columns.map((c) => {
      const start = cursor;
      cursor += c.items.length;
      return { start, end: cursor - 1 };
    });
  }, [columns]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Tab') {
      // 菜单内始终保持搜索框焦点（Esc 关闭）
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      setActive((i) => (flat.length ? (i + 1) % flat.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      setActive((i) => (flat.length ? (i - 1 + flat.length) % flat.length : 0));
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      // 搜索框内：只有光标已在文字边缘时才当作「换列」，否则保留正常光标移动
      if (e.target === inputRef.current) {
        const el = inputRef.current;
        if (!el) return;
        const atStart = el.selectionStart === 0 && el.selectionEnd === 0;
        const atEnd = el.selectionStart === el.value.length && el.selectionEnd === el.value.length;
        if ((e.key === 'ArrowLeft' && !atStart) || (e.key === 'ArrowRight' && !atEnd)) return;
      }
      e.preventDefault();
      e.stopPropagation();
      if (!columnRanges.length) return;
      const dir = e.key === 'ArrowRight' ? 1 : -1;
      const ci = Math.max(
        0,
        columnRanges.findIndex((r) => active >= r.start && active <= r.end),
      );
      const next = (ci + dir + columnRanges.length) % columnRanges.length;
      setActive(columnRanges[next].start);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      const meta = flat[active];
      if (meta) insert(meta.type);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    }
  };

  const menu = (
    <div className="ins-mask" onPointerDown={onClose}>
      <div
        className="ins-menu"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          // 点击标题/空白等非条目区域后，把焦点交还搜索框，方向键继续可用
          if (!(e.target as HTMLElement).closest('.ins-item')) inputRef.current?.focus();
        }}
        onKeyDown={onKeyDown}
        role="dialog"
        aria-label="插入指令"
      >
        <div className="ins-head">
          <Icon name="search" size={15} />
          <input
            ref={inputRef}
            className="ins-search"
            value={query}
            placeholder="搜索指令：中文 / 拼音首字母 / 英文名"
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            spellCheck={false}
          />
          {query ? (
            <button className="ins-clear" title="清空搜索" onClick={() => setQuery('')}>
              <Icon name="x" size={12} />
            </button>
          ) : (
            <span className="ins-count dim">{ALL_METAS.length} 种</span>
          )}
        </div>

        <div className="ins-body" ref={bodyRef}>
          {columns.length ? (
            columns.map((col) => (
              <div className="ins-col" key={col.category}>
                <div className="ins-col-title">
                  <span className="ins-dot" style={{ background: CATEGORY_COLOR[col.category] }} />
                  {col.category}
                </div>
                <div className="ins-col-list">
                  {col.items.map((meta) => {
                    const idx = flatIndex.get(meta.type) ?? 0;
                    return (
                      <button
                        key={meta.type}
                        data-ins-idx={idx}
                        className={'ins-item' + (idx === active ? ' active' : '')}
                        onMouseEnter={() => setActive(idx)}
                        onClick={() => insert(meta.type)}
                      >
                        <span className="ins-ic" style={{ color: meta.color }}>
                          <Icon name={meta.icon} size={15} />
                        </span>
                        <span className="ins-text">
                          <span className="ins-name">
                            {meta.label}
                            <span className="ins-en">{meta.en}</span>
                          </span>
                          <span className="ins-sum ellipsis">{meta.summary}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          ) : (
            <Empty icon="search">没有匹配的指令，换个关键词试试</Empty>
          )}
        </div>

        <div className="ins-foot">
          <span className="ins-target">
            <Icon name="enter" size={12} />
            {insertHint}
          </span>
          <span className="spacer" />
          <span className="ins-keys">
            <span className="kbd">↑</span>
            <span className="kbd">↓</span> 选择
            <span className="kbd">←</span>
            <span className="kbd">→</span> 换列
            <span className="kbd">Enter</span> 插入
            <span className="kbd">Esc</span> 关闭
          </span>
        </div>
      </div>
    </div>
  );

  return createPortal(menu, document.body);
}
