import { FrameCtx, BW, BH, PANES, GL, MX0, MX1, MY0, MY1 } from './core';
import { clamp, hash, hash2, shade } from '../util';

export const SILL_Y = 190;
export const PLANT = { x: 56, base: 219 };
export const MUG = { x: 318, base: 217 };

let frontCv: HTMLCanvasElement | null = null;
let frontKey = '';
let vigCv: HTMLCanvasElement | null = null;

const WOOD = { base: '#8d5c36', light: '#b57d49', dark: '#5b3a22', mid: '#7a4e2e', hi: '#d09a5e' };

function bakeFront(f: FrameCtx) {
  const T = f.it;
  if (!frontCv) { frontCv = document.createElement('canvas'); frontCv.width = BW; frontCv.height = BH; }
  const g = frontCv.getContext('2d')!;
  g.clearRect(0, 0, BW, BH);
  const R = (c: string, x: number, y: number, w: number, h: number) => { g.fillStyle = T.c(c); g.fillRect(x, y, w, h); };

  // ── 窓枠 ──
  R(WOOD.base, 0, 0, BW, 200);
  // 木目 (横: 上下の桟 / 縦: 左右・方立)
  for (let i = 0; i < 260; i++) {
    const hz = hash(i * 1.7) > 0.5;
    if (hz) {
      const y = hash(i * 3.3) > 0.5 ? Math.floor(hash(i * 5.1) * 12) : 190 + Math.floor(hash(i * 5.1) * 10);
      const x = Math.floor(hash(i * 7.7) * BW), l = 6 + Math.floor(hash(i * 2.9) * 26);
      R(hash(i * 9.9) > 0.5 ? WOOD.dark : WOOD.light, x, y, l, 1);
    } else {
      const left = hash(i * 3.1) > 0.5;
      const x = left ? Math.floor(hash(i * 5.7) * 12) : 372 + Math.floor(hash(i * 5.7) * 12);
      const y = Math.floor(hash(i * 7.3) * 190), l = 6 + Math.floor(hash(i * 2.3) * 24);
      R(hash(i * 9.1) > 0.5 ? WOOD.dark : WOOD.light, x, y, 1, l);
    }
  }
  for (let i = 0; i < 40; i++) {
    const mx = hash(i * 2.2) > 0.5 ? MX0 : 0;
    if (mx) R(hash(i * 4.4) > 0.5 ? WOOD.dark : WOOD.light, MX0 + Math.floor(hash(i * 6.6) * 8), Math.floor(hash(i * 8.8) * 190), 1, 5 + Math.floor(hash(i) * 20));
  }
  // 外周のふち
  R(WOOD.light, 0, 0, BW, 1); R(WOOD.light, 0, 0, 1, 200);
  R(WOOD.dark, BW - 1, 0, 1, 200);
  // ガラスを抜く
  for (const p of PANES) g.clearRect(p.x0, p.y0, p.x1 - p.x0, p.y1 - p.y0);
  // 窓枠の内側のモールディング
  for (const p of PANES) {
    R(WOOD.dark, p.x0 - 1, p.y0 - 1, p.x1 - p.x0 + 2, 1);
    R(WOOD.dark, p.x0 - 1, p.y0, 1, p.y1 - p.y0);
    R(WOOD.light, p.x0, p.y1, p.x1 - p.x0, 1);
    R(WOOD.light, p.x1, p.y0, 1, p.y1 - p.y0);
    R(WOOD.mid, p.x0 - 2, p.y0 - 2, p.x1 - p.x0 + 4, 1);
    R(WOOD.mid, p.x0 - 2, p.y0 - 1, 1, p.y1 - p.y0 + 2);
    // 見込み面 (窓枠の厚み): 上=暗い / 左=やや暗い / 右=明るい / 下=窓台の明るい面。隅は留め継ぎ(45°)
    const W3 = p.x1 - p.x0, H3 = p.y1 - p.y0;
    const bot = ['#f0c88e', '#d8a468', '#b98348'], side = ['#4a3019', '#5e3f24', '#704a2b'], rgt = ['#b88650', '#a67846', '#946a3e'], top = ['#2e1d0f', '#3d2714', '#4f3219'];
    for (let i = 0; i < 3; i++) R(bot[i], p.x0 + i, p.y1 - 1 - i, W3 - i * 2, 1);
    for (let i = 0; i < 3; i++) R(rgt[i], p.x1 - 1 - i, p.y0 + i, 1, H3 - i * 2);
    for (let i = 0; i < 3; i++) R(side[i], p.x0 + i, p.y0 + i, 1, H3 - i * 2);
    for (let i = 0; i < 3; i++) R(top[i], p.x0 + i, p.y0 + i, W3 - i * 2, 1);
    // 見込み面の木目
    for (let i = 0; i < 10; i++) {
      R(shade(top[1], 0.12), p.x0 + 3 + Math.floor(hash(i * 3.1 + p.x0) * (W3 - 8)), p.y0 + (i % 3), 4 + (i % 5), 1);
      R(shade(bot[1], -0.14), p.x0 + 3 + Math.floor(hash(i * 5.3 + p.y0) * (W3 - 10)), p.y1 - 1 - (i % 3), 5 + (i % 4), 1);
    }
    // 障子(サッシ)の影がガラスに落ちる
    g.fillStyle = 'rgba(20,12,6,0.26)'; g.fillRect(p.x0 + 3, p.y0 + 3, W3 - 6, 2);
    g.fillRect(p.x0 + 3, p.y0 + 3, 2, H3 - 6);
    g.fillStyle = 'rgba(20,12,6,0.12)'; g.fillRect(p.x0 + 3, p.y0 + 5, W3 - 6, 2);
    g.fillRect(p.x0 + 5, p.y0 + 3, 2, H3 - 6);
    // 下の窓台の面に映る明るい反射
    g.fillStyle = 'rgba(255,240,200,0.22)'; g.fillRect(p.x0 + 3, p.y1 - 5, W3 - 6, 1);
  }
  // 方立のハイライト
  R(WOOD.hi, MX0, 0, 1, 190); R(WOOD.dark, MX1 - 1, 0, 1, 190);
  R(WOOD.hi, 12, MY0, 360, 1); R(WOOD.dark, 12, MY1 - 1, 360, 1);
  // クレセント錠: 台座・ビス・三日月のフック・つまみ (金属のハイライト付き)
  {
    // 影 (木の面に落ちる)
    g.fillStyle = 'rgba(30,18,8,0.35)'; g.fillRect(MX0 - 1, 139, 13, 2); g.fillRect(MX0 + 10, 125, 2, 14);
    // 台座
    R('#5a4a1e', MX0 - 1, 123, 12, 15); R('#b89c48', MX0, 124, 10, 13);
    R('#f0dc8c', MX0, 124, 10, 1); R('#f0dc8c', MX0, 124, 1, 13);
    R('#8a7430', MX0 + 9, 125, 1, 12); R('#8a7430', MX0 + 1, 136, 9, 1);
    R('#d6bf6a', MX0 + 2, 126, 6, 9);
    // ビス
    for (const [sx, sy] of [[MX0 + 2, 126], [MX0 + 7, 133]]) { R('#6d5a22', sx, sy, 2, 2); R('#fff2b0', sx, sy, 1, 1); R('#3d3212', sx + 1, sy + 1, 1, 1); }
    // クレセント (三日月状のフック) : 外円 − 内円
    for (let y = 120; y <= 142; y++) {
      for (let x = MX0 - 11; x <= MX0 + 2; x++) {
        const eo = Math.hypot((x - (MX0 + 1)) / 12, (y - 131) / 10);
        const ei = Math.hypot((x - (MX0 + 4)) / 9.5, (y - 129) / 7.8);
        if (eo > 1 || ei < 1) continue;
        const t = (y - 120) / 22;
        let c = t < 0.22 ? '#fff6c8' : t < 0.45 ? '#e6cf78' : t < 0.7 ? '#c2a64e' : '#8f7a32';
        if (eo > 0.88) c = t < 0.5 ? '#fff0a0' : '#6d5a22';       // 外周の縁
        if (ei < 1.12) c = shade(c, -0.2);                           // 内側の縁
        if (hash2(x, y, 90) > 0.93) c = shade(c, 0.18);
        R(c, x, y, 1, 1);
      }
    }
    // つまみ (球) と軸
    R('#6d5a22', MX0 - 11, 135, 5, 5); R('#c9b26a', MX0 - 10, 135, 4, 4); R('#fff6c8', MX0 - 10, 135, 2, 2); R('#8f7a32', MX0 - 8, 138, 2, 1);
    R('#a8d4ff', MX0 - 9, 136, 1, 1);  // 窓の青空の映り込み
    R('#e6cf78', MX0 + 3, 128, 5, 3); R('#fff2b0', MX0 + 3, 128, 5, 1);
  }
  // 釘/ビス
  for (const [x, y] of [[5, 5], [378, 5], [5, 180], [378, 180]]) { R(WOOD.dark, x, y, 2, 2); R(WOOD.hi, x, y, 1, 1); }

  // ── 窓台 (下桟) ──
  R(WOOD.hi, 0, SILL_Y, BW, 1);
  R(WOOD.light, 0, SILL_Y + 1, BW, 3);
  R(WOOD.base, 0, SILL_Y + 4, BW, 6);
  R(WOOD.dark, 0, SILL_Y + 9, BW, 1);
  for (let i = 0; i < 60; i++) R(hash(i * 3.3) > 0.5 ? WOOD.dark : WOOD.hi, Math.floor(hash(i * 5.7) * BW), SILL_Y + 1 + Math.floor(hash(i * 2.3) * 8), 4 + Math.floor(hash(i) * 12), 1);

  // ── 出窓カウンター ──
  R('#6d4527', 0, 200, BW, 4);            // 窓台の下の影
  R('#b8814c', 0, 204, BW, 18);          // 天板
  for (let y = 204; y < 222; y++) {
    const seam = (y - 204) % 6 === 5;
    for (let x = 0; x < BW; x += 1) {
      if (seam) { R('#8e5e34', x, y, 1, 1); continue; }
      if (hash(x * 0.37 + y * 11.3) > 0.955) R(hash(x + y) > 0.5 ? '#a56f3e' : '#cc9560', x, y, 3 + Math.floor(hash(x) * 6), 1);
    }
  }
  // 板の継ぎ目
  for (const sx of [96, 205, 301]) R('#8e5e34', sx, 204, 1, 18);
  R('#caa070', 0, 222, BW, 1);           // 手前の縁のハイライト
  R('#d6a977', 0, 223, BW, 2);
  R('#8a5a32', 0, 225, BW, 12);          // 天板の前面
  R('#6f4626', 0, 237, BW, 3);
  for (let i = 0; i < 70; i++) R(hash(i * 3.3) > 0.5 ? '#6f4626' : '#9a6a3e', Math.floor(hash(i * 5.7) * BW), 226 + Math.floor(hash(i * 2.3) * 10), 6 + Math.floor(hash(i) * 20), 1);
  // 天板に落ちる窓の影
  g.fillStyle = 'rgba(30,18,8,0.22)'; g.fillRect(0, 204, BW, 3);
  g.fillStyle = 'rgba(30,18,8,0.10)'; g.fillRect(0, 207, BW, 2);

  // 閉じたフィールドノート
  R('#4a6a58', 232, 211, 30, 9); R('#5e8470', 232, 211, 30, 2); R('#33493d', 232, 218, 30, 2);
  R('#e8dcc0', 234, 220, 27, 1);
  R('#d9c9a0', 262, 212, 1, 7);
  R('#e8dcc0', 238, 214, 12, 1); R('#cdbf9a', 238, 216, 8, 1);
  R('#3a3a3a', 266, 213, 1, 1);
  // ペン
  R('#caa24a', 244, 208, 14, 2); R('#e8c86a', 244, 208, 14, 1); R('#3a2a22', 258, 208, 2, 2);
}

