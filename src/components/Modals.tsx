import React from 'react';
import { useStore } from '../store/useProject';
import { CinemaPreview } from './StagePreview';
import { CharacterManager } from './panels/CharacterManager';
import { AssetManager } from './panels/AssetManager';
import { SceneManager } from './panels/SceneManager';
import { ExportModal } from './panels/ExportModal';
import { SettingsModal } from './panels/SettingsModal';
import { ShortcutsModal } from './panels/ShortcutsModal';
import { Modal, Icon, Btn } from './ui';

export function Modals({ cinema, onCinema }: { cinema: boolean; onCinema: (v: boolean) => void }) {
  const modal = useStore((s) => s.ui.modal);
  const setUI = useStore((s) => s.setUI);
  const close = () => setUI({ modal: null });

  return (
    <>
      {cinema && <CinemaPreview onClose={() => onCinema(false)} />}
      {modal === 'characters' && <CharacterManager onClose={close} />}
      {modal === 'assets' && <AssetManager onClose={close} />}
      {modal === 'scenes' && <SceneManager onClose={close} />}
      {modal === 'export' && <ExportModal onClose={close} />}
      {modal === 'settings' && <SettingsModal onClose={close} />}
      {modal === 'shortcuts' && <ShortcutsModal onClose={close} />}
      {modal === 'about' && <AboutModal onClose={close} />}
      {modal === 'help' && <AboutModal onClose={close} />}
    </>
  );
}

function AboutModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal
      title="关于 GalMovie"
      onClose={onClose}
      width={560}
      footer={
        <>
          <Btn onClick={() => window.open('https://docs.avg-engine.com/', '_blank')}>
            <Icon name="external" size={13} /> LetsGal Studio 手册
          </Btn>
          <Btn variant="primary" onClick={onClose}>
            知道了
          </Btn>
        </>
      }
    >
      <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
        <div
          style={{
            width: 56,
            height: 56,
            borderRadius: 14,
            background: 'linear-gradient(135deg,#7c9cff,#e78ed4)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 26,
            fontWeight: 800,
            color: '#080a0f',
            flexShrink: 0,
          }}
        >
          G
        </div>
        <div style={{ fontSize: 12.5, lineHeight: 1.9, color: 'var(--text-2)' }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)', marginBottom: 4 }}>GalMovie v0.1</div>
          <div>GalGame 风格的视频制作工具。</div>
          <div>
            编辑器范式参考 <b>LetsGal Studio</b>（剧本 Block + 实时预览 + 属性检查器 + 演出时间轴），
            但目标是产出视频而不是游戏：增加多轨时间轴、音频加载与波形、角色立绘一键切换、以及画布实时录制导出。
          </div>
          <div style={{ marginTop: 8, color: 'var(--text-3)' }}>
            技术栈：React · TypeScript · Canvas 2D · Web Audio · MediaRecorder
          </div>
        </div>
      </div>
    </Modal>
  );
}
