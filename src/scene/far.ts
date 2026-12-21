import { FrameCtx, BW, HORIZON } from './core';
import { RGB, clamp, hash, hash2, hex, mixRGB, mulberry32, noise1, rgbStr, smooth } from '../util';
import { GL } from './core';
import { drawLandmark } from '../gfx/localart';
import { LM_X, LM_BASE } from './local';

const mul = (c: RGB, m: RGB): RGB => [c[0] * m[0], c[1] * m[1], c[2] * m[2]];

/* ───────── 雲 ───────── */
interface CloudDef {
  x: number; y: number; w: number; h: number; sp: number;
  rows: [number, number][][]; // 行ごとの [x0,x1) 区間
}

function makeCloud(seed: number, big: number): Omit<CloudDef, 'x' | 'y' | 'sp'> {
  const rnd = mulberry32(seed);
  const w = Math.round((44 + rnd() * 40) * big);
  const h = Math.round((15 + rnd() * 8) * big);
  const circles: { cx: number; cy: number; rx: number; ry: number }[] = [
    { cx: w / 2, cy: h - 5 * big, rx: w / 2 - 1, ry: 5.5 * big },
  ];
  const n = 3 + Math.floor(rnd() * 3);
  for (let i = 0; i < n; i++) {
    const r = (5 + rnd() * 6) * big;
    const cx = w * (0.2 + 0.6 * ((i + rnd() * 0.6) / n));
    circles.push({ cx, cy: h - 5 * big - r * 0.55, rx: r, ry: r });
  }
  const rows: [number, number][][] = [];
  for (let y = 0; y < h; y++) {
    const run: [number, number][] = [];
    let start = -1;
    for (let x = 0; x <= w; x++) {
      let inside = false;
      if (x < w) {
        for (const c of circles) {
          const dx = (x + 0.5 - c.cx) / c.rx, dy = (y + 0.5 - c.cy) / c.ry;
          if (dx * dx + dy * dy <= 1) { inside = true; break; }
        }
      }
      if (inside && start < 0) start = x;
      if (!inside && start >= 0) { run.push([start, x]); start = -1; }
    }
    rows.push(run);
  }
  return { w, h, rows };
}

const CLOUDS: CloudDef[] = Array.from({ length: 11 }, (_, i) => {
  const big = i % 4 === 0 ? 1.45 : i % 3 === 0 ? 1.15 : 0.9;
  const m = makeCloud(101 + i * 17, big);
  return {
    ...m,
    x: hash(i * 3.3) * (BW + 80) - 40,
    y: 16 + hash(i * 1.7 + 9) * 76,
    sp: 0.6 + hash(i * 5.1) * 0.8,
  };
});

function cloudCols(f: FrameCtx): string[] {
  const { vis, sky } = f;
  const gr = clamp(vis.gray * 1.1, 0, 1), dk = vis.dark;
  const dayLum = 0.28 + 0.72 * sky.daylight;
  const white: RGB[] = [[255, 255, 255], [240, 245, 252], [205, 214, 230], [172, 184, 208]];
  const grayc: RGB[] = [[170, 178, 190], [146, 154, 168], [120, 128, 144], [96, 104, 120]];
  return white.map((c, i) => {
    let m = mixRGB(c, grayc[i], gr);
    m = m.map((v) => v * (1 - dk * 0.75)) as RGB;
    m = mixRGB(m, mixRGB(m, sky.hor, 0.5), (1 - smooth(0.0, 0.35, Math.abs(sky.elev))) * 0.5);
    m = mul(m, sky.amb);
    return rgbStr(m.map((v) => v * Math.max(dayLum, 0.5)) as RGB);
  });
}

let overScroll = 0;
/** 曇り・雨・雷雨のときに空をおおう層雲 */
export function drawOvercast(f: FrameCtx) {
  const { g, vis, dt, t } = f;
  overScroll += dt * (1.2 + vis.wind * 1.5);
  const a = clamp((vis.gray - 0.3) / 0.35, 0, 1) * (1 - vis.fog * 0.55);
  if (a < 0.02) return;
  const cols = cloudCols(f);
  const layers: [number, number, number, number][] = [[30, 14, 46, 1], [52, 16, 38, 2], [72, 14, 30, 3]];
  layers.forEach(([base, amp, wl, ci], L) => {
    g.fillStyle = cols[ci];
    g.globalAlpha = a * (L === 0 ? 0.96 : 0.9);
    const sc = overScroll * (0.6 + L * 0.35);
    for (let x = GL.x0; x < GL.x1; x += 2) {
      const n = noise1((x - sc) / wl + L * 13, L + 1) * amp + noise1((x - sc * 1.3) / 15 + L * 5, 9) * amp * 0.45;
      const yb = Math.round(base + n * (0.6 + vis.cloud * 0.4));
      g.fillRect(x, GL.y0, 2, yb - GL.y0);
      if ((x >> 1) % 2 === 0) g.fillRect(x, yb, 2, 1);
      if ((x >> 2) % 3 === 0) g.fillRect(x, yb + 1, 2, 1);
    }
  });
  g.globalAlpha = 1;
  void t;
}

