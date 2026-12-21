/**
 * ご当地要素のドット絵ジェネレーター。
 * 「基本のテンプレート + 色・特徴パラメータ」で47県分を描き分ける。
 *  - drawLandmark : 遠景のランドマーク (22種のテンプレート)
 *  - drawCreature : ご当地の生き物 (bird / seabird / wader / walker / shade)
 *  - drawPlant    : ご当地の植物 (spike / bloom / cluster / tree / field)
 * 色は col(hex) を通して出力するので、環境光や空気遠近法をかけられる。
 */
import { LandmarkSpec, CreatureSpec, PlantSpec } from '../data/prefectureData';
import { hash, hash2, shade } from '../util';

type Ctx = CanvasRenderingContext2D;
export type Col = (hex: string) => string;

const memo = new Map<string, string>();
const sh = (h: string, t: number) => {
  const k = h + t;
  let v = memo.get(k);
  if (!v) { v = shade(h, t); memo.set(k, v); }
  return v;
};
const rect = (g: Ctx, col: Col, c: string, x: number, y: number, w = 1, h = 1) => {
  g.fillStyle = col(c); g.fillRect(Math.round(x), Math.round(y), w, h);
};
function disc(g: Ctx, col: Col, c: string, cx: number, cy: number, rx: number, ry = rx) {
  g.fillStyle = col(c);
  const X = Math.round(cx), Y = Math.round(cy);
  for (let y = -Math.ceil(ry); y <= Math.ceil(ry); y++) {
    const k = 1 - (y * y) / (ry * ry + 0.01);
    if (k < 0) continue;
    const hw = Math.floor(rx * Math.sqrt(k) + 0.5);
    g.fillRect(X - hw, Y + y, hw * 2 + 1, 1);
  }
}
function line(g: Ctx, col: Col, c: string, x0: number, y0: number, x1: number, y1: number, w = 1) {
  g.fillStyle = col(c);
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) | 0;
  for (let i = 0; i <= n; i++) {
    const t = n ? i / n : 0;
    g.fillRect(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), w, w);
  }
}
const has = (f: string[] | undefined, k: string) => !!f && f.includes(k);
const num = (o: LandmarkSpec['o'], k: string, d: number) => (o && typeof o[k] === 'number' ? (o[k] as number) : d);
const flag = (o: LandmarkSpec['o'], k: string) => !!(o && o[k]);

/* ═════════════════ 遠景のランドマーク ═════════════════ */

/** クリック判定・図鑑アイコンに使うおおまかな大きさ */
export function landmarkBox(l: LandmarkSpec): { w: number; h: number } {
  const o = l.o;
  switch (l.type) {
    case 'lattice': return { w: 18, h: num(o, 'h', 50) + 8 };
    case 'shaft': return { w: 12, h: num(o, 'h', 50) + 8 };
    case 'skyscraper': return { w: 30, h: num(o, 'h', 60) + 4 };
    case 'ferris': return { w: num(o, 'r', 14) * 2 + 4, h: num(o, 'r', 14) * 2 + 8 };
    case 'pagoda': return { w: 22, h: num(o, 'tiers', 5) * 8 + 12 };
    case 'castle': return { w: 36, h: num(o, 'tiers', 3) * 6 + 16 };
    case 'mountain': return { w: num(o, 'w', 90), h: num(o, 'h', 48) + 6 };
    case 'torii': return flag(o, 'tall') ? { w: 28, h: 44 } : { w: 34, h: 26 };
    case 'lighthouse': return { w: 16, h: num(o, 'h', 34) + 10 };
    case 'bridge': return { w: 84, h: 36 };
    case 'gassho': return { w: 44, h: 26 };
    case 'redtile': return { w: 40, h: 22 };
    case 'shrine': return { w: 40, h: 28 };
    case 'dune': return { w: 80, h: 16 };
    case 'hall': return { w: 46, h: 22 };
    case 'clocktower': return { w: 20, h: 26 };
    case 'dome': return { w: 24, h: 24 };
    case 'buddha': return { w: 26, h: num(o, 'h', 54) + 8 };
    case 'dinosaur': return { w: 36, h: 28 };
    case 'balloon': return { w: 64, h: 70 };
    case 'church': return { w: 30, h: 38 };
    case 'palm': return { w: 44, h: 34 };
  }
}

export interface LmOpts { night: number; lit?: boolean }

