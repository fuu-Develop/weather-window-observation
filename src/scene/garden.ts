import { FrameCtx, BW, HORIZON } from './core';
import { clamp, hash, hash2, hex, mulberry32, noise1, shade } from '../util';
import { Tinter } from '../gfx/tint';
import { seasonOf } from '../world';
import { S, scale2x, blit } from '../gfx/hires';

export const TREE = { x: 300, baseY: 188, ox: 241, oy: 34, w: 118, h: 156 };
export const BUSH = { ox: 12, oy: 120, w: 78, h: 52 };
export const WALL_TOP = 140;
export const LAWN_TOP = 154;

/** 季節ごとの葉の見た目 */
export interface Foliage {
  pal: [string, string, string]; // dark, mid, light
  density: number;
  accent?: string[];            // 花・実などの点描
  accentRate?: number;
  petals?: boolean;
  leafFall?: string[];           // 落ち葉の色
}
export function foliageFor(month: number): Foliage {
  switch (month) {
    case 3: return { pal: ['#c4688d', '#e48fb0', '#fbc9da'], density: 0.5, accent: ['#ffffff', '#ffe3ee'], accentRate: 0.12, petals: true };
    case 4: return { pal: ['#6fb04f', '#e58fb0', '#fbc9da'], density: 1, accent: ['#ffffff', '#f6a8c4', '#8cd062'], accentRate: 0.16, petals: true };
    case 5: return { pal: ['#3f8f3a', '#6cbd4e', '#a6e07a'], density: 1 };
    case 6: case 7: case 8: return { pal: ['#235f2e', '#368540', '#58a850'], density: 1 };
    case 9: return { pal: ['#587a2a', '#97a834', '#d6c040'], density: 1, accent: ['#e8b030'], accentRate: 0.08, leafFall: ['#d9a53a', '#c0792c'] };
    case 10: return { pal: ['#a8381c', '#da7a2a', '#f2b942'], density: 0.95, accent: ['#c8301c'], accentRate: 0.12, leafFall: ['#d9552b', '#e8892f', '#f1c24a'] };
    case 11: return { pal: ['#7a2e16', '#b85420', '#dc8a32'], density: 0.55, leafFall: ['#b8501e', '#d9892f', '#8a3a18'] };
    case 12: return { pal: ['#6a3a1c', '#8c5a26', '#b07a34'], density: 0.1, leafFall: ['#8c5a26', '#a9702f'] };
    default: return { pal: ['#6a3a1c', '#8c5a26', '#b07a34'], density: 0 };
  }
}

const mk = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  return [c, g] as const;
};

function pxDisc(g: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number) {
  for (let y = -ry; y <= ry; y++) {
    const hw = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry + 0.01))) + 0.5);
    g.fillRect(Math.round(cx) - hw, Math.round(cy) + y, hw * 2 + 1, 1);
  }
}

/* ───────── 静的な庭 (壁・芝・飛び石・花壇・葉) ───────── */
let gardenCv: HTMLCanvasElement | null = null;
let gardenSnow: HTMLCanvasElement | null = null;
let gardenHi: HTMLCanvasElement | null = null;
let lawnHi: HTMLCanvasElement | null = null;
let gardenSnowHi: HTMLCanvasElement | null = null;
let gardenKey = '';
let gardenSnowKey = '';

const LAWN: Record<string, string[]> = {
  spring: ['#86c660', '#72b456', '#62a24b', '#528f40'],
  summer: ['#6cb04a', '#5aa040', '#4a9038', '#3e7f30'],
  autumn: ['#a0b457', '#8ca64b', '#7a9440', '#688238'],
  winter: ['#a8ad7e', '#989468', '#867f5a', '#746d4e'],
};

