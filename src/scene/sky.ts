import { FrameCtx, BW, BH, HORIZON } from './core';
import { RGB, clamp, hash, lerp, mixRGB, smooth } from '../util';
import { moonPhase } from '../world';

import { S, hiCanvas, blit } from '../gfx/hires';

let skyCv: HTMLCanvasElement | null = null;
let skyKey = '';

/** 空のグラデーション。市松ディザは使わず、±1段階の微細なノイズだけで帯状の段差を消す */
function bakeSky(f: FrameCtx) {
  const H = HORIZON + 60;
  if (!skyCv) skyCv = hiCanvas(BW, H).cv;
  const { top, mid, hor } = f.sky;
  const g = skyCv.getContext('2d')!;
  const W = skyCv.width, HH = skyCv.height;
  const img = g.createImageData(W, HH);
  const d = img.data;
  for (let y = 0; y < HH; y++) {
    const p = y / S / HORIZON;
    let c: RGB;
    if (p < 0.5) c = mixRGB(top, mid, smooth(0, 0.5, p));
    else if (p < 1) c = mixRGB(mid, hor, smooth(0.5, 1, p));
    else c = hor;
    for (let x = 0; x < W; x++) {
      const n = (hash(x * 0.731 + y * 1.913) - 0.5) * 1.6;
      const i = (y * W + x) * 4;
      d[i] = clamp(Math.round(c[0] + n), 0, 255);
      d[i + 1] = clamp(Math.round(c[1] + n), 0, 255);
      d[i + 2] = clamp(Math.round(c[2] + n), 0, 255);
      d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
}

/** なめらかな放射状グロー (同心円の段差を作らない) */
export function softGlow(g: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: string, a: number) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(${rgb},${a})`);
  gr.addColorStop(0.35, `rgba(${rgb},${a * 0.45})`);
  gr.addColorStop(0.7, `rgba(${rgb},${a * 0.12})`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr;
  g.fillRect(x - r, y - r, r * 2, r * 2);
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
  blit(g, skyCv!);

  const clear = 1 - clamp(vis.gray * 1.1 + vis.fog * 0.4, 0, 1);

  // 星
  const starA = smooth(-0.04, -0.3, sky.elev) * (1 - clamp(vis.cloud, 0, 1) * 0.92) * (1 - vis.fog);
  if (starA > 0.02) {
    for (const s of STARS) {
      const tw = 0.6 + 0.4 * Math.sin(t * (1.2 + (s.p % 1.7)) + s.p);
      g.globalAlpha = starA * tw;
      g.fillStyle = s.c;
      const q = s.s === 2 ? 1 : 0.5;
      g.fillRect(s.x, s.y, q, q);
      if (s.s === 2 && tw > 0.8) {
        g.globalAlpha = starA * 0.45;
        g.fillRect(s.x - 1.5, s.y + 0.25, 4, 0.5); g.fillRect(s.x + 0.25, s.y - 1.5, 0.5, 4);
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
            g.fillRect(Math.round((shoot.x + q * 90) * 2) / 2, Math.round((shoot.y + q * 40) * 2) / 2, 1, 0.5);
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
      softGlow(g, sx, sy, 34, `${col[0] | 0},${(col[1] * 0.92) | 0},${(col[2] * 0.8) | 0}`, vis2 * 0.34 * (1 + low * 0.8));
      g.globalAlpha = vis2;
      g.fillStyle = `rgb(${col[0] | 0},${col[1] | 0},${col[2] | 0})`;
      disc(f, sx, sy, 8);
      g.fillStyle = '#fffbe8';
      g.globalAlpha = vis2 * (1 - low * 0.6);
      disc(f, sx - 0.5, sy - 0.5, 5.5);
      g.globalAlpha = 1;
    } else if (vis.gray > 0.3) {
      // 雲越しのぼんやりした光
      softGlow(g, sx, sy, 30, '255,243,214', 0.3 * (1 - vis.fog));
    }
  }

  // 月 (夜)
  if (sky.moonU !== null && sky.night > 0.15) {
    const u = sky.moonU;
    const mx = moonX(u);
    const my = Math.round(HORIZON - 6 - Math.sin(Math.PI * u) * 88);
    const a = clamp(sky.night * 1.3, 0, 1) * (1 - clamp(vis.gray * 1.1 + vis.fog * 0.6, 0, 0.9));
    drawMoon(f, mx, my, a, moonPhase(f.now));
  }
}

/**
 * 夜の月の x 座標。中央の柱 (x≈188〜196) に重ならないよう、夜の前半は左のガラス面、
 * 後半は右のガラス面の中ほどに留まり、真夜中ごろ短い時間で柱の裏を通って移る。
 */
function moonX(u: number): number {
  const d = 0.03;
  let x: number;
  if (u < 0.5 - d) x = lerp(36, 152, u / (0.5 - d));
  else if (u > 0.5 + d) x = lerp(238, 340, (u - 0.5 - d) / (0.5 - d));
  else x = lerp(152, 238, (u - (0.5 - d)) / (2 * d));
  return Math.round(x);
}

function disc(f: FrameCtx, cx: number, cy: number, r: number) {
  const g = f.g;
  g.beginPath(); g.arc(cx + 0.5, cy + 0.5, r + 0.25, 0, Math.PI * 2); g.fill();
}

/**
 * 月 (月齢はAPIなしで計算: 基準新月 2000-01-06 18:14 UTC からの経過日数 ÷ 29.530588)。
 * phase: 0=新月 / 0.25=上弦(右半分) / 0.5=満月 / 0.75=下弦(左半分)。
 * 欠け際 (ターミネーター) は楕円で描くので、三日月・半月・十三夜の膨らみまで連続して変わる。
 */
function drawMoon(f: FrameCtx, cx: number, cy: number, a: number, phase: number) {
  const g = f.g;
  const R = 8;
  const waxing = phase < 0.5;
  const p = waxing ? phase : 1 - phase;         // 0..0.5 (欠け方は左右対称)
  const k = Math.cos(p * Math.PI * 2);           // +1 新月 … 0 半月 … -1 満月
  const lit = (1 - k) / 2;                      // 照らされた割合 0..1
  // 淡いグロー (満ちているほど明るい)
  softGlow(g, cx, cy, 30, '190,212,255', a * (0.04 + 0.2 * lit));
  g.save();
  g.translate(cx + 0.5, cy + 0.5);
  // 地球照 (影の側のうっすらした円)
  g.globalAlpha = a * (0.55 + 0.2 * (1 - lit));
  g.fillStyle = '#2a3760';
  g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.fill();
  if (lit > 0.012) {
    if (!waxing) g.scale(-1, 1);                 // 下弦側は左右を反転 (左が明るい)
    const path = () => {
      g.beginPath();
      g.arc(0, 0, R, -Math.PI / 2, Math.PI / 2, false);                       // 右の外縁
      g.ellipse(0, 0, Math.max(0.001, Math.abs(k) * R), R, 0, Math.PI / 2, -Math.PI / 2, k > 0);  // 欠け際
      g.closePath();
    };
    g.globalAlpha = a;
    path();
    const gr = g.createRadialGradient(-2, -2, 1, 0, 0, R + 1);
    gr.addColorStop(0, '#fbf6dc'); gr.addColorStop(1, '#e9e2bd');
    g.fillStyle = gr; g.fill();
    // クレーター (明るい部分にだけ)
    g.save(); path(); g.clip();
    g.fillStyle = 'rgba(150,140,110,0.42)';
    for (const [x, y, r] of [[-2.2, -3, 1.3], [2.4, 1.2, 1.5], [-3.2, 3.2, 0.9], [0.8, -4.6, 0.8], [3.8, -2.2, 0.7]] as [number, number, number][]) {
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }
  g.restore();
  g.globalAlpha = 1;
}
