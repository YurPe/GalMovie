import type { BlockType, Project } from './project';

export type BlockCategory = '文字' | '角色' | '镜头' | '声音' | '画面' | '流程';

export interface BlockMeta {
  type: BlockType;
  label: string;
  en: string;
  category: BlockCategory;
  color: string;
  icon: string;
  summary: string;
  /** 是否会把后面的内容往后推（顺序叙事型） */
  advancing: boolean;
  /** 是否允许插入演出段 / 时间轴 */
  timeline: boolean;
}

export const BLOCK_META: Record<BlockType, BlockMeta> = {
  dialogue: {
    type: 'dialogue',
    label: '对白',
    en: 'Dialogue',
    category: '文字',
    color: '#6f8dff',
    icon: 'text',
    summary: '角色台词，带名牌与逐字打字效果',
    advancing: true,
    timeline: true,
  },
  narration: {
    type: 'narration',
    label: '旁白',
    en: 'Narration',
    category: '文字',
    color: '#7f8aa8',
    icon: 'book',
    summary: '没有角色的叙述文字，用对话框样式展示',
    advancing: true,
    timeline: true,
  },
  paragraph: {
    type: 'paragraph',
    label: '段落',
    en: 'Paragraph',
    category: '文字',
    color: '#8f9bb5',
    icon: 'file',
    summary: '整屏长文叙事，暂时隐藏对话框',
    advancing: true,
    timeline: true,
  },
  closeDialogue: {
    type: 'closeDialogue',
    label: '关闭对话框',
    en: 'Close Dialogue',
    category: '文字',
    color: '#5f6a7e',
    icon: 'minus',
    summary: '收起对话框，保留立绘与背景',
    advancing: false,
    timeline: true,
  },
  showCharacter: {
    type: 'showCharacter',
    label: '显示立绘',
    en: 'Show Character',
    category: '角色',
    color: '#e78ed4',
    icon: 'user',
    summary: '让角色登场：表情、距离、位置与入场动画',
    advancing: true,
    timeline: true,
  },
  updateCharacter: {
    type: 'updateCharacter',
    label: '更新立绘',
    en: 'Update Character',
    category: '角色',
    color: '#c77ab8',
    icon: 'move',
    summary: '移动 / 缩放 / 换表情 / 改透明度，可做连续动画',
    advancing: true,
    timeline: true,
  },
  removeCharacter: {
    type: 'removeCharacter',
    label: '移除立绘',
    en: 'Remove Character',
    category: '角色',
    color: '#a86a9c',
    icon: 'user',
    summary: '让角色退场',
    advancing: true,
    timeline: true,
  },
  camera: {
    type: 'camera',
    label: '镜头',
    en: 'Camera',
    category: '镜头',
    color: '#56c7c9',
    icon: 'camera',
    summary: '推近、偏移、旋转、震屏、虚化与滤镜',
    advancing: true,
    timeline: true,
  },
  scene: {
    type: 'scene',
    label: '场景',
    en: 'Scene',
    category: '画面',
    color: '#7fb069',
    icon: 'image',
    summary: '切换背景图，带淡入、交叉、擦除等转场',
    advancing: true,
    timeline: true,
  },
  sound: {
    type: 'sound',
    label: '声音',
    en: 'Sound',
    category: '声音',
    color: '#e0a34e',
    icon: 'music',
    summary: 'BGM / 音效 / 语音，可循环、淡入淡出、限定时长',
    advancing: false,
    timeline: true,
  },
  stopSound: {
    type: 'stopSound',
    label: '声音控制',
    en: 'Stop Sound',
    category: '声音',
    color: '#b8823e',
    icon: 'mute',
    summary: '停止指定的声音、某类声音或全部声音',
    advancing: false,
    timeline: true,
  },
  curtain: {
    type: 'curtain',
    label: '幕布',
    en: 'Curtain',
    category: '画面',
    color: '#8f9bb5',
    icon: 'layers',
    summary: '全屏遮罩：合上、打开或合上再打开',
    advancing: true,
    timeline: true,
  },
  particle: {
    type: 'particle',
    label: '粒子',
    en: 'Particle',
    category: '画面',
    color: '#8ab4f8',
    icon: 'sparkles',
    summary: '雪 / 雨 / 樱花 / 萤火 / 星 / 雾 / 气泡',
    advancing: false,
    timeline: true,
  },
  video: {
    type: 'video',
    label: '视频',
    en: 'Video',
    category: '画面',
    color: '#c58cff',
    icon: 'video',
    summary: '在画面中叠加播放视频素材',
    advancing: false,
    timeline: true,
  },
  illustration: {
    type: 'illustration',
    label: '演出插图',
    en: 'Illustration',
    category: '画面',
    color: '#a99cf5',
    icon: 'image',
    summary: '信件、道具、特写图片，自由摆放并可做动效',
    advancing: true,
    timeline: true,
  },
  floatingText: {
    type: 'floatingText',
    label: '浮动文字',
    en: 'Floating Text',
    category: '画面',
    color: '#f0c58a',
    icon: 'text',
    summary: '屏幕上任意位置的带样式文字，可做入场出场动画',
    advancing: true,
    timeline: true,
  },
  wait: {
    type: 'wait',
    label: '等待',
    en: 'Wait',
    category: '流程',
    color: '#5f6a7e',
    icon: 'clock',
    summary: '停顿指定时长',
    advancing: true,
    timeline: true,
  },
  comment: {
    type: 'comment',
    label: '注释',
    en: 'Comment',
    category: '流程',
    color: '#4d586b',
    icon: 'info',
    summary: '只有作者能看到的备忘，不参与渲染',
    advancing: false,
    timeline: true,
  },
};

