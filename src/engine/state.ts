import type {
  Block,
  CameraBlock,
  Character,
  CurtainBlock,
  DialogueBlock,
  Easing,
  FloatingTextBlock,
  IllustrationBlock,
  NarrationBlock,
  ParagraphBlock,
  ParticleBlock,
  ParticlePreset,
  Project,
  SceneBlock,
  ShowCharacterBlock,
  SoundBlock,
  SoundKind,
  TextAnim,
  TransitionType,
  UpdateCharacterBlock,
  VideoBlock,
} from '../types/project';
import { findCharacter, findDistance, findPosition, findStyle, sortedBlocks } from '../store/useProject';

// ---------------------------------------------------------------------------
// 状态类型
// ---------------------------------------------------------------------------

export interface CharacterState {
  characterId: string;
  spriteId?: string;
  x: number;
  y: number;
  scale: number;
  opacity: number;
  flip: boolean;
  layer: number;
  /** 入场进度 0..1 */
  enter: number;
}

export interface BackgroundState {
  assetId?: string;
  prevAssetId?: string;
  transition: TransitionType;
  /** 0..1 转场进度 */
  progress: number;
  color: string;
}

export interface CameraState {
  zoom: number;
  x: number;
  y: number;
  rotate: number;
  blur: number;
  brightness: number;
  contrast: number;
  saturation: number;
  hue: number;
  shakeX: number;
  shakeY: number;
}

export interface DialogueState {
  blockId: string;
  kind: 'dialogue' | 'narration';
  characterId?: string;
  name: string;
  text: string;
  shown: number;
  styleId?: string;
  avatarSpriteId?: string;
  alpha: number;
  /** 打字是否完成 */
  typingDone: boolean;
}

export interface ParagraphState {
  blockId: string;
  text: string;
  styleId?: string;
  alpha: number;
}

export interface SoundState {
  blockId: string;
  assetId: string;
  kind: SoundKind;
  /** 该声音在素材内的播放位置（秒） */
  offset: number;
  /** 音量系数（含淡入淡出） */
  gain: number;
  loop: boolean;
  label?: string;
}

export interface ParticleState {
  blockId: string;
  preset: ParticlePreset;
  density: number;
  speed: number;
  wind: number;
  opacity: number;
  color?: string;
  alpha: number;
  /** 已经持续的秒数，用于粒子随机种子 */
  age: number;
}

export interface CurtainState {
  /** 0..1，1 = 全黑 */
  amount: number;
  color: string;
}

export interface VideoState {
  blockId: string;
  assetId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
  volume: number;
  loop: boolean;
  /** 相对视频开头的本地时间 */
  localTime: number;
}

export interface IllustrationState {
  blockId: string;
  assetId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
}

export interface FloatTextState {
  blockId: string;
  text: string;
  x: number;
  y: number;
  size: number;
  color: string;
  strokeColor: string;
  strokeWidth: number;
  fontFamily: string;
  align: 'left' | 'center' | 'right';
  rotate: number;
  alpha: number;
  /** 次要动效参数：位移（归一化）与模糊量 */
  offsetY: number;
  blur: number;
}

export interface MaskState {
  blockId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  feather: number;
  shape: 'rect' | 'ellipse';
  invert: boolean;
  alpha: number;
}

export interface RenderState {
  time: number;
  bg: BackgroundState;
  characters: CharacterState[];
  camera: CameraState;
  dialogue?: DialogueState;
  paragraph?: ParagraphState;
  sounds: SoundState[];
  particles: ParticleState[];
  curtain: CurtainState;
  videos: VideoState[];
  illustrations: IllustrationState[];
  floatTexts: FloatTextState[];
  masks: MaskState[];
  currentBlockId?: string;
}

// ---------------------------------------------------------------------------
// 数学工具
// ---------------------------------------------------------------------------

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

const EASE: Record<Easing, (t: number) => number> = {
  linear: (t) => t,
  easeIn: (t) => t * t,
  easeOut: (t) => 1 - (1 - t) * (1 - t),
  easeInOut: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  easeOutBack: (t) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
};

export function ease(kind: Easing | undefined, t: number): number {
  return (EASE[kind ?? 'easeInOut'] ?? EASE.easeInOut)(clamp01(t));
}

