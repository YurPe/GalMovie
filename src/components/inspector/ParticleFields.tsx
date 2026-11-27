/**
 * 粒子 Block：预设、密度、速度、风向、不透明度、颜色、限定时长
 */

import type { ParticleBlock } from '../../types/project';
import { Hint, DurationLimitField, NumSlider, OptionalColor, PresetChips, Row, Section } from './fields';
import { PARTICLE_PRESET_OPTIONS } from './options';

type Update = (patch: Partial<ParticleBlock>) => void;

export function ParticleFields({ block, update }: { block: ParticleBlock; update: Update }) {
  return (
    <>
      <Section title="粒子预设" icon="sparkles">
        <PresetChips
          items={PARTICLE_PRESET_OPTIONS.map((preset) => ({
            label: preset.label,
            icon: preset.icon,
            active: block.preset === preset.value,
            onClick: () => update({ preset: preset.value }),
          }))}
        />
        <Hint>预设决定粒子形态与默认颜色；下面的参数影响密度与动态。</Hint>
      </Section>

      <Section title="参数" icon="wave">
        <NumSlider
          label="密度"
          value={block.density}
          onChange={(v) => update({ density: v })}
          min={1}
          max={200}
          step={1}
          precision={0}
        />
        <NumSlider label="速度" value={block.speed} onChange={(v) => update({ speed: v })} min={0} max={3} step={0.01} />
        <NumSlider label="风向" value={block.wind} onChange={(v) => update({ wind: v })} min={-2} max={2} step={0.01} />
        <NumSlider label="不透明度" value={block.opacity} onChange={(v) => update({ opacity: v })} min={0} max={1} step={0.01} />
        <Row label="颜色">
          <OptionalColor value={block.color} onChange={(v) => update({ color: v })} followLabel="跟随预设颜色" />
        </Row>
        <DurationLimitField value={block.holdDur} onChange={(v) => update({ holdDur: v, dur: v ?? 0 })} defaultDur={8} />
      </Section>
    </>
  );
}
