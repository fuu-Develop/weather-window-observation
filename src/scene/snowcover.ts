/**
 * 積雪レイヤー (屋外)。降っている「粒」ではなく、地面・塀・枝・窓枠のすみに「積もった雪」を 1 ドット単位で描く。
 *  - 厚み depth (0..1) は vis.snowDepth: ~0.36 未満=うっすら / ~0.7 未満=ふつう / それ以上=たっぷり
 *  - 色は昼=白〜淡い青、夜=月明かりの青白。環境光 (Tinter) と夜の深さから決める
 *  - 1x のドット絵を作って Scale2x のみ (拡大・ぼかしなし)
 */
import { FrameCtx, BW, PANES } from './core';
import { hash, hash2, hex, clamp } from '../util';
import { scale2x } from '../gfx/hires';

export type RGB = [number, number, number];
export interface SnowPal { hi: RGB; mid: RGB; lo: RGB; sh: RGB; sp: RGB }

const WALL_TOP = 140, LAWN_TOP = 154;
const GROUND_H = 192;

export const snowTier = (depth: number) => (depth < 0.36 ? 1 : depth < 0.7 ? 2 : 3);
export const snowQ = (depth: number) => Math.round(clamp(depth, 0, 1) * 14);

const DAY = { hi: '#fbfdff', mid: '#e6eefa', lo: '#bfd0ea', sh: '#93a9d2', sp: '#ffffff' };
const NIGHT = { hi: '#d4e2ff', mid: '#9db3e6', lo: '#6479bc', sh: '#41539a', sp: '#f2f7ff' };

/** 環境光を掛け、夜は月明かりの青白へ寄せたパレット */
export function snowPalette(f: FrameCtx): SnowPal {
  const m = f.ot.m, n = clamp(f.sky.night, 0, 1);
  const mk = (d: string, nt: string): RGB => {
    const a = hex(d), b = hex(nt);
    const day = [a[0] * m[0], a[1] * m[1], a[2] * m[2]];
    const k = n * 0.78;
    return [0, 1, 2].map((i) => Math.round(clamp(day[i] + (b[i] - day[i]) * k, 0, 255))) as RGB;
  };
  return { hi: mk(DAY.hi, NIGHT.hi), mid: mk(DAY.mid, NIGHT.mid), lo: mk(DAY.lo, NIGHT.lo), sh: mk(DAY.sh, NIGHT.sh), sp: mk(DAY.sp, NIGHT.sp) };
}
export const snowKey = (f: FrameCtx, depth: number) => `${f.ot.key}|${Math.round(f.sky.night * 10)}|${snowQ(depth)}`;

/** 1x のドット面 (RGBA) */
class Dots {
  d: Uint8ClampedArray<ArrayBuffer>;
  constructor(public w: number, public h: number) { this.d = new Uint8ClampedArray(w * h * 4); }
  set(x: number, y: number, c: RGB) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    this.d[i] = c[0]; this.d[i + 1] = c[1]; this.d[i + 2] = c[2]; this.d[i + 3] = 255;
  }
  a(x: number, y: number) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.d[(y * this.w + x) * 4 + 3]; }
  toCanvas() {
    const cv = document.createElement('canvas');
    cv.width = this.w; cv.height = this.h;
    cv.getContext('2d')!.putImageData(new ImageData(this.d, this.w, this.h), 0, 0);
    return cv;
  }
}

