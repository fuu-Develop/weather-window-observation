/**
 * 細線で構造を描くランドマーク (ハーフドット単位)。
 * 東京タワー / 五重塔 / 大鳥居 / 赤瓦とシーサー。
 */
import { Px, Ctx, Col, sh, thickLine } from './px';
import { LandmarkSpec } from '../data/prefectureData';
import { hash2 } from '../util';

const num = (o: LandmarkSpec['o'], k: string, d: number) => (o && typeof o[k] === 'number' ? (o[k] as number) : d);
const flag = (o: LandmarkSpec['o'], k: string) => !!(o && o[k]);

interface Env { g: Ctx; px: Px; night: number; lit: (x: number, y: number, w?: number, h?: number, c?: string) => void }

export function mkEnv(g: Ctx, col: Col, night: number): Env {
  const px = new Px(g, col);
  const lit = (x: number, y: number, w = 0.5, h = 0.5, c = '#ffd890') => {
    if (night < 0.35) return;
    g.globalAlpha = Math.min(1, 0.95 * night);
    g.fillStyle = c; g.fillRect(Math.round(x * 2) / 2, Math.round(y * 2) / 2, w, h);
    g.globalAlpha = 1;
  };
  return { g, px, night, lit };
}

/* ───────── 東京タワー (格子の骨組み + 赤白の縞 + 展望台) ───────── */
export function towerTokyo(e: Env, l: LandmarkSpec, cx: number, base: number) {
  const { px, lit } = e;
  const [c1, c2, c3] = l.c;
  const H = num(l.o, 'h', 58);
  const W = (t: number) => (t < 0.8 ? 0.6 + 6.9 * Math.pow(1 - t / 0.8, 2.15) : 0.5);        // 半幅
  const Y = (t: number) => base - H * t;
  const bands = (t: number) => (t > 0.5 && Math.floor(t * 26) % 2 === 0) || (t > 0.18 && t < 0.4 && Math.floor(t * 26) % 2 === 1) ? c2 : c1;
  // 脚元の台座
  px.rect(sh(c3, -0.4), cx - 9, base - 0.5, 18, 1);
  // 4 本の脚 → 格子 (半ドット行ごとに左右の縁と X 筋かい)
  const rows = Math.round(H * 0.8 * 2);
  for (let r = 0; r < rows; r++) {
    const t = r / 2 / H;
    const w = W(t), y = Y(t) - 0.5;
    const sec = bands(t);
    px.rect(sh(sec, 0.12), cx - w - 0.5, y, 0.5);                    // 左の縁 (受光)
    px.rect(sh(sec, -0.28), cx + w, y, 0.5);                          // 右の縁 (影)
    if (t < 0.2) {                                                      // 脚: 内側の縁も (アーチ)
      const w2 = w * 0.62;
      px.rect(sh(sec, 0.05), cx - w2, y, 0.5); px.rect(sh(sec, -0.2), cx + w2 - 0.5, y, 0.5);
    }
  }
  // アーチ
  px.curve(c1, cx - W(0.01) * 0.62, base - 0.5, cx, Y(0.14) - 1.5, cx + W(0.01) * 0.62, base - 0.5, 0.5);
  // 水平の梁と X の筋かい
  const rings = [0.07, 0.17, 0.27, 0.36, 0.45, 0.55, 0.64, 0.72, 0.78];
  for (let k = 0; k < rings.length; k++) {
    const t0 = k === 0 ? 0 : rings[k - 1], t1 = rings[k];
    const w0 = W(t0), w1 = W(t1), y0 = Y(t0), y1 = Y(t1);
    const sec = bands((t0 + t1) / 2);
    px.rect(sec, cx - w1, y1, w1 * 2 + 0.5, 0.5);
    if (t0 > 0.12 || k > 0) {
      px.line(sh(sec, -0.05), cx - w0, y0, cx + w1, y1, 0.5);
      px.line(sh(sec, -0.18), cx + w0, y0, cx - w1, y1, 0.5);
    } else {
      px.line(sh(sec, -0.05), cx - w0, y0, cx - w0 * 0.62, y1 + 2, 0.5);
      px.line(sh(sec, -0.18), cx + w0, y0, cx + w0 * 0.62, y1 + 2, 0.5);
    }
  }
  // 展望台 (大・小) と窓の灯り
  const deck = (t: number, hw: number, hh: number) => {
    const y = Y(t);
    px.rect(sh(c1, -0.1), cx - hw, y - hh, hw * 2, hh);
    px.rect(sh(c2, 0.0), cx - hw, y - hh, hw * 2, 0.5);
    px.rect(sh(c3, -0.25), cx - hw, y - 0.5, hw * 2, 0.5);
    px.rect(sh(c1, 0.2), cx - hw, y - hh + 0.5, 1, hh - 1);
    for (let k = 0; k < hw * 2 - 1; k += 1) { px.rect('#2c3446', cx - hw + 0.5 + k, y - hh + 1, 0.5, Math.max(0.5, hh - 1.8)); lit(cx - hw + 0.5 + k, y - hh + 1, 0.5, Math.max(0.5, hh - 1.8)); }
    px.rect(sh(c3, -0.1), cx - hw - 0.5, y, hw * 2 + 1, 0.5);
  };
  deck(0.45, W(0.45) + 2.6, 2.6);
  deck(0.72, W(0.72) + 1.4, 1.6);
  // 上部の鉄塔・アンテナ (赤白の縞)
  for (let r = 0; r < Math.round(H * 0.2 * 2); r++) {
    const t = 0.78 + r / 2 / H, y = Y(t) - 0.5;
    px.rect(Math.floor(r / 5) % 2 ? c2 : c1, cx - 0.5 + (t > 0.88 ? 0.25 : 0), y, t > 0.88 ? 0.5 : 1.0, 0.5);
  }
  px.rect('#ffffff', cx, Y(1) - 1, 0.5, 1);
  if (e.night > 0.4) { e.g.globalAlpha = 0.5 * e.night; px.rect('#ff5a4a', cx - 0.5, Y(1) - 2, 1, 1); e.g.globalAlpha = 1; }
  // 夜のライトアップ (橙色の光)
  if (e.night > 0.35) {
    e.g.globalAlpha = 0.13 * e.night; e.g.fillStyle = '#ffb060';
    e.g.beginPath(); e.g.moveTo(cx - 9, base); e.g.lineTo(cx - 0.6, Y(0.82)); e.g.lineTo(cx + 0.6, Y(0.82)); e.g.lineTo(cx + 9, base); e.g.closePath(); e.g.fill();
    e.g.globalAlpha = 1;
  }
}