export function drawLandmark(g: Ctx, col: Col, l: LandmarkSpec, cx: number, base: number, op: LmOpts) {
  const [c1, c2, c3] = l.c;
  const o = l.o;
  const night = op.night;
  const R = (c: string, x: number, y: number, w = 1, h = 1) => rect(g, col, c, cx + x, base + y, w, h);
  const lit = (x: number, y: number, w = 1, h = 1, c = '#ffd890') => { if (night > 0.35) { g.fillStyle = c; g.globalAlpha = 0.9 * Math.min(1, night); g.fillRect(Math.round(cx + x), Math.round(base + y), w, h); g.globalAlpha = 1; } };

  switch (l.type) {
    case 'lattice': {
      const h = num(o, 'h', 50), shape = num(o, 'shape', 1);
      const wAt = (p: number) => shape === 0 ? 5 - p * 2.2 : shape === 2 ? 3.4 - p * 2.2 : shape === 3 ? 2.5 + (1 - p) * 4.5 : 1 + Math.pow(1 - p, 1.7) * 6.8;
      for (let y = 0; y < h; y++) {
        const p = y / h, hw = Math.round(wAt(p)), yy = -y;
        const stripe = shape === 1 && p > 0.25 ? (Math.floor(y / 5) % 2 === 0 ? c1 : c2) : c1;
        R(stripe, -hw, yy, 1); R(sh(c1, -0.25), hw, yy, 1);
        for (let dx = -hw + 1; dx < hw; dx++) {
          if (((dx + y) % 4 === 0) || ((dx - y) % 4 === 0)) R(stripe, dx, yy, 1);
        }
        if (y % 7 === 0) R(stripe, -hw, yy, hw * 2 + 1);
      }
      const decks: [number, number, number][] = shape === 0 ? [[0.55, 7, 7]] : shape === 2 ? [[0.5, 6, 5], [0.62, 7, 5]] : shape === 3 ? [[0.9, 5, 6]] : [[0.43, 5, 3], [0.7, 3, 3]];
      for (const [p, hw2, hh] of decks) {
        const y = -Math.round(h * p);
        R(c2, -hw2, y - hh, hw2 * 2 + 1, hh); R(sh(c2, -0.3), -hw2, y - 1, hw2 * 2 + 1, 1); R(c1, -hw2, y - hh, hw2 * 2 + 1, 1);
        for (let k = -hw2 + 1; k < hw2; k += 2) lit(k, y - hh + 1, 1, Math.max(1, hh - 2));
        if (shape === 3) { R(c3, -hw2 + 1, y - hh + 1, hw2 * 2 - 1, hh - 2); lit(-hw2 + 1, y - hh + 1, hw2 * 2 - 1, hh - 2, '#fff2b0'); }
      }
      const top = -h;
      for (let k = 0; k < 8; k++) R(k % 2 ? '#ffffff' : '#d8302c', 0, top - k, 1);
      if (night > 0.4) { g.globalAlpha = 0.6; R('#ff4a3a', 0, top - 8, 1); g.globalAlpha = 1; }
      break;
    }
    case 'shaft': {
      const h = num(o, 'h', 50);
      if (flag(o, 'candle')) { // 京都タワー
        R(c1, -2, -h + 12, 5, h - 12); R(sh(c1, -0.2), 2, -h + 12, 1, h - 12); R(c2, -2, -h + 12, 1, h - 12);
        R(c3, -3, -h + 8, 7, 5); R(sh(c3, 0.3), -2, -h + 8, 3, 2); R(c1, -1, -h + 4, 3, 4); R(c1, 0, -h - 2, 1, 6);
        R(c2, -6, -10, 13, 10); R(c1, -6, -10, 13, 1);
        for (let k = -5; k < 6; k += 2) lit(k, -8, 1, 4);
        lit(-2, -h + 9, 5, 2, '#fff0c0');
      } else if (flag(o, 'mirror')) { // 福岡タワー: 三角の鏡張り
        for (let y = 0; y < h; y++) {
          const hw = Math.max(0, Math.round(6 * Math.pow(1 - y / h, 0.85)));
          for (let dx = -hw; dx <= hw; dx++) R(dx > hw / 3 ? sh(c1, -0.22) : dx < -hw / 3 ? sh(c1, 0.22) : c1, dx, -y, 1);
          if (y % 6 === 0) R(c2, -hw, -y, hw * 2 + 1, 1);
        }
        R(c3, 0, -h - 7, 1, 8);
      } else { // スカイツリー / テレビ塔
        for (let y = 0; y < h; y++) {
          const p = y / h, hw = Math.max(1, Math.round(3.2 - p * 2.3));
          R(c1, -hw, -y, hw * 2 + 1, 1); R(sh(c1, -0.22), hw, -y, 1, 1); R(sh(c1, 0.2), -hw, -y, 1, 1);
        }
        for (const p of [0.74, 0.8]) { const y = -Math.round(h * p); R(c2, -4, y, 9, 3); R(c3, -4, y + 2, 9, 1); lit(-3, y + 1, 7, 1, '#9fe8ff'); }
        R(c1, 0, -h - 9, 1, 10); R(c1, -6, -3, 13, 3); R(c2, -6, -3, 13, 1);
      }
      break;
    }
    case 'skyscraper': {
      const h = num(o, 'h', 60);
      R(sh(c2, 0.1), -14, -22, 7, 22); R(sh(c2, 0.05), 8, -16, 7, 16);   // 隣のビル
      for (let k = 0; k < 22; k += 2) { lit(-13, -k, 1, 1); lit(11, -k + 4, 1, 1, '#ffe2a0'); }
      const steps: [number, number, number][] = [[0, 0.7, 7], [0.7, 0.86, 5], [0.86, 0.95, 3], [0.95, 1, 1]];
      for (const [a, b, hw] of steps) {
        const y0 = -Math.round(h * b), hh = Math.round(h * (b - a));
        R(c1, -hw, y0, hw * 2 + 1, hh); R(sh(c1, -0.25), hw - 1, y0, 2, hh); R(sh(c1, 0.25), -hw, y0, 1, hh);
        for (let x = -hw + 2; x < hw - 1; x += 2) R(c2, x, y0, 1, hh);
      }
      R(c3, 0, -h - 6, 1, 7);
      for (let y = 4; y < h * 0.7; y += 3) for (let x = -5; x < 5; x += 2) if (hash2(x + 9, y, 31) > 0.55) lit(x, -y, 1, 1);
      break;
    }
    case 'ferris': {
      const r = num(o, 'r', 14), hy = -r - 4;
      R(c1, -r / 2 - 1, -3, 1, 3); R(c1, r / 2, -3, 1, 3);
      line(g, col, c1, cx - 5, base - 1, cx, base + hy, 1); line(g, col, c1, cx + 5, base - 1, cx, base + hy, 1);
      for (let i = 0; i < 56; i++) {
        const a = (i / 56) * Math.PI * 2;
        const x = Math.round(Math.cos(a) * r), y = Math.round(Math.sin(a) * r) + hy;
        R(c1, x, y, 1); if (i % 7 === 0) { R(i % 14 === 0 ? c2 : c3, x - 1, y, 3, 2); lit(x, y, 1, 1); }
      }
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; line(g, col, sh(c1, -0.1), cx, base + hy, cx + Math.cos(a) * r, base + hy + Math.sin(a) * r); }
      R(c2, -1, hy - 1, 3, 3);
      break;
    }
    case 'pagoda': {
      const n = num(o, 'tiers', 5);
      R(sh(c2, -0.2), -8, -2, 17, 2);
      let y = -2;
      for (let i = 0; i < n; i++) {
        const w = Math.round(6 - i * 0.7);
        R(c1, -w, y - 4, w * 2 + 1, 4); R(sh(c1, -0.3), w - 1, y - 4, 2, 4); R(sh(c1, 0.2), -w, y - 4, 1, 4);
        lit(-1, y - 3, 3, 2);
        const rw = w + 4;
        R(c2, -rw, y - 6, rw * 2 + 1, 2); R(c2, -rw + 2, y - 7, rw * 2 - 3, 1);
        R(sh(c2, -0.3), -rw, y - 4, rw * 2 + 1, 1);
        R(sh(c2, 0.25), -rw - 1, y - 7, 1, 1); R(sh(c2, 0.25), rw + 1, y - 7, 1, 1);
        y -= 8;
      }
      R(c3, 0, y - 6, 1, 8); for (let k = 0; k < 3; k++) R(c3, -1, y - 5 + k * 2, 3, 1);
      break;
    }
    case 'castle': {
      const n = num(o, 'tiers', 3), black = flag(o, 'black'), gold = flag(o, 'gold');
      if (flag(o, 'hill')) { disc(g, col, '#4a7a3c', cx, base + 3, 26, 9); disc(g, col, '#5e9448', cx - 3, base + 1, 20, 6); }
      for (let i = 0; i < 6; i++) { const w = 17 - i * 0; R(c3, -w + i, -i, (w - i) * 2 + 1, 1); }   // 石垣
      R(sh(c3, -0.3), -16, -1, 33, 1);
      for (let y = 0; y < 6; y += 2) for (let x = -15 + (y % 4); x < 16; x += 4) R(sh(c3, -0.25), x, -y, 2, 1);
      let y = -6;
      for (let i = 0; i < n; i++) {
        const w = Math.round(12 - i * (9 / Math.max(2, n))), hh = i === n - 1 ? 5 : 5;
        R(c1, -w, y - hh, w * 2 + 1, hh); R(sh(c1, -0.18), w - 1, y - hh, 2, hh);
        for (let x = -w + 2; x < w - 1; x += 3) { R(black ? '#c8c0a8' : '#4a4a52', x, y - 3, 1, 2); lit(x, y - 3, 1, 2); }
        const rw = w + 4;
        R(c2, -rw, y - hh - 2, rw * 2 + 1, 2); R(c2, -rw + 2, y - hh - 3, rw * 2 - 3, 1); R(sh(c2, -0.35), -rw, y - hh, rw * 2 + 1, 1);
        R(sh(c2, 0.25), -rw - 1, y - hh - 3, 1, 2); R(sh(c2, 0.25), rw + 1, y - hh - 3, 1, 2);
        if (flag(o, 'gable') && i < n - 1) { R(c1, -3, y - hh - 5, 7, 3); R(c2, -4, y - hh - 6, 9, 1); R(c2, -2, y - hh - 7, 5, 1); }
        y -= hh + 3;
      }
      if (gold) { R('#f0c030', -9, y - 2, 2, 3); R('#f0c030', 8, y - 2, 2, 3); R('#fff0a0', -9, y - 2, 1, 1); R('#fff0a0', 8, y - 2, 1, 1); }
      break;
    }
    case 'mountain': {
      const h = num(o, 'h', 48), w = num(o, 'w', 90), half = w / 2;
      const peaks: [number, number, number][] = flag(o, 'twin') ? [[-0.22, 0.9, 1], [0.2, 1, 1]]
        : flag(o, 'jagged') ? [[-0.32, 0.7, 1], [-0.1, 1, 1], [0.12, 0.82, 1], [0.34, 0.6, 1]] : [[0, 1, 1]];
      const top = new Array<number>(w + 1).fill(0);
      let peakX = 0, peakH = 0;
      for (let ix = 0; ix <= w; ix++) {
        const x = ix - half;
        let y = 0;
        for (const [px, ph] of peaks) {
          const u = Math.abs(x - px * w) / (half * (flag(o, 'jagged') || flag(o, 'twin') ? 0.55 : 1));
          if (u >= 1) continue;
          let v: number;
          if (flag(o, 'fuji')) v = Math.pow(1 - u, 1.55) * 1.05;
          else if (flag(o, 'flat') || flag(o, 'mesa')) v = flag(o, 'mesa') ? Math.min(1, (1 - u) * 3.2) : Math.pow(Math.min(1, (1 - u) * 2.5), 0.72);
          else v = Math.pow(1 - u, 1.12);
          y = Math.max(y, v * h * ph);
        }
        if (flag(o, 'jagged')) y *= 0.9 + 0.2 * hash(ix * 1.7 + 3);
        if (flag(o, 'caldera') && Math.abs(x) < w * 0.12) y -= (1 - Math.abs(x) / (w * 0.12)) * h * 0.25;
        if (flag(o, 'fuji') && y > h * 0.98) y = h * 0.98;
        top[ix] = Math.max(0, Math.round(y));
        if (top[ix] > peakH) { peakH = top[ix]; peakX = x; }
      }
      const snowLine = h * (flag(o, 'fuji') ? 0.74 : 0.7);
      for (let ix = 0; ix <= w; ix++) {
        const x = ix - half, t = top[ix];
        if (t <= 0) continue;
        const lit1 = x < peakX;
        for (let y = 0; y < t + 3; y++) {
          const yy = y > t ? t : y;
          let c = lit1 ? c1 : sh(c1, -0.22);
          if (flag(o, 'red') && x > peakX + 3 && y < t * 0.55) c = lit1 ? c2 : sh(c3, 0.0);
          if (flag(o, 'snow') && yy > snowLine + (hash(ix * 2.3) - 0.5) * 5 + Math.sin(ix * 0.5) * 2) c = lit1 ? c2 : sh(c2, -0.18);
          if (y > t) c = sh(c1, -0.1);
          R(c, x, -y, 1);
        }
        R(sh(c1, 0.25), x, -t, 1);
      }
      if (flag(o, 'smoke') || flag(o, 'ash') || flag(o, 'steam')) {
        const sy = -peakH - 2, sx = peakX;
        const smokeC = flag(o, 'steam') ? '#f4f4f4' : '#9a8f94';
        g.globalAlpha = 0.7;
        for (let i = 0; i < 6; i++) disc(g, col, smokeC, cx + sx + 2 + i * 2.2, base + sy - 3 - i * 3.4, 2 + i * 0.7, 1.6 + i * 0.5);
        g.globalAlpha = 1;
      }
      break;
    }
    case 'torii': {
      if (flag(o, 'tall')) { // 熊野の大鳥居 (黒)
        R(c1, -9, -40, 3, 40); R(c1, 7, -40, 3, 40); R(c2, -9, -40, 1, 40); R(c2, 7, -40, 1, 40);
        R(c1, -13, -43, 27, 3); R(c1, -11, -41, 23, 1); R(c2, -13, -43, 27, 1);
        R(c1, -11, -34, 23, 2); R(sh(c1, 0.25), -13, -45, 2, 2); R(sh(c1, 0.25), 12, -45, 2, 2);
        R(c3, -1, -39, 3, 4);
      } else { // 厳島の大鳥居 (海)
        for (let i = 0; i < 4; i++) { g.globalAlpha = 0.55; R('#7aa4c8', -18, 2 + i, 37, 1); R('#bcd8ee', -16 + (i * 7) % 11, 2 + i, 6, 1); g.globalAlpha = 1; }
        R(c1, -9, -20, 3, 22); R(c1, 7, -20, 3, 22); R(sh(c1, 0.2), -9, -20, 1, 22); R(sh(c1, -0.25), 9, -20, 1, 22);
        R(c1, -12, -23, 25, 3); R(c3, -12, -20, 25, 1); R(sh(c1, 0.25), -14, -25, 3, 2); R(sh(c1, 0.25), 12, -25, 3, 2);
        R(c3, -13, -23, 27, 1); R(c1, -8, -15, 17, 2); R(c1, -2, -20, 3, 5);
        R(c3, -9, 0, 3, 1); R(c3, 7, 0, 3, 1);
        lit(-10, -2, 1, 1); lit(8, -2, 1, 1);
      }
      break;
    }
    case 'lighthouse': {
      const h = num(o, 'h', 34);
      disc(g, col, '#6a7a6a', cx, base + 2, 11, 4); R('#7a8a78', -10, 0, 20, 2);
      for (let y = 0; y < h; y++) {
        const hw = Math.round(3.5 - (y / h) * 1.2);
        const band = (y > h * 0.32 && y < h * 0.46) || (y > h * 0.64 && y < h * 0.78);
        R(band ? c2 : c1, -hw, -y, hw * 2 + 1, 1); R(sh(band ? c2 : c1, -0.2), hw, -y, 1, 1);
      }
      R(c2, -5, -h - 1, 11, 2); R(c3, -3, -h - 5, 7, 4); R(sh(c3, 0.3), -2, -h - 5, 2, 2); R(c2, -4, -h - 7, 9, 2); R(c2, 0, -h - 10, 1, 3);
      if (night > 0.4) {
        g.save(); g.globalAlpha = 0.18 * night; g.fillStyle = '#ffe9a0';
        for (let k = 0; k < 40; k++) g.fillRect(Math.round(cx + 4 + k), Math.round(base - h - 3 - k * 0.12), 1, 3 + Math.floor(k * 0.12));
        g.restore();
        lit(-2, -h - 4, 5, 3, '#fff2b0');
      }
      break;
    }
    case 'bridge': {
      const span = num(o, 'span', 1);
      for (let i = 0; i < 4; i++) { g.globalAlpha = 0.5; R('#8ab0d0', -40, 2 + i, 81, 1); g.globalAlpha = 1; }
      if (flag(o, 'arch')) {
        const n = flag(o, 'wood') ? 5 : 4, wood = flag(o, 'wood');
        const aw = Math.floor(52 / n);
        R(c1, -27, -8, 54, 2); R(c2, -27, -9, 54, 1);
        for (let i = 0; i < n; i++) {
          const x0 = -26 + i * aw, r = aw / 2 + (wood ? 1 : 0);
          for (let a = 0; a <= 20; a++) { const t = (a / 20) * Math.PI; R(c3, Math.round(x0 + aw / 2 - Math.cos(t) * r), -Math.round(Math.sin(t) * (wood ? 9 : 6)) - 1, 1); R(c1, Math.round(x0 + aw / 2 - Math.cos(t) * r), -Math.round(Math.sin(t) * (wood ? 9 : 6)) - 2, 1); }
          R(c1, x0 - 1, -8, 2, 9);
        }
        R(c1, 26, -8, 2, 9);
        break;
      }
      R(c1, -40, -8, 81, 2); R(c2, -40, -9, 81, 1);
      if (span === 1) {
        for (const tx of [-26, 26]) { R(c1, tx - 1, -32, 3, 32); R(c2, tx - 1, -32, 1, 32); R(c1, tx - 2, -33, 5, 1); R(c1, tx - 2, -20, 5, 1); }
        for (let x = -40; x <= 40; x++) {
          const ax = Math.abs(x);
          // 主塔のあいだは下にたるむ放物線、外側は端のデッキへ下る
          const seg = ax <= 26 ? 7 + Math.pow(x / 26, 2) * 25 : 32 - ((ax - 26) / 14) * 24;
          R(c1, x, -Math.round(seg), 1);
          if (ax % 3 === 0) R(sh(c1, 0.15), x, -Math.round(seg) + 1, 1, Math.max(0, Math.round(seg) - 9));
        }
      } else {
        for (const tx of [-22, 22]) { R(c1, tx - 1, -30, 2, 24); R(c1, tx - 3, -30, 1, 24); R(c1, tx + 2, -30, 1, 24); R(c2, tx - 3, -31, 7, 1); R(c1, tx - 2, -7, 5, 7); }
        for (const tx of [-22, 22]) for (let k = 1; k <= 9; k++) { line(g, col, sh(c1, 0.1), cx + tx, base - 29, cx + tx + k * 2.2, base - 8, 1); line(g, col, sh(c1, 0.1), cx + tx, base - 29, cx + tx - k * 2.2, base - 8, 1); }
        for (let x = -40; x <= 40; x += 2) { R(c2, x, -6, 1, 1); R(sh(c1, -0.15), x + 1, -7, 1, 1); }
        for (const px of [-40, -12, 12, 40]) R(sh(c1, -0.3), px - 1, -6, 3, 7);
      }
      for (const px of [-40, 40]) R(sh(c1, -0.3), px - 1, -8, 3, 10);
      lit(-30, -9, 3, 1); lit(28, -9, 3, 1);
      break;
    }
    case 'gassho': {
      const house = (ox: number, s: number) => {
        const ww = 13 * s, hh = 14 * s;
        R(c3, ox - ww + 2, -7, ww * 2 - 3, 7); R(c2, ox - ww + 2, -7, ww * 2 - 3, 1);
        for (let x = ox - ww + 4; x < ox + ww - 2; x += 4) R(c2, x, -7, 1, 7);
        R('#2a2018', ox - 3, -5, 4, 5); lit(ox - 3, -5, 4, 3);
        for (let y = 0; y < hh; y++) {
          const hw = Math.round(ww * (1 - y / hh) + 1);
          for (let x = -hw; x <= hw; x++) {
            let c = x < -hw * 0.5 ? sh(c1, 0.1) : x > hw * 0.35 ? sh(c1, -0.25) : c1;
            if (hash2(x + ox, y, 12) > 0.82) c = sh(c, -0.18);
            R(c, ox + x, -7 - y - 1, 1);
          }
        }
        R(c2, ox - 2, -7 - hh * 0.5, 5, 4); lit(ox - 1, -7 - hh * 0.5 + 1, 3, 2);
        R(c1, ox, -7 - hh - 2, 1, 2);
      };
      house(flag(o, 'two') ? -8 : -2, 1);
      if (flag(o, 'two')) house(14, 0.7);
      break;
    }
    case 'redtile': {
      R('#6a8a4a', -22, 2, 44, 1);
      R(c2, -11, -9, 23, 9); R(sh(c2, -0.2), 10, -9, 2, 9); R('#3a2a20', -6, -6, 5, 6); R('#3a2a20', 3, -6, 4, 4); lit(-5, -5, 3, 3); lit(4, -5, 2, 2);
      for (let y = 0; y < 6; y++) { const hw = 14 - y; for (let x = -hw; x <= hw; x++) R(hash2(x, y, 6) > 0.7 ? sh(c1, -0.2) : (x + y) % 3 === 0 ? sh(c1, 0.12) : c1, x, -10 - y, 1); }
      R(sh(c1, -0.35), -14, -10, 29, 1);
      R(c3, -2, -20, 5, 3); R(c3, -1, -22, 3, 2); R(sh(c3, 0.3), -1, -21, 1, 1); R(c3, -3, -17, 2, 2); R(c3, 2, -17, 2, 2);
      if (flag(o, 'palm')) {
        for (let k = 0; k < 14; k++) R('#6a4a30', 19 + Math.round(Math.sin(k * 0.2) * 1.5), -k, 2, 1);
        for (let a = 0; a < 7; a++) { const ang = (a / 7) * Math.PI * 2; for (let k = 1; k < 8; k++) R(a % 2 ? '#3a8a4a' : '#5aa85a', 20 + Math.round(Math.cos(ang) * k), -14 + Math.round(Math.sin(ang) * k * 0.5 + k * k * 0.04), 1); }
      }
      break;
    }
    case 'shrine': {
      R(c2, -16, -2, 33, 2); for (let x = -15; x < 16; x += 4) R(sh(c2, -0.25), x, -1, 1, 1);
      if (flag(o, 'gate')) { // 陽明門
        R(c1, -11, -16, 23, 14); R('#e8b83a', -11, -10, 23, 1); R('#e8b83a', -11, -16, 23, 1);
        for (let x = -10; x < 12; x += 4) { R(c2, x, -15, 2, 13); R('#f4f0e4', x + 2, -14, 2, 5); }
        R('#2a2018', -2, -9, 5, 7);
        R(c2, -14, -19, 29, 3); R(c2, -10, -22, 21, 3); R('#e8b83a', -14, -19, 29, 1); R('#e8b83a', -10, -22, 21, 1);
        R('#e8b83a', -15, -21, 2, 2); R('#e8b83a', 14, -21, 2, 2);
        lit(-1, -8, 3, 4);
      } else if (flag(o, 'shimenawa')) { // 出雲
        R(c3, -9, -12, 19, 10); R(c1, -8, -12, 17, 10); R(sh(c1, -0.25), 8, -12, 2, 10);
        R(c3, -2, -9, 5, 7);
        for (let y = 0; y < 9; y++) { const hw = 13 - Math.round(y * 0.7); R(c1, -hw, -13 - y, hw * 2 + 1, 1); R(sh(c1, 0.15), -hw, -13 - y, 2, 1); }
        R(c2, -3, -25, 7, 1); R(c2, -9, -23, 1, 3); R(c2, 9, -23, 1, 3);
        R('#d8c8a0', -6, -13, 13, 2); for (let k = -6; k < 7; k += 2) R('#a89870', k, -12, 1, 2);
        R('#d8c8a0', -8, -9, 2, 5); R('#d8c8a0', 6, -9, 2, 5);
      } else { // 伊勢: 茅葺き + 千木
        R(c3, -9, -11, 19, 9); R(c2, -9, -11, 19, 1);
        for (let x = -8; x < 9; x += 3) R(sh(c2, -0.3), x, -10, 1, 8);
        for (let y = 0; y < 8; y++) { const hw = 14 - Math.round(y * 0.9); for (let x = -hw; x <= hw; x++) R(hash2(x, y, 4) > 0.8 ? sh(c1, -0.15) : c1, x, -12 - y, 1); }
        R(c3, -4, -21, 9, 2); for (let i = -3; i < 4; i += 2) R(sh(c3, -0.2), i, -22, 1, 1);
        line(g, col, c3, cx - 7, base - 27, cx - 4, base - 21, 1); line(g, col, c3, cx - 4, base - 27, cx - 7, base - 21, 1);
        line(g, col, c3, cx + 7, base - 27, cx + 4, base - 21, 1); line(g, col, c3, cx + 4, base - 27, cx + 7, base - 21, 1);
        lit(-1, -7, 3, 5);
      }
      break;
    }
    case 'dune': {
      for (let ix = -38; ix <= 38; ix++) {
        const t = Math.round(8 + Math.sin(ix * 0.14) * 3 + Math.sin(ix * 0.37 + 1) * 1.4 - Math.abs(ix) * 0.1);
        const ridge = Math.sin(ix * 0.14 + 0.5) > 0.1;
        for (let y = 0; y < t; y++) R(ridge ? (y > t - 3 ? c3 : c1) : (y > t - 2 ? c1 : c2), ix, -y, 1);
        if (ix % 5 === 0) R(sh(c2, -0.1), ix, -t + 3, 2, 1);
      }
      R('#2a2018', 8, -13, 1, 2); R('#2a2018', 11, -11, 1, 2);
      break;
    }
    case 'hall': {
      const wide = flag(o, 'wide');
      R(c3, -22, -2, 45, 2); R(c3, -20, -4, 41, 2); R(sh(c3, -0.2), -22, -1, 45, 1);
      R(c1, -17, -11, 35, 7);
      for (let x = -16; x < 18; x += 4) { R(sh(c1, -0.3), x, -11, 1, 7); R(c3, x + 1, -10, 2, 1); }
      R('#2a1c14', -3, -9, 7, 5); lit(-2, -8, 5, 3);
      R(c2, -21, -14, 43, 3); R(c2, -18, -17, 37, 3); R(sh(c2, -0.35), -21, -11, 43, 1);
      R(c2, -13, -21, 27, 4); R(c2, -10, -24, 21, 3); R(sh(c2, -0.3), -13, -17, 27, 1);
      R(c3, -11, -26, 2, 3); R(c3, 10, -26, 2, 3); R(sh(c3, 0.2), -11, -26, 1, 1);
      void wide;
      break;
    }
    case 'clocktower': {
      if (flag(o, 'wood')) { // 時の鐘
        R(c1, -4, -22, 9, 22); R(sh(c1, -0.25), 3, -22, 2, 22); R(c2, -4, -10, 9, 1);
        R(sh(c1, -0.4), -3, -26, 7, 4); R(c3, -2, -24, 5, 3); R('#2a1c14', -1, -23, 3, 2);
        for (let y = 0; y < 4; y++) R(c2, -7 + y, -30 + y, 15 - y * 2, 1);
        R(c1, 0, -32, 1, 3);
        R('#2a1c14', -1, -6, 3, 6); lit(-1, -16, 3, 3);
      } else { // 札幌の時計台
        R(c1, -9, -10, 19, 10); R(sh(c1, -0.15), 9, -10, 1, 10);
        for (let x = -8; x < 9; x += 3) { R('#4a4a58', x, -7, 2, 3); lit(x, -7, 2, 3); }
        for (let y = 0; y < 5; y++) R(c2, -11 + y, -15 + y, 23 - y * 2, 1);
        R(c1, -3, -22, 7, 8); R(c2, -4, -24, 9, 2); R(c2, -2, -26, 5, 2);
        R(c3, -1, -20, 3, 3); R('#222222', 0, -19, 1, 1); R(c2, 0, -29, 1, 3);
      }
      break;
    }
    case 'dome': {
      R(sh(c1, -0.2), -11, -2, 23, 2);
      R(c1, -8, -12, 17, 10); R(sh(c1, -0.25), 7, -12, 2, 10);
      for (let x = -7; x < 8; x += 3) { R('#2a2420', x, -10, 1, 4); R(c2, x + 1, -11, 1, 1); }
      for (let a = 0; a <= 14; a++) { const t = (a / 14) * Math.PI; R(c2, Math.round(-Math.cos(t) * 7), -12 - Math.round(Math.sin(t) * 9), 1); }
      for (let k = -4; k <= 4; k += 2) line(g, col, c2, cx + k, base - 12, cx + k * 0.3, base - 20, 1);
      R(c2, 0, -23, 1, 3);
      R(sh(c1, 0.1), -10, -3, 3, 1); R(sh(c1, 0.1), 7, -4, 4, 2);
      break;
    }
    case 'buddha': {
      const h = num(o, 'h', 54);
      R(c3, -12, -5, 25, 5); R(sh(c3, 0.2), -10, -6, 21, 1); R(sh(c3, -0.25), -12, -1, 25, 1);
      for (let y = 0; y < h - 12; y++) {
        const hw = Math.round(7 - (y / (h - 12)) * 2.5);
        R(c1, -hw, -6 - y, hw * 2 + 1, 1); R(sh(c1, 0.15), -hw, -6 - y, 2, 1); R(sh(c1, -0.28), hw - 1, -6 - y, 2, 1);
        if (y % 5 === 2) R(sh(c1, -0.4), -hw + 2, -6 - y, hw * 2 - 3, 1);
      }
      disc(g, col, c1, cx, base - h + 2, 4, 4); R(sh(c1, -0.3), 2, -h + 2, 2, 4); R(c2, -1, -h - 3, 3, 2);
      R(sh(c1, 0.2), -2, -h, 1, 2); R(c1, -9, -34, 3, 12); R(c1, 6, -34, 3, 12);
      break;
    }
    case 'dinosaur': {
      disc(g, col, '#5e8f4e', cx, base + 4, 20, 6); disc(g, col, '#6fa65a', cx - 3, base + 2, 15, 4);
      disc(g, col, c1, cx, base - 11, 10, 6); disc(g, col, c2, cx - 2, base - 13, 7, 3);
      line(g, col, c1, cx + 8, base - 13, cx + 14, base - 25, 4); line(g, col, c1, cx + 8, base - 13, cx + 14, base - 25, 3);
      disc(g, col, c1, cx + 16, base - 27, 3, 2); R('#222222', 17, -28, 1, 1);
      for (let k = 0; k < 16; k++) R(c1, -9 - k, -9 + Math.round(k * 0.35), 1, Math.max(1, 4 - Math.floor(k / 4)));
      R(c3, -6, -6, 3, 6); R(c3, 2, -6, 3, 6); R(c3, 6, -5, 3, 5); R(sh(c3, -0.25), -3, -5, 2, 5);
      for (let k = -6; k < 8; k += 3) R(sh(c1, -0.3), k, -16, 1, 1);
      break;
    }
    case 'balloon': {
      const bs: [number, number, number, number][] = [[-18, -42, 7, 0], [10, -58, 8, 1], [26, -34, 6, 2]];
      for (const [bx, by, r, k] of bs) {
        const cols = k === 0 ? [c1, '#ffffff', c2] : k === 1 ? [c2, c3, c1] : [c3, c1, '#ffffff'];
        for (let y = -r; y <= r + 5; y++) {
          const hw = y <= 0 ? Math.round(r * Math.sqrt(1 - (y * y) / (r * r))) : Math.max(1, Math.round(r * (1 - y / (r + 6))));
          for (let x = -hw; x <= hw; x++) R(cols[Math.abs(Math.floor((x + r * 2) / 3)) % 3], bx + x, by + y, 1);
        }
        R(sh(cols[0], 0.3), bx - Math.round(r * 0.5), by - Math.round(r * 0.5), 2, 2);
        R('#6a4a30', bx - 2, by + r + 7, 5, 3); R('#3a2a20', bx - 1, by + r + 6, 1, 1); R('#3a2a20', bx + 1, by + r + 6, 1, 1);
      }
      break;
    }
    case 'church': {
      R(c1, -12, -10, 25, 10); R(sh(c1, -0.2), 12, -10, 1, 10);
      for (let y = 0; y < 6; y++) R(c2, -14 + y, -10 - y, 29 - y * 2, 1);
      R(c1, -6, -22, 12, 12); R(sh(c1, -0.22), 5, -22, 2, 12);
      R(c1, -3, -32, 6, 10); for (let y = 0; y < 8; y++) R(c2, -4 + Math.floor(y / 2), -32 - y, 9 - Math.floor(y / 2) * 2, 1);
      R(c3, 0, -43, 1, 4); R(c3, -1, -41, 3, 1);
      R('#3a2a30', -2, -6, 5, 6); R('#3a2a30', -1, -7, 3, 1);
      disc(g, col, '#4a5a78', cx, base - 18, 2, 2); R('#4a5a78', -9, -8, 2, 4); R('#4a5a78', 8, -8, 2, 4);
      lit(-1, -5, 3, 5); lit(-9, -7, 2, 3); lit(8, -7, 2, 3); lit(0, -19, 1, 2);
      break;
    }
    case 'palm': {
      const ps: [number, number, number][] = [[-14, 24, 0], [2, 31, 1], [16, 20, 2]];
      for (const [px, h, k] of ps) {
        for (let y = 0; y < h; y++) R(y % 3 === 0 ? sh(c3, -0.2) : c3, px + Math.round(Math.sin(y * 0.1 + k) * 2), -y, 2, 1);
        const tx = px + Math.round(Math.sin(h * 0.1 + k) * 2);
        for (let a = 0; a < 8; a++) {
          const ang = (a / 8) * Math.PI * 2 + k;
          for (let s = 1; s <= 9; s++) R(a % 2 ? c2 : c1, tx + Math.round(Math.cos(ang) * s), -h + Math.round(Math.sin(ang) * s * 0.45 + s * s * 0.05), 1);
        }
        R(sh(c3, 0.2), tx, -h + 1, 2, 2);
      }
      break;
    }
  }
}

