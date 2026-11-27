/**
 * 检查器共用控件：分组、行、数值（滑块 / 可留空）、选择器、表情缩略图、素材网格、音频试听
 */

import { useEffect, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import type { Asset, AssetKind, Character, Project, TextHoldMode } from '../../types/project';
import { findAsset } from '../../store/useProject';
import { Btn, ColorInput, Icon, IconBtn, NumberInput, Select, Slider, Toggle } from '../ui';
import { HOLD_MODE_OPTIONS } from './options';

// ---------------------------------------------------------------------------
// 布局
// ---------------------------------------------------------------------------

export function Section({
  title,
  icon,
  right,
  children,
  className,
}: {
  title: string;
  icon?: string;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={'inspector-section ' + (className ?? '')}>
      <div className="inspector-section-title">
        {icon ? <Icon name={icon} size={12} /> : null}
        <span>{title}</span>
        {right ? <span className="spacer" /> : null}
        {right}
      </div>
      {children}
    </section>
  );
}

export function Row({
  label,
  hint,
  children,
  vertical,
}: {
  label: ReactNode;
  hint?: ReactNode;
  children: ReactNode;
  vertical?: boolean;
}) {
  return (
    <div className={'inspector-field' + (vertical ? ' vertical' : '')}>
      <div className="inspector-label">
        <span>{label}</span>
        {hint ? <span className="inspector-hint-inline">{hint}</span> : null}
      </div>
      <div className="inspector-control">{children}</div>
    </div>
  );
}

export function Hint({ children }: { children: ReactNode }) {
  return <div className="inspector-hint">{children}</div>;
}

// ---------------------------------------------------------------------------
// 数值
// ---------------------------------------------------------------------------

/** 滑块 + 数字输入（数字可左右拖动） */
export function NumSlider({
  label,
  value,
  onChange,
  min,
  max,
  step = 0.01,
  precision = 2,
  suffix,
}: {
  label: ReactNode;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  precision?: number;
  suffix?: string;
}) {
  return (
    <Row label={label}>
      <Slider value={value} onChange={onChange} min={min} max={max} step={step} />
      <NumberInput
        value={value}
        onChange={onChange}
        min={min}
        max={max}
        step={step}
        precision={precision}
        suffix={suffix}
        drag
        style={{ width: 86, flexShrink: 0 }}
      />
    </Row>
  );
}

/** 可留空的数字：空 = 跟随 / 保持不变，点 × 清除 */
export function OptionalNumber({
  value,
  onChange,
  min,
  max,
  step = 0.01,
  precision = 2,
  suffix,
  followLabel = '保持不变',
  defaultValue = 0,
  width = 112,
}: {
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  min?: number;
  max?: number;
  step?: number;
  precision?: number;
  suffix?: string;
  followLabel?: string;
  defaultValue?: number;
  width?: number;
}) {
  if (value == null) {
    return (
      <div className="row gap-6">
        <button type="button" className="inspector-set-btn" onClick={() => onChange(defaultValue)}>
          <Icon name="plus" size={11} />
          设置数值
        </button>
        <span className="inspector-dim">{followLabel}</span>
      </div>
    );
  }
  return (
    <div className="row gap-6">
      <NumberInput
        value={value}
        onChange={(v) => onChange(v)}
        min={min}
        max={max}
        step={step}
        precision={precision}
        suffix={suffix}
        drag
        style={{ width }}
      />
      <IconBtn icon="x" size={12} title={`清除（${followLabel}）`} onClick={() => onChange(undefined)} />
    </div>
  );
}

/** 可留空的布尔（三态：保持 / 否 / 是） */
export function OptionalBool({
  value,
  onChange,
  labels,
}: {
  value: boolean | undefined;
  onChange: (v: boolean | undefined) => void;
  labels: [string, string, string];
}) {
  const options: { v: boolean | undefined; label: string }[] = [
    { v: undefined, label: labels[0] },
    { v: false, label: labels[1] },
    { v: true, label: labels[2] },
  ];
  return (
    <div className="seg">
      {options.map((o) => (
        <button
          type="button"
          key={o.label}
          className={'seg-item' + (value === o.v ? ' on' : '')}
          onClick={() => onChange(o.v)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** 持续型演出的「限定时长」开关（关 = 持续到影片结束） */
export function DurationLimitField({
  value,
  onChange,
  defaultDur = 5,
  label = '限定时长',
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  defaultDur?: number;
  label?: string;
}) {
  const on = value != null;
  return (
    <Row label={label}>
      <Toggle value={on} onChange={(v) => onChange(v ? defaultDur : null)} />
      {on ? (
        <NumberInput
          value={value}
          onChange={(v) => onChange(v)}
          min={0.1}
          max={3600}
          step={0.1}
          precision={2}
          suffix="秒"
          drag
          style={{ width: 100 }}
        />
      ) : (
        <span className="inspector-dim">持续到影片结束</span>
      )}
    </Row>
  );
}

/** 对白的停留模式 + 手动停留秒数 */
export function HoldModeField<T extends { holdMode: TextHoldMode; hold: number }>({
  block,
  update,
}: {
  block: T;
  update: (patch: Partial<T>) => void;
}) {
  return (
    <>
      <Row label="停留模式" hint={block.holdMode === 'auto' ? '按台词长度自动计算' : '固定停留'}>
        <Select<TextHoldMode>
          value={block.holdMode}
          options={HOLD_MODE_OPTIONS}
          onChange={(v) => update({ holdMode: v } as Partial<T>)}
        />
      </Row>
      {block.holdMode === 'manual' ? (
        <Row label="停留时长">
          <NumberInput
            value={block.hold}
            onChange={(v) => update({ hold: v } as Partial<T>)}
            min={0}
            max={120}
            step={0.1}
            precision={2}
            suffix="秒"
            drag
            style={{ width: 106 }}
          />
        </Row>
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// 选择器
// ---------------------------------------------------------------------------

export function CharacterSelect({
  characters,
  value,
  onChange,
  placeholder = '（无角色）',
}: {
  characters: Character[];
  value: string;
  onChange: (id: string) => void;
  placeholder?: string;
}) {
  return (
    <Select<string>
      value={value || undefined}
      options={characters.map((c) => ({ value: c.id, label: c.name || '未命名角色' }))}
      onChange={onChange}
      placeholder={placeholder}
    />
  );
}

export function StyleSelect({
  project,
  value,
  onChange,
}: {
  project: Project;
  value?: string;
  onChange: (id: string | undefined) => void;
}) {
  return (
    <Select<string>
      value={value}
      options={project.dialogueStyles.map((s) => ({ value: s.id, label: s.name || '未命名样式' }))}
      onChange={(v) => onChange(v || undefined)}
      placeholder="（跟随默认样式）"
    />
  );
}

/** 差分表情缩略图（48×48 方形裁剪） */
export function SpriteThumbs({
  project,
  character,
  value,
  onChange,
  keepLabel,
}: {
  project: Project;
  character?: Character;
  value?: string;
  onChange: (spriteId: string | undefined) => void;
  keepLabel?: string;
}) {
  if (!character) return <div className="inspector-empty">先选择角色，再选择差分表情</div>;
  if (!character.sprites.length) return <div className="inspector-empty">该角色还没有差分表情，可在「角色管理」中导入</div>;
  return (
    <div className="sprite-thumbs">
      {keepLabel ? (
        <button
          type="button"
          className={'sprite-thumb keep' + (value ? '' : ' on')}
          onClick={() => onChange(undefined)}
          title={keepLabel}
        >
          <span className="sprite-thumb-holder">
            <Icon name="refresh" size={16} />
          </span>
          <span className="sprite-thumb-name">{keepLabel}</span>
        </button>
      ) : null}
      {character.sprites.map((sp) => {
        const asset = findAsset(project, sp.assetId);
        return (
          <button
            type="button"
            key={sp.id}
            className={'sprite-thumb' + (sp.id === value ? ' on' : '')}
            onClick={() => onChange(sp.id)}
            title={sp.exprName}
          >
            {asset?.url ? (
              <img src={asset.url} alt={sp.exprName} draggable={false} />
            ) : (
              <span className="sprite-thumb-holder">
                <Icon name="image" size={16} />
              </span>
            )}
            <span className="sprite-thumb-name">{sp.exprName || '未命名'}</span>
          </button>
        );
      })}
    </div>
  );
}

/** 图片素材网格（场景背景 / 演出插图） */
export function ImagePicker({
  assets,
  value,
  onChange,
  noneLabel,
  noneStyle,
}: {
  assets: Asset[];
  value?: string;
  onChange: (id: string | undefined) => void;
  noneLabel?: string;
  noneStyle?: CSSProperties;
}) {
  return (
    <div className="asset-grid">
      {noneLabel ? (
        <button
          type="button"
          className={'asset-tile none' + (value == null ? ' on' : '')}
          onClick={() => onChange(undefined)}
          title={noneLabel}
        >
          <span className="asset-tile-fill" style={noneStyle} />
          <span className="asset-tile-label">{noneLabel}</span>
        </button>
      ) : null}
      {assets.map((a) => (
        <button
          type="button"
          key={a.id}
          className={'asset-tile' + (a.id === value ? ' on' : '')}
          onClick={() => onChange(a.id)}
          title={a.name}
        >
          {a.url ? <img src={a.url} alt={a.name} draggable={false} /> : <Icon name="image" size={16} />}
          <span className="asset-tile-label">{a.name}</span>
        </button>
      ))}
      {!assets.length ? <div className="inspector-empty">素材库还没有图片，可在「素材」面板导入</div> : null}
    </div>
  );
}

/** 可选颜色（不填 = 使用预设） */
export function OptionalColor({
  value,
  onChange,
  followLabel = '使用预设颜色',
}: {
  value?: string;
  onChange: (v: string | undefined) => void;
  followLabel?: string;
}) {
  if (!value) {
    return (
      <div className="row gap-6">
        <Btn size="sm" icon="palette" onClick={() => onChange('#ffffff')}>
          自定义颜色
        </Btn>
        <span className="inspector-dim">{followLabel}</span>
      </div>
    );
  }
  return (
    <div className="row gap-6">
      <div className="flex-1">
        <ColorInput value={value} onChange={onChange} />
      </div>
      <IconBtn icon="x" size={12} title={followLabel} onClick={() => onChange(undefined)} />
    </div>
  );
}

/** 预设按钮组 / chips */
export function PresetChips({
  items,
}: {
  items: { label: string; onClick: () => void; icon?: string; active?: boolean }[];
}) {
  return (
    <div className="inspector-chips">
      {items.map((it) => (
        <button
          type="button"
          key={it.label}
          className={'preset-chip' + (it.active ? ' on' : '')}
          onClick={it.onClick}
          title={it.label}
        >
          {it.icon ? <span className="preset-chip-icon">{it.icon}</span> : null}
          <span>{it.label}</span>
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 音频试听（同一时间只试听一条）
// ---------------------------------------------------------------------------

let previewEl: HTMLAudioElement | null = null;
let previewAssetId: string | null = null;
const previewListeners = new Set<(id: string | null) => void>();

function notifyPreview(): void {
  for (const listener of previewListeners) listener(previewAssetId);
}

export function stopAudioPreview(): void {
  if (previewEl) {
    try {
      previewEl.pause();
    } catch {
      /* ignore */
    }
    previewEl = null;
  }
  if (previewAssetId !== null) {
    previewAssetId = null;
    notifyPreview();
  }
}

export function toggleAudioPreview(asset?: Asset): void {
  if (!asset?.url) return;
  if (previewAssetId === asset.id) {
    stopAudioPreview();
    return;
  }
  stopAudioPreview();
  const el = new Audio(asset.url);
  previewEl = el;
  previewAssetId = asset.id;
  el.onended = () => stopAudioPreview();
  el.onerror = () => stopAudioPreview();
  void el.play().catch(() => stopAudioPreview());
  notifyPreview();
}

export function useAudioPreviewId(): string | null {
  const [id, setId] = useState<string | null>(previewAssetId);
  useEffect(() => {
    previewListeners.add(setId);
    return () => {
      previewListeners.delete(setId);
    };
  }, []);
  return id;
}

/** 音频/视频素材下拉 + 试听按钮 */
export function AudioAssetSelect({
  project,
  value,
  onChange,
  placeholder = '（无音频）',
  kinds = ['audio'],
  preview = true,
}: {
  project: Project;
  value?: string;
  onChange: (id: string | undefined) => void;
  placeholder?: string;
  kinds?: AssetKind[];
  preview?: boolean;
}) {
  const previewId = useAudioPreviewId();
  const assets = project.assets.filter((a) => kinds.includes(a.kind));
  const current = assets.find((a) => a.id === value) ?? findAsset(project, value);
  const playing = !!current && previewId === current.id;
  return (
    <div className="row gap-6">
      <div className="flex-1">
        <Select<string>
          value={value}
          options={assets.map((a) => ({ value: a.id, label: a.name }))}
          onChange={(v) => onChange(v || undefined)}
          placeholder={placeholder}
        />
      </div>
      {preview ? (
        <IconBtn
          icon={playing ? 'pause' : 'play'}
          title={current?.url ? (playing ? '停止试听' : '试听') : '没有可试听的素材'}
          active={playing}
          disabled={!current?.url}
          onClick={() => toggleAudioPreview(current)}
        />
      ) : null}
    </div>
  );
}
