/**
 * 场景 Block：背景图片 / 纯色、转场
 */

import type { Project, SceneBlock } from '../../types/project';
import { findAsset } from '../../store/useProject';
import { ColorInput, NumberInput, Select } from '../ui';
import { Hint, ImagePicker, Row, Section } from './fields';
import { TRANSITION_OPTIONS } from './options';

type Update = (patch: Partial<SceneBlock>) => void;

export function SceneFields({
  block,
  update,
  project,
}: {
  block: SceneBlock;
  update: Update;
  project: Project;
}) {
  const images = project.assets.filter((a) => a.kind === 'image');
  const current = findAsset(project, block.bgAssetId);
  return (
    <>
      <Section title="背景" icon="image" right={<span className="inspector-dim">{images.length} 张图片</span>}>
        <ImagePicker
          assets={images}
          value={block.bgAssetId}
          onChange={(id) => update({ bgAssetId: id })}
          noneLabel="纯色"
          noneStyle={{ background: block.color }}
        />
        <div className="inspector-sub-line">
          {current ? `当前背景：${current.name}` : `当前为纯色背景（${block.color}）`}
        </div>
        <Row label="纯色背景">
          <ColorInput value={block.color} onChange={(v) => update({ color: v })} />
        </Row>
        <Hint>选择「纯色」时不使用图片，直接以纯色填充画面。</Hint>
      </Section>

      <Section title="转场" icon="film">
        <Row label="转场方式">
          <Select<SceneBlock['transition']>
            value={block.transition}
            options={TRANSITION_OPTIONS}
            onChange={(v) => update({ transition: v })}
          />
        </Row>
        <Row label="转场时长">
          <NumberInput
            value={block.transitionDur}
            onChange={(v) => update({ transitionDur: v })}
            min={0}
            max={10}
            step={0.05}
            precision={2}
            suffix="秒"
            drag
            style={{ width: 106 }}
          />
        </Row>
        <Hint>瞬切不消耗时间；擦除从一侧揭开，圆形展开从画面中心扩散，模糊溶解适合梦境与回忆。</Hint>
      </Section>
    </>
  );
}