/* ═════════════════ ご当地の生き物 ═════════════════ */

export interface Pose {
  /** 向き (1=右 -1=左) */
  dir: 1 | -1;
  /** 歩き・羽ばたきのアニメ時間 */
  t: number;
  moving: boolean;
  /** 0..1 の汎用アクション (つつく・うなずく・はねる) */
  act: number;
}

export function creatureBox(s: CreatureSpec): { w: number; h: number } {
  switch (s.tpl) {
    case 'bird': return has(s.f, 'longtail') ? { w: 22, h: 15 } : { w: 14, h: 14 };
    case 'seabird': return has(s.f, 'big') ? { w: 28, h: 12 } : { w: 22, h: 10 };
    case 'wader': return has(s.f, 'short') ? { w: 16, h: 14 } : { w: 16, h: 26 };
    case 'walker': return has(s.f, 'deer') ? { w: 22, h: 22 } : has(s.f, 'rabbit') ? { w: 14, h: 18 } : { w: 22, h: 15 };
    case 'shade': return { w: 14, h: 22 };
  }
}

export function drawCreature(g: Ctx, col: Col, s: CreatureSpec, cx: number, by: number, p: Pose) {
  g.save();
  g.translate(Math.round(cx), Math.round(by));
  if (s.tpl !== 'seabird') g.scale(p.dir, 1);
  const f = s.f;
  const [c0, c1, c2, c3] = s.c;
  const R = (c: string, x: number, y: number, w = 1, h = 1) => rect(g, col, c, x, y, w, h);
  const D = (c: string, x: number, y: number, rx: number, ry = rx) => disc(g, col, c, x, y, rx, ry);
  const bob = Math.round(Math.sin(p.t * 3.2) * 0.6);

  if (s.tpl === 'bird') {
    const round = has(f, 'round'), owl = has(f, 'owl');
    const by0 = round ? -6 : -6;
    // 足
    R('#6a5240', -1, -3, 1, 3); R('#6a5240', 2, -3, 1, 3); R('#6a5240', 1, 0, 3, 1); R('#6a5240', -2, 0, 2, 1);
    // 尾
    const tl = has(f, 'longtail') ? 10 : round ? 3 : 5;
    for (let i = 0; i < tl; i++) R(has(f, 'bluewing') ? c2 : i > tl - 3 && has(f, 'longtail') ? sh(c0, -0.3) : sh(c0, -0.15), -5 - i, by0 + 1 - Math.floor(i * (has(f, 'longtail') ? 0.12 : 0.3)), 1, i < tl - 3 ? 2 : 1);
    if (has(f, 'whiterump')) R(c2, -5, by0 - 1, 2, 2);
    // 体
    D(c0, 0, by0, round ? 6 : 5, round ? 5 : 3.5);
    for (let y = 1; y <= (round ? 4 : 3); y++) { const hw = Math.round((round ? 5.4 : 4.4) * Math.sqrt(1 - (y * y) / ((round ? 5 : 3.5) ** 2 + 0.3))); R(c1, 1 - Math.floor(hw / 2), by0 + y, hw + 1, 1); }
    if (has(f, 'colorful')) { R('#e8a050', -1, by0 + 1, 5, 2); R(c3, -3, by0 + 2, 2, 2); }
    if (has(f, 'barred')) for (let y = 1; y < 4; y += 2) R(sh(c1, -0.35), 0, by0 + y, 4, 1);
    if (has(f, 'speckle')) for (let k = 0; k < 6; k++) R(sh(c1, -0.5), 1 + (k % 3) * 1, by0 + 1 + (k % 2) * 2, 1, 1);
    // 翼
    D(c2, -1, by0 - 0.5, 3.5, 2); R(sh(c2, 0.2), -3, by0 - 1, 3, 1);
    if (has(f, 'bluewing')) { R(c2, -3, by0, 4, 1); R(sh(c2, 0.4), -2, by0 - 1, 2, 1); }
    if (has(f, 'sail')) { R('#e8841c', -3, by0 - 6, 3, 5); R('#f6b04a', -2, by0 - 6, 1, 4); }
    // 頭
    const hx = round ? 3 : 4, hy = (round ? -10 : -9) + bob + (p.act > 0 ? Math.round(p.act * 2) : 0);
    D(c0, hx, hy, round ? 3.6 : 3);
    if (owl) { R(sh(c0, -0.3), hx - 3, hy - 4, 2, 2); R(sh(c0, -0.3), hx + 2, hy - 4, 2, 2); D(c3, hx + 1, hy, 2, 2); R('#222', hx + 1, hy, 1, 1); R('#222', hx + 3, hy, 1, 1); }
    if (has(f, 'crest')) { R(sh(c0, -0.2), hx - 3, hy - 4, 2, 2); R(sh(c0, -0.2), hx - 4, hy - 3, 2, 1); }
    if (has(f, 'blueface')) { R(c3, hx + 1, hy - 1, 3, 3); }
    if (has(f, 'orangeface')) { R('#e8803a', hx + 1, hy - 1, 3, 3); }
    if (has(f, 'mask')) { R('#1a1a1a', hx - 1, hy - 1, 6, 2); }
    if (has(f, 'redface') || has(f, 'redbrow')) { R('#d8362a', hx + 1, hy - 2, 3, 1); }
    if (has(f, 'stripe')) { R(sh(c1, 0.2), hx - 2, hy - 2, 5, 1); R(sh(c1, 0.2), hx - 2, hy, 5, 1); R(sh(c0, -0.4), hx - 2, hy - 1, 5, 1); }
    if (has(f, 'eyering')) { R('#ffffff', hx + 1, hy - 1, 3, 3); }
    if (!owl) { R('#1a1a1a', hx + 2, hy - 1, 1, 1); R(c3 === '#222222' || c3 === '#555555' || c3 === '#333333' || c3 === '#444444' ? '#3a3a3a' : sh(c3, 0), hx + 3, hy, 3, 1); if (!has(f, 'owl')) R(sh(c3, 0), hx + 3, hy, 3, 1); }
    if (has(f, 'colorful')) R('#d8362a', hx - 1, hy - 3, 2, 1);
  } else if (s.tpl === 'seabird') {
    const big = has(f, 'big'), L = big ? 13 : 10;
    const ph = Math.sin(p.t * (big ? 5 : 8));
    R(c0, -1, -1, 3, 3); R(c1, 0, 0, 1, 2);
    R(c3, 2 * p.dir, -2, 1, 1);
    R(c0, 0, -2, 1, 1);
    R(has(f, 'tailband') ? '#1a1a1a' : sh(c0, -0.15), -1, 2, 3, 1); R(c0, 0, 3, 1, 1);
    for (const side of [-1, 1]) {
      for (let i = 1; i <= L; i++) {
        const k = i / L;
        const y = Math.round(-ph * 4 * k * k - Math.sin(k * Math.PI) * 1.5 * (1 - Math.abs(ph)) + (big ? 0 : 0));
        const x = side * (1 + i);
        const tip = i > L - 3;
        const wing = tip ? c2 : (ph > 0 ? c0 : sh(c0, -0.1));
        R(wing, x, y, 1, i < 3 ? 3 : 2);
        if (i > 2 && !tip) R(ph > 0 ? sh(c0, -0.25) : sh(c1, -0.05), x, y + 2, 1, 1);
      }
    }
  } else if (s.tpl === 'wader') {
    const short = has(f, 'short'), swan = has(f, 'swan'), rail = has(f, 'rail');
    const L = short ? (rail ? 4 : 3) : swan ? 2 : has(f, 'crane') ? 9 : 8;
    const legC = has(f, 'redlegs') || rail ? '#d8362a' : has(f, 'egret') ? '#2a2a2a' : '#6a5a50';
    const step = p.moving ? Math.round(Math.sin(p.t * 6)) : 0;
    R(legC, -1 + step, -L, 1, L); R(legC, 2 - step, -L, 1, L); R(legC, -2 + step, 0, 3, 1); R(legC, 1 - step, 0, 3, 1);
    const bodyY = -L - 3;
    if (swan) { D(c0, 0, bodyY - 1, 7, 4); D(c0, -3, bodyY - 2, 5, 3); R(c2, -4, bodyY, 6, 1); }
    else D(c0, 0, bodyY, rail ? 5 : 6, rail ? 3.5 : 3.5);
    for (let k = 0; k < (swan ? 6 : 4); k++) R(sh(c0, -0.12), -6 + k, bodyY + 2, 1, 1);
    // 翼
    if (rail) { for (let k = 0; k < 3; k++) R(c1, -2 + k * 2, bodyY - 1 + k % 2, 2, 1); D(c2, -1, bodyY, 3, 2); }
    else { D(c1, -1, bodyY - 0.5, 4, 2); if (has(f, 'stork') || has(f, 'crane')) { R(c2, -5, bodyY - 1, 4, 2); } if (has(f, 'hook')) { R(c2, 3, bodyY - 5, 2, 2); } }
    R(sh(c0, -0.2), -7, bodyY - 1, 2, 2);
    // 首・頭
    const nl = short ? 2 : swan ? 9 : has(f, 'crane') ? 8 : has(f, 'hook') ? 6 : 7;
    const neckC = has(f, 'crane') ? c2 : c0;
    for (let k = 0; k < nl; k++) {
      const nx = swan ? 4 + Math.round(Math.sin(k * 0.55) * 2) + (k > 6 ? k - 6 : 0) : 4 + Math.round(k * 0.2);
      R(neckC, nx, bodyY - 2 - k, swan || short ? 2 : 1, 1); if (!short && !swan) R(neckC, nx + 1, bodyY - 2 - k, 1, 1);
    }
    const hx = (swan ? 6 + 1 : 5 + Math.round(nl * 0.2)) + Math.round(p.act), hy = bodyY - 2 - nl + (p.act > 0 ? Math.round(p.act * 3) : 0);
    D(has(f, 'crane') ? '#f4f0e8' : c0, hx, hy, 2.4);
    if (has(f, 'redface')) R(c2, hx, hy - 1, 3, 2);
    if (has(f, 'crane')) R(c3, hx - 1, hy - 3, 3, 1);
    if (has(f, 'hook')) R(c2, hx, hy, 3, 2);
    if (has(f, 'crest')) { R(sh(c0, -0.1), hx - 3, hy - 1, 2, 1); R(c1, hx - 4, hy, 2, 1); }
    R('#1a1a1a', hx + 1, hy - 1, 1, 1);
    const bl = swan ? 4 : short ? 2 : rail ? 4 : has(f, 'egret') ? 5 : 5;
    const beak = c3;
    R(beak, hx + 2, hy, bl, 1); if (has(f, 'stork') || has(f, 'egret') || swan) R(beak, hx + 2, hy + 1, bl - 1, 1); if (has(f, 'hook')) R(beak, hx + bl + 1, hy + 1, 1, 1);
    if (has(f, 'egret')) for (let k = 0; k < 5; k++) R('#ffffff', -6 - k, bodyY - 2 + Math.floor(k * 0.4), 1, 1);
    if (has(f, 'stork') ) R(beak, hx + 2, hy, bl, 1);
  } else if (s.tpl === 'walker') {
    const deer = has(f, 'deer'), cow = has(f, 'cow'), dog = has(f, 'dog'), fox = has(f, 'fox'), mon = has(f, 'monkey');
    const rab = has(f, 'rabbit'), pan = has(f, 'panda'), cat = has(f, 'cat');
    const ll = deer ? 7 : rab ? 2 : pan || cow ? 4 : mon ? 4 : fox ? 5 : 4;
    const bl = deer ? 12 : cow ? 13 : rab ? 8 : mon ? 8 : pan ? 11 : cat ? 9 : fox ? 11 : 11;
    const bh = deer ? 5 : cow ? 7 : rab ? 6 : mon ? 6 : pan ? 7 : cat ? 4 : fox ? 4 : 6;
    const hop = rab ? -Math.abs(Math.round(Math.sin(p.t * 5) * (p.moving ? 3 : 0))) : 0;
    const sw = p.moving ? Math.sin(p.t * 7) : 0;
    const bodyTop = -ll - bh + hop, bx0 = -Math.floor(bl / 2);
    const legC = pan ? c2 : sh(c0, -0.35);
    // 脚
    const legs: [number, number][] = [[bx0 + 1, 1], [bx0 + 3, -1], [bx0 + bl - 4, -1], [bx0 + bl - 2, 1]];
    legs.forEach(([lx, sgn], i) => {
      const off = Math.round(sw * sgn * 1.5);
      R(i > 0 && i < 3 ? sh(legC, -0.15) : legC, lx + off, -ll + hop, 1, ll - hop);
      if (deer || cow) R('#2a2018', lx + off, -1, 1, 1);
    });
    // 体
    for (let y = 0; y < bh; y++) {
      const inset = y === 0 || y === bh - 1 ? 1 : 0;
      R(y > bh - 3 ? c1 : y < 2 && (cow || dog) ? sh(c0, 0.08) : c0, bx0 + inset, bodyTop + y, bl - inset * 2, 1);
    }
    if (pan) { R(c2, bx0 + 2, bodyTop, 3, bh - 2); R(c2, bx0 + bl - 4, bodyTop + 1, 3, bh - 1); }
    if (has(f, 'redcow')) { for (let k = 0; k < 4; k++) R(sh(c0, -0.2), bx0 + 2 + k * 3, bodyTop + 1, 2, 1); }
    if (has(f, 'spots')) { const sp = cow ? [[2, 1, 3, 2], [7, 3, 3, 2], [10, 0, 2, 2]] : [[2, 1, 1, 1], [5, 0, 1, 1], [8, 2, 1, 1], [10, 1, 1, 1], [4, 3, 1, 1]]; for (const [a, b, w, h] of sp) R(c1, bx0 + a, bodyTop + b, w, h); }
    if (cat) { for (let k = 0; k < 3; k++) R(c2, bx0 + 2 + k * 2, bodyTop, 1, 3); }
    if (dog) R(c2, bx0 + 2, bodyTop, 5, 2);
    if (fox && !has(f, 'scarf')) R(c2, bx0 + bl - 3, bodyTop, 2, bh);
    // 頭と首
    const nod = has(f, 'nod') ? Math.round(Math.sin(p.t * 4.5) * 2) : p.act > 0 ? Math.round(p.act * 2) : 0;
    const nx = bx0 + bl - 1, hdx = nx + (deer ? 2 : 1), hdy = deer ? bodyTop - 4 : mon ? bodyTop - 1 : rab ? bodyTop - 3 : bodyTop - 1 + nod;
    if (deer) { for (let k = 0; k < 4; k++) R(c0, nx + Math.floor(k / 2), bodyTop - k, 3, 1); }
    const hw = deer ? 4 : cow ? 5 : pan ? 5 : rab ? 4 : fox ? 5 : 4, hh = deer ? 3 : cow ? 5 : pan ? 5 : rab ? 4 : 4;
    R(c0, hdx, hdy, hw, hh);
    if (fox || deer || dog) R(c1, hdx + hw - 2, hdy + hh - 2, 2, 2);
    if (dog) R(c1, hdx + 2, hdy + 2, 3, 2);
    if (cow) R(c1, hdx + 3, hdy + 3, 3, 2);
    if (pan) { R(c2, hdx + 2, hdy + 1, 2, 2); R(c2, hdx + 1, hdy - 1, 2, 2); R(c2, hdx + 4, hdy - 1, 1, 2); }
    if (mon) { R(c2, hdx + 1, hdy + 1, 3, 3); R(c1, hdx, hdy - 1, 4, 1); }
    // 目・鼻
    if (!pan) R(c3, hdx + hw - 2, hdy + 1, 1, 1);
    else R('#ffffff', hdx + 2, hdy + 1, 1, 1);
    if (fox || cat || dog) R(c3, hdx + hw, hdy + 2, 1, 1);
    // 耳・角・尻尾
    if (deer) {
      if (has(f, 'antlers')) { R('#e6d8b8', hdx, hdy - 5, 1, 5); R('#e6d8b8', hdx + 2, hdy - 4, 1, 4); R('#e6d8b8', hdx - 1, hdy - 4, 1, 1); R('#e6d8b8', hdx + 3, hdy - 5, 1, 1); R('#e6d8b8', hdx + 1, hdy - 6, 1, 1); }
      R(c0, hdx - 1, hdy - 1, 2, 1);
      R(c1, bx0 - 1, bodyTop + 1, 1, 2);
    } else if (cow) {
      R('#f4e4b8', hdx, hdy - 2, 1, 2); R('#f4e4b8', hdx + 4, hdy - 2, 1, 2); R(c3, hdx + 2, hdy + 4, 2, 1);
      R(c0, hdx - 1, hdy, 1, 2); R(c0, bx0 - 2, bodyTop + 1, 1, 4); R(c2, bx0 - 2, bodyTop + 4, 1, 1);
    } else if (rab) {
      R(c0, hdx, hdy - 5, 1, 5); R(c0, hdx + 2, hdy - 5, 1, 5); R(c3, hdx, hdy - 4, 1, 3); R(c1, bx0 - 1, bodyTop + 2, 2, 2);
    } else if (fox) {
      R(c2, hdx, hdy - 2, 1, 2); R(c2, hdx + 3, hdy - 2, 1, 2);
      D(c0, bx0 - 4, bodyTop + 2, 4, 2.4); R(c1, bx0 - 8, bodyTop + 2, 2, 2);
      if (has(f, 'scarf')) R('#d8362a', nx - 1, bodyTop, 2, 3);
    } else if (dog) {
      R(c0, hdx, hdy - 2, 2, 2); R(c0, hdx + 2, hdy - 2, 2, 2);
      D(c1, bx0 - 1, bodyTop - 1, 2, 2); R(c0, bx0, bodyTop - 2, 2, 1);
    } else if (mon) {
      R(sh(c0, -0.15), bx0 + 5, bodyTop + 1, 3, 3);
      for (let k = 0; k < 6; k++) R(c0, bx0 - 1 - k, bodyTop - Math.floor(k * 0.6) + 1, 1, 1);
    } else if (pan) {
      R('#1c1c1c', bx0 - 1, bodyTop + 1, 2, 2);
    } else if (cat) {
      R(c0, hdx, hdy - 1, 1, 1); R(c0, hdx + 3, hdy - 1, 1, 1);
      const tx = bx0 - 1;
      R(c0, tx, bodyTop, 1, 4); R(c0, tx - 1, bodyTop - 1, 1, 2); R(c0, tx - 2, bodyTop - 3, 1, 2); R(c1, tx - 2, bodyTop - 4, 1, 1);
    }
  } else if (s.tpl === 'shade') {
    // カッパの影: 皿・くちばし・甲羅 + ぼんやり光る目
    g.globalAlpha = 0.9;
    D(c1, 0, -9, 10, 14);
    g.globalAlpha = 0.85;
    D(c0, 0, -6, 4, 6); D(c0, 0, -14, 3.4, 3);
    R(c2, -2, -17, 5, 1); R(sh(c1, 0.2), -1, -17, 3, 1);
    R(c0, 3, -13, 3, 1); R(c0, 3, -12, 2, 1);
    R(c0, -3, -2, 2, 4); R(c0, 2, -2, 2, 4); R(c0, 4, -8, 2, 1); R(c0, -6, -7, 3, 1);
    R(sh(c0, -0.35), -4, -9, 4, 4);
    g.globalAlpha = 1;
    const blink = Math.sin(p.t * 1.7) > 0.93 ? 0 : 1;
    if (blink) { R(c3, 0, -14, 1, 1); R(c3, 2, -14, 1, 1); }
  }
  g.restore();
}

