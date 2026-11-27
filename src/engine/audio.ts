/**
 * 音频引擎：把时间轴上的声音指令映射到 Web Audio 图
 *
 * - 播放：从某个工程时间开始，为每一条会响的声音排程（含未来开始的）
 * - 暂停/跳转：全部停止，重新排程
 * - 导出：接管 master 输出到 MediaStreamDestination
 */

import type { Project, SoundBlock } from '../types/project';
import { findAsset } from '../store/useProject';

type Entry = { src: AudioBufferSourceNode; gain: GainNode; blockId: string };

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let captureDest: MediaStreamAudioDestinationNode | null = null;
let buffers = new Map<string, AudioBuffer>();
let loading = new Map<string, Promise<AudioBuffer | null>>();
let entries: Entry[] = [];
let anchorCtx = 0;
let anchorProject = 0;
let running = false;
let currentVolume = 0.9;

function ensureGraph(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' });
    master = ctx.createGain();
    master.gain.value = currentVolume;
    master.connect(ctx.destination);
  }
  return ctx;
}

export function audioContext(): AudioContext | null {
  return ctx;
}

export function masterNode(): GainNode | null {
  return master;
}

/** 需要用户手势后调用一次 */
export async function unlockAudio(): Promise<void> {
  const c = ensureGraph();
  if (c.state === 'suspended') {
    try {
      await c.resume();
    } catch {
      /* ignore */
    }
  }
}

async function loadBuffer(project: Project, assetId: string): Promise<AudioBuffer | null> {
  if (buffers.has(assetId)) return buffers.get(assetId)!;
  const pending = loading.get(assetId);
  if (pending) return pending;
  const asset = findAsset(project, assetId);
  const url = asset?.url;
  if (!url) return null;
  const p = (async () => {
    try {
      const c = ensureGraph();
      const res = await fetch(url);
      const arr = await res.arrayBuffer();
      const buf = await c.decodeAudioData(arr);
      buffers.set(assetId, buf);
      return buf;
    } catch {
      return null;
    } finally {
      loading.delete(assetId);
    }
  })();
  loading.set(assetId, p);
  return p;
}

/** 预解码工程里所有音频（用于播放前准备） */
export async function prepareAudio(project: Project): Promise<void> {
  const ids = [...new Set(project.assets.filter((a) => a.kind === 'audio' && a.url).map((a) => a.id))];
  await Promise.all(ids.map((id) => loadBuffer(project, id)));
}

function stopEntries(): void {
  for (const e of entries) {
    try {
      e.src.stop();
    } catch {
      /* not started */
    }
    try {
      e.gain.disconnect();
    } catch {
      /* ignore */
    }
  }
  entries = [];
}

/** 某条声音的有效结束时间（工程秒）；Infinity 表示一直持续 */
export function soundEndTime(project: Project, sb: SoundBlock): number {
  if (sb.dur > 0) return sb.start + sb.dur;
  let end = Infinity;
  for (const b of project.blocks) {
    if (!b.enabled || b.type !== 'stopSound') continue;
    if (b.start < sb.start) continue;
    if (b.target === 'all' || b.target === sb.id || b.target === sb.soundKind) {
      end = Math.min(end, b.start + b.dur);
    }
  }
  return end;
}