export const CATEGORY_ORDER: BlockCategory[] = ['文字', '角色', '镜头', '画面', '声音', '流程'];

export const CATEGORY_COLOR: Record<BlockCategory, string> = {
  文字: '#6f8dff',
  角色: '#e78ed4',
  镜头: '#56c7c9',
  声音: '#e0a34e',
  画面: '#a99cf5',
  流程: '#7f8aa8',
};

export function blockLabel(b: { type: BlockType }): string {
  return BLOCK_META[b.type]?.label ?? b.type;
}

/** 该 block 在时间轴上占用的显示宽度（用于时间轴条的视觉长度） */
export function effectiveDuration(b: any): number {
  if (b.type === 'floatingText') return b.enterDur + b.holdDur + b.exitDur;
  if (b.type === 'curtain' && b.action === 'closeOpen') return b.closeDur + b.openDur;
  if (b.type === 'illustration' && b.holdDur != null) return Math.max(b.dur, b.holdDur);
  return Math.max(0, b.dur);
}

/** 是否持续型（无限长，直到被停止） */
export function isPersistent(b: any): boolean {
  if (b.type === 'sound') return b.dur <= 0;
  if (b.type === 'particle') return b.holdDur == null;
  if (b.type === 'video') return b.holdDur == null;
  if (b.type === 'illustration') return b.holdDur == null;
  return false;
}

/** 由 block 推导展示正文 */
export function blockText(b: any): string {
  switch (b.type) {
    case 'dialogue':
    case 'narration':
    case 'paragraph':
      return b.text ?? '';
    case 'comment':
      return b.text ?? '';
    case 'floatingText':
      return b.text ?? '';
    case 'scene':
      return b.bgAssetId ? '切换背景' : '场景';
    case 'sound':
      return b.label ?? '声音';
    default:
      return '';
  }
}

export function projectSummary(project: Project) {
  const chars = project.characters.length;
  const images = project.assets.filter((a) => a.kind === 'image').length;
  const audioCount = project.assets.filter((a) => a.kind === 'audio').length;
  const videos = project.assets.filter((a) => a.kind === 'video').length;
  return { blocks: project.blocks.length, chars, images, audio: audioCount, videos };
}