function bakeGarden(f: FrameCtx) {
  const T = f.ot;
  const month = f.w.month;
  const season = seasonOf(month);
  if (!gardenCv) [gardenCv] = mk(BW, 192);
  const g = gardenCv.getContext('2d')!;
  g.clearRect(0, 0, BW, 192);

  // 芝生: ディザの奥行き + 大きな日向/日陰のむら + 壁・木の根元の影
  const pal = LAWN[season];
  const n2 = (x: number, y: number, sx: number, sy: number, sd: number) =>
    noise1(x / sx + noise1(y / sy, sd + 5) * 2.2, sd) * 0.6 + noise1(y / sy + x / (sx * 2.4), sd + 9) * 0.4;
  // 半ドット精度で、4色のあいだを連続的に補間 (市松ディザなし)。細かな粒状感だけ ±0.12 段で足す
  {
    const W = BW * S, H = (192 - LAWN_TOP) * S;
    if (!lawnHi) { lawnHi = document.createElement('canvas'); lawnHi.width = W; lawnHi.height = H; }
    const lg = lawnHi.getContext('2d')!;
    const img = lg.createImageData(W, H);
    const d = img.data;
    const pc = pal.map((h) => hex(h));
    for (let yh = 0; yh < H; yh++) {
      const y = LAWN_TOP + (yh + 0.5) / S;
      const p = (y - LAWN_TOP) / (192 - LAWN_TOP) * 3;
      for (let xh = 0; xh < W; xh++) {
        const x = (xh + 0.5) / S;
        const patch = n2(x, y, 46, 9, 31) - 0.5;
        const dWall = Math.max(0, 1 - (y - LAWN_TOP) / 12);
        const dTree = Math.max(0, 1 - Math.hypot((x - TREE.x) / 34, (y - 186) / 8));
        const dBush = Math.max(0, 1 - Math.hypot((x - 52) / 46, (y - 172) / 9));
        const grain = (hash2(xh, yh, 5) - 0.5) * 0.24;
        const v = clamp(p - 0.5 + 0.5 + patch * 1.5 + dWall * 0.9 + dTree * 0.9 + dBush * 0.5 + grain, 0, 2.999);
        const i0 = Math.floor(v), t = v - i0;
        const c0 = pc[i0], c1 = pc[Math.min(3, i0 + 1)];
        const o = (yh * W + xh) * 4;
        d[o] = clamp(Math.round((c0[0] + (c1[0] - c0[0]) * t) * T.m[0]), 0, 255);
        d[o + 1] = clamp(Math.round((c0[1] + (c1[1] - c0[1]) * t) * T.m[1]), 0, 255);
        d[o + 2] = clamp(Math.round((c0[2] + (c1[2] - c0[2]) * t) * T.m[2]), 0, 255);
        d[o + 3] = 255;
      }
    }
    lg.putImageData(img, 0, 0);
  }
  // 土のむき出し部分
  {
    const soil = ['#7a5a3e', '#6a4c34', '#8a6a48'];
    for (let i = 0; i < 7; i++) {
      const cx = 20 + Math.floor(hash(i * 7.7 + 2) * 340), cy = LAWN_TOP + 12 + Math.floor(hash(i * 3.9 + 5) * 24);
      if (Math.abs(cx - 160) < 26 && cy < 188) continue; // 飛び石の上は避ける
      const rx = 3 + Math.floor(hash(i * 1.3) * 5), ry = 1 + Math.floor(hash(i * 2.9) * 2);
      g.fillStyle = T.c(soil[1]); pxDisc(g, cx, cy + 1, rx, ry);
      g.fillStyle = T.c(soil[0]); pxDisc(g, cx, cy, rx, ry);
      g.fillStyle = T.c(soil[2]);
      for (let k = 0; k < rx; k++) g.fillRect(cx - rx + 1 + Math.floor(hash(i * 11 + k) * rx * 2 - 1), cy - ry, 1, 1);
    }
  }
  // 草の葉 (明暗2〜3色)
  const rnd = mulberry32(12);
  const hiG = season === 'winter' ? '#c4c08a' : season === 'autumn' ? '#c8d070' : '#9ed56e';
  for (let i = 0; i < 520; i++) {
    const x = Math.floor(rnd() * BW), y = LAWN_TOP + 3 + Math.floor(rnd() * 34);
    const k = rnd();
    g.fillStyle = T.c(k > 0.5 ? pal[0] : pal[3]);
    g.fillRect(x, y, 1, 2);
    if (k > 0.8) { g.fillStyle = T.c(hiG); g.fillRect(x + 1, y - 1, 1, 2); }
  }
  // 雑草の小さな房 (3〜5本が扇状)
  for (let i = 0; i < 34; i++) {
    const x = 4 + Math.floor(rnd() * (BW - 8)), y = LAWN_TOP + 8 + Math.floor(rnd() * 30);
    const tall = 3 + Math.floor(rnd() * 3);
    const dark = shade(pal[3], -0.25);
    g.fillStyle = T.c(dark); g.fillRect(x, y, 1, 1);
    for (let b = -2; b <= 2; b++) {
      const h = tall - Math.abs(b) + (b === 0 ? 1 : 0);
      for (let k = 0; k < h; k++) {
        g.fillStyle = T.c(k > h - 2 ? hiG : b < 0 ? pal[1] : pal[0]);
        g.fillRect(x + b + Math.round(b * k * 0.22), y - k, 1, 1);
      }
    }
  }
  // 春のタンポポ・シロツメクサ
  if (season === 'spring' || season === 'summer') {
    for (let i = 0; i < 16; i++) {
      const x = 6 + Math.floor(hash(i * 6.1 + 4) * (BW - 12)), y = LAWN_TOP + 10 + Math.floor(hash(i * 4.7 + 8) * 28);
      g.fillStyle = T.c(i % 3 === 0 ? '#ffffff' : '#ffd84a'); g.fillRect(x, y, 2, 1); g.fillRect(x, y - 1, 1, 1);
    }
  }
  // 壁の影
  for (let y = 0; y < 5; y++) {
    g.fillStyle = T.c('#2f5a2a'); g.globalAlpha = 0.3 - y * 0.055;
    g.fillRect(0, LAWN_TOP + y, BW, 1);
  }
  g.globalAlpha = 1;

  // 塀の向こうの庭木
  {
    const fol0 = foliageFor(month);
    const evergreen: Foliage = { pal: ['#245c36', '#37803f', '#58a252'], density: 1 };
    const backs: [number, number, number, number][] = [
      [96, 139, 10, 1], [110, 137, 12, 0], [124, 140, 9, 1], [138, 139, 8, 0],
      [214, 138, 11, 1], [229, 136, 12, 0], [244, 140, 9, 1],
      [30, 140, 9, 0], [358, 140, 10, 1],
    ];
    backs.forEach(([cx, cy, r, ev], i) => {
      g.fillStyle = T.c('#4a3626'); g.fillRect(cx - 1, cy + r - 4, 2, 8);
      blob(g, T, cx, cy, r, ev ? evergreen : fol0.density > 0 ? { ...fol0, density: Math.max(fol0.density, 0.6) } : evergreen, 200 + i * 9, -0.12);
    });
  }

  // 低い塀 (ブロック塀): ブロックごとの色むら・欠け・笠木・雨だれ・苔
  const capH = 4;                       // 笠木の高さ (WALL_TOP .. +capH)
  const blockTone = ['#cdc1aa', '#c6baa2', '#d1c5ae', '#c2b69e', '#cbbfa6'];
  for (let y = WALL_TOP; y < LAWN_TOP; y++) {
    const ry = y - WALL_TOP;
    const row = Math.floor((ry - capH) / 5);
    for (let x = 0; x < BW; x++) {
      let c: string;
      if (ry < capH) {
        // 笠木: 上面ハイライト → 面 → 下端の影、1.5ブロック幅ごとに継ぎ目
        const seg = (x + 7) % 54 === 0;
        c = ry === 0 ? '#efe6d2' : ry === 1 ? '#e2d8c2' : ry === capH - 1 ? '#8f836c' : '#d3c8b0';
        if (seg && ry > 0) c = '#a89c84';
        if (ry === 1 && hash2(x, y, 8) > 0.9) c = '#d6ccb6';
      } else {
        const off = row % 2 === 0 ? 0 : 9;
        const bx = Math.floor((x + off) / 18);
        c = blockTone[Math.floor(hash2(bx, row, 21) * blockTone.length)];
        const lineY = (ry - capH) % 5 === 4;
        const lineX = (x + off) % 18 === 0;
        if (lineY || lineX) c = '#a2967e';
        else {
          // 目地の下はやや影、上端は明るい
          if ((ry - capH) % 5 === 0) c = shade(c, 0.1);
          if (hash2(x, y, 1) > 0.93) c = '#b8ac94';
          else if (hash2(x, y, 2) > 0.95) c = '#d8ccb6';
          // 欠け: ブロックの角に数ピクセルの欠け
          const lx = (x + off) % 18, ly = (ry - capH) % 5;
          if (hash2(bx, row, 33) > 0.82 && ((lx <= 1 && ly <= 1) || (lx >= 16 && ly >= 3)) ) c = '#9a8e76';
        }
        // 目地のはがれ (ところどころ暗く抜ける)
        if ((lineY || lineX) && hash2(x, y, 40) > 0.82) c = '#8c8068';
      }
      if (ry >= LAWN_TOP - WALL_TOP - 2) c = '#9c9078';
      g.fillStyle = T.c(c);
      g.fillRect(x, y, 1, 1);
    }
  }
  // 笠木の庇の影 (すぐ下1px)
  g.fillStyle = T.c('#6f6450'); g.globalAlpha = 0.35; g.fillRect(0, WALL_TOP + capH, BW, 1); g.globalAlpha = 1;
  // 雨だれの筋 (目地や笠木の継ぎ目から下へ)
  for (let i = 0; i < 26; i++) {
    const x = Math.floor(hash(i * 5.7 + 1) * BW);
    const len = 3 + Math.floor(hash(i * 2.3 + 6) * 7);
    for (let k = 0; k < len; k++) {
      g.fillStyle = T.c(k < len - 2 ? '#8a7f6a' : '#9d9280'); g.globalAlpha = 0.34 - k * 0.02;
      g.fillRect(x, WALL_TOP + capH + 1 + k, 1, 1);
    }
  }
  g.globalAlpha = 1;
  // 湿った基部 (下端は暗く、緑がかる)
  for (let y = LAWN_TOP - 4; y < LAWN_TOP; y++) {
    g.fillStyle = T.c('#4f6a40'); g.globalAlpha = 0.12 + (y - (LAWN_TOP - 4)) * 0.05;
    g.fillRect(0, y, BW, 1);
  }
  g.globalAlpha = 1;
  // 塀の苔 (基部と目地にまとまって生える)
  for (let i = 0; i < 40; i++) {
    const cx = Math.floor(hash(i * 4.1) * BW);
    const cluster = hash(i * 9.1 + 2) > 0.5;
    const w = cluster ? 4 + Math.floor(hash(i * 3.3) * 8) : 2 + (i % 3);
    const y0 = cluster ? LAWN_TOP - 4 : LAWN_TOP - 3 - Math.floor(hash(i * 2.7) * 7);
    for (let k = 0; k < w; k++) {
      const hh = 1 + Math.floor(hash2(cx + k, i, 50) * (cluster ? 3 : 2));
      g.fillStyle = T.c(hash2(cx + k, i, 51) > 0.5 ? '#7aa05a' : '#5f8546');
      g.fillRect(cx + k, y0 + 3 - hh, 1, hh);
      if (hash2(cx + k, i, 52) > 0.85) { g.fillStyle = T.c('#a6c97c'); g.fillRect(cx + k, y0 + 3 - hh, 1, 1); }
    }
  }

  // 飛び石
  const stones = [[168, 160, 7, 2], [164, 165, 9, 3], [159, 172, 12, 3], [152, 180, 15, 4], [143, 188, 19, 5]];
  for (const [sx, sy, rx, ry] of stones) {
    g.fillStyle = T.c('#3e5a30'); g.globalAlpha = 0.4; pxDisc(g, sx, sy + 2, rx + 1, ry); g.globalAlpha = 1;
    g.fillStyle = T.c('#7f786a'); pxDisc(g, sx, sy + 1, rx, ry);
    g.fillStyle = T.c('#bdb6a6'); pxDisc(g, sx, sy, rx, ry);
    g.fillStyle = T.c('#d6d1c3'); pxDisc(g, sx - 1, sy - 1, Math.max(1, rx - 3), Math.max(1, ry - 1));
    g.fillStyle = T.c('#a39c8c');
    for (let k = 0; k < 3; k++) g.fillRect(sx - rx + 2 + Math.floor(hash(sx * 3 + k + sy) * (rx * 2 - 3)), sy + Math.floor(hash(k * 7 + sx) * ry) - 1, 1, 1);
  }

  // 花壇 (左)
  g.fillStyle = T.c('#5e4130'); pxDisc(g, 54, 178, 38, 8);
  g.fillStyle = T.c('#76523c'); pxDisc(g, 54, 177, 36, 6);
  const flowers = season === 'spring' ? ['#e8504a', '#f5c542', '#f08cb4', '#ffffff']
    : season === 'summer' ? ['#ffffff', '#ffe066', '#7a8cf0', '#ff9a6a']
    : season === 'autumn' ? ['#f06aa0', '#ff9cc6', '#ffffff'] : [];
  for (let i = 0; i < 16; i++) {
    const x = 22 + Math.floor(hash(i * 3.3) * 64), y = 172 + Math.floor(hash(i * 1.9) * 12);
    g.fillStyle = T.c(season === 'winter' ? '#7a8a4a' : '#4e8a3c');
    g.fillRect(x, y, 1, 4);
    if (flowers.length) {
      g.fillStyle = T.c(flowers[i % flowers.length]);
      g.fillRect(x - 1, y - 2, 3, 2); g.fillRect(x, y - 3, 1, 1);
      g.fillStyle = T.c('#ffe27a'); g.fillRect(x, y - 2, 1, 1);
    } else {
      g.fillStyle = T.c('#8aa05a'); g.fillRect(x - 1, y, 3, 1);
    }
  }
  // 落ちた花びら・落ち葉
  const fol = foliageFor(month);
  const fall = season === 'spring' && fol.petals ? ['#fbc9da', '#f4a8c2'] : fol.leafFall;
  if (fall) {
    for (let i = 0; i < 46; i++) {
      const x = Math.floor(hash(i * 5.3 + 1) * BW), y = LAWN_TOP + 6 + Math.floor(hash(i * 2.1 + 3) * 30);
      g.fillStyle = T.c(fall[i % fall.length]);
      g.fillRect(x, y, 2, 1);
      if (i % 3 === 0) g.fillRect(x + 1, y + 1, 1, 1);
    }
  }
  // 窓辺の葉 (ギボウシ)。カエルが乗る
  const leafCol = season === 'autumn' ? ['#7e9a38', '#a2b44a', '#c8c05a']
    : season === 'winter' ? ['#6c7a4a', '#8a8a56', '#a8a46a'] : ['#2f7a3a', '#4aa04a', '#7ac860'];
  const leaves: [number, number, number, number][] = [[236, 188, 12, 4], [270, 188, 11, 4], [252, 185, 16, 5]];
  for (const [cx, cy, rx, ry] of leaves) {
    g.fillStyle = T.c(leafCol[0]); pxDisc(g, cx, cy + 1, rx, ry);
    g.fillStyle = T.c(leafCol[1]); pxDisc(g, cx, cy, rx, ry);
    g.fillStyle = T.c(leafCol[2]); pxDisc(g, cx - 2, cy - 1, Math.max(2, rx - 6), Math.max(1, ry - 2));
    g.fillStyle = T.c(leafCol[0]);
    g.fillRect(cx - rx + 2, cy, rx * 2 - 4, 1);
    for (let k = -rx + 4; k < rx - 3; k += 4) { g.fillRect(cx + k, cy + (k < 0 ? -1 : 1) , 1, 1); }
  }
  gardenKey = '';
}