/* ═════════════════ ご当地の植物・花 ═════════════════ */

export function plantBox(s: PlantSpec): { w: number; h: number } {
  switch (s.tpl) {
    case 'spike': return { w: 22, h: 24 };
    case 'bloom': return { w: 22, h: 22 };
    case 'cluster': return { w: 26, h: 20 };
    case 'tree': return { w: 30, h: 36 };
    case 'field': return { w: 40, h: 16 };
  }
}

function flower(g: Ctx, col: Col, s: PlantSpec, x: number, y: number, t: number, i: number) {
  const [c0, c1] = s.c;
  const f = s.f;
  const R = (c: string, dx: number, dy: number, w = 1, h = 1) => rect(g, col, c, x + dx, y + dy, w, h);
  const yellow = '#f6d630';
  if (has(f, 'bell')) { R(c0, -2, -3, 5, 4); R(c1, -2, -3, 1, 4); R(sh(c0, -0.25), 2, -3, 1, 4); R(c0, -3, 1, 7, 1); R(sh(c0, -0.35), -3, 1, 1, 1); R(c1, -1, -4, 3, 1); return; }
  if (has(f, 'lily')) {
    for (let a = 0; a < 6; a++) { const ang = (a / 6) * Math.PI * 2 + 0.3; for (let k = 1; k <= 5; k++) R(k > 3 ? c1 : c0, Math.round(Math.cos(ang) * k), Math.round(Math.sin(ang) * k * 0.7), 1); }
    R('#d86a8a', -1, 0, 1, 1); R('#d86a8a', 1, -1, 1, 1); R('#e89a2a', 0, 0, 1, 1); return;
  }
  if (has(f, 'rose')) { disc(g, col, sh(c0, -0.15), x, y, 4, 3.4); disc(g, col, c0, x, y, 3, 2.6); disc(g, col, c1, x - 1, y - 1, 1.6, 1.4); R(sh(c0, -0.4), -1, 0, 3, 1); R(sh(c0, -0.35), 0, -1, 1, 3); return; }
  if (has(f, 'tulip')) { R(c0, -2, -3, 5, 5); R(c0, -3, -2, 1, 3); R(c0, 3, -2, 1, 3); R(c1, -2, -3, 1, 4); R(sh(c0, -0.3), 2, -2, 1, 4); R(sh(c0, 0.2), -1, -4, 1, 1); R(sh(c0, 0.2), 1, -4, 1, 1); return; }
  if (has(f, 'iris')) { R(c0, -1, -5, 3, 4); R(c1, -1, -5, 1, 3); R(c0, -4, -3, 3, 3); R(c0, 2, -3, 3, 3); R(sh(c0, -0.2), -3, 0, 2, 3); R(sh(c0, -0.2), 2, 0, 2, 3); R('#f4e88a', 0, -2, 1, 3); return; }
  if (has(f, 'hibiscus')) {
    for (let a = 0; a < 5; a++) { const ang = (a / 5) * Math.PI * 2 - 1.2; disc(g, col, a % 2 ? c0 : sh(c0, -0.1), x + Math.cos(ang) * 3, y + Math.sin(ang) * 2.8, 2.4, 2.2); }
    disc(g, col, sh(c0, -0.45), x, y, 1.4, 1.2); R('#f6d630', 0, -3, 1, 3); R('#fff2a0', 1, -4, 1, 1); R('#d8362a', 1, -5, 1, 1); R(c1, -3, -2, 1, 1); return;
  }
  if (has(f, 'peony')) { disc(g, col, sh(c0, -0.2), x, y, 5, 4); disc(g, col, c0, x - 1, y - 1, 4, 3.2); disc(g, col, c1, x - 1, y - 1, 2, 1.6); for (let k = 0; k < 5; k++) R(sh(c0, -0.3), -3 + k * 1.4, -1 + (k % 2) * 2, 1, 1); R(yellow, 0, 0, 1, 1); return; }
  if (has(f, 'trumpet')) { for (let a = 0; a < 6; a++) { const ang = (a / 6) * Math.PI * 2; R(c0, Math.round(Math.cos(ang) * 3), Math.round(Math.sin(ang) * 2.6), 2, 2); } R(c1, -1, -1, 3, 2); R(sh(c1, -0.25), -1, 1, 3, 1); return; }
  if (has(f, 'daisy')) { for (let a = 0; a < 10; a++) { const ang = (a / 10) * Math.PI * 2; R(c0, Math.round(Math.cos(ang) * 3.2), Math.round(Math.sin(ang) * 3.2), 1); R(c0, Math.round(Math.cos(ang) * 2.2), Math.round(Math.sin(ang) * 2.2), 1); } R(c1, -1, -1, 3, 3); R(sh(c1, -0.2), 0, 0, 1, 1); return; }
  if (has(f, 'spider')) { for (let a = 0; a < 8; a++) { const ang = (a / 8) * Math.PI * 2 - 1; for (let k = 1; k <= 5; k++) R(c0, Math.round(Math.cos(ang) * k), Math.round(Math.sin(ang) * k * 0.8 - (k > 3 ? 1 : 0)), 1); } R('#e8c850', -1, -2, 1, 1); R('#e8c850', 2, -1, 1, 1); return; }
  if (has(f, 'thistle')) { for (let a = 0; a < 9; a++) { const ang = (a / 9) * Math.PI * 2; line(g, col, a % 2 ? c0 : c1, x, y, x + Math.cos(ang) * 4, y + Math.sin(ang) * 3.5); } R(sh(c0, -0.2), -1, -1, 3, 3); return; }
  if (has(f, 'bud')) { R('#b8d070', -2, -2, 4, 6); R('#d8e8a0', -1, -3, 2, 3); R('#8aa850', -2, 0, 4, 1); R('#8aa850', -2, 2, 4, 1); R(c1, 0, -4, 1, 1); return; }
  if (has(f, 'pea')) { for (let a = 0; a < 6; a++) { const ang = (a / 6) * Math.PI * 2; R(a % 2 ? c0 : c1, Math.round(Math.cos(ang) * 2.4), Math.round(Math.sin(ang) * 2.4), 2, 2); } R(c0, -1, -1, 2, 2); return; }
  // 標準: 5〜6枚の花びら
  const n = 6;
  for (let a = 0; a < n; a++) { const ang = (a / n) * Math.PI * 2 + i; R(a % 2 ? c0 : c1, Math.round(Math.cos(ang) * 2.6), Math.round(Math.sin(ang) * 2.6), 2, 2); }
  R(yellow, 0, 0, 2, 2); R('#e8a82a', 1, 1, 1, 1);
}

