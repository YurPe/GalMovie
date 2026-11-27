import React from 'react';
import { Btn, Icon, Modal } from '../ui';
import '../../styles/modals.css';

interface ShortcutRow {
  label: string;
  /** 每种写法是一组同时按下的键，多个写法表示「或」 */
  keys?: string[][];
  /** 鼠标操作说明 */
  mouse?: string;
  note?: string;
}

interface ShortcutGroup {
  title: string;
  icon: string;
  wide?: boolean;
  rows: ShortcutRow[];
}

const GROUPS: ShortcutGroup[] = [
  {
    title: '播放与预览',
    icon: 'play',
    rows: [
      { label: '播放 / 暂停', keys: [['空格']], note: '与预览、音频同步' },
      { label: '逐帧后退 / 前进', keys: [['←'], ['→']], note: '按工程帧率' },
      { label: '按秒跳转', keys: [['Shift', '← / →']] },
      { label: '回到片头', keys: [['Home']] },
      { label: '取消选择 / 关闭弹窗', keys: [['Esc']], note: '全屏预览下退出预览' },
    ],
  },
  {
    title: '剧本编辑',
    icon: 'text',
    rows: [
      { label: '插入指令', keys: [['Tab']] },
      { label: '原地编辑卡片', mouse: '双击卡片' },
      { label: '撤销', keys: [['Ctrl', 'Z']] },
      { label: '重做', keys: [['Ctrl', 'Shift', 'Z'], ['Ctrl', 'Y']] },
      { label: '删除选中 Block', keys: [['Delete']] },
      { label: '创建副本', keys: [['Ctrl', 'D']] },
    ],
  },
  {
    title: '时间轴',
    icon: 'timeline',
    rows: [
      { label: '缩放时间轴', keys: [['Ctrl', '滚轮']] },
      { label: '横向滚动', keys: [['Shift', '滚轮']] },
      { label: '临时关闭吸附', keys: [['Alt']], note: '拖动时按住' },
      { label: '移动 Block', mouse: '拖动条目' },
      { label: '调整 Block 时长', mouse: '拖动两端' },
    ],
  },
  {
    title: '文件与工程',
    icon: 'file',
    rows: [
      { label: '手动保存提示', keys: [['Ctrl', 'S']], note: '自动保存常开，此键仅提示' },
      { label: '导出视频', keys: [['Ctrl', 'E']] },
      { label: '打开设置', mouse: '点击顶栏工程名' },
    ],
  },
];

function KeyCombo({ combo }: { combo: string[] }) {
  return (
    <>
      {combo.map((key, i) => (
        <React.Fragment key={key + i}>
          {i > 0 && <span className="scm-plus">+</span>}
          <span className="kbd">{key}</span>
        </React.Fragment>
      ))}
    </>
  );
}

function ShortcutKeys({ keys }: { keys: string[][] }) {
  return (
    <span className="scm-keys">
      {keys.map((combo, i) => (
        <React.Fragment key={i}>
          {i > 0 && <span className="scm-or">或</span>}
          <KeyCombo combo={combo} />
        </React.Fragment>
      ))}
    </span>
  );
}

export function ShortcutsModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal
      title="快捷键"
      icon="keyboard"
      width={760}
      height={620}
      onClose={onClose}
      footer={
        <>
          <span className="scm-foot-hint">输入框聚焦时单键快捷键自动让位；Esc 始终关闭当前弹窗</span>
          <div className="spacer" />
          <Btn variant="primary" onClick={onClose}>
            知道了
          </Btn>
        </>
      }
    >
      <div className="scm">
        <div className="scm-intro">
          <Icon name="info" size={14} />
          <span>
            Mac 键盘上 <span className="kbd">Ctrl</span> 对应 <span className="kbd">⌘</span>；带{' '}
            <span className="kbd">← / →</span> 的快捷键需要先点击预览或时间轴，让焦点离开文本输入框。
          </span>
        </div>

        <div className="scm-groups">
          {GROUPS.map((group) => (
            <div key={group.title} className={'scm-group' + (group.wide ? ' wide' : '')}>
              <div className="scm-group-head">
                <Icon name={group.icon} size={13} />
                <span>{group.title}</span>
                <span className="spacer" />
                <span className="scm-count">{group.rows.length}</span>
              </div>
              {group.rows.map((row) => (
                <div className="scm-row" key={row.label}>
                  <span className="scm-label">
                    {row.label}
                    {row.note && <span className="scm-note">{row.note}</span>}
                  </span>
                  {row.keys ? <ShortcutKeys keys={row.keys} /> : <span className="scm-mouse">{row.mouse}</span>}
                </div>
              ))}
            </div>
          ))}
        </div>

        <div className="scm-tip">
          <Icon name="sparkles" size={13} />
          <span>按住 Alt 可临时关闭吸附；拖动面板之间的分隔条可调整布局。所有快捷键都可以在「设置 → 关于」中重新打开本页。</span>
        </div>
      </div>
    </Modal>
  );
}