function vnoise(x: number, y: number, seed: number) {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(x0, y0, seed), b = hash2(x0 + 1, y0, seed), c = hash2(x0, y0 + 1, seed), d = hash2(x0 + 1, y0 + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** 飛び石 (garden.ts の bakeGarden と同じ位置) */
const STONES: [number, number, number, number][] = [[168, 160, 7, 2], [164, 165, 9, 3], [159, 172, 12, 3], [152, 180, 15, 4], [143, 188, 19, 5]];

/** 塀の笠木・芝生・飛び石の積雪 (384×192 の 1x。呼び出し側が Scale2x して貼る) */
export function bakeGroundSnow(f: FrameCtx, depth: number): HTMLCanvasElement {
  const P = snowPalette(f);
  const D = new Dots(BW, GROUND_H);
  const night = f.sky.night > 0.35;

  // ── 塀の笠木: 上に厚く積もる。うっすら=ところどころ地が見える / たっぷり=丸くふくらんで手前にせり出す ──
  const capMax = 1.2 + depth * 5.6;
  const colTop: number[] = [];
  for (let x = 0; x < BW; x++) {
    const lump = vnoise(x / 6.5, 0.5, 3) * 0.7 + vnoise(x / 2.2, 1.5, 4) * 0.3;
    let t = Math.round(capMax * (0.62 + 0.55 * lump));
    if (depth < 0.3 && vnoise(x / 9, 2, 5) > 0.66) t = 0;   // うっすら: 笠木の地肌が少し見える
    colTop.push(clamp(t, 0, 7));
  }
  for (let x = 0; x < BW; x++) {
    const t = colTop[x];
    if (!t) continue;
    const y1 = WALL_TOP + 1;                    // 笠木の上面の一段下まで覆う
    for (let k = 0; k < t; k++) {
      const y = y1 - k;
      D.set(x, y, k === t - 1 ? (night ? P.hi : P.sp) : k === 0 ? P.mid : P.hi);
    }
    D.set(x, y1, P.mid);
    // 笠木の前面にせり出す縁: 下に向かって青い影
    if (depth > 0.28) {
      const lip = depth > 0.62 ? (hash2(x, 0, 8) > 0.35 ? 2 : 1) : (hash2(x, 0, 8) > 0.55 ? 1 : 0);
      for (let k = 0; k < lip; k++) D.set(x, y1 + 1 + k, k === 0 ? P.lo : P.sh);
    }
    if (depth > 0.78 && hash2(x, 1, 9) > 0.93) D.set(x, y1 + 3, P.lo);
  }
  if (depth > 0.5) for (let x = 6; x < BW; x += 23 + (x % 5)) if (colTop[x] > 1) D.set(x, WALL_TOP - colTop[x] + 2, P.lo);

  // ── 芝生: かたまりで積もる (点描の砂嵐にしない)。面の上縁は明るく、下縁は青い影 ──
  const H = 190 - LAWN_TOP;
  const cov: boolean[] = new Array(BW * H).fill(false);
  const lawnNoise = (x: number, y: number) => vnoise(x / 11, y / 5.5, 11) * 0.58 + vnoise(x / 4.3, y / 2.6, 12) * 0.32 + hash2(x, y, 13) * 0.1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < BW; x++) {
      let thr = 0.18 + depth * 1.0;
      if (y < 3) thr += 0.3;                // 塀ぎわにたまる
      if (y > H - 4) thr += 0.25;           // 手前の縁もふくらむ
      cov[y * BW + x] = lawnNoise(x, y) < thr;
    }
  }
  const C = (x: number, y: number) => (x < 0 || x >= BW || y < 0 || y >= H ? true : cov[y * BW + x]);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < BW; x++) {
      if (!cov[y * BW + x]) continue;
      const h = vnoise(x / 6, y / 2.6, 7);
      let c = P.mid;
      if (!C(x, y - 1) || h > 0.72) c = P.hi;
      else if (!C(x, y + 1) || h < 0.13) c = P.lo;
      if (depth > 0.5 && c === P.mid && y % 6 === 2 && vnoise(x / 13, y, 9) > 0.7) c = P.lo;   // 風でできた横すじ
      if (c !== P.lo && hash2(x, y, 14) > 0.994) c = P.sp;                                       // きらっと光る粒
      D.set(x, LAWN_TOP + y, c);
    }
  }
  // 雪から顔を出す草の穂 (薄いときだけ)
  if (depth < 0.7) {
    const g0: RGB = [116, 130, 74].map((v, i) => Math.round(v * f.ot.m[i])) as RGB;
    const g1: RGB = [92, 108, 62].map((v, i) => Math.round(v * f.ot.m[i])) as RGB;
    const n = Math.round(34 * (1 - depth));
    for (let i = 0; i < n; i++) {
      const x = Math.floor(hash(i * 3.7) * BW), y = Math.floor(hash(i * 5.3) * (H - 6)) + 2;
      if (!cov[y * BW + x]) continue;
      D.set(x, LAWN_TOP + y, i % 2 ? g1 : g0); D.set(x, LAWN_TOP + y - 1, g0);
      if (i % 3 === 0) D.set(x + 1, LAWN_TOP + y - 2, g1);
    }
  }

  // ── 飛び石: 上面に丸く積もる。うっすら=縁の石が見える / たっぷり=まんじゅう形の雪のこぶ ──
  const fcap = depth < 0.3 ? 0.55 : depth < 0.62 ? 0.84 : 1.14;
  for (const [sx, sy, rx, ry] of STONES) {
    const cx = sx - (fcap < 1 ? 1 : 0), cy = sy - 1;
    const erx = Math.max(2, Math.round(rx * fcap)), ery = Math.max(1, Math.round(ry * fcap + (fcap > 1 ? 0.5 : 0)));
    for (let yy = -ery - 1; yy <= ery + 1; yy++) {
      for (let xx = -erx - 1; xx <= erx + 1; xx++) {
        const dx = xx / (erx + 0.4), dy = yy / (ery + 0.4);
        const e = dx * dx + dy * dy;
        if (e > 1) continue;
        let c = P.mid;
        if (dy < -0.3 || (dx < -0.4 && dy < 0.2)) c = P.hi;
        else if (dy > 0.45) c = P.lo;
        if (e > 0.7 && dy > 0.15) c = P.sh;
        else if (e > 0.7 && dy < -0.2) c = P.sp;
        if (hash2(sx + xx, sy + yy, 15) > 0.992) c = P.sp;
        D.set(Math.round(cx) + xx, Math.round(cy) + yy, c);
      }
    }
    if (fcap > 1) for (let xx = -erx + 1; xx <= erx - 1; xx++) D.set(Math.round(cx) + xx, Math.round(cy) + ery + 1, P.sh);
  }
  return D.toCanvas();
}