export function drawClouds(f: FrameCtx) {
  const { g, vis, dt } = f;
  const wind = vis.wind;
  const base = 1.0 + wind * 2.1;
  const cols = cloudCols(f);
  const n = CLOUDS.length;
  for (let i = 0; i < n; i++) {
    const c = CLOUDS[i];
    c.x += base * c.sp * dt;
    if (c.x > BW + 6) c.x = -c.w - 6;
    const a = clamp(vis.cloud * (n + 0.5) - i, 0, 1);
    if (a < 0.02) continue;
    g.globalAlpha = a * (1 - vis.fog * 0.3);
    const x0 = Math.round(c.x), y0 = Math.round(c.y);
    for (let r = 0; r < c.h; r++) {
      const fr = r / c.h;
      g.fillStyle = fr < 0.28 ? cols[0] : fr < 0.58 ? cols[1] : fr < 0.82 ? cols[2] : cols[3];
      for (const [a0, a1] of c.rows[r]) g.fillRect(x0 + a0, y0 + r, a1 - a0, 1);
    }
  }
  g.globalAlpha = 1;
}

/* ───────── 山並み・街 (静的キャッシュ) ───────── */
let farCv: HTMLCanvasElement | null = null;
let farKey = '';

const mtFar = (x: number) => 15 + 10 * Math.sin(x * 0.013 + 1) + 7 * Math.sin(x * 0.031 + 2.2) + 4 * Math.sin(x * 0.07 + 0.5);
const mtNear = (x: number) => 9 + 7 * Math.sin(x * 0.02 + 4) + 5 * Math.sin(x * 0.047 + 1) + 2 * Math.sin(x * 0.11);

const CITY = (() => {
  const rnd = mulberry32(77);
  const list: { x: number; w: number; h: number; roof: number }[] = [];
  let x = 118;
  while (x < 300) {
    const w = 5 + Math.floor(rnd() * 8);
    list.push({ x, w, h: 7 + Math.floor(rnd() * 20), roof: Math.floor(rnd() * 3) });
    x += w + Math.floor(rnd() * 3);
  }
  return list;
})();

