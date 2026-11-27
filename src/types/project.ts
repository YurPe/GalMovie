/**
 * GalMovie — 项目数据模型
 *
 * 设计原则（对齐 LetsGal Studio 的概念）：
 *  - 一部影片 = 一条全局时间轴（blocks 按 start 排序），每个 block 是一张“指令卡”
 *  - 剧本编辑器（卡片）和时间轴是同一份数据的两种视图
 *  - 素材（图片/音频/视频）以 asset 形式引用；角色立绘以 character.sprites（差分表情）引用
 *  - 距离 × 位置 二维立绘布局方案；镜头、幕布、粒子等演出指令作用于舞台
 */

export type BlockType =
  | 'dialogue' // 对白
  | 'narration' // 旁白
  | 'paragraph' // 段落
  | 'scene' // 场景
  | 'showCharacter' // 显示立绘
  | 'updateCharacter' // 更新立绘
  | 'removeCharacter' // 移除立绘
  | 'camera' // 镜头
  | 'sound' // 声音
  | 'stopSound' // 声音控制
  | 'curtain' // 幕布
  | 'particle' // 粒子
  | 'video' // 视频
  | 'illustration' // 演出插图
  | 'floatingText' // 浮动文字
  | 'wait' // 等待
  | 'closeDialogue' // 关闭对话框
  | 'comment'; // 注释

export type AssetKind = 'image' | 'audio' | 'video';

export interface Asset {
  id: string;
  name: string;
  kind: AssetKind;
  mime: string;
  /** 运行时由 IndexedDB blob 生成的 object URL；不持久化 */
  url?: string;
  width?: number;
  height?: number;
  /** 音频/视频时长（秒） */
  duration?: number;
  /** 波形峰值（0..1，等距采样），音频专用 */
  peaks?: number[];
  size?: number;
  addedAt: number;
}

// ---------------------------------------------------------------------------
// 角色
// ---------------------------------------------------------------------------

export interface CharacterSprite {
  id: string;
  /** 差分表情名，例如 微笑 / 生气 / 惊讶 */
  exprName: string;
  /** 引用 asset.id */
  assetId: string;
  /** 覆盖舞台高度比例（0..1.5），不填使用角色基准 */
  heightRatio?: number;
  /** 头像裁剪：归一化 [x, y, w, h] */
  avatarCrop?: [number, number, number, number];
}

export interface Character {
  id: string;
  name: string;
  /** 编辑器中的角色主题色 */
  color: string;
  /** 基准立绘高度占画面高度比例，1 = 满高 */
  baseHeightRatio: number;
  sprites: CharacterSprite[];
  defaultSpriteId?: string;
  /** 对白头像开关 */
  showAvatar: boolean;
  /** 专属对话框样式 id，空 = 跟随默认 */
  dialogueStyleId?: string;
  /** 默认距离 / 位置 */
  defaultDistanceId: string;
  defaultPositionId: string;
  /** 立绘左右翻转 */
  flip: boolean;
  /** 备注 */
  note?: string;
}

export interface LayoutPosition {
  id: string;
  name: string;
  /** 归一化坐标，锚点为立绘中心 (0..1)，允许超出画布 */
  x: number;
  y: number;
}

export interface DistanceScheme {
  id: string;
  name: string;
  /** 相对角色基准尺寸的倍率 */
  scale: number;
  positions: LayoutPosition[];
}

// ---------------------------------------------------------------------------
// 对话框样式
// ---------------------------------------------------------------------------

export interface DialogueStyle {
  id: string;
  name: string;
  /** 对话框底色（支持 rgba） */
  boxColor: string;
  borderColor: string;
  borderWidth: number;
  radius: number;
  /** 对话框距画面左右边距（归一化） */
  marginX: number;
  /** 距画面底部边距（归一化） */
  marginBottom: number;
  height: number;
  textColor: string;
  nameColor: string;
  fontSize: number;
  nameFontSize: number;
  fontFamily: string;
  /** 逐字速度：字/秒 */
  textSpeed: number;
  showNamePlate: boolean;
  showAvatar: boolean;
  avatarSize: number;
  /** 对话框整体不透明度 */
  opacity: number;
  /** 文字内边距 */
  padding: number;
  /** 行高倍率 */
  lineHeight: number;
}

