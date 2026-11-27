import { create } from 'zustand';
import type {
  Asset,
  Block,
  BlockType,
  Character,
  CharacterSprite,
  DialogueStyle,
  DistanceScheme,
  LayoutPosition,
  Project,
} from '../types/project';
import { createBlock, createCharacter, createProject, estimateTextDuration, uid } from '../types/defaults';
import { saveProjectJson, saveAssetBlob, deleteAssetBlob } from '../utils/persist';

// ---------------------------------------------------------------------------
// 纯函数工具（组件里也常用）
// ---------------------------------------------------------------------------

export function blockEnd(b: Block): number {
  return b.start + Math.max(0, b.dur);
}

export function sortedBlocks(project: Project): Block[] {
  return [...project.blocks].sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
}

export function projectDuration(project: Project): number {
  let end = 0;
  for (const b of project.blocks) {
    const e = blockEnd(b);
    if (e > end) end = e;
  }
  return end;
}

export function findAsset(project: Project, id?: string): Asset | undefined {
  if (!id) return undefined;
  return project.assets.find((a) => a.id === id);
}

export function findCharacter(project: Project, id?: string): Character | undefined {
  if (!id) return undefined;
  return project.characters.find((c) => c.id === id);
}

export function findStyle(project: Project, id?: string): DialogueStyle {
  return project.dialogueStyles.find((s) => s.id === id) ?? project.dialogueStyles.find((s) => s.id === project.defaultStyleId) ?? project.dialogueStyles[0];
}

export function findDistance(project: Project, id?: string): DistanceScheme {
  return project.distances.find((d) => d.id === id) ?? project.distances[0];
}

export function findPosition(project: Project, distanceId: string | undefined, positionId: string | undefined): LayoutPosition {
  const d = findDistance(project, distanceId);
  return d.positions.find((p) => p.id === positionId) ?? d.positions[Math.floor(d.positions.length / 2)] ?? d.positions[0];
}

export type TrackCategory = 'script' | 'character' | 'camera' | 'scene' | 'audio' | 'fx';

export function blockCategory(b: Block): TrackCategory {
  switch (b.type) {
    case 'dialogue':
    case 'narration':
    case 'paragraph':
    case 'closeDialogue':
    case 'comment':
    case 'wait':
      return 'script';
    case 'showCharacter':
    case 'updateCharacter':
    case 'removeCharacter':
      return 'character';
    case 'camera':
      return 'camera';
    case 'scene':
      return 'scene';
    case 'sound':
    case 'stopSound':
      return 'audio';
    default:
      return 'fx';
  }
}

export function blockTrackId(b: Block): string {
  switch (b.type) {
    case 'dialogue':
    case 'narration':
    case 'paragraph':
    case 'closeDialogue':
    case 'comment':
    case 'wait':
      return 'script';
    case 'scene':
      return 'scene';
    case 'camera':
      return 'camera';
    case 'showCharacter':
    case 'updateCharacter':
    case 'removeCharacter':
      return `char:${b.characterId || 'none'}`;
    case 'sound':
      return b.soundKind === 'bgm' ? 'bgm' : b.soundKind === 'se' ? 'se' : 'voice';
    case 'stopSound':
      return 'bgm';
    default:
      return 'fx';
  }
}

export interface TrackDef {
  id: string;
  label: string;
  category: TrackCategory;
  color: string;
  characterId?: string;
  hint?: string;
}

const TRACK_COLORS: Record<TrackCategory, string> = {
  script: '#6f8dff',
  character: '#e48fd0',
  camera: '#56c7c9',
  scene: '#7fb069',
  audio: '#e0a34e',
  fx: '#a99cf5',
};