/** 文本动效的位移/透明度/模糊 */
export function textAnim(kind: TextAnim, progress: number, dir: 1 | -1): { alpha: number; offsetY: number; blur: number; scale: number } {
  const p = clamp01(progress);
  switch (kind) {
    case 'none':
      return { alpha: 1, offsetY: 0, blur: 0, scale: 1 };
    case 'fade':
      return { alpha: p, offsetY: 0, blur: 0, scale: 1 };
    case 'floatUp':
      return { alpha: p, offsetY: dir * (1 - p) * 0.06, blur: 0, scale: 1 };
    case 'floatDown':
      return { alpha: p, offsetY: -dir * (1 - p) * 0.06, blur: 0, scale: 1 };
    case 'zoom':
      return { alpha: p, offsetY: 0, blur: 0, scale: 0.82 + 0.18 * p };
    case 'blur':
      return { alpha: p, offsetY: 0, blur: (1 - p) * 10, scale: 1 };
    default:
      return { alpha: p, offsetY: 0, blur: 0, scale: 1 };
  }
}

// ---------------------------------------------------------------------------
// 主计算：给定时间 t，推导出舞台状态
// ---------------------------------------------------------------------------

function defaultCamera(): CameraState {
  return { zoom: 1, x: 0, y: 0, rotate: 0, blur: 0, brightness: 1, contrast: 1, saturation: 1, hue: 0, shakeX: 0, shakeY: 0 };
}

function characterTransform(
  project: Project,
  ch: Character,
  opts: { distanceId?: string; positionId?: string; x?: number; y?: number; scale?: number },
): { x: number; y: number; scale: number } {
  const dist = findDistance(project, opts.distanceId ?? ch.defaultDistanceId);
  const pos = findPosition(project, dist.id, opts.positionId ?? ch.defaultPositionId);
  const base = ch.baseHeightRatio;
  return {
    x: opts.x ?? pos.x,
    y: opts.y ?? pos.y,
    scale: (opts.scale ?? 1) * base * dist.scale,
  };
}

function spriteOf(ch: Character | undefined, spriteId?: string) {
  if (!ch) return undefined;
  if (spriteId) {
    const s = ch.sprites.find((x) => x.id === spriteId);
    if (s) return s;
  }
  if (ch.defaultSpriteId) {
    const s = ch.sprites.find((x) => x.id === ch.defaultSpriteId);
    if (s) return s;
  }
  return ch.sprites[0];
}

function resolveSpriteHeight(ch: Character, spriteId: string | undefined): number {
  const sp = spriteOf(ch, spriteId);
  return sp?.heightRatio ?? 1;
}

function applyCameraTarget(cam: CameraState, b: CameraBlock, progress: number) {
  const p = ease(b.params.easing, progress);
  const target = b.reset
    ? defaultCamera()
    : {
        ...defaultCamera(),
        zoom: b.params.zoom,
        x: b.params.x,
        y: b.params.y,
        rotate: b.params.rotate,
        blur: b.params.blur,
        brightness: b.params.brightness,
        contrast: b.params.contrast,
        saturation: b.params.saturation,
        hue: b.params.hue,
      };
  cam.zoom = lerp(cam.zoom, target.zoom, p);
  cam.x = lerp(cam.x, target.x, p);
  cam.y = lerp(cam.y, target.y, p);
  cam.rotate = lerp(cam.rotate, target.rotate, p);
  cam.blur = lerp(cam.blur, target.blur, p);
  cam.brightness = lerp(cam.brightness, target.brightness, p);
  cam.contrast = lerp(cam.contrast, target.contrast, p);
  cam.saturation = lerp(cam.saturation, target.saturation, p);
  cam.hue = lerp(cam.hue, target.hue, p);
  // 震屏：强度随时间衰减，正弦抖动
  const shake = b.reset ? 0 : b.params.shake;
  if (shake > 0 && progress < 1) {
    const remain = 1 - progress;
    cam.shakeX = Math.sin(progress * 90) * shake * remain;
    cam.shakeY = Math.cos(progress * 74) * shake * remain * 0.7;
  } else {
    cam.shakeX = 0;
    cam.shakeY = 0;
  }
}