// ---------------------------------------------------------------------------
// 镜头
// ---------------------------------------------------------------------------

export type Easing = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut' | 'easeOutBack';

export interface CameraParams {
  /** 缩放，1 = 原始构图 */
  zoom: number;
  /** 画面偏移（归一化，0 = 居中） */
  x: number;
  y: number;
  /** 旋转角度（度） */
  rotate: number;
  /** 景深虚化 0..30 */
  blur: number;
  /** 滤镜 */
  brightness: number;
  contrast: number;
  saturation: number;
  hue: number;
  /** 震屏强度 0..40 px */
  shake: number;
  easing: Easing;
}

// ---------------------------------------------------------------------------
// Block 参数
// ---------------------------------------------------------------------------

export interface BlockBase {
  id: string;
  type: BlockType;
  /** 章节归属（用于左侧场次列表），空 = 自动 */
  chapterId?: string;
  /** 开始时间（秒） */
  start: number;
  /** 持续时长（秒）；0 表示瞬时指令 */
  dur: number;
  enabled: boolean;
  note?: string;
  /** 用户手动拖过时长后置 true，改台词时不再自动重算时长 */
  durLocked?: boolean;
}

export type TextHoldMode = 'auto' | 'manual';

export interface DialogueBlock extends BlockBase {
  type: 'dialogue';
  characterId: string;
  spriteId?: string;
  text: string;
  voiceAssetId?: string;
  styleId?: string;
  textSpeed?: number;
  holdMode: TextHoldMode;
  /** 手动停留时长（秒，不含打字时间） */
  hold: number;
  /** 打字机速度倍率 */
  speedMul?: number;
  /** 隐藏立绘（只留头像/名牌） */
  hidePortrait?: boolean;
}

export interface NarrationBlock extends BlockBase {
  type: 'narration';
  text: string;
  voiceAssetId?: string;
  styleId?: string;
  textSpeed?: number;
  holdMode: TextHoldMode;
  hold: number;
}

export interface ParagraphBlock extends BlockBase {
  type: 'paragraph';
  text: string;
  styleId?: string;
  holdMode: TextHoldMode;
  hold: number;
}

export type TransitionType =
  | 'cut'
  | 'fade'
  | 'crossfade'
  | 'wipeLeft'
  | 'wipeRight'
  | 'wipeUp'
  | 'iris'
  | 'blur';

export interface SceneBlock extends BlockBase {
  type: 'scene';
  bgAssetId?: string;
  transition: TransitionType;
  transitionDur: number;
  /** 无背景图时使用纯色 */
  color: string;
}

export type EnterAnim = 'none' | 'fade' | 'fromLeft' | 'fromRight' | 'fromBottom' | 'fromTop' | 'zoom';

export interface ShowCharacterBlock extends BlockBase {
  type: 'showCharacter';
  characterId: string;
  spriteId?: string;
  distanceId?: string;
  positionId?: string;
  /** 覆盖坐标（归一化），空 = 用位置方案 */
  x?: number;
  y?: number;
  scale?: number;
  opacity: number;
  flip?: boolean;
  layer: number;
  enter: EnterAnim;
  enterDur: number;
}

export interface UpdateCharacterBlock extends BlockBase {
  type: 'updateCharacter';
  characterId: string;
  spriteId?: string;
  distanceId?: string;
  positionId?: string;
  x?: number;
  y?: number;
  scale?: number;
  opacity?: number;
  flip?: boolean;
  layer?: number;
  easing: Easing;
}

export interface RemoveCharacterBlock extends BlockBase {
  type: 'removeCharacter';
  characterId: string;
  exit: EnterAnim;
  exitDur: number;
}

export interface CameraBlock extends BlockBase {
  type: 'camera';
  params: CameraParams;
  /** 复位镜头 */
  reset?: boolean;
}

export type SoundKind = 'bgm' | 'se' | 'voice';

export interface SoundBlock extends BlockBase {
  type: 'sound';
  assetId: string;
  soundKind: SoundKind;
  volume: number;
  loop: boolean;
  fadeIn: number;
  fadeOut: number;
  /** 从素材的哪个位置开始播放（秒） */
  startOffset: number;
  /** 在时间轴上显示的名称（默认取素材名） */
  label?: string;
}

