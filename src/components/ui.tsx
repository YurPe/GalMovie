import React, { useEffect, useRef, useState } from 'react';

// ---------------------------------------------------------------------------
// 图标（线性风格，24x24）
// ---------------------------------------------------------------------------

const ICONS: Record<string, string> = {
  play: 'M7 4.5v15l13-7.5z',
  pause: 'M8 5h3v14H8zM14 5h3v14h-3z',
  stop: 'M6 6h12v12H6z',
  skipBack: 'M18 5v14L8 12zM6 5v14',
  skipEnd: 'M6 5v14l10-7zM18 5v14',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  trash: 'M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13M10 11v6M14 11v6',
  copy: 'M9 9h11v11H9zM4 15V4h11',
  chevronDown: 'M6 9l6 6 6-6',
  chevronRight: 'M9 6l6 6-6 6',
  chevronLeft: 'M15 6l-6 6 6 6',
  chevronUp: 'M6 15l6-6 6 6',
  settings: 'M12 15.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM19.4 15a1.7 1.7 0 00.34 1.88l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.7 1.7 0 00-1.88-.34 1.7 1.7 0 00-1.03 1.56V21a2 2 0 11-4 0v-.1A1.7 1.7 0 008.94 19.3a1.7 1.7 0 00-1.88.34l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.7 1.7 0 00.34-1.88 1.7 1.7 0 00-1.56-1.03H3a2 2 0 110-4h.1A1.7 1.7 0 004.66 8.9a1.7 1.7 0 00-.34-1.88l-.06-.06a2 2 0 112.83-2.83l.06.06a1.7 1.7 0 001.88.34H9a1.7 1.7 0 001.03-1.56V3a2 2 0 114 0v.1a1.7 1.7 0 001.03 1.56 1.7 1.7 0 001.88-.34l.06-.06a2 2 0 112.83 2.83l-.06.06a1.7 1.7 0 00-.34 1.88V9a1.7 1.7 0 001.56 1.03H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1.03z',
  image: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6',
  music: 'M9 18V6l10-2v12M9 18a3 3 0 11-6 0 3 3 0 016 0zM19 16a3 3 0 11-6 0 3 3 0 016 0z',
  video: 'M3 6h12v12H3zM15 10l6-3v10l-6-3z',
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 3.6-6 8-6s8 2 8 6',
  users: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2 21c0-3.5 3-5.5 7-5.5s7 2 7 5.5M17 4.5a3.5 3.5 0 010 7M18 15.5c2.5.6 4 2.4 4 5.5',
  layers: 'M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5',
  camera: 'M4 8h4l1.5-2h5L16 8h4v11H4zM12 16a3.5 3.5 0 100-7 3.5 3.5 0 000 7z',
  film: 'M3 5h18v14H3zM7 5v14M17 5v14M3 9h4M3 15h4M17 9h4M17 15h4',
  clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3.5 2',
  search: 'M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3',
  undo: 'M9 14L4 9l5-5M4 9h11a5 5 0 010 10H9',
  redo: 'M15 14l5-5-5-5M20 9H9a5 5 0 000 10h6',
  download: 'M12 3v12M7 11l5 5 5-5M4 21h16',
  upload: 'M12 21V9M7 13l5-5 5 5M4 3h16',
  save: 'M4 4h13l3 3v13H4zM8 4v6h7V4M8 20v-6h8v6',
  folder: 'M3 6h6l2 2h10v11H3z',
  file: 'M6 3h8l4 4v14H6zM14 3v5h4',
  eye: 'M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6zM12 15a3 3 0 100-6 3 3 0 000 6z',
  eyeOff: 'M3 3l18 18M10.6 10.7A3 3 0 0013.4 13.4M6.6 6.7C4 8.3 2 12 2 12s3.6 6 10 6c2 0 3.7-.6 5.2-1.5M9.9 6.2A11 11 0 0112 6c6.4 0 10 6 10 6a17 17 0 01-3.2 3.6',
  lock: 'M6 11h12v9H6zM9 11V8a3 3 0 016 0v3',
  unlock: 'M6 11h12v9H6zM9 11V8a3 3 0 015.5-1.7',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  list: 'M4 6h16M4 12h16M4 18h16',
  panelLeft: 'M3 4h18v16H3zM9 4v16',
  panelRight: 'M3 4h18v16H3zM15 4v16',
  x: 'M6 6l12 12M18 6L6 18',
  check: 'M4 12.5l5 5L20 6.5',
  star: 'M12 3l2.8 6.1 6.2.8-4.6 4.3 1.2 6.3-5.6-3-5.6 3 1.2-6.3L3 10l6.2-.8z',
  text: 'M5 5h14M12 5v15M9 20h6',
  wand: 'M4 20L16 8M14 4l1 3 3 1-3 1-1 3-1-3-3-1 3-1zM19 13l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z',
  zoomIn: 'M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3M11 8v6M8 11h6',
  zoomOut: 'M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3M8 11h6',
  scissors: 'M6 6l12 12M6 18L18 6M6 9a3 3 0 100-6 3 3 0 000 6zM6 21a3 3 0 100-6 3 3 0 000 6z',
  magnet: 'M5 4h5v8a2 2 0 004 0V4h5v8a7 7 0 01-14 0z',
  timeline: 'M3 6h18M3 12h18M3 18h18M8 4v4M16 10v4M11 16v4',
  refresh: 'M20 11a8 8 0 10-2.3 6.3M20 5v6h-6',
  external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  arrowLeft: 'M19 12H5M11 6l-6 6 6 6',
  arrowRight: 'M5 12h14M13 6l6 6-6 6',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  drag: 'M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01',
  palette: 'M12 21a9 9 0 110-18c4.5 0 8 2.8 8 6.4 0 2.5-1.8 3.6-3.4 3.6h-2a2 2 0 00-1.5 3.3c.4.5.6 1 .6 1.5 0 2-1 3.2-1.7 3.2zM7.5 10a.5.5 0 100-1 .5.5 0 000 1zM11 7.5a.5.5 0 100-1 .5.5 0 000 1zM15.5 8.5a.5.5 0 100-1 .5.5 0 000 1z',
  sparkles: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8zM5 16l.6 1.6 1.6.6-1.6.6L5 20.4l-.6-1.6L2.8 18l1.6-.6z',
  alert: 'M12 3l9.5 17h-19zM12 9v5M12 17.2h.01',
  info: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v6M12 7.5h.01',
  checkCircle: 'M21 12a9 9 0 11-4.2-7.6M21 4l-9 9-3-3',
  move: 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3',
  enter: 'M10 5v8a4 4 0 004 4h6M17 14l3 3-3 3',
  flag: 'M5 21V4M5 4h11l-1.5 4L16 12H5',
  book: 'M4 4h7v16H4zM13 4h7v16h-7z',
  wave: 'M3 12h2l2-6 3 12 3-15 3 18 2-9h3',
  mic: 'M12 15a3 3 0 003-3V6a3 3 0 00-6 0v6a3 3 0 003 3zM5 11a7 7 0 0014 0M12 18v3',
  volume: 'M4 9h4l5-4v14l-5-4H4zM17 9a4 4 0 010 6M19.5 6.5a8 8 0 010 11',
  mute: 'M4 9h4l5-4v14l-5-4H4zM17 9l5 6M22 9l-5 6',
  crop: 'M6 2v16h16M2 6h16v16',
  sun: 'M12 17a5 5 0 100-10 5 5 0 000 10zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19',
  filter: 'M3 5h18l-7 8v7l-4-2v-5z',
  maximize: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  minimize: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5',
  pin: 'M12 21v-8M8 3h8l-1 6 3 3H6l3-3z',
  record: 'M12 20a8 8 0 100-16 8 8 0 000 16z',
  keyboard: 'M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M7 13h10',
};

