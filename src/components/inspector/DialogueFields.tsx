/**
 * 文本类 Block：对白 / 旁白 / 段落 / 注释 / 关闭对话框
 */

import type { CommentBlock, DialogueBlock, NarrationBlock, ParagraphBlock, Project } from '../../types/project';
import { findStyle } from '../../store/useProject';
import { TextInput, Toggle } from '../ui';
import {
  AudioAssetSelect,
  CharacterSelect,
  Hint,
  HoldModeField,
  OptionalNumber,
  Row,
  Section,
  SpriteThumbs,
  StyleSelect,
} from './fields';

type Update<T> = (patch: Partial<T>) => void;

export function DialogueFields({
  block,
  update,
  project,
}: {
  block: DialogueBlock;
  update: Update<DialogueBlock>;
  project: Project;
}) {
  const character = project.characters.find((c) => c.id === block.characterId);
  const style = findStyle(project, block.styleId);
  return (
    <>
      <Section title="角色与表情" icon="user">
        <Row label="角色">
          <CharacterSelect
            characters={project.characters}
            value={block.characterId}
            onChange={(id) => update({ characterId: id, spriteId: undefined })}
            placeholder="（无角色）"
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
        <Row label="隐藏立绘">
          <Toggle value={!!block.hidePortrait} onChange={(v) => update({ hidePortrait: v })} label="只显示对话框与名牌" />
        </Row>
      </Section>

      <Section title="台词" icon="text">
        <TextInput multiline rows={5} value={block.text} onChange={(v) => update({ text: v })} placeholder="输入角色台词…" />
        <Row label="配音" hint="素材库音频">
          <AudioAssetSelect
            project={project}
            value={block.voiceAssetId}
            onChange={(id) => update({ voiceAssetId: id })}
            placeholder="（无配音）"
          />
        </Row>
      </Section>

      <Section title="对话表现" icon="settings">
        <Row label="对话框样式">
          <StyleSelect project={project} value={block.styleId} onChange={(id) => update({ styleId: id })} />
        </Row>
        <Row label="打字速度" hint="字/秒">
          <OptionalNumber
            value={block.textSpeed}
            onChange={(v) => update({ textSpeed: v })}
            min={2}
            max={120}
            step={1}
            precision={0}
            defaultValue={style.textSpeed}
            followLabel="跟随样式"
          />
        </Row>
        <HoldModeField block={block} update={update} />
      </Section>
    </>
  );
}

export function NarrationFields({
  block,
  update,
  project,
}: {
  block: NarrationBlock;
  update: Update<NarrationBlock>;
  project: Project;
}) {
  const style = findStyle(project, block.styleId);
  return (
    <>
      <Section title="正文" icon="book">
        <TextInput multiline rows={5} value={block.text} onChange={(v) => update({ text: v })} placeholder="输入旁白…" />
        <Row label="配音" hint="素材库音频">
          <AudioAssetSelect
            project={project}
            value={block.voiceAssetId}
            onChange={(id) => update({ voiceAssetId: id })}
            placeholder="（无配音）"
          />
        </Row>
      </Section>
      <Section title="旁白表现" icon="settings">
        <Row label="对话框样式">
          <StyleSelect project={project} value={block.styleId} onChange={(id) => update({ styleId: id })} />
        </Row>
        <Row label="打字速度" hint="字/秒">
          <OptionalNumber
            value={block.textSpeed}
            onChange={(v) => update({ textSpeed: v })}
            min={2}
            max={120}
            step={1}
            precision={0}
            defaultValue={style.textSpeed}
            followLabel="跟随默认"
          />
        </Row>
        <HoldModeField block={block} update={update} />
      </Section>
    </>
  );
}

export function ParagraphFields({
  block,
  update,
  project,
}: {
  block: ParagraphBlock;
  update: Update<ParagraphBlock>;
  project: Project;
}) {
  return (
    <>
      <Section title="段落正文" icon="file">
        <TextInput
          multiline
          rows={10}
          value={block.text}
          onChange={(v) => update({ text: v })}
          placeholder="整屏长文叙事，段落期间会暂时隐藏对话框…"
        />
      </Section>
      <Section title="展示" icon="settings">
        <Row label="段落样式">
          <StyleSelect project={project} value={block.styleId} onChange={(id) => update({ styleId: id })} />
        </Row>
        <HoldModeField block={block} update={update} />
        <Hint>段落显示为整屏居中文字，适合章节开场与长段心理描写。</Hint>
      </Section>
    </>
  );
}

export function CommentFields({
  block,
  update,
}: {
  block: CommentBlock;
  update: Update<CommentBlock>;
}) {
  return (
    <Section title="注释" icon="info">
      <TextInput
        multiline
        rows={6}
        value={block.text}
        onChange={(v) => update({ text: v })}
        placeholder="写给自己或协作者的备忘，不会出现在画面里…"
      />
      <Hint>注释不参与预览与导出渲染，只显示在剧本列表与时间轴上。</Hint>
    </Section>
  );
}

export function CloseDialogueFields() {
  return (
    <Section title="关闭对话框" icon="minus">
      <Hint>在指定时间收起对话框，立绘与背景保持不变。适合对白后的留白，或下一段演出前清屏。</Hint>
    </Section>
  );
}