/** 木・植え込みの積雪レイヤー。src は元の絵 (不透明部分が葉や枝)。dst に雪だけを描く */
export function capLayer(src: HTMLCanvasElement, dst: HTMLCanvasElement, P: SnowPal, depth: number, kind: 'tree' | 'bush') {
  const w = src.width, h = src.height;
  const sd = src.getContext('2d')!.getImageData(0, 0, w, h).data;
  const A = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : sd[(y * w + x) * 4 + 3] > 128 ? 1 : 0);
  const D = new Dots(w, h);

  if (kind === 'bush') {
    // 植え込み: 上面にこんもり。列ごとに一番上の位置から厚さ t のこぶをのせる
    const top: number[] = [];
    for (let x = 0; x < w; x++) { let y = 0; while (y < h && !A(x, y)) y++; top.push(y < h ? y : -1); }
    for (let x = 0; x < w; x++) {
      const y0 = top[x];
      if (y0 < 0) continue;
      const lump = vnoise(x / 5, 2, 21) * 0.7 + vnoise(x / 2, 3, 22) * 0.3;
      let t = Math.round((0.6 + depth * 4.8) * (0.55 + 0.6 * lump));
      if (depth < 0.3 && lump < 0.45) t = 0;
      if (t <= 0) continue;
      for (let k = -1; k < t; k++) {
        const c = k <= 0 ? P.hi : k === t - 1 ? (t > 1 ? P.lo : P.mid) : P.mid;
        D.set(x, y0 + k, c);
      }
      if (t >= 3 && hash2(x, 0, 23) > 0.5) D.set(x, y0 + t, P.lo);      // 下縁のでこぼこ
    }
    // 葉の上にぽつぽつ降り積もった雪
    const n = Math.round(depth * 70);
    for (let i = 0; i < n; i++) {
      const x = Math.floor(hash(i * 2.9 + 1) * w), y = Math.floor(hash(i * 4.1 + 2) * h);
      if (A(x, y) && !A(x, y - 1) && !D.a(x, y)) { D.set(x, y, P.hi); if (depth > 0.5) D.set(x + 1, y, P.mid); }
    }
  } else {
    // 木: 枝の上面に細く積もる。太い枝・水平に近い枝ほど厚く
    const T: number[] = new Array(w * h).fill(0);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!A(x, y) || A(x, y - 1)) continue;
        const r = hash2(x, y, 31);
        let t: number;
        if (depth < 0.36) t = r > 0.42 ? 1 : 0;
        else if (depth < 0.7) t = r > 0.2 ? 1 + (r > 0.55 ? 1 : 0) : 0;
        else t = 2 + (r > 0.35 ? 1 : 0) + (r > 0.82 ? 1 : 0);
        T[y * w + x] = t;
      }
    }
    // となりあう雪のかたまりをなめらかに丸める
    if (depth > 0.36) {
      for (let y = 0; y < h; y++) {
        for (let x = 1; x < w - 1; x++) {
          if (!(A(x, y) && !A(x, y - 1))) continue;
          const i = y * w + x;
          const nb = Math.max(T[i - 1], T[i + 1]) - 1;
          if (nb > T[i]) T[i] = nb;
        }
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const t = T[y * w + x];
        if (!t) continue;
        for (let k = 0; k < t; k++) D.set(x, y - k, k === t - 1 ? P.hi : P.mid);
        D.set(x, y, t >= 2 ? P.mid : P.hi);
        if (t >= 3 && A(x, y + 1) && A(x, y + 2)) D.set(x, y + 1, P.lo);   // 太い枝の上の雪の下縁
      }
    }
    // 幹・太い枝の水平な部分と分かれ目にのった雪
    if (depth > 0.55) {
      for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
        if (A(x, y) && !A(x, y - 1) && A(x - 2, y) && A(x + 2, y) && hash2(x, y, 33) > 0.5) {
          D.set(x, y - 1, P.hi); D.set(x - 1, y - 1, P.hi); D.set(x + 1, y - 1, P.mid);
        }
      }
    }
  }
  const out = D.toCanvas();
  const dg = dst.getContext('2d')!;
  dg.clearRect(0, 0, w, h);
  dg.drawImage(out, 0, 0);
}

