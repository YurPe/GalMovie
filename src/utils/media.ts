/** 媒体工具：读取图片尺寸、音频时长/波形、视频尺寸 */

export function readImageSize(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error('图片读取失败'));
    img.src = url;
  });
}

export function readVideoMeta(url: string): Promise<{ width: number; height: number; duration: number }> {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () => resolve({ width: v.videoWidth, height: v.videoHeight, duration: v.duration });
    v.onerror = () => reject(new Error('视频读取失败'));
    v.src = url;
  });
}

let audioCtx: AudioContext | null = null;
export function getSharedAudioContext(): AudioContext {
  if (!audioCtx) audioCtx = new AudioContext();
  return audioCtx;
}

/** 解码音频，返回时长与波形峰值 */
export async function readAudioMeta(
  url: string,
  buckets = 600,
): Promise<{ duration: number; peaks: number[] }> {
  const res = await fetch(url);
  const buf = await res.arrayBuffer();
  const ctx = getSharedAudioContext();
  const audio = await ctx.decodeAudioData(buf.slice(0));
  const ch = audio.getChannelData(0);
  const per = Math.max(1, Math.floor(ch.length / buckets));
  const peaks: number[] = [];
  let max = 0.0001;
  for (let i = 0; i < buckets; i++) {
    let peak = 0;
    const startI = i * per;
    const endI = Math.min(ch.length, startI + per);
    for (let j = startI; j < endI; j += 4) {
      const v = Math.abs(ch[j]);
      if (v > peak) peak = v;
    }
    peaks.push(peak);
    if (peak > max) max = peak;
  }
  const norm = peaks.map((p) => Math.min(1, p / max));
  return { duration: audio.duration, peaks: norm };
}

export function fmtBytes(n = 0): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

export function baseName(name: string): string {
  return name.replace(/\.[^.]+$/, '');
}
