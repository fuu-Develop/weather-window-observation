import { FrameCtx, BW, BH, HORIZON } from './core';
import { RGB, clamp, hash, lerp, mixRGB, smooth } from '../util';
import { moonPhase } from '../world';

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16 - 0.47);

let skyCv: HTMLCanvasElement | null = null;
let skyKey = '';

function bakeSky(f: FrameCtx) {
  if (!skyCv) { skyCv = document.createElement('canvas'); skyCv.width = BW; skyCv.height = HORIZON + 60; }
  const { top, mid, hor } = f.sky;
  const g = skyCv.getContext('2d')!;
  const img = g.createImageData(BW, skyCv.height);
  const d = img.data;
  const STEP = 11;
  for (let y = 0; y < skyCv.height; y++) {
    const p = y / HORIZON;
    let c: RGB;
    if (p < 0.5) c = mixRGB(top, mid, smooth(0, 0.5, p));
    else if (p < 1) c = mixRGB(mid, hor, smooth(0.5, 1, p));
    else c = hor;
    for (let x = 0; x < BW; x++) {
      const th = BAYER[(y & 3) * 4 + (x & 3)] * STEP;
      const i = (y * BW + x) * 4;
      d[i] = clamp(Math.round((c[0] + th) / STEP) * STEP, 0, 255);
      d[i + 1] = clamp(Math.round((c[1] + th) / STEP) * STEP, 0, 255);
      d[i + 2] = clamp(Math.round((c[2] + th) / STEP) * STEP, 0, 255);
      d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
}

/* 星 */
const STARS = Array.from({ length: 110 }, (_, i) => ({
  x: Math.floor(hash(i * 3.1) * BW),
  y: Math.floor(Math.pow(hash(i * 7.7 + 1), 1.4) * (HORIZON - 14)),
  p: hash(i * 5.3 + 2) * 6.28,
  s: hash(i * 9.1 + 3) > 0.86 ? 2 : 1,
  c: hash(i * 2.2 + 4) > 0.8 ? '#ffe9c0' : hash(i * 2.2 + 5) > 0.7 ? '#cfe0ff' : '#ffffff',
}));

let shoot = { t0: -100, x: 0, y: 0, active: false, next: 8 };

export function drawSky(f: FrameCtx) {
  const { g, sky, vis, t } = f;
  const key = sky.key;
  if (key !== skyKey) { bakeSky(f); skyKey = key; }
  g.drawImage(skyCv!, 0, 0);

  const clear = 1 - clamp(vis.gray * 1.1 + vis.fog * 0.4, 0, 1);

  // 星
  const starA = smooth(-0.04, -0.3, sky.elev) * (1 - clamp(vis.cloud, 0, 1) * 0.92) * (1 - vis.fog);
  if (starA > 0.02) {
    for (const s of STARS) {
      const tw = 0.6 + 0.4 * Math.sin(t * (1.2 + (s.p % 1.7)) + s.p);
      g.globalAlpha = starA * tw;
      g.fillStyle = s.c;
      g.fillRect(s.x, s.y, s.s, s.s);
      if (s.s === 2 && tw > 0.85) {
        g.globalAlpha = starA * 0.5;
        g.fillRect(s.x - 1, s.y, 4, 1); g.fillRect(s.x, s.y - 1, 1, 4);
      }
    }
    g.globalAlpha = 1;
    // 流れ星
    if (starA > 0.6 && clear > 0.6) {
      if (!shoot.active && t > shoot.next) {
        shoot = { t0: t, x: 40 + Math.random() * 220, y: 14 + Math.random() * 40, active: true, next: t + 14 + Math.random() * 30 };
      }
      if (shoot.active) {
        const p = (t - shoot.t0) / 0.7;
        if (p > 1) shoot.active = false;
        else {
          for (let k = 0; k < 9; k++) {
            const q = p - k * 0.03;
            if (q < 0) continue;
            g.globalAlpha = (1 - k / 9) * (1 - p * 0.6);
            g.fillStyle = '#fff6d8';
            g.fillRect(Math.round(shoot.x + q * 90), Math.round(shoot.y + q * 40), 1, 1);
          }
          g.globalAlpha = 1;
        }
      }
    }
  }

  // 太陽
  if (sky.sunU !== null && sky.elev > -0.1) {
    const u = sky.sunU;
    const sx = Math.round(lerp(34, 312, u));
    const sy = Math.round(HORIZON - 4 - Math.sin(Math.PI * u) * 84);
    const vis2 = (1 - clamp(vis.gray * 1.15 + vis.fog * 0.5, 0, 1)) ;
    const low = 1 - smooth(0.0, 0.35, sky.elev);
    const col = mixRGB([255, 250, 225], [255, 150, 80], low);
    if (vis2 > 0.02) {
      for (let r = 28; r >= 10; r -= 6) {
        g.globalAlpha = vis2 * (0.05 + (28 - r) * 0.008) * (1 + low);
        g.fillStyle = `rgb(${col[0]},${col[1] * 0.9 | 0},${col[2] * 0.8 | 0})`;
        disc(f, sx, sy, r);
      }
      g.globalAlpha = vis2;
      g.fillStyle = `rgb(${col[0] | 0},${col[1] | 0},${col[2] | 0})`;
      disc(f, sx, sy, 8);
      g.fillStyle = '#fffbe8';
      g.globalAlpha = vis2 * (1 - low * 0.6);
      disc(f, sx - 1, sy - 1, 5);
      g.globalAlpha = 1;
    } else if (vis.gray > 0.3) {
      // 雲越しのぼんやりした光
      g.globalAlpha = 0.18 * (1 - vis.fog);
      g.fillStyle = '#fff3d6';
      disc(f, sx, sy, 14);
      g.globalAlpha = 1;
    }
  }

  // 月 (夜)
  if (sky.moonU !== null && sky.night > 0.15) {
    const u = sky.moonU;
    const mx = Math.round(lerp(34, 312, u));
    const my = Math.round(HORIZON - 6 - Math.sin(Math.PI * u) * 88);
    const a = clamp(sky.night * 1.3, 0, 1) * (1 - clamp(vis.gray * 1.1 + vis.fog * 0.6, 0, 0.9));
    drawMoon(f, mx, my, a, moonPhase(f.now));
  }
}

function disc(f: FrameCtx, cx: number, cy: number, r: number) {
  const g = f.g;
  for (let y = -r; y <= r; y++) {
    const hw = Math.floor(Math.sqrt(r * r - y * y + 0.5));
    g.fillRect(cx - hw, cy + y, hw * 2 + 1, 1);
  }
}

function drawMoon(f: FrameCtx, cx: number, cy: number, a: number, phase: number) {
  const g = f.g;
  const r = 8;
  // 淡いグロー
  for (let k = 3; k >= 1; k--) {
    g.globalAlpha = a * 0.05 * (4 - k);
    g.fillStyle = '#cfe0ff';
    disc(f, cx, cy, r + k * 4);
  }
  g.globalAlpha = a;
  g.fillStyle = '#2c3a63';
  disc(f, cx, cy, r);
  const k = Math.cos(phase * Math.PI * 2);
  g.fillStyle = '#f4efd2';
  for (let y = -r; y <= r; y++) {
    const hw = Math.sqrt(r * r - y * y + 0.5);
    let x0: number, x1: number;
    if (phase < 0.5) { x0 = k * hw; x1 = hw; } else { x0 = -hw; x1 = -k * hw; }
    const a0 = Math.round(x0), a1 = Math.round(x1);
    if (a1 > a0) g.fillRect(cx + a0, cy + y, a1 - a0, 1);
  }
  // クレーター
  g.fillStyle = 'rgba(160,150,120,0.5)';
  g.fillRect(cx - 2, cy - 3, 2, 2); g.fillRect(cx + 2, cy + 1, 2, 2); g.fillRect(cx - 3, cy + 3, 1, 1);
  g.globalAlpha = 1;
}