/** 窓ガラスのすぐ外 (窓枠の外側のすみ・下辺) に積もる雪。枠の上に重ねて描く */
let sillKeyS = '';
let sillHi: HTMLCanvasElement | null = null;
export function drawSillSnow(f: FrameCtx) {
  const sc = f.vis.snowCover, depth = f.vis.snowDepth;
  if (sc < 0.03 || depth < 0.02) return;
  const key = snowKey(f, depth);
  if (!sillHi || sillKeyS !== key) {
    const P = snowPalette(f);
    const D = new Dots(BW, 200);
    const night = f.sky.night > 0.35;
    PANES.forEach((p, pi) => {
      const k = p.y1 > 150 ? 1 : 0.55;
      const base = 1 + depth * 3.2 * k;                       // 下辺に沿ってたまる厚さ
      const corner = (2.2 + depth * 6.5) * k;                 // 左右のすみにはさらに吹きだまる
      const reach = 10 + depth * 12;                           // すみの吹きだまりの広がり
      for (let x = p.x0; x < p.x1; x++) {
        const d = Math.min(x - p.x0, p.x1 - 1 - x);
        const cx = d < reach ? Math.pow(1 - d / reach, 1.6) * corner : 0;
        const wob = (vnoise((x + pi * 31) / 4.5, 1, 41) - 0.5) * 1.6;
        let t = Math.round(base + cx + wob * Math.min(1, depth * 2));
        if (depth < 0.3 && d > reach && vnoise((x + pi * 17) / 8, 2, 42) > 0.6) t = 0;   // うっすら: すみにだけ
        t = clamp(t, 0, 14);
        for (let j = 0; j < t; j++) {
          let c = P.mid;
          if (j === t - 1) c = night ? P.sp : P.hi;
          else if (j >= t - 2) c = P.hi;
          if (j === 0) c = P.lo;                               // 枠に接するところは青い影
          D.set(x, p.y1 - 1 - j, c);
        }
      }
      // 上のすみ: 小さなふきだまり (たっぷりのとき)
      if (depth > 0.5) {
        const ts = Math.round((depth - 0.4) * 9 * k);
        for (let j = 0; j < ts; j++) {
          for (let i = 0; i < ts - j; i++) {
            const c = i + j === ts - 1 ? P.hi : P.mid;
            D.set(p.x0 + i, p.y0 + j, c);
            D.set(p.x1 - 1 - i, p.y0 + j, c);
          }
        }
      }
    });
    sillHi = scale2x(D.toCanvas());
    sillKeyS = key;
  }
  f.g.save();
  f.g.globalAlpha = Math.min(1, sc * 1.3);
  f.g.drawImage(sillHi!, 0, 0, BW, 200);
  f.g.restore();
}
