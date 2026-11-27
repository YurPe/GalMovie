/**
 * 画面叠加类 Block：视频 / 演出插图 / 浮动文字
 */

import type { FloatingTextBlock, IllustrationBlock, Project, VideoBlock } from '../../types/project';
import { ColorInput, NumberInput, Segmented, Select, TextInput, Toggle } from '../ui';
import {
  AudioAssetSelect,
  DurationLimitField,
  Hint,
  ImagePicker,
  NumSlider,
  Row,
  Section,
} from './fields';
import { ENTER_OPTIONS, FONT_OPTIONS, TEXT_ALIGN_OPTIONS, TEXT_ANIM_OPTIONS } from './options';

type Update<T> = (patch: Partial<T>) => void;

export function VideoFields({
  block,
  update,
  project,
}: {
  block: VideoBlock;
  update: Update<VideoBlock>;
  project: Project;
}) {
  const videos = project.assets.filter((a) => a.kind === 'video');
  return (
    <>
      <Section title="视频素材" icon="video">
        <Row label="素材">
          <AudioAssetSelect
            project={project}
            value={block.assetId}
            onChange={(id) => update({ assetId: id ?? '' })}
            kinds={['video']}
            preview={false}
            placeholder="（选择视频素材）"
          />
        </Row>
        {!videos.length ? <Hint>素材库还没有视频，可在「素材」面板导入。</Hint> : null}
        <Row label="循环">
          <Toggle value={block.loop} onChange={(v) => update({ loop: v })} label="循环播放" />
        </Row>
      </Section>

      <Section title="位置与尺寸" icon="move">
        <NumSlider label="X" value={block.x} onChange={(v) => update({ x: v })} min={-1} max={2} step={0.01} />
        <NumSlider label="Y" value={block.y} onChange={(v) => update({ y: v })} min={-1} max={2} step={0.01} />
        <NumSlider label="宽度" value={block.width} onChange={(v) => update({ width: v })} min={0} max={2} step={0.01} />
        <NumSlider label="高度" value={block.height} onChange={(v) => update({ height: v })} min={0} max={2} step={0.01} />
        <NumSlider label="不透明度" value={block.opacity} onChange={(v) => update({ opacity: v })} min={0} max={1} step={0.01} />
        <NumSlider label="音量" value={block.volume} onChange={(v) => update({ volume: v })} min={0} max={1} step={0.01} />
        <Hint>位置与尺寸均为画布比例（1 = 整个画面），X / Y 是视频中心点。</Hint>
      </Section>

      <Section title="时长" icon="clock">
        <DurationLimitField value={block.holdDur} onChange={(v) => update({ holdDur: v, dur: v ?? 0 })} defaultDur={6} />
      </Section>
    </>
  );
}

export function IllustrationFields({
  block,
  update,
  project,
}: {
  block: IllustrationBlock;
  update: Update<IllustrationBlock>;
  project: Project;
}) {
  const images = project.assets.filter((a) => a.kind === 'image');
  return (
    <>
      <Section title="插图素材" icon="image">
        <ImagePicker assets={images} value={block.assetId} onChange={(id) => update({ assetId: id ?? '' })} />
        <Hint>信件、道具、特写图片等演出用插图；按画布比例自由摆放。</Hint>
      </Section>

      <Section title="位置与尺寸" icon="move">
        <NumSlider label="X" value={block.x} onChange={(v) => update({ x: v })} min={-1} max={2} step={0.01} />
        <NumSlider label="Y" value={block.y} onChange={(v) => update({ y: v })} min={-1} max={2} step={0.01} />
        <NumSlider label="宽度" value={block.width} onChange={(v) => update({ width: v })} min={0} max={2} step={0.01} />
        <NumSlider label="高度" value={block.height} onChange={(v) => update({ height: v })} min={0} max={2} step={0.01} />
        <NumSlider label="不透明度" value={block.opacity} onChange={(v) => update({ opacity: v })} min={0} max={1} step={0.01} />
      </Section>

      <Section title="动画" icon="wand">
        <Row label="入场动画">
          <Select<IllustrationBlock['enter']>
            value={block.enter}
            options={ENTER_OPTIONS}
            onChange={(v) => update({ enter: v })}
          />
        </Row>
        <Row label="入场时长">
          <NumberInput
            value={block.enterDur}
            onChange={(v) => update({ enterDur: v })}
            min={0}
            max={10}
            step={0.05}
            precision={2}
            suffix="秒"
            drag
            style={{ width: 106 }}
          />
        </Row>
        <Row label="退场时长">
          <NumberInput
            value={block.exitDur}
            onChange={(v) => update({ exitDur: v })}
            min={0}
            max={10}
            step={0.05}
            precision={2}
            suffix="秒"
            drag
            style={{ width: 106 }}
          />
        </Row>
        <DurationLimitField value={block.holdDur} onChange={(v) => update({ holdDur: v, dur: v ?? 0 })} defaultDur={5} />
      </Section>
    </>
  );
}

