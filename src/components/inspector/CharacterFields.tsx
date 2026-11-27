/**
 * 角色类 Block：显示立绘 / 更新立绘 / 移除立绘
 */

import type {
  Character,
  DistanceScheme,
  Project,
  RemoveCharacterBlock,
  ShowCharacterBlock,
  UpdateCharacterBlock,
} from '../../types/project';
import { findDistance, findPosition } from '../../store/useProject';
import { Btn, NumberInput, Select } from '../ui';
import {
  CharacterSelect,
  Hint,
  NumSlider,
  OptionalBool,
  OptionalNumber,
  Row,
  Section,
  SpriteThumbs,
} from './fields';
import { EASING_OPTIONS, ENTER_OPTIONS, EXIT_OPTIONS } from './options';

type Update<T> = (patch: Partial<T>) => void;

function distanceLabel(d: DistanceScheme): string {
  const pct = Math.round(d.scale * 100);
  return `${d.name || '距离'}（×${pct}%）`;
}

export function ShowCharacterFields({
  block,
  update,
  project,
}: {
  block: ShowCharacterBlock;
  update: Update<ShowCharacterBlock>;
  project: Project;
}) {
  const character = project.characters.find((c) => c.id === block.characterId);
  const effectiveDistance = findDistance(project, block.distanceId ?? character?.defaultDistanceId);
  const positions = effectiveDistance.positions;
  const currentPos = findPosition(project, effectiveDistance.id, block.positionId ?? character?.defaultPositionId);

  const changeDistance = (id: string) => {
    if (!id) {
      update({ distanceId: undefined });
      return;
    }
    const next = findDistance(project, id);
    const curName = currentPos.name;
    const pos = next.positions.find((p) => p.name === curName) ?? next.positions[Math.floor(next.positions.length / 2)];
    update({ distanceId: id, positionId: pos?.id });
  };
  const changePosition = (id: string) => update({ positionId: id || undefined, x: undefined, y: undefined });

  return (
    <>
      <Section title="角色与表情" icon="user">
        <Row label="角色">
          <CharacterSelect
            characters={project.characters}
            value={block.characterId}
            onChange={(id) => update({ characterId: id, spriteId: undefined })}
            placeholder="（选择角色）"
          />
        </Row>
        <Row label="差分表情" vertical>
          <SpriteThumbs
            project={project}
            character={character}
            value={block.spriteId}
            onChange={(id) => update({ spriteId: id })}
            keepLabel="默认"
          />
        </Row>
      </Section>

      <Section title="站位" icon="move">
        <Row label="距离">
          <Select<string>
            value={block.distanceId}
            options={project.distances.map((d) => ({ value: d.id, label: distanceLabel(d) }))}
            onChange={changeDistance}
            placeholder="（跟随角色默认）"
          />
        </Row>
        <Row label="位置">
          <Select<string>
            value={block.positionId}
            options={positions.map((p) => ({ value: p.id, label: p.name || '未命名位置' }))}
            onChange={changePosition}
            placeholder="（跟随默认位置）"
          />
        </Row>
        <div className="inspector-sub-line">
          当前：{distanceLabel(effectiveDistance)} · {currentPos.name}（{Math.round(currentPos.x * 10000) / 100}%,{' '}
          {Math.round(currentPos.y * 10000) / 100}%）
        </div>
        <Row label="坐标 X" hint="空 = 用位置">
          <OptionalNumber
            value={block.x}
            onChange={(v) => update({ x: v })}
            min={-0.5}
            max={1.5}
            step={0.005}
            precision={3}
            defaultValue={currentPos.x}
            followLabel="用位置方案"
          />
        </Row>
        <Row label="坐标 Y" hint="空 = 用位置">
          <OptionalNumber
            value={block.y}
            onChange={(v) => update({ y: v })}
            min={-0.5}
            max={1.5}
            step={0.005}
            precision={3}
            defaultValue={currentPos.y}
            followLabel="用位置方案"
          />
        </Row>
      </Section>

      <Section title="外观" icon="user">
        <Row label="缩放">
          <OptionalNumber
            value={block.scale}
            onChange={(v) => update({ scale: v })}
            min={0.1}
            max={5}
            step={0.01}
            precision={2}
            defaultValue={1}
            followLabel="跟随距离倍率"
          />
        </Row>
        <NumSlider label="不透明度" value={block.opacity} onChange={(v) => update({ opacity: v })} min={0} max={1} step={0.01} />
        <Row label="水平翻转">
          <OptionalBool
            value={block.flip}
            onChange={(v) => update({ flip: v })}
            labels={['跟随角色', '不翻转', '翻转']}
          />
        </Row>
        <Row label="层级">
          <NumberInput
            value={block.layer}
            onChange={(v) => update({ layer: Math.round(v) })}
            min={-20}
            max={20}
            step={1}
            precision={0}
            drag
            style={{ width: 90 }}
          />
        </Row>
      </Section>

      <Section title="入场动画" icon="enter">
        <Row label="动画">
          <Select<ShowCharacterBlock['enter']>
            value={block.enter}
            options={ENTER_OPTIONS}
            onChange={(v) => update({ enter: v })}
          />
        </Row>
        <Row label="动画时长">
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
      </Section>
    </>
  );
}