function bakeGardenSnow(f: FrameCtx) {
  const T = f.ot;
  if (!gardenSnow) [gardenSnow] = mk(BW, 192);
  const g = gardenSnow.getContext('2d')!;
  g.clearRect(0, 0, BW, 192);
  const hi = T.c('#f6f9ff'), mid = T.c('#dbe5f4'), lo = T.c('#b9c8e2');
  // 塀の上
  g.fillStyle = hi; g.fillRect(0, WALL_TOP - 2, BW, 3);
  for (let x = 0; x < BW; x++) {
    if (hash(x * 1.7) > 0.5) { g.fillStyle = mid; g.fillRect(x, WALL_TOP + 1, 1, 1 + (hash(x * 3.3) > 0.7 ? 1 : 0)); }
    if (hash(x * 2.1) > 0.8) { g.fillStyle = hi; g.fillRect(x, WALL_TOP - 3, 1, 1); }
  }
  // 芝生
  for (let y = LAWN_TOP; y < 190; y++) {
    for (let x = 0; x < BW; x++) {
      const hole = hash2(x, y, 3) < 0.07;
      if (hole) continue;
      const n = hash2(x, y, 4);
      g.fillStyle = n > 0.97 ? '#ffffff' : n > 0.6 ? hi : n > 0.25 ? mid : lo;
      if (y < LAWN_TOP + 2 && hash(x * 8.1) > 0.4) g.fillStyle = lo;
      g.fillRect(x, y, 1, 1);
    }
  }
  // 手前のふくらみ
  for (let x = 0; x < BW; x++) {
    const h = 2 + Math.round(Math.abs(Math.sin(x * 0.07)) * 3 + hash(x) * 1.2);
    g.fillStyle = hi; g.fillRect(x, 190 - h, 1, h);
    g.fillStyle = mid; g.fillRect(x, 190 - h, 1, 1);
  }
  // 窓辺の葉の雪
  for (const [cx, cy, rx] of [[252, 185, 16], [236, 188, 12], [270, 188, 11]]) {
    g.fillStyle = hi; g.fillRect(cx - rx + 3, cy - 4, rx * 2 - 6, 2);
    g.fillStyle = mid; g.fillRect(cx - rx + 5, cy - 2, rx * 2 - 10, 1);
  }
  // 飛び石を少しだけ見せる
  g.clearRect(150, 176, 24, 3);
  gardenSnowKey = '';
}