export function buildTracks(project: Project): TrackDef[] {
  const tracks: TrackDef[] = [{ id: 'script', label: '台本', category: 'script', color: TRACK_COLORS.script, hint: '对白 / 旁白 / 段落 / 等待' }];
  for (const c of project.characters) {
    tracks.push({
      id: `char:${c.id}`,
      label: c.name || '未命名角色',
      category: 'character',
      color: c.color || TRACK_COLORS.character,
      characterId: c.id,
      hint: '立绘上场 / 更新 / 退场',
    });
  }
  tracks.push({ id: 'camera', label: '镜头', category: 'camera', color: TRACK_COLORS.camera, hint: '推拉 / 偏移 / 震屏 / 滤镜' });
  tracks.push({ id: 'scene', label: '场景', category: 'scene', color: TRACK_COLORS.scene, hint: '背景与转场' });
  tracks.push({ id: 'bgm', label: 'BGM', category: 'audio', color: TRACK_COLORS.audio, hint: '背景音乐' });
  tracks.push({ id: 'se', label: '音效', category: 'audio', color: '#d8905a', hint: '音效 / 环境音' });
  tracks.push({ id: 'voice', label: '语音', category: 'audio', color: '#c9a227', hint: '配音' });
  tracks.push({ id: 'fx', label: '画面特效', category: 'fx', color: TRACK_COLORS.fx, hint: '幕布 / 粒子 / 插图 / 视频 / 浮字' });
  return tracks;
}

/** 由场景 block 派生左侧「场次」列表 */
export interface DerivedChapter {
  id: string;
  name: string;
  start: number;
  blockId?: string;
}
export function deriveChapters(project: Project): DerivedChapter[] {
  const out: DerivedChapter[] = [];
  const scenes = sortedBlocks(project).filter((b) => b.type === 'scene');
  if (scenes.length === 0 || (scenes[0] && scenes[0].start > 0.001)) {
    out.push({ id: 'ch-open', name: '开场', start: 0 });
  }
  scenes.forEach((s, i) => {
    out.push({ id: `ch-${s.id}`, name: `第 ${i + 1} 场`, start: s.start, blockId: s.id });
  });
  return out;
}