export function Icon({
  name,
  size = 16,
  strokeWidth = 1.7,
  fill,
  className,
  style,
}: {
  name: keyof typeof ICONS | string;
  size?: number;
  strokeWidth?: number;
  fill?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const d = ICONS[name as string];
  if (!d) return null;
  return (
    <svg
      className={'svg-icon ' + (className ?? '')}
      style={style}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={fill ?? 'none'}
      stroke={fill ? 'none' : 'currentColor'}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={d} />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// 基础控件
// ---------------------------------------------------------------------------

export function Btn({
  children,
  icon,
  variant,
  size,
  active,
  disabled,
  onClick,
  title,
  style,
  className,
}: {
  children?: React.ReactNode;
  icon?: string;
  variant?: 'primary' | 'ghost' | 'danger';
  size?: 'sm' | 'lg';
  active?: boolean;
  disabled?: boolean;
  onClick?: (e: React.MouseEvent) => void;
  title?: string;
  style?: React.CSSProperties;
  className?: string;
}) {
  return (
    <button
      className={['btn', variant ?? '', size ?? '', active ? 'active' : '', className ?? ''].join(' ').trim()}
      disabled={disabled}
      onClick={onClick}
      title={title}
      style={style}
    >
      {icon && <Icon name={icon} size={size === 'sm' ? 13 : 14} />}
      {children}
    </button>
  );
}

export function IconBtn({
  icon,
  onClick,
  title,
  active,
  size = 15,
  disabled,
  style,
}: {
  icon: string;
  onClick?: (e: React.MouseEvent) => void;
  title?: string;
  active?: boolean;
  size?: number;
  disabled?: boolean;
  style?: React.CSSProperties;
}) {
  return (
    <button
      className={'icon-btn' + (active ? ' active' : '')}
      onClick={onClick}
      title={title}
      disabled={disabled}
      style={{ opacity: disabled ? 0.35 : undefined, ...style }}
    >
      <Icon name={icon} size={size} />
    </button>
  );
}

export function Field({
  label,
  hint,
  children,
  inline,
  style,
}: {
  label?: React.ReactNode;
  hint?: React.ReactNode;
  children: React.ReactNode;
  inline?: boolean;
  style?: React.CSSProperties;
}) {
  if (inline) {
    return (
      <div className="row gap-8" style={{ marginBottom: 10, ...style }}>
        <div className="field-label" style={{ width: 74, flexShrink: 0 }}>
          {label}
        </div>
        <div className="flex-1">{children}</div>
      </div>
    );
  }
  return (
    <div className="field" style={style}>
      {label && (
        <div className="field-label">
          <span>{label}</span>
          {hint && <span className="hint">{hint}</span>}
        </div>
      )}
      {children}
    </div>
  );
}

export function NumberInput({
  value,
  onChange,
  min,
  max,
  step = 1,
  suffix,
  precision = 2,
  drag,
  style,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  precision?: number;
  drag?: boolean;
  style?: React.CSSProperties;
}) {
  const [text, setText] = useState(String(round(value, precision)));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(String(round(value, precision)));
  }, [value, precision]);

  const clampV = (v: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v));

  const commit = (raw: string) => {
    const v = parseFloat(raw);
    if (isFinite(v)) onChange(clampV(v));
    else setText(String(round(value, precision)));
  };

  const onScrub = (e: React.MouseEvent) => {
    if (!drag) return;
    e.preventDefault();
    const startX = e.clientX;
    const startV = value;
    const move = (ev: MouseEvent) => {
      const delta = (ev.clientX - startX) * (step || 1) * (ev.shiftKey ? 10 : 1);
      onChange(clampV(startV + delta));
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  return (
    <div className="num-input" style={style}>
      <input
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const v = parseFloat(e.target.value);
          if (isFinite(v)) onChange(clampV(v));
        }}
        onFocus={() => (focused.current = true)}
        onBlur={() => {
          focused.current = false;
          commit(text);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            commit(text);
            (e.target as HTMLInputElement).blur();
          }
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            onChange(clampV(value + (step || 1) * (e.shiftKey ? 10 : 1)));
          }
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            onChange(clampV(value - (step || 1) * (e.shiftKey ? 10 : 1)));
          }
        }}
      />
      {suffix && <span className="suffix">{suffix}</span>}
      {drag && (
        <span className="scrub" onMouseDown={onScrub} title="左右拖动调整">
          ⇔
        </span>
      )}
    </div>
  );
}

