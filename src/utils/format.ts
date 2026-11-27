/** 时间轴/时钟格式化 */

export function fmtTime(sec: number, withMs = true): string {
  if (!isFinite(sec)) sec = 0;
  const neg = sec < 0;
  sec = Math.abs(sec);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.round((sec - Math.floor(sec)) * 1000);
  const core = withMs
    ? `${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`
    : `${String(s).padStart(2, '0')}`;
  const head = h > 0 ? `${h}:${String(m).padStart(2, '0')}` : `${String(m).padStart(2, '0')}`;
  return `${neg ? '-' : ''}${head}:${core}`;
}

/** 时间码 00:00:00:00 */
export function fmtTimecode(sec: number, fps: number): string {
  const total = Math.round(sec * fps);
  const f = total % fps;
  const s = Math.floor(total / fps) % 60;
  const m = Math.floor(total / (fps * 60)) % 60;
  const h = Math.floor(total / (fps * 3600));
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(h)}:${p(m)}:${p(s)}:${p(f)}`;
}

/** 秒 → 简短描述，如 3.2s */
export function fmtDur(sec: number): string {
  if (sec < 1) return `${Math.round(sec * 1000)}ms`;
  return `${sec.toFixed(2).replace(/\.?0+$/, '')}s`;
}

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function roundTo(v: number, step: number): number {
  return Math.round(v / step) * step;
}
