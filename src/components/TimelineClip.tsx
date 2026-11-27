import React, { useMemo } from 'react';
import type { Block } from '../types/project';
import { BLOCK_META, effectiveDuration, isPersistent } from '../types/blockMeta';
import { Icon } from './ui';

export type ClipDragMode = 'move' | 'resize';

export interface TimelineClipProps {
  block: Block;
  /** px / 秒 */
  zoom: number;
  selected: boolean;
  /** 正在被拖动（多选拖动时整组都会是 true） */
  dragging: boolean;
  /** 主文字（已截断） */
  summary: string;
  /** 对白/立绘的角色名前缀 */
  prefix?: string;
  prefixColor?: string;
  /** 音频波形峰值 */
  peaks?: number[];
  /** 持续型指令：虚线尾巴长度（秒，从 start 到 stop 指令/影片末尾） */
  tailDur: number;
  /** 是否显示右边缘的时长手柄 */
  canResize: boolean;
  /** 整轨禁用后的置灰态 */
  disabled: boolean;
  onPointerDown: (e: React.MouseEvent, block: Block, mode: ClipDragMode) => void;
  onContextMenu: (e: React.MouseEvent, block: Block) => void;
  onHoverStart: (e: React.MouseEvent, block: Block) => void;
  onHoverEnd: () => void;
}

const MIN_CLIP_PX = 18;
const MAX_BODY_PX = 150;

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) return [124, 156, 255];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgba(c: [number, number, number], alpha: number): string {
  return `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${alpha})`;
}

// ---------------------------------------------------------------------------
// 波形：把 peaks 画成条内的竖向细线（SVG，随条宽拉伸）
// ---------------------------------------------------------------------------

const WAVE_SAMPLES = 140;

const Waveform = React.memo(function Waveform({ peaks }: { peaks: number[] }) {
  const d = useMemo(() => {
    if (!peaks || peaks.length < 2) return '';
    const n = Math.min(WAVE_SAMPLES, peaks.length);
    const step = 100 / n;
    const parts: string[] = [];
    for (let i = 0; i < n; i += 1) {
      const p = peaks[Math.min(peaks.length - 1, Math.floor((i / n) * peaks.length))] ?? 0;
      const h = Math.max(0.05, Math.min(1, p)) * 8.6;
      const x = (i * step + step * 0.5).toFixed(2);
      parts.push(`M${x} ${(10 - h).toFixed(2)}V${(10 + h).toFixed(2)}`);
    }
    return parts.join('');
  }, [peaks]);

  if (!d) return null;
  return (
    <svg className="tl-wave" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true">
      <path d={d} stroke="rgba(255, 255, 255, 0.78)" strokeWidth="0.9" vectorEffect="non-scaling-stroke" fill="none" />
    </svg>
  );
});

// ---------------------------------------------------------------------------
// 指令条
// ---------------------------------------------------------------------------

/**
 * 时间轴上的一条指令。
 *
 * 宽度规则：
 *  - 普通持续指令：有效时长 * zoom；
 *  - 瞬时指令（dur=0 且非持续型）：固定 18px 小方块；
 *  - 持续型（BGM / 粒子 / 视频 / 插图，可能无限长）：实心主条（容纳文字）+ 虚线尾巴，
 *    尾巴一直画到「把它停掉的 stopSound」或影片末尾。
 */
export const TimelineClip = React.memo(function TimelineClip(props: TimelineClipProps) {
  const { block, zoom, selected, dragging, summary, prefix, prefixColor, peaks, tailDur, canResize, disabled } = props;

  const meta = BLOCK_META[block.type];
  const color = meta?.color ?? '#7c9cff';
  const rgb = useMemo(() => hexToRgb(color), [color]);
  const eff = effectiveDuration(block);
  const persistent = isPersistent(block);
  const instant = !persistent && eff <= 0.0001;

  const tailPx = persistent ? Math.max(0, tailDur) * zoom : 0;
  const totalPx = persistent ? Math.max(MIN_CLIP_PX, tailPx) : Math.max(MIN_CLIP_PX, eff * zoom);
  const bodyPx = instant ? totalPx : persistent ? Math.min(totalPx, Math.max(64, Math.min(MAX_BODY_PX, zoom * 1.1))) : totalPx;
  const dashPx = Math.max(0, totalPx - bodyPx);
  const showText = bodyPx >= 40;

  const borderBase = rgba(rgb, 0.55);
  const style: React.CSSProperties = {
    left: Math.max(0, block.start * zoom),
    width: totalPx,
    background: `linear-gradient(180deg, ${rgba(rgb, 0.46)}, ${rgba(rgb, 0.2)})`,
    borderTopColor: borderBase,
    borderRightColor: borderBase,
    borderBottomColor: borderBase,
    borderLeftColor: color,
  };
  if (selected) {
    const hi = 'rgba(255, 255, 255, 0.8)';
    style.borderTopColor = hi;
    style.borderRightColor = hi;
    style.borderBottomColor = hi;
    style.borderLeftColor = hi;
    style.boxShadow = '0 0 0 1px rgba(255, 255, 255, 0.65), 0 3px 12px rgba(0, 0, 0, 0.5)';
  }

  const cls = [
    'tl-clip',
    selected ? 'selected' : '',
    dragging ? 'dragging' : '',
    disabled ? 'disabled' : '',
    instant ? 'instant' : '',
    persistent ? 'persistent' : '',
    peaks && peaks.length > 1 ? 'wave' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={cls}
      style={style}
      onMouseDown={(e) => props.onPointerDown(e, block, 'move')}
      onContextMenu={(e) => props.onContextMenu(e, block)}
      onDoubleClick={(e) => e.stopPropagation()}
      onMouseEnter={(e) => props.onHoverStart(e, block)}
      onMouseLeave={props.onHoverEnd}
      data-block-id={block.id}
    >
      {peaks && peaks.length > 1 && !instant && <Waveform peaks={peaks} />}

      {dashPx > 1 && (
        <div
          className="tl-clip-tail"
          style={{
            left: bodyPx,
            width: dashPx,
            borderColor: rgba(rgb, 0.42),
            backgroundImage: `repeating-linear-gradient(135deg, ${rgba(rgb, 0.2)} 0 5px, transparent 5px 10px)`,
          }}
        />
      )}

      {instant ? (
        <span className="tl-clip-instant" style={{ color }}>
          <Icon name={meta?.icon ?? 'plus'} size={10} />
        </span>
      ) : (
        <div className="tl-clip-body" style={{ width: showText ? bodyPx : undefined }}>
          <Icon name={meta?.icon ?? 'plus'} size={11} style={{ color }} />
          {showText && prefix && (
            <span className="tl-clip-prefix" style={{ color: prefixColor ?? '#dfe6ff' }}>
              {prefix}：
            </span>
          )}
          {showText && <span className="tl-clip-text">{summary}</span>}
        </div>
      )}

      {canResize && (
        <div
          className="tl-clip-resize"
          title="拖动右边缘调整时长"
          onMouseDown={(e) => {
            e.stopPropagation();
            e.preventDefault();
            props.onPointerDown(e, block, 'resize');
          }}
        />
      )}
    </div>
  );
});