function round(v: number, p: number) {
  const m = Math.pow(10, p);
  return Math.round(v * m) / m;
}

export function Slider({
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
}) {
  return <input type="range" value={value} min={min} max={max} step={step} onChange={(e) => onChange(parseFloat(e.target.value))} />;
}

export function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label?: React.ReactNode }) {
  return (
    <div className="row gap-6" style={{ cursor: 'pointer' }} onClick={() => onChange(!value)}>
      <div className={'switch' + (value ? ' on' : '')} />
      {label && <span style={{ fontSize: 12, color: 'var(--text-2)' }}>{label}</span>}
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  style,
}: {
  value: T;
  options: { value: T; label: React.ReactNode }[];
  onChange: (v: T) => void;
  style?: React.CSSProperties;
}) {
  return (
    <div className="seg" style={style}>
      {options.map((o) => (
        <button key={o.value} className={'seg-item' + (o.value === value ? ' on' : '')} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Select<T extends string>({
  value,
  options,
  onChange,
  placeholder,
  style,
}: {
  value: T | undefined;
  options: { value: T; label: string; group?: string }[];
  onChange: (v: T) => void;
  placeholder?: string;
  style?: React.CSSProperties;
}) {
  const groups = new Map<string, { value: T; label: string }[]>();
  for (const o of options) {
    const g = o.group ?? '';
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)!.push(o);
  }
  return (
    <select className="select" value={value ?? ''} onChange={(e) => onChange(e.target.value as T)} style={style}>
      {placeholder && <option value="">{placeholder}</option>}
      {[...groups.entries()].map(([g, items]) =>
        g ? (
          <optgroup key={g} label={g}>
            {items.map((i) => (
              <option key={i.value} value={i.value}>
                {i.label}
              </option>
            ))}
          </optgroup>
        ) : (
          items.map((i) => (
            <option key={i.value} value={i.value}>
              {i.label}
            </option>
          ))
        ),
      )}
    </select>
  );
}

export function TextInput({
  value,
  onChange,
  placeholder,
  multiline,
  rows,
  style,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  multiline?: boolean;
  rows?: number;
  style?: React.CSSProperties;
}) {
  if (multiline) {
    return (
      <textarea
        className="textarea"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        style={{ minHeight: (rows ?? 4) * 22, ...style }}
      />
    );
  }
  return <input className="input" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} style={style} />;
}

export function ColorInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const hex = toHex(value);
  return (
    <div className="row gap-6">
      <label className="color-swatch" style={{ background: value }}>
        <input type="color" value={hex} onChange={(e) => onChange(e.target.value)} />
      </label>
      <input className="input" value={value} onChange={(e) => onChange(e.target.value)} style={{ flex: 1, minWidth: 0 }} />
    </div>
  );
}

function toHex(c: string): string {
  if (/^#[0-9a-f]{6}$/i.test(c)) return c;
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const [r, g, b] = m[1].split(',').map((x) => parseInt(x.trim(), 10));
    const h = (n: number) => Math.min(255, Math.max(0, n)).toString(16).padStart(2, '0');
    return `#${h(r)}${h(g)}${h(b)}`;
  }
  return '#000000';
}

export function Modal({
  title,
  children,
  footer,
  onClose,
  width = 720,
  height,
  icon,
}: {
  title: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  onClose: () => void;
  width?: number | string;
  height?: number | string;
  icon?: string;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-mask" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ width, height }}>
        <div className="modal-head">
          {icon && <Icon name={icon} size={16} />}
          <div className="modal-title">{title}</div>
          <div className="spacer" />
          <IconBtn icon="x" onClick={onClose} title="关闭 (Esc)" />
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Tabs<T extends string>({
  value,
  tabs,
  onChange,
}: {
  value: T;
  tabs: { value: T; label: string; icon?: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="tabs">
      {tabs.map((t) => (
        <button key={t.value} className={'tab' + (t.value === value ? ' on' : '')} onClick={() => onChange(t.value)}>
          {t.icon && <Icon name={t.icon} size={13} />}
          {t.label}
        </button>
      ))}
    </div>
  );
}

/** 可拖拽分隔条 */
export function Splitter({
  direction,
  onDelta,
}: {
  direction: 'vertical' | 'horizontal';
  onDelta: (delta: number) => void;
}) {
  const [dragging, setDragging] = useState(false);
  const start = useRef(0);
  return (
    <div
      className={(direction === 'vertical' ? 'splitter-v' : 'splitter-h') + (dragging ? ' dragging' : '')}
      onMouseDown={(e) => {
        e.preventDefault();
        start.current = direction === 'vertical' ? e.clientX : e.clientY;
        setDragging(true);
        const move = (ev: MouseEvent) => {
          const now = direction === 'vertical' ? ev.clientX : ev.clientY;
          onDelta(now - start.current);
          start.current = now;
        };
        const up = () => {
          setDragging(false);
          window.removeEventListener('mousemove', move);
          window.removeEventListener('mouseup', up);
        };
        window.addEventListener('mousemove', move);
        window.addEventListener('mouseup', up);
      }}
    />
  );
}

export function Empty({ icon = 'sparkles', children }: { icon?: string; children?: React.ReactNode }) {
  return (
    <div className="empty">
      <Icon name={icon} size={30} />
      <div>{children}</div>
    </div>
  );
}