/* ───────── 五重塔 (反りのある屋根・斗栱・相輪) ───────── */
export function pagodaFine(e: Env, l: LandmarkSpec, cx: number, base: number) {
  const { px, lit } = e;
  const [c1, c2, c3] = l.c;           // 壁(朱) / 屋根(鼠) / 金具
  const n = num(l.o, 'tiers', 5);
  // 基壇
  px.poly(sh('#8a8478', -0.1), [[cx - 9, base], [cx + 9, base], [cx + 8, base - 1.5], [cx - 8, base - 1.5]]);
  px.rect(sh('#a39c8e', 0.1), cx - 8, base - 1.5, 16, 0.5);
  let y = base - 1.5;
  for (let i = 0; i < n; i++) {
    const hw = 4.9 - i * 0.62;
    const wh = i === 0 ? 4.2 : 3.4;
    const rw = hw + 3.7 - i * 0.18;
    // 壁と柱
    px.rect(c1, cx - hw, y - wh, hw * 2, wh);
    px.rect(sh(c1, 0.16), cx - hw, y - wh, 0.9, wh);
    px.rect(sh(c1, -0.32), cx + hw - 1.2, y - wh, 1.2, wh);
    for (let k = -hw + 1.5; k < hw - 0.5; k += 1.5) px.rect(sh(c1, -0.25), cx + k, y - wh, 0.5, wh);
    px.rect('#26201c', cx - hw * 0.45, y - wh + 1, hw * 0.9, wh - 1.6);
    lit(cx - hw * 0.45, y - wh + 1, hw * 0.9, wh - 1.6);
    px.rect(sh(c3, -0.2), cx - hw, y - wh, hw * 2, 0.5);                // 長押
    // 屋根: 反りを持つ輪郭 (下が広く、上へ凹曲線で細る)
    const rh = 3.1 - i * 0.1, rows = Math.round(rh * 2);
    for (let r = 0; r < rows; r++) {
      const u = r / rows;                                                   // 0:軒先 → 1:棟
      const half = hw * 0.5 + (rw - hw * 0.5) * Math.pow(1 - u, 1.65);
      const yy = y - wh - 0.5 - r / 2;
      const tone = u < 0.2 ? sh(c2, -0.32) : u < 0.55 ? sh(c2, -0.1) : sh(c2, 0.12);
      px.rect(tone, cx - half, yy, half * 2, 0.5);
      px.rect(sh(c2, 0.28), cx - half, yy, Math.min(1.4, half), 0.5);        // 左の受光
      if (u > 0.2 && u < 0.9 && r % 2 === 0) px.rect(sh(c2, -0.36), cx - half + 1, yy, half * 2 - 2, 0.25);   // 瓦の筋
    }
    // 軒の反り上がり (先端が少し跳ねる) と垂木
    px.rect(sh(c2, -0.28), cx - rw - 0.5, y - wh - 1.5, 1, 1);
    px.rect(sh(c2, -0.28), cx + rw - 0.5, y - wh - 1.5, 1, 1);
    px.rect(sh(c2, -0.5), cx - rw + 0.5, y - wh - 0.5, rw * 2 - 1, 0.5);
    for (let k = -rw + 1; k < rw; k += 1) px.rect(sh(c1, -0.4), cx + k, y - wh, 0.5, 0.5);  // 軒下の斗栱
    y -= wh + rh + 0.4;
  }
  // 相輪 (露盤・九輪・水煙・宝珠)
  px.rect(c3, cx - 1.2, y - 0.5, 2.4, 0.5);
  px.rect(sh(c3, -0.3), cx - 0.25, y - 8.5, 0.5, 8);
  for (let k = 0; k < 7; k++) px.rect(k % 2 ? c3 : sh(c3, 0.15), cx - 1.0 + (k > 4 ? 0.4 : 0), y - 1.5 - k * 1.0, 2.0 - (k > 4 ? 0.8 : 0), 0.5);
  px.poly(c3, [[cx, y - 11.4], [cx + 1.2, y - 9.2], [cx, y - 8.4], [cx - 1.2, y - 9.2]]);
  px.rect('#ffffff', cx - 0.25, y - 11.9, 0.5, 0.5);
}

