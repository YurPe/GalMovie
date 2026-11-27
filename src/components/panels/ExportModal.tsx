import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../../store/useProject';
import { totalDuration } from '../../engine/state';
import type { ExportHandle, ExportOptions, ExportPhase, ExportProgress } from '../../engine/export';
import { downloadBlob, exportVideo, suggestedFileName } from '../../engine/export';
import { prepareAudio } from '../../engine/audio';
import { fmtTime } from '../../utils/format';
import { Btn, Field, Icon, Modal, NumberInput, Segmented, Slider, Toggle } from '../ui';
import '../../styles/modals.css';

// ---------------------------------------------------------------------------
// 常量与纯函数
// ---------------------------------------------------------------------------

interface ResPreset {
  id: string;
  w: number;
  h: number;
  label: string;
  note: string;
}

const RES_PRESETS: ResPreset[] = [
  { id: '1920x1080', w: 1920, h: 1080, label: '1920 × 1080', note: '全高清 16:9' },
  { id: '2560x1440', w: 2560, h: 1440, label: '2560 × 1440', note: '2K 16:9' },
  { id: '3840x2160', w: 3840, h: 2160, label: '3840 × 2160', note: '4K 16:9' },
  { id: '1280x720', w: 1280, h: 720, label: '1280 × 720', note: '高清 16:9' },
  { id: 'custom', w: 0, h: 0, label: '自定义', note: '自定宽高' },
];

type BitrateMode = '8' | '16' | '32' | 'custom';
type RangeMode = 'full' | 'playhead' | 'custom';

const PHASE_TEXT: Record<ExportPhase, string> = {
  prepare: '准备素材',
  record: '实时录制中',
  finalize: '封装文件',
  done: '导出完成',
  error: '导出出错',
  cancelled: '已取消',
};

function detectFormat(): { supported: boolean; mp4: boolean; label: string } {
  const hasRecorder = typeof MediaRecorder !== 'undefined';
  const hasCapture = typeof HTMLCanvasElement !== 'undefined' && typeof HTMLCanvasElement.prototype.captureStream === 'function';
  const supported = hasRecorder && hasCapture;
  const mp4 = supported && MediaRecorder.isTypeSupported('video/mp4');
  const vp9 = supported && MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus');
  return {
    supported,
    mp4,
    label: !supported ? '浏览器不支持录制' : mp4 ? 'MP4（浏览器原生封装）' : vp9 ? 'WebM · VP9 + Opus' : 'WebM · VP8 + Opus',
  };
}