function ellipse(g: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number) {
  for (let y = -ry; y <= ry; y++) {
    const hw = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry + 0.01))) + 0.5);
    g.fillRect(Math.round(cx) - hw, Math.round(cy) + y, hw * 2 + 1, 1);
  }
}

export function drawFrameBack(f: FrameCtx) {
  const { g, it } = f;
  if (!frontCv || frontKey !== it.key) { bakeFront(f); frontKey = it.key; }
  g.drawImage(frontCv!, 0, 0);
  // 窓台の雪
  const sc = f.vis.snowCover;
  if (sc > 0.05) {
    g.globalAlpha = Math.min(1, sc * 1.4);
    for (let x = 0; x < BW; x++) {
      const h = 1 + Math.round(hash(Math.floor(x / 3) * 1.7) * 2 + Math.abs(Math.sin(x * 0.05)) * 1.5);
      g.fillStyle = f.ot.c('#f4f8ff'); g.fillRect(x, SILL_Y - h, 1, h);
      g.fillStyle = f.ot.c('#cfdcf0'); g.fillRect(x, SILL_Y - 1, 1, 1);
    }
    g.globalAlpha = 1;
  }
}

/** カウンター上の鉢植えとマグカップ */
export function drawCounterItems(f: FrameCtx) {
  const { g, t, it, w } = f;
  const T = it;
  const R = (c: string, x: number, y: number, ww: number, h: number) => { g.fillStyle = T.c(c); g.fillRect(x, y, ww, h); };

  // 鉢植え: 茎から細長い葉がのびて、重なり・陰影・葉脈がある
  const cx = PLANT.x, b = PLANT.base;
  g.fillStyle = 'rgba(40,24,10,0.30)'; ellipse(g, cx + 3, b + 1, 13, 2);
  g.fillStyle = 'rgba(40,24,10,0.16)'; ellipse(g, cx + 5, b + 1, 17, 3);
  const soilY = b - 15;
  const leaf = (x0: number, y0: number, ang: number, len: number, wid: number, tone: number, sw: number) => {
    // 先端が少し垂れる曲線の葉 (葉脈: 中央が暗い、上面が明るい、下面が暗い)
    const c = Math.cos(ang), sn = Math.sin(ang);
    const light = tone > 0 ? ['#a6e88a', '#6cc065', '#3f9a4c'] : ['#7acb78', '#4a9a4e', '#2d7040'];
    for (let k = 0; k <= len; k++) {
      const q = k / len;
      const droop = q * q * 3 + sw * q * q * 1.6;
      const hw = wid * Math.pow(Math.sin(Math.PI * Math.pow(q, 0.75)), 0.85);
      const ax = x0 + c * k, ay = y0 + sn * k + droop;
      for (let o = -Math.ceil(hw); o <= Math.ceil(hw); o++) {
        if (Math.abs(o) > hw + 0.3) continue;
        const px = Math.round(ax - sn * o), py = Math.round(ay + c * o);
        const side = o / Math.max(0.5, hw);                      // -1=上側 .. 1=下側
        let col = side < -0.3 ? light[0] : side > 0.35 ? light[2] : light[1];
        if (o === 0 && k > 1 && k < len - 1) col = shade(light[2], 0.1);         // 葉脈
        if (q > 0.88) col = light[1];
        g.fillStyle = T.c(col); g.fillRect(px, py, 1, 1);
        if (rimA > 0 && side < -0.6) { g.fillStyle = `rgba(150,185,255,${rimA})`; g.fillRect(px, py, 1, 1); }
      }
    }
  };
  const rimA = clamp(f.sky.night * 0.55 * (1 - f.vis.gray * 0.5), 0, 0.6);
  const stems: [number, number, number][] = [ // [先端dx, 先端dy, 位相]
    [-14, -27, 0.3], [-7, -34, 1.2], [1, -39, 2.1], [10, -32, 3.0], [16, -23, 4.1], [-17, -17, 5.0], [6, -24, 5.9],
  ];
  const drawStem = (dx: number, dy: number, sw: number) => {
    g.fillStyle = T.c('#2f6a38');
    const n = 14;
    for (let k = 0; k <= n; k++) {
      const q = k / n;
      g.fillRect(Math.round(cx + dx * q * q + sw * q * q), Math.round(soilY + (dy + 15) * q), 1, 1);
    }
    g.fillStyle = T.c('#58a050');
    for (let k = 0; k <= n; k += 2) { const q = k / n; g.fillRect(Math.round(cx + dx * q * q + sw * q * q) - 1, Math.round(soilY + (dy + 15) * q), 1, 1); }
  };
  // 奥の葉 → 手前の葉の順に描いて重なりを出す
  const order = [1, 5, 3, 0, 2, 4, 6];
  order.forEach((si, layer) => {
    const [dx, dy, ph] = stems[si];
    const sw = Math.sin(t * 0.9 + ph) * 1.1;
    drawStem(dx, dy, sw);
    const tx = cx + dx + sw, ty = b + dy;
    const outward = Math.atan2(dy + 12, dx) ;
    const tone = layer > 3 ? 1 : 0;
    leaf(tx, ty, outward - 0.35, 11, 3.2, tone, sw);
    leaf(tx, ty, outward + 0.55, 9, 2.6, tone, sw);
    // 茎の途中からも小さな葉
    const mx = cx + dx * 0.45 * 0.45 + sw * 0.2, my = soilY + (dy + 15) * 0.45;
    leaf(mx, my, dx > 0 ? -0.2 : Math.PI + 0.2, 7, 2.2, 0, sw * 0.5);
  });
  // 土の上の小さな新芽
  g.fillStyle = T.c('#52a455'); g.fillRect(cx - 5, soilY - 2, 1, 2); g.fillRect(cx - 6, soilY - 3, 1, 1); g.fillRect(cx + 5, soilY - 2, 1, 2);
  // ピンクの花
  const fb = Math.sin(t * 0.8) * 0.5;
  const fx = cx - 3 + Math.round(fb);
  R('#3a7a40', cx - 2, b - 41, 1, 22);
  R('#c85a88', fx - 1, b - 45, 5, 4); R('#e87aa8', fx, b - 46, 3, 5); R('#f7b0cc', fx + 1, b - 46, 1, 2); R('#ffe27a', fx + 1, b - 44, 1, 1);
  R('#a8456c', fx - 1, b - 42, 5, 1);
  // 鉢
  R('#8f4426', cx - 9, b - 13, 19, 4); R('#c4683c', cx - 9, b - 13, 19, 3); R('#e08a58', cx - 9, b - 13, 19, 1);
  R('#3b2a22', cx - 8, b - 14, 17, 2);
  for (let y = 0; y < 10; y++) {
    const half = 7 - Math.floor(y / 3);
    R('#b85a32', cx - half, b - 9 + y, half * 2 + 1, 1);
    R('#d27a4c', cx - half, b - 9 + y, 2, 1);
    R('#8a4222', cx + half - 1, b - 9 + y, 2, 1);
  }
  R('#6d3018', cx - 5, b, 11, 1);

  // マグカップ
  const mx = MUG.x, mb = MUG.base;
  g.fillStyle = 'rgba(40,24,10,0.28)'; ellipse(g, mx + 2, mb + 1, 9, 2);
  R('#c4b49a', mx - 6, mb - 12, 13, 12);
  R('#f4ead6', mx - 5, mb - 11, 11, 10);
  R('#ffffff', mx - 5, mb - 11, 2, 9);
  R('#d96a5c', mx - 5, mb - 7, 11, 2);
  R('#b5483c', mx - 5, mb - 5, 11, 1);
  R('#c4b49a', mx - 5, mb - 1, 11, 1);
  R('#c4b49a', mx + 7, mb - 9, 3, 1); R('#c4b49a', mx + 9, mb - 8, 1, 4); R('#c4b49a', mx + 7, mb - 4, 3, 1);
  R('#f4ead6', mx + 7, mb - 8, 2, 1); R('#f4ead6', mx + 8, mb - 7, 1, 3);
  R('#4a2e22', mx - 5, mb - 12, 11, 2); R('#7a4a30', mx - 4, mb - 12, 9, 1);
  // コーヒーの水面のつや
  R('#9a6a48', mx - 3, mb - 12, 3, 1); R('#5a3a28', mx + 2, mb - 12, 3, 1);
  // 湯気: 小さな粒が重なり、ゆらぎながら広がって消える (寒いほど濃い)
  const cold = clamp((22 - w.temp) / 24, 0.35, 1);
  const wind = f.vis.wind;
  for (let i = 0; i < 16; i++) {
    const ph = (t * 0.3 + i / 16 + hash(i * 3.7) * 0.05) % 1;
    const y = mb - 14 - ph * 26;
    const wob = Math.sin(ph * 6 + i * 1.9 + t * 0.7) * (1.2 + ph * 3.4) + Math.sin(ph * 2.4 + i) * ph * 2;
    const x = mx - 2 + ((i * 5) % 7 - 3) * 0.7 + wob + wind * ph * 1.4;
    const size = ph < 0.25 ? 1 : ph < 0.6 ? 2 : 3;
    g.globalAlpha = Math.sin(Math.PI * Math.pow(ph, 0.7)) * 0.2 * cold;
    g.fillStyle = '#fff8ee';
    g.fillRect(Math.round(x) - (size >> 1), Math.round(y), size, size);
    if (size > 1) { g.globalAlpha *= 0.55; g.fillRect(Math.round(x) - size, Math.round(y) + 1, size * 2, Math.max(1, size - 1)); }
  }
  g.globalAlpha = 1;
}