/* ───────── 大鳥居 (笠木の反り・島木・貫・額束) ───────── */
export function toriiFine(e: Env, l: LandmarkSpec, cx: number, base: number) {
  const { px, lit, g } = e;
  const [c1, c2, c3] = l.c;
  const tall = flag(l.o, 'tall');
  if (!tall) {
    // 海面と映りこみ
    g.globalAlpha = 0.55;
    px.rect('#6f9cc2', cx - 22, base + 0.5, 44, 4);
    g.globalAlpha = 0.28;
    px.poly(c1, [[cx - 9.6, base + 0.5], [cx - 7.8, base + 0.5], [cx - 7.6, base + 5], [cx - 9.4, base + 5]]);
    px.poly(c1, [[cx + 7.6, base + 0.5], [cx + 9.4, base + 0.5], [cx + 9.6, base + 5], [cx + 7.8, base + 5]]);
    g.globalAlpha = 0.7;
    for (let k = 0; k < 9; k++) px.rect('#cfe4f4', cx - 20 + ((k * 5.3) % 40), base + 1 + (k % 4) * 1.1, 3 + (k % 3), 0.5);
    g.globalAlpha = 1;
  }
  const H = tall ? 38 : 19.5;                  // 柱の高さ
  const sp = tall ? 8.6 : 8.2;                 // 柱の間隔 (中心から)
  const pw = tall ? 1.7 : 1.5;                 // 柱の太さ
  const lean = tall ? 0.7 : 0.9;
  const pillar = (x: number, back: boolean) => {
    const top = base - H, topX = x + (x < cx ? lean : -lean);
    px.poly(back ? sh(c1, -0.05) : c1, [[x - pw / 2, base], [x + pw / 2, base], [topX + pw * 0.4, top], [topX - pw * 0.4, top]]);
    px.poly(sh(c1, 0.22), [[x - pw / 2, base], [x - pw / 2 + 0.5, base], [topX - pw * 0.4 + 0.5, top], [topX - pw * 0.4, top]]);
    px.poly(sh(c1, -0.32), [[x + pw / 2 - 0.5, base], [x + pw / 2, base], [topX + pw * 0.4, top], [topX + pw * 0.4 - 0.5, top]]);
    px.rect(sh(c3, 0.1), x - pw / 2 - 0.5, base - 0.5, pw + 1, 0.5);       // 亀腹 (根元)
  };
  const xs = [cx - sp, cx + sp];
  if (!tall) {
    // 袖柱 (小さな脚) : 主柱の前後に 1 本ずつ
    const sx = [cx - sp - 1.7, cx + sp + 1.7];
    for (const x of sx) { px.poly(sh(c1, -0.08), [[x - 0.6, base], [x + 0.6, base], [x + 0.5, base - 8.6], [x - 0.5, base - 8.6]]); px.rect(sh(c1, 0.2), x - 0.6, base - 8.6, 0.5, 8.6); px.rect(sh(c1, -0.4), x - 0.7, base - 8.9, 1.4, 0.5); }
  }
  for (const x of xs) pillar(x, false);
  // 貫 (下の水平材) : 柱の外へ少しはみ出す
  const nukiY = base - H * (tall ? 0.72 : 0.7);
  px.rect(c1, cx - sp - 1.6, nukiY, sp * 2 + 3.2, 1.0);
  px.rect(sh(c1, 0.2), cx - sp - 1.6, nukiY, sp * 2 + 3.2, 0.5);
  px.rect(sh(c1, -0.35), cx - sp - 1.6, nukiY + 0.5, sp * 2 + 3.2, 0.5);
  // 島木 + 笠木 (両端が反り上がる)
  const ty = base - H;
  const w = sp + (tall ? 5.0 : 4.6);
  const shim = (cc: string) => px.poly(cc, [[cx - w + 1, ty - 0.2], [cx + w - 1, ty - 0.2], [cx + w - 1.6, ty + 1.6], [cx - w + 1.6, ty + 1.6]]);
  shim(sh(c1, -0.08));
  px.rect(sh(c1, 0.18), cx - w + 1, ty - 0.2, w * 2 - 2, 0.5);
  // 笠木: 中央は低く、端が高く反る
  const kas = [] as [number, number][];
  const kasB = [] as [number, number][];
  const N = 12;
  for (let k = 0; k <= N; k++) {
    const u = k / N * 2 - 1;                                       // -1..1
    kas.push([cx + u * (w + 0.4), ty - 1.2 - Math.pow(Math.abs(u), 2.4) * (tall ? 2.0 : 1.6)]);
  }
  for (let k = N; k >= 0; k--) {
    const u = k / N * 2 - 1;
    kasB.push([cx + u * (w - 0.8), ty - 0.2 - Math.pow(Math.abs(u), 2.4) * (tall ? 1.4 : 1.1)]);
  }
  px.poly(tall ? sh(c3, 0.02) : sh(c1, -0.02), [...kas, ...kasB]);
  // 笠木の上面 (黒)
  const cap = [] as [number, number][];
  for (let k = 0; k <= N; k++) { const u = k / N * 2 - 1; cap.push([cx + u * (w + 0.4), ty - 1.2 - Math.pow(Math.abs(u), 2.4) * (tall ? 2.0 : 1.6)]); }
  for (let k = N; k >= 0; k--) { const u = k / N * 2 - 1; cap.push([cx + u * (w + 0.1), ty - 0.5 - Math.pow(Math.abs(u), 2.4) * (tall ? 2.0 : 1.6)]); }
  px.poly(tall ? '#0d0d12' : '#2a2224', cap);
  // 額束 (中央の額)
  const pl = tall ? c3 : '#f4ead0';
  px.rect(sh(c1, -0.1), cx - 0.6, ty + 1.6, 1.2, nukiY - ty - 1.6);
  px.rect(tall ? '#d8b86a' : '#1c1618', cx - 1.5, ty + 2.4, 3, 3.6);
  px.rect(pl, cx - 1.0, ty + 2.9, 2.0, 2.6);
  px.rect(tall ? '#1c1618' : '#c8362a', cx - 0.5, ty + 3.4, 1.0, 1.6);
  if (!tall) { lit(cx - sp - 0.5, base - 1, 1, 0.5); lit(cx + sp - 0.5, base - 1, 1, 0.5); }
}

