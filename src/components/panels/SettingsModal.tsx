import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../../store/useProject';
import { audio, prepareAudio } from '../../engine/audio';
import { downloadBlob, suggestedFileName } from '../../engine/export';
import { clearAllAssets, loadProjectJson } from '../../utils/persist';
import { DEFAULT_SETTINGS, uid } from '../../types/defaults';
import type { DialogueStyle, Project } from '../../types/project';
import { Btn, ColorInput, Field, Icon, IconBtn, Modal, NumberInput, Segmented, Select, Slider, TextInput, Toggle } from '../ui';
import '../../styles/modals.css';

// ---------------------------------------------------------------------------
// 配置常量
// ---------------------------------------------------------------------------

type Tab = 'project' | 'rhythm' | 'dialogue' | 'ui' | 'storage' | 'about';

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'project', label: '项目', icon: 'film' },
  { id: 'rhythm', label: '节奏', icon: 'clock' },
  { id: 'dialogue', label: '对话框样式', icon: 'text' },
  { id: 'ui', label: '界面', icon: 'grid' },
  { id: 'storage', label: '存储', icon: 'save' },
  { id: 'about', label: '关于', icon: 'info' },
];

const CANVAS_PRESETS = [
  { id: '1920x1080', w: 1920, h: 1080, label: '1920 × 1080', note: '横屏 16:9' },
  { id: '2560x1440', w: 2560, h: 1440, label: '2560 × 1440', note: '2K 16:9' },
  { id: '3840x2160', w: 3840, h: 2160, label: '3840 × 2160', note: '4K 16:9' },
  { id: '1280x720', w: 1280, h: 720, label: '1280 × 720', note: '高清 16:9' },
  { id: '1080x1920', w: 1080, h: 1920, label: '1080 × 1920', note: '竖屏 9:16' },
  { id: 'custom', w: 0, h: 0, label: '自定义', note: '任意宽高' },
];

const FONT_PRESETS = [
  { value: '"Source Han Sans SC", "Noto Sans SC", "Microsoft YaHei", sans-serif', label: '思源黑体 / 无衬线' },
  { value: '"Source Han Serif SC", "Songti SC", "SimSun", serif', label: '思源宋体 / 衬线' },
  { value: '"HarmonyOS Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif', label: '鸿蒙 / 苹方' },
  { value: '"JetBrains Mono", "Cascadia Code", Consolas, monospace', label: '等宽字体' },
];

// ---------------------------------------------------------------------------
// 工具
// ---------------------------------------------------------------------------

function gcd(a: number, b: number): number {
  a = Math.abs(Math.round(a));
  b = Math.abs(Math.round(b));
  while (b) {
    const t = a % b;
    a = b;
    b = t;
  }
  return a || 1;
}

