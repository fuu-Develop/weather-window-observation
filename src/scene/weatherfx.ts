import { FrameCtx, BW, GL, PANES } from './core';
import { clamp, hash, hash2, mixRGB, mulberry32, noise1, rgbStr, smooth, hex, RGB } from '../util';
import { foliageFor, canopyPoint } from './garden';

export const hooks = {
  onThunder: (_delay: number, _dist: number) => {},
};

/* ───────── 屋外の天候エフェクト ───────── */
interface Leaf { x: number; y: number; vx: number; vy: number; c: string; ph: number; life: number; kind: number }
const leaves: Leaf[] = [];
let leafAcc = 0;

interface Bolt { t0: number; pts: [number, number][]; branch: [number, number][]; dbl: number }
let bolt: Bolt | null = null;
let nextFlash = 3;

function makeBolt(t: number): Bolt {
  const rnd = mulberry32(Math.floor(t * 1000));
  let x = 40 + rnd() * 300, y = 14;
  const pts: [number, number][] = [[x, y]];
  const branch: [number, number][] = [];
  const endY = 118 + rnd() * 30;
  let bx = 0, by = 0, bi = 3 + Math.floor(rnd() * 3);
  let i = 0;
  while (y < endY) {
    y += 6 + rnd() * 8;
    x += (rnd() - 0.5) * 22;
    pts.push([Math.round(x), Math.round(y)]);
    if (i++ === bi) { bx = x; by = y; }
  }
  if (bx) {
    let px = bx, py = by;
    branch.push([px, py]);
    for (let k = 0; k < 4; k++) { px += (rnd() > 0.5 ? 1 : -1) * (5 + rnd() * 8); py += 6 + rnd() * 7; branch.push([Math.round(px), Math.round(py)]); }
  }
  return { t0: t, pts, branch, dbl: 0.14 + rnd() * 0.06 };
}

function polyline(g: CanvasRenderingContext2D, pts: [number, number][], w: number) {
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let k = 0; k <= n; k++) {
      const q = n ? k / n : 0;
      g.fillRect(Math.round(x0 + (x1 - x0) * q), Math.round(y0 + (y1 - y0) * q), w, w);
    }
  }
}