export interface StopSoundBlock extends BlockBase {
  type: 'stopSound';
  /** 指定 sound block id，或 'all' / 'bgm' / 'se' / 'voice' */
  target: string;
  fade: number;
}

export type CurtainAction = 'close' | 'open' | 'closeOpen';

export interface CurtainBlock extends BlockBase {
  type: 'curtain';
  action: CurtainAction;
  color: string;
  closeDur: number;
  openDur: number;
}

export type ParticlePreset = 'snow' | 'rain' | 'sakura' | 'fireflies' | 'stars' | 'fog' | 'bubbles';

export interface ParticleBlock extends BlockBase {
  type: 'particle';
  preset: ParticlePreset;
  density: number;
  speed: number;
  wind: number;
  opacity: number;
  color?: string;
  /** 限定时长（到时淡出）；null = 持续到影片结束 */
  holdDur: number | null;
}

export interface VideoBlock extends BlockBase {
  type: 'video';
  assetId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
  volume: number;
  loop: boolean;
  holdDur: number | null;
}

export interface IllustrationBlock extends BlockBase {
  type: 'illustration';
  assetId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
  enter: EnterAnim;
  enterDur: number;
  exitDur: number;
  holdDur: number | null;
}

export type TextAnim = 'none' | 'fade' | 'floatUp' | 'floatDown' | 'zoom' | 'blur';

export interface FloatingTextBlock extends BlockBase {
  type: 'floatingText';
  text: string;
  x: number;
  y: number;
  size: number;
  color: string;
  strokeColor: string;
  strokeWidth: number;
  fontFamily: string;
  align: 'left' | 'center' | 'right';
  enter: TextAnim;
  exit: TextAnim;
  enterDur: number;
  exitDur: number;
  /** 停留时长 */
  holdDur: number;
  rotate: number;
  opacity: number;
}

export interface WaitBlock extends BlockBase {
  type: 'wait';
}

export interface CloseDialogueBlock extends BlockBase {
  type: 'closeDialogue';
}

export interface CommentBlock extends BlockBase {
  type: 'comment';
  text: string;
}

export type Block =
  | DialogueBlock
  | NarrationBlock
  | ParagraphBlock
  | SceneBlock
  | ShowCharacterBlock
  | UpdateCharacterBlock
  | RemoveCharacterBlock
  | CameraBlock
  | SoundBlock
  | StopSoundBlock
  | CurtainBlock
  | ParticleBlock
  | VideoBlock
  | IllustrationBlock
  | FloatingTextBlock
  | WaitBlock
  | CloseDialogueBlock
  | CommentBlock;

/** 时间轴上可以由用户自由拖动的轨道 id */
export type TrackId = string;

export interface Chapter {
  id: string;
  name: string;
  /** 起始时间（由第一个 block 推出，仅用于导航） */
  color?: string;
}

// ---------------------------------------------------------------------------
// 项目
// ---------------------------------------------------------------------------

export interface CanvasSettings {
  width: number;
  height: number;
  fps: number;
}

export interface ProjectSettings {
  /** 音频总线增益 */
  masterVolume: number;
  /** 默认打字速度 字/秒 */
  defaultTextSpeed: number;
  /** 对白之间默认留白（秒） */
  defaultGap: number;
  /** 新建对白默认停留（秒） */
  defaultHold: number;
  /** 自动吸附 */
  snap: boolean;
  /** 时间轴缩放（像素/秒） */
  zoom: number;
  showSafeArea: boolean;
}

export interface Project {
  version: 1;
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  canvas: CanvasSettings;
  settings: ProjectSettings;
  assets: Asset[];
  characters: Character[];
  distances: DistanceScheme[];
  dialogueStyles: DialogueStyle[];
  defaultStyleId: string;
  chapters: Chapter[];
  blocks: Block[];
  /** 预览背景（无 scene 时） */
  defaultBgColor: string;
}

/** 当前工程里被引用的素材/角色是否存在 */
export interface MissingRef {
  blockId: string;
  kind: 'asset' | 'character' | 'sprite' | 'style';
  id: string;
  label: string;
}
