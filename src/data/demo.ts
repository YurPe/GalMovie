/**
 * 示例工程：内置素材全部由 SVG / WAV 在运行时生成，
 * 因此不依赖任何外部文件即可完整体验时间轴、音频、立绘切换与导出。
 */

import type { Asset, Block, Character, Project } from '../types/project';
import { createProject, defaultDistances, defaultDialogueStyles } from '../types/defaults';

// ---------------------------------------------------------------------------
// SVG 背景
// ---------------------------------------------------------------------------

function svgUrl(svg: string): string {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

const BG_RAIN = svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0a1024"/><stop offset="0.55" stop-color="#16233f"/><stop offset="1" stop-color="#2a3550"/>
    </linearGradient>
    <radialGradient id="moon" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#e8eeff" stop-opacity="0.95"/><stop offset="0.55" stop-color="#b9c8ee" stop-opacity="0.35"/><stop offset="1" stop-color="#b9c8ee" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="city" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#141d33"/><stop offset="1" stop-color="#0b1120"/>
    </linearGradient>
    <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1b2437"/><stop offset="1" stop-color="#0e1524"/>
    </linearGradient>
  </defs>
  <rect width="1920" height="1080" fill="url(#sky)"/>
  <circle cx="1460" cy="220" r="260" fill="url(#moon)"/>
  <circle cx="1460" cy="220" r="62" fill="#eef3ff" opacity="0.92"/>
  <g fill="url(#city)" opacity="0.85">
    <rect x="0" y="560" width="130" height="380"/><rect x="120" y="610" width="90" height="330"/>
    <rect x="230" y="520" width="150" height="420"/><rect x="400" y="640" width="120" height="300"/>
    <rect x="540" y="580" width="100" height="360"/><rect x="660" y="660" width="160" height="280"/>
    <rect x="840" y="600" width="120" height="340"/><rect x="980" y="540" width="140" height="400"/>
    <rect x="1140" y="650" width="110" height="290"/><rect x="1270" y="590" width="170" height="350"/>
    <rect x="1460" y="620" width="130" height="320"/><rect x="1610" y="560" width="150" height="380"/>
    <rect x="1780" y="650" width="140" height="290"/>
  </g>
  <g fill="#f6d488" opacity="0.55">
    <rect x="150" y="640" width="10" height="14"/><rect x="270" y="570" width="10" height="14"/>
    <rect x="310" y="620" width="10" height="14"/><rect x="590" y="640" width="10" height="14"/>
    <rect x="720" y="700" width="10" height="14"/><rect x="1010" y="600" width="10" height="14"/>
    <rect x="1050" y="660" width="10" height="14"/><rect x="1320" y="640" width="10" height="14"/>
    <rect x="1660" y="620" width="10" height="14"/><rect x="1830" y="700" width="10" height="14"/>
  </g>
  <rect y="880" width="1920" height="200" fill="url(#floor)"/>
  <g stroke="#8fa6cc" stroke-width="7" fill="none" opacity="0.55">
    <path d="M0 812 H1920"/><path d="M0 872 H1920"/>
    <path d="M120 812 V1080"/><path d="M560 812 V1080"/><path d="M1000 812 V1080"/>
    <path d="M1440 812 V1080"/><path d="M1880 812 V1080"/>
  </g>
  <g stroke="#cfe0ff" stroke-width="2.5" opacity="0.35" stroke-linecap="round">
    <path d="M200 120 L150 340"/><path d="M420 60 L370 280"/><path d="M700 180 L650 400"/>
    <path d="M980 90 L930 310"/><path d="M1240 200 L1190 420"/><path d="M1720 140 L1670 360"/>
    <path d="M300 460 L250 680"/><path d="M860 420 L810 640"/><path d="M1560 460 L1510 680"/>
  </g>
  <ellipse cx="960" cy="1060" rx="900" ry="120" fill="#8fa6cc" opacity="0.06"/>
</svg>`);

const BG_MORNING = svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
  <defs>
    <linearGradient id="sky2" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffe7c8"/><stop offset="0.5" stop-color="#ffd0ae"/><stop offset="1" stop-color="#f6b58e"/>
    </linearGradient>
    <linearGradient id="room" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#3a2f3c"/><stop offset="1" stop-color="#241d29"/>
    </linearGradient>
    <linearGradient id="ray" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#fff3d8" stop-opacity="0.7"/><stop offset="1" stop-color="#fff3d8" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect width="1920" height="1080" fill="url(#room)"/>
  <rect x="240" y="90" width="880" height="640" rx="10" fill="url(#sky2)"/>
  <g stroke="#5a4a56" stroke-width="18" fill="none">
    <rect x="240" y="90" width="880" height="640" rx="10"/>
    <path d="M680 90 V730"/><path d="M240 410 H1120"/>
  </g>
  <polygon points="1120,120 1920,420 1920,1080 1120,730" fill="url(#ray)" opacity="0.5"/>
  <rect y="860" width="1920" height="220" fill="#1c1620"/>
  <rect x="1180" y="470" width="360" height="400" rx="12" fill="#2b2330"/>
  <rect x="1210" y="500" width="300" height="180" rx="6" fill="#3a3040"/>
  <g fill="#ffd9a8" opacity="0.85">
    <circle cx="1460" cy="200" r="90" opacity="0.6"/>
    <circle cx="1460" cy="200" r="46"/>
  </g>
  <rect x="1430" y="600" width="110" height="180" rx="8" fill="#cdd8ea" opacity="0.35"/>
  <rect x="940" y="870" width="520" height="24" rx="8" fill="#161019"/>
</svg>`);