export function drawOutsideWeather(f: FrameCtx) {
  const { g, t, dt, vis, w, sky } = f;
  const lum = 0.45 + 0.55 * sky.daylight;

  // ── 落ち葉・花びら ──
  const fol = foliageFor(w.month);
  const wind = vis.wind;
  const colors = fol.petals ? ['#fbc9da', '#f4a8c2', '#ffffff'] : fol.leafFall ?? (fol.density > 0 ? [fol.pal[1], fol.pal[2]] : ['#8c6a40', '#a9824c']);
  const baseRate = (fol.petals || fol.leafFall ? 1.4 : 0) * (fol.density > 0 ? 1 : 0.2);
  const rate = baseRate + Math.max(0, wind - 4.5) * 1.3 * (fol.density > 0 || wind > 9 ? 1 : 0.4);
  if (vis.snow < 0.3 && vis.rain < 0.6) {
    leafAcc += rate * dt;
    while (leafAcc > 1 && leaves.length < 110) {
      leafAcc -= 1;
      const fromEdge = wind >= 8 && Math.random() < 0.45;
      const p = canopyPoint(Math.random(), Math.random());
      leaves.push({
        x: fromEdge ? -4 : p.x, y: fromEdge ? 30 + Math.random() * 130 : p.y,
        vx: 0, vy: 8 + Math.random() * 10, c: colors[Math.floor(Math.random() * colors.length)],
        ph: Math.random() * 6.28, life: 0, kind: Math.floor(Math.random() * 3),
      });
    }
  } else leafAcc = 0;
  for (let i = leaves.length - 1; i >= 0; i--) {
    const l = leaves[i];
    l.life += dt;
    const tx = wind * 6.2 + 3 + Math.sin(t * 1.7 + l.ph) * (3 + wind * 0.8);
    l.vx += (tx - l.vx) * Math.min(1, dt * 1.6);
    l.x += l.vx * dt;
    l.y += (l.vy + Math.sin(t * 2.6 + l.ph) * 9 * (0.4 + wind * 0.08)) * dt;
    if (l.y > 186 || l.x > BW + 6) { leaves.splice(i, 1); continue; }
    g.fillStyle = f.ot.c(l.c);
    const x = Math.round(l.x), y = Math.round(l.y);
    const ph = Math.floor(t * 4 + l.ph) % 3;
    if ((ph + l.kind) % 3 === 0) g.fillRect(x, y, 2, 1);
    else if ((ph + l.kind) % 3 === 1) { g.fillRect(x, y, 1, 2); }
    else { g.fillRect(x, y, 1, 1); g.fillRect(x + 1, y + 1, 1, 1); }
  }

  // ── 雨 ──
  if (vis.rain > 0.02) {
    const slantV = 18 + wind * 7;
    const nFar = Math.round(vis.rain * 200), nNear = Math.round(vis.rain * 110);
    g.fillStyle = f.ot.c('#c8dcf4');
    g.globalAlpha = 0.42 * (0.55 + 0.45 * lum);
    for (let i = 0; i < nFar; i++) {
      const vy = 150 + hash(i * 1.9) * 40;
      const H = 200;
      const y = (hash(i * 3.7) * H + t * vy) % H - 8;
      const x = (hash(i * 5.1) * (BW + 80) - 40 + t * slantV * 0.8 + y * 0.12) % (BW + 80);
      g.fillRect(Math.round(x), Math.round(y), 1, 3);
    }
    g.globalAlpha = 0.68 * (0.55 + 0.45 * lum);
    g.fillStyle = f.ot.c('#e4f0ff');
    for (let i = 0; i < nNear; i++) {
      const vy = 250 + hash(i * 2.9 + 7) * 80;
      const H = 220;
      const y = (hash(i * 6.3 + 1) * H + t * vy) % H - 10;
      const x = (hash(i * 8.7 + 2) * (BW + 80) - 40 + t * slantV + y * 0.2) % (BW + 80);
      const sl = Math.round(slantV / 40);
      for (let k = 0; k < 10; k += 2) g.fillRect(Math.round(x - (k / 2) * sl * 0.5), Math.round(y - k), 1, 2);
    }
    g.globalAlpha = 1;
    // 地面のしぶき
    g.fillStyle = f.ot.c('#d6e6ff');
    const ns = Math.round(vis.rain * 30);
    for (let i = 0; i < ns; i++) {
      const cyc = t * 4.5 + i * 0.37;
      const id = Math.floor(cyc), st = cyc - id;
      const x = Math.round(hash(id * 1.3 + i * 7.1) * BW), y = Math.round(158 + hash(id * 2.9 + i * 3.1) * 29);
      g.globalAlpha = (1 - st) * 0.7;
      if (st < 0.4) g.fillRect(x, y, 1, 1);
      else { g.fillRect(x - 2, y, 1, 1); g.fillRect(x + 2, y, 1, 1); g.fillRect(x - 1, y - 1, 3, 1); }
    }
    g.globalAlpha = 1;
  }

  // ── 雪 ──
  if (vis.snow > 0.02) {
    const n = Math.round(vis.snow * 170);
    g.fillStyle = f.ot.c('#ffffff');
    const vx = 4 + wind * 5;
    for (let i = 0; i < n; i++) {
      const big = i % 5 === 0;
      const vy = (big ? 26 : 16) + hash(i * 1.3) * 16;
      const H = 206;
      const y = (hash(i * 4.4) * H + t * vy) % H - 8;
      const sway = Math.sin(t * (0.7 + hash(i) * 0.8) + hash(i * 9.2) * 6.28) * (big ? 6 : 4);
      const x = ((hash(i * 7.3) * (BW + 60) + t * vx + sway) % (BW + 60)) - 20;
      g.globalAlpha = (big ? 0.95 : 0.75) * (0.55 + 0.45 * lum);
      const xr = Math.round(x), yr = Math.round(y);
      if (big) { g.fillRect(xr, yr, 2, 2); g.globalAlpha *= 0.5; g.fillRect(xr - 1, yr, 1, 2); g.fillRect(xr + 2, yr, 1, 2); g.fillRect(xr, yr - 1, 2, 1); g.fillRect(xr, yr + 2, 2, 1); }
      else g.fillRect(xr, yr, 1, 1);
    }
    g.globalAlpha = 1;
  }

  // ── 霧 ──
  if (vis.fog > 0.02) {
    const fc: RGB = mixRGB([44, 52, 76], [216, 222, 228], sky.daylight);
    const col = rgbStr(fc.map((v, i) => v * sky.amb[i] ** 0.5) as RGB);
    g.fillStyle = col;
    for (let y = 40; y < GL.y1; y += 4) {
      const base = vis.fog * (0.1 + 0.5 * smooth(40, 150, y));
      for (let x = GL.x0; x < GL.x1; x += 8) {
        const n = noise1(x / 52 + t * 0.06 + y * 0.045, 11);
        const a = Math.round(clamp(base * (0.45 + n * 0.9), 0, 0.85) * 6) / 6;
        if (a < 0.05) continue;
        g.globalAlpha = a;
        g.fillRect(x, y, 8, 4);
      }
    }
    g.globalAlpha = vis.fog * 0.2;
    g.fillRect(GL.x0, GL.y0, GL.x1 - GL.x0, GL.y1 - GL.y0);
    g.globalAlpha = 1;
  }

  // ── 雷 ──
  if (vis.thunder > 0.5) {
    if (t > nextFlash) {
      bolt = makeBolt(t);
      nextFlash = t + 4.5 + Math.random() * 11 * (1.25 - vis.rain * 0.5);
      const near = Math.random();
      hooks.onThunder(0.25 + near * 2.4, 1 - near * 0.9);
    }
  } else {
    nextFlash = Math.min(nextFlash, t + 1.2);
  }
  if (bolt) {
    const e = t - bolt.t0;
    let a = 0;
    if (e < 0.07) a = 0.85;
    else if (e < bolt.dbl) a = 0.18;
    else if (e < bolt.dbl + 0.08) a = 0.7;
    else a = Math.exp(-(e - bolt.dbl - 0.08) * 6) * 0.5;
    if (e > 1.2) bolt = null;
    else {
      if (e < bolt.dbl + 0.2) {
        const ba = e < 0.07 || (e > bolt.dbl && e < bolt.dbl + 0.08) ? 1 : 0.35;
        g.globalAlpha = ba * 0.5; g.fillStyle = '#9ab8ff';
        polyline(g, bolt.pts, 4); polyline(g, bolt.branch, 3);
        g.globalAlpha = ba; g.fillStyle = '#ffffff';
        polyline(g, bolt.pts, 2); polyline(g, bolt.branch, 1);
      }
      g.globalAlpha = a * 0.62;
      g.fillStyle = '#e6eeff';
      g.fillRect(GL.x0, GL.y0, GL.x1 - GL.x0, GL.y1 - GL.y0);
      g.globalAlpha = 1;
    }
  }
}

