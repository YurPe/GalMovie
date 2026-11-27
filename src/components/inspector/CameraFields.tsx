/**
 * 镜头 Block：复位、构图、滤镜、震屏、缓动与预设
 */

import type { CameraBlock, CameraParams } from '../../types/project';
import { Btn, Select } from '../ui';
import { Hint, NumSlider, PresetChips, Row, Section } from './fields';
import { EASING_OPTIONS } from './options';

type Update = (patch: Partial<CameraBlock>) => void;

interface CameraPreset {
  label: string;
  patch: Partial<CameraParams>;
}

/** 常用镜头预设：只改列出的参数，其余保持当前值 */
const PRESETS: CameraPreset[] = [
  { label: '特写', patch: { zoom: 1.7 } },
  { label: '中景', patch: { zoom: 1.25 } },
  { label: '拉远', patch: { zoom: 0.72 } },
  { label: '左移', patch: { x: -0.16 } },
  { label: '右移', patch: { x: 0.16 } },
  { label: '轻微震屏', patch: { shake: 8 } },
];

export function CameraFields({ block, update }: { block: CameraBlock; update: Update }) {
  const p = block.params;
  const setParams = (patch: Partial<CameraParams>) => update({ reset: false, params: { ...p, ...patch } });

  return (
    <>
      <div className="inspector-quickrow">
        <Btn icon="refresh" onClick={() => update({ reset: true })} active={!!block.reset}>
          复位镜头
        </Btn>
        {block.reset ? (
          <span className="badge accent">复位生效中</span>
        ) : (
          <span className="inspector-dim">从上一镜头状态过渡</span>
        )}
      </div>
      {block.reset ? <Hint>复位指令会把镜头回到初始构图，下面填写的参数不会生效。</Hint> : null}

      <Section title="预设" icon="wand" right={<span className="inspector-dim">点击立即套用</span>}>
        <PresetChips
          items={PRESETS.map((preset) => ({
            label: preset.label,
            onClick: () => setParams(preset.patch),
          }))}
        />
      </Section>

      <Section title="构图" icon="camera">
        <NumSlider label="推近" value={p.zoom} onChange={(v) => setParams({ zoom: v })} min={0.4} max={3} step={0.01} />
        <NumSlider label="偏移 X" value={p.x} onChange={(v) => setParams({ x: v })} min={-0.5} max={0.5} step={0.005} precision={3} />
        <NumSlider label="偏移 Y" value={p.y} onChange={(v) => setParams({ y: v })} min={-0.5} max={0.5} step={0.005} precision={3} />
        <NumSlider label="旋转" value={p.rotate} onChange={(v) => setParams({ rotate: v })} min={-30} max={30} step={0.5} precision={1} suffix="°" />
        <NumSlider label="景深虚化" value={p.blur} onChange={(v) => setParams({ blur: v })} min={0} max={30} step={0.5} precision={1} />
        <NumSlider label="震屏" value={p.shake} onChange={(v) => setParams({ shake: v })} min={0} max={40} step={1} precision={0} />
      </Section>

      <Section title="滤镜" icon="filter">
        <NumSlider label="亮度" value={p.brightness} onChange={(v) => setParams({ brightness: v })} min={0} max={2} step={0.01} />
        <NumSlider label="对比度" value={p.contrast} onChange={(v) => setParams({ contrast: v })} min={0} max={2} step={0.01} />
        <NumSlider label="饱和度" value={p.saturation} onChange={(v) => setParams({ saturation: v })} min={0} max={2} step={0.01} />
        <NumSlider label="色相" value={p.hue} onChange={(v) => setParams({ hue: v })} min={-180} max={180} step={1} precision={0} suffix="°" />
      </Section>

      <Section title="过渡" icon="move">
        <Row label="缓动">
          <Select<CameraParams['easing']>
            value={p.easing}
            options={EASING_OPTIONS}
            onChange={(v) => setParams({ easing: v })}
          />
        </Row>
        <Hint>镜头会从上一镜头的状态过渡到这里的参数；时长取 block 的「时长」。</Hint>
      </Section>
    </>
  );
}