/** 文本 block 的自动时长 */
export function autoTextDuration(b: Block, project: Project): number {
  if (b.type !== 'dialogue' && b.type !== 'narration' && b.type !== 'paragraph') return b.dur;
  const speed = (b as any).textSpeed ?? (b.type === 'dialogue'
    ? findStyle(project, (b as any).styleId).textSpeed
    : project.settings.defaultTextSpeed);
  return estimateTextDuration((b as any).text, speed, (b as any).hold ?? 0.9, (b as any).holdMode ?? 'auto');
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export type PanelKind = 'chapters' | 'assets' | 'characters' | 'scenes' | 'settings';
export type ModalKind =
  | null
  | 'characters'
  | 'assets'
  | 'settings'
  | 'export'
  | 'shortcuts'
  | 'scenes'
  | 'about'
  | 'help';

export interface UIState {
  selectedBlockIds: string[];
  selectedCharacterId?: string;
  activePanel: PanelKind;
  panelOpen: boolean;
  modal: ModalKind;
  playing: boolean;
  playhead: number;
  /** 时间轴缩放：像素/秒 */
  zoom: number;
  timelineHeight: number;
  showTimeline: boolean;
  showSafeArea: boolean;
  layout: 'basic' | 'advanced';
  /** 预览是否跟随选中 block */
  followSelection: boolean;
  showInspector: boolean;
  toast: { id: string; text: string; kind: 'info' | 'ok' | 'warn' } | null;
  /** 正在原地编辑文字的 block */
  inlineEditId: string | null;
  /** 立绘快捷面板是否展开 */
  quickSprites: boolean;
  leftWidth: number;
  rightWidth: number;
}

export interface StoreState {
  project: Project;
  ui: UIState;
  past: Project[];
  future: Project[];
  dragSnapshot: Project | null;
  savedAt: number;

  // 工程
  replaceProject: (p: Project, opts?: { resetHistory?: boolean }) => void;
  newProject: (opts?: { demo?: boolean }) => void;
  renameProject: (name: string) => void;
  setCanvas: (patch: Partial<Project['canvas']>) => void;
  setSettings: (patch: Partial<Project['settings']>) => void;

  // Block
  addBlock: (type: BlockType, opts?: { start?: number; atSelection?: boolean; characterId?: string; select?: boolean }) => Block;
  insertBlocks: (blocks: Block[]) => void;
  updateBlock: <T extends Block>(id: string, patch: Partial<T>, opts?: { history?: boolean }) => void;
  updateBlocks: (ids: string[], patch: Partial<Block>) => void;
  removeBlocks: (ids: string[]) => void;
  duplicateBlocks: (ids: string[]) => void;
  moveBlockTime: (id: string, start: number, transient?: boolean) => void;
  resizeBlock: (id: string, dur: number, transient?: boolean) => void;
  setBlockTrack: (id: string, trackId: string) => void;
  toggleBlockEnabled: (ids: string[]) => void;
  reflowScript: () => void;

  // 角色 / 素材 / 样式 / 布局
  addCharacter: (c?: Partial<Character>) => Character;
  updateCharacter: (id: string, patch: Partial<Character>) => void;
  removeCharacter: (id: string) => void;
  addSprite: (characterId: string, sprite: Omit<CharacterSprite, 'id'> & { id?: string }) => CharacterSprite;
  updateSprite: (characterId: string, spriteId: string, patch: Partial<CharacterSprite>) => void;
  removeSprite: (characterId: string, spriteId: string) => void;
  reorderSprites: (characterId: string, from: number, to: number) => void;
  addAsset: (a: Asset, blob?: Blob) => void;
  updateAsset: (id: string, patch: Partial<Asset>) => void;
  removeAsset: (id: string) => void;
  setStyle: (id: string, patch: Partial<DialogueStyle>) => void;
  addStyle: (s: DialogueStyle) => void;
  removeStyle: (id: string) => void;
  setDefaultStyle: (id: string) => void;
  updateDistance: (id: string, patch: Partial<DistanceScheme>) => void;
  updatePosition: (distanceId: string, positionId: string, patch: Partial<LayoutPosition>) => void;
  addPosition: (distanceId: string) => void;
  removePosition: (distanceId: string, positionId: string) => void;
  addDistance: () => void;

  // 播放 / 选择 / UI
  setPlayhead: (t: number) => void;
  togglePlay: () => void;
  setPlaying: (v: boolean) => void;
  selectBlocks: (ids: string[], additive?: boolean) => void;
  setUI: (patch: Partial<UIState>) => void;
  toast: (text: string, kind?: 'info' | 'ok' | 'warn') => void;

  // 历史
  undo: () => void;
  redo: () => void;
  beginDrag: () => void;
  commitDrag: () => void;
  cancelDrag: () => void;
}

const HISTORY_LIMIT = 120;

let toastTimer: number | undefined;
let saveTimer: number | undefined;

function scheduleSave(project: Project) {
  if (saveTimer) window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    try {
      saveProjectJson(JSON.stringify(project)).catch(() => undefined);
    } catch {
      /* ignore */
    }
  }, 700);
}

function touch(project: Project): Project {
  return { ...project, updatedAt: Date.now() };
}