/* ───────── 木・植え込み (風に揺れる) ───────── */
interface SwayLayer { cv: HTMLCanvasElement; snow: HTMLCanvasElement; key: string; hi?: HTMLCanvasElement; snowHi?: HTMLCanvasElement }
const treeL: SwayLayer = { cv: document.createElement('canvas'), snow: document.createElement('canvas'), key: '' };
const bushL: SwayLayer = { cv: document.createElement('canvas'), snow: document.createElement('canvas'), key: '' };
treeL.cv.width = treeL.snow.width = TREE.w; treeL.cv.height = treeL.snow.height = TREE.h;
bushL.cv.width = bushL.snow.width = BUSH.w; bushL.cv.height = bushL.snow.height = BUSH.h;
treeL.cv.getContext('2d', { willReadFrequently: true });
bushL.cv.getContext('2d', { willReadFrequently: true });

function line(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, w: number) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) | 0;
  for (let i = 0; i <= n; i++) {
    const t = n ? i / n : 0;
    g.fillRect(Math.round(x0 + (x1 - x0) * t - w / 2), Math.round(y0 + (y1 - y0) * t - w / 2), Math.ceil(w), Math.ceil(w));
  }
}

function blob(g: CanvasRenderingContext2D, T: Tinter, cx: number, cy: number, r: number, fol: Foliage, seed: number, tone = 0) {
  const [dk, md, lt] = fol.pal;
  const deep = shade(dk, -0.32), hi = shade(lt, 0.3);
  const cols = [deep, dk, md, lt, hi];
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const d = Math.sqrt(dx * dx + dy * dy) / r;
      const hs = hash2(dx + 50, dy + 50, seed | 0);
      if (d > 0.78 + 0.22 * hs) continue;
      if (fol.density < 1 && hash2(dx + 50, dy + 50, (seed * 3) | 0) > fol.density) continue;
      // 光は左上から。葉の小房(クラスター)ごとに明るさをずらして立体感を出す
      const cl = hash2((dx + 60) >> 2, (dy + 60) >> 2, (seed * 11) | 0) - 0.5;
      const l = -(dx * 0.45 + dy * 0.85) / r + (hs - 0.5) * 0.6 + cl * 0.55 + tone + d * 0.18 * (dy > 0 ? 1 : 0) * -1;
      const idx = l > 0.62 ? 4 : l > 0.3 ? 3 : l > -0.05 ? 2 : l > -0.42 ? 1 : 0;
      let c = cols[idx];
      if (fol.accent && hash2(dx + 50, dy + 50, (seed * 7) | 0) < (fol.accentRate ?? 0)) c = fol.accent[Math.floor(hash2(dx + 50, dy + 50, (seed * 5) | 0) * fol.accent.length)];
      g.fillStyle = T.c(c);
      g.fillRect(cx + dx, cy + dy, 1, 1);
    }
  }
}