function sceneTransition(b: SceneBlock, t: number): number {
  if (b.transition === 'cut' || b.transitionDur <= 0) return 1;
  return clamp01((t - b.start) / b.transitionDur);
}

function soundGainAt(b: SoundBlock, t: number): number {
  let g = b.volume;
  const local = t - b.start;
  if (b.fadeIn > 0) g *= clamp01(local / b.fadeIn);
  if (b.dur > 0) {
    const remain = b.start + b.dur - t;
    if (b.fadeOut > 0 && remain < b.fadeOut) g *= clamp01(remain / b.fadeOut);
    else if (remain <= 0) g = 0;
  }
  return Math.max(0, g);
}

/** 某条声音在素材内的播放位置 */
function soundOffsetAt(b: SoundBlock, t: number): number {
  const local = t - b.start + b.startOffset;
  if (b.loop && b.dur > 0) return local;
  return local;
}

export function matchesStop(stop: Block, sound: SoundBlock): boolean {
  if (stop.type !== 'stopSound') return false;
  if (stop.target === 'all') return true;
  return stop.target === sound.id || stop.target === sound.soundKind;
}

export interface ComputeOptions {
  /** 是否计算声音（导出视频时关闭更省） */
  withAudio?: boolean;
}

export function computeState(project: Project, time: number, _opts: ComputeOptions = {}): RenderState {
  const t = Math.max(0, time);
  const blocks = sortedBlocks(project).filter((b) => b.enabled);
  const state: RenderState = {
    time: t,
    bg: { transition: 'cut', progress: 1, color: project.defaultBgColor },
    characters: [],
    camera: defaultCamera(),
    sounds: [],
    particles: [],
    curtain: { amount: 0, color: '#000000' },
    videos: [],
    illustrations: [],
    floatTexts: [],
    masks: [],
  };
  const charMap = new Map<string, CharacterState>();
  let dialogueHidden = false;
  let paragraph: ParagraphState | undefined;
  let curtainBase = 0;
  let curtainBlock: CurtainBlock | undefined;
  let activeDialogueBlock: Block | undefined;
  let lastBlockId: string | undefined;

  const upsertChar = (id: string) => {
    let c = charMap.get(id);
    if (!c) {
      const ch = findCharacter(project, id);
      if (!ch) return undefined;
      const tr = characterTransform(project, ch, {});
      c = {
        characterId: id,
        spriteId: ch.defaultSpriteId ?? ch.sprites[0]?.id,
        x: tr.x,
        y: tr.y,
        scale: tr.scale,
        opacity: 1,
        flip: ch.flip,
        layer: 0,
        enter: 1,
      };
      charMap.set(id, c);
    }
    return c;
  };

  for (const b of blocks) {
    if (b.start > t + 1e-9) break;
    lastBlockId = b.id;
    const local = t - b.start;
    const inProgress = b.dur > 0 ? clamp01(local / b.dur) : 1;

    switch (b.type) {
      case 'scene': {
        const sb = b as SceneBlock;
        const progress = sceneTransition(sb, t);
        if (progress < 1 || state.bg.assetId !== sb.bgAssetId) {
          state.bg.prevAssetId = state.bg.assetId;
          state.bg.assetId = sb.bgAssetId;
        }
        state.bg.transition = sb.transition;
        state.bg.progress = progress;
        if (!sb.bgAssetId) state.bg.color = sb.color;
        break;
      }
      case 'showCharacter': {
        const sb = b as ShowCharacterBlock;
        const ch = findCharacter(project, sb.characterId);
        if (!ch) break;
        const tr = characterTransform(project, ch, {
          distanceId: sb.distanceId,
          positionId: sb.positionId,
          x: sb.x,
          y: sb.y,
          scale: sb.scale,
        });
        const enterP = sb.enterDur > 0 ? clamp01(local / sb.enterDur) : 1;
        const e = ease('easeOut', enterP);
        const prev = charMap.get(ch.id);
        const st: CharacterState = {
          characterId: ch.id,
          spriteId: sb.spriteId ?? prev?.spriteId ?? ch.defaultSpriteId ?? ch.sprites[0]?.id,
          x: tr.x,
          y: tr.y,
          scale: tr.scale,
          opacity: (sb.opacity ?? 1) * (sb.enter === 'fade' ? e : 1),
          flip: sb.flip ?? ch.flip,
          layer: sb.layer ?? 0,
          enter: e,
        };
        if (sb.enter === 'fromLeft') st.x = lerp(-0.4, tr.x, e);
        if (sb.enter === 'fromRight') st.x = lerp(1.4, tr.x, e);
        if (sb.enter === 'fromBottom') st.y = lerp(1.5, tr.y, e);
        if (sb.enter === 'fromTop') st.y = lerp(-0.5, tr.y, e);
        if (sb.enter === 'zoom') st.scale = tr.scale * (0.86 + 0.14 * e);
        charMap.set(ch.id, st);
        break;
      }
      case 'updateCharacter': {
        const ub = b as UpdateCharacterBlock;
        const ch = findCharacter(project, ub.characterId);
        if (!ch) break;
        const cur = upsertChar(ch.id);
        if (!cur) break;
        const p = ease(ub.easing, inProgress);
        const tr = characterTransform(project, ch, {
          distanceId: ub.distanceId,
          positionId: ub.positionId,
          x: ub.x,
          y: ub.y,
          scale: ub.scale,
        });
        // 起点 = 处理本条之前的立绘状态
        const from = { x: cur.x, y: cur.y, scale: cur.scale, opacity: cur.opacity };
        // 目标值：只有显式给出的字段才变化
        const targetX = ub.x !== undefined || ub.positionId !== undefined || ub.distanceId !== undefined ? tr.x : from.x;
        const targetY = ub.y !== undefined || ub.positionId !== undefined || ub.distanceId !== undefined ? tr.y : from.y;
        const targetScale = ub.scale !== undefined || ub.positionId !== undefined || ub.distanceId !== undefined ? tr.scale : from.scale;
        cur.x = lerp(from.x, targetX, p);
        cur.y = lerp(from.y, targetY, p);
        cur.scale = lerp(from.scale, targetScale, p);
        cur.opacity = lerp(from.opacity, ub.opacity ?? from.opacity, p);
        if (ub.spriteId) cur.spriteId = ub.spriteId;
        if (ub.flip !== undefined) cur.flip = ub.flip;
        if (ub.layer !== undefined) cur.layer = ub.layer;
        break;
      }
      case 'removeCharacter': {
        const rb = b as any;
        const cur = charMap.get(rb.characterId);
        if (!cur) break;
        const p = rb.exitDur > 0 ? clamp01(local / rb.exitDur) : 1;
        const e = ease('easeIn', p);
        if (rb.exit === 'fade') cur.opacity = lerp(cur.opacity, 0, e);
        else if (rb.exit === 'fromLeft' || rb.exit === 'fromRight') cur.x = lerp(cur.x, cur.x + (rb.exit === 'fromLeft' ? -0.5 : 0.5), e);
        else if (rb.exit === 'fromBottom') cur.y = lerp(cur.y, 1.5, e);
        else if (rb.exit === 'zoom') cur.scale = lerp(cur.scale, cur.scale * 0.8, e);
        if (p >= 1) charMap.delete(rb.characterId);
        break;
      }
      case 'camera': {
        const cb = b as CameraBlock;
        applyCameraTarget(state.camera, cb, inProgress);
        break;
      }
      case 'dialogue':
      case 'narration': {
        const db = b as DialogueBlock | NarrationBlock;
        let ch: Character | undefined;
        let spriteId: string | undefined;
        if (db.type === 'dialogue') {
          const d = db as DialogueBlock;
          ch = findCharacter(project, d.characterId);
          spriteId = d.spriteId;
          // 自动立绘：说话时角色自动上场 / 切换差分
          if (ch) {
            const cur = upsertChar(ch.id);
            if (cur) {
              if (spriteId) cur.spriteId = spriteId;
              else if (!cur.spriteId) cur.spriteId = ch.defaultSpriteId ?? ch.sprites[0]?.id;
            }
          }
        }
        dialogueHidden = false;
        const style = findStyle(project, db.styleId);
        const speed = (db.textSpeed ?? style.textSpeed) * ((db as any).speedMul ?? 1);
        const chars = [...db.text];
        const typeDur = chars.length / Math.max(1, speed);
        const shown = typeDur > 0 ? Math.min(chars.length, Math.floor(local * Math.max(1, speed))) : chars.length;
        activeDialogueBlock = b;
        state.dialogue = {
          blockId: b.id,
          kind: db.type,
          characterId: ch?.id,
          name: ch?.name ?? '',
          text: db.text,
          shown: t >= b.start + typeDur ? chars.length : Math.max(0, shown),
          styleId: db.styleId,
          avatarSpriteId: spriteId ?? ch?.defaultSpriteId ?? ch?.sprites[0]?.id,
          alpha: 1,
          typingDone: t >= b.start + typeDur,
        };
        break;
      }
      case 'paragraph': {
        const pb = b as ParagraphBlock;
        const active = t <= b.start + Math.max(0.1, b.dur);
        const fade = 0.25;
        const alpha = active ? Math.min(1, Math.min(local / fade, (b.start + b.dur - t) / fade + 0.2)) : 0;
        if (alpha > 0) {
          dialogueHidden = true;
          paragraph = {
            blockId: b.id,
            text: pb.text,
            styleId: pb.styleId,
            alpha: Math.max(0, alpha),
          };
        }
        break;
      }
      case 'closeDialogue': {
        dialogueHidden = true;
        state.dialogue = undefined;
        break;
      }
      case 'sound': {
        const sb = b as SoundBlock;
        if (!sb.assetId) break;
        if (b.dur > 0 && local > b.dur) break;
        // 检查之后是否有停止它的指令
        const stopped = blocks.some((x) => x.start > b.start && x.start <= t && matchesStop(x, sb));
        if (stopped) break;
        state.sounds.push({
          blockId: b.id,
          assetId: sb.assetId,
          kind: sb.soundKind,
          offset: soundOffsetAt(sb, t),
          gain: soundGainAt(sb, t),
          loop: sb.loop,
          label: sb.label,
        });
        break;
      }
      case 'particle': {
        const pb = b as ParticleBlock;
        if (!b.enabled) break;
        const limited = pb.holdDur != null;
        if (limited && local > (pb.holdDur ?? 0)) break;
        const alpha = limited ? Math.min(1, Math.max(0, Math.min(local / 0.5, ((pb.holdDur ?? 0) - local) / 0.5))) : 1;
        state.particles.push({
          blockId: b.id,
          preset: pb.preset,
          density: pb.density,
          speed: pb.speed,
          wind: pb.wind,
          opacity: pb.opacity,
          color: pb.color,
          alpha,
          age: local,
        });
        break;
      }
      case 'curtain': {
        const cb = b as CurtainBlock;
        curtainBlock = cb;
        if (cb.action === 'close') {
          curtainBase = cb.closeDur > 0 ? clamp01(local / cb.closeDur) : 1;
        } else if (cb.action === 'open') {
          curtainBase = 1 - (cb.openDur > 0 ? clamp01(local / cb.openDur) : 1);
        } else {
          // 合上再打开
          const closeEnd = cb.closeDur;
          if (local < closeEnd) curtainBase = cb.closeDur > 0 ? clamp01(local / closeEnd) : 1;
          else curtainBase = 1 - (cb.openDur > 0 ? clamp01((local - closeEnd) / cb.openDur) : 1);
        }
        state.curtain = { amount: clamp01(curtainBase), color: cb.color };
        break;
      }
      case 'video': {
        const vb = b as VideoBlock;
        if (!vb.assetId) break;
        if (local < 0) break;
        if (vb.holdDur != null && local > vb.holdDur) break;
        const alpha = vb.holdDur != null ? Math.min(1, Math.min(local / 0.3, (vb.holdDur - local) / 0.3 + 0.2)) : 1;
        state.videos.push({
          blockId: b.id,
          assetId: vb.assetId,
          x: vb.x,
          y: vb.y,
          width: vb.width,
          height: vb.height,
          opacity: vb.opacity * Math.max(0, Math.min(1, alpha)),
          volume: vb.volume,
          loop: vb.loop,
          localTime: local,
        });
        break;
      }
      case 'illustration': {
        const ib = b as IllustrationBlock;
        if (!ib.assetId) break;
        if (ib.holdDur != null && local > ib.holdDur) break;
        let alpha = 1;
        const pa = ib.enterDur > 0 ? clamp01(local / ib.enterDur) : 1;
        alpha = pa;
        if (ib.holdDur != null) {
          const outStart = ib.holdDur - ib.exitDur;
          if (local > outStart && ib.exitDur > 0) alpha *= clamp01((ib.holdDur - local) / ib.exitDur);
          else if (local > ib.holdDur) alpha = 0;
        }
        const e = ease('easeOut', pa);
        let x = ib.x;
        let y = ib.y;
        if (ib.enter === 'fromBottom') y = lerp(ib.y + 0.2, ib.y, e);
        if (ib.enter === 'fromTop') y = lerp(ib.y - 0.2, ib.y, e);
        if (ib.enter === 'fromLeft') x = lerp(ib.x - 0.3, ib.x, e);
        if (ib.enter === 'fromRight') x = lerp(ib.x + 0.3, ib.x, e);
        state.illustrations.push({
          blockId: b.id,
          assetId: ib.assetId,
          x,
          y,
          width: ib.width,
          height: ib.height,
          opacity: ib.opacity * Math.max(0, alpha),
        });
        break;
      }
      case 'floatingText': {
        const fb = b as FloatingTextBlock;
        const total = fb.enterDur + fb.holdDur + fb.exitDur;
        if (local > total) break;
        let alpha = 1;
        let offsetY = 0;
        let blur = 0;
        if (local < fb.enterDur) {
          const r = textAnim(fb.enter, fb.enterDur > 0 ? local / fb.enterDur : 1, 1);
          alpha *= r.alpha;
          offsetY += r.offsetY;
          blur = r.blur;
        } else if (local > fb.enterDur + fb.holdDur) {
          const p = (local - fb.enterDur - fb.holdDur) / Math.max(0.001, fb.exitDur);
          const r = textAnim(fb.exit, 1 - p, -1);
          alpha *= r.alpha;
          offsetY += r.offsetY;
          blur = r.blur;
        }
        state.floatTexts.push({
          blockId: b.id,
          text: fb.text,
          x: fb.x,
          y: fb.y,
          size: fb.size,
          color: fb.color,
          strokeColor: fb.strokeColor,
          strokeWidth: fb.strokeWidth,
          fontFamily: fb.fontFamily,
          align: fb.align,
          rotate: fb.rotate,
          alpha: Math.max(0, alpha) * fb.opacity,
          offsetY,
          blur,
        });
        break;
      }
      default:
        break;
    }
  }

  // 段落覆盖：段落期间隐藏对话框
  if (paragraph) {
    state.paragraph = paragraph;
    state.dialogue = undefined;
  } else if (dialogueHidden) {
    state.dialogue = undefined;
  } else if (activeDialogueBlock && state.dialogue) {
    // 对白结束后保留文本框（直到关闭对话框或下一段场景）
    state.dialogue.alpha = 1;
  }

  state.characters = [...charMap.values()]
    .filter((c) => c.opacity > 0.001)
    .sort((a, b) => a.layer - b.layer || a.characterId.localeCompare(b.characterId));

  state.currentBlockId = lastBlockId;

  // 震屏在没有 camera block 覆盖时归零
  return state;
}

/** 影片总时长 */
export function totalDuration(project: Project): number {
  let end = 0;
  for (const b of project.blocks) {
    if (!b.enabled) continue;
    let e = b.start + b.dur;
    if (b.type === 'floatingText') e = b.start + b.enterDur + b.holdDur + b.exitDur;
    if (b.type === 'illustration' && b.holdDur != null) e = b.start + b.holdDur;
    if (e > end) end = e;
  }
  return end;
}

/** 让时间对齐到帧 */
export function snapToFrame(t: number, fps: number): number {
  return Math.round(t * fps) / fps;
}

/** 给定角色当前 sprite 的高度比例 */
export function spriteHeightRatio(project: Project, characterId: string, spriteId?: string): number {
  const ch = findCharacter(project, characterId);
  if (!ch) return 1;
  return resolveSpriteHeight(ch, spriteId);
}
