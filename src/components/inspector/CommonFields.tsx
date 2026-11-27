/**
 * 通用区（备注 / 流程信息）与流程类 Block（等待）
 */

import type { Block, WaitBlock } from '../../types/project';
import { isPersistent } from '../../types/blockMeta';
import { NumberInput, TextInput } from '../ui';
import { Hint, Row, Section } from './fields';

export function NoteFields({
  block,
  update,
  batchCount,
}: {
  block: Block;
  update: (patch: Partial<Block>) => void;
  batchCount?: number;
}) {
  return (
    <Section title="通用" icon="settings">
      <Row label="备注">
        <TextInput
          multiline
          rows={2}
          value={block.note ?? ''}
          onChange={(v) => update({ note: v || undefined })}
          placeholder={batchCount ? `同时写入 ${batchCount} 条指令的备注…` : '作者备忘，不会出现在画面里…'}
        />
      </Row>
      <div className="inspector-meta">
        <span>结束</span>
        <b className="mono">{isPersistent(block) ? '持续' : `${(block.start + Math.max(0, block.dur)).toFixed(2)}s`}</b>
        <span className="spacer" />
        <span className={'badge' + (block.enabled ? ' green' : '')}>{block.enabled ? '已启用' : '已禁用'}</span>
        {block.durLocked ? <span className="badge amber">时长已锁定</span> : null}
      </div>
    </Section>
  );
}

export function WaitFields({ block, update }: { block: WaitBlock; update: (patch: Partial<WaitBlock>) => void }) {
  return (
    <Section title="等待" icon="clock">
      <Row label="等待时长">
        <NumberInput
          value={block.dur}
          onChange={(v) => update({ dur: v })}
          min={0}
          max={120}
          step={0.1}
          precision={2}
          suffix="秒"
          drag
          style={{ width: 112 }}
        />
      </Row>
      <Hint>等待期间画面保持当前状态，剧本顺序继续推进。</Hint>
    </Section>
  );
}