function snowCap(src: HTMLCanvasElement, dst: HTMLCanvasElement, T: Tinter) {
  const w = src.width, h = src.height;
  const sd = src.getContext('2d')!.getImageData(0, 0, w, h).data;
  const dg = dst.getContext('2d')!;
  dg.clearRect(0, 0, w, h);
  const A = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : sd[(y * w + x) * 4 + 3]);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (A(x, y) > 128 && A(x, y - 1) < 128) {
        dg.fillStyle = T.c('#f6f9ff'); dg.fillRect(x, y, 1, 1);
        if (A(x, y + 1) > 128) { dg.fillStyle = hash(x * 7.7 + y) > 0.35 ? T.c('#f6f9ff') : T.c('#d9e4f4'); dg.fillRect(x, y + 1, 1, 1); }
        if (hash(x * 3.1 + y * 1.3) > 0.6 && A(x, y + 2) > 128) { dg.fillStyle = T.c('#d9e4f4'); dg.fillRect(x, y + 2, 1, 1); }
      }
    }
  }
}

function bakeTree(f: FrameCtx) {
  const T = f.ot, month = f.w.month;
  const fol = foliageFor(month);
  const g = treeL.cv.getContext('2d')!;
  g.clearRect(0, 0, TREE.w, TREE.h);
  const bx = TREE.x - TREE.ox, by = TREE.baseY - TREE.oy;
  // 幹: 縦の樹皮の筋・ねじれ・根張り・左上からの光
  const trunkTop = 94;
  for (let y = by; y > trunkTop; y--) {
    const p = (by - y) / (by - trunkTop);
    const flare = by - y < 7 ? (7 - (by - y)) * 0.55 : 0;
    const hw = Math.round(5 - p * 2.3 + flare);
    const cx = bx + Math.round(Math.sin(y * 0.06) * 1.5);
    for (let x = -hw; x <= hw; x++) {
      const u = (x + hw) / Math.max(1, hw * 2);           // 0=左(明) → 1=右(暗)
      const ridge = hash2(x + 20 + Math.round(y * 0.08), (y >> 2) + (x > 0 ? 7 : 0), 61);
      let c = u < 0.18 ? '#a07650' : u < 0.42 ? '#80593a' : u < 0.74 ? '#68462c' : u < 0.9 ? '#533823' : '#3e2a1b';
      if (ridge > 0.78 && u > 0.2) c = shade(c, -0.25);          // 縦に走る樹皮の溝
      else if (ridge < 0.1 && u < 0.6) c = shade(c, 0.14);       // 樹皮のめくれハイライト
      if (x === -hw || x === hw) c = u < 0.5 ? '#6a4a30' : '#2e2016';
      g.fillStyle = T.c(c);
      g.fillRect(cx + x, y, 1, 1);
    }
  }
  // 根元に落ちる苔と根
  for (let i = -7; i <= 7; i++) {
    if (Math.abs(i) < 5 && by > 0) continue;
    g.fillStyle = T.c('#4a3220'); g.fillRect(bx + i, by - 1 - Math.floor(Math.abs(i) < 7 ? 0 : 0), 1, 2);
  }
  g.fillStyle = T.c('#5f8a46'); g.fillRect(bx - 4, by - 2, 2, 1); g.fillRect(bx - 5, by - 3, 1, 1);
  // 枝: 太い付け根 + 枝分かれの股 + 光の当たる上縁
  const rnd = mulberry32(5);
  const depthLimit = fol.density > 0.8 ? 1 : fol.density > 0.3 ? 3 : 9;
  const branch = (x: number, y: number, ang: number, len: number, w: number, depth = 0) => {
    const x1 = x + Math.cos(ang) * len, y1 = y + Math.sin(ang) * len;
    g.fillStyle = T.c(w > 1.5 ? '#5a3d28' : '#6d4a2f');
    line(g, x, y, x1, y1, w);
    // 上縁のハイライト (左上の光) / 下縁の陰
    if (w >= 2) {
      g.fillStyle = T.c('#8f6743');
      line(g, x - 1, y - 1, x1 - 1, y1 - 1, 1);
      g.fillStyle = T.c('#3f2b1c');
      line(g, x + 1, y + 1, x1 + 1, y1 + 1, 1);
    }
    // 枝の付け根のふくらみ (股)
    if (depth > 0 && w >= 2) { g.fillStyle = T.c('#5a3d28'); g.fillRect(Math.round(x - 1), Math.round(y - 1), 3, 2); }
    if (len < 4.5 || depth >= depthLimit) return;
    const n = 2 + (rnd() > 0.6 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const da = (i - (n - 1) / 2) * (0.6 + rnd() * 0.35) + (rnd() - 0.5) * 0.2;
      branch(x1, y1, ang + da, len * (0.66 + rnd() * 0.1), Math.max(1, w - 0.7), depth + 1);
    }
  };
  branch(bx, 98, -Math.PI / 2 - 0.12, 21, 3);
  branch(bx - 1, 104, -Math.PI / 2 - 0.85, 19, 2.6);
  branch(bx + 1, 104, -Math.PI / 2 + 0.85, 19, 2.6);
  if (fol.density < 0.8) {
    branch(bx, 116, -Math.PI / 2 - 1.25, 14, 2);
    branch(bx, 120, -Math.PI / 2 + 1.3, 14, 2);
  }
  // 幹と主枝の股 (二股の影)
  g.fillStyle = T.c('#3a281a'); g.fillRect(bx - 1, 99, 2, 3);
  // 葉
  if (fol.density > 0) {
    const blobs: [number, number, number][] = [
      [bx - 12, 82, 14], [bx + 17, 82, 14], [bx + 1, 90, 19], [bx - 31, 74, 12], [bx + 33, 76, 12],
      [bx - 18, 62, 15], [bx + 20, 62, 15], [bx - 1, 56, 17], [bx - 8, 40, 13], [bx + 10, 41, 13], [bx + 1, 28, 10],
      [bx - 28, 52, 10], [bx + 30, 54, 10],
    ];
    blobs.forEach(([cx, cy, r], i) => blob(g, T, cx, cy, r, fol, i * 13.7 + month, (cy > 74 ? -0.22 : cy > 58 ? -0.08 : 0.08)));
    // 梢の細かな葉の房 (輪郭をギザギザにして密度感を出す)
    const [dk, md, lt] = fol.pal;
    for (let i = 0; i < 70; i++) {
      const a = hash(i * 3.7 + month) * Math.PI * 2, rr = 6 + hash(i * 5.1 + month) * 30;
      const x = Math.round(bx + Math.cos(a) * rr * 1.1), y = Math.round(60 + Math.sin(a) * rr * 0.9 + 14);
      if (fol.density < 1 && hash(i * 9.9) > fol.density) continue;
      g.fillStyle = T.c(a > Math.PI ? lt : i % 2 ? md : dk);
      g.fillRect(x, y, 2, 1); g.fillRect(x + 1, y - 1, 1, 1);
    }
  }
  snowCap(treeL.cv, treeL.snow, T);
}