/* ───────── 赤瓦の家とシーサー ───────── */
function shisa(e: Env, x: number, yb: number, s: number) {
  const { px } = e;
  const body = '#c98a54', dk = '#7a4426', mane = '#8e5a32', hl = '#e8b080';
  // 台座
  px.poly('#cfc2a8', [[x - 3.2 * s, yb], [x + 3.2 * s, yb], [x + 2.6 * s, yb - 1.4 * s], [x - 2.6 * s, yb - 1.4 * s]]);
  px.rect('#a89c84', x - 3.2 * s, yb - 0.5, 6.4 * s, 0.5);
  // 体 (座る)
  px.blob(body, x - 0.5 * s, yb - 3.2 * s, 2.7 * s, 2.1 * s, { dark: -0.3, light: 0.18 });
  px.poly(dk, [[x - 3.0 * s, yb - 1.4 * s], [x - 3.8 * s, yb - 3.4 * s], [x - 2.6 * s, yb - 3.0 * s]]);   // 巻いた尾
  px.rect(body, x - 4.1 * s, yb - 4.0 * s, 1.0 * s, 1.0 * s);
  // 前脚
  px.rect(sh(body, -0.1), x + 0.6 * s, yb - 3.1 * s, 1.2 * s, 1.7 * s);
  px.rect(hl, x + 0.6 * s, yb - 3.1 * s, 0.5, 1.7 * s);
  // たてがみ (顔のまわりの大きな輪)
  px.blob(mane, x + 1.5 * s, yb - 5.6 * s, 2.7 * s, 2.5 * s, { dark: -0.35, light: 0.16 });
  for (let k = 0; k < 6; k++) { const a = -0.5 + k * 0.62; px.rect(sh(mane, -0.1), x + 1.5 * s + Math.cos(a + 3.1) * 2.9 * s, yb - 5.6 * s + Math.sin(a + 3.1) * 2.6 * s, 0.5 * s, 0.5 * s); }
  // 顔
  px.blob(body, x + 2.0 * s, yb - 5.3 * s, 1.9 * s, 1.7 * s, { dark: -0.22, light: 0.22 });
  px.rect('#fff6e0', x + 1.7 * s, yb - 6.2 * s, 0.9 * s, 0.9 * s);
  px.rect('#1c1210', x + 2.1 * s, yb - 6.0 * s, 0.5 * s, 0.5 * s);               // 目
  px.rect('#1c1210', x + 1.0 * s, yb - 6.7 * s, 1.4 * s, 0.5);                   // 眉
  px.rect('#2a1810', x + 3.0 * s, yb - 5.0 * s, 0.9 * s, 0.7 * s);               // 鼻
  px.rect('#4a1c14', x + 2.2 * s, yb - 4.2 * s, 1.9 * s, 0.9 * s);               // 開けた口
  px.rect('#fff8ec', x + 2.4 * s, yb - 4.2 * s, 0.5, 0.5); px.rect('#fff8ec', x + 3.4 * s, yb - 4.2 * s, 0.5, 0.5);
}

