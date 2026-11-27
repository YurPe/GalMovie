/**
 * 幕布 Block：合上 / 打开 / 合上再打开
 */

import type { CurtainBlock } from '../../types/project';
import { ColorInput, NumberInput, Segmented } from '../ui';
import { Hint, Row, Section } from './fields';
import { CURTAIN_ACTION_OPTIONS } from './options';

type Update = (patch: Partial<CurtainBlock>) => void;

export function CurtainFields({ block, update }: { block: CurtainBlock; update: Update }) {
  /** 让 block.dur 与动作对应的总时长保持一致（时间轴长度） */
  const syncDur = (patch: Partial<CurtainBlock>) => {
    const action = patch.action ?? block.action;
    const closeDur = patch.closeDur ?? block.closeDur;
    const openDur = patch.openDur ?? block.openDur;
    const dur = action === 'close' ? closeDur : action === 'open' ? openDur : closeDur + openDur;
    update({ ...patch, dur: Math.max(0, dur), durLocked: false });
  };
  const total = block.action === 'close' ? block.closeDur : block.action === 'open' ? block.openDur : block.closeDur + block.openDur;

  return (
    <>
      <Section title="幕布" icon="layers">
        <Row label="动作">
          <Segmented
            value={block.action}
            options={CURTAIN_ACTION_OPTIONS}
            onChange={(v) => syncDur({ action: v })}
          />
        </Row>
        <Row label="颜色">
          <ColorInput value={block.color} onChange={(v) => update({ color: v })} />
        </Row>
        {block.action !== 'open' ? (
          <Row label="合上时长">
            <NumberInput
              value={block.closeDur}
              onChange={(v) => syncDur({ closeDur: v })}
              min={0}
              max={30}
              step={0.05}
              precision={2}
              suffix="秒"
              drag
              style={{ width: 106 }}
            />
          </Row>
        ) : null}
        {block.action !== 'close' ? (
          <Row label="打开时长">
            <NumberInput
              value={block.openDur}
              onChange={(v) => syncDur({ openDur: v })}
              min={0}
              max={30}
              step={0.05}
              precision={2}
              suffix="秒"
              drag
              style={{ width: 106 }}
            />
          </Row>
        ) : null}
        <div className="inspector-meta">
          <span>总时长</span>
          <b className="mono">{total.toFixed(2)}s</b>
          <span className="spacer" />
          <span className="badge">自动写入指令时长</span>
        </div>
        <Hint>「合上再打开」会连续执行两段动画，总时长 = 合上时长 + 打开时长。</Hint>
      </Section>
    </>
  );
}