function bakeBush(f: FrameCtx) {
  const T = f.ot, month = f.w.month;
  const season = seasonOf(month);
  const accent = season === 'spring' ? ['#f06aa0', '#ff9cc6'] : season === 'summer' ? ['#7a8cf0', '#a8b4ff'] : season === 'winter' ? ['#d8334a'] : undefined;
  const fol: Foliage = {
    pal: season === 'autumn' ? ['#2f6a3a', '#427e44', '#62a052'] : ['#245c36', '#37803f', '#58a252'],
    density: 1, accent, accentRate: accent ? 0.13 : 0,
  };
  const g = bushL.cv.getContext('2d')!;
  g.clearRect(0, 0, BUSH.w, BUSH.h);
  const blobs: [number, number, number][] = [
    [12, 40, 11], [28, 38, 13], [46, 40, 13], [62, 41, 11], [20, 30, 11], [40, 28, 14], [56, 31, 11], [32, 18, 10], [47, 20, 9],
  ];
  blobs.forEach(([cx, cy, r], i) => blob(g, T, cx + 3, cy + 2, r, fol, i * 7.3 + 100, cy > 36 ? -0.25 : cy > 28 ? -0.08 : 0.06));
  snowCap(bushL.cv, bushL.snow, T);
}

const BAND = 3;   // 半ドット3行ぶんずつ横ずれさせる (描画回数を減らす)
function drawSway(f: FrameCtx, L: SwayLayer, ox: number, oy: number, anchorRow: number, phase: number, k: number) {
  const { g, t, vis } = f;
  if (!L.hi) L.hi = scale2x(L.cv);
  const hi = L.hi;
  const wind = vis.wind;
  const amp = (0.45 + wind * 0.26) * k;
  const lean = wind * 0.34 * k;
  const gust = noise1(t * 0.8 + phase, 3) * 2 - 1;
  const snowA = vis.snowCover;
  const rows = hi.height;
  const w2 = hi.width / S;
  // 半ドット刻みの行ごとに横ずれ → ゆらぎがなめらか
  const offs = new Float32Array(rows);
  for (let r = 0; r < rows; r++) {
    const rl = r / S;
    const h = clamp((anchorRow - rl) / anchorRow, 0, 1);
    const hh = h * Math.sqrt(h);
    offs[r] = Math.round((lean * (0.8 + 0.2 * gust) + amp * (Math.sin(t * 1.25 + rl * 0.03 + phase) * 0.6 + gust * 0.4)) * hh * S) / S;
  }
  for (let r = 0; r < rows; r += BAND) { const hgt = Math.min(BAND, rows - r); g.drawImage(hi, 0, r, hi.width, hgt, ox + offs[r + (hgt >> 1)], oy + r / S, w2, hgt / S); }
  if (snowA > 0.02 && L.snowHi) {
    g.globalAlpha = snowA;
    for (let r = 0; r < rows; r += BAND) { const hgt = Math.min(BAND, rows - r); g.drawImage(L.snowHi, 0, r, hi.width, hgt, ox + offs[r + (hgt >> 1)], oy + r / S, w2, hgt / S); }
    g.globalAlpha = 1;
  }
}

