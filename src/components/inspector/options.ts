/**
 * 检查器下拉/分段控件的选项表（中文文案，与 BLOCK_META / SPEC 的枚举对应）
 */

import type {
  CurtainAction,
  Easing,
  EnterAnim,
  ParticlePreset,
  SoundKind,
  TextAnim,
  TextHoldMode,
  TransitionType,
} from '../../types/project';

export interface Option<T extends string> {
  value: T;
  label: string;
}

/** 镜头 / 更新立绘的补间缓动 */
export const EASING_OPTIONS: Option<Easing>[] = [
  { value: 'linear', label: '线性' },
  { value: 'easeIn', label: '缓入' },
  { value: 'easeOut', label: '缓出' },
  { value: 'easeInOut', label: '缓入缓出' },
  { value: 'easeOutBack', label: '回弹' },
];

/** 场景转场 */
export const TRANSITION_OPTIONS: Option<TransitionType>[] = [
  { value: 'cut', label: '瞬切' },
  { value: 'fade', label: '淡入' },
  { value: 'crossfade', label: '交叉淡化' },
  { value: 'wipeLeft', label: '向左擦除' },
  { value: 'wipeRight', label: '向右擦除' },
  { value: 'wipeUp', label: '向上擦除' },
  { value: 'iris', label: '圆形展开' },
  { value: 'blur', label: '模糊溶解' },
];

/** 立绘入场 */
export const ENTER_OPTIONS: Option<EnterAnim>[] = [
  { value: 'none', label: '无动画' },
  { value: 'fade', label: '淡入' },
  { value: 'fromLeft', label: '从左侧滑入' },
  { value: 'fromRight', label: '从右侧滑入' },
  { value: 'fromBottom', label: '从下方浮入' },
  { value: 'fromTop', label: '从上方落入' },
  { value: 'zoom', label: '缩放进入' },
];

/** 立绘退场 */
export const EXIT_OPTIONS: Option<EnterAnim>[] = [
  { value: 'none', label: '无动画' },
  { value: 'fade', label: '淡出' },
  { value: 'fromLeft', label: '向左滑出' },
  { value: 'fromRight', label: '向右滑出' },
  { value: 'fromBottom', label: '向下沉出' },
  { value: 'fromTop', label: '向上浮出' },
  { value: 'zoom', label: '缩小退场' },
];

/** 浮动文字入场 / 出场动画 */
export const TEXT_ANIM_OPTIONS: Option<TextAnim>[] = [
  { value: 'none', label: '无动画' },
  { value: 'fade', label: '淡入淡出' },
  { value: 'floatUp', label: '上浮' },
  { value: 'floatDown', label: '下沉' },
  { value: 'zoom', label: '缩放' },
  { value: 'blur', label: '模糊' },
];

/** 声音类型 */
export const SOUND_KIND_OPTIONS: Option<SoundKind>[] = [
  { value: 'bgm', label: 'BGM' },
  { value: 'se', label: '音效' },
  { value: 'voice', label: '语音' },
];

/** 幕布动作 */
export const CURTAIN_ACTION_OPTIONS: Option<CurtainAction>[] = [
  { value: 'close', label: '合上' },
  { value: 'open', label: '打开' },
  { value: 'closeOpen', label: '合上再打开' },
];

/** 停留模式 */
export const HOLD_MODE_OPTIONS: Option<TextHoldMode>[] = [
  { value: 'auto', label: '自动' },
  { value: 'manual', label: '手动' },
];

/** 浮动文字对齐 */
export const TEXT_ALIGN_OPTIONS: Option<'left' | 'center' | 'right'>[] = [
  { value: 'left', label: '左对齐' },
  { value: 'center', label: '居中' },
  { value: 'right', label: '右对齐' },
];

/** 粒子预设（带图标，用于 chips） */
export const PARTICLE_PRESET_OPTIONS: { value: ParticlePreset; label: string; icon: string }[] = [
  { value: 'snow', label: '雪', icon: '❄' },
  { value: 'rain', label: '雨', icon: '🌧' },
  { value: 'sakura', label: '樱花', icon: '🌸' },
  { value: 'fireflies', label: '萤火', icon: '✨' },
  { value: 'stars', label: '星', icon: '⭐' },
  { value: 'fog', label: '雾', icon: '🌫' },
  { value: 'bubbles', label: '气泡', icon: '🫧' },
];

/** 可用字体（canvas 里直接作为 fontFamily 使用） */
export const FONT_OPTIONS: { value: string; label: string }[] = [
  { value: '"Source Han Sans SC", "Noto Sans SC", "Microsoft YaHei", sans-serif', label: '黑体（默认）' },
  { value: '"Source Han Serif SC", "Songti SC", "SimSun", serif', label: '宋体' },
  { value: '"KaiTi", "STKaiti", "SimKai", serif', label: '楷体' },
  { value: '"Microsoft YaHei", "PingFang SC", sans-serif', label: '微软雅黑' },
  { value: '"Segoe UI", "PingFang SC", sans-serif', label: '系统界面' },
  { value: 'Consolas, "Courier New", monospace', label: '等宽' },
];

export function optionLabel<T extends string>(options: Option<T>[], value: T | undefined): string {
  return options.find((o) => o.value === value)?.label ?? '';
}
