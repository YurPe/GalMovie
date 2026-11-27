import type { Asset, AssetKind } from '../types/project';
import { uid } from '../types/defaults';
import { useStore } from '../store/useProject';
import { readAudioMeta, readImageSize, readVideoMeta } from '../utils/media';

function kindOf(file: File): AssetKind | null {
  const mime = file.type;
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime.startsWith('video/')) return 'video';
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'svg', 'bmp'].includes(ext)) return 'image';
  if (['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'opus'].includes(ext)) return 'audio';
  if (['mp4', 'webm', 'mov', 'mkv', 'm4v'].includes(ext)) return 'video';
  return null;
}

/**
 * 导入本地文件为素材：解码时长/尺寸、生成波形、写入 IndexedDB 并加入工程
 */
export async function importAssetFiles(files: File[] | FileList, opts?: { folder?: string }): Promise<Asset[]> {
  const list = [...files];
  const store = useStore.getState();
  const created: Asset[] = [];
  for (const file of list) {
    const kind = kindOf(file);
    if (!kind) {
      store.toast(`跳过不支持的文件：${file.name}`, 'warn');
      continue;
    }
    const id = uid('asset');
    const url = URL.createObjectURL(file);
    const asset: Asset = {
      id,
      name: file.name,
      kind,
      mime: file.type || kind,
      url,
      size: file.size,
      addedAt: Date.now(),
    };
    try {
      if (kind === 'image') {
        const size = await readImageSize(url);
        asset.width = size.width;
        asset.height = size.height;
      } else if (kind === 'audio') {
        const meta = await readAudioMeta(url);
        asset.duration = meta.duration;
        asset.peaks = meta.peaks;
      } else {
        const meta = await readVideoMeta(url);
        asset.width = meta.width;
        asset.height = meta.height;
        asset.duration = meta.duration;
      }
    } catch {
      store.toast(`无法解析：${file.name}`, 'warn');
    }
    store.addAsset(asset, file);
    created.push(asset);
  }
  if (created.length) {
    store.toast(`已导入 ${created.length} 个素材`, 'ok');
  }
  return created;
}

/** 从 dataURL 导入（示例工程用） */
export async function importAssetFromDataUrl(
  name: string,
  kind: AssetKind,
  dataUrl: string,
  extra?: Partial<Asset>,
): Promise<Asset> {
  const blob = await (await fetch(dataUrl)).blob();
  const id = uid('asset');
  const url = URL.createObjectURL(blob);
  const asset: Asset = {
    id,
    name,
    kind,
    mime: blob.type || kind,
    url,
    size: blob.size,
    addedAt: Date.now(),
    ...extra,
  };
  if (kind === 'image') {
    try {
      const s = await readImageSize(url);
      asset.width = s.width;
      asset.height = s.height;
    } catch {
      /* ignore */
    }
  }
  useStore.getState().addAsset(asset, blob);
  return asset;
}

/** 打开文件选择框 */
export function pickFiles(accept: string, multiple = true): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    input.onchange = () => resolve(input.files ? [...input.files] : []);
    input.click();
  });
}