export function FloatingTextFields({
  block,
  update,
}: {
  block: FloatingTextBlock;
  update: Update<FloatingTextBlock>;
}) {
  /** 浮动文字的时长 = 入场 + 停留 + 出场，改任一段都同步写回 dur */
  const setTiming = (patch: Partial<FloatingTextBlock>) => {
    const next = { ...block, ...patch };
    update({ ...patch, dur: Math.max(0, next.enterDur + next.holdDur + next.exitDur) });
  };
  return (
    <>
      <Section title="文字" icon="text">
        <TextInput multiline rows={3} value={block.text} onChange={(v) => update({ text: v })} placeholder="输入浮动文字…" />
        <Row label="字体">
          <Select<string> value={block.fontFamily} options={FONT_OPTIONS} onChange={(v) => update({ fontFamily: v })} />
        </Row>
        <Row label="字号">
          <NumberInput
            value={block.size}
            onChange={(v) => update({ size: v })}
            min={8}
            max={300}
            step={1}
            precision={0}
            suffix="px"
            drag
            style={{ width: 106 }}
          />
        </Row>
        <Row label="颜色">
          <ColorInput value={block.color} onChange={(v) => update({ color: v })} />
        </Row>
        <Row label="描边颜色">
          <ColorInput value={block.strokeColor} onChange={(v) => update({ strokeColor: v })} />
        </Row>
        <Row label="描边宽度">
          <NumberInput
            value={block.strokeWidth}
            onChange={(v) => update({ strokeWidth: v })}
            min={0}
            max={20}
            step={0.5}
            precision={1}
            drag
            style={{ width: 106 }}
          />
        </Row>
        <Row label="对齐">
          <Segmented
            value={block.align}
            options={TEXT_ALIGN_OPTIONS}
            onChange={(v) => update({ align: v })}
          />
        </Row>
      </Section>

      <Section title="位置与变换" icon="move">
        <NumSlider label="X" value={block.x} onChange={(v) => update({ x: v })} min={-0.5} max={1.5} step={0.005} precision={3} />
        <NumSlider label="Y" value={block.y} onChange={(v) => update({ y: v })} min={-0.5} max={1.5} step={0.005} precision={3} />
        <NumSlider label="旋转" value={block.rotate} onChange={(v) => update({ rotate: v })} min={-180} max={180} step={1} precision={0} suffix="°" />
        <NumSlider label="不透明度" value={block.opacity} onChange={(v) => update({ opacity: v })} min={0} max={1} step={0.01} />
      </Section>

      <Section title="动画" icon="wand">
        <Row label="入场动画">
          <Select<FloatingTextBlock['enter']>
            value={block.enter}
            options={TEXT_ANIM_OPTIONS}
            onChange={(v) => update({ enter: v })}
          />
        </Row>
        <Row label="入场时长">
          <NumberInput
            value={block.enterDur}
            onChange={(v) => setTiming({ enterDur: v })}
            min={0}
            max={10}
            step={0.05}
            precision={2}
            suffix="秒"
            drag
            style={{ width: 106 }}
          />
        </Row>
        <Row label="出场动画">
          <Select<FloatingTextBlock['exit']>
            value={block.exit}
            options={TEXT_ANIM_OPTIONS}
            onChange={(v) => update({ exit: v })}
          />
        </Row>
        <Row label="出场时长">
          <NumberInput
            value={block.exitDur}
            onChange={(v) => setTiming({ exitDur: v })}
            min={0}
            max={10}
            step={0.05}
            precision={2}
            suffix="秒"
            drag
            style={{ width: 106 }}
          />
        </Row>
        <Row label="停留时长">
          <NumberInput
            value={block.holdDur}
            onChange={(v) => setTiming({ holdDur: v })}
            min={0}
            max={120}
            step={0.1}
            precision={2}
            suffix="秒"
            drag
            style={{ width: 106 }}
          />
        </Row>
        <Hint>浮动文字总时长 = 入场 + 停留 + 出场，由时间轴自动计算。</Hint>
      </Section>
    </>
  );
}