export function drawFar(f: FrameCtx) {
  const { g, sky, ot } = f;
  const nightQ = Math.round(sky.night * 8);
  const key = `${ot.key}|${sky.hor.map((v) => Math.round(v / 8)).join(',')}|${nightQ}|${f.vis.fog > 0.2 ? 1 : 0}|${f.pref ? f.pref.code : 0}`;
  if (!farCv) { farCv = document.createElement('canvas'); farCv.width = BW; farCv.height = HORIZON + 6; }
  if (key !== farKey) {
    farKey = key;
    const c = farCv.getContext('2d')!;
    c.clearRect(0, 0, BW, farCv.height);
    // 空気遠近法: 遠いほど空の地平色に溶け込む
    const veryFarCol = mixRGB(mul(hex('#9fb2d2'), sky.amb), sky.hor, 0.66);
    const farCol = mixRGB(mul(hex('#8097bd'), sky.amb), sky.hor, 0.5);
    const nearCol = mixRGB(mul(hex('#5e7aa2'), sky.amb), sky.hor, 0.3);
    const cityCol = mixRGB(mul(hex('#586b8e'), sky.amb), sky.hor, 0.38);
    const farLight = mixRGB(farCol, [255, 255, 255], 0.14);
    const nearLight = mixRGB(nearCol, [255, 255, 255], 0.1);
    // いちばん遠い稜線 (ほとんど空に溶ける)
    for (let x = 0; x < BW; x++) {
      const h0 = Math.round(mtFar(x * 0.7 + 90) * 1.35 + 8);
      c.fillStyle = rgbStr(veryFarCol, 0.8);
      c.fillRect(x, HORIZON - h0 - 6, 1, h0 + 8);
    }
    for (let x = 0; x < BW; x++) {
      const h1 = Math.round(mtFar(x));
      c.fillStyle = rgbStr(farCol);
      c.fillRect(x, HORIZON - h1 - 6, 1, h1 + 8);
      c.fillStyle = rgbStr(farLight);
      c.fillRect(x, HORIZON - h1 - 6, 1, 1);
    }
    for (let x = 0; x < BW; x++) {
      const h2 = Math.round(mtNear(x));
      c.fillStyle = rgbStr(nearCol);
      c.fillRect(x, HORIZON - h2 - 1, 1, h2 + 4);
      c.fillStyle = rgbStr(nearLight);
      c.fillRect(x, HORIZON - h2 - 1, 1, 1);
    }
    // 街
    for (const b of CITY) {
      const top = HORIZON + 2 - b.h;
      // 建物ごとに遠さ(=空への溶け込み)と明るさをばらつかせる
      const depth = hash(b.x * 0.37 + 4);
      const bc = mixRGB(mixRGB(cityCol, sky.hor, depth * 0.35), [0, 0, 0], hash(b.x * 1.9) * 0.1);
      c.fillStyle = rgbStr(bc);
      c.fillRect(b.x, top, b.w, b.h + 2);
      if (b.roof === 1) c.fillRect(b.x + 1, top - 2, b.w - 2, 2);
      if (b.roof === 2) { c.fillRect(b.x + Math.floor(b.w / 2), top - 5, 1, 5); }
      c.fillStyle = rgbStr(mixRGB(bc, [255, 255, 255], 0.14));
      c.fillRect(b.x, top, b.w, 1);
      c.fillStyle = rgbStr(mixRGB(bc, [255, 255, 255], 0.07));       // 受光面の縁
      c.fillRect(b.x, top + 1, 1, b.h);
      c.fillStyle = rgbStr(mixRGB(bc, [10, 16, 40], 0.18));          // 影面の縁
      c.fillRect(b.x + b.w - 1, top + 1, 1, b.h);
    }
    // 窓の明かり (夜): 建物ごとに点灯率と色が違う
    if (nightQ > 1) {
      const colors = ['#ffe9a8', '#ffc66e', '#fff4dc', '#cfe4ff', '#ffb070', '#bfffe0'];
      for (const b of CITY) {
        const top = HORIZON + 2 - b.h;
        const rate = 0.12 + hash(b.x * 2.7 + 1) * 0.5;        // 点灯率は建物ごと
        const base = Math.floor(hash(b.x * 5.1) * colors.length);
        const cool = hash(b.x * 8.3) > 0.7;                  // オフィス風 (白〜青白)
        let i = 0;
        for (let wy = top + 3; wy < HORIZON - 1; wy += 3) {
          for (let wx = b.x + 1; wx < b.x + b.w - 1; wx += 2) {
            i++;
            const h = hash2(wx, wy, 77);
            if (h < rate * (nightQ / 8)) {
              const pick = cool ? (h * 997 % 1 > 0.5 ? 2 : 3) : (hash2(wx, wy, 78) > 0.75 ? (base + 1) % colors.length : base);
              c.fillStyle = colors[pick];
              c.globalAlpha = 0.6 + hash2(wx, wy, 79) * 0.35;
              c.fillRect(wx, wy, 1, hash2(wx, wy, 80) > 0.8 ? 1 : 2);
            }
          }
        }
      }
      c.globalAlpha = 1;
    }
    // ご当地ランドマーク (空気遠近法で空の色に少しなじませる)
    if (f.pref) {
      const toneMix = (h: string) => rgbStr(mixRGB(mul(hex(h), sky.amb), sky.hor, 0.22));
      f.pref.landmarks.forEach((l, i) => drawLandmark(c, toneMix, l, LM_X[i] ?? LM_X[1], LM_BASE, { night: sky.night }));
    }
  }
  g.drawImage(farCv, 0, 0);
  // 鉄塔の赤い点滅灯
  if (sky.night > 0.3) {
    const on = Math.floor(f.t * 0.9) % 2 === 0;
    if (on) {
      g.fillStyle = '#ff5a4a';
      g.fillRect(CITY[4].x + Math.floor(CITY[4].w / 2), HORIZON + 2 - CITY[4].h - 6, 1, 1);
    }
  }
}