/* ───────── ガラスの水滴 ───────── */
interface Drop { x: number; y: number; r: number; sliding: boolean; pause: number; run: number; trail: [number, number][]; life: number; maxLife: number; m: number; fogDrop: boolean }
const drops: Drop[] = [];
let dropAcc = 0;

export function drawGlassDrops(f: FrameCtx) {
  const { g, dt, vis } = f;
  const raining = vis.rain > 0.03;
  dropAcc += (vis.rain * 5.5 + vis.fog * 0.7 + (vis.snow > 0.1 ? 0.25 : 0)) * dt;
  while (dropAcc > 1) {
    dropAcc -= 1;
    const cap = vis.rain > 0.03 ? 56 : 24;
    if (drops.length >= cap) break;
    const pr = Math.random();
    drops.push({
      x: GL.x0 + 2 + Math.random() * (GL.x1 - GL.x0 - 4), y: GL.y0 + 2 + Math.random() * (GL.y1 - GL.y0 - 14),
      r: pr < 0.4 ? 1 : pr < 0.8 ? 2 : 3, sliding: false, pause: Math.random() * 2, run: 0, trail: [],
      life: 0, maxLife: 25 + Math.random() * 40, m: Math.random(), fogDrop: !raining && vis.fog > 0.1,
    });
  }
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i];
    d.life += dt * (raining ? 1 : 2.4);
    if (d.life > d.maxLife) { drops.splice(i, 1); continue; }
    if (!d.sliding && d.r >= 2 && !d.fogDrop) {
      d.m += dt * (0.2 + vis.rain * 0.5);
      d.pause -= dt;
      if (d.pause <= 0 && d.m > 0.8 + Math.random() * 0.4) { d.sliding = true; d.run = 0.5 + Math.random() * 1.6; }
    }
    if (d.sliding) {
      d.run -= dt;
      const v = 5 + d.r * 7 + (raining ? 5 : 0);
      d.y += v * dt;
      d.x += (Math.random() - 0.5) * 6 * dt;
      d.trail.push([Math.round(d.x), Math.round(d.y)]);
      if (d.trail.length > 46) d.trail.shift();
      if (d.run <= 0) { d.sliding = false; d.pause = 1 + Math.random() * 3; d.m = 0.2; if (d.r > 1 && Math.random() < 0.5) d.r--; }
      if (d.y > GL.y1 - 1) { drops.splice(i, 1); continue; }
    }
  }
  const fade = (d: Drop) => clamp((d.maxLife - d.life) / 3, 0, 1);
  for (const d of drops) {
    const a = fade(d);
    if (d.trail.length > 1) {
      g.fillStyle = '#cfe4ff';
      for (let k = 0; k < d.trail.length - 1; k++) {
        g.globalAlpha = a * 0.34 * (k / d.trail.length + 0.25);
        g.fillRect(d.trail[k][0], d.trail[k][1], 1, 1);
        if (d.r >= 3) g.fillRect(d.trail[k][0] + 1, d.trail[k][1], 1, 1);
      }
    }
    const x = Math.round(d.x), y = Math.round(d.y);
    g.globalAlpha = a;
    if (d.r === 1) {
      g.fillStyle = 'rgba(240,248,255,0.8)'; g.fillRect(x, y, 1, 1);
      g.fillStyle = 'rgba(30,50,85,0.35)'; g.fillRect(x, y + 1, 1, 1);
    } else if (d.r === 2) {
      g.fillStyle = 'rgba(190,215,245,0.28)'; g.fillRect(x, y, 2, 3);
      g.fillStyle = 'rgba(255,255,255,0.9)'; g.fillRect(x, y, 1, 1);
      g.fillStyle = 'rgba(25,45,80,0.4)'; g.fillRect(x + 1, y + 2, 1, 1); g.fillRect(x, y + 3, 1, 0);
    } else {
      g.fillStyle = 'rgba(190,215,245,0.26)'; g.fillRect(x, y + 1, 3, 3); g.fillRect(x + 1, y, 1, 5);
      g.fillStyle = 'rgba(255,255,255,0.92)'; g.fillRect(x, y + 1, 1, 1); g.fillRect(x + 1, y, 1, 1);
      g.fillStyle = 'rgba(25,45,80,0.42)'; g.fillRect(x + 2, y + 3, 1, 1); g.fillRect(x + 1, y + 4, 1, 1);
    }
  }
  g.globalAlpha = 1;
}

