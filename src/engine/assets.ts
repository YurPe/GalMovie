/** 素材缓存：图片 / 视频元素，避免每帧重建 */

const imageCache = new Map<string, { img: HTMLImageElement; loaded: boolean }>();
const videoCache = new Map<string, HTMLVideoElement>();
const failed = new Set<string>();

/** 图片解码完成后通知订阅者（预览需要重绘一次，否则首帧会缺图） */
const loadListeners = new Set<() => void>();

export function onAssetLoaded(cb: () => void): () => void {
  loadListeners.add(cb);
  return () => loadListeners.delete(cb);
}

function notifyLoaded(): void {
  for (const cb of loadListeners) {
    try {
      cb();
    } catch {
      /* ignore */
    }
  }
}

export function getImage(url?: string): HTMLImageElement | null {
  if (!url || failed.has(url)) return null;
  const hit = imageCache.get(url);
  if (hit) return hit.loaded ? hit.img : null;
  const img = new Image();
  img.decoding = 'async';
  const rec = { img, loaded: false };
  imageCache.set(url, rec);
  img.onload = () => {
    rec.loaded = true;
    notifyLoaded();
  };
  img.onerror = () => {
    failed.add(url);
    imageCache.delete(url);
  };
  img.src = url;
  return null;
}

export function isImageReady(url?: string): boolean {
  if (!url) return false;
  const rec = imageCache.get(url);
  return !!rec?.loaded;
}

export function preloadImages(urls: (string | undefined)[]): Promise<void> {
  const uniq = [...new Set(urls.filter(Boolean) as string[])];
  return Promise.all(
    uniq.map(
      (url) =>
        new Promise<void>((resolve) => {
          if (imageCache.get(url)?.loaded) return resolve();
          getImage(url);
          const rec = imageCache.get(url);
          if (!rec) return resolve();
          if (rec.loaded) return resolve();
          rec.img.addEventListener('load', () => resolve(), { once: true });
          rec.img.addEventListener('error', () => resolve(), { once: true });
          setTimeout(resolve, 6000);
        }),
    ),
  ).then(() => undefined);
}

export function getVideo(url?: string): HTMLVideoElement | null {
  if (!url) return null;
  let v = videoCache.get(url);
  if (!v) {
    v = document.createElement('video');
    v.src = url;
    v.crossOrigin = 'anonymous';
    v.playsInline = true;
    v.preload = 'auto';
    v.muted = true;
    videoCache.set(url, v);
  }
  return v;
}

/** 让视频 seek 到指定本地时间（用于暂停预览/拖拽） */
export function seekVideo(url: string, localTime: number): void {
  const v = getVideo(url);
  if (!v) return;
  const t = Math.max(0, localTime);
  if (Math.abs(v.currentTime - t) > 0.15) {
    try {
      v.currentTime = t;
    } catch {
      /* ignore */
    }
  }
}

export function clearAssetCache(): void {
  imageCache.clear();
  videoCache.clear();
  failed.clear();
}
