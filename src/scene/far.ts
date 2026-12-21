import { FrameCtx, BW, HORIZON } from './core';
import { RGB, clamp, hash, hash2, hex, mixRGB, mulberry32, noise1, rgbStr, smooth } from '../util';
import { GL } from './core';
import { drawLandmark } from '../gfx/localart';
import { LM_X, LM_BASE } from './local';
import { S, hiCanvas, blit, scale2x } from '../gfx/hires';

const LMW = 240, LMH = 150;
const mul = (c: RGB, m: RGB): RGB => [c[0] * m[0], c[1] * m[1], c[2] * m[2]];

/* ───────── 雲 ───────── */
interface CloudDef {
  x: number; y: number; w: number; h: number; sp: number;
  rows: [number, number][][]; // 行ごとの [x0,x1) 区間
}

function makeCloud(seed: number, big: number): Omit<CloudDef, 'x' | 'y' | 'sp'> {
  const rnd = mulberry32(seed);
  // 横長で薄い雲: 幅は高さの 6〜10 倍。低い膨らみを複数重ねて、ちぎれた層雲にする
  const w = Math.round((80 + rnd() * 70) * big);
  const h = Math.round((7 + rnd() * 4) * big);
  const circles: { cx: number; cy: number; rx: number; ry: number }[] = [
    { cx: w * 0.5, cy: h - 2.2 * big, rx: w / 2 - 1, ry: 2.4 * big },
  ];
  const n = 5 + Math.floor(rnd() * 4);
  for (let i = 0; i < n; i++) {
    const rx = (7 + rnd() * 12) * big, ry = (1.6 + rnd() * 2.2) * big;
    const cx = w * (0.1 + 0.8 * ((i + rnd() * 0.7) / n));
    circles.push({ cx, cy: h - 2.2 * big - ry * 0.6 - rnd() * 1.4 * big, rx, ry });
  }
  const rows: [number, number][][] = [];
  // 半ドット単位で形をとる (輪郭のカクつきを半分に)
  for (let y = 0; y < h * 2; y++) {
    const run: [number, number][] = [];
    let start = -1;
    for (let x = 0; x <= w * 2; x++) {
      let inside = false;
      if (x < w * 2) {
        for (const c of circles) {
          const dx = ((x + 0.5) / 2 - c.cx) / c.rx, dy = ((y + 0.5) / 2 - c.cy) / c.ry;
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
  const big = i % 4 === 0 ? 1.25 : i % 3 === 0 ? 1.05 : 0.85;
  const m = makeCloud(101 + i * 17, big);
  return {
    ...m,
    x: hash(i * 3.3) * (BW + 80) - 40,
    y: 18 + hash(i * 1.7 + 9) * 90,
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
    m = m.map((v) => v * Math.max(dayLum, 0.5)) as RGB;
    // 夜は空の色(中間色)に寄せて、塊としてではなく空に溶ける薄い雲にする
    return rgbStr(mixRGB(m, sky.mid, clamp(sky.night * 0.78, 0, 0.78)));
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
    g.globalAlpha = a * (L === 0 ? 0.96 : 0.9) * (1 - f.sky.night * 0.25);
    const sc = overScroll * (0.6 + L * 0.35);
    for (let x = GL.x0; x < GL.x1; x += 0.5) {
      const n = noise1((x - sc) / wl + L * 13, L + 1) * amp + noise1((x - sc * 1.3) / 15 + L * 5, 9) * amp * 0.45;
      const yb = Math.round((base + n * (0.6 + vis.cloud * 0.4)) * 2) / 2;
      g.fillRect(x, GL.y0, 0.5, yb - GL.y0);
      // 下端は網点ではなく、薄い半透明の縁でぼかす
      const ga = g.globalAlpha;
      g.globalAlpha = ga * 0.55; g.fillRect(x, yb, 0.5, 0.5);
      g.globalAlpha = ga * 0.28; g.fillRect(x, yb + 0.5, 0.5, 0.5);
      g.globalAlpha = ga * 0.12; g.fillRect(x, yb + 1, 0.5, 0.5);
      g.globalAlpha = ga;
    }
  });
  g.globalAlpha = 1;
  void t;
}

export function drawClouds(f: FrameCtx) {
  const { g, vis, dt, sky } = f;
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
    // 夜は不透明度を大きく下げる。雲量が多い(曇り)ときは少しだけ見えるようにする
    const nightA = 1 - sky.night * (0.62 - vis.gray * 0.25);
    g.globalAlpha = a * (1 - vis.fog * 0.3) * nightA * 0.82;
    const x0 = Math.round(c.x * 2) / 2, y0 = Math.round(c.y * 2) / 2;
    // 上面の明部 → 下面の影へ、4階調を細いバンドで重ねる (輪郭は半ドット単位)
    for (let r = 0; r < c.h * 2; r++) {
      const fr = r / (c.h * 2);
      g.fillStyle = fr < 0.28 ? cols[0] : fr < 0.58 ? cols[1] : fr < 0.82 ? cols[2] : cols[3];
      for (const [a0, a1] of c.rows[r]) g.fillRect(x0 + a0 / 2, y0 + r / 2, (a1 - a0) / 2, 0.5);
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
  let c: CanvasRenderingContext2D;
  if (!farCv) { const h = hiCanvas(BW, HORIZON + 6); farCv = h.cv; }
  if (key !== farKey) {
    farKey = key;
    c = farCv.getContext('2d')!;
    c.setTransform(S, 0, 0, S, 0, 0);
    c.clearRect(0, 0, BW, HORIZON + 6);
    // 空気遠近法: 遠いほど空の地平色に溶け込む
    const veryFarCol = mixRGB(mul(hex('#9fb2d2'), sky.amb), sky.hor, 0.66);
    const farCol = mixRGB(mul(hex('#8097bd'), sky.amb), sky.hor, 0.5);
    const nearCol = mixRGB(mul(hex('#5e7aa2'), sky.amb), sky.hor, 0.3);
    const cityCol = mixRGB(mul(hex('#586b8e'), sky.amb), sky.hor, 0.38);
    const farLight = mixRGB(farCol, [255, 255, 255], 0.14);
    const nearLight = mixRGB(nearCol, [255, 255, 255], 0.1);
    // いちばん遠い稜線 (ほとんど空に溶ける)
    // 稜線は半ドット刻みで描く (なめらかな山肌)。上端は空へ溶ける薄いぼかしを重ねる
    const r2 = (v: number) => Math.round(v * 2) / 2;
    for (let x = 0; x < BW; x += 0.5) {
      const h0 = r2(mtFar(x * 0.7 + 90) * 1.35 + 8);
      c.fillStyle = rgbStr(veryFarCol, 0.8);
      c.fillRect(x, HORIZON - h0 - 6, 0.5, h0 + 8);
    }
    for (let x = 0; x < BW; x += 0.5) {
      const h1 = r2(mtFar(x));
      c.fillStyle = rgbStr(farCol);
      c.fillRect(x, HORIZON - h1 - 6, 0.5, h1 + 8);
      // 稜線の明るい縁は夜には消す (空と同化して細い線だけが浮くのを防ぐ)
      c.fillStyle = rgbStr(farLight, 1 - sky.night * 0.95);
      c.fillRect(x, HORIZON - h1 - 6, 0.5, 0.5);
      c.fillStyle = rgbStr(farCol, 0.4 * (1 - sky.night));
      c.fillRect(x, HORIZON - h1 - 6.5, 0.5, 0.5);
    }
    for (let x = 0; x < BW; x += 0.5) {
      const h2 = r2(mtNear(x));
      c.fillStyle = rgbStr(nearCol);
      c.fillRect(x, HORIZON - h2 - 1, 0.5, h2 + 4);
      c.fillStyle = rgbStr(nearLight, 1 - sky.night * 0.95);
      c.fillRect(x, HORIZON - h2 - 1, 0.5, 0.5);
      c.fillStyle = rgbStr(nearCol, 0.4 * (1 - sky.night));
      c.fillRect(x, HORIZON - h2 - 1.5, 0.5, 0.5);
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
      if (b.roof === 2) { c.fillRect(b.x + Math.floor(b.w / 2), top - 5, 0.5, 5); }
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
              c.fillRect(wx + 0.25, wy, 0.75, hash2(wx, wy, 80) > 0.8 ? 1 : 1.5);
            }
          }
        }
      }
      c.globalAlpha = 1;
    }
    // ご当地ランドマーク (空気遠近法で空の色に少しなじませる)
    if (f.pref) {
      const toneMix = (h: string) => rgbStr(mixRGB(mul(hex(h), sky.amb), sky.hor, 0.22));
      // 1x で描いて Scale2x (斜めの階段を滑らかに) → 細い線がシャープに見える
      f.pref.landmarks.forEach((l, i) => {
        const t1 = document.createElement('canvas'); t1.width = LMW; t1.height = LMH;
        const tg = t1.getContext('2d')!;
        drawLandmark(tg, toneMix, l, LMW / 2, LMH - 14, { night: sky.night });
        const big = scale2x(t1);
        c.drawImage(big, (LM_X[i] ?? LM_X[1]) - LMW / 2, LM_BASE - (LMH - 14), LMW, LMH);
      });
    }
  }
  blit(g, farCv);
  // 鉄塔の赤い点滅灯
  if (sky.night > 0.3) {
    const on = Math.floor(f.t * 0.9) % 2 === 0;
    if (on) {
      g.fillStyle = '#ff5a4a';
      g.fillStyle = '#ff5a4a'; g.globalAlpha = 0.35; g.fillRect(CITY[4].x + Math.floor(CITY[4].w / 2) - 0.5, HORIZON + 2 - CITY[4].h - 6.5, 2, 2); g.globalAlpha = 1;
      g.fillRect(CITY[4].x + Math.floor(CITY[4].w / 2), HORIZON + 2 - CITY[4].h - 6, 1, 1);
    }
  }
}
