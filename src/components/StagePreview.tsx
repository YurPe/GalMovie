import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useStore, findAsset, findCharacter, sortedBlocks } from '../store/useProject';
import { computeState, totalDuration } from '../engine/state';
import { charRectForState, renderFrame } from '../engine/render';
import { getImage, getVideo, onAssetLoaded } from '../engine/assets';
import { audio } from '../engine/audio';
import { fmtTime } from '../utils/format';
import { IconBtn, Icon } from './ui';

export function StagePreview({ onCinema, cinematic }: { onCinema?: () => void; cinematic?: boolean }) {
  const project = useStore((s) => s.project);
  const playhead = useStore((s) => s.ui.playhead);
  const playing = useStore((s) => s.ui.playing);
  const showSafe = useStore((s) => s.ui.showSafeArea);
  const followSelection = useStore((s) => s.ui.followSelection);
  const selectedIds = useStore((s) => s.ui.selectedBlockIds);
  const setPlayhead = useStore((s) => s.setPlayhead);
  const setPlaying = useStore((s) => s.setPlaying);
  const setUI = useStore((s) => s.setUI);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const duration = useMemo(() => Math.max(0.1, totalDuration(project)), [project.blocks]);

  // 渲染
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const W = project.canvas.width;
    const H = project.canvas.height;
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;
    const state = computeState(project, playhead);
    renderFrame(ctx, project, state, {
      image: (assetId?: string) => getImage(findAsset(project, assetId)?.url),
      video: (assetId?: string) => getVideo(findAsset(project, assetId)?.url),
    });
  }, [project, playhead]);

  // 素材解码完成后补画一帧（首帧常常在图片加载完成之前绘制）
  const [assetTick, setAssetTick] = useState(0);
  useEffect(() => {
    return onAssetLoaded(() => setAssetTick((n) => n + 1));
  }, []);

  useEffect(() => {
    draw();
  }, [draw, assetTick]);

  // 播放循环（以音频时钟为主，保证音画同步）
  useEffect(() => {
    if (!playing) return;
    void audio.sync(project, playhead, true);
    let raf = 0;
    let last = performance.now();
    let syncAcc = 0;
    const tick = (now: number) => {
      const st = useStore.getState();
      const audioT = audio.projectTime();
      let t: number;
      if (audioT != null) t = audioT;
      else t = st.ui.playhead + (now - last) / 1000;
      last = now;
      if (t >= duration - 0.02) {
        st.setPlayhead(duration);
        st.setPlaying(false);
        audio.pause();
        return;
      }
      st.setPlayhead(t);
      syncAcc += 1 / 60;
      if (syncAcc > 0.4) {
        syncAcc = 0;
        void audio.sync(st.project, t, true);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, duration]);

  useEffect(() => {
    if (!playing) audio.pause();
  }, [playing]);

  // 选中 block 时预览跳到它的开头
  const lastSel = useRef<string>('');
  useEffect(() => {
    if (!followSelection) return;
    const id = selectedIds[selectedIds.length - 1] ?? '';
    if (id && id !== lastSel.current) {
      const b = project.blocks.find((x) => x.id === id);
      if (b) {
        setPlayhead(b.start);
        setPlaying(false);
      }
    }
    lastSel.current = id;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIds.join(','), followSelection]);

  const seekTo = (t: number) => {
    setPlaying(false);
    audio.pause();
    setPlayhead(Math.max(0, Math.min(duration, t)));
  };

  const jumpBlock = (dir: -1 | 1) => {
    const blocks = sortedBlocks(project);
    const cur = playhead;
    if (dir > 0) {
      const next = blocks.find((b) => b.start > cur + 0.001);
      seekTo(next ? next.start : duration);
    } else {
      const prev = [...blocks].reverse().find((b) => b.start < cur - 0.001);
      seekTo(prev ? prev.start : 0);
    }
  };

  const progress = Math.min(1, playhead / duration);

  return (
    <div className="preview-panel" style={{ flex: cinematic ? 1 : undefined }}>
      <div className="preview-toolbar">
        <span className="title">实时预览</span>
        <span className="badge">{project.canvas.width}×{project.canvas.height}</span>
        <span className="badge">{project.canvas.fps}fps</span>
        <div className="spacer" />
        <IconBtn
          icon={showSafe ? 'grid' : 'maximize'}
          title={showSafe ? '隐藏安全框' : '显示安全框'}
          active={showSafe}
          onClick={() => setUI({ showSafeArea: !showSafe })}
        />
        <IconBtn icon="external" title="全屏预览" onClick={onCinema} />
      </div>
      <div className={cinematic ? 'cinema-stage' : 'preview-stage'}>
        <canvas ref={canvasRef} />
        <StageInteractions canvasRef={canvasRef} enabled={!playing} />
        {showSafe && <div className="preview-safe-area" />}
      </div>
      <div className="preview-controls">
        <IconBtn icon="skipBack" title="回到开头 (Home)" onClick={() => seekTo(0)} />
        <IconBtn icon="chevronLeft" title="上一句" onClick={() => jumpBlock(-1)} />
        <IconBtn icon={playing ? 'pause' : 'play'} title="播放 / 暂停 (空格)" active={playing} onClick={() => setPlaying(!playing)} />
        <IconBtn icon="skipEnd" title="跳到结尾" onClick={() => seekTo(duration)} />
        <span className="preview-time">
          {fmtTime(playhead)} / {fmtTime(duration)}
        </span>
        <div
          className="preview-progress"
          onMouseDown={(e) => {
            const el = e.currentTarget;
            const rect = el.getBoundingClientRect();
            const apply = (clientX: number) => {
              const r = (clientX - rect.left) / rect.width;
              seekTo(r * duration);
            };
            apply(e.clientX);
            const move = (ev: MouseEvent) => apply(ev.clientX);
            const up = () => {
              window.removeEventListener('mousemove', move);
              window.removeEventListener('mouseup', up);
            };
            window.addEventListener('mousemove', move);
            window.addEventListener('mouseup', up);
          }}
        >
          <div className="preview-progress-track">
            <div className="preview-progress-fill" style={{ width: `${progress * 100}%` }} />
          </div>
          <div className="preview-progress-head" style={{ left: `${progress * 100}%` }} />
        </div>
        <IconBtn icon="maximize" title="全屏预览" onClick={onCinema} />
      </div>
    </div>
  );
}

export function CinemaPreview({ onClose }: { onClose: () => void }) {  const project = useStore((s) => s.project);
  const setPlaying = useStore((s) => s.setPlaying);
  const playing = useStore((s) => s.ui.playing);
  return (
    <div className="cinema-mask">
      <div className="cinema-bar">
        <button className="btn ghost sm" onClick={onClose}>
          <Icon name="arrowLeft" size={14} /> 返回编辑器
        </button>
        <div className="badge accent">{project.name}</div>
        <div className="spacer" />
        <span className="dim mono" style={{ fontSize: 11 }}>
          {project.canvas.width}×{project.canvas.height} · {project.canvas.fps}fps
        </span>
        <button className="btn sm" onClick={() => setPlaying(!playing)}>
          <Icon name={playing ? 'pause' : 'play'} size={13} /> {playing ? '暂停' : '播放'}
        </button>
        <button className="btn ghost sm" onClick={onClose}>
          <Icon name="x" size={14} />
        </button>
      </div>
      <div style={{ flex: 1, display: 'flex', minHeight: 0, padding: 18 }}>
        <StagePreview cinematic />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 舞台上的立绘直接拖拽（对齐 Studio 的「在预览画面上拖动立绘」）
// ---------------------------------------------------------------------------

function StageInteractions({ canvasRef, enabled }: { canvasRef: React.RefObject<HTMLCanvasElement>; enabled: boolean }) {
  const project = useStore((s) => s.project);
  const playhead = useStore((s) => s.ui.playhead);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const drag = useRef<{
    charId: string;
    blockId: string;
    startX: number;
    startY: number;
    baseX: number;
    baseY: number;
  } | null>(null);

  const hits = useMemo(() => {
    const state = computeState(project, playhead);
    const deps = { image: (assetId?: string) => getImage(findAsset(project, assetId)?.url) };
    const W = project.canvas.width;
    const H = project.canvas.height;
    const out: { charId: string; name: string; x: number; y: number; w: number; h: number }[] = [];
    for (const st of state.characters) {
      const ch = findCharacter(project, st.characterId);
      if (!ch) continue;
      const r = charRectForState(project, ch, st, deps, W, H);
      if (r) out.push({ charId: ch.id, name: ch.name, ...r });
    }
    return out;
  }, [project, playhead]);

  const toNorm = (e: React.PointerEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0) return null;
    return { x: (e.clientX - rect.left) / rect.width, y: (e.clientY - rect.top) / rect.height };
  };

  const hitAt = (nx: number, ny: number) => {
    const W = project.canvas.width;
    const H = project.canvas.height;
    const px = nx * W;
    const py = ny * H;
    for (let i = hits.length - 1; i >= 0; i--) {
      const r = hits[i];
      if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) return r;
    }
    return null;
  };

  /** 找到这条立绘可以改写位置的 Block：选中的优先，其次是播放头之前最近的一条 */
  const targetBlock = (charId: string) => {
    const st = useStore.getState();
    for (const id of st.ui.selectedBlockIds) {
      const b = st.project.blocks.find((x) => x.id === id);
      if (b && (b.type === 'showCharacter' || b.type === 'updateCharacter') && b.characterId === charId) return b;
    }
    const list = st.project.blocks
      .filter((b) => (b.type === 'showCharacter' || b.type === 'updateCharacter') && b.characterId === charId && b.start <= st.ui.playhead)
      .sort((a, b) => a.start - b.start);
    return list[list.length - 1];
  };

  return (
    <div
      className="stage-hit-layer"
      onPointerDown={(e) => {
        if (!enabled) return;
        const p = toNorm(e);
        if (!p) return;
        const hit = hitAt(p.x, p.y);
        if (!hit) return;
        const b = targetBlock(hit.charId);
        if (!b) return;
        e.preventDefault();
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        const st = useStore.getState();
        st.beginDrag();
        drag.current = { charId: hit.charId, blockId: b.id, startX: p.x, startY: p.y, baseX: hit.x / project.canvas.width, baseY: hit.y / project.canvas.height };
        st.selectBlocks([b.id]);
      }}
      onPointerMove={(e) => {
        if (!enabled) {
          setHoverId(null);
          return;
        }
        const p = toNorm(e);
        if (!p) return;
        if (!drag.current) {
          const hit = hitAt(p.x, p.y);
          setHoverId(hit?.charId ?? null);
          return;
        }
        const d = drag.current;
        const st = useStore.getState();
        st.updateBlock(d.blockId, { x: d.baseX + (p.x - d.startX), y: d.baseY + (p.y - d.startY) } as never, { history: false });
      }}
      onPointerUp={() => {
        if (!drag.current) return;
        drag.current = null;
        useStore.getState().commitDrag();
      }}
      onPointerCancel={() => {
        if (!drag.current) return;
        drag.current = null;
        useStore.getState().cancelDrag();
      }}
      onPointerLeave={() => {
        if (!drag.current) setHoverId(null);
      }}
    >
      {enabled &&
        hits.map((h) => {
          const active = hoverId === h.charId;
          return (
            <div
              key={h.charId}
              className={'stage-hit' + (active ? ' active' : '')}
              style={{
                left: `${(h.x / project.canvas.width) * 100}%`,
                top: `${(h.y / project.canvas.height) * 100}%`,
                width: `${(h.w / project.canvas.width) * 100}%`,
                height: `${(h.h / project.canvas.height) * 100}%`,
              }}
            >
              {active && <span className="stage-hit-label">{h.name} · 拖动可改位置</span>}
            </div>
          );
        })}
    </div>
  );
}
