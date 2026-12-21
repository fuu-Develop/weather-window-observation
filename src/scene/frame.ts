import { FrameCtx, BW, BH, PANES, MX0, MX1, MY0, MY1 } from './core';
import { clamp, hash, hash2, mixHex, shade } from '../util';
import { S, hiCanvas, blit } from '../gfx/hires';
import { drawSillSnow } from './snowcover';
import { drawProps, PLANT, MUG } from './props';

export const SILL_Y = 190;
export { PLANT, MUG };

let frontCv: HTMLCanvasElement | null = null;
let frontKey = '';
let vigCv: HTMLCanvasElement | null = null;

const r2 = (v: number) => Math.round(v * 2) / 2;

function rrect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** 窓枠の木の色。部屋側らしく落ち着いた暗めのトーンに (夜はさらに沈めてシルエット寄り)。
 *  ハイライトは地色に寄せ、外の景色より目立たないようにする */
function woodPalette(night: number) {
  const k = 0.2 + night * 0.36;
  const D = (c: string) => shade(c, -k);
  const base = '#8d5c36';
  return {
    D,
    base: D(base), mid: D('#7a4e2e'), dark: D('#4e311c'),
    light: D(mixHex(base, '#b57d49', 0.5)), hi: D(mixHex(base, '#d09a5e', 0.42)),
  };
}