export function drawPlant(g: Ctx, col: Col, s: PlantSpec, cx: number, base: number, t: number, bloom: boolean, wind = 0) {
  const [c0, c1, c2] = s.c;
  const f = s.f;
  const R = (c: string, x: number, y: number, w = 1, h = 1) => rect(g, col, c, cx + x, base + y, w, h);
  const D = (c: string, x: number, y: number, rx: number, ry = rx) => disc(g, col, c, cx + x, base + y, rx, ry);
  const sway = (i: number, k = 1) => Math.round(Math.sin(t * 1.5 + i * 1.7) * 0.6 * k + wind * 0.25 * k);
  const leafG = sh(c2, 0.05), leafD = sh(c2, -0.3), leafL = sh(c2, 0.3);

  if (s.tpl === 'spike') {
    const stems = 5, arch = has(f, 'arch');
    for (let i = 0; i < stems; i++) {
      const x0 = -8 + i * 4, h = 16 + ((i * 7) % 5) - (arch ? 6 : 0);
      const sw = sway(i, 1.2);
      for (let k = 0; k < h; k++) {
        const q = k / h, lean = arch ? Math.round(Math.sin(q * 1.6) * (i - 2) * 2.2) : Math.round(q * q * sw);
        R(k % 3 === 0 ? leafL : leafG, x0 + lean, -k - 1, 1, 1);
        if (bloom && k > h * (arch ? 0.35 : 0.62)) { R(k % 2 ? c0 : c1, x0 + lean - 1, -k - 1, 1, 1); R(k % 2 ? c1 : c0, x0 + lean + 1, -k - 1, 1, 1); if (k % 3 === 0) R(c0, x0 + lean, -k - 2, 1, 1); }
      }
    }
    for (let i = -9; i <= 9; i += 3) { R(leafD, i, -1 - Math.abs(i % 4), 1, 3); R(leafG, i + 1, -3, 1, 2); }
  } else if (s.tpl === 'bloom') {
    const hib = has(f, 'hibiscus'), bud = has(f, 'bud');
    const n = hib ? 2 : 3;
    for (let i = 0; i < n; i++) {
      const x0 = hib ? -5 + i * 10 : -7 + i * 7, h = (hib ? 12 : 12) + ((i * 5) % 6);
      const sw = sway(i, 1.4);
      for (let k = 0; k < h; k++) R(k % 4 === 0 ? leafL : leafG, x0 + Math.round((k / h) ** 2 * sw), -k - 1, 1, 1);
      // 葉
      R(leafD, x0 - 3, -4, 3, 1); R(leafG, x0 - 4, -5, 2, 1); R(leafD, x0 + 1, -6, 3, 1); R(leafG, x0 + 3, -7, 2, 1);
      if (has(f, 'lily') || hib) { R(leafG, x0 - 4, -8, 4, 1); R(leafL, x0 - 3, -9, 2, 1); }
      const fx = cx + x0 + Math.round(sw), fy = base - h - 3;
      if (bloom) flower(g, col, s, fx, fy, t, i); else { R(leafL, x0 + Math.round(sw) - 1, -h - 3, 3, 3); R(leafD, x0 + Math.round(sw), -h - 2, 1, 1); }
    }
    if (bud && bloom) { R(leafD, -9, -1, 4, 1); R(leafD, 6, -2, 4, 1); }
    for (let i = -10; i <= 10; i += 4) R(leafD, i, -1, 2, 1);
  } else if (s.tpl === 'cluster') {
    const rx = 11, ry = 8;
    D(leafD, 0, -ry + 1, rx, ry);
    D(leafG, -1, -ry, rx - 1, ry - 1);
    D(leafL, -3, -ry - 2, rx - 5, ry - 4);
    for (let k = 0; k < 40; k++) {
      const a = hash(k * 2.7 + 1) * Math.PI * 2, r = Math.sqrt(hash(k * 5.3 + 2));
      const x = Math.round(Math.cos(a) * r * (rx - 1)), y = -ry + Math.round(Math.sin(a) * r * (ry - 1));
      if (bloom) R(k % 3 === 0 ? c1 : c0, x, y, 2, 2);
      else if (k % 4 === 0) R(leafL, x, y, 1, 1);
    }
    if (bloom) for (let k = 0; k < 8; k++) R(sh(c0, -0.3), -8 + k * 2, -2 - (k % 3), 1, 1);
    R('#5a3e26', -1, -2, 3, 3);
  } else if (s.tpl === 'tree') {
    const fruit = has(f, 'fruit'), weep = has(f, 'weep'), olive = has(f, 'olive');
    const sw = sway(0, 1);
    for (let y = 0; y < 15; y++) R(y % 4 === 0 ? '#6a4a30' : '#563a24', -1 + Math.round(Math.sin(y * 0.25) * 0.8), -y - 1, 3, 1);
    R('#7a5a3a', -1, -15, 1, 14); R('#3a281a', 1, -15, 1, 14);
    R('#563a24', -4, -2, 3, 2); R('#563a24', 2, -2, 3, 2);
    // 枝
    line(g, col, '#563a24', cx, base - 12, cx - 7, base - 18, 1); line(g, col, '#563a24', cx, base - 12, cx + 7, base - 18, 1);
    const blossomOn = bloom && (has(f, 'blossom') || !fruit);
    const mainC = olive ? c1 : blossomOn ? c0 : leafG;
    const hiC = olive ? sh(c1, 0.25) : blossomOn ? c1 : leafL;
    const loC = olive ? c2 : blossomOn ? sh(c0, -0.22) : leafD;
    const blobs: [number, number, number, number][] = [[-8, -20, 8, 6], [8, -20, 8, 6], [0, -27, 10, 7], [-3, -22, 9, 6], [6, -25, 7, 5]];
    for (const [bx, by, rx, ry] of blobs) D(loC, bx + sw, by + 1, rx, ry);
    for (const [bx, by, rx, ry] of blobs) D(mainC, bx + sw, by, rx - 1, ry - 1);
    D(hiC, -4 + sw, -28, 5, 3.4); D(hiC, 5 + sw, -24, 3, 2.4);
    // 花・葉の点描
    for (let k = 0; k < 46; k++) {
      const a = hash(k * 3.1 + 7) * Math.PI * 2, r = Math.sqrt(hash(k * 4.7 + 3));
      const x = Math.round(Math.cos(a) * r * 14), y = -24 + Math.round(Math.sin(a) * r * 8);
      if (blossomOn) R(k % 3 === 0 ? c1 : k % 3 === 1 ? c0 : sh(c1, -0.1), x + sw, y, 1, 1);
      else R(k % 2 ? leafL : leafD, x + sw, y, 1, 1);
    }
    if (fruit && bloom) {
      const dots: [number, number][] = [[-9, -19], [-4, -17], [3, -18], [9, -20], [-1, -23], [6, -25], [-7, -25], [11, -24], [0, -16]];
      for (const [x, y] of dots) { R(c0, x + sw, y, 2, 2); R(c1, x + sw, y, 1, 1); R(sh(c0, -0.3), x + sw + 1, y + 1, 1, 1); }
      if (has(f, 'grape')) for (const x of [-8, -2, 5, 10]) for (let k = 0; k < 5; k++) R(c0, x + sw + (k % 2), -16 + k, 1, 1);
    }
    if (weep) for (let k = -12; k <= 12; k += 3) for (let y = 0; y < 8 + (k % 4); y++) R(y % 3 === 0 ? c1 : c0, k + sw, -17 + y, 1, 1);
  } else if (s.tpl === 'field') {
    const tea = has(f, 'tea'), rape = has(f, 'rape'), soba = has(f, 'soba');
    for (let r = 0; r < 4; r++) {
      const y = -3 - r * 3, n = 6 - Math.floor(r * 0.3), sz = 6 - r;
      const x0 = -19 + r * 2;
      R(sh('#6a4a30', r * 0.05), -19, y + 1, 40, 1);
      for (let i = 0; i < n; i++) {
        const x = x0 + i * Math.floor(36 / n) + (r % 2) * 2;
        if (tea) {
          D(sh(c2, -0.1), x + 3, y, sz / 2 + 2, sz / 2); D(c0, x + 3, y - 1, sz / 2 + 1, sz / 2 - 0.5); R(c1, x + 2 - Math.floor(sz / 3), y - 2, Math.max(1, sz / 2 - 1), 1);
        } else {
          const sw = sway(i + r, 0.6);
          for (let k = 0; k < sz; k++) R(k % 2 ? leafG : leafL, x + 3, y - k, 1, 1);
          if (bloom) { R(c0, x + 2 + sw, y - sz, 3, 2); R(c1, x + 3 + sw, y - sz - 1, 1, 1); if (rape || soba) { R(c0, x + 1, y - sz + 2, 1, 1); R(c0, x + 5, y - sz + 2, 1, 1); } }
        }
      }
    }
    if (tea && bloom) for (let k = 0; k < 6; k++) R('#ffffff', -15 + k * 6, -8 - (k % 3) * 3, 1, 1);
  }
}

/** 図鑑アイコン用: 識別しやすい側へ寄せて描く */
export function plantNeedsPotBase(s: PlantSpec) { return s.spot === 'pot'; }
