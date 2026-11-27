import type { ParticlePreset } from '../types/project';
import type { ParticleState } from './state';

/** 确定性伪随机：同一个种子返回同一个 0..1 */
export function rand(seed: number): number {
  let t = seed + 0x6d2b79f5;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const PRESET_TUNING: Record<ParticlePreset, { speed: number; drift: number; size: number; alpha: number; twinkle: boolean }> = {
  snow: { speed: 0.06, drift: 0.02, size: 3.2, alpha: 0.85, twinkle: false },
  rain: { speed: 0.55, drift: 0.07, size: 14, alpha: 0.5, twinkle: false },
  sakura: { speed: 0.05, drift: 0.05, size: 9, alpha: 0.9, twinkle: false },
  fireflies: { speed: 0.02, drift: 0.03, size: 4, alpha: 0.9, twinkle: true },
  stars: { speed: 0.006, drift: 0.002, size: 2, alpha: 0.8, twinkle: true },
  fog: { speed: 0.012, drift: 0.01, size: 160, alpha: 0.08, twinkle: false },
  bubbles: { speed: -0.05, drift: 0.02, size: 6, alpha: 0.6, twinkle: false },
};

function drawSnow(ctx: CanvasRenderingContext2D, s: ParticleState, W: number, H: number, per: number) {
  const tune = PRESET_TUNING.snow;
  for (let i = 0; i < per; i++) {
    const r1 = rand(i * 7 + 1);
    const r2 = rand(i * 13 + 5);
    const r3 = rand(i * 31 + 9);
    const speed = (0.55 + r1 * 0.85) * s.speed;
    const size = (tune.size * (0.45 + r2 * 0.9)) * (H / 1080) * 1.1;
    const y = ((r3 + (s.age * speed * tune.speed) / 1) % 1.2) * H - 0.1 * H;
    const sway = Math.sin((s.age + r1 * 10) * 1.1 + i) * (18 + r2 * 26) * (H / 1080);
    const x = ((r2 + r1 * 0.3) % 1) * W + sway + s.wind * s.age * 12;
    ctx.globalAlpha = s.alpha * s.opacity * (0.35 + r1 * 0.55);
    ctx.fillStyle = s.color ?? '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRain(ctx: CanvasRenderingContext2D, s: ParticleState, W: number, H: number, per: number) {
  const tune = PRESET_TUNING.rain;
  ctx.strokeStyle = s.color ?? 'rgba(190, 220, 255, 0.9)';
  ctx.lineWidth = Math.max(1, 1.4 * (H / 1080));
  for (let i = 0; i < per; i++) {
    const r1 = rand(i * 11 + 3);
    const r2 = rand(i * 17 + 7);
    const speed = (1.6 + r1 * 1.8) * s.speed;
    const len = tune.size * (0.7 + r2 * 0.8) * (H / 1080) * 1.6;
    const y = ((r2 + s.age * speed * 0.35) % 1.15) * H - 0.05 * H;
    const x = (((r1 + s.age * s.wind * 0.15) % 1) * W * 1.1) - 0.05 * W;
    ctx.globalAlpha = s.alpha * s.opacity * (0.25 + r1 * 0.4) * tune.alpha;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len * 0.22 + s.wind * 18, y + len);
    ctx.stroke();
  }
}

function drawSakura(ctx: CanvasRenderingContext2D, s: ParticleState, W: number, H: number, per: number) {
  const tune = PRESET_TUNING.sakura;
  for (let i = 0; i < per; i++) {
    const r1 = rand(i * 19 + 2);
    const r2 = rand(i * 23 + 6);
    const r3 = rand(i * 29 + 8);
    const speed = (0.5 + r1 * 0.9) * s.speed;
    const size = tune.size * (0.5 + r2) * (H / 1080);
    const y = ((r3 + s.age * speed * 0.055) % 1.15) * H - 0.08 * H;
    const sway = Math.sin((s.age + r1 * 6) * 0.9 + i * 0.7) * (30 + r2 * 50) * (H / 1080);
    const x = ((r2 + r1 * 0.4) % 1) * W + sway + s.wind * s.age * 22;
    const rot = (s.age * (0.8 + r1 * 1.4) + i) % (Math.PI * 2);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = s.alpha * s.opacity * (0.45 + r1 * 0.45);
    ctx.fillStyle = s.color ?? '#ffd3e2';
    ctx.beginPath();
    ctx.ellipse(0, 0, size, size * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawFireflies(ctx: CanvasRenderingContext2D, s: ParticleState, W: number, H: number, per: number) {
  for (let i = 0; i < per; i++) {
    const r1 = rand(i * 37 + 4);
    const r2 = rand(i * 41 + 11);
    const r3 = rand(i * 43 + 13);
    const t = s.age * (0.25 + r1 * 0.4) * s.speed;
    const x = ((r2 + Math.sin(t + i) * 0.08 + s.wind * s.age * 0.05) % 1) * W;
    const y = ((r3 + Math.cos(t * 0.8 + i * 1.3) * 0.06) % 1) * H;
    const glow = 0.55 + 0.45 * Math.sin(s.age * (1.2 + r1 * 2) + i);
    const size = (2.2 + r2 * 2.6) * (H / 1080);
    const g = ctx.createRadialGradient(x, y, 0, x, y, size * 7);
    g.addColorStop(0, s.color ?? 'rgba(255, 240, 170, 0.95)');
    g.addColorStop(1, 'rgba(255, 230, 120, 0)');
    ctx.globalAlpha = s.alpha * s.opacity * glow * 0.9;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, size * 7, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStars(ctx: CanvasRenderingContext2D, s: ParticleState, W: number, H: number, per: number) {
  for (let i = 0; i < per; i++) {
    const r1 = rand(i * 53 + 5);
    const r2 = rand(i * 59 + 7);
    const x = r1 * W;
    const y = r2 * H * 0.85;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(s.age * (0.8 + r1) + i));
    const size = (1 + r2 * 2.2) * (H / 1080);
    ctx.globalAlpha = s.alpha * s.opacity * tw * 0.9;
    ctx.fillStyle = s.color ?? '#eaf2ff';
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFog(ctx: CanvasRenderingContext2D, s: ParticleState, W: number, H: number, per: number) {
  for (let i = 0; i < per; i++) {
    const r1 = rand(i * 61 + 3);
    const r2 = rand(i * 67 + 9);
    const size = (200 + r1 * 260) * (H / 1080);
    const x = ((r2 + s.age * 0.012 * (0.4 + r1)) % 1.3) * W - 0.15 * W;
    const y = (0.35 + r2 * 0.6) * H;
    const g = ctx.createRadialGradient(x, y, 0, x, y, size);
    g.addColorStop(0, s.color ?? 'rgba(220, 232, 255, 0.5)');
    g.addColorStop(1, 'rgba(220, 232, 255, 0)');
    ctx.globalAlpha = s.alpha * s.opacity * 0.5;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBubbles(ctx: CanvasRenderingContext2D, s: ParticleState, W: number, H: number, per: number) {
  for (let i = 0; i < per; i++) {
    const r1 = rand(i * 71 + 2);
    const r2 = rand(i * 73 + 6);
    const speed = 0.12 + r1 * 0.2;
    const size = (3 + r2 * 9) * (H / 1080);
    const y = H - (((r1 * H + s.age * speed * H) % (H * 1.1)) % H);
    const x = (r2 + Math.sin(s.age * 1.4 + i) * 0.02 + s.wind * s.age * 0.08) * W;
    ctx.globalAlpha = s.alpha * s.opacity * 0.55;
    ctx.strokeStyle = s.color ?? 'rgba(200, 240, 255, 0.9)';
    ctx.lineWidth = 1.2 * (H / 1080);
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.stroke();
  }
}

export function drawParticles(ctx: CanvasRenderingContext2D, states: ParticleState[], W: number, H: number): void {
  if (!states.length) return;
  ctx.save();
  for (const s of states) {
    if (s.alpha <= 0) continue;
    const per = Math.max(4, Math.round(s.density));
    switch (s.preset) {
      case 'snow':
        drawSnow(ctx, s, W, H, per);
        break;
      case 'rain':
        drawRain(ctx, s, W, H, per);
        break;
      case 'sakura':
        drawSakura(ctx, s, W, H, per);
        break;
      case 'fireflies':
        drawFireflies(ctx, s, W, H, per);
        break;
      case 'stars':
        drawStars(ctx, s, W, H, per);
        break;
      case 'fog':
        drawFog(ctx, s, W, H, Math.max(3, Math.round(per / 6)));
        break;
      case 'bubbles':
        drawBubbles(ctx, s, W, H, per);
        break;
      default:
        break;
    }
  }
  ctx.restore();
}