function fmtBytes(n: number): string {
  if (!isFinite(n) || n <= 0) return '0 MB';
  if (n < 1024) return `${Math.round(n)} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

function fmtElapsed(sec: number): string {
  if (!isFinite(sec) || sec < 0) sec = 0;
  if (sec < 60) return `${sec.toFixed(1)}s`;
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function clock(sec: number): string {
  return fmtTime(sec, false);
}

function progressPercent(p: ExportProgress | null): number {
  if (!p) return 0;
  if (p.phase === 'record') return Math.round(Math.min(1, Math.max(0, p.ratio)) * 100);
  if (p.phase === 'finalize') return 99;
  if (p.phase === 'done') return 100;
  return 0;
}

function evenSize(n: number): number {
  return Math.max(2, Math.round(n / 2) * 2);
}

// ---------------------------------------------------------------------------
// 组件
// ---------------------------------------------------------------------------

export function ExportModal({ onClose }: { onClose: () => void }) {
  const project = useStore((s) => s.project);
  const toast = useStore((s) => s.toast);
  const duration = useMemo(() => totalDuration(project), [project]);
  const [headAtOpen] = useState(() => useStore.getState().ui.playhead);
  const format = useMemo(detectFormat, []);

  // ---------- 输出规格 ----------
  const [resMode, setResMode] = useState<string>(
    () => RES_PRESETS.find((p) => p.id !== 'custom' && p.w === project.canvas.width && p.h === project.canvas.height)?.id ?? 'custom',
  );
  const [customW, setCustomW] = useState(project.canvas.width);
  const [customH, setCustomH] = useState(project.canvas.height);
  const [fps, setFps] = useState(project.canvas.fps);
  const [bitrateMode, setBitrateMode] = useState<BitrateMode>('16');
  const [customBitrate, setCustomBitrate] = useState(16);
  const [includeAudio, setIncludeAudio] = useState(true);

  // ---------- 导出范围 ----------
  const [rangeMode, setRangeMode] = useState<RangeMode>('full');
  const [customStart, setCustomStart] = useState(0);
  const [customEnd, setCustomEnd] = useState(() => Math.max(0.1, Math.round(duration * 10) / 10));

  // ---------- 执行状态 ----------
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [running, setRunning] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; filename: string } | null>(null);

  const handleRef = useRef<ExportHandle | null>(null);
  const runningRef = useRef(false);
  const mountedRef = useRef(false);
  const cancelRequestedRef = useRef(false);
  const startedAtRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (runningRef.current) {
        runningRef.current = false;
        cancelRequestedRef.current = true;
        try {
          handleRef.current?.cancel();
        } catch {
          /* ignore */
        }
        handleRef.current = null;
        useStore.getState().toast('导出已中止：导出窗口在录制过程中被关闭', 'warn');
      }
    };
  }, []);

  // 已用时间
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setElapsed((performance.now() - startedAtRef.current) / 1000);
    }, 200);
    return () => window.clearInterval(timer);
  }, [running]);

  // 录制期间拦截 Esc：App 的全局 Esc 会直接清空 modal 导致录制被中断
  useEffect(() => {
    if (!running) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      toast('正在导出视频，请先点击「取消导出」再关闭窗口', 'warn');
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [running, toast]);

  // 录制期间离开页面时提醒
  useEffect(() => {
    if (!running) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [running]);

  const preset = RES_PRESETS.find((p) => p.id === resMode);
  const rawW = preset && preset.id !== 'custom' ? preset.w : customW;
  const rawH = preset && preset.id !== 'custom' ? preset.h : customH;
  const outW = evenSize(rawW);
  const outH = evenSize(rawH);
  const bitrateMbps = bitrateMode === 'custom' ? customBitrate : Number(bitrateMode);

  const range = useMemo(() => {
    if (rangeMode === 'playhead') {
      const start = Math.min(Math.max(0, headAtOpen), Math.max(0, duration - 0.1));
      return { start, end: duration };
    }
    if (rangeMode === 'custom') {
      return {
        start: Math.min(Math.max(0, customStart), duration),
        end: Math.min(Math.max(0, customEnd), duration),
      };
    }
    return { start: 0, end: duration };
  }, [rangeMode, headAtOpen, duration, customStart, customEnd]);

  const rangeDur = Math.max(0, range.end - range.start);
  const estimateBytes = (((bitrateMbps * 1_000_000) + (includeAudio ? 192_000 : 0)) * rangeDur) / 8;
  const canExport = !running && format.supported && duration > 0.05 && rangeDur > 0.05 && outW >= 16 && outH >= 16;
  const percent = progressPercent(progress);

  const handleClose = () => {
    if (runningRef.current) {
      toast('正在导出视频，请先点击「取消导出」再关闭窗口', 'warn');
      return;
    }
    onClose();
  };

  const startExport = async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    cancelRequestedRef.current = false;
    startedAtRef.current = performance.now();
    setRunning(true);
    setCancelling(false);
    setElapsed(0);
    setError(null);
    setResult(null);
    setProgress({ phase: 'prepare', ratio: 0, message: '正在解码音频…' });

    const opts: ExportOptions = {
      width: outW,
      height: outH,
      fps,
      bitrate: Math.round(bitrateMbps * 1_000_000),
      includeAudio,
      start: range.start,
      end: range.end,
      mimeType: format.mp4 ? 'video/mp4' : undefined,
    };

    const alive = () => mountedRef.current;
    try {
      const st = useStore.getState();
      if (st.ui.playing) st.setPlaying(false);
      await prepareAudio(project);
      if (!alive()) return;
      setProgress({ phase: 'prepare', ratio: 0, message: '准备素材…' });

      const handle = exportVideo(project, opts, (p) => {
        if (alive()) setProgress(p);
      });
      handleRef.current = handle;
      if (cancelRequestedRef.current) handle.cancel();

      const blob = await handle.promise;
      handleRef.current = null;
      if (!alive()) return;
      const ext = blob.type.toLowerCase().includes('mp4') ? 'mp4' : 'webm';
      const filename = suggestedFileName(project, ext);
      downloadBlob(blob, filename);
      setResult({ blob, filename });
      setProgress({ phase: 'done', ratio: 1, message: '导出完成' });
      toast('导出完成', 'ok');
    } catch (e) {
      if (alive()) {
        const message = e instanceof Error ? e.message : String(e);
        if (message.includes('已取消')) {
          setProgress({ phase: 'cancelled', ratio: 0, message: '已取消导出' });
          toast('已取消导出', 'warn');
        } else {
          setError(message);
          setProgress({ phase: 'error', ratio: 0, message: message });
          toast('导出失败，请查看原因提示', 'warn');
        }
      }
    } finally {
      handleRef.current = null;
      runningRef.current = false;
      if (alive()) {
        setRunning(false);
        setCancelling(false);
      }
    }
  };

  const cancelExport = () => {
    if (!runningRef.current) return;
    cancelRequestedRef.current = true;
    setCancelling(true);
    const handle = handleRef.current;
    if (handle) {
      handle.cancel();
      toast('正在停止录制…', 'info');
    } else {
      toast('正在准备导出，稍后会自动取消', 'info');
    }
  };

  return (
    <Modal title="导出视频" icon="download" width={720} height={680} onClose={handleClose} footer={
      <>
        <span className="exm-foot-hint">
          {result ? '文件已自动下载，可再次导出其它规格' : running ? '实时录制中，请勿关闭窗口' : '导出耗时 ≈ 所选区间时长'}
        </span>
        <div className="spacer" />
        {running ? (
          <>
            <span className="exm-elapsed mono">已用 {fmtElapsed(elapsed)}</span>
            <Btn variant="danger" icon="x" onClick={cancelExport} disabled={cancelling}>
              {cancelling ? '正在取消…' : '取消导出'}
            </Btn>
          </>
        ) : result ? (
          <>
            <Btn onClick={handleClose}>关闭</Btn>
            <Btn variant="primary" icon="refresh" onClick={() => void startExport()}>
              再导一次
            </Btn>
          </>
        ) : (
          <>
            <Btn onClick={handleClose}>关闭</Btn>
            <Btn variant="primary" icon="record" onClick={() => void startExport()} disabled={!canExport}>
              开始导出
            </Btn>
          </>
        )}
      </>
    }>
      <div className="exm">
        {/* 概要 */}
        <div className="exm-summary">
          <div className="exm-stat">
            <div className="exm-stat-label">片名</div>
            <div className="exm-stat-value ellipsis" title={project.name}>
              {project.name || '未命名影片'}
            </div>
          </div>
          <div className="exm-stat">
            <div className="exm-stat-label">总时长</div>
            <div className="exm-stat-value mono">{clock(duration)}</div>
          </div>
          <div className="exm-stat">
            <div className="exm-stat-label">分辨率</div>
            <div className="exm-stat-value mono">
              {outW} × {outH}
            </div>
          </div>
          <div className="exm-stat">
            <div className="exm-stat-label">帧率</div>
            <div className="exm-stat-value mono">{fps} fps</div>
          </div>
          <div className="exm-stat accent">
            <div className="exm-stat-label">预计输出</div>
            <div className="exm-stat-value mono">≈ {fmtBytes(estimateBytes)}</div>
          </div>
        </div>

        {/* 进度：录制时置顶显示，避免用户需要滚动查看 */}
        {running && progress && (
          <div className="exm-progress">
            <div className="exm-phase-row">
              <span className="exm-phase">
                <span className={'exm-phase-dot ' + progress.phase} />
                {PHASE_TEXT[progress.phase]}
              </span>
              <span className="mono exm-percent">{percent}%</span>
            </div>
            <div className={'exm-bar' + (progress.phase === 'prepare' ? ' preparing' : '')}>
              <div className="exm-bar-fill" style={{ width: `${percent}%` }} />
            </div>
            <div className="exm-progress-meta">
              <span>{progress.message ?? ''}</span>
              <span className="mono">
                已用 {fmtElapsed(elapsed)}
                {progress.phase === 'record' ? ` · 剩余约 ${Math.max(0, rangeDur - elapsed).toFixed(0)}s` : ''}
              </span>
            </div>
            <div className="exm-progress-warn">
              <Icon name="alert" size={12} /> 录制期间请勿关闭窗口或切换标签页
            </div>
          </div>
        )}

        <fieldset className="exm-fieldset" disabled={running}>
          {/* 输出规格 */}
          <div className="exm-section">
          <div className="exm-section-title">
            <Icon name="crop" size={13} /> 输出规格
            <span className="spacer" />
            <span className="exm-section-meta mono">
              {rangeDur > 0.05 ? `区间 ${clock(rangeDur)}` : '区间为空'}
            </span>
          </div>
          <div className="exm-res-grid">
            {RES_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={'exm-res' + (resMode === p.id ? ' on' : '')}
                onClick={() => setResMode(p.id)}
                disabled={running}
              >
                <span className="exm-res-label">{p.label}</span>
                <span className="exm-res-note">{p.note}</span>
              </button>
            ))}
          </div>
          {resMode === 'custom' && (
            <div className="exm-custom-size">
              <NumberInput value={customW} onChange={setCustomW} min={320} max={7680} step={2} precision={0} suffix="宽" />
              <span className="dim">×</span>
              <NumberInput value={customH} onChange={setCustomH} min={240} max={4320} step={2} precision={0} suffix="高" />
              <span className="exm-hint">编码器按偶数像素取整</span>
            </div>
          )}
          <div className="exm-fields">
            <Field label="帧率" hint="越高越流畅，文件也越大">
              <Segmented
                value={String(fps)}
                options={[
                  { value: '24', label: '24 fps' },
                  { value: '30', label: '30 fps' },
                  { value: '60', label: '60 fps' },
                ]}
                onChange={(v) => setFps(parseInt(v, 10))}
              />
            </Field>
            <Field label="视频码率" hint={`${bitrateMbps} Mbps`}>
              <div className="exm-bitrate">
                <Segmented
                  value={bitrateMode}
                  options={[
                    { value: '8', label: '8' },
                    { value: '16', label: '16' },
                    { value: '32', label: '32' },
                    { value: 'custom', label: '自定义' },
                  ]}
                  onChange={(v) => setBitrateMode(v as BitrateMode)}
                />
                <span className="exm-bitrate-unit dim">Mbps</span>
              </div>
            </Field>
          </div>
          {bitrateMode === 'custom' && (
            <div className="exm-slider-row">
              <Slider value={customBitrate} onChange={setCustomBitrate} min={2} max={64} step={1} />
              <span className="exm-slider-val mono">{customBitrate} Mbps</span>
            </div>
          )}
          {(outW !== rawW || outH !== rawH) && (
            <div className="exm-hint">
              为保证编码器兼容，画面已取整为 <span className="mono">{outW} × {outH}</span>
            </div>
          )}
        </div>

        {/* 导出范围 */}
        <div className="exm-section">
          <div className="exm-section-title">
            <Icon name="timeline" size={13} /> 导出范围
            <span className="spacer" />
            <span className="exm-section-meta mono">{rangeDur > 0 ? clock(rangeDur) : '0s'}</span>
          </div>
          <Segmented
            value={rangeMode}
            options={[
              { value: 'full', label: '整片' },
              { value: 'playhead', label: '播放头 → 结尾' },
              { value: 'custom', label: '自定义' },
            ]}
            onChange={(v) => setRangeMode(v)}
          />
          {rangeMode === 'playhead' && (
            <div className="exm-hint">
              从播放头 <span className="mono">{clock(headAtOpen)}</span> 开始，导出到影片结尾
            </div>
          )}
          {rangeMode === 'custom' && (
            <div className="exm-custom-range">
              <NumberInput
                value={customStart}
                onChange={setCustomStart}
                min={0}
                max={Math.max(0, duration)}
                step={0.1}
                precision={2}
                suffix="秒"
              />
              <span className="dim">→</span>
              <NumberInput
                value={customEnd}
                onChange={setCustomEnd}
                min={0}
                max={Math.max(0.1, duration)}
                step={0.1}
                precision={2}
                suffix="秒"
              />
              <span className="exm-hint">总时长 {clock(duration)}</span>
            </div>
          )}
          {rangeDur <= 0.05 && (
            <div className="exm-inline-warn">
              <Icon name="alert" size={13} /> 导出区间为空：请先在时间轴上添加内容，或调整起止时间
            </div>
          )}
        </div>

        {/* 音频与格式 */}
        <div className="exm-section">
          <div className="exm-section-title">
            <Icon name="volume" size={13} /> 音频与格式
          </div>
          <div className="exm-audio-row">
            <Toggle value={includeAudio} onChange={setIncludeAudio} label="包含音频（WebAudio 实时混音）" />
            <span className="exm-hint">BGM / 音效 / 语音按工程主音量混入</span>
          </div>
          <div className="exm-format">
            <Icon name="film" size={15} />
            <div className="exm-format-main">
              <div className="exm-format-title">
                输出格式：<b>{format.label}</b>
                <span className="badge accent">{format.mp4 ? 'MP4' : 'WebM'}</span>
              </div>
              <div className="exm-hint">
                {format.mp4
                  ? '当前浏览器支持 MediaRecorder 直接录制 MP4，将优先输出 MP4；若播放异常请用 Chrome / Edge 最新版打开。'
                  : '浏览器 MediaRecorder 输出 WebM（VP9 / VP8 + Opus）。如需 MP4，可用剪辑软件二次转码或系统录屏。'}
              </div>
            </div>
          </div>
          {!format.supported && (
            <div className="exm-inline-warn">
              <Icon name="alert" size={13} /> 当前浏览器不支持 MediaRecorder 视频录制，请使用最新版 Chrome / Edge
            </div>
          )}
        </div>

        {/* 实时录制说明 */}
        <div className="exm-note">
          <Icon name="info" size={15} />
          <div>
            <b>实时录制</b>：导出耗时 ≈ 区间时长（{clock(rangeDur)}）。录制期间请保持本窗口在前台，不要切换浏览器标签页、最小化窗口或锁屏，否则可能掉帧、音画不同步。
            {outH >= 2160 && <div className="exm-note-warn">4K 实时录制对显卡与磁盘性能要求较高，建议先用短片段测试。</div>}
          </div>
        </div>
        </fieldset>

        {/* 完成结果 */}
        {result && !running && (
          <div className="exm-result">
            <Icon name="checkCircle" size={18} />
            <div className="exm-result-main">
              <div className="exm-result-title">导出完成，已自动开始下载</div>
              <div className="exm-result-file mono" title={result.filename}>
                {result.filename}
              </div>
              <div className="exm-result-meta">
                {fmtBytes(result.blob.size)} · 时长 {clock(rangeDur)} · {result.blob.type || 'video/webm'}
              </div>
            </div>
            <Btn size="sm" icon="download" onClick={() => downloadBlob(result.blob, result.filename)}>
              再次下载
            </Btn>
          </div>
        )}

        {/* 错误 */}
        {error && !running && (
          <div className="exm-error">
            <Icon name="alert" size={16} />
            <div>
              <div className="exm-error-title">导出失败</div>
              <div className="exm-error-msg">{error}</div>
              <div className="exm-error-causes">
                常见原因：
                <ul>
                  <li>浏览器不支持 MediaRecorder 视频录制（建议使用最新版 Chrome / Edge）</li>
                  <li>导出区间为空：时间轴上没有内容，或起点晚于终点</li>
                  <li>素材未加载完成：图片 / 音频仍在解码，稍等片刻后重试</li>
                  <li>录制期间窗口被切到后台，浏览器暂停了画面帧</li>
                </ul>
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