const BG_BLACK = svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080"><rect width="1920" height="1080" fill="#06080e"/></svg>`);

// ---------------------------------------------------------------------------
// SVG 角色立绘（平涂风格）
// ---------------------------------------------------------------------------

type Expr = 'normal' | 'smile' | 'shy' | 'surprise' | 'sad';

function charSvg(opts: {
  hair: string;
  hairDark: string;
  eyes: string;
  cloth: string;
  clothDark: string;
  skin?: string;
  longHair?: boolean;
  expr: Expr;
  /** 水手领颜色（深色制服用白领，浅色制服用灰领） */
  collar?: string;
  ribbon?: string;
}): string {
  const skin = opts.skin ?? '#f7ddcf';
  const skinShade = '#e8c3b3';
  const eyes = opts.eyes;
  const brow = opts.hairDark;
  const collar = opts.collar ?? '#f6f8ff';
  const ribbon = opts.ribbon ?? '#d6536c';

  const lash = opts.hairDark;
  const eye = (cx: number) => {
    if (opts.expr === 'smile') {
      return `<path d="M${cx - 34} 386 q34 -34 68 0" stroke="${lash}" stroke-width="9" fill="none" stroke-linecap="round"/>`;
    }
    if (opts.expr === 'surprise') {
      return `<ellipse cx="${cx}" cy="382" rx="40" ry="47" fill="#ffffff"/>
        <ellipse cx="${cx}" cy="386" rx="17" ry="22" fill="${eyes}"/>
        <circle cx="${cx}" cy="388" r="9" fill="#1b1f33"/>
        <circle cx="${cx - 6}" cy="374" r="6" fill="#ffffff" opacity="0.95"/>
        <path d="M${cx - 42} 340 q42 -24 84 -4" stroke="${lash}" stroke-width="9" fill="none" stroke-linecap="round"/>`;
    }
    if (opts.expr === 'sad') {
      return `<ellipse cx="${cx}" cy="388" rx="34" ry="40" fill="#ffffff"/>
        <ellipse cx="${cx}" cy="394" rx="24" ry="30" fill="${eyes}"/>
        <circle cx="${cx}" cy="396" r="12" fill="#1b1f33"/>
        <circle cx="${cx - 8}" cy="382" r="7" fill="#ffffff" opacity="0.9"/>
        <path d="M${cx - 40} 346 q40 -14 80 8" stroke="${lash}" stroke-width="9" fill="none" stroke-linecap="round"/>`;
    }
    return `<ellipse cx="${cx}" cy="386" rx="35" ry="42" fill="#ffffff"/>
      <ellipse cx="${cx}" cy="390" rx="25" ry="33" fill="${eyes}"/>
      <ellipse cx="${cx}" cy="394" rx="12" ry="19" fill="#171b2b"/>
      <circle cx="${cx - 9}" cy="372" r="8.5" fill="#ffffff" opacity="0.96"/>
      <circle cx="${cx + 9}" cy="406" r="4.5" fill="#ffffff" opacity="0.55"/>
      <path d="M${cx - 40} 346 q40 -22 80 -2" stroke="${lash}" stroke-width="10" fill="none" stroke-linecap="round"/>`;
  };

  const mouth =
    opts.expr === 'smile'
      ? `<path d="M424 448 q26 24 52 0" stroke="#c2636f" stroke-width="6" fill="none" stroke-linecap="round"/>`
      : opts.expr === 'surprise'
        ? `<ellipse cx="450" cy="456" rx="14" ry="19" fill="#b85260"/>`
        : opts.expr === 'sad'
          ? `<path d="M428 462 q22 -14 44 0" stroke="#c2636f" stroke-width="6" fill="none" stroke-linecap="round"/>`
          : `<path d="M432 452 q18 10 36 0" stroke="#c2636f" stroke-width="5.5" fill="none" stroke-linecap="round"/>`;

  const blush =
    opts.expr === 'shy' || opts.expr === 'smile'
      ? `<ellipse cx="344" cy="428" rx="40" ry="19" fill="#f18e99" opacity="0.32"/><ellipse cx="556" cy="428" rx="40" ry="19" fill="#f18e99" opacity="0.32"/><g stroke="#f18e99" stroke-width="3" opacity="0.4" stroke-linecap="round"><path d="M326 438 l22 -16"/><path d="M342 440 l22 -16"/><path d="M556 438 l22 -16"/><path d="M572 440 l22 -16"/></g>`
      : '';

  const backHair = opts.longHair
    ? `<path d="M450 168 C300 168 236 300 244 470 C252 620 256 780 274 980 L370 944 C346 800 338 660 344 528 C310 404 348 300 450 292 C552 300 590 404 556 528 C562 660 554 800 530 944 L626 980 C644 780 648 620 656 470 C664 300 600 168 450 168 Z" fill="${opts.hairDark}"/>
       <path d="M292 336 C266 460 264 600 278 760 L326 748 C316 600 316 460 338 344 Z" fill="${opts.hair}"/>
       <path d="M608 336 C634 460 636 600 622 760 L574 748 C584 600 584 460 562 344 Z" fill="${opts.hair}"/>`
    : `<path d="M450 176 C320 176 260 300 270 450 C276 540 280 610 292 690 L360 674 C346 590 340 540 344 486 C318 400 350 308 450 300 C550 308 582 400 556 486 C560 540 554 590 540 674 L608 690 C620 610 624 540 630 450 C640 300 580 176 450 176 Z" fill="${opts.hairDark}"/>`;

  return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1350" viewBox="0 0 900 1350">
  <defs>
    <linearGradient id="hair" x1="0" y1="0" x2="0.3" y2="1">
      <stop offset="0" stop-color="${opts.hair}"/><stop offset="1" stop-color="${opts.hairDark}"/>
    </linearGradient>
    <linearGradient id="cloth" x1="0" y1="0" x2="0.35" y2="1">
      <stop offset="0" stop-color="${opts.cloth}"/><stop offset="1" stop-color="${opts.clothDark}"/>
    </linearGradient>
    <linearGradient id="skinG" x1="0" y1="0" x2="0.25" y2="1">
      <stop offset="0" stop-color="${skin}"/><stop offset="1" stop-color="${skinShade}"/>
    </linearGradient>
    <radialGradient id="cheek" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#f6b3ae" stop-opacity="0.5"/><stop offset="1" stop-color="#f6b3ae" stop-opacity="0"/>
    </radialGradient>
  </defs>
  ${backHair}
  <!-- 肩与身体 -->
  <path d="M450 548 C410 548 376 560 348 586 C276 642 232 756 212 902 L194 1350 L706 1350 L688 902 C668 756 624 642 552 586 C524 560 490 548 450 548 Z" fill="url(#cloth)"/>
  <path d="M348 586 C300 700 276 900 270 1140 L336 1160 C342 950 362 784 400 660 Z" fill="rgba(0,0,0,0.16)"/>
  <path d="M212 902 C204 1040 198 1200 194 1350 L250 1350 C252 1180 258 1030 268 900 Z" fill="rgba(255,255,255,0.05)"/>
  <!-- 脖子 -->
  <path d="M406 438 h88 v104 c0 32 -88 32 -88 0 Z" fill="${skinShade}"/>
  <ellipse cx="450" cy="474" rx="62" ry="15" fill="${skinShade}" opacity="0.35"/>
  <!-- 水手领 -->
  <path d="M450 552 L392 578 L356 648 L404 722 L450 690 L496 722 L544 648 L508 578 Z" fill="${collar}" opacity="0.97"/>
  <path d="M450 566 L414 598 L450 690 L486 598 Z" fill="${opts.clothDark}" opacity="0.4"/>
  <path d="M450 556 L392 582 L360 650" stroke="rgba(90,100,130,0.35)" stroke-width="3" fill="none"/>
  <path d="M450 556 L508 582 L540 650" stroke="rgba(90,100,130,0.35)" stroke-width="3" fill="none"/>
  <path d="M450 700 l-40 -20 v40 z" fill="${ribbon}"/>
  <path d="M450 700 l40 -20 v40 z" fill="${ribbon}"/>
  <circle cx="450" cy="700" r="11" fill="${ribbon}" stroke="rgba(255,255,255,0.5)" stroke-width="2"/>
  <path d="M382 766 L344 1350 M518 766 L556 1350" stroke="rgba(0,0,0,0.12)" stroke-width="4"/>
  <!-- 手臂与衣褶：让平涂的身体有结构 -->
  <path d="M356 606 C322 670 306 760 302 880 L306 1350 L368 1350 C356 1090 362 780 404 664 Z" fill="rgba(0,0,0,0.08)"/>
  <path d="M544 606 C578 670 594 760 598 880 L594 1350 L532 1350 C544 1090 538 780 496 664 Z" fill="rgba(255,255,255,0.07)"/>
  <path d="M368 1350 C366 1150 372 900 410 720" stroke="rgba(0,0,0,0.1)" stroke-width="3" fill="none"/>
  <path d="M532 1350 C534 1150 528 900 490 720" stroke="rgba(0,0,0,0.1)" stroke-width="3" fill="none"/>
  <path d="M450 900 q-14 120 -6 450" stroke="rgba(0,0,0,0.07)" stroke-width="3" fill="none"/>
  <!-- 头 -->
  <ellipse cx="450" cy="332" rx="122" ry="146" fill="url(#skinG)"/>
  <ellipse cx="326" cy="360" rx="23" ry="35" fill="${skinShade}"/>
  <ellipse cx="574" cy="360" rx="23" ry="35" fill="${skinShade}"/>
  <ellipse cx="450" cy="400" rx="112" ry="70" fill="url(#cheek)"/>
  <!-- 前发 -->
  <path d="M296 352 C304 238 362 186 450 186 C538 186 596 238 604 352 C578 306 552 274 518 256 C500 306 478 338 450 346 C422 338 400 306 382 256 C348 274 322 306 296 352 Z" fill="url(#hair)"/>
  <path d="M450 186 C374 186 322 246 306 330 C344 288 386 264 450 258 C514 264 556 288 594 330 C578 246 526 186 450 186 Z" fill="${opts.hair}"/>
  <path d="M330 306 q52 -72 146 -66 q-58 16 -92 76" fill="rgba(255,255,255,0.13)"/>
  <path d="M474 186 q28 -44 66 -26 q-20 8 -30 28" fill="${opts.hair}" opacity="0.95"/>
  <!-- 眉毛 -->
  <path d="M340 300 q40 -18 80 -4" stroke="${brow}" stroke-width="8" fill="none" stroke-linecap="round" opacity="0.9"/>
  <path d="M480 296 q40 -14 80 4" stroke="${brow}" stroke-width="8" fill="none" stroke-linecap="round" opacity="0.9"/>
  ${eye(382)}${eye(518)}
  <!-- 鼻子 -->
  <path d="M450 424 q7 10 -1 14" stroke="${skinShade}" stroke-width="5" fill="none" stroke-linecap="round"/>
  ${blush}
  ${mouth}
  <!-- 发饰 -->
  <g transform="translate(606 290)">
    <path d="M0 0 l46 -22 -6 38 34 14 -48 18 Z" fill="#e88fb6" opacity="0.95"/>
    <circle cx="10" cy="10" r="9" fill="#ffe6f2"/>
  </g>
</svg>`);
}

const CHAR_AYANE: Record<Expr, string> = {
  normal: charSvg({ hair: '#7c8fd8', hairDark: '#3f4a80', eyes: '#4a5aa8', cloth: '#2c3550', clothDark: '#1c2338', longHair: true, expr: 'normal' }),
  smile: charSvg({ hair: '#7c8fd8', hairDark: '#3f4a80', eyes: '#4a5aa8', cloth: '#2c3550', clothDark: '#1c2338', longHair: true, expr: 'smile' }),
  shy: charSvg({ hair: '#7c8fd8', hairDark: '#3f4a80', eyes: '#4a5aa8', cloth: '#2c3550', clothDark: '#1c2338', longHair: true, expr: 'shy' }),
  surprise: charSvg({ hair: '#7c8fd8', hairDark: '#3f4a80', eyes: '#4a5aa8', cloth: '#2c3550', clothDark: '#1c2338', longHair: true, expr: 'surprise' }),
  sad: charSvg({ hair: '#7c8fd8', hairDark: '#3f4a80', eyes: '#4a5aa8', cloth: '#2c3550', clothDark: '#1c2338', longHair: true, expr: 'sad' }),
};

const CHAR_SAYO: Record<Expr, string> = {
  normal: charSvg({ hair: '#e8a2c0', hairDark: '#a85f83', eyes: '#c05a7f', cloth: '#f6f1ea', clothDark: '#d8cfc4', collar: '#e4e8f2', ribbon: '#6f6790', expr: 'normal', longHair: false }),
  smile: charSvg({ hair: '#e8a2c0', hairDark: '#a85f83', eyes: '#c05a7f', cloth: '#f6f1ea', clothDark: '#d8cfc4', collar: '#e4e8f2', ribbon: '#6f6790', expr: 'smile', longHair: false }),
  shy: charSvg({ hair: '#e8a2c0', hairDark: '#a85f83', eyes: '#c05a7f', cloth: '#f6f1ea', clothDark: '#d8cfc4', collar: '#e4e8f2', ribbon: '#6f6790', expr: 'shy', longHair: false }),
  surprise: charSvg({ hair: '#e8a2c0', hairDark: '#a85f83', eyes: '#c05a7f', cloth: '#f6f1ea', clothDark: '#d8cfc4', collar: '#e4e8f2', ribbon: '#6f6790', expr: 'surprise', longHair: false }),
  sad: charSvg({ hair: '#e8a2c0', hairDark: '#a85f83', eyes: '#c05a7f', cloth: '#f6f1ea', clothDark: '#d8cfc4', collar: '#e4e8f2', ribbon: '#6f6790', expr: 'sad', longHair: false }),
};

// ---------------------------------------------------------------------------
// WAV 生成（示例 BGM / 音效）
// ---------------------------------------------------------------------------

const NOTE = (n: number) => 440 * Math.pow(2, (n - 69) / 12); // MIDI → Hz

function synthWav(opts: {
  duration: number;
  notes: { t: number; dur: number; midi: number; gain: number }[];
  pad?: { midi: number; gain: number }[];
  sampleRate?: number;
}): string {
  const sr = opts.sampleRate ?? 22050;
  const n = Math.floor(opts.duration * sr);
  const data = new Float32Array(n);
  const addNote = (t0: number, dur: number, freq: number, gain: number, kind: 'piano' | 'pad' | 'chime') => {
    const start = Math.floor(t0 * sr);
    const len = Math.floor(dur * sr);
    for (let i = 0; i < len; i++) {
      const idx = start + i;
      if (idx < 0 || idx >= n) continue;
      const t = i / sr;
      const env =
        kind === 'pad'
          ? Math.min(1, t / 0.6) * Math.min(1, (dur - t) / 0.8)
          : kind === 'chime'
            ? Math.exp(-t * 3.4)
            : Math.exp(-t * 1.9) * Math.min(1, t / 0.008);
      const w =
        kind === 'piano'
          ? Math.sin(2 * Math.PI * freq * t) * 0.62 +
            Math.sin(4 * Math.PI * freq * t) * 0.2 +
            Math.sin(6 * Math.PI * freq * t) * 0.08
          : kind === 'pad'
            ? Math.sin(2 * Math.PI * freq * t) * 0.7 + Math.sin(2 * Math.PI * freq * 1.005 * t) * 0.3
            : Math.sin(2 * Math.PI * freq * t) * 0.8 + Math.sin(2 * Math.PI * freq * 2 * t) * 0.3;
      data[idx] += w * env * gain;
    }
  };
  for (const nt of opts.notes) addNote(nt.t, nt.dur, NOTE(nt.midi), nt.gain, 'piano');
  for (const p of opts.pad ?? []) addNote(0, opts.duration, NOTE(p.midi), p.gain, 'pad');
  // 简单低通 + 归一
  let max = 0.0001;
  for (let i = 0; i < n; i++) max = Math.max(max, Math.abs(data[i]));
  const scale = 0.72 / max;
  const bytes = new Uint8Array(44 + n * 2);
  const view = new DataView(bytes.buffer);
  const wstr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) bytes[off + i] = s.charCodeAt(i);
  };
  wstr(0, 'RIFF');
  view.setUint32(4, 36 + n * 2, true);
  wstr(8, 'WAVE');
  wstr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sr, true);
  view.setUint32(28, sr * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  wstr(36, 'data');
  view.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, data[i] * scale));
    view.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
  }
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return 'data:audio/wav;base64,' + btoa(bin);
}

const BGM_RAIN = synthWav({
  duration: 20,
  pad: [
    { midi: 45, gain: 0.1 },
    { midi: 52, gain: 0.07 },
    { midi: 57, gain: 0.05 },
  ],
  notes: [
    { t: 0.0, dur: 2.4, midi: 69, gain: 0.16 },
    { t: 0.5, dur: 2.4, midi: 72, gain: 0.13 },
    { t: 1.0, dur: 2.6, midi: 76, gain: 0.11 },
    { t: 2.6, dur: 2.2, midi: 74, gain: 0.14 },
    { t: 3.1, dur: 2.4, midi: 77, gain: 0.1 },
    { t: 4.2, dur: 2.6, midi: 69, gain: 0.15 },
    { t: 4.7, dur: 2.4, midi: 72, gain: 0.12 },
    { t: 5.4, dur: 2.6, midi: 76, gain: 0.1 },
    { t: 6.8, dur: 2.4, midi: 71, gain: 0.14 },
    { t: 7.4, dur: 2.4, midi: 74, gain: 0.11 },
    { t: 9.0, dur: 2.6, midi: 69, gain: 0.15 },
    { t: 9.6, dur: 2.6, midi: 72, gain: 0.12 },
    { t: 10.4, dur: 2.8, midi: 76, gain: 0.1 },
    { t: 12.0, dur: 2.4, midi: 74, gain: 0.13 },
    { t: 12.6, dur: 2.6, midi: 71, gain: 0.11 },
    { t: 14.4, dur: 3.0, midi: 69, gain: 0.14 },
    { t: 15.0, dur: 3.0, midi: 72, gain: 0.1 },
    { t: 16.4, dur: 2.8, midi: 67, gain: 0.12 },
  ],
});

const SE_RAIN = synthWav({
  duration: 3,
  pad: [{ midi: 40, gain: 0.02 }],
  notes: [
    { t: 0.0, dur: 2.4, midi: 84, gain: 0.1 },
    { t: 0.18, dur: 2.2, midi: 88, gain: 0.07 },
    { t: 0.36, dur: 2.0, midi: 91, gain: 0.05 },
  ],
});

// ---------------------------------------------------------------------------
// 组装示例工程
// ---------------------------------------------------------------------------

export function buildDemoProject(): Project {
  const project = createProject('雨夜 · 天台');
  project.canvas = { width: 1920, height: 1080, fps: 30 };
  project.defaultBgColor = '#0a1024';
  project.distances = defaultDistances();
  project.dialogueStyles = defaultDialogueStyles();
  project.defaultStyleId = 'style-classic';
  project.settings = { ...project.settings, masterVolume: 0.85, defaultTextSpeed: 24 };

  const now = Date.now();
  const mk = (id: string, name: string, kind: Asset['kind'], url: string, extra: Partial<Asset> = {}): Asset => ({
    id,
    name,
    kind,
    mime: kind === 'image' ? 'image/svg+xml' : kind === 'audio' ? 'audio/wav' : 'video/mp4',
    url,
    addedAt: now,
    ...extra,
  });

  project.assets = [
    mk('demo-bg-rain', '雨夜天台.svg', 'image', BG_RAIN, { width: 1920, height: 1080 }),
    mk('demo-bg-morning', '清晨房间.svg', 'image', BG_MORNING, { width: 1920, height: 1080 }),
    mk('demo-bg-black', '纯黑.svg', 'image', BG_BLACK, { width: 1920, height: 1080 }),
    mk('demo-ayane-normal', '雨音_平静.svg', 'image', CHAR_AYANE.normal, { width: 900, height: 1350 }),
    mk('demo-ayane-smile', '雨音_微笑.svg', 'image', CHAR_AYANE.smile, { width: 900, height: 1350 }),
    mk('demo-ayane-shy', '雨音_害羞.svg', 'image', CHAR_AYANE.shy, { width: 900, height: 1350 }),
    mk('demo-ayane-surprise', '雨音_惊讶.svg', 'image', CHAR_AYANE.surprise, { width: 900, height: 1350 }),
    mk('demo-sayo-normal', '小夜_平静.svg', 'image', CHAR_SAYO.normal, { width: 900, height: 1350 }),
    mk('demo-sayo-smile', '小夜_微笑.svg', 'image', CHAR_SAYO.smile, { width: 900, height: 1350 }),
    mk('demo-bgm-rain', '雨夜主题曲.wav', 'audio', BGM_RAIN, { duration: 20 }),
    mk('demo-se-rain', '风铃.wav', 'audio', SE_RAIN, { duration: 3 }),
  ];

  const ayane: Character = {
    id: 'char-ayane',
    name: '雨音',
    color: '#8fa4ff',
    baseHeightRatio: 0.98,
    sprites: [
      { id: 'spr-ayane-normal', exprName: '平静', assetId: 'demo-ayane-normal', avatarCrop: [0.344, 0.142, 0.312, 0.21] },
      { id: 'spr-ayane-smile', exprName: '微笑', assetId: 'demo-ayane-smile', avatarCrop: [0.344, 0.142, 0.312, 0.21] },
      { id: 'spr-ayane-shy', exprName: '害羞', assetId: 'demo-ayane-shy', avatarCrop: [0.344, 0.142, 0.312, 0.21] },
      { id: 'spr-ayane-surprise', exprName: '惊讶', assetId: 'demo-ayane-surprise', avatarCrop: [0.344, 0.142, 0.312, 0.21] },
    ],
    defaultSpriteId: 'spr-ayane-normal',
    showAvatar: true,
    defaultDistanceId: 'mid',
    defaultPositionId: 'mid-center',
    flip: false,
  };
  const sayo: Character = {
    id: 'char-sayo',
    name: '小夜',
    color: '#f0a8c8',
    baseHeightRatio: 0.94,
    sprites: [
      { id: 'spr-sayo-normal', exprName: '平静', assetId: 'demo-sayo-normal', avatarCrop: [0.344, 0.142, 0.312, 0.21] },
      { id: 'spr-sayo-smile', exprName: '微笑', assetId: 'demo-sayo-smile', avatarCrop: [0.344, 0.142, 0.312, 0.21] },
    ],
    defaultSpriteId: 'spr-sayo-normal',
    showAvatar: true,
    defaultDistanceId: 'far',
    defaultPositionId: 'far-left',
    flip: false,
  };
  project.characters = [ayane, sayo];

  // ---- 时间轴编排 ----
  const blocks: Block[] = [];
  let cursor = 0;
  const push = (b: Block, advance = 0) => {
    blocks.push(b);
    if (advance > 0) cursor += advance;
  };

  // 场 1：雨夜天台
  push({ id: 'b-scene-1', type: 'scene', start: 0, dur: 1.2, enabled: true, bgAssetId: 'demo-bg-rain', transition: 'fade', transitionDur: 1.2, color: '#0a1024' });
  push({ id: 'b-rain', type: 'particle', start: 0.2, dur: 0, enabled: true, preset: 'rain', density: 90, speed: 1, wind: 0.25, opacity: 0.8, holdDur: 15 });
  push({ id: 'b-bgm', type: 'sound', start: 0.1, dur: 0, enabled: true, assetId: 'demo-bgm-rain', soundKind: 'bgm', volume: 0.5, loop: true, fadeIn: 2.5, fadeOut: 1.5, startOffset: 0, label: '雨夜主题曲' });
  push({ id: 'b-show-ayane', type: 'showCharacter', start: 1.0, dur: 0.6, enabled: true, characterId: 'char-ayane', spriteId: 'spr-ayane-normal', distanceId: 'mid', positionId: 'mid-center', opacity: 1, layer: 0, enter: 'fade', enterDur: 0.6 });

  cursor = 1.8;
  push({ id: 'b-dlg-1', type: 'dialogue', start: cursor, dur: 2.8, enabled: true, characterId: 'char-ayane', spriteId: 'spr-ayane-normal', text: '……你终于来了。', holdMode: 'auto', hold: 1 }, 2.8);
  push({ id: 'b-nar-1', type: 'narration', start: cursor, dur: 2.6, enabled: true, text: '雨声把后半句话吞掉了。', holdMode: 'auto', hold: 0.8 }, 2.6);
  push({ id: 'b-dlg-2', type: 'dialogue', start: cursor, dur: 3.2, enabled: true, characterId: 'char-ayane', spriteId: 'spr-ayane-smile', text: '我以为，你不会来。', holdMode: 'auto', hold: 1.1 }, 3.2);
  push({ id: 'b-cam-1', type: 'camera', start: cursor - 0.6, dur: 2.4, enabled: true, params: { zoom: 1.14, x: 0, y: -0.02, rotate: 0, blur: 0, brightness: 1, contrast: 1, saturation: 1, hue: 0, shake: 0, easing: 'easeInOut' } });
  push({ id: 'b-dlg-3', type: 'dialogue', start: cursor, dur: 2.4, enabled: true, characterId: 'char-ayane', spriteId: 'spr-ayane-shy', text: '……笨蛋。', holdMode: 'manual', hold: 1.4 }, 2.4);
  push({ id: 'b-float-1', type: 'floatingText', start: cursor - 1.2, dur: 4.2, enabled: true, text: '雨夜 · 天台', x: 0.5, y: 0.24, size: 46, color: '#ffffff', strokeColor: 'rgba(60,90,160,0.7)', strokeWidth: 2, fontFamily: '"Source Han Serif SC", "Songti SC", serif', align: 'center', enter: 'floatDown', exit: 'fade', enterDur: 0.9, exitDur: 0.9, holdDur: 2.4, rotate: 0, opacity: 0.95 });
  push({ id: 'b-se-1', type: 'sound', start: cursor - 0.4, dur: 3, enabled: true, assetId: 'demo-se-rain', soundKind: 'se', volume: 0.5, loop: false, fadeIn: 0.05, fadeOut: 0.6, startOffset: 0, label: '风铃' });
  push({ id: 'b-curtain-1', type: 'curtain', start: cursor + 0.6, dur: 1.8, enabled: true, action: 'closeOpen', color: '#000000', closeDur: 0.9, openDur: 0.9 });
  cursor += 2.4;

  // 场 2：清晨房间
  const scene2 = cursor + 0.9;
  push({ id: 'b-scene-2', type: 'scene', start: scene2, dur: 1.4, enabled: true, bgAssetId: 'demo-bg-morning', transition: 'crossfade', transitionDur: 1.4, color: '#ffd0ae' });
  push({ id: 'b-cam-reset', type: 'camera', start: scene2, dur: 0.01, enabled: true, reset: true, params: { zoom: 1, x: 0, y: 0, rotate: 0, blur: 0, brightness: 1, contrast: 1, saturation: 1, hue: 0, shake: 0, easing: 'easeInOut' } });
  push({ id: 'b-remove-ayane', type: 'removeCharacter', start: scene2, dur: 0.4, enabled: true, characterId: 'char-ayane', exit: 'fade', exitDur: 0.4 });
  push({ id: 'b-stop-bgm', type: 'stopSound', start: scene2 + 0.2, dur: 0, enabled: true, target: 'bgm', fade: 1.2 });
  push({ id: 'b-show-sayo', type: 'showCharacter', start: scene2 + 0.8, dur: 0.5, enabled: true, characterId: 'char-sayo', spriteId: 'spr-sayo-smile', distanceId: 'mid', positionId: 'mid-lmid', opacity: 1, layer: 1, enter: 'fade', enterDur: 0.5 });
  cursor = scene2 + 1.4;
  push({ id: 'b-dlg-4', type: 'dialogue', start: cursor, dur: 3, enabled: true, characterId: 'char-sayo', spriteId: 'spr-sayo-smile', text: '早上好。昨夜你在天台待到几点？', holdMode: 'auto', hold: 1 }, 3);
  push({ id: 'b-dlg-5', type: 'dialogue', start: cursor, dur: 2.6, enabled: true, characterId: 'char-ayane', spriteId: 'spr-ayane-surprise', text: '诶……你怎么知道？', holdMode: 'auto', hold: 0.9 }, 2.6);
  // 雨音重新上场（对话自动上场，但这里给一个明确的站立位）
  push({ id: 'b-show-ayane-2', type: 'showCharacter', start: cursor - 2.3, dur: 0.45, enabled: true, characterId: 'char-ayane', spriteId: 'spr-ayane-surprise', distanceId: 'mid', positionId: 'mid-rmid', opacity: 1, layer: 2, enter: 'fade', enterDur: 0.45 });
  push({ id: 'b-dlg-6', type: 'dialogue', start: cursor, dur: 3.4, enabled: true, characterId: 'char-sayo', spriteId: 'spr-sayo-smile', text: '因为你的头发还是湿的呀。', holdMode: 'auto', hold: 1.2 }, 3.4);
  push({ id: 'b-dlg-7', type: 'dialogue', start: cursor, dur: 2.8, enabled: true, characterId: 'char-ayane', spriteId: 'spr-ayane-shy', text: '……不许笑。', holdMode: 'manual', hold: 1.5 }, 2.8);
  push({ id: 'b-curtain-2', type: 'curtain', start: cursor, dur: 1.4, enabled: true, action: 'close', color: '#000000', closeDur: 1.4, openDur: 1 });
  push({ id: 'b-stop-all', type: 'stopSound', start: cursor + 1.5, dur: 0, enabled: true, target: 'all', fade: 1 });
  const end = cursor + 1.6;

  project.blocks = blocks;
  project.settings = { ...project.settings };

  // 让长度信息正确
  (project as any).duration = end;
  return project;
}