/* ───────── 落ち影 (太陽の位置と高さに追従) ───────── */
let shadowCv: HTMLCanvasElement | null = null;
let shadowKey = '';
const SH_H = 192;

/** 太陽の向き: sx = 影の横方向(-1..1), L = 影の長さ係数 */
export function sunShadow(f: FrameCtx) {
  const u = f.sky.sunU;
  if (u == null) return null;
  const elev = Math.max(0.12, f.sky.elev);
  return { sx: (0.5 - u) * 2, L: clamp(0.55 / elev, 0.45, 2.4) };
}

function bakeShadows(sx: number, L: number) {
  const W = BW * S, H = SH_H * S;
  if (!shadowCv) {
    shadowCv = document.createElement('canvas');
    shadowCv.width = W; shadowCv.height = H;
  }
  const g = shadowCv.getContext('2d')!;
  const img = g.createImageData(W, H);
  const d = img.data;
  // 論理座標 (x,y) に、半ドット精度で影を落とす。縁は網点でなく連続的なアルファで消える
  const putH = (xh: number, yh: number, a: number) => {
    if (xh < 0 || xh >= W || yh < (LAWN_TOP - 5) * S || yh >= 191 * S) return;
    const i = (yh * W + xh) * 4;
    if (a <= d[i + 3]) return;
    d[i] = 22; d[i + 1] = 44; d[i + 2] = 58; d[i + 3] = a;
  };
  const put = (x: number, y: number, a: number) => putH(Math.round(x * S), Math.round(y * S), a);
  const dx = sx * L * 48;
  const dy = -clamp(L * 2.2, 1, 5);
  const ellipse = (cx: number, cy: number, rx: number, ry: number, a: number, dapple: number, seed: number) => {
    for (let yh = Math.floor((cy - ry) * S); yh <= Math.ceil((cy + ry) * S); yh++) {
      const y = (yh + 0.5) / S;
      for (let xh = Math.floor((cx - rx) * S); xh <= Math.ceil((cx + rx) * S); xh++) {
        const x = (xh + 0.5) / S;
        const e = Math.hypot((x - cx) / rx, (y - cy) / ry);
        if (e > 1.04) continue;
        let k = e < 0.6 ? 1 : 1 - clamp((e - 0.6) / 0.44, 0, 1);
        k = k * k * (3 - 2 * k);
        // 木漏れ日: 穴をあけるのではなく、ところどころ透かす
        if (dapple > 0 && hash2(Math.floor(x), Math.floor(y), seed) < dapple * (0.25 + (1 - e) * 0.5)) k *= 0.22;
        if (k > 0.01) putH(xh, yh, Math.round(a * k));
      }
    }
  };
  // 木: 幹の影 + 樹冠の影 (木漏れ日つき)
  const tbx = TREE.x, tby = TREE.baseY - 1;
  const tcx = tbx + dx * 0.95, tcy = tby - 5 + dy * 2;
  for (let i = 0; i <= 28; i++) {
    const t = i / 28;
    const px = tbx + (tcx - tbx) * t, py = tby + (tcy - tby) * t;
    for (let ox = -1; ox <= 1.5; ox += 0.5) put(px + ox, py, ox < 0 ? 130 : 150);
    put(px, py + 0.5, 140);
  }
  ellipse(tcx, tcy, 30 + L * 4, 6 + L * 1.2, 150, 0.55, 71);
  // 植え込み
  ellipse(52 + dx * 0.42, 173 + dy, 26 + L * 3, 4.2, 150, 0.35, 72);
  // 花壇のふち
  ellipse(54 + dx * 0.12, 180, 38, 7, 70, 0, 0);
  // 飛び石 (横にずれた薄い影)
  for (const [sx0, sy0, rx, ry] of [[168, 160, 7, 2], [164, 165, 9, 3], [159, 172, 12, 3], [152, 180, 15, 4], [143, 188, 19, 5]]) {
    ellipse(sx0 + sx * 3, sy0 + 2, rx, ry, 100, 0, 0);
  }
  // 塀の影 (庭に落ちる帯): 上が濃く、下へなめらかに薄れる
  const wallH = 3 + L * 2.2;
  for (let yh = LAWN_TOP * S; yh < (LAWN_TOP + wallH + 3) * S; yh++) {
    const k = (yh / S - LAWN_TOP) / (wallH + 3);
    const a = Math.round(125 * (1 - k) * (1 - k * 0.4));
    if (a <= 0) continue;
    for (let xh = 0; xh < W; xh++) putH(xh, yh, a);
  }
  g.putImageData(img, 0, 0);
}

