/**
 * 声音类 Block：声音（BGM / 音效 / 语音）/ 声音控制
 */

import type { Project, SoundBlock, StopSoundBlock } from '../../types/project';
import { findAsset } from '../../store/useProject';
import { fmtDur, fmtTime } from '../../utils/format';
import { NumberInput, Segmented, Toggle } from '../ui';
import { AudioAssetSelect, Hint, NumSlider, Row, Section } from './fields';
import { SOUND_KIND_OPTIONS } from './options';

type Update<T> = (patch: Partial<T>) => void;

export function SoundFields({
  block,
  update,
  project,
}: {
  block: SoundBlock;
  update: Update<SoundBlock>;
  project: Project;
}) {
  const asset = findAsset(project, block.assetId);
  const limited = block.dur > 0;
  const defaultDur = asset && asset.duration ? Math.min(asset.duration, 30) : 8;

  return (
    <>
      <Section title="声音类型" icon="music">
        <Segmented
          value={block.soundKind}
          options={SOUND_KIND_OPTIONS}
          onChange={(v) => update({ soundKind: v })}
        />
        <div className="inspector-sub-line">
          {block.soundKind === 'bgm' ? 'BGM 会进入 BGM 轨' : block.soundKind === 'se' ? '音效会进入音效轨' : '语音会进入语音轨'}
        </div>
      </Section>

      <Section title="素材" icon="wave">
        <Row label="音频素材">
          <AudioAssetSelect
            project={project}
            value={block.assetId}
            onChange={(id) => update({ assetId: id ?? '' })}
            placeholder="（选择音频素材）"
          />
        </Row>
        {asset ? (
          <div className="inspector-sub-line">
            当前：{asset.name} · 时长 {fmtDur(asset.duration ?? 0)}
          </div>
        ) : (
          <Hint>素材库还没有音频，可在「素材」面板导入 BGM / 音效 / 配音。</Hint>
        )}
        <NumSlider label="音量" value={block.volume} onChange={(v) => update({ volume: v })} min={0} max={1} step={0.01} />
        <Row label="循环">
          <Toggle value={block.loop} onChange={(v) => update({ loop: v })} label="循环播放" />
        </Row>
      </Section>

      <Section title="时间与淡变" icon="clock">
        <Row label="淡入">
          <NumberInput
            value={block.fadeIn}
            onChange={(v) => update({ fadeIn: v })}
            min={0}
            max={30}
            step={0.1}
            precision={2}
            suffix="秒"
            drag
            style={{ width: 106 }}
          />
        </Row>
        <Row label="淡出">
          <NumberInput
            value={block.fadeOut}
            onChange={(v) => update({ fadeOut: v })}
            min={0}
            max={30}
            step={0.1}
            precision={2}
            suffix="秒"
            drag
            style={{ width: 106 }}
          />
        </Row>
        <Row label="起始偏移">
          <NumberInput
            value={block.startOffset}
            onChange={(v) => update({ startOffset: v })}
            min={0}
            max={3600}
            step={0.1}
            precision={2}
            suffix="秒"
            drag
            style={{ width: 106 }}
          />
        </Row>
        <Row label="限定时长">
          <Toggle value={limited} onChange={(v) => update({ dur: v ? Math.max(0.2, defaultDur) : 0 })} />
          {limited ? (
            <NumberInput
              value={block.dur}
              onChange={(v) => update({ dur: v })}
              min={0.1}
              max={3600}
              step={0.1}
              precision={2}
              suffix="秒"
              drag
              style={{ width: 100 }}
            />
          ) : (
            <span className="inspector-dim">持续播放，直到「声音控制」</span>
          )}
        </Row>
        <Hint>起始偏移 = 从素材的哪个位置开始播放；限定时长关闭时 dur 为 0，声音会一直持续。</Hint>
      </Section>
    </>
  );
}

export function StopSoundFields({
  block,
  update,
  project,
}: {
  block: StopSoundBlock;
  update: Update<StopSoundBlock>;
  project: Project;
}) {
  const sounds = project.blocks.filter((b): b is SoundBlock => b.type === 'sound');
  return (
    <Section title="声音控制" icon="mute">
      <Row label="停止目标">
        <select className="select" value={block.target} onChange={(e) => update({ target: e.target.value })}>
          <option value="all">全部声音</option>
          <option value="bgm">全部 BGM</option>
          <option value="se">全部音效</option>
          <option value="voice">全部语音</option>
          {sounds.length ? (
            <optgroup label="指定声音">
              {sounds.map((s) => (
                <option key={s.id} value={s.id}>
                  {`${findAsset(project, s.assetId)?.name ?? s.label ?? '未选素材'}（${fmtTime(s.start, false)} 起）`}
                </option>
              ))}
            </optgroup>
          ) : null}
        </select>
      </Row>
      <Row label="淡出时长">
        <NumberInput
          value={block.fade}
          onChange={(v) => update({ fade: v })}
          min={0}
          max={30}
          step={0.1}
          precision={2}
          suffix="秒"
          drag
          style={{ width: 106 }}
        />
      </Row>
      <Hint>「全部」会停止当前所有正在播放的声音；选择某条声音时只停它。</Hint>
    </Section>
  );
}
