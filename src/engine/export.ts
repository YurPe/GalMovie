/**
 * 视频导出：画布 + Web Audio 实时录制（MediaRecorder）
 *
 * 采用实时录制的原因：
 *  - 平台 WebCodecs 编码器接口不统一，MediaRecorder 在各 Chromium 内核里都能直接出 WebM
 *  - 舞台里有视频叠层、粒子等基于时间的动态效果，实时录制天然与音轨对齐
 */

import type { Project } from '../types/project';
import { findAsset } from '../store/useProject';
import { computeState, totalDuration } from './state';
import { renderFrame } from './render';
import { getImage, getVideo, preloadImages, seekVideo } from './assets';
import { audio, audioContext, masterNode, prepareAudio, unlockAudio } from './audio';

export interface ExportOptions {
  width: number;
  height: number;
  fps: number;
  bitrate: number;
  /** 导出区间（秒），默认整片 */
  start?: number;
  end?: number;
  /** 记录音频 */
  includeAudio: boolean;
  mimeType?: string;
}

export type ExportPhase = 'prepare' | 'record' | 'finalize' | 'done' | 'error' | 'cancelled';

export interface ExportProgress {
  phase: ExportPhase;
  ratio: number;
  message?: string;
}

function pickMimeType(preferred?: string): string {
  const candidates = preferred
    ? [preferred]
    : ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9', 'video/webm', 'video/mp4'];
  for (const c of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c)) return c;
  }
  return 'video/webm';
}

function collectImageUrls(project: Project): (string | undefined)[] {
  const urls: (string | undefined)[] = [];
  for (const a of project.assets) if (a.kind === 'image') urls.push(a.url);
  return urls;
}

export interface ExportHandle {
  promise: Promise<Blob>;
  cancel: () => void;
}

export function exportVideo(
  project: Project,
  opts: ExportOptions,
  onProgress: (p: ExportProgress) => void,
): ExportHandle {
  let cancelled = false;
  const cancel = () => {
    cancelled = true;
  };

  const promise = (async (): Promise<Blob> => {
    const duration = totalDuration(project);
    const start = Math.max(0, opts.start ?? 0);
    const end = Math.min(duration, opts.end ?? duration);
    if (end - start <= 0.05) throw new Error('导出区间为空，请先在时间轴上添加内容');
    const fps = Math.max(1, Math.round(opts.fps));

    onProgress({ phase: 'prepare', ratio: 0, message: '准备素材…' });
    await preloadImages(collectImageUrls(project));
    await unlockAudio();
    if (opts.includeAudio) await prepareAudio(project);

    const canvas = document.createElement('canvas');
    canvas.width = opts.width;
    canvas.height = opts.height;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('无法创建画布上下文');

    // 画面尺寸可能与工程画布不同：按拉伸比例渲染
    const renderProject: Project = {
      ...project,
      canvas: { ...project.canvas, width: opts.width, height: opts.height },
    };

    const videoStream = canvas.captureStream(fps);
    const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
    let audioDest: MediaStreamAudioDestinationNode | null = null;
    if (opts.includeAudio) {
      audioDest = audio.attachCapture();
      if (audioDest) tracks.push(...audioDest.stream.getAudioTracks());
    }
    const stream = new MediaStream(tracks);
    const mimeType = pickMimeType(opts.mimeType);
    const chunks: BlobPart[] = [];
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: opts.bitrate,
        audioBitsPerSecond: 192000,
      });
    } catch (e) {
      audio.detachCapture();
      throw new Error('当前浏览器不支持视频录制：' + (e as Error).message);
    }
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const done = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: mimeType.split(';')[0] });
        resolve(blob);
      };
      recorder.onerror = (ev) => reject((ev as unknown as { error?: Error }).error ?? new Error('录制失败'));
    });

    // 开始播放（从导出起点）
    await audio.play(project, start);
    recorder.start(500);
    onProgress({ phase: 'record', ratio: 0, message: '正在录制…' });

    let raf = 0;
    const t0 = performance.now();
    const deps = {
      image: (assetId?: string) => getImage(findAsset(project, assetId)?.url),
      video: (assetId?: string) => getVideo(findAsset(project, assetId)?.url),
    };

    // 视频叠层需要 seek 到对应本地时间
    const syncVideos = (t: number) => {
      for (const b of project.blocks) {
        if (b.type !== 'video' || !b.enabled || t < b.start) continue;
        const asset = findAsset(project, b.assetId);
        if (!asset?.url) continue;
        seekVideo(asset.url, t - b.start);
        const el = getVideo(asset.url);
        if (el && el.paused) {
          el.play().catch(() => undefined);
        }
      }
    };

    await new Promise<void>((resolve) => {
      const tick = () => {
        if (cancelled) {
          resolve();
          return;
        }
        const clock = audio.projectTime();
        const t = clock != null ? Math.max(start, clock) : start + (performance.now() - t0) / 1000;
        const local = Math.min(end, t);
        syncVideos(local);
        const state = computeState(renderProject, local);
        renderFrame(ctx, renderProject, state, deps);
        onProgress({ phase: 'record', ratio: Math.min(1, (local - start) / (end - start)), message: '正在录制…' });
        if (t >= end - 0.02) {
          resolve();
          return;
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });

    cancelAnimationFrame(raf);
    audio.pause();
    onProgress({ phase: 'finalize', ratio: 1, message: '正在封装文件…' });
    if (recorder.state !== 'inactive') recorder.stop();
    const blob = await done;
    audio.detachCapture();
    audio.setVolume(project.settings.masterVolume);
    if (cancelled) {
      onProgress({ phase: 'cancelled', ratio: 0 });
      throw new Error('已取消导出');
    }
    onProgress({ phase: 'done', ratio: 1, message: `完成，${(blob.size / 1024 / 1024).toFixed(1)} MB` });
    return blob;
  })();

  return { promise, cancel };
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 2000);
}

export function suggestedFileName(project: Project, ext: string): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
  return `${project.name || 'GalMovie'}_${stamp}.${ext}`;
}

export { audioContext, masterNode };
