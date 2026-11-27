/**
 * 对话框样式编辑器：新建 / 删除 / 设为默认 + 全字段编辑
 */

import { useState } from 'react';
import type { DialogueStyle, Project } from '../../types/project';
import { uid } from '../../types/defaults';
import { useStore } from '../../store/useProject';
import { Btn, ColorInput, Icon, NumberInput, Select, TextInput, Toggle } from '../ui';
import { Hint, NumSlider, Row, Section } from './fields';
import { FONT_OPTIONS } from './options';

export function StyleFields({ project }: { project: Project }) {
  const setStyle = useStore((s) => s.setStyle);
  const addStyle = useStore((s) => s.addStyle);
  const removeStyle = useStore((s) => s.removeStyle);
  const setDefaultStyle = useStore((s) => s.setDefaultStyle);
  const [editingId, setEditingId] = useState<string>('');

  const styles = project.dialogueStyles;
  const fallback = styles.find((s) => s.id === project.defaultStyleId) ?? styles[0];
  const style = styles.find((s) => s.id === editingId) ?? fallback;

  const createStyle = () => {
    const base: DialogueStyle | undefined = style;
    if (!base) return;
    const next: DialogueStyle = { ...base, id: uid('style'), name: `样式 ${styles.length + 1}` };
    addStyle(next);
    setEditingId(next.id);
  };

  const handleRemove = (id: string) => {
    removeStyle(id);
    if (editingId === id) setEditingId('');
  };

  return (
    <>
      <Section title="对话框样式" icon="palette" right={<span className="inspector-dim">{styles.length} 个</span>}>
        <div className="style-list">
          {styles.map((s) => (
            <div
              key={s.id}
              className={'style-item' + (style && s.id === style.id ? ' on' : '')}
              onClick={() => setEditingId(s.id)}
              role="button"
              tabIndex={0}
            >
              <span
                className="style-swatch"
                style={{ background: s.boxColor, borderColor: s.borderColor || 'transparent' }}
              />
              <span className="style-item-name">{s.name || '未命名样式'}</span>
              {s.id === project.defaultStyleId ? <span className="badge accent">默认</span> : null}
              <span className="spacer" />
              <span
                role="button"
                tabIndex={0}
                className="style-item-act"
                title="设为默认样式"
                onClick={(e) => {
                  e.stopPropagation();
                  setDefaultStyle(s.id);
                }}
              >
                <Icon name="star" size={13} />
              </span>
              <span
                role="button"
                tabIndex={0}
                className={'style-item-act' + (styles.length <= 1 ? ' disabled' : ' danger')}
                title={styles.length <= 1 ? '至少保留一个样式' : '删除样式'}
                onClick={(e) => {
                  e.stopPropagation();
                  if (styles.length > 1) handleRemove(s.id);
                }}
              >
                <Icon name="trash" size={13} />
              </span>
            </div>
          ))}
          {!styles.length ? <div className="inspector-empty">还没有对话框样式</div> : null}
        </div>
        <div className="row gap-6" style={{ marginTop: 8 }}>
          <Btn size="sm" icon="plus" onClick={createStyle} disabled={!style}>
            新建样式
          </Btn>
          <Btn
            size="sm"
            icon="star"
            disabled={!style || style.id === project.defaultStyleId}
            onClick={() => style && setDefaultStyle(style.id)}
          >
            设为默认
          </Btn>
        </div>
        <Hint>样式会作用于引用它的对白 / 旁白；未指定样式的指令跟随默认样式。</Hint>
      </Section>

      {style ? (
        <>
          <Section title="基础" icon="settings">
            <Row label="样式名">
              <TextInput value={style.name} onChange={(v) => setStyle(style.id, { name: v })} placeholder="样式名称" />
            </Row>
            <Row label="字体">
              <Select<string> value={style.fontFamily} options={FONT_OPTIONS} onChange={(v) => setStyle(style.id, { fontFamily: v })} />
            </Row>
            <Row label="字号">
              <NumberInput
                value={style.fontSize}
                onChange={(v) => setStyle(style.id, { fontSize: v })}
                min={8}
                max={80}
                step={1}
                precision={0}
                suffix="px"
                drag
                style={{ width: 106 }}
              />
            </Row>
            <Row label="名字字号">
              <NumberInput
                value={style.nameFontSize}
                onChange={(v) => setStyle(style.id, { nameFontSize: v })}
                min={8}
                max={80}
                step={1}
                precision={0}
                suffix="px"
                drag
                style={{ width: 106 }}
              />
            </Row>
            <Row label="文字颜色">
              <ColorInput value={style.textColor} onChange={(v) => setStyle(style.id, { textColor: v })} />
            </Row>
            <Row label="名字颜色">
              <ColorInput value={style.nameColor} onChange={(v) => setStyle(style.id, { nameColor: v })} />
            </Row>
            <Row label="打字速度">
              <NumberInput
                value={style.textSpeed}
                onChange={(v) => setStyle(style.id, { textSpeed: v })}
                min={2}
                max={120}
                step={1}
                precision={0}
                suffix="字/秒"
                drag
                style={{ width: 106 }}
              />
            </Row>
            <Row label="行高">
              <NumberInput
                value={style.lineHeight}
                onChange={(v) => setStyle(style.id, { lineHeight: v })}
                min={0.8}
                max={3}
                step={0.05}
                precision={2}
                drag
                style={{ width: 106 }}
              />
            </Row>
          </Section>

          <Section title="对话框" icon="layers">
            <Row label="底色">
              <ColorInput value={style.boxColor} onChange={(v) => setStyle(style.id, { boxColor: v })} />
            </Row>
            <Row label="边框颜色">
              <ColorInput value={style.borderColor} onChange={(v) => setStyle(style.id, { borderColor: v })} />
            </Row>
            <Row label="边框宽度">
              <NumberInput
                value={style.borderWidth}
                onChange={(v) => setStyle(style.id, { borderWidth: v })}
                min={0}
                max={12}
                step={0.5}
                precision={1}
                drag
                style={{ width: 106 }}
              />
            </Row>
            <Row label="圆角">
              <NumberInput
                value={style.radius}
                onChange={(v) => setStyle(style.id, { radius: v })}
                min={0}
                max={80}
                step={1}
                precision={0}
                suffix="px"
                drag
                style={{ width: 106 }}
              />
            </Row>
            <NumSlider
              label="左右边距"
              value={style.marginX}
              onChange={(v) => setStyle(style.id, { marginX: v })}
              min={0}
              max={0.3}
              step={0.005}
              precision={3}
            />
            <NumSlider
              label="底边距"
              value={style.marginBottom}
              onChange={(v) => setStyle(style.id, { marginBottom: v })}
              min={0}
              max={0.3}
              step={0.005}
              precision={3}
            />
            <NumSlider
              label="高度"
              value={style.height}
              onChange={(v) => setStyle(style.id, { height: v })}
              min={0.05}
              max={0.6}
              step={0.005}
              precision={3}
            />
            <Row label="内边距">
              <NumberInput
                value={style.padding}
                onChange={(v) => setStyle(style.id, { padding: v })}
                min={0}
                max={80}
                step={1}
                precision={0}
                suffix="px"
                drag
                style={{ width: 106 }}
              />
            </Row>
            <NumSlider
              label="不透明度"
              value={style.opacity}
              onChange={(v) => setStyle(style.id, { opacity: v })}
              min={0}
              max={1}
              step={0.01}
            />
          </Section>

          <Section title="头像与名牌" icon="user">
            <Row label="名牌">
              <Toggle value={style.showNamePlate} onChange={(v) => setStyle(style.id, { showNamePlate: v })} label="显示角色名牌" />
            </Row>
            <Row label="头像">
              <Toggle value={style.showAvatar} onChange={(v) => setStyle(style.id, { showAvatar: v })} label="显示对白头像" />
            </Row>
            <Row label="头像尺寸">
              <NumberInput
                value={style.avatarSize}
                onChange={(v) => setStyle(style.id, { avatarSize: v })}
                min={24}
                max={240}
                step={1}
                precision={0}
                suffix="px"
                drag
                style={{ width: 106 }}
              />
            </Row>
            <Hint>角色自身也可以单独指定专属对话框样式（在「角色管理」中设置）。</Hint>
          </Section>
        </>
      ) : (
        <div className="inspector-empty">还没有对话框样式</div>
      )}
    </>
  );
}