/** 夜の縁光: 月・街明かりが窓枠の内側や小物の輪郭にうっすら青白く当たる */
export function drawRimLight(f: FrameCtx) {
  const { g, sky, vis } = f;
  const a = clamp(sky.night * 0.5 * (1 - vis.gray * 0.45) * (1 - vis.fog * 0.3), 0, 0.5);
  if (a < 0.02) return;
  const C = (al: number) => `rgba(150,185,255,${(a * al).toFixed(3)})`;
  const r = (al: number, x: number, y: number, w: number, h: number) => { g.fillStyle = C(al); g.fillRect(x, y, w, h); };
  // 窓枠の内側のへり (ガラス側に面した角と、窓台の上面)
  for (const p of PANES) {
    r(0.9, p.x0 + 3, p.y1 - 4, p.x1 - p.x0 - 6, 1);          // 窓台側の面のへり
    r(0.6, p.x1 - 3, p.y0 + 3, 1, p.y1 - p.y0 - 6);           // 右の見込み面
    r(0.45, p.x0 + 3, p.y0 + 3, 1, p.y1 - p.y0 - 6);
  }
  r(0.7, MX0, 0, 1, 190); r(0.5, 12, MY0, 360, 1);          // 方立・無双の縁
  r(0.9, 0, SILL_Y, BW, 1);                                  // 窓台の手前の角
  r(0.5, 0, 204, BW, 1);                                     // カウンターの奥の縁
  r(0.6, 0, 222, BW, 1);                                     // 天板の手前の縁
  // 鉢: 縁と左肩
  const cx = PLANT.x, b = PLANT.base;
  r(1, cx - 9, b - 13, 19, 1); r(0.7, cx - 9, b - 12, 1, 3);
  for (let y = 0; y < 8; y++) r(0.55, cx - (7 - Math.floor(y / 3)), b - 9 + y, 1, 1);
  // マグ: 縁・左のふち・取っ手の上
  const mx = MUG.x, mb = MUG.base;
  r(1, mx - 6, mb - 12, 13, 1); r(0.7, mx - 6, mb - 11, 1, 10); r(0.8, mx + 7, mb - 9, 3, 1);
  // ノート: 上辺・左辺・ペン
  r(0.9, 232, 211, 30, 1); r(0.6, 232, 212, 1, 8); r(0.8, 244, 208, 14, 1);
}

/** 暗がり・ランプ光・ビネット */
export function drawRoomOverlay(f: FrameCtx) {
  const { g, sky } = f;
  if (!vigCv) {
    vigCv = document.createElement('canvas'); vigCv.width = BW; vigCv.height = BH;
    const c = vigCv.getContext('2d')!;
    const gr = c.createRadialGradient(BW / 2, BH * 0.46, BH * 0.38, BW / 2, BH * 0.46, BW * 0.66);
    gr.addColorStop(0, 'rgba(12,6,2,0)'); gr.addColorStop(1, 'rgba(12,6,2,0.5)');
    c.fillStyle = gr; c.fillRect(0, 0, BW, BH);
  }
  g.drawImage(vigCv, 0, 0);
  if (sky.night > 0.1) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    const lamp = g.createRadialGradient(MUG.x - 6, 205, 4, MUG.x - 6, 205, 70);
    lamp.addColorStop(0, `rgba(255,170,90,${0.2 * sky.night})`); lamp.addColorStop(1, 'rgba(255,170,90,0)');
    g.fillStyle = lamp; g.fillRect(0, 150, BW, 90);
    g.restore();
  }
}