function schedule(project: Project, fromTime: number): void {
  const c = ensureGraph();
  const now = c.currentTime + 0.04;
  anchorCtx = now;
  anchorProject = fromTime;

  const sounds = project.blocks.filter((b): b is SoundBlock => b.enabled && b.type === 'sound' && !!b.assetId);
  for (const sb of sounds) {
    const buf = buffers.get(sb.assetId);
    if (!buf) continue;
    const end = soundEndTime(project, sb);
    if (fromTime >= end) continue;
    const playFromProject = Math.max(fromTime, sb.start);
    if (playFromProject >= end) continue;
    const when = now + (playFromProject - fromTime);
    let offset = playFromProject - sb.start + sb.startOffset;
    if (offset > buf.duration) {
      if (!sb.loop) continue;
      offset = offset % buf.duration;
    }
    const src = c.createBufferSource();
    src.buffer = buf;
    src.loop = sb.loop;
    const g = c.createGain();
    src.connect(g);
    g.connect(master!);

    // 音量：基础音量 + 淡入淡出
    const base = sb.volume;
    const fadeIn = Math.max(0, sb.fadeIn);
    const fadeOut = Math.max(0, sb.fadeOut);
    const startGain = fadeIn > 0 ? Math.max(0.0001, (playFromProject - sb.start) / fadeIn) * base : base;
    g.gain.setValueAtTime(Math.max(0, Math.min(base, startGain)), when);
    if (fadeIn > 0 && playFromProject - sb.start < fadeIn) {
      g.gain.linearRampToValueAtTime(base, when + (fadeIn - (playFromProject - sb.start)));
    }
    if (isFinite(end)) {
      const endWhen = now + (end - fromTime);
      if (fadeOut > 0 && end - playFromProject > fadeOut) {
        g.gain.setValueAtTime(base, endWhen - fadeOut);
      }
      g.gain.linearRampToValueAtTime(0.0001, Math.max(when + 0.01, endWhen));
      try {
        src.start(when, offset);
        src.stop(endWhen + 0.02);
      } catch {
        /* ignore */
      }
    } else {
      try {
        src.start(when, offset);
      } catch {
        /* ignore */
      }
    }
    entries.push({ src, gain: g, blockId: sb.id });
  }
}

export const audio = {
  get running() {
    return running;
  },
  /** 工程时间锚点（用于音画同步）。未播放时返回 null */
  projectTime(): number | null {
    if (!running || !ctx) return null;
    return anchorProject + (ctx.currentTime - anchorCtx);
  },
  async play(project: Project, time: number): Promise<void> {
    await unlockAudio();
    await prepareAudio(project);
    stopEntries();
    schedule(project, time);
    running = true;
  },
  pause(): void {
    stopEntries();
    running = false;
  },
  /** 跳转：若正在播放则重新排程 */
  async seek(project: Project, time: number): Promise<void> {
    if (!running) return;
    stopEntries();
    await prepareAudio(project);
    schedule(project, time);
  },
  /** 每帧调用：检测是否需要校时 */
  async sync(project: Project, time: number, playing: boolean): Promise<void> {
    if (!playing) {
      if (running) audio.pause();
      return;
    }
    if (!running) {
      await audio.play(project, time);
      return;
    }
    const t = audio.projectTime();
    if (t != null && Math.abs(t - time) > 0.25) {
      await audio.seek(project, time);
    }
  },
  setVolume(v: number): void {
    currentVolume = v;
    if (master && ctx) master.gain.setTargetAtTime(v, ctx.currentTime, 0.02);
  },
  getVolume(): number {
    return currentVolume;
  },
  /** 导出用：把 master 输出接到 MediaStreamDestination */
  attachCapture(): MediaStreamAudioDestinationNode | null {
    if (!ctx || !master) return null;
    if (!captureDest) {
      captureDest = ctx.createMediaStreamDestination();
      master.connect(captureDest);
    }
    return captureDest;
  },
  detachCapture(): void {
    if (captureDest && master) {
      try {
        master.disconnect(captureDest);
      } catch {
        /* ignore */
      }
      captureDest = null;
    }
  },
  invalidateBuffers(): void {
    buffers = new Map();
    loading = new Map();
  },
  stopAll(): void {
    stopEntries();
    running = false;
  },
};

/** 解码一段音频并返回时长+峰值（素材导入用） */
export async function decodeAudioMeta(project: Project, assetId: string): Promise<{ duration: number; peaks: number[] } | null> {
  const buf = await loadBuffer(project, assetId);
  if (!buf) return null;
  const ch = buf.getChannelData(0);
  const buckets = 800;
  const per = Math.max(1, Math.floor(ch.length / buckets));
  const peaks: number[] = [];
  let max = 0.0001;
  for (let i = 0; i < buckets; i++) {
    let peak = 0;
    for (let j = i * per; j < Math.min(ch.length, (i + 1) * per); j += 3) {
      const v = Math.abs(ch[j]);
      if (v > peak) peak = v;
    }
    peaks.push(peak);
    if (peak > max) max = peak;
  }
  return { duration: buf.duration, peaks: peaks.map((p) => p / max) };
}