/* ───────── 霜 (ガラスの隅) ───────── */
const frostCache: (HTMLCanvasElement | null)[] = [null, null, null, null];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16);

function makeFrost(level: number): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = BW; cv.height = 192;
  const g = cv.getContext('2d')!;
  const rnd = mulberry32(900 + level);
  const size = [0, 13, 20, 29][level];
  const fern = (x: number, y: number, dx: number, dy: number, len: number, depth: number) => {
    const x1 = x + dx * len, y1 = y + dy * len;
    const n = Math.ceil(len);
    g.fillStyle = depth > 1 ? 'rgba(255,255,255,0.85)' : 'rgba(215,238,255,0.65)';
    for (let i = 0; i <= n; i++) g.fillRect(Math.round(x + (x1 - x) * (i / n)), Math.round(y + (y1 - y) * (i / n)), 1, 1);
    if (depth <= 0 || len < 3) return;
    for (const q of [0.3, 0.55, 0.8]) {
      const px = x + (x1 - x) * q, py = y + (y1 - y) * q;
      for (const s of [-1, 1]) {
        const a = 1.0 * s;
        const ndx = dx * Math.cos(a) - dy * Math.sin(a), ndy = dx * Math.sin(a) + dy * Math.cos(a);
        fern(px, py, ndx, ndy, len * 0.36 * (1.1 - q * 0.5), depth - 1);
      }
    }
  };
  for (const p of PANES) {
    const corners: [number, number, number, number][] = [
      [p.x0, p.y0, 1, 1], [p.x1 - 1, p.y0, -1, 1], [p.x0, p.y1 - 1, 1, -1], [p.x1 - 1, p.y1 - 1, -1, -1],
    ];
    for (const [cx, cy, sx, sy] of corners) {
      const sz = size * (sy < 0 ? 1.05 : 0.78) * (0.85 + rnd() * 0.3);
      // ごく薄いもや
      for (let y = 0; y < sz * 0.7; y++) for (let x = 0; x < sz * 0.7; x++) {
        const d = Math.sqrt(x * x + y * y) / (sz * 0.7);
        if (d > 1) continue;
        if (BAYER[(y & 3) * 4 + (x & 3)] < (1 - d) * (1 - d) * 0.4) {
          g.fillStyle = 'rgba(235,245,255,0.3)';
          g.fillRect(cx + x * sx, cy + y * sy, 1, 1);
        }
      }
      const spokes = [0, 5, 6, 8][level];
      for (let i = 0; i < spokes; i++) {
        const ang = ((i + 0.5) / spokes) * (Math.PI / 2);
        fern(cx, cy, Math.cos(ang) * sx, Math.sin(ang) * sy, sz * (0.7 + rnd() * 0.5), [0, 1, 2, 3][level]);
      }
    }
  }
  return cv;
}