function bakeFront(f: FrameCtx) {
  const T = f.it;
  const night = f.sky.night;
  if (!frontCv) frontCv = hiCanvas(BW, BH).cv;
  const g = frontCv.getContext('2d')!;
  g.setTransform(S, 0, 0, S, 0, 0);
  g.clearRect(0, 0, BW, BH);
  const WOOD = woodPalette(night);
  const D = WOOD.D;
  const R = (c: string, x: number, y: number, w: number, h: number) => { g.fillStyle = T.c(c); g.fillRect(x, y, w, h); };
  const RA = (c: string, a: number, x: number, y: number, w: number, h: number) => { g.globalAlpha = a; R(c, x, y, w, h); g.globalAlpha = 1; };

  // ── 窓枠 ──
  R(WOOD.base, 0, 0, BW, 200);
  // 木目: 半ドット幅の細い線を薄く重ねる (横: 上下の桟 / 縦: 左右・方立)
  for (let i = 0; i < 620; i++) {
    const hz = hash(i * 1.7) > 0.5;
    const c = hash(i * 9.9) > 0.5 ? WOOD.dark : WOOD.light;
    const a = 0.3 + hash(i * 4.3) * 0.35;
    if (hz) {
      const y = hash(i * 3.3) > 0.5 ? r2(hash(i * 5.1) * 12) : 190 + r2(hash(i * 5.1) * 10);
      const x = r2(hash(i * 7.7) * BW), l = 6 + Math.floor(hash(i * 2.9) * 26);
      RA(c, a, x, y, l, 0.5);
    } else {
      const left = hash(i * 3.1) > 0.5;
      const x = left ? r2(hash(i * 5.7) * 12) : 372 + r2(hash(i * 5.7) * 12);
      const y = Math.floor(hash(i * 7.3) * 190), l = 6 + Math.floor(hash(i * 2.3) * 24);
      RA(c, a, x, y, 0.5, l);
    }
  }
  for (let i = 0; i < 60; i++) {
    const c = hash(i * 4.4) > 0.5 ? WOOD.dark : WOOD.light;
    RA(c, 0.4, MX0 + r2(hash(i * 6.6) * 8), Math.floor(hash(i * 8.8) * 190), 0.5, 5 + Math.floor(hash(i) * 20));
  }
  // 外周のふち (ハイライトはごく控えめ)
  RA(WOOD.light, 0.7, 0, 0, BW, 0.5); RA(WOOD.light, 0.7, 0, 0, 0.5, 200);
  R(WOOD.dark, BW - 0.5, 0, 0.5, 200);
  // ガラスを抜く
  for (const p of PANES) g.clearRect(p.x0, p.y0, p.x1 - p.x0, p.y1 - p.y0);
  // 窓枠の内側のモールディング
  for (const p of PANES) {
    R(WOOD.dark, p.x0 - 1, p.y0 - 1, p.x1 - p.x0 + 2, 1);
    R(WOOD.dark, p.x0 - 1, p.y0, 1, p.y1 - p.y0);
    R(WOOD.light, p.x0, p.y1, p.x1 - p.x0, 0.5);
    R(WOOD.light, p.x1, p.y0, 0.5, p.y1 - p.y0);
    R(WOOD.mid, p.x0 - 2, p.y0 - 2, p.x1 - p.x0 + 4, 1);
    R(WOOD.mid, p.x0 - 2, p.y0 - 1, 1, p.y1 - p.y0 + 2);
    // 見込み面 (窓枠の厚み): 半ドット刻みの段で面をなめらかに。隅は留め継ぎ
    const W3 = p.x1 - p.x0, H3 = p.y1 - p.y0;
    const bot = ['#d2aa74', '#bd8e58', '#a27346', '#8a5f38'].map(D), side = ['#4a3019', '#573820', '#664327', '#704a2b'].map(D);
    const rgt = ['#a77a4a', '#98703f', '#886438', '#7a5a34'].map(D), top = ['#2a1a0d', '#36230f', '#46301a', '#52361c'].map(D);
    for (let i = 0; i < 6; i++) { const q = Math.min(3, Math.floor(i / 1.5)); R(bot[q], p.x0 + i * 0.5, p.y1 - 0.5 - i * 0.5, W3 - i, 0.5); }
    for (let i = 0; i < 6; i++) { const q = Math.min(3, Math.floor(i / 1.5)); R(rgt[q], p.x1 - 0.5 - i * 0.5, p.y0 + i * 0.5, 0.5, H3 - i); }
    for (let i = 0; i < 6; i++) { const q = Math.min(3, Math.floor(i / 1.5)); R(side[q], p.x0 + i * 0.5, p.y0 + i * 0.5, 0.5, H3 - i); }
    for (let i = 0; i < 6; i++) { const q = Math.min(3, Math.floor(i / 1.5)); R(top[q], p.x0 + i * 0.5, p.y0 + i * 0.5, W3 - i, 0.5); }
    // 見込み面の木目
    for (let i = 0; i < 16; i++) {
      RA(shade(top[1], 0.12), 0.7, p.x0 + 3 + Math.floor(hash(i * 3.1 + p.x0) * (W3 - 8)), p.y0 + (i % 3) * 0.5, 4 + (i % 5), 0.5);
      RA(shade(bot[1], -0.14), 0.7, p.x0 + 3 + Math.floor(hash(i * 5.3 + p.y0) * (W3 - 10)), p.y1 - 0.5 - (i % 3) * 0.5, 5 + (i % 4), 0.5);
    }
    // 障子(サッシ)の影がガラスに落ちる: 縁へ向かってなだらかに薄れる
    for (let i = 0; i < 8; i++) {
      g.fillStyle = `rgba(20,12,6,${(0.3 * (1 - i / 8)).toFixed(3)})`;
      g.fillRect(p.x0 + 3, p.y0 + 3 + i * 0.5, W3 - 6, 0.5);
      g.fillRect(p.x0 + 3 + i * 0.5, p.y0 + 3, 0.5, H3 - 6);
    }
    // 下の窓台の面に映る反射 (控えめ)
    g.fillStyle = 'rgba(255,240,200,0.10)'; g.fillRect(p.x0 + 3, p.y1 - 5, W3 - 6, 0.5);
  }
  // 方立のハイライト (抑えめ)
  RA(WOOD.hi, 0.55, MX0, 0, 0.5, 190); R(WOOD.dark, MX1 - 0.5, 0, 0.5, 190);
  RA(WOOD.hi, 0.55, 12, MY0, 360, 0.5); R(WOOD.dark, 12, MY1 - 0.5, 360, 0.5);
  drawCrescent(g, T, night);
  // 釘/ビス
  for (const [x, y] of [[5, 5], [378, 5], [5, 180], [378, 180]]) {
    g.fillStyle = T.c(WOOD.dark); g.beginPath(); g.arc(x + 1, y + 1, 1.15, 0, Math.PI * 2); g.fill();
    RA(WOOD.hi, 0.6, x + 0.2, y + 0.2, 0.7, 0.5);
  }

  // ── 窓台 (下桟) ──
  const CD = (c: string) => shade(c, -(0.05 + night * 0.22));
  RA(WOOD.hi, 0.6, 0, SILL_Y, BW, 0.5);
  R(WOOD.light, 0, SILL_Y + 0.5, BW, 3.5);
  R(WOOD.base, 0, SILL_Y + 4, BW, 6);
  R(WOOD.dark, 0, SILL_Y + 9, BW, 1);
  for (let i = 0; i < 130; i++) RA(hash(i * 3.3) > 0.5 ? WOOD.dark : WOOD.hi, 0.4, r2(hash(i * 5.7) * BW), SILL_Y + 1 + r2(hash(i * 2.3) * 8), 4 + Math.floor(hash(i) * 12), 0.5);

  // ── 出窓カウンター ──
  R(CD('#6d4527'), 0, 200, BW, 4);
  R(CD('#b8814c'), 0, 204, BW, 18);
  for (let y = 204; y < 222; y += 0.5) {
    const seam = (y - 204) % 6 === 5;
    if (seam) { R(CD('#8e5e34'), 0, y, BW, 0.5); continue; }
    for (let x = 0; x < BW; x += 1) {
      if (hash(x * 0.37 + y * 11.3) > 0.97) RA(hash(x + y) > 0.5 ? CD('#a56f3e') : CD('#cc9560'), 0.75, x, y, 3 + Math.floor(hash(x) * 6), 0.5);
    }
  }
  for (const sx of [96, 205, 301]) R(CD('#8e5e34'), sx, 204, 0.5, 18);
  R(CD('#caa070'), 0, 222, BW, 0.5);
  R(CD('#d6a977'), 0, 223, BW, 2);
  R(CD('#8a5a32'), 0, 225, BW, 12);
  R(CD('#6f4626'), 0, 237, BW, 3);
  for (let i = 0; i < 140; i++) RA(hash(i * 3.3) > 0.5 ? CD('#6f4626') : CD('#9a6a3e'), 0.7, r2(hash(i * 5.7) * BW), 226 + r2(hash(i * 2.3) * 10), 6 + Math.floor(hash(i) * 20), 0.5);
  // 天板に落ちる窓の影 (なだらかに)
  for (let i = 0; i < 10; i++) { g.fillStyle = `rgba(30,18,8,${(0.26 * (1 - i / 10)).toFixed(3)})`; g.fillRect(0, 204 + i * 0.5, BW, 0.5); }

}

