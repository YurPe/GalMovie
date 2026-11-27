import React, { useMemo } from 'react';

/** 标尺高度（px），轨道头列顶部需要留出同样的高度来对齐 */
export const RULER_HEIGHT = 24;

/**
 * 根据 zoom（px/s）选择主刻度间隔：
 * 让相邻主刻度至少相隔 72px，候选为 1s / 5s / 10s / 30s / 1min / ...
 */
export function chooseRulerStep(zoom: number): number {
  const steps = [1, 5, 10, 30, 60, 120, 300];
  for (const step of steps) {
    if (step * zoom >= 72) return step;
  }
  return 600;
}

/** 刻度标签：mm:ss */
function rulerLabel(t: number): string {
  const total = Math.max(0, Math.round(t));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface TimelineRulerProps {
  /** px / 秒 */
  zoom: number;
  /** 标尺总长度（秒） */
  duration: number;
  /** 按下标尺：开始 seek（父组件负责拖动与 setPlayhead） */
  onSeekStart: (clientX: number) => void;
}

/**
 * 时间轴标尺。只负责画刻度与响应按压；
 * 播放头由父级的 PlayheadHandle 单独绘制，避免每帧重绘刻度。
 */
export const TimelineRuler = React.memo(function TimelineRuler({ zoom, duration, onSeekStart }: TimelineRulerProps) {
  const step = chooseRulerStep(zoom);
  const minor = step / 5;

  const ticks = useMemo(() => {
    const out: { x: number; major: boolean; label?: string }[] = [];
    const count = Math.ceil(Math.max(0, duration) / minor) + 1;
    for (let i = 0; i <= count; i += 1) {
      const t = i * minor;
      const major = i % 5 === 0;
      out.push({ x: t * zoom, major, label: major ? rulerLabel(t) : undefined });
    }
    return out;
  }, [duration, minor, zoom]);

  return (
    <div
      className="tl-ruler"
      onMouseDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        onSeekStart(e.clientX);
      }}
    >
      {ticks.map((tick, i) => (
        <React.Fragment key={i}>
          <div className={'tl-ruler-tick' + (tick.major ? ' major' : '')} style={{ left: tick.x }} />
          {tick.label !== undefined && (
            <span className="tl-ruler-label" style={{ left: tick.x + 4 }}>
              {tick.label}
            </span>
          )}
        </React.Fragment>
      ))}
    </div>
  );
});
