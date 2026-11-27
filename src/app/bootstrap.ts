import { useStore } from '../store/useProject';
import { loadProjectJson, loadAssetBlob, saveAssetBlob } from '../utils/persist';
import { prepareAudio } from '../engine/audio';
import { importAssetFiles } from './assetImport';
import { buildDemoProject } from '../data/demo';

type DemoProject = ReturnType<typeof buildDemoProject>;

/** 启动诊断状态（出错时显示在标题与横幅上，方便排查） */
export const bootState: { step: string; error?: string } = { step: 'init' };

export async function bootstrapProject(): Promise<void> {
  const store = useStore.getState();
  try {
    bootState.step = 'read';
    let project: DemoProject | null = null;
    try {
      const json = await loadProjectJson();
      if (json) {
        const parsed = JSON.parse(json);
        if (parsed && Array.isArray(parsed.blocks)) project = parsed;
      }
    } catch {
      project = null;
    }

    if (!project) {
      bootState.step = 'demo';
      const demo = buildDemoProject();
      bootState.step = 'replace';
      store.replaceProject(demo, { resetHistory: true });
      // 打开示例工程时停在第 1 场第一句，避免首帧是黑场
      const firstLine = demo.blocks.find((b) => b.type === 'dialogue');
      store.setPlayhead(firstLine ? firstLine.start + 0.15 : 1.2);
      bootState.step = 'persist';
      await persistDemoAssets(demo);
      bootState.step = 'audio';
      void prepareAudio(demo).catch(() => undefined);
      store.toast('已载入示例工程，按空格播放试试', 'ok');
    } else {
      bootState.step = 'restore';
      const restored: DemoProject = { ...project };
      const assets = await Promise.all(
        project.assets.map(async (a) => {
          if (a.url) return a;
          try {
            const blob = await loadAssetBlob(a.id);
            return blob ? { ...a, url: URL.createObjectURL(blob) } : a;
          } catch {
            return a;
          }
        }),
      );
      restored.assets = assets;
      store.replaceProject(restored, { resetHistory: true });
      void prepareAudio(restored).catch(() => undefined);
    }
    bootState.step = 'ready';
    if (typeof document !== 'undefined') document.title = `GalMovie — ${useStore.getState().project.name}`;
  } catch (e) {
    bootState.error = e instanceof Error ? `${e.message}\n${e.stack}` : String(e);
    console.error('[GalMovie] bootstrap failed', e);
    if (typeof document !== 'undefined') {
      document.title = 'BOOT ERROR: ' + bootState.error.split('\n')[0];
      const el = document.createElement('div');
      el.style.cssText =
        'position:fixed;left:0;right:0;bottom:0;z-index:9999;background:#2a1215;color:#ffb4ba;padding:8px 12px;font:12px monospace;white-space:pre-wrap;max-height:40vh;overflow:auto';
      el.textContent = '启动失败：' + bootState.error;
      document.body.appendChild(el);
    }
  }

  installFileDrop();
}

async function persistDemoAssets(project: DemoProject): Promise<void> {
  for (const a of project.assets) {
    if (!a.url) continue;
    try {
      const blob = await (await fetch(a.url)).blob();
      await saveAssetBlob(a.id, blob);
    } catch {
      /* ignore */
    }
  }
}

let dropInstalled = false;
function installFileDrop(): void {
  if (dropInstalled) return;
  dropInstalled = true;
  let depth = 0;
  window.addEventListener('dragenter', (e) => {
    if (!e.dataTransfer?.types.includes('Files')) return;
    depth++;
    document.body.style.outline = '2px dashed rgba(124,156,255,0.6)';
    document.body.style.outlineOffset = '-6px';
  });
  window.addEventListener('dragleave', () => {
    depth = Math.max(0, depth - 1);
    if (depth === 0) {
      document.body.style.outline = '';
      document.body.style.outlineOffset = '';
    }
  });
  window.addEventListener('dragover', (e) => {
    if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
  });
  window.addEventListener('drop', (e) => {
    if (!e.dataTransfer?.files?.length) return;
    e.preventDefault();
    depth = 0;
    document.body.style.outline = '';
    document.body.style.outlineOffset = '';
    void importAssetFiles(e.dataTransfer.files);
  });
}