/** クレセント錠: 台座・ビス・三日月のフック・球のつまみ。金属は控えめなグラデーションで、1ドット線のギザつきなし */
function drawCrescent(g: CanvasRenderingContext2D, T: { c(h: string): string }, night: number) {
  // 控えめなブロンズ寄りの真鍮グレー。ハイライトは弱め
  const BR: Record<string, string> = {
    '#cdb560': '#a39878', '#b09a48': '#8b7f5e', '#7e6a2c': '#5f553c', '#4f4018': '#3c3524',
    '#e8d890': '#bdb18a', '#5c4a1c': '#463e2a', '#2e260c': '#26210f', '#d0b862': '#a49a74',
    '#a88f3e': '#857a58', '#6c5a22': '#52492f', '#c9b26a': '#9c9170', '#efe2a0': '#c4b88f', '#b39a48': '#8d8161', '#5e4d1c': '#453d29',
  };
  const M = (c: string) => T.c(shade(BR[c] ?? c, -(0.1 + night * 0.38)));
  const x0 = MX0;
  // 以前の半分以下の大きさにして方立(柱)の上に収める (全体の中心 → 方立の中心)
  g.save();
  g.translate((MX0 + MX1) / 2, 131);
  g.scale(0.5, 0.5);
  g.translate(-(x0 - 2.5), -131);
  // 木の面に落ちる影
  g.fillStyle = 'rgba(30,18,8,0.30)';
  rrect(g, x0 - 0.5, 124.5, 11.5, 15, 1.6); g.fill();
  // 台座
  const pg = g.createLinearGradient(x0, 0, x0 + 10, 0);
  pg.addColorStop(0, M('#cdb560')); pg.addColorStop(0.5, M('#b09a48')); pg.addColorStop(1, M('#7e6a2c'));
  g.fillStyle = M('#4f4018'); rrect(g, x0 - 1, 122.8, 12, 15.4, 1.8); g.fill();
  g.fillStyle = pg; rrect(g, x0 - 0.5, 123.4, 11, 14.2, 1.4); g.fill();
  g.fillStyle = 'rgba(255,240,170,0.28)'; g.fillRect(x0 + 0.3, 123.6, 9.6, 0.5); g.fillRect(x0 - 0.2, 124, 0.5, 12);
  g.fillStyle = 'rgba(40,30,8,0.35)'; g.fillRect(x0 + 0.5, 137, 9.6, 0.5); g.fillRect(x0 + 10, 124.6, 0.5, 12.4);
  // ビス: 円と十字の溝
  for (const [sx, sy] of [[x0 + 3, 127], [x0 + 8, 134]]) {
    const sg = g.createRadialGradient(sx - 0.3, sy - 0.3, 0.1, sx, sy, 1.4);
    sg.addColorStop(0, M('#e8d890')); sg.addColorStop(1, M('#5c4a1c'));
    g.fillStyle = sg; g.beginPath(); g.arc(sx, sy, 1.35, 0, Math.PI * 2); g.fill();
    g.fillStyle = M('#2e260c'); g.fillRect(sx - 1, sy - 0.2, 2, 0.4); g.fillRect(sx - 0.2, sy - 1, 0.4, 2);
  }
  // 三日月のフック (外側の楕円 − 内側の楕円) を別キャンバスで抜いてから貼る
  // 縮小して貼るので、作業キャンバスは 2 倍の密度で作る
  const LS = S * 2;
  const lc = document.createElement('canvas'); lc.width = 30 * LS; lc.height = 30 * LS;
  const lg = lc.getContext('2d')!; lg.scale(LS, LS);
  const ox = x0 - 14, oy = 116;                     // lc の原点 (論理座標)
  const ex = (cx: number, cy: number, rx: number, ry: number) => { lg.beginPath(); lg.ellipse(cx - ox, cy - oy, rx, ry, 0, 0, Math.PI * 2); };
  const mg = lg.createLinearGradient(0, 120 - oy, 0, 142 - oy);
  mg.addColorStop(0, M('#e8d890')); mg.addColorStop(0.3, M('#d0b862')); mg.addColorStop(0.65, M('#a88f3e')); mg.addColorStop(1, M('#6c5a22'));
  lg.fillStyle = mg; ex(x0 + 1, 131, 12, 10.5); lg.fill();
  lg.globalCompositeOperation = 'destination-out'; ex(x0 + 4, 129, 9.6, 8); lg.fill();
  lg.globalCompositeOperation = 'source-atop';
  // 外周: 上側のやわらかなハイライト / 下側の暗い縁
  lg.lineWidth = 0.55;
  lg.strokeStyle = 'rgba(255,244,190,0.38)';
  lg.beginPath(); lg.ellipse(x0 + 1 - ox, 131 - oy, 11.6, 10.1, 0, Math.PI * 0.95, Math.PI * 1.55); lg.stroke();
  lg.strokeStyle = 'rgba(40,28,6,0.5)';
  lg.beginPath(); lg.ellipse(x0 + 1 - ox, 131 - oy, 11.7, 10.3, 0, Math.PI * 0.15, Math.PI * 0.85); lg.stroke();
  lg.strokeStyle = 'rgba(50,36,8,0.4)';
  lg.beginPath(); lg.ellipse(x0 + 4 - ox, 129 - oy, 9.9, 8.3, 0, Math.PI * 0.5, Math.PI * 1.5); lg.stroke();
  lg.globalCompositeOperation = 'source-over';
  g.imageSmoothingEnabled = true;
  g.drawImage(lc, ox, oy, 30, 30);
  g.imageSmoothingEnabled = false;
  // 軸とつまみ (球)
  g.fillStyle = M('#c9b26a'); rrect(g, x0 + 2.6, 127.6, 5.6, 3.4, 1); g.fill();
  g.fillStyle = 'rgba(255,244,190,0.3)'; g.fillRect(x0 + 3, 127.9, 5, 0.5);
  const kx = x0 - 8.5, ky = 137.5;
  const kg = g.createRadialGradient(kx - 0.9, ky - 0.9, 0.2, kx, ky, 3);
  kg.addColorStop(0, M('#efe2a0')); kg.addColorStop(0.55, M('#b39a48')); kg.addColorStop(1, M('#5e4d1c'));
  g.fillStyle = kg; g.beginPath(); g.arc(kx, ky, 2.7, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(kx - 1.4, ky - 1.5, 0.9, 0.5);
  g.fillStyle = `rgba(150,195,255,${(0.35 - night * 0.1).toFixed(2)})`; g.fillRect(kx + 0.5, ky + 0.8, 0.5, 0.5);
  g.restore();
}

function ellipse(g: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number) {
  g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fill();
}

export function drawFrameBack(f: FrameCtx) {
  const { g, it } = f;
  const key = it.key + '|' + Math.round(f.sky.night * 12);
  if (!frontCv || frontKey !== key) { bakeFront(f); frontKey = key; }
  blit(g, frontCv!);
  drawSillSnow(f);
}

/** カウンター上のこもの (props.ts: 季節のこもの・置き時計・マグ・ノート・てるてる坊主) */
export function drawCounterItems(f: FrameCtx) { drawProps(f); }

/** 夜の縁光: 月・街明かりが窓枠の内側や小物の輪郭にうっすら青白く当たる */
export function drawRimLight(f: FrameCtx) {
  const { g, sky, vis } = f;
  const a = clamp(sky.night * 0.5 * (1 - vis.gray * 0.45) * (1 - vis.fog * 0.3), 0, 0.5);
  if (a < 0.02) return;
  const C = (al: number) => `rgba(150,185,255,${(a * al).toFixed(3)})`;
  const r = (al: number, x: number, y: number, w: number, h: number) => { g.fillStyle = C(al); g.fillRect(x, y, w, h); };
  const H = 0.5;
  for (const p of PANES) {
    r(0.9, p.x0 + 3, p.y1 - 4, p.x1 - p.x0 - 6, H);
    r(0.6, p.x1 - 3, p.y0 + 3, H, p.y1 - p.y0 - 6);
    r(0.45, p.x0 + 3, p.y0 + 3, H, p.y1 - p.y0 - 6);
  }
  r(0.7, MX0, 0, H, 190); r(0.5, 12, MY0, 360, H);
  r(0.9, 0, SILL_Y, BW, H);
  r(0.5, 0, 204, BW, H);
  r(0.6, 0, 222, BW, H);
}

/** 暗がり・ランプ光・ビネット */
export function drawRoomOverlay(f: FrameCtx) {
  const { g, sky } = f;
  if (!vigCv) {
    const h = hiCanvas(BW, BH); vigCv = h.cv;
    const c = h.g;
    const gr = c.createRadialGradient(BW / 2, BH * 0.46, BH * 0.38, BW / 2, BH * 0.46, BW * 0.66);
    gr.addColorStop(0, 'rgba(12,6,2,0)'); gr.addColorStop(1, 'rgba(12,6,2,0.5)');
    c.fillStyle = gr; c.fillRect(0, 0, BW, BH);
  }
  blit(g, vigCv);
  if (sky.night > 0.1) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    const lamp = g.createRadialGradient(MUG.x - 6, 205, 4, MUG.x - 6, 205, 70);
    lamp.addColorStop(0, `rgba(255,170,90,${0.2 * sky.night})`); lamp.addColorStop(1, 'rgba(255,170,90,0)');
    g.fillStyle = lamp; g.fillRect(0, 150, BW, 90);
    g.restore();
  }
}