let reflCv: HTMLCanvasElement | null = null;
/** 不規則な映り込み: 斜めの筋が途切れ、太さもゆらぐ (縞模様にならないように) */
function makeRefl(): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = BW; cv.height = 192;
  const g = cv.getContext('2d')!;
  const bands: [number, number, number, number][] = [[74, 14, 0.07, 3], [98, 4, 0.08, 5], [252, 18, 0.05, 7], [284, 5, 0.07, 9], [330, 8, 0.04, 11]];
  for (const [x0, w, a, sd] of bands) {
    for (const pane of PANES) {
      for (let y = pane.y0 + 2; y < pane.y1 - 2; y++) {
        const gap = noise1(y * 0.045 + sd, sd);                  // 途切れ
        if (gap < 0.38) continue;
        const k = Math.min(1, (gap - 0.38) * 4);
        const x = Math.round(x0 - (y - GL.y0) * 0.55 + (noise1(y * 0.09, sd + 3) - 0.5) * 6);
        const ww = Math.max(1, Math.round(w * (0.6 + noise1(y * 0.06, sd + 6) * 0.8)));
        // ペイン内に収める
        const xa = Math.max(pane.x0 + 2, x), xb = Math.min(pane.x1 - 2, x + ww);
        if (xb <= xa) continue;
        g.fillStyle = `rgba(255,255,255,${(a * k).toFixed(3)})`;
        g.fillRect(xa, y, xb - xa, 1);
        // 筋の縁だけ少し明るい
        if (hash2(x, y, sd) > 0.55) { g.fillStyle = `rgba(255,255,255,${(a * k * 0.9).toFixed(3)})`; g.fillRect(xa, y, 1, 1); }
      }
    }
  }
  return cv;
}