export function UpdateCharacterFields({
  block,
  update,
  project,
}: {
  block: UpdateCharacterBlock;
  update: Update<UpdateCharacterBlock>;
  project: Project;
}) {
  const character = project.characters.find((c) => c.id === block.characterId);
  const effectiveDistance = findDistance(project, block.distanceId ?? character?.defaultDistanceId);
  const positions = effectiveDistance.positions;
  const currentPos = findPosition(project, effectiveDistance.id, block.positionId ?? character?.defaultPositionId);

  const quickMove = (which: 'left' | 'center' | 'right') => {
    const idx = which === 'left' ? 0 : which === 'right' ? positions.length - 1 : Math.floor(positions.length / 2);
    const pos = positions[idx];
    if (pos) update({ x: pos.x });
  };
  const changePosition = (id: string) => update({ positionId: id || undefined, x: undefined, y: undefined });

  return (
    <>
      <Section title="角色与表情" icon="user">
        <Row label="角色">
          <CharacterSelect
            characters={project.characters}
            value={block.characterId}
            onChange={(id) => update({ characterId: id, spriteId: undefined })}
            placeholder="（选择角色）"
          />
        </Row>
        <Row label="差分表情" vertical>
          <SpriteThumbs
            project={project}
            character={character}
            value={block.spriteId}
            onChange={(id) => update({ spriteId: id })}
            keepLabel="保持"
          />
        </Row>
      </Section>

      <Section title="站位（留空 = 保持不变）" icon="move">
        <Row label="距离">
          <Select<string>
            value={block.distanceId}
            options={project.distances.map((d) => ({ value: d.id, label: distanceLabel(d) }))}
            onChange={(id) => update({ distanceId: id || undefined })}
            placeholder="（保持不变）"
          />
        </Row>
        <Row label="位置">
          <Select<string>
            value={block.positionId}
            options={positions.map((p) => ({ value: p.id, label: p.name || '未命名位置' }))}
            onChange={changePosition}
            placeholder="（保持不变）"
          />
        </Row>
        <Row label="坐标 X">
          <OptionalNumber
            value={block.x}
            onChange={(v) => update({ x: v })}
            min={-0.5}
            max={1.5}
            step={0.005}
            precision={3}
            defaultValue={currentPos.x}
            followLabel="不变"
          />
        </Row>
        <Row label="坐标 Y">
          <OptionalNumber
            value={block.y}
            onChange={(v) => update({ y: v })}
            min={-0.5}
            max={1.5}
            step={0.005}
            precision={3}
            defaultValue={currentPos.y}
            followLabel="不变"
          />
        </Row>
        <div className="inspector-quickrow">
          <span className="inspector-quick-label">快速移动</span>
          <Btn size="sm" onClick={() => quickMove('left')} title="把 X 设为该距离最左侧的位置">
            ↔ 移到左侧
          </Btn>
          <Btn size="sm" onClick={() => quickMove('center')} title="把 X 设为该距离中间位置">
            ↔ 移到中间
          </Btn>
          <Btn size="sm" onClick={() => quickMove('right')} title="把 X 设为该距离最右侧的位置">
            ↔ 移到右侧
          </Btn>
        </div>
        <Hint>快捷按钮只写入 X 坐标，不改变缩放与高度；也可以直接在预览画面上拖动立绘。</Hint>
      </Section>

      <Section title="外观（留空 = 保持不变）" icon="user">
        <Row label="缩放">
          <OptionalNumber
            value={block.scale}
            onChange={(v) => update({ scale: v })}
            min={0.1}
            max={5}
            step={0.01}
            precision={2}
            defaultValue={1}
            followLabel="不变"
          />
        </Row>
        <Row label="不透明度">
          <OptionalNumber
            value={block.opacity}
            onChange={(v) => update({ opacity: v })}
            min={0}
            max={1}
            step={0.01}
            precision={2}
            defaultValue={1}
            followLabel="不变"
          />
        </Row>
        <Row label="水平翻转">
          <OptionalBool value={block.flip} onChange={(v) => update({ flip: v })} labels={['保持', '正常', '翻转']} />
        </Row>
        <Row label="层级">
          <OptionalNumber
            value={block.layer}
            onChange={(v) => update({ layer: v == null ? undefined : Math.round(v) })}
            min={-20}
            max={20}
            step={1}
            precision={0}
            defaultValue={0}
            followLabel="不变"
          />
        </Row>
      </Section>

      <Section title="过渡" icon="move">
        <Row label="缓动">
          <Select<UpdateCharacterBlock['easing']>
            value={block.easing}
            options={EASING_OPTIONS}
            onChange={(v) => update({ easing: v })}
          />
        </Row>
        <Hint>只有填了值的属性会变化，其余保持；「在预览画面上拖动立绘」可直接得到 X / Y。</Hint>
      </Section>
    </>
  );
}

export function RemoveCharacterFields({
  block,
  update,
  project,
}: {
  block: RemoveCharacterBlock;
  update: Update<RemoveCharacterBlock>;
  project: Project;
}) {
  const character = project.characters.find((c) => c.id === block.characterId);
  return (
    <Section title="退场" icon="user">
      <Row label="角色">
        <CharacterSelect
          characters={project.characters}
          value={block.characterId}
          onChange={(id) => update({ characterId: id })}
          placeholder="（选择角色）"
        />
      </Row>
      {character ? <div className="inspector-sub-line">退场角色：{character.name}</div> : null}
      <Row label="退场动画">
        <Select<RemoveCharacterBlock['exit']>
          value={block.exit}
          options={EXIT_OPTIONS}
          onChange={(v) => update({ exit: v })}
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
    </Section>
  );
}