export function redtileFine(e: Env, l: LandmarkSpec, cx: number, base: number) {
  const { px, lit, g } = e;
  const [c1, c2, c3] = l.c;           // 赤瓦 / しっくい / 木
  // 地面と石垣 (サンゴ石灰岩の石積み)
  px.rect('#7fa05a', cx - 26, base + 0.5, 52, 1);
  px.rect('#5e8240', cx - 26, base + 1.5, 52, 0.5);
  for (let r = 0; r < 6; r++) for (let k = 0; k < 20; k++) {
    const x = cx - 26 + k * 2.6 + (r % 2) * 1.3, y = base - 2.8 + r * 0.5;
    const t = hash2(k, r, 5);
    px.rect(t > 0.6 ? '#d8cdb4' : t > 0.25 ? '#c4b898' : '#b0a688', x, y, 2.4, 0.5);
    if (x + 2.4 < cx - 5) continue;
  }
  px.rect('#9a8f74', cx - 26, base - 3, 40, 0.5);
  // 母屋の壁と縁側
  px.rect(c2, cx - 13.5, base - 8.2, 27, 5.4);
  px.rect(sh(c2, -0.12), cx + 9, base - 8.2, 4.5, 5.4);
  px.rect('#2a2018', cx - 11, base - 7.4, 11, 4.6);
  lit(cx - 11, base - 7.4, 11, 4.6);
  for (let k = 0; k < 4; k++) px.rect(c3, cx - 11.5 + k * 3.8, base - 8.2, 0.7, 5.4);
  px.rect(sh(c3, -0.2), cx - 14, base - 3.0, 28, 0.5);                       // 縁側の床
  // 寄棟の赤瓦屋根 (波打つ瓦の段)
  const roofB = base - 8.2, roofH = 7.4;
  const rows = Math.round(roofH * 2);
  for (let r = 0; r < rows; r++) {
    const u = r / rows;
    const half = 17.2 - u * 9.8;
    const y = roofB - 0.5 - r / 2;
    const band = r % 3;
    const tone = band === 0 ? sh(c1, -0.22) : band === 1 ? c1 : sh(c1, 0.12);
    px.rect(tone, cx - half, y, half * 2, 0.5);
    px.rect(sh(c1, 0.3), cx - half, y, Math.min(3.2, half), 0.5);             // 受光側
    px.rect(sh(c1, -0.38), cx + half - 3.0, y, 3.0, 0.5);                       // 影側
    if (band === 1) for (let k = -half + 0.6; k < half - 0.5; k += 0.9) px.rect(sh(c1, -0.3), cx + k, y, 0.25, 0.5);   // 瓦の縦の筋
  }
  px.rect(sh(c1, -0.5), cx - 17.2, roofB - 0.5, 34.4, 0.5);                     // 軒の影
  // しっくいの棟 (白い漆喰が波打つ)
  for (let k = -7.4; k < 7.4; k += 1) px.rect(k % 2 === 0 ? '#f6efe0' : '#e4d9c2', cx + k, roofB - roofH - 1.0 + (Math.abs(k) > 6 ? 0.5 : 0), 1, 1.0);
  px.rect('#cfc3a8', cx - 7.4, roofB - roofH - 0.2, 14.8, 0.5);
  // 棟の上のシーサー (小) と門柱のシーサー (大)
  shisa(e, cx + 2.0, roofB - roofH - 1.0, 1.5);
  shisa(e, cx - 22, base - 3.2, 2.3);
  // 庭: ハイビスカスの赤い点
  for (let k = 0; k < 5; k++) { px.rect('#2f6a38', cx + 15 + k * 1.1, base - 1.6 - (k % 2) * 0.5, 1, 1.5); if (k % 2 === 0) px.rect('#e8283c', cx + 15 + k * 1.1, base - 2.4 - (k % 2), 0.9, 0.9); }
  if (flag(l.o, 'palm')) {
    // ヤシ (しなる幹と弧を描く葉)
    const tx = cx + 22, tb = base + 1;
    px.curve('#7a5a3c', tx, tb, tx + 1.2, tb - 9, tx - 0.8, tb - 17, 1.1, 0.8);
    for (let k = 0; k < 4; k++) px.rect('#5e4228', tx - 0.5 + (k % 2) * 0.2, tb - 4 - k * 3.2, 1.2, 0.5);
    const hx = tx - 0.8, hy = tb - 17.2;
    for (let a = 0; a < 8; a++) {
      const ang = -Math.PI * 0.5 + (a - 3.5) * 0.52, L = 8 + (a % 3);
      const ex = hx + Math.cos(ang) * L, ey = hy + Math.sin(ang) * L * 0.55 + L * 0.28;
      px.curve(a % 2 ? '#2f7a3c' : '#4c9a4e', hx, hy, hx + Math.cos(ang) * L * 0.55, hy + Math.sin(ang) * L * 0.8 - 1.5, ex, ey, 0.5, 0.5);
      px.curve(a % 2 ? '#2a6a34' : '#3f8a46', hx, hy + 0.5, hx + Math.cos(ang) * L * 0.55, hy + Math.sin(ang) * L * 0.8 - 1.0, ex, ey + 0.5, 0.5, 0.5);
    }
    px.blob('#7a5a3c', hx, hy + 0.5, 1.0, 0.9);
  }
  void g;
}

void thickLine;