function ratioLabel(w: number, h: number): string {
  const g = gcd(w, h);
  const rw = Math.round(w / g);
  const rh = Math.round(h / g);
  if (rw > 40 || rh > 40) {
    const r = w / Math.max(1, h);
    return `${r.toFixed(2)} : 1`;
  }
  return `${rw} : ${rh}`;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function fmtSavedAt(ts: number): string {
  if (!ts) return '尚未保存';
  const d = new Date(ts);
  const today = new Date();
  const time = `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  if (d.toDateString() === today.toDateString()) return time;
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${time}`;
}

function fmtDateTime(ts: number): string {
  if (!ts) return '—';
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function fmtSize(bytes: number): string {
  if (!isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function useMeasureWidth<T extends HTMLElement>(): [React.RefObject<T>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setWidth(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

// ---------------------------------------------------------------------------
// 对话框实时预览（1280×720 舞台等比缩放）
// ---------------------------------------------------------------------------

function DialoguePreview({ style }: { style: DialogueStyle }) {
  const [ref, width] = useMeasureWidth<HTMLDivElement>();
  const scale = width > 0 ? width / 1280 : 0.4;
  const marginX = Math.max(0, Math.min(0.45, style.marginX)) * 1280;
  const bottom = Math.max(0, Math.min(0.6, style.marginBottom)) * 720;
  const height = Math.max(0.06, Math.min(0.82, style.height)) * 720;
  return (
    <div className="stm-preview" ref={ref} title="对话框样式预览">
      <div className="stm-preview-inner" style={{ transform: `scale(${scale})` }}>
        <div className="stm-preview-sky" />
        <div className="stm-preview-moon" />
        <div className="stm-preview-city" />
        <div className="stm-preview-char" />
        <div
          className="stm-preview-box"
          style={{
            left: marginX,
            right: marginX,
            bottom,
            height,
            background: style.boxColor,
            border: style.borderWidth > 0 ? `${style.borderWidth}px solid ${style.borderColor}` : 'none',
            borderRadius: style.radius,
            opacity: style.opacity,
          }}
        >
          {style.showAvatar && (
            <div
              className="stm-preview-avatar"
              style={{ width: style.avatarSize, height: style.avatarSize, marginLeft: style.padding * 0.5, fontSize: style.avatarSize * 0.4 }}
            >
              凛
            </div>
          )}
          <div
            className="stm-preview-text"
            style={{ padding: style.padding, fontFamily: style.fontFamily, lineHeight: style.lineHeight }}
          >
            {style.showNamePlate && (
              <div style={{ color: style.nameColor, fontSize: style.nameFontSize, fontWeight: 600, marginBottom: 4 }}>星野 凛</div>
            )}
            <div style={{ color: style.textColor, fontSize: style.fontSize }}>「今天的晚风，和那天一模一样。」</div>
          </div>
        </div>
        <div className="stm-preview-tag">16 : 9 · 样式预览</div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 主组件
// ---------------------------------------------------------------------------

export function SettingsModal({ onClose, initialTab }: { onClose: () => void; initialTab?: Tab }) {
  const project = useStore((s) => s.project);
  const ui = useStore((s) => s.ui);
  const savedAt = useStore((s) => s.savedAt);
  const renameProject = useStore((s) => s.renameProject);
  const setCanvas = useStore((s) => s.setCanvas);
  const setSettings = useStore((s) => s.setSettings);
  const setUI = useStore((s) => s.setUI);
  const addStyle = useStore((s) => s.addStyle);
  const setStyle = useStore((s) => s.setStyle);
  const removeStyle = useStore((s) => s.removeStyle);
  const setDefaultStyle = useStore((s) => s.setDefaultStyle);
  const replaceProject = useStore((s) => s.replaceProject);
  const newProject = useStore((s) => s.newProject);
  const toast = useStore((s) => s.toast);

  const [tab, setTab] = useState<Tab>(initialTab ?? 'project');
  const [canvasCustom, setCanvasCustom] = useState(false);

  /** 直接修改工程字段（背景色等没有专门 action 的字段），借用拖拽快照提交到撤销栈 */
  const patchProject = (patch: Partial<Project>) => {
    const st = useStore.getState();
    st.beginDrag();
    useStore.setState({ project: { ...st.project, ...patch, updatedAt: Date.now() }, savedAt: Date.now() });
    st.commitDrag();
  };

  // ---------- 项目名称 ----------
  const [nameDraft, setNameDraft] = useState(project.name);
  useEffect(() => setNameDraft(project.name), [project.name]);
  const commitName = () => {
    const next = nameDraft.trim();
    if (next && next !== project.name) {
      renameProject(next);
      toast('项目已重命名', 'ok');
    } else if (!next) {
      setNameDraft(project.name);
    }
  };

  // ---------- 主音量 / 试听 ----------
  const [volume, setVolume] = useState(project.settings.masterVolume);
  const volumeRef = useRef(volume);
  const [auditioning, setAuditioning] = useState(false);
  const auditioningRef = useRef(false);
  const auditionTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    setVolume(project.settings.masterVolume);
    volumeRef.current = project.settings.masterVolume;
    audio.setVolume(project.settings.masterVolume);
  }, [project.settings.masterVolume]);

  const stopAudition = React.useCallback(() => {
    if (auditionTimer.current !== undefined) {
      window.clearTimeout(auditionTimer.current);
      auditionTimer.current = undefined;
    }
    if (auditioningRef.current) {
      auditioningRef.current = false;
      setAuditioning(false);
      audio.pause();
    }
  }, []);

  useEffect(
    () => () => {
      if (auditionTimer.current !== undefined) window.clearTimeout(auditionTimer.current);
      if (auditioningRef.current) {
        auditioningRef.current = false;
        audio.pause();
      }
    },
    [],
  );

  const onVolumeChange = (v: number) => {
    setVolume(v);
    volumeRef.current = v;
    audio.setVolume(v);
  };
  const commitVolume = () => {
    const st = useStore.getState();
    if (Math.abs(st.project.settings.masterVolume - volumeRef.current) > 0.001) {
      setSettings({ masterVolume: volumeRef.current });
    }
  };
  const toggleAudition = async () => {
    if (auditioningRef.current) {
      stopAudition();
      return;
    }
    stopAudition();
    const st = useStore.getState();
    if (st.ui.playing) st.setPlaying(false);
    try {
      await prepareAudio(st.project);
      audio.setVolume(volumeRef.current);
      await audio.play(st.project, st.ui.playhead);
      auditioningRef.current = true;
      setAuditioning(true);
      auditionTimer.current = window.setTimeout(() => {
        auditionTimer.current = undefined;
        if (auditioningRef.current) {
          auditioningRef.current = false;
          setAuditioning(false);
          audio.pause();
        }
      }, 4000);
    } catch {
      toast('试听失败：音频尚未就绪', 'warn');
    }
  };

  // ---------- 对话框样式 ----------
  const [styleId, setStyleId] = useState(project.defaultStyleId);
  const selectedStyle: DialogueStyle | undefined =
    project.dialogueStyles.find((s) => s.id === styleId) ??
    project.dialogueStyles.find((s) => s.id === project.defaultStyleId) ??
    project.dialogueStyles[0];
  const patchStyle = (patch: Partial<DialogueStyle>) => {
    if (selectedStyle) setStyle(selectedStyle.id, patch);
  };
  const fontOptions = useMemo(() => {
    const opts = FONT_PRESETS.map((f) => ({ value: f.value, label: f.label }));
    const cur = selectedStyle?.fontFamily;
    if (cur && !FONT_PRESETS.some((f) => f.value === cur)) opts.unshift({ value: cur, label: '自定义字体（当前）' });
    return opts;
  }, [selectedStyle?.fontFamily]);

  const handleAddStyle = () => {
    const base = selectedStyle ?? project.dialogueStyles[0];
    if (!base) return;
    const next: DialogueStyle = { ...base, id: uid('style'), name: `自定义样式 ${project.dialogueStyles.length + 1}` };
    addStyle(next);
    setStyleId(next.id);
    toast('已新建对话框样式', 'ok');
  };
  const handleDeleteStyle = () => {
    if (!selectedStyle || project.dialogueStyles.length <= 1) return;
    if (!window.confirm(`删除对话框样式「${selectedStyle.name}」？使用该样式的对白会回退到默认样式。`)) return;
    const fallback = project.dialogueStyles.find((s) => s.id !== selectedStyle.id)?.id ?? '';
    removeStyle(selectedStyle.id);
    setStyleId(project.defaultStyleId === selectedStyle.id ? fallback : project.defaultStyleId);
    toast('已删除对话框样式', 'warn');
  };
  const handleSetDefaultStyle = () => {
    if (!selectedStyle) return;
    setDefaultStyle(selectedStyle.id);
    toast(`「${selectedStyle.name}」已设为默认对话框`, 'ok');
  };

  // ---------- 存储 ----------
  const [savedSize, setSavedSize] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    void loadProjectJson()
      .then((json) => {
        if (alive) setSavedSize(json ? json.length : null);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [savedAt]);

  const currentJsonSize = useMemo(() => {
    try {
      return new Blob([JSON.stringify(project)]).size;
    } catch {
      return 0;
    }
  }, [project]);

  const fileRef = useRef<HTMLInputElement>(null);

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
    downloadBlob(blob, suggestedFileName(project, 'json'));
    toast('工程 JSON 已开始下载', 'ok');
  };

  const handleImportClick = () => fileRef.current?.click();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text) as Partial<Project> | null;
      if (!data || typeof data !== 'object' || !data.canvas || !Array.isArray(data.blocks) || !Array.isArray(data.characters) || !Array.isArray(data.dialogueStyles)) {
        throw new Error('不是有效的 GalMovie 工程 JSON');
      }
      const incoming: Project = {
        ...(data as Project),
        settings: { ...DEFAULT_SETTINGS, ...(data.settings ?? {}) },
      };
      if (!window.confirm(`导入「${incoming.name || '未命名工程'}」将替换当前工程，是否继续？`)) return;
      replaceProject(incoming, { resetHistory: true });
      toast('工程已导入。素材二进制需重新关联，可在「资产」面板重新导入', 'warn');
    } catch (err) {
      toast(`导入失败：${err instanceof Error ? err.message : String(err)}`, 'warn');
    }
  };

  const handleReset = () => {
    if (!window.confirm('将清空本地工程并重新载入示例工程，当前内容不可恢复。确定继续？')) return;
    stopAudition();
    void clearAllAssets().catch(() => undefined);
    newProject({ demo: true });
    toast('已重新载入示例工程', 'ok');
    onClose();
  };

  const handleClose = () => {
    stopAudition();
    onClose();
  };

  const switchTab = (next: Tab) => {
    stopAudition();
    setTab(next);
  };

  // ---------- 渲染 ----------
  const matchedCanvasPreset = CANVAS_PRESETS.find(
    (p) => p.id !== 'custom' && p.w === project.canvas.width && p.h === project.canvas.height,
  )?.id;
  const canvasPreset = canvasCustom || !matchedCanvasPreset ? 'custom' : matchedCanvasPreset;

  const renderProject = () => (
    <div className="stm-pane">
      <div className="stm-pane-title">项目</div>
      <div className="stm-pane-desc">工程名称、画布与主音量。画布尺寸决定成片比例，导出时也可以临时使用其它分辨率。</div>

      <Field label="项目名称" hint="显示在顶栏与导出文件名中">
        <input
          className="input"
          value={nameDraft}
          onChange={(e) => setNameDraft(e.target.value)}
          onBlur={commitName}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          }}
        />
      </Field>

      <Field label="画布分辨率" hint={`当前 ${project.canvas.width} × ${project.canvas.height} · ${ratioLabel(project.canvas.width, project.canvas.height)}`}>
        <div className="stm-preset-grid">
          {CANVAS_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={'stm-preset' + (canvasPreset === p.id ? ' on' : '')}
              onClick={() => {
                if (p.id === 'custom') {
                  setCanvasCustom(true);
                } else {
                  setCanvasCustom(false);
                  setCanvas({ width: p.w, height: p.h });
                }
              }}
            >
              <span className="stm-preset-label">{p.label}</span>
              <span className="stm-preset-note">{p.note}</span>
            </button>
          ))}
        </div>
        {canvasPreset === 'custom' && (
          <div className="stm-inline-row" style={{ marginTop: 8 }}>
            <NumberInput
              value={project.canvas.width}
              onChange={(v) => setCanvas({ width: Math.round(v) })}
              min={320}
              max={7680}
              step={2}
              precision={0}
              suffix="宽"
            />
            <span className="dim">×</span>
            <NumberInput
              value={project.canvas.height}
              onChange={(v) => setCanvas({ height: Math.round(v) })}
              min={240}
              max={4320}
              step={2}
              precision={0}
              suffix="高"
            />
            <span className="stm-hint">改变分辨率会改变画面比例，已排布的立绘与对话框按比例重新适配</span>
          </div>
        )}
      </Field>

      <Field label="帧率" hint="影响播放与导出精度">
        <Segmented
          value={String(project.canvas.fps)}
          options={[
            { value: '24', label: '24 fps · 电影感' },
            { value: '30', label: '30 fps · 标准' },
            { value: '60', label: '60 fps · 流畅' },
          ]}
          onChange={(v) => setCanvas({ fps: parseInt(v, 10) })}
        />
      </Field>

      <div className="stm-grid2">
        <Field label="默认背景色" hint="无场景时的预览底色">
          <ColorInput value={project.defaultBgColor} onChange={(v) => patchProject({ defaultBgColor: v })} />
        </Field>
        <Field label="主音量" hint={`${Math.round(volume * 100)}%`}>
          <div className="stm-slider-row" onMouseUp={commitVolume} onKeyUp={commitVolume}>
            <Slider value={volume} onChange={onVolumeChange} min={0} max={1} step={0.01} />
            <Btn size="sm" icon={auditioning ? 'pause' : 'play'} onClick={() => void toggleAudition()} title="试听当前播放头附近 4 秒">
              {auditioning ? '停止' : '试听'}
            </Btn>
          </div>
        </Field>
      </div>
      <div className="stm-hint" style={{ marginTop: -4 }}>
        主音量会写入工程设置，导出时按同一增益混音；试听只播放声音，不驱动画面。
      </div>

      <div className="stm-card" style={{ marginTop: 16 }}>
        <div className="stm-card-head">
          <Icon name="info" size={13} /> 工程信息
        </div>
        <div className="stm-kv">
          <span>工程 ID</span>
          <code className="mono">{project.id}</code>
        </div>
        <div className="stm-kv">
          <span>创建 / 修改</span>
          <code className="mono">
            {fmtDateTime(project.createdAt)} · {fmtDateTime(project.updatedAt)}
          </code>
        </div>
        <div className="stm-kv">
          <span>内容统计</span>
          <code className="mono">
            {project.blocks.length} Block · {project.characters.length} 角色 · {project.assets.length} 素材 · {project.dialogueStyles.length} 样式
          </code>
        </div>
      </div>
    </div>
  );

  const renderRhythm = () => (
    <div className="stm-pane">
      <div className="stm-pane-title">节奏</div>
      <div className="stm-pane-desc">这些数值只作为新建 Block 的默认值；已创建的对白仍可在检查器中单独调整。</div>

      <div className="stm-card">
        <div className="stm-card-head">
          <Icon name="text" size={13} /> 打字速度
        </div>
        <div className="stm-slider-row">
          <Slider
            value={project.settings.defaultTextSpeed}
            onChange={(v) => setSettings({ defaultTextSpeed: v })}
            min={6}
            max={60}
            step={1}
          />
          <NumberInput
            value={project.settings.defaultTextSpeed}
            onChange={(v) => setSettings({ defaultTextSpeed: v })}
            min={4}
            max={80}
            step={1}
            suffix="字/秒"
            style={{ width: 104 }}
          />
        </div>
        <div className="stm-hint" style={{ marginTop: 6 }}>
          示例：22 字/秒时，20 个字的台词约需 0.9 秒完成打字。
        </div>
      </div>

      <div className="stm-card">
        <div className="stm-card-head">
          <Icon name="clock" size={13} /> 对白停留
        </div>
        <div className="stm-slider-row">
          <Slider
            value={project.settings.defaultHold}
            onChange={(v) => setSettings({ defaultHold: v })}
            min={0.2}
            max={3}
            step={0.05}
          />
          <NumberInput
            value={project.settings.defaultHold}
            onChange={(v) => setSettings({ defaultHold: v })}
            min={0}
            max={10}
            step={0.1}
            precision={2}
            suffix="秒"
            style={{ width: 100 }}
          />
        </div>
        <div className="stm-hint" style={{ marginTop: 6 }}>
          打字结束之后，对白在屏幕上停留的时间。
        </div>
      </div>

      <div className="stm-card">
        <div className="stm-card-head">
          <Icon name="timeline" size={13} /> 默认块间距
        </div>
        <div className="stm-slider-row">
          <Slider
            value={project.settings.defaultGap}
            onChange={(v) => setSettings({ defaultGap: v })}
            min={0}
            max={1}
            step={0.01}
          />
          <NumberInput
            value={project.settings.defaultGap}
            onChange={(v) => setSettings({ defaultGap: v })}
            min={0}
            max={2}
            step={0.01}
            precision={2}
            suffix="秒"
            style={{ width: 100 }}
          />
        </div>
        <div className="stm-hint" style={{ marginTop: 6 }}>
          相邻 Block 之间的默认留白，影响自动排布与「重排剧本」的结果。
        </div>
      </div>
    </div>
  );

  const renderDialogue = () => (
    <div className="stm-pane">
      <div className="stm-pane-title">对话框样式</div>
      <div className="stm-pane-desc">每个角色可单独指定样式；未指定时使用默认样式。右侧预览按 16:9 画面等比缩放，所见即导出效果。</div>
      {selectedStyle ? (
        <>
          <div className="stm-style-wrap">
            <div className="stm-style-list">
              {project.dialogueStyles.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={'stm-style-item' + (s.id === selectedStyle.id ? ' on' : '')}
                  onClick={() => setStyleId(s.id)}
                  title={s.name}
                >
                  <span
                    className="stm-style-swatch"
                    style={{ background: s.boxColor, borderColor: s.borderColor, borderWidth: Math.min(3, Math.max(1, s.borderWidth)) }}
                  />
                  <span className="stm-style-name ellipsis">{s.name}</span>
                  {project.defaultStyleId === s.id && <Icon name="star" size={11} className="stm-style-star" />}
                </button>
              ))}
              <div className="stm-style-tools">
                <IconBtn icon="plus" title="新建样式" onClick={handleAddStyle} />
                <IconBtn icon="trash" title="删除当前样式" onClick={handleDeleteStyle} disabled={project.dialogueStyles.length <= 1} />
                <IconBtn icon="star" title="设为默认样式" onClick={handleSetDefaultStyle} />
              </div>
            </div>
            <div className="stm-style-main">
              <DialoguePreview style={selectedStyle} />
              <div className="stm-style-caption">
                <span className="badge accent">{selectedStyle.name}</span>
                {project.defaultStyleId === selectedStyle.id && <span className="badge green">默认</span>}
                <span className="stm-hint">字号、边距按工程画布比例换算</span>
              </div>
            </div>
          </div>

          <div className="stm-style-fields">
            <Field label="样式名称" style={{ gridColumn: 'span 2' }}>
              <TextInput value={selectedStyle.name} onChange={(v) => patchStyle({ name: v })} placeholder="样式名称" />
            </Field>
            <Field label="对话框底色">
              <ColorInput value={selectedStyle.boxColor} onChange={(v) => patchStyle({ boxColor: v })} />
            </Field>
            <Field label="边框颜色">
              <ColorInput value={selectedStyle.borderColor} onChange={(v) => patchStyle({ borderColor: v })} />
            </Field>
            <Field label="边框宽度">
              <NumberInput value={selectedStyle.borderWidth} onChange={(v) => patchStyle({ borderWidth: v })} min={0} max={12} step={0.5} precision={1} suffix="px" />
            </Field>
            <Field label="圆角">
              <NumberInput value={selectedStyle.radius} onChange={(v) => patchStyle({ radius: v })} min={0} max={64} step={1} suffix="px" />
            </Field>
            <Field label="文字颜色">
              <ColorInput value={selectedStyle.textColor} onChange={(v) => patchStyle({ textColor: v })} />
            </Field>
            <Field label="名字颜色">
              <ColorInput value={selectedStyle.nameColor} onChange={(v) => patchStyle({ nameColor: v })} />
            </Field>
            <Field label="正文字号">
              <NumberInput value={selectedStyle.fontSize} onChange={(v) => patchStyle({ fontSize: v })} min={10} max={80} step={1} suffix="px" />
            </Field>
            <Field label="名字字号">
              <NumberInput value={selectedStyle.nameFontSize} onChange={(v) => patchStyle({ nameFontSize: v })} min={8} max={64} step={1} suffix="px" />
            </Field>
            <Field label="打字速度">
              <NumberInput value={selectedStyle.textSpeed} onChange={(v) => patchStyle({ textSpeed: v })} min={4} max={80} step={1} suffix="字/秒" />
            </Field>
            <Field label="不透明度">
              <NumberInput value={selectedStyle.opacity} onChange={(v) => patchStyle({ opacity: v })} min={0} max={1} step={0.05} precision={2} />
            </Field>
            <Field label="左右边距" hint="占画面宽度比例">
              <NumberInput value={selectedStyle.marginX} onChange={(v) => patchStyle({ marginX: v })} min={0} max={0.4} step={0.005} precision={3} />
            </Field>
            <Field label="底部边距" hint="占画面高度比例">
              <NumberInput value={selectedStyle.marginBottom} onChange={(v) => patchStyle({ marginBottom: v })} min={0} max={0.5} step={0.005} precision={3} />
            </Field>
            <Field label="对话框高度" hint="占画面高度比例">
              <NumberInput value={selectedStyle.height} onChange={(v) => patchStyle({ height: v })} min={0.06} max={0.8} step={0.01} precision={3} />
            </Field>
            <Field label="内边距">
              <NumberInput value={selectedStyle.padding} onChange={(v) => patchStyle({ padding: v })} min={0} max={80} step={1} suffix="px" />
            </Field>
            <Field label="行高倍率">
              <NumberInput value={selectedStyle.lineHeight} onChange={(v) => patchStyle({ lineHeight: v })} min={1} max={2.4} step={0.05} precision={2} />
            </Field>
            <Field label="字体" style={{ gridColumn: 'span 2' }}>
              <Select value={selectedStyle.fontFamily} options={fontOptions} onChange={(v) => patchStyle({ fontFamily: v })} />
            </Field>
            <Field label="头像">
              <div className="stm-toggle-cell">
                <Toggle value={selectedStyle.showAvatar} onChange={(v) => patchStyle({ showAvatar: v })} />
                <span className="stm-hint">对话框左侧显示头像</span>
              </div>
            </Field>
            <Field label="头像大小">
              <NumberInput value={selectedStyle.avatarSize} onChange={(v) => patchStyle({ avatarSize: v })} min={32} max={240} step={2} suffix="px" />
            </Field>
            <Field label="名牌">
              <div className="stm-toggle-cell">
                <Toggle value={selectedStyle.showNamePlate} onChange={(v) => patchStyle({ showNamePlate: v })} />
                <span className="stm-hint">显示说话人名字</span>
              </div>
            </Field>
          </div>
        </>
      ) : (
        <div className="stm-hint">当前工程没有对话框样式，请先新建一个。</div>
      )}
    </div>
  );

  const renderUI = () => (
    <div className="stm-pane">
      <div className="stm-pane-title">界面</div>
      <div className="stm-pane-desc">编辑器外观相关设置，只影响工作区，不会写入成片。</div>

      <div className="stm-card">
        <div className="stm-card-head">
          <Icon name="eye" size={13} /> 预览
        </div>
        <div className="stm-setting-row">
          <div className="stm-setting-main">
            <div className="stm-setting-title">显示安全框</div>
            <div className="stm-setting-desc">在预览画面中叠加 5% 安全边距参考线，避免重要内容贴近画面边缘。</div>
          </div>
          <Toggle value={ui.showSafeArea} onChange={(v) => setUI({ showSafeArea: v })} />
        </div>
        <div className="stm-setting-row">
          <div className="stm-setting-main">
            <div className="stm-setting-title">跟随选中 Block</div>
            <div className="stm-setting-desc">在剧本或时间轴上选中 Block 时，预览自动跳到该时刻。</div>
          </div>
          <Toggle value={ui.followSelection} onChange={(v) => setUI({ followSelection: v })} />
        </div>
      </div>

      <div className="stm-card">
        <div className="stm-card-head">
          <Icon name="timeline" size={13} /> 时间轴
        </div>
        <div className="stm-setting-row">
          <div className="stm-setting-main">
            <div className="stm-setting-title">吸附对齐</div>
            <div className="stm-setting-desc">拖动 Block 时自动吸附到帧、相邻块与播放头；拖动时按住 Alt 可临时关闭。</div>
          </div>
          <Toggle value={project.settings.snap} onChange={(v) => setSettings({ snap: v })} />
        </div>
        <div className="stm-setting-row">
          <div className="stm-setting-main">
            <div className="stm-setting-title">显示时间轴</div>
            <div className="stm-setting-desc">隐藏时间轴可获得更大的剧本编辑区域。</div>
          </div>
          <Toggle value={ui.showTimeline} onChange={(v) => setUI({ showTimeline: v })} />
        </div>
        <div className="stm-setting-row">
          <div className="stm-setting-main">
            <div className="stm-setting-title">时间轴高度</div>
            <div className="stm-setting-desc">也可以在时间轴与剧本之间拖动分隔条调整。</div>
          </div>
          <div className="stm-slider-inline">
            <Slider
              value={ui.timelineHeight}
              onChange={(v) => setUI({ timelineHeight: Math.round(v) })}
              min={160}
              max={640}
              step={10}
            />
            <span className="mono stm-value">{ui.timelineHeight}px</span>
          </div>
        </div>
      </div>

      <div className="stm-card">
        <div className="stm-card-head">
          <Icon name="grid" size={13} /> 布局模式
        </div>
        <div className="stm-setting-row">
          <div className="stm-setting-main">
            <div className="stm-setting-title">工作区布局</div>
            <div className="stm-setting-desc">基础模式只保留剧本 + 预览；高级模式在右侧增加检查器，用于逐项调参。</div>
          </div>
          <Segmented
            value={ui.layout}
            options={[
              { value: 'basic', label: '基础' },
              { value: 'advanced', label: '高级' },
            ]}
            onChange={(v) => setUI({ layout: v })}
          />
        </div>
      </div>
    </div>
  );

  const renderStorage = () => (
    <div className="stm-pane">
      <div className="stm-pane-title">存储</div>
      <div className="stm-pane-desc">工程会自动保存到本机浏览器（IndexedDB），不上传任何服务器。导出的 JSON 可用于备份或在其它设备恢复。</div>

      <div className="stm-save-card">
        <div className="stm-save-dot" />
        <div className="stm-save-main">
          <div className="stm-save-title">自动保存已开启</div>
          <div className="stm-save-desc">
            每次修改后防抖写入浏览器本地存储
            {savedSize != null ? ` · 最近存档 ${fmtSize(savedSize)}` : ''}
          </div>
        </div>
        <span className="badge green">上次保存 {fmtSavedAt(savedAt)}</span>
      </div>

      <div className="stm-card">
        <div className="stm-card-head">
          <Icon name="file" size={13} /> 工程 JSON
        </div>
        <div className="stm-action">
          <div className="stm-action-icon">
            <Icon name="download" size={15} />
          </div>
          <div className="stm-action-main">
            <div className="stm-action-title">导出工程</div>
            <div className="stm-action-desc">
              下载完整工程 JSON（约 {fmtSize(currentJsonSize)}）。素材以本地引用记录，二进制文件不会内嵌。
            </div>
          </div>
          <Btn size="sm" icon="download" onClick={handleExportJson}>
            导出
          </Btn>
        </div>
        <div className="stm-action">
          <div className="stm-action-icon">
            <Icon name="upload" size={15} />
          </div>
          <div className="stm-action-main">
            <div className="stm-action-title">导入工程</div>
            <div className="stm-action-desc">选择之前导出的 .json 文件，导入会替换当前工程并清空撤销记录。</div>
          </div>
          <Btn size="sm" icon="upload" onClick={handleImportClick}>
            选择文件
          </Btn>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => void handleFileChange(e)} />
        </div>
      </div>

      <div className="stm-card stm-danger-card">
        <div className="stm-card-head">
          <Icon name="alert" size={13} /> 重置
        </div>
        <div className="stm-action">
          <div className="stm-action-icon danger">
            <Icon name="refresh" size={15} />
          </div>
          <div className="stm-action-main">
            <div className="stm-action-title">清空本地工程并重新载入示例</div>
            <div className="stm-action-desc">丢弃当前工程与本地素材缓存，载入内置示例工程。此操作不可撤销。</div>
          </div>
          <Btn size="sm" variant="danger" icon="trash" onClick={handleReset}>
            重置
          </Btn>
        </div>
      </div>
    </div>
  );

  const renderAbout = () => (
    <div className="stm-pane">
      <div className="stm-about-hero">
        <div className="stm-about-logo">G</div>
        <div>
          <div className="stm-about-name">GalMovie</div>
          <div className="stm-about-version">v0.1.0 · GalGame 风格视频制作工具</div>
        </div>
      </div>
      <p className="stm-about-para">
        GalMovie 把 GalGame 的「剧本 Block + 实时预览 + 检查器」编辑范式带进视频制作：用卡片写下对白与演出指令，
        时间轴负责节奏，舞台实时预览，最后一键录制为视频。
      </p>
      <p className="stm-about-para dim">
        编辑范式致敬 LetsGal Studio —— 剧本 Block、章节 / 差分表情 / 立绘 / 镜头 / 幕布 等概念都沿用了它的叫法与工作流，
        在此向原作者与社区致谢。
      </p>
      <div className="stm-about-badges">
        <span className="badge">React 18</span>
        <span className="badge">TypeScript</span>
        <span className="badge">Canvas 2D</span>
        <span className="badge">WebAudio</span>
        <span className="badge">MediaRecorder</span>
        <span className="badge">Vite</span>
        <span className="badge">zustand</span>
      </div>
      <div className="stm-card">
        <div className="stm-card-head">
          <Icon name="sparkles" size={13} /> 本地优先
        </div>
        <div className="stm-hint" style={{ lineHeight: 1.7 }}>
          所有工程、素材与随手保存都只留在这台电脑的浏览器里，不会上传。建议定期在「存储」页导出工程 JSON 备份。
        </div>
      </div>
      <div className="stm-about-actions">
        <Btn icon="keyboard" onClick={() => setUI({ modal: 'shortcuts' })}>
          查看快捷键
        </Btn>
        <Btn icon="star" onClick={() => switchTab('storage')}>
          管理本地存储
        </Btn>
      </div>
    </div>
  );

  return (
    <Modal
      title="设置"
      icon="settings"
      width={760}
      height={660}
      onClose={handleClose}
      footer={
        <>
          <span className="stm-foot-hint">
            <span className="stm-save-dot" /> {savedAt ? `自动保存 · ${fmtSavedAt(savedAt)}` : '设置即时生效'}
          </span>
          <div className="spacer" />
          <Btn variant="primary" onClick={handleClose}>
            完成
          </Btn>
        </>
      }
    >
      <div className="stm">
        <div className="stm-nav">
          {TABS.map((t) => (
            <button key={t.id} type="button" className={'stm-nav-item' + (tab === t.id ? ' on' : '')} onClick={() => switchTab(t.id)}>
              <Icon name={t.icon} size={14} />
              {t.label}
            </button>
          ))}
          <div className="stm-nav-foot">GalMovie · 本地工程</div>
        </div>
        <div className="stm-content scroll">
          {tab === 'project' && renderProject()}
          {tab === 'rhythm' && renderRhythm()}
          {tab === 'dialogue' && renderDialogue()}
          {tab === 'ui' && renderUI()}
          {tab === 'storage' && renderStorage()}
          {tab === 'about' && renderAbout()}
        </div>
      </div>
    </Modal>
  );
}
