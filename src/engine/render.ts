import type { Character, DialogueStyle, Project } from '../types/project';
import { findCharacter, findDistance, findPosition, findStyle } from '../store/useProject';
import type { CharacterState, MaskState, RenderState } from './state';
import { drawParticles } from './particles';

export interface RenderDeps {
  image: (assetId?: string) => HTMLImageElement | null;
  video?: (assetId?: string) => HTMLVideoElement | null;
}

// ---------------------------------------------------------------------------
// 离屏画布
// ---------------------------------------------------------------------------

const stageCache = new Map<string, HTMLCanvasElement>();

function getStageCanvas(W: number, H: number): HTMLCanvasElement {
  const key = `${W}x${H}`;
  let c = stageCache.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    stageCache.set(key, c);
  }
  return c;
}

// ---------------------------------------------------------------------------
// 工具
// ---------------------------------------------------------------------------

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    if (para === '') {
      lines.push('');
      continue;
    }
    let line = '';
    for (const ch of para) {
      const test = line + ch;
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = ch;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

function buildFilter(cam: RenderState['camera']): string {
  const parts: string[] = [];
  if (cam.brightness !== 1) parts.push(`brightness(${cam.brightness})`);
  if (cam.contrast !== 1) parts.push(`contrast(${cam.contrast})`);
  if (cam.saturation !== 1) parts.push(`saturate(${cam.saturation})`);
  if (cam.hue !== 0) parts.push(`hue-rotate(${cam.hue}deg)`);
  if (cam.blur > 0) parts.push(`blur(${cam.blur}px)`);
  return parts.length ? parts.join(' ') : 'none';
}

/** 立绘在画面中的矩形（归一化坐标 → 像素） */
export function characterRect(
  project: Project,
  ch: Character,
  st: CharacterState,
  spriteId: string | undefined,
  imgW: number,
  imgH: number,
  W: number,
  H: number,
): { x: number; y: number; w: number; h: number } {
  const sprite = ch.sprites.find((s) => s.id === (spriteId ?? ch.defaultSpriteId)) ?? ch.sprites[0];
  const hRatio = sprite?.heightRatio ?? 1;
  const dispH = H * st.scale * hRatio;
  const aspect = imgW && imgH ? imgW / imgH : 0.55;
  const dispW = dispH * aspect;
  return { x: st.x * W - dispW / 2, y: st.y * H - dispH / 2, w: dispW, h: dispH };
}

export function charRectForState(
  project: Project,
  ch: Character,
  st: CharacterState,
  deps: RenderDeps,
  W: number,
  H: number,
): { x: number; y: number; w: number; h: number } | null {
  const sprite = ch.sprites.find((s) => s.id === (st.spriteId ?? ch.defaultSpriteId)) ?? ch.sprites[0];
  if (!sprite) return null;
  const img = deps.image(sprite.assetId);
  if (!img) return null;
  return characterRect(project, ch, st, sprite.id, img.naturalWidth, img.naturalHeight, W, H);
}

// ---------------------------------------------------------------------------
// 背景转场
// ---------------------------------------------------------------------------

function drawBackground(
  ctx: CanvasRenderingContext2D,
  project: Project,
  state: RenderState,
  deps: RenderDeps,
  W: number,
  H: number,
) {
  const bg = state.bg;
  const cur = deps.image(bg.assetId);
  const prev = deps.image(bg.prevAssetId);
  const p = bg.progress;

  const paint = (img: HTMLImageElement | null, alpha: number, filter = 'none') => {
    if (!img || alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.filter = filter;
    const iw = img.naturalWidth || W;
    const ih = img.naturalHeight || H;
    const scale = Math.max(W / iw, H / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
    ctx.restore();
  };

  if (!cur && !prev) {
    ctx.fillStyle = bg.color || project.defaultBgColor;
    ctx.fillRect(0, 0, W, H);
    return;
  }

  if (bg.transition === 'cut' || p >= 1) {
    paint(cur, 1);
    return;
  }

  switch (bg.transition) {
    case 'fade': {
      paint(prev, 1);
      paint(cur, p);
      break;
    }
    case 'crossfade': {
      paint(prev, 1);
      paint(cur, p);
      break;
    }
    case 'wipeLeft':
    case 'wipeRight':
    case 'wipeUp': {
      paint(prev, 1);
      ctx.save();
      ctx.beginPath();
      if (bg.transition === 'wipeLeft') ctx.rect(0, 0, W * p, H);
      else if (bg.transition === 'wipeRight') ctx.rect(W - W * p, 0, W * p, H);
      else ctx.rect(0, H - H * p, W, H * p);
      ctx.clip();
      paint(cur, 1);
      ctx.restore();
      break;
    }
    case 'iris': {
      paint(prev, 1);
      ctx.save();
      ctx.beginPath();
      const r = Math.hypot(W, H) * 0.5 * p;
      ctx.arc(W / 2, H / 2, r, 0, Math.PI * 2);
      ctx.clip();
      paint(cur, 1);
      ctx.restore();
      break;
    }
    case 'blur': {
      paint(prev, 1 - p * 0.35, `blur(${(p * 18).toFixed(1)}px)`);
      paint(cur, p, `blur(${((1 - p) * 18).toFixed(1)}px)`);
      break;
    }
    default:
      paint(cur, 1);
  }
}

// ---------------------------------------------------------------------------
// 角色
// ---------------------------------------------------------------------------

function drawCharacters(
  ctx: CanvasRenderingContext2D,
  project: Project,
  state: RenderState,
  deps: RenderDeps,
  W: number,
  H: number,
) {
  for (const st of state.characters) {
    const ch = findCharacter(project, st.characterId);
    if (!ch) continue;
    const sprite = ch.sprites.find((s) => s.id === st.spriteId) ?? ch.sprites.find((s) => s.id === ch.defaultSpriteId) ?? ch.sprites[0];
    if (!sprite) continue;
    const img = deps.image(sprite.assetId);
    if (!img) continue;
    const rect = characterRect(project, ch, st, sprite.id, img.naturalWidth, img.naturalHeight, W, H);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, st.opacity));
    if (st.flip) {
      ctx.translate(rect.x + rect.w / 2, 0);
      ctx.scale(-1, 1);
      ctx.translate(-(rect.x + rect.w / 2), 0);
    }
    ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h);
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// 对话框
// ---------------------------------------------------------------------------

function avatarRect(
  img: HTMLImageElement,
  crop: [number, number, number, number] | undefined,
): { sx: number; sy: number; sw: number; sh: number } {
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  const [cx, cy, cw, ch] = crop ?? [0.12, 0.02, 0.76, 0.62];
  // 裁成正方形
  let sw = cw * iw;
  let sh = ch * ih;
  const side = Math.min(sw, sh);
  return { sx: cx * iw + (sw - side) / 2, sy: cy * ih + (sh - side) / 2, sw: side, sh: side };
}

function drawDialogueBox(
  ctx: CanvasRenderingContext2D,
  project: Project,
  state: RenderState,
  deps: RenderDeps,
  W: number,
  H: number,
) {
  const d = state.dialogue;
  if (!d || d.alpha <= 0.001) return;
  const style: DialogueStyle = findStyle(project, d.styleId);
  const ch = d.characterId ? findCharacter(project, d.characterId) : undefined;
  const effectiveStyle = ch?.dialogueStyleId ? findStyle(project, ch.dialogueStyleId) : style;

  const marginX = W * effectiveStyle.marginX;
  const boxW = W - marginX * 2;
  const boxH = H * effectiveStyle.height;
  const boxX = marginX;
  const boxY = H - H * effectiveStyle.marginBottom - boxH;
  const s = effectiveStyle;

  ctx.save();
  ctx.globalAlpha = s.opacity * d.alpha;

  // 底板
  ctx.fillStyle = s.boxColor;
  roundRect(ctx, boxX, boxY, boxW, boxH, s.radius);
  ctx.fill();
  if (s.borderWidth > 0) {
    ctx.strokeStyle = s.borderColor;
    ctx.lineWidth = s.borderWidth;
    roundRect(ctx, boxX, boxY, boxW, boxH, s.radius);
    ctx.stroke();
  }

  let textX = boxX + s.padding;
  const textTop = boxY + s.padding * (s.showNamePlate ? 1.65 : 1.0);
  let textW = boxW - s.padding * 2;

  // 头像
  let avatarDrawn = false;
  if (s.showAvatar && ch && ch.showAvatar) {
    const sprite = ch.sprites.find((x) => x.id === (d.avatarSpriteId ?? ch.defaultSpriteId)) ?? ch.sprites[0];
    const img = sprite ? deps.image(sprite.assetId) : null;
    if (img) {
      const size = s.avatarSize * (H / 1080);
      const ax = boxX + s.padding * 0.7;
      const ay = boxY - size * 0.32;
      const crop = avatarRect(img, sprite?.avatarCrop);
      ctx.save();
      ctx.beginPath();
      ctx.arc(ax + size / 2, ay + size / 2, size / 2, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(img, crop.sx, crop.sy, crop.sw, crop.sh, ax, ay, size, size);
      ctx.restore();
      ctx.beginPath();
      ctx.arc(ax + size / 2, ay + size / 2, size / 2, 0, Math.PI * 2);
      ctx.strokeStyle = ch.color;
      ctx.lineWidth = 3 * (H / 1080);
      ctx.stroke();
      avatarDrawn = true;
      textX = ax + size + s.padding * 0.9;
      textW = boxX + boxW - s.padding - textX;
    }
  }

  // 名牌
  if (s.showNamePlate && d.name) {
    const fs = s.nameFontSize * (H / 1080);
    ctx.font = `600 ${fs}px ${s.fontFamily}`;
    ctx.textBaseline = 'alphabetic';
    const nameW = ctx.measureText(d.name).width;
    const plateH = fs * 1.75;
    const plateX = d.kind === 'narration' ? boxX : avatarDrawn ? textX - 4 : boxX + s.padding * 0.8;
    const plateY = boxY - plateH * 0.62;
    const plateW = nameW + fs * 1.5;
    ctx.save();
    ctx.fillStyle = 'rgba(10, 14, 26, 0.85)';
    roundRect(ctx, plateX, plateY, plateW, plateH, plateH * 0.32);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = s.nameColor;
    ctx.fillText(d.name, plateX + fs * 0.75, plateY + plateH * 0.5 + fs * 0.36);
    ctx.restore();
  }

  // 正文（打字机）
  const fullText = d.text;
  const shownText = d.shown >= fullText.length ? fullText : fullText.slice(0, d.shown);
  let fontSize = s.fontSize * (H / 1080);
  const lineHeightMul = s.lineHeight;
  let lines: string[] = [];
  let lineH = fontSize * lineHeightMul;
  for (let attempt = 0; attempt < 8; attempt++) {
    ctx.font = `${fontSize}px ${s.fontFamily}`;
    lines = wrapText(ctx, fullText, textW);
    const totalH = lines.length * lineH;
    const availH = boxY + boxH - s.padding - textTop;
    if (totalH <= availH || fontSize <= 12) break;
    fontSize *= 0.92;
    lineH = fontSize * lineHeightMul;
  }
  ctx.font = `${fontSize}px ${s.fontFamily}`;
  ctx.fillStyle = s.textColor;
  ctx.textBaseline = 'alphabetic';
  // 打字机按行截断显示
  let remaining = [...shownText];
  const visibleLines: string[] = [];
  for (const line of lines) {
    if (remaining.length <= 0) break;
    const take = Math.min(remaining.length, [...line].length);
    visibleLines.push(remaining.slice(0, take).join(''));
    remaining = remaining.slice(take);
  }
  // 竖直居中：单行 / 两行对白看起来更均衡
  const availTop = textTop;
  const availBottom = boxY + boxH - s.padding * 0.55;
  const blockH = lines.length * lineH;
  const startY = availTop + Math.max(0, (availBottom - availTop - blockH) / 2);
  visibleLines.forEach((line, i) => {
    if (!line) return;
    ctx.fillText(line, textX, startY + i * lineH + fontSize * 0.84);
  });
  // 打字光标
  if (!d.typingDone && d.shown < fullText.length) {
    const lastIdx = visibleLines.length - 1;
    const lastLine = visibleLines[lastIdx] ?? '';
    const w = ctx.measureText(lastLine).width;
    const blink = Math.floor(state.time * 3) % 2 === 0;
    if (blink) {
      ctx.fillStyle = s.textColor;
      ctx.fillRect(textX + w + 2, textTop + lastIdx * lineH + fontSize * 0.1, fontSize * 0.5, fontSize * 0.9);
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 段落
// ---------------------------------------------------------------------------

function drawParagraph(ctx: CanvasRenderingContext2D, project: Project, state: RenderState, W: number, H: number) {
  const p = state.paragraph;
  if (!p) return;
  const style = findStyle(project, p.styleId);
  const fontSize = 30 * (H / 1080);
  const lineH = fontSize * 1.9;
  const maxW = W * 0.62;
  ctx.save();
  ctx.globalAlpha = p.alpha;
  ctx.fillStyle = 'rgba(8, 10, 16, 0.62)';
  ctx.fillRect(0, 0, W, H);
  ctx.font = `${fontSize}px ${style.fontFamily}`;
  ctx.fillStyle = '#f2f5ff';
  ctx.textAlign = 'center';
  const lines = wrapText(ctx, p.text, maxW);
  const totalH = lines.length * lineH;
  const startY = H / 2 - totalH / 2 + fontSize;
  lines.forEach((line, i) => {
    ctx.fillText(line, W / 2, startY + i * lineH);
  });
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 浮动文字
// ---------------------------------------------------------------------------

function drawFloatTexts(ctx: CanvasRenderingContext2D, state: RenderState, W: number, H: number) {
  for (const ft of state.floatTexts) {
    if (ft.alpha <= 0.001) continue;
    const size = ft.size * (H / 1080);
    ctx.save();
    ctx.globalAlpha = ft.alpha;
    ctx.translate(ft.x * W, (ft.y + ft.offsetY) * H);
    if (ft.rotate) ctx.rotate((ft.rotate * Math.PI) / 180);
    ctx.font = `700 ${size}px ${ft.fontFamily}`;
    ctx.textAlign = ft.align;
    ctx.textBaseline = 'middle';
    if (ft.blur > 0) ctx.filter = `blur(${ft.blur * (H / 1080)}px)`;
    if (ft.strokeWidth > 0) {
      ctx.lineWidth = ft.strokeWidth * (H / 1080) * 2;
      ctx.strokeStyle = ft.strokeColor;
      ctx.lineJoin = 'round';
      ctx.strokeText(ft.text, 0, 0);
    }
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, 0, 0);
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// 蒙层 / 幕布
// ---------------------------------------------------------------------------

function drawMasks(ctx: CanvasRenderingContext2D, masks: MaskState[], W: number, H: number) {
  for (const m of masks) {
    if (m.alpha <= 0.001) continue;
    ctx.save();
    ctx.globalAlpha = m.alpha;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    const x = m.x * W;
    const y = m.y * H;
    const w = m.width * W;
    const h = m.height * H;
    if (m.shape === 'ellipse') {
      ctx.moveTo(x + w / 2, y);
      ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    } else {
      ctx.rect(x, y, w, h);
    }
    ctx.fill('evenodd');
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// 插图 / 视频
// ---------------------------------------------------------------------------

function drawIllustrations(
  ctx: CanvasRenderingContext2D,
  project: Project,
  state: RenderState,
  deps: RenderDeps,
  W: number,
  H: number,
) {
  for (const il of state.illustrations) {
    const img = deps.image(il.assetId);
    if (!img) continue;
    const w = il.width * W;
    const h = il.height * H;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, il.opacity));
    ctx.drawImage(img, il.x * W - w / 2, il.y * H - h / 2, w, h);
    ctx.restore();
  }
}

function drawVideos(
  ctx: CanvasRenderingContext2D,
  state: RenderState,
  deps: RenderDeps,
  W: number,
  H: number,
) {
  for (const v of state.videos) {
    const el = deps.video?.(v.assetId);
    if (!el || el.readyState < 2 || !el.videoWidth) continue;
    const w = v.width * W;
    const h = v.height * H;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, v.opacity));
    ctx.drawImage(el, v.x * W - w / 2, v.y * H - h / 2, w, h);
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// 主渲染
// ---------------------------------------------------------------------------

export function renderFrame(
  ctx: CanvasRenderingContext2D,
  project: Project,
  state: RenderState,
  deps: RenderDeps,
): void {
  const W = project.canvas.width;
  const H = project.canvas.height;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#05070d';
  ctx.fillRect(0, 0, W, H);

  const stage = getStageCanvas(W, H);
  const sctx = stage.getContext('2d');
  if (!sctx) return;
  sctx.setTransform(1, 0, 0, 1, 0, 0);
  sctx.clearRect(0, 0, W, H);
  drawBackground(sctx, project, state, deps, W, H);
  drawIllustrations(sctx, project, state, deps, W, H);
  drawCharacters(sctx, project, state, deps, W, H);
  drawVideos(sctx, state, deps, W, H);

  const cam = state.camera;
  ctx.save();
  const filter = buildFilter(cam);
  if (filter !== 'none') ctx.filter = filter;
  ctx.translate(W / 2 + cam.x * W + cam.shakeX, H / 2 + cam.y * H + cam.shakeY);
  if (cam.rotate) ctx.rotate((cam.rotate * Math.PI) / 180);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-W / 2, -H / 2);
  ctx.drawImage(stage, 0, 0);
  ctx.restore();
  ctx.filter = 'none';

  drawParticles(ctx, state.particles, W, H);
  drawMasks(ctx, state.masks, W, H);

  if (state.paragraph) drawParagraph(ctx, project, state, W, H);
  else drawDialogueBox(ctx, project, state, deps, W, H);

  drawFloatTexts(ctx, state, W, H);

  if (state.curtain.amount > 0.001) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, state.curtain.amount);
    ctx.fillStyle = state.curtain.color;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  ctx.restore();
}