export const useStore = create<StoreState>((set, get) => {
  /** 带历史记录的项目变更 */
  const mutate = (fn: (p: Project) => Project, opts?: { history?: boolean; save?: boolean }) => {
    const state = get();
    const next = touch(fn(state.project));
    if (next === state.project) return;
    const history = opts?.history !== false;
    set({
      project: next,
      past: history ? [...state.past, state.project].slice(-HISTORY_LIMIT) : state.past,
      future: history ? [] : state.future,
      savedAt: Date.now(),
    });
    if (opts?.save !== false) scheduleSave(next);
  };

  const initialProject = createProject('未命名影片');

  return {
    project: initialProject,
    ui: {
      selectedBlockIds: [],
      selectedCharacterId: undefined,
      activePanel: 'chapters',
      panelOpen: true,
      modal: null,
      playing: false,
      playhead: 0,
      zoom: 90,
      timelineHeight: 300,
      showTimeline: true,
      showSafeArea: false,
      layout: 'advanced',
      followSelection: true,
      showInspector: true,
      toast: null,
      inlineEditId: null,
      quickSprites: true,
      leftWidth: 248,
      rightWidth: 428,
    },
    past: [],
    future: [],
    dragSnapshot: null,
    savedAt: 0,

    replaceProject: (p, opts) => {
      set({
        project: p,
        past: opts?.resetHistory ? [] : get().past,
        future: opts?.resetHistory ? [] : get().future,
        ui: { ...get().ui, playhead: 0, playing: false, selectedBlockIds: [] },
        savedAt: Date.now(),
      });
      scheduleSave(p);
    },
    newProject: (opts) => {
      const p = createProject('未命名影片');
      if (opts?.demo) {
        // 由 Demo 模块填充，避免此处循环依赖
        void import('../data/demo').then((m) => {
          get().replaceProject(m.buildDemoProject(), { resetHistory: true });
        });
        return;
      }
      get().replaceProject(p, { resetHistory: true });
    },
    renameProject: (name) => mutate((p) => ({ ...p, name })),

    setCanvas: (patch) => mutate((p) => ({ ...p, canvas: { ...p.canvas, ...patch } })),
    setSettings: (patch) => mutate((p) => ({ ...p, settings: { ...p.settings, ...patch } })),

    addBlock: (type, opts) => {
      const state = get();
      const p = state.project;
      const sel = state.ui.selectedBlockIds;
      let start = opts?.start;
      if (start === undefined) {
        if (opts?.atSelection !== false && sel.length === 1) {
          const s = p.blocks.find((b) => b.id === sel[0]);
          if (s) start = s.start + Math.max(s.dur, 0);
        }
        if (start === undefined) start = projectDuration(p);
      }
      const prevCharId =
        opts?.characterId ??
        state.ui.selectedCharacterId ??
        (sel.length === 1 ? (p.blocks.find((b) => b.id === sel[0]) as any)?.characterId : undefined);
      const block = createBlock(type, Math.max(0, start), { project: p, prevCharId: prevCharId || undefined });
      mutate((proj) => ({ ...proj, blocks: [...proj.blocks, block] }), { history: true });
      set({ ui: { ...get().ui, selectedBlockIds: opts?.select === false ? get().ui.selectedBlockIds : [block.id] } });
      return block;
    },

    insertBlocks: (blocks) => {
      if (!blocks.length) return;
      mutate((p) => ({ ...p, blocks: [...p.blocks, ...blocks] }));
      set({ ui: { ...get().ui, selectedBlockIds: blocks.map((b) => b.id) } });
    },

    updateBlock: (id, patch, opts) => {
      mutate(
        (p) => ({
          ...p,
          blocks: p.blocks.map((b) => {
            if (b.id !== id) return b;
            const nb = { ...b, ...patch } as Block;
            // 文本变化时自动重算时长（未手动锁定时）
            if (
              (nb.type === 'dialogue' || nb.type === 'narration' || nb.type === 'paragraph') &&
              !nb.durLocked &&
              (('text' in patch) || ('hold' in patch) || ('textSpeed' in patch) || ('holdMode' in patch))
            ) {
              nb.dur = autoTextDuration(nb, p);
            }
            return nb;
          }),
        }),
        { history: opts?.history },
      );
    },

    updateBlocks: (ids, patch) => {
      const set_ = new Set(ids);
      mutate((p) => ({ ...p, blocks: p.blocks.map((b) => (set_.has(b.id) ? ({ ...b, ...patch } as Block) : b)) }));
    },

    removeBlocks: (ids) => {
      const set_ = new Set(ids);
      mutate((p) => ({ ...p, blocks: p.blocks.filter((b) => !set_.has(b.id)) }));
      set({ ui: { ...get().ui, selectedBlockIds: [] } });
    },

    duplicateBlocks: (ids) => {
      const p = get().project;
      const picked = p.blocks.filter((b) => ids.includes(b.id)).sort((a, b) => a.start - b.start);
      if (!picked.length) return;
      const end = Math.max(...picked.map(blockEnd));
      const shift = Math.max(0.2, end - picked[0].start);
      const copies = picked.map((b) => ({ ...b, id: uid(b.type), start: b.start + shift }) as Block);
      mutate((proj) => ({ ...proj, blocks: [...proj.blocks, ...copies] }));
      set({ ui: { ...get().ui, selectedBlockIds: copies.map((c) => c.id) } });
    },

    moveBlockTime: (id, start, transient) => {
      if (transient) {
        set((s) => ({
          project: { ...s.project, blocks: s.project.blocks.map((b) => (b.id === id ? { ...b, start: Math.max(0, start) } : b)) },
        }));
      } else {
        mutate((p) => ({ ...p, blocks: p.blocks.map((b) => (b.id === id ? { ...b, start: Math.max(0, start) } : b)) }));
      }
    },

    resizeBlock: (id, dur, transient) => {
      const d = Math.max(0, dur);
      if (transient) {
        set((s) => ({
          project: {
            ...s.project,
            blocks: s.project.blocks.map((b) => (b.id === id ? { ...b, dur: d, durLocked: true } : b)),
          },
        }));
      } else {
        mutate((p) => ({
          ...p,
          blocks: p.blocks.map((b) => (b.id === id ? { ...b, dur: d, durLocked: true } : b)),
        }));
      }
    },

    setBlockTrack: (id, trackId) => {
      // 轨道由类型决定：角色轨可以改角色，音频轨可以改声音类型
      mutate((p) => ({
        ...p,
        blocks: p.blocks.map((b) => {
          if (b.id !== id) return b;
          if (b.type === 'sound' && (trackId === 'bgm' || trackId === 'se' || trackId === 'voice')) {
            return { ...b, soundKind: trackId } as Block;
          }
          if (b.type === 'showCharacter' || b.type === 'updateCharacter' || b.type === 'removeCharacter') {
            if (trackId.startsWith('char:')) return { ...b, characterId: trackId.slice(5) } as Block;
          }
          return b;
        }),
      }));
    },

    toggleBlockEnabled: (ids) => {
      const set_ = new Set(ids);
      const anyDisabled = get().project.blocks.some((b) => set_.has(b.id) && !b.enabled);
      mutate((p) => ({ ...p, blocks: p.blocks.map((b) => (set_.has(b.id) ? { ...b, enabled: anyDisabled } : b)) }));
    },

    reflowScript: () => {
      mutate((p) => {
        const ordered = [...p.blocks].sort((a, b) => a.start - b.start);
        let cursor = 0;
        const updated = ordered.map((b) => {
          const start = Math.max(cursor, b.start);
          const nb = { ...b, start } as Block;
          const advance = ['dialogue', 'narration', 'paragraph', 'wait', 'scene', 'camera', 'showCharacter', 'updateCharacter', 'removeCharacter', 'curtain', 'floatingText', 'illustration'].includes(b.type);
          if (advance) cursor = start + Math.max(nb.dur, 0.05) + p.settings.defaultGap;
          else if (nb.dur > 0) cursor = Math.max(cursor, start + nb.dur);
          return nb;
        });
        return { ...p, blocks: updated };
      });
    },

    // ---------------- 角色 ----------------
    addCharacter: (patch) => {
      const ch = createCharacter(patch?.name ?? `角色${get().project.characters.length + 1}`);
      const merged = { ...ch, ...patch, id: ch.id };
      mutate((p) => ({ ...p, characters: [...p.characters, merged] }));
      set({ ui: { ...get().ui, selectedCharacterId: merged.id } });
      return merged;
    },
    updateCharacter: (id, patch) => mutate((p) => ({ ...p, characters: p.characters.map((c) => (c.id === id ? { ...c, ...patch } : c)) })),
    removeCharacter: (id) =>
      mutate((p) => ({
        ...p,
        characters: p.characters.filter((c) => c.id !== id),
        blocks: p.blocks.map((b) =>
          (b.type === 'showCharacter' || b.type === 'updateCharacter' || b.type === 'removeCharacter') && b.characterId === id
            ? { ...b, characterId: '' }
            : b,
        ),
      })),
    addSprite: (characterId, sprite) => {
      const sp: CharacterSprite = { ...sprite, id: sprite.id ?? uid('spr') };
      mutate((p) => ({
        ...p,
        characters: p.characters.map((c) =>
          c.id === characterId
            ? { ...c, sprites: [...c.sprites, sp], defaultSpriteId: c.defaultSpriteId ?? sp.id }
            : c,
        ),
      }));
      return sp;
    },
    updateSprite: (characterId, spriteId, patch) =>
      mutate((p) => ({
        ...p,
        characters: p.characters.map((c) =>
          c.id === characterId
            ? { ...c, sprites: c.sprites.map((s) => (s.id === spriteId ? { ...s, ...patch } : s)) }
            : c,
        ),
      })),
    removeSprite: (characterId, spriteId) =>
      mutate((p) => ({
        ...p,
        characters: p.characters.map((c) => {
          if (c.id !== characterId) return c;
          const sprites = c.sprites.filter((s) => s.id !== spriteId);
          return { ...c, sprites, defaultSpriteId: c.defaultSpriteId === spriteId ? sprites[0]?.id : c.defaultSpriteId };
        }),
        blocks: p.blocks.map((b) =>
          (b.type === 'dialogue' || b.type === 'showCharacter' || b.type === 'updateCharacter') && 'spriteId' in b && b.spriteId === spriteId
            ? { ...b, spriteId: undefined }
            : b,
        ),
      })),
    reorderSprites: (characterId, from, to) =>
      mutate((p) => ({
        ...p,
        characters: p.characters.map((c) => {
          if (c.id !== characterId) return c;
          const sprites = [...c.sprites];
          const [m] = sprites.splice(from, 1);
          sprites.splice(to, 0, m);
          return { ...c, sprites };
        }),
      })),

    // ---------------- 素材 ----------------
    addAsset: (a, blob) => {
      mutate((p) => ({ ...p, assets: [...p.assets.filter((x) => x.id !== a.id), a] }));
      if (blob) void saveAssetBlob(a.id, blob);
    },
    updateAsset: (id, patch) => mutate((p) => ({ ...p, assets: p.assets.map((a) => (a.id === id ? { ...a, ...patch } : a)) })),
    removeAsset: (id) => {
      void deleteAssetBlob(id);
      mutate((p) => ({ ...p, assets: p.assets.filter((a) => a.id !== id) }));
    },

    // ---------------- 对话框样式 ----------------
    setStyle: (id, patch) =>
      mutate((p) => ({ ...p, dialogueStyles: p.dialogueStyles.map((s) => (s.id === id ? { ...s, ...patch } : s)) })),
    addStyle: (s) => mutate((p) => ({ ...p, dialogueStyles: [...p.dialogueStyles, s] })),
    removeStyle: (id) =>
      mutate((p) => ({
        ...p,
        dialogueStyles: p.dialogueStyles.filter((s) => s.id !== id),
        defaultStyleId: p.defaultStyleId === id ? p.dialogueStyles[0]?.id : p.defaultStyleId,
      })),
    setDefaultStyle: (id) => mutate((p) => ({ ...p, defaultStyleId: id })),

    // ---------------- 立绘布局 ----------------
    updateDistance: (id, patch) =>
      mutate((p) => ({ ...p, distances: p.distances.map((d) => (d.id === id ? { ...d, ...patch } : d)) })),
    updatePosition: (distanceId, positionId, patch) =>
      mutate((p) => ({
        ...p,
        distances: p.distances.map((d) =>
          d.id === distanceId ? { ...d, positions: d.positions.map((pos) => (pos.id === positionId ? { ...pos, ...patch } : pos)) } : d,
        ),
      })),
    addPosition: (distanceId) =>
      mutate((p) => ({
        ...p,
        distances: p.distances.map((d) =>
          d.id === distanceId
            ? { ...d, positions: [...d.positions, { id: uid('pos'), name: `位置${d.positions.length + 1}`, x: 0.5, y: 0.5 }] }
            : d,
        ),
      })),
    removePosition: (distanceId, positionId) =>
      mutate((p) => ({
        ...p,
        distances: p.distances.map((d) =>
          d.id === distanceId && d.positions.length > 1
            ? { ...d, positions: d.positions.filter((pos) => pos.id !== positionId) }
            : d,
        ),
      })),
    addDistance: () =>
      mutate((p) => ({
        ...p,
        distances: [...p.distances, { id: uid('dist'), name: `距离${p.distances.length + 1}`, scale: 1, positions: [{ id: uid('pos'), name: '中', x: 0.5, y: 0.5 }] }],
      })),

    // ---------------- 播放 / UI ----------------
    setPlayhead: (t) => set((s) => ({ ui: { ...s.ui, playhead: Math.max(0, t) } })),
    togglePlay: () => set((s) => ({ ui: { ...s.ui, playing: !s.ui.playing } })),
    setPlaying: (v) => set((s) => ({ ui: { ...s.ui, playing: v } })),
    selectBlocks: (ids, additive) =>
      set((s) => {
        let next = ids;
        if (additive) {
          const cur = new Set(s.ui.selectedBlockIds);
          for (const id of ids) {
            if (cur.has(id)) cur.delete(id);
            else cur.add(id);
          }
          next = [...cur];
        }
        const first = next.length === 1 ? s.project.blocks.find((b) => b.id === next[0]) : undefined;
        return {
          ui: {
            ...s.ui,
            selectedBlockIds: next,
            selectedCharacterId: first && 'characterId' in first ? (first as any).characterId || s.ui.selectedCharacterId : s.ui.selectedCharacterId,
          },
        };
      }),
    setUI: (patch) => set((s) => ({ ui: { ...s.ui, ...patch } })),
    toast: (text, kind = 'info') => {
      if (toastTimer) window.clearTimeout(toastTimer);
      const id = uid('toast');
      set((s) => ({ ui: { ...s.ui, toast: { id, text, kind } } }));
      toastTimer = window.setTimeout(() => {
        set((s) => ({ ui: { ...s.ui, toast: s.ui.toast?.id === id ? null : s.ui.toast } }));
      }, 2600);
    },

    // ---------------- 历史 ----------------
    undo: () => {
      const { past, project, future } = get();
      if (!past.length) return;
      const prev = past[past.length - 1];
      set({ project: prev, past: past.slice(0, -1), future: [project, ...future].slice(0, HISTORY_LIMIT) });
      scheduleSave(prev);
    },
    redo: () => {
      const { future, project, past } = get();
      if (!future.length) return;
      const next = future[0];
      set({ project: next, future: future.slice(1), past: [...past, project].slice(-HISTORY_LIMIT) });
      scheduleSave(next);
    },
    beginDrag: () => set({ dragSnapshot: get().project }),
    commitDrag: () => {
      const { dragSnapshot, project } = get();
      if (dragSnapshot && dragSnapshot !== project) {
        set((s) => ({ past: [...s.past, dragSnapshot].slice(-HISTORY_LIMIT), future: [], dragSnapshot: null }));
        scheduleSave(project);
      } else {
        set({ dragSnapshot: null });
      }
    },
    cancelDrag: () => {
      const snap = get().dragSnapshot;
      if (snap) set({ project: snap, dragSnapshot: null });
    },
  };
});

// ---------------------------------------------------------------------------
// 选择器
// ---------------------------------------------------------------------------

export const selectSelectedBlocks = (s: StoreState): Block[] => {
  const set_ = new Set(s.ui.selectedBlockIds);
  return s.project.blocks.filter((b) => set_.has(b.id));
};

export const selectPrimaryBlock = (s: StoreState): Block | undefined => {
  const ids = s.ui.selectedBlockIds;
  if (!ids.length) return undefined;
  return s.project.blocks.find((b) => b.id === ids[ids.length - 1]);
};

export function getBlockById(project: Project, id?: string): Block | undefined {
  if (!id) return undefined;
  return project.blocks.find((b) => b.id === id);
}

/** 给组件用的便捷 actions 引用（避免每次写 useStore(s => s.xxx)） */
export const actions = () => useStore.getState();