export function drawShadows(f: FrameCtx) {
  const sun = sunShadow(f);
  if (!sun) return;
  const v = f.vis;
  const strength = 0.52 * f.sky.daylight * (1 - v.gray * 0.86) * (1 - v.fog * 0.6) * (1 - v.dark * 2);
  if (strength < 0.015) return;
  const key = `${Math.round(sun.sx * 24)}|${Math.round(sun.L * 10)}`;
  if (key !== shadowKey || !shadowCv) { bakeShadows(sun.sx, sun.L); shadowKey = key; }
  f.g.globalAlpha = clamp(strength, 0, 0.65);
  f.g.drawImage(shadowCv!, 0, 0, BW, SH_H);
  f.g.globalAlpha = 1;
}

/** 風に揺れる木の梢の位置 (落ち葉の発生源) */
export function canopyPoint(rnd: number, rnd2: number) {
  return { x: TREE.x - 34 + rnd * 70, y: 56 + rnd2 * 48 };
}

export function drawGarden(f: FrameCtx) {
  const { g, ot } = f;
  const month = f.w.month;
  const key = `${ot.key}|${month}`;
  if (key !== gardenKey || !gardenCv) { bakeGarden(f); gardenHi = scale2x(gardenCv!); gardenKey = key; treeL.key = ''; bushL.key = ''; gardenSnowKey = ''; }
  g.drawImage(lawnHi!, 0, LAWN_TOP, BW, lawnHi!.height / S);
  blit(g, gardenHi!);
  const sc = f.vis.snowCover;
  if (sc > 0.02) {
    if (gardenSnowKey !== key) { bakeGardenSnow(f); gardenSnowHi = scale2x(gardenSnow!); gardenSnowKey = key; }
    g.globalAlpha = sc; blit(g, gardenSnowHi!); g.globalAlpha = 1;
  }
  drawShadows(f);
  if (bushL.key !== key) { bakeBush(f); bushL.hi = scale2x(bushL.cv); bushL.snowHi = scale2x(bushL.snow); bushL.key = key; }
  if (treeL.key !== key) { bakeTree(f); treeL.hi = scale2x(treeL.cv); treeL.snowHi = scale2x(treeL.snow); treeL.key = key; }
  drawSway(f, bushL, BUSH.ox, BUSH.oy, BUSH.h, 1.7, 0.55);
  drawSway(f, treeL, TREE.ox, TREE.oy, TREE.baseY - TREE.oy - 6, 0, 1);
}
