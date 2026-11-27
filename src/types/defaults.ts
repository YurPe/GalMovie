import type {
  Block,
  BlockType,
  Character,
  DialogueStyle,
  DistanceScheme,
  Project,
  ProjectSettings,
} from './project';

export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`;
}

export const DEFAULT_SETTINGS: ProjectSettings = {
  masterVolume: 0.9,
  defaultTextSpeed: 22,
  defaultGap: 0.12,
  defaultHold: 0.9,
  snap: true,
  zoom: 90,
  showSafeArea: false,
};

export function defaultDistances(): DistanceScheme[] {
  const pos = (id: string, name: string, x: number, y: number) => ({ id, name, x, y });
  return [
    {
      id: 'far',
      name: '远',
      scale: 0.72,
      positions: [
        pos('far-left', '左', 0.2, 0.5),
        pos('far-lmid', '左中', 0.36, 0.5),
        pos('far-center', '中', 0.5, 0.5),
        pos('far-rmid', '右中', 0.64, 0.5),
        pos('far-right', '右', 0.8, 0.5),
      ],
    },
    {
      id: 'mid',
      name: '中',
      scale: 1,
      positions: [
        pos('mid-left', '左', 0.22, 0.5),
        pos('mid-lmid', '左中', 0.37, 0.5),
        pos('mid-center', '中', 0.5, 0.5),
        pos('mid-rmid', '右中', 0.63, 0.5),
        pos('mid-right', '右', 0.78, 0.5),
      ],
    },
    {
      id: 'near',
      name: '近',
      scale: 1.38,
      positions: [
        pos('near-left', '左', 0.24, 0.5),
        pos('near-lmid', '左中', 0.38, 0.5),
        pos('near-center', '中', 0.5, 0.5),
        pos('near-rmid', '右中', 0.62, 0.5),
        pos('near-right', '右', 0.76, 0.5),
      ],
    },
  ];
}

export function defaultDialogueStyles(): DialogueStyle[] {
  return [
    {
      id: 'style-classic',
      name: '经典',
      boxColor: 'rgba(16, 20, 38, 0.82)',
      borderColor: 'rgba(150, 180, 255, 0.35)',
      borderWidth: 1.5,
      radius: 16,
      marginX: 0.06,
      marginBottom: 0.05,
      height: 0.2,
      textColor: '#f5f7ff',
      nameColor: '#a8c2ff',
      fontSize: 30,
      nameFontSize: 23,
      fontFamily: '"Source Han Sans SC", "Noto Sans SC", "Microsoft YaHei", sans-serif',
      textSpeed: 22,
      showNamePlate: true,
      showAvatar: true,
      avatarSize: 96,
      opacity: 1,
      padding: 26,
      lineHeight: 1.6,
    },
    {
      id: 'style-soft',
      name: '柔光',
      boxColor: 'rgba(255, 250, 245, 0.9)',
      borderColor: 'rgba(255, 200, 210, 0.9)',
      borderWidth: 2,
      radius: 22,
      marginX: 0.07,
      marginBottom: 0.055,
      height: 0.2,
      textColor: '#3a2f38',
      nameColor: '#d4718e',
      fontSize: 29,
      nameFontSize: 22,
      fontFamily: '"Source Han Sans SC", "Noto Sans SC", "Microsoft YaHei", sans-serif',
      textSpeed: 20,
      showNamePlate: true,
      showAvatar: true,
      avatarSize: 88,
      opacity: 1,
      padding: 22,
      lineHeight: 1.7,
    },
    {
      id: 'style-minimal',
      name: '极简',
      boxColor: 'rgba(8, 10, 16, 0.55)',
      borderColor: 'rgba(255, 255, 255, 0)',
      borderWidth: 0,
      radius: 6,
      marginX: 0.08,
      marginBottom: 0.06,
      height: 0.18,
      textColor: '#ffffff',
      nameColor: '#ffd9a0',
      fontSize: 31,
      nameFontSize: 22,
      fontFamily: '"Source Han Serif SC", "Songti SC", "SimSun", serif',
      textSpeed: 24,
      showNamePlate: false,
      showAvatar: false,
      avatarSize: 80,
      opacity: 1,
      padding: 20,
      lineHeight: 1.6,
    },
  ];
}

export function createCharacter(name = '新角色'): Character {
  return {
    id: uid('char'),
    name,
    color: '#7c9cff',
    baseHeightRatio: 1,
    sprites: [],
    showAvatar: true,
    defaultDistanceId: 'mid',
    defaultPositionId: 'mid-center',
    flip: false,
  };
}

export function createProject(name = '未命名影片'): Project {
  const now = Date.now();
  const distances = defaultDistances();
  const styles = defaultDialogueStyles();
  const p: Project = {
    version: 1,
    id: uid('proj'),
    name,
    createdAt: now,
    updatedAt: now,
    canvas: { width: 1920, height: 1080, fps: 30 },
    settings: { ...DEFAULT_SETTINGS },
    assets: [],
    characters: [],
    distances,
    dialogueStyles: styles,
    defaultStyleId: styles[0].id,
    chapters: [],
    blocks: [],
    defaultBgColor: '#10131f',
  };
  return p;
}

/**
 * 新建一个 block。start 由调用方决定（一般接在时间轴末尾），
 * 参数尽量给出可用的默认值，保证“插入即能看见画面”。
 */
export function createBlock(
  type: BlockType,
  start: number,
  ctx: { project: Project; prevCharId?: string },
): Block {
  const base = { id: uid(type), type, start, enabled: true, dur: 0 } as const;
  const proj = ctx.project;
  switch (type) {
    case 'dialogue': {
      const ch = ctx.prevCharId
        ? proj.characters.find((c) => c.id === ctx.prevCharId)
        : proj.characters[0];
      return {
        ...base,
        type,
        characterId: ch?.id ?? '',
        spriteId: ch?.defaultSpriteId ?? ch?.sprites[0]?.id,
        text: '在这里输入对白……',
        holdMode: 'auto',
        hold: proj.settings.defaultHold,
        dur: 2.6,
      };
    }
    case 'narration':
      return {
        ...base,
        type,
        text: '在这里输入旁白……',
        holdMode: 'auto',
        hold: proj.settings.defaultHold,
        dur: 2.6,
      };
    case 'paragraph':
      return { ...base, type, text: '段落正文。整屏长文叙事，不显示对话框。', holdMode: 'auto', hold: 2, dur: 4 };
    case 'scene':
      return {
        ...base,
        type,
        bgAssetId: undefined,
        transition: 'fade',
        transitionDur: 0.8,
        color: '#10131f',
        dur: 0.8,
      };
    case 'showCharacter': {
      const ch = ctx.prevCharId
        ? proj.characters.find((c) => c.id === ctx.prevCharId)
        : proj.characters[0];
      return {
        ...base,
        type,
        characterId: ch?.id ?? '',
        spriteId: ch?.defaultSpriteId ?? ch?.sprites[0]?.id,
        distanceId: ch?.defaultDistanceId ?? 'mid',
        positionId: ch?.defaultPositionId ?? 'mid-center',
        opacity: 1,
        layer: 0,
        enter: 'fade',
        enterDur: 0.35,
        dur: 0.35,
      };
    }
    case 'updateCharacter': {
      const ch = ctx.prevCharId
        ? proj.characters.find((c) => c.id === ctx.prevCharId)
        : proj.characters[0];
      return {
        ...base,
        type,
        characterId: ch?.id ?? '',
        spriteId: undefined,
        easing: 'easeInOut',
        dur: 0.6,
      };
    }
    case 'removeCharacter': {
      const ch = ctx.prevCharId
        ? proj.characters.find((c) => c.id === ctx.prevCharId)
        : proj.characters[0];
      return { ...base, type, characterId: ch?.id ?? '', exit: 'fade', exitDur: 0.35, dur: 0.35 };
    }
    case 'camera':
      return {
        ...base,
        type,
        dur: 1.2,
        params: {
          zoom: 1,
          x: 0,
          y: 0,
          rotate: 0,
          blur: 0,
          brightness: 1,
          contrast: 1,
          saturation: 1,
          hue: 0,
          shake: 0,
          easing: 'easeInOut',
        },
      };
    case 'sound':
      return {
        ...base,
        type,
        assetId: '',
        soundKind: 'bgm',
        volume: 0.8,
        loop: true,
        fadeIn: 0.6,
        fadeOut: 1,
        startOffset: 0,
        dur: 0,
      };
    case 'stopSound':
      return { ...base, type, target: 'all', fade: 0.8 };
    case 'curtain':
      return { ...base, type, action: 'closeOpen', color: '#000000', closeDur: 0.7, openDur: 0.7, dur: 1.4 };
    case 'particle':
      return {
        ...base,
        type,
        preset: 'sakura',
        density: 40,
        speed: 1,
        wind: 0.2,
        opacity: 1,
        holdDur: null,
        dur: 0,
      };
    case 'video':
      return {
        ...base,
        type,
        assetId: '',
        x: 0,
        y: 0,
        width: 1,
        height: 1,
        opacity: 1,
        volume: 1,
        loop: true,
        holdDur: null,
        dur: 0,
      };
    case 'illustration':
      return {
        ...base,
        type,
        assetId: '',
        x: 0.5,
        y: 0.5,
        width: 0.4,
        height: 0.4,
        opacity: 1,
        enter: 'fade',
        enterDur: 0.4,
        exitDur: 0.4,
        holdDur: null,
        dur: 0.4,
      };
    case 'floatingText':
      return {
        ...base,
        type,
        text: '浮动文字',
        x: 0.5,
        y: 0.3,
        size: 48,
        color: '#ffffff',
        strokeColor: 'rgba(0,0,0,0.6)',
        strokeWidth: 2,
        fontFamily: '"Source Han Sans SC", "Noto Sans SC", sans-serif',
        align: 'center',
        enter: 'fade',
        exit: 'fade',
        enterDur: 0.4,
        exitDur: 0.4,
        holdDur: 1.6,
        rotate: 0,
        opacity: 1,
        dur: 2.4,
      };
    case 'wait':
      return { ...base, type, dur: 0.8 };
    case 'closeDialogue':
      return { ...base, type, dur: 0 };
    case 'comment':
      return { ...base, type, text: '注释：只有作者能看到', dur: 0 };
    default:
      return { ...base, type } as Block;
  }
}

/** 估算文本 block 的时长：打字时间 + 停留 */
export function estimateTextDuration(
  text: string,
  textSpeed: number,
  hold: number,
  holdMode: 'auto' | 'manual',
): number {
  const chars = Math.max(1, text.replace(/\s+/g, '').length);
  const typeDur = chars / Math.max(4, textSpeed);
  if (holdMode === 'manual') return Math.max(0.3, typeDur + hold);
  return Math.max(0.5, typeDur + Math.max(0.35, hold));
}