/** ムラのある曇り (結露): 縁と下端に溜まり、中央はまだらに抜ける */
function makeHaze(): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = BW; cv.height = 192;
  const g = cv.getContext('2d')!;
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (const p of PANES) {
    for (let y = p.y0; y < p.y1; y++) {
      for (let x = p.x0; x < p.x1; x++) {
        const edge = Math.min(x - p.x0, p.x1 - x, y - p.y0) ;
        const down = (y - p.y0) / (p.y1 - p.y0);
        const n = noise1(x * 0.035 + noise1(y * 0.05, 4) * 2, 21) * 0.55 + noise1(y * 0.03 + x * 0.012, 27) * 0.45;
        let v = n * 0.55 + Math.max(0, 1 - edge / 22) * 0.45 + Math.pow(down, 3) * 0.4;
        v -= 0.38;
        if (v <= 0) continue;
        const th = bayer[(y & 3) * 4 + (x & 3)] / 16;
        if (v * 2.2 < th) continue;
        g.fillStyle = `rgba(232,242,255,${Math.min(0.2, 0.05 + v * 0.22).toFixed(3)})`;
        g.fillRect(x, y, 1, 1);
      }
    }
  }
  return cv;
}
let hazeCv: HTMLCanvasElement | null = null;

export function drawGlassOverlay(f: FrameCtx) {
  const { g, vis, sky, t } = f;
  if (!reflCv) reflCv = makeRefl();
  g.globalAlpha = 0.5 + 0.5 * sky.daylight;
  g.drawImage(reflCv, 0, 0);
  // 曇り: 湿度・霧・低温で濃くなる
  if (!hazeCv) hazeCv = makeHaze();
  const hz = clamp(0.28 + vis.humid * 0.7 + vis.fog * 0.5 + vis.frost * 0.25 + vis.rain * 0.2 - 0.15, 0, 1);
  g.globalAlpha = hz * 0.75;
  g.drawImage(hazeCv, 0, 0);
  g.globalAlpha = 1;
  if (vis.frost > 0.02) {
    const lv = vis.frostLevel;
    if (!frostCache[lv]) frostCache[lv] = makeFrost(lv);
    g.globalAlpha = vis.frost * (0.55 + 0.45 * sky.daylight) ;
    g.drawImage(frostCache[lv]!, 0, 0);
    g.globalAlpha = 1;
    // きらめき
    const n = 6;
    for (let i = 0; i < n; i++) {
      const ph = (t * 0.6 + i * 0.37) % 1;
      if (ph < 0.2) {
        const idx = Math.floor(t * 0.6 + i * 0.37) + i * 17;
        const pane = PANES[Math.floor(hash(idx * 1.1) * 4)];
        const sx = hash(idx * 2.2) > 0.5 ? pane.x0 + 4 + hash(idx * 3.3) * 22 : pane.x1 - 4 - hash(idx * 3.3) * 22;
        const sy = hash(idx * 4.4) > 0.5 ? pane.y1 - 4 - hash(idx * 5.5) * 24 : pane.y0 + 4 + hash(idx * 5.5) * 20;
        g.globalAlpha = vis.frost * (1 - ph / 0.2);
        g.fillStyle = '#ffffff';
        const x = Math.round(sx), y = Math.round(sy);
        g.fillRect(x, y, 1, 1); g.fillRect(x - 1, y, 3, 1); g.fillRect(x, y - 1, 1, 3);
        g.globalAlpha = 1;
      }
    }
  }
  // 夜: 室内灯のぼんやりした映り込み
  if (sky.night > 0.3) {
    for (let r = 12; r > 2; r -= 3) {
      g.globalAlpha = 0.025 * sky.night;
      g.fillStyle = '#ffd9a0';
      for (let y = -r; y <= r; y++) {
        const hw = Math.floor(Math.sqrt(r * r - y * y));
        g.fillRect(332 - hw, 36 + y, hw * 2, 1);
      }
    }
    g.globalAlpha = 1;
  }
}
