/**
 * 窓辺のこもの (出窓カウンターの上) — すべて 1 ドット = 論理 1px のドット絵。
 *   1x の小さなキャンバスに整数座標で描く → 輪郭 → Scale2x のみ。グラデーション・ぼかし・半端な座標は使わない。
 *   色は 1 つのこもの当たり 3〜4 階調 (明・中・暗 + ハイライト)。
 *
 *   左   : 季節のこもの (春=一輪挿しの桜 / 夏=風鈴 / 秋=ススキと紅葉・どんぐり / 冬=みかん皿とろうそく)
 *   中央 : レトロなアナログ置き時計 (針は現地の「時・分・秒」にそのまま連動)
 *   右   : 湯気のたつマグカップ
 *   その他: フィールドノートとペン / 天気が悪い日だけ窓枠の上のすみに下がるてるてる坊主
 *   光   : 足もとにくっきりした濃い茶色の落ち影。夜は窓がわ(上)のふちに月明かりの青白い縁光を 1 ドットずつ
 */
import { FrameCtx, BW } from './core';
import { clamp, hash, hash2 } from '../util';
import { hiCanvas, blit, scale2x } from '../gfx/hires';
import { outlinePass } from '../gfx/dot';
import { seasonOf } from '../world';

export const PLANT = { x: 56, base: 219 };
export const MUG = { x: 318, base: 217 };
export const CLOCK = { x: 186, base: 219 };
export const NOTE = { x: 232, y: 211 };
const BASE = 219;           // こものが接地するカウンター上の行
const Y0 = 168;             // 静的レイヤーの上端
const LAYER_H = 60;

type Col = (h: string) => string;

/** 1x のドット面。整数座標だけで描く */
class Spr {
  cv: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  constructor(public w: number, public h: number, private col: Col) {
    this.cv = document.createElement('canvas');
    this.cv.width = w; this.cv.height = h;
    this.g = this.cv.getContext('2d', { willReadFrequently: true })!;
    this.g.imageSmoothingEnabled = false;
  }
  p(c: string, x: number, y: number, w = 1, h = 1) { this.g.fillStyle = this.col(c); this.g.fillRect(x, y, w, h); }
  /** 円の内側の画素を 1 つずつ fn で塗る (fn が null を返せば塗らない) */
  disc(cx: number, cy: number, rx: number, ry: number, fn: (dx: number, dy: number, e: number) => string | null) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / (rx + 0.1), dy = (y + 0.5 - cy) / (ry + 0.1);
        const e = dx * dx + dy * dy;
        if (e > 1) continue;
        const c = fn(dx, dy, e);
        if (c) this.p(c, x, y);
      }
    }
  }
  line(c: string, x0: number, y0: number, x1: number, y1: number) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= n; i++) {
      const t = n ? i / n : 0;
      this.p(c, Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t));
    }
  }
  /** 月明かりの縁光 (上向きの縁の画素を青白く) → 輪郭 → Scale2x */
  finish(rim: number): HTMLCanvasElement {
    const { w, h } = this;
    if (rim > 0.02) {
      const im = this.g.getImageData(0, 0, w, h), d = im.data;
      const src = new Uint8ClampedArray(d);
      const R = [172, 204, 255];
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          if (src[i + 3] < 128) continue;
          const up = y === 0 ? 0 : src[((y - 1) * w + x) * 4 + 3];
          if (up >= 128) continue;
          for (let k = 0; k < 3; k++) d[i + k] = Math.round(src[i + k] + (R[k] - src[i + k]) * rim);
        }
      }
      this.g.putImageData(im, 0, 0);
    }
    outlinePass(this.cv);
    return scale2x(this.cv);
  }
}

/** 落ち影: 濃い茶色・半透明は 3 段だけ (階段状でくっきり)。右手前へ少しのびる */
function castShadow(g: CanvasRenderingContext2D, cx: number, rx: number, a: number, long = 0) {
  const rows: [number, number, number, number][] = [
    [BASE, -rx + 1, rx + 2 + long, 0.55],
    [BASE + 1, -rx + 2, rx + 4 + long, 0.4],
    [BASE + 2, -rx + 4, rx + 5 + long, 0.22],
  ];
  for (const [y, x0, x1, al] of rows) {
    g.fillStyle = `rgba(52,29,14,${(al * a).toFixed(3)})`;
    g.fillRect(cx + x0, y - Y0, x1 - x0, 1);
  }
}

/* ───────────────────────── 各こもの ───────────────────────── */

/** 春: 一輪挿しのガラスびんに、桜の枝 */
function sprVase(c: Col, rim: number) {
  const s = new Spr(30, 40, c);
  const B = 38, cx = 10;
  // 枝 (びんの水の中から立ち上がる)
  const stem = '#5a3a22', stemH = '#8a5e3a';
  const pts: [number, number][] = [[10, 27], [10, 24], [11, 21], [13, 18], [16, 15], [19, 12], [22, 9], [25, 6]];
  for (let i = 0; i < pts.length - 1; i++) s.line(stem, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
  s.line(stem, 13, 18, 10, 14); s.line(stem, 10, 14, 9, 10);
  s.line(stem, 19, 12, 22, 14);
  s.line(stem, 10, 24, 7, 20); s.line(stem, 7, 20, 5, 15); s.line(stem, 5, 15, 4, 11); s.line(stem, 6, 18, 9, 17);
  for (let i = 0; i < pts.length; i += 2) s.p(stemH, pts[i][0] - 1, pts[i][1]);
  // 葉
  for (const [x, y] of [[12, 22], [8, 17], [20, 15]] as const) { s.p('#4f9a48', x, y, 2, 1); s.p('#7bbf62', x, y - 1, 1, 1); }
  // 花: 5 弁を十字のドットで (淡・中・濃 + ハイライト)
  const flower = (x: number, y: number, k = 0) => {
    s.p('#fbd0de', x - 1, y); s.p('#f6b3c9', x + 1, y); s.p('#fbd0de', x, y - 1); s.p('#f29ab9', x, y + 1);
    if (k) { s.p('#f6b3c9', x - 1, y - 1); s.p('#f29ab9', x + 1, y + 1); }
    s.p('#d4527d', x, y); s.p('#ffffff', x - 1, y - 1 + (k ? 0 : 0));
    if (!k) s.p('#fbd0de', x - 1, y - 1);
  };
  flower(22, 8, 1); flower(25, 5); flower(18, 12); flower(15, 17, 1); flower(10, 13); flower(9, 9, 1); flower(12, 20);
  flower(4, 10, 1); flower(5, 15); flower(8, 18, 1); flower(22, 14); flower(27, 9, 1);
  for (const [x, y] of [[21, 13], [26, 9], [7, 12], [8, 6], [14, 11]] as const) { s.p('#e87aa0', x, y, 2, 2); s.p('#c04c78', x + 1, y + 1); }   // つぼみ
  // ガラスびん
  const hw = (y: number) => (y <= B - 9 ? 1 : y === B - 8 ? 2 : y === B - 7 ? 3 : y <= B - 2 ? 4 : 3);
  for (let y = B - 11; y <= B; y++) {
    const h = hw(y);
    const water = y >= B - 6;
    for (let dx = -h; dx <= h; dx++) {
      const e = dx + h, ratio = h ? e / (h * 2) : 0.5;
      let col = ratio < 0.15 ? '#e4f6f8' : ratio < 0.45 ? '#bfe3ea' : ratio < 0.8 ? '#a3d3dd' : ratio < 0.93 ? '#7fb5c4' : '#5f93a8';
      if (water) col = ratio < 0.15 ? '#c9efff' : ratio < 0.45 ? '#9bd6ec' : ratio < 0.8 ? '#7cc0dc' : '#5a9fc0';
      s.p(col, cx + dx, y);
    }
  }
  s.p('#e9fbff', cx - 3, B - 6, 7, 1);                         // 水面
  for (let y = B - 5; y <= B - 2; y++) s.p('#ffffff', cx - 3, y);   // ガラスのつや
  s.p('#ffffff', cx - 2, B - 8);
  for (let y = B - 6; y < B - 1; y += 2) s.p(stem, cx, y, 1, 2);    // 水の中の枝
  s.p('#4a7e92', cx - 3, B, 7, 1);                              // 底
  return { cv: s.finish(rim), w: 30, h: 40, base: B };
}

/** 夏: 木の台にさげた風鈴 (短冊は動くので別描き) */
function sprChime(c: Col, rim: number) {
  const s = new Spr(24, 36, c);
  const B = 35;
  const wl = '#c48d5a', wm = '#8f5f36', wd = '#5e3c20';
  s.p(wl, 2, B - 2, 11, 1); s.p(wm, 2, B - 1, 11, 1); s.p(wd, 2, B, 11, 1);       // 台座
  for (let y = B - 31; y <= B - 3; y++) { s.p('#b07846', 7, y); s.p('#7a4e2a', 8, y); }   // 柱
  s.p('#c99a64', 7, B - 31, 1, 1);
  for (let x = 7; x <= 19; x++) { s.p('#b07846', x, B - 31); s.p('#7a4e2a', x, B - 30); }  // 腕木
  s.line('#7a4e2a', 9, B - 25, 13, B - 29);                                         // 筋交い
  s.line('#b07846', 9, B - 26, 13, B - 30);
  s.p('#d8cfa8', 19, B - 29, 1, 3);                                                 // ひも
  // ガラスの風鈴
  const bx = 19, by = B - 26;
  const hwB = (y: number) => (y === 0 ? 1 : y === 1 ? 2 : y === 2 ? 3 : 4);
  for (let r = 0; r <= 7; r++) {
    const h = hwB(r);
    for (let dx = -h; dx <= h; dx++) {
      const ratio = (dx + h) / (h * 2 || 1);
      const col = r === 7 ? '#4a86a6' : ratio < 0.15 ? '#eaf8fb' : ratio < 0.45 ? '#c4e6ef' : ratio < 0.8 ? '#9acfe0' : '#6fa9c4';
      s.p(col, bx + dx, by + r);
    }
  }
  s.p('#e0503c', bx - 1, by + 4, 2, 1); s.p('#e0503c', bx + 1, by + 3); s.p('#f08a6c', bx - 1, by + 3);   // 金魚の絵
  s.p('#8a8a8a', bx, by + 8, 1, 2);                                                  // 舌
  return { cv: s.finish(rim), w: 24, h: 36, base: B, hangX: bx, hangY: by + 9 };
}

/** 秋: 焼きもののつぼに、ススキと紅葉の枝。足もとにどんぐり */
function sprAutumn(c: Col, rim: number) {
  const s = new Spr(30, 44, c);
  const B = 43, cx = 10;
  // ススキの茎 + 穂
  const susuki = (pts: [number, number][]) => {
    for (let i = 0; i < pts.length - 1; i++) s.line('#c8b26a', pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    const [tx, ty] = pts[pts.length - 1];
    const rows = [1, 3, 3, 3, 3, 2, 2, 1];
    rows.forEach((wd, r) => {
      const y = ty + r - 1, x0 = tx - (wd >> 1) + Math.round(r * 0.0);
      for (let k = 0; k < wd; k++) {
        const col = k === 0 ? '#f6ecc8' : k === wd - 1 ? '#c3ab6a' : '#e2cf92';
        s.p(col, x0 + k, y);
      }
    });
    s.p('#fffbe8', tx - 1, ty + 1); s.p('#fffbe8', tx, ty + 3); s.p('#fffbe8', tx - 1, ty + 5);
  };
  susuki([[10, B - 14], [9, 28], [8, 20], [6, 11]]);
  susuki([[11, B - 14], [13, 26], [16, 18], [19, 9]]);
  susuki([[10, B - 14], [10, 24], [11, 16], [12, 5]]);
  // 紅葉の枝
  const twig = '#6a4426';
  s.line(twig, 11, B - 14, 14, B - 19); s.line(twig, 14, B - 19, 18, B - 23); s.line(twig, 18, B - 23, 22, B - 26); s.line(twig, 16, B - 21, 19, B - 18);
  const maple = (x: number, y: number, k: number) => {
    const A = k ? '#d9482c' : '#e8782c', Bc = k ? '#e8782c' : '#f2b042', D = '#9b2a1c';
    const rows = ['X.X.X', '.XXX.', 'XXXXX', '.XXX.', '..X..'];
    rows.forEach((row, ry) => [...row].forEach((ch, rx) => { if (ch === 'X') s.p(ry < 2 && rx < 3 ? Bc : ry > 2 ? D : A, x + rx - 2, y + ry - 2); }));
    s.p(D, x, y);
  };
  maple(15, B - 22, 1); maple(21, B - 27, 0); maple(20, B - 17, 1); maple(12, B - 19, 0);
  // つぼ: 4 階調のうわぐすり + 白い帯
  const hwJ = (y: number) => (y <= B - 12 ? 3 : y === B - 11 ? 4 : y >= B - 10 && y <= B - 4 ? 6 : y === B - 3 ? 5 : 4);
  for (let y = B - 13; y <= B; y++) {
    const h = hwJ(y);
    for (let dx = -h; dx <= h; dx++) {
      const e = dx + h;
      let col = e <= 1 ? '#d99a5c' : e <= h * 0.9 ? '#b8743c' : e <= h * 1.35 ? '#975a2c' : e <= h * 1.8 ? '#74421f' : '#4e2c14';
      if (y === B - 7 || y === B - 6) col = e <= 1 ? '#fff0c8' : e <= h * 1.35 ? '#f1dfb0' : '#c9b080';
      s.p(col, cx + dx, y);
    }
  }
  s.p('#4e2c14', cx - 3, B - 13, 7, 1);                                              // くちの影
  s.p('#f0c892', cx - 5, B - 9, 1, 4);
  // どんぐり
  for (const [ax, ay] of [[19, B - 2], [23, B - 1]] as const) {
    s.p('#6b4423', ax, ay, 3, 1); s.p('#8a5a2c', ax, ay);
    s.p('#c9904f', ax, ay + 1); s.p('#a06a30', ax + 1, ay + 1); s.p('#7a4a22', ax + 2, ay + 1);
    s.p('#a06a30', ax + 1, ay + 2); s.p('#4e2c14', ax + 1, ay + 3);
  }
  return { cv: s.finish(rim), w: 30, h: 44, base: B };
}

/** 冬: みかんの皿 */
function sprMikan(c: Col, rim: number) {
  const s = new Spr(26, 18, c);
  const B = 17, cx = 13;
  // 皿 (うしろ半分)
  s.disc(cx, B - 3, 11, 3, (dx, dy) => (dy > 0.35 ? '#c8c4b8' : '#f4f1e8'));
  s.disc(cx, B - 3.6, 8.4, 1.7, (dx, dy, e) => (e > 0.72 ? '#7a98c8' : '#e3dfd2'));        // 内側のくぼみと藍のふち
  s.p('#b5b1a5', cx - 6, B, 12, 1);                                                        // 高台
  const ball = (bx: number, by: number) => {
    s.disc(bx, by, 3.4, 3.2, (dx, dy) => {
      const I = -(dx * 0.55 + dy * 0.75);
      return I > 0.62 ? '#ffb04e' : I > 0.05 ? '#ee8420' : I > -0.5 ? '#d96a18' : '#c24c14';
    });
    s.p('#ffe2a0', bx - 1, by - 1);
    s.p('#3f7a34', bx, by - 3); s.p('#3f7a34', bx - 1, by - 3);
    s.p('#ffc873', bx + 1, by);                                      // へその小さなつや
  };
  ball(cx, B - 9);
  s.p('#5aa048', cx + 1, B - 13); s.p('#5aa048', cx + 2, B - 13); s.p('#3f7a34', cx + 3, B - 12);   // 葉つき
  ball(cx - 5, B - 6); ball(cx + 5, B - 6);
  // 皿のふち (手前)
  s.disc(cx, B - 3, 11, 3, (dx, dy, e) => (dy > 0.35 && e > 0.55 ? '#d8d4c8' : null));
  s.p('#7a98c8', cx - 7, B - 1, 14, 1);
  return { cv: s.finish(rim), w: 26, h: 18, base: B };
}

/** 冬: 真鍮の燭台のろうそく (炎は夜だけ動的に描く) */
function sprCandle(c: Col, rim: number) {
  const s = new Spr(14, 24, c);
  const B = 23, cx = 6;
  // ろうそく
  for (let y = B - 15; y <= B - 4; y++) {
    s.p('#fff7e0', cx - 2, y); s.p('#f6e9c6', cx - 1, y); s.p('#e2cfa2', cx, y); s.p('#c4ad80', cx + 1, y);
  }
  s.p('#fffbee', cx - 2, B - 16, 2, 1); s.p('#ffe9a8', cx - 1, B - 15, 2, 1);               // 上面
  s.p('#fff7e0', cx + 1, B - 12); s.p('#fff7e0', cx + 1, B - 11);                            // 垂れたろう
  s.p('#3b2a22', cx - 1, B - 17, 1, 2);                                                      // 芯
  // 燭台
  s.disc(cx, B - 1, 5.5, 1.8, (dx, dy) => (dy < -0.2 ? '#f0c85a' : dy < 0.4 ? '#c99b34' : '#8a6420'));
  s.p('#d9a93c', cx - 3, B - 4, 7, 2); s.p('#f0c85a', cx - 3, B - 4); s.p('#8a6420', cx + 3, B - 3);
  s.p('#c99b34', cx - 7, B - 2, 2, 1); s.p('#c99b34', cx - 8, B - 1); s.p('#c99b34', cx - 7, B);   // 持ち手
  return { cv: s.finish(rim), w: 14, h: 24, base: B, wickX: cx - 1, wickY: B - 17 };
}

/** 中央: アンティーク調の置き時計 (ウォールナットのアーチ形ケース + 真鍮のふち + 生成りの文字盤。針は動的) */
function sprClock(c: Col, rim: number) {
  const s = new Spr(25, 26, c);
  const acx = 12.5, acy = 10.5, R = 10.4;
  // ケース: アーチ形の濃い木 (左上から光)。縦の木目つき
  const inCase = (x: number, y: number) => {
    if (y > 22 || y < 0) return false;
    if (y >= acy) return x >= 2 && x <= 22;
    const dx = x + 0.5 - acx, dy = y + 0.5 - acy;
    return dx * dx + dy * dy <= R * R;
  };
  for (let y = 0; y <= 22; y++) {
    for (let x = 0; x <= 24; x++) {
      if (!inCase(x, y)) continue;
      const u = (x - 2) / 20;                      // 0=左 → 1=右
      let col = u < 0.14 ? '#a9764a' : u < 0.45 ? '#82552f' : u < 0.8 ? '#65401f' : '#46291a';
      if (!inCase(x, y - 1)) col = u < 0.6 ? '#b98556' : '#8a5a34';     // 上の縁のつや
      if (hash2(x, y >> 2, 91) > 0.82 && y > 3) col = u < 0.45 ? '#6d4524' : '#3a2214';   // 縦の木目
      s.p(col, x, y);
    }
  }
  // 台座 (真鍮) と小さな足
  s.p('#e2c474', 3, 23, 19, 1); s.p('#b8913f', 3, 24, 19, 1); 
  s.p('#8a6a2a', 5, 25, 2, 1); s.p('#8a6a2a', 18, 25, 2, 1);
  // 真鍮のふち (ベゼル)
  s.disc(12.5, 14.5, 8.6, 8.6, (dx, dy) => {
    const I = -(dx * 0.6 + dy * 0.75);
    return I > 0.55 ? '#f6e196' : I > 0.05 ? '#dcb765' : I > -0.5 ? '#b08a3c' : '#7a5a22';
  });
  // 文字盤 (生成り)
  s.disc(12.5, 14.5, 7, 7, (dx, dy) => (dx * 0.5 + dy * 0.85 > 0.66 ? '#e2d5b0' : '#f4ecd2'));
  // 目盛り: 12 / 3 / 6 / 9 は 2 ドット、ほかは 1 ドット
  for (let h = 0; h < 12; h++) {
    const a = (h / 12) * Math.PI * 2;
    const x = Math.round(12 + Math.sin(a) * 5.6), y = Math.round(14 - Math.cos(a) * 5.6);
    if (h % 3 === 0) {
      s.p('#3a2e28', x, y);
      if (h % 6 === 0) s.p('#3a2e28', x, y + (h === 0 ? 1 : -1)); else s.p('#3a2e28', x + (h === 3 ? -1 : 1), y);
    } else s.p('#7a6a54', x, y);
  }
  // ケース上部の真鍮のかざり
  s.p('#e2c474', 12, 2, 2, 1); s.p('#b8913f', 12, 3, 2, 1);
  return { cv: s.finish(rim), w: 25, h: 26, cx: 12, cy: 14, base: 24 };
}

/** 右: マグカップ (湯気は動的) */
function sprMug(c: Col, rim: number) {
  const s = new Spr(20, 15, c);
  // 取っ手 (右の輪)
  s.disc(13.5, 8.5, 3.7, 3.8, (dx, dy, e) => (dx > -0.5 && e > 0.36 ? (dy < -0.05 ? '#e6dac2' : '#b09a78') : null));
  // 胴: 左から ハイライト / 明 / 中 / 暗 の縦帯
  for (let y = 4; y <= 13; y++) {
    for (let x = 1; x <= 12; x++) {
      const e = x - 1;
      let col = e === 0 ? '#ffffff' : e <= 5 ? '#f4ead6' : e <= 9 ? '#e0d2b6' : e === 10 ? '#c9b894' : '#a89774';
      if (y === 9 || y === 10) col = e === 0 ? '#f0907e' : e <= 5 ? '#e0675a' : e <= 9 ? '#c4473c' : '#9a3a30';   // 赤い帯
      if (y === 13) col = e <= 5 ? '#c9b894' : '#a89774';
      s.p(col, x, y);
    }
  }
  s.p('#ffffff', 2, 5, 1, 3);
  // くち: うしろのふち / 側面 + コーヒー / 手前のふち
  s.p('#f4ead6', 2, 1, 10, 1);
  s.p('#f4ead6', 1, 2); s.p('#f4ead6', 12, 2); s.p('#4a2c1a', 2, 2, 10, 1); s.p('#a67a58', 4, 2, 3, 1);
  s.p('#ffffff', 1, 3); s.p('#f4ead6', 2, 3, 9, 1); s.p('#d8cab0', 11, 3, 2, 1);
  return { cv: s.finish(rim), w: 20, h: 15, base: 13, cx: 7 };
}

/** フィールドノート (閉じた革表紙) とペン */
function sprNote(c: Col, rim: number) {
  const s = new Spr(34, 14, c);
  // ペン (ノートの上)
  s.p('#f2d682', 12, 0, 14, 1); s.p('#d9b04a', 12, 1, 14, 1); s.p('#a98438', 12, 2, 14, 1);
  s.p('#3a2a22', 26, 0, 3, 3); s.p('#6a5a52', 26, 0, 1, 1);
  // 表紙
  s.p('#7aa08a', 1, 3, 30, 1);                                    // 上の縁のつや
  s.p('#5f8a73', 1, 4, 30, 2);
  s.p('#4f7360', 1, 6, 30, 3);
  s.p('#3c5a49', 1, 9, 30, 1);
  s.p('#35503f', 0, 4, 1, 6); s.p('#2a4034', 31, 4, 1, 6);
  // ラベルと留めバンド
  s.p('#efe4c8', 4, 5, 13, 3); s.p('#cdbf9a', 4, 8, 13, 1);
  s.p('#4f7360', 6, 6, 8, 1); s.p('#4f7360', 6, 7, 5, 1);
  s.p('#1c1c1c', 27, 3, 2, 7); s.p('#3a3a3a', 27, 3, 1, 7);
  // ページの小口
  s.p('#efe4c8', 2, 10, 29, 1); s.p('#cdbf9a', 2, 11, 29, 1); s.p('#2a4034', 2, 12, 29, 1);
  return { cv: s.finish(rim), w: 34, h: 14 };
}

/** てるてる坊主 (布の白さは 4 階調。揺れは行ごとの 1 ドット単位のずれ) */
function sprTeru(c: Col, rim: number) {
  const s = new Spr(13, 22, c);
  const cx = 6;
  s.p('#cfc6b2', cx, 0, 1, 4);                                               // ひも
  s.p('#9a8f78', cx - 1, 3, 3, 1);
  s.disc(cx, 8, 3.7, 3.7, (dx, dy) => {                                    // あたま
    const I = -(dx * 0.5 + dy * 0.7);
    return I > 0.45 ? '#ffffff' : I > -0.15 ? '#f4f1e8' : I > -0.6 ? '#d8d3c4' : '#b0aa9a';
  });
  s.p('#3a2e2a', cx - 2, 8); s.p('#3a2e2a', cx + 2, 8);                     // め
  s.p('#f0b0a8', cx - 3, 9); s.p('#f0b0a8', cx + 3, 9);                     // ほほ
  s.p('#3a2e2a', cx - 1, 10); s.p('#3a2e2a', cx, 11, 1, 1); s.p('#3a2e2a', cx + 1, 10);   // くち
  s.p('#d9483c', cx - 3, 12, 7, 1); s.p('#a82f27', cx - 3, 13, 7, 1);        // 首のリボン
  s.p('#d9483c', cx + 4, 11, 2, 1); s.p('#d9483c', cx + 4, 13, 2, 1); s.p('#ee6a5c', cx + 4, 12);
  // 体: すそがひろがる布
  const rows: [number, number][] = [[14, 3], [15, 3], [16, 4], [17, 4], [18, 5], [19, 5], [20, 6]];
  for (const [y, h] of rows) {
    for (let dx = -h; dx <= h; dx++) {
      const e = (dx + h) / (h * 2);
      s.p(e < 0.2 ? '#fbf9f3' : e < 0.55 ? '#f1eee4' : e < 0.85 ? '#d9d4c5' : '#b9b3a2', cx + dx, y);
    }
  }
  s.p('#dcd7c9', cx - 2, 15, 1, 5); s.p('#c4beac', cx + 1, 16, 1, 4);
  for (let dx = -6; dx <= 6; dx += 2) s.p(dx > 2 ? '#b9b3a2' : '#d9d4c5', cx + dx, 21);   // すそのひだ
  return { cv: s.finish(rim), w: 13, h: 22, cx };
}

/* ───────────────────────── 静的レイヤー ───────────────────────── */
type Sp = { cv: HTMLCanvasElement; w: number; h: number; base?: number; hangX?: number; hangY?: number; wickX?: number; wickY?: number; cx?: number; cy?: number };
let layer: HTMLCanvasElement | null = null;
let layerKey = '';
let chime: Sp | null = null, candle: Sp | null = null, clock: Sp | null = null, mug: Sp | null = null;
let teru: Sp | null = null, teruKey = '';

function ensure(f: FrameCtx, season: ReturnType<typeof seasonOf>) {
  const night = f.sky.night;
  const rimQ = Math.round(clamp(night * 6, 0, 6) * (1 - f.vis.gray * 0.4));
  const key = `${f.it.key}|${rimQ}|${season}`;
  if (layer && layerKey === key) return;
  layerKey = key;
  const T = f.it;
  const col: Col = (h) => T.c(h);
  const rim = rimQ > 0 ? (rimQ / 6) * 0.62 : 0;
  const L = layer ?? (layer = hiCanvas(BW, LAYER_H).cv);
  const g = L.getContext('2d')!;
  g.setTransform(2, 0, 0, 2, 0, 0);
  g.clearRect(0, 0, BW, LAYER_H);
  g.imageSmoothingEnabled = false;
  const put = (sp: Sp, x: number, y: number) => g.drawImage(sp.cv, x, y - Y0, sp.w, sp.h);
  const shadowA = 1 - night * 0.25;

  // 左
  if (season === 'spring') {
    const sp = sprVase(col, rim);
    castShadow(g, PLANT.x, 6, shadowA, 4); put(sp, PLANT.x - 10, BASE - sp.base! - 1);
  } else if (season === 'summer') {
    const sp = chime = sprChime(col, rim);
    castShadow(g, PLANT.x - 1, 8, shadowA, 6); put(sp, PLANT.x - 8, BASE - sp.base! - 1);
  } else if (season === 'autumn') {
    const sp = sprAutumn(col, rim);
    castShadow(g, PLANT.x, 9, shadowA, 7); put(sp, PLANT.x - 10, BASE - sp.base! - 1);
  } else {
    const m = sprMikan(col, rim);
    castShadow(g, PLANT.x - 14, 11, shadowA, 3); put(m, PLANT.x - 27, BASE - m.base! - 1);
    const cd = candle = sprCandle(col, rim);
    castShadow(g, PLANT.x + 14, 6, shadowA, 5); put(cd, PLANT.x + 8, BASE - cd.base! - 1);
  }
  // 中央: 置き時計
  clock = sprClock(col, rim);
  castShadow(g, CLOCK.x, 10, shadowA, 5);
  put(clock, CLOCK.x - clock.cx!, BASE - clock.base! - 1);
  // 右: マグ
  mug = sprMug(col, rim);
  castShadow(g, MUG.x + 2, 8, shadowA, 4);
  put(mug, MUG.x - 7, BASE - mug.base! - 1);
  // ノート
  const nt = sprNote(col, rim);
  castShadow(g, NOTE.x + 15, 16, shadowA, 3);
  put(nt, NOTE.x - 2, BASE - 12 - 1);
}

/* ───────────────────────── 動的パーツ ───────────────────────── */
const stepT = (t: number, rate: number) => Math.floor(t * rate);

function drawClockHands(f: FrameCtx) {
  const { g, w } = f;
  if (!clock) return;
  const hx = CLOCK.x, hy = BASE - clock.base! - 1 + clock.cy!;
  const mins = w.minutes;
  const hourA = ((mins / 60) % 12) / 12 * Math.PI * 2;
  const minA = (mins % 60) / 60 * Math.PI * 2;
  const secA = ((mins * 60) % 60) / 60 * Math.PI * 2;
  const T = f.it;
  const hand = (a: number, len: number, c: string, thick = false, tail = 0) => {
    g.fillStyle = T.c(c);
    for (let i = -tail; i <= len; i++) {
      const x = Math.round(hx + Math.sin(a) * i), y = Math.round(hy - Math.cos(a) * i);
      g.fillRect(x, y, 1, 1);
      if (thick && i > 0) { const steep = Math.abs(Math.sin(a)) < 0.7; g.fillRect(x + (steep ? 1 : 0), y + (steep ? 0 : 1), 1, 1); }
    }
  };
  hand(hourA, 4, '#3a2e28', true);
  hand(minA, 6, '#3a2e28');
  hand(secA, 6, '#a8642c', false, 1);
  g.fillStyle = T.c('#e2c474'); g.fillRect(hx, hy, 1, 1);
}

function drawSteam(f: FrameCtx) {
  const { g, t, w } = f;
  const cold = clamp((22 - w.temp) / 24, 0.4, 1);
  const wind = f.vis.wind;
  const top = BASE - 16;
  for (let i = 0; i < 20; i++) {
    const ph = (t * 0.2 + i / 20 + hash(i * 3.7) * 0.04) % 1;
    const y = Math.round(top - ph * 24);
    const wob = Math.sin(ph * 7 + i * 1.7 + t * 0.8) * (0.8 + ph * 2.6) + ((i % 3) - 1) * 1.2 + wind * ph * 1.2;
    const x = Math.round(MUG.x - 1 + wob);
    const a0 = Math.sin(Math.PI * Math.pow(ph, 0.7)) * cold;
    const al = a0 > 0.62 ? 0.6 : a0 > 0.38 ? 0.42 : a0 > 0.16 ? 0.26 : 0;
    if (!al) continue;
    g.fillStyle = `rgba(255,246,234,${al})`;
    g.fillRect(x, y, ph > 0.5 ? 3 : ph > 0.22 ? 2 : 1, ph > 0.65 ? 2 : 1);
  }
}

function drawChimeStrip(f: FrameCtx) {
  if (!chime) return;
  const { g, t } = f;
  const T = f.it;
  const wind = f.vis.wind;
  const x0 = PLANT.x - 8 + chime.hangX!, y0 = BASE - chime.base! - 1 + chime.hangY!;
  const amp = 0.8 + wind * 0.45;
  const sway = Math.sin(t * (1.6 + wind * 0.08)) * amp + Math.sin(t * 2.9 + 1) * amp * 0.35;
  g.fillStyle = T.c('#d8cfa8'); g.fillRect(x0, y0 - 1, 1, 2);
  for (let r = 0; r < 9; r++) {
    const off = Math.round(sway * Math.pow(r / 8, 1.4));
    const col = r < 2 ? '#7fc0e8' : r === 2 ? '#5fa0d0' : '#f6f2e6';
    g.fillStyle = T.c(col); g.fillRect(x0 - 1 + off, y0 + 1 + r, 3, 1);
    g.fillStyle = T.c(r < 3 ? '#4f8fbe' : '#d5cfbf'); g.fillRect(x0 + 1 + off, y0 + 1 + r, 1, 1);
    if (r === 5) { g.fillStyle = T.c('#f0907e'); g.fillRect(x0 + off, y0 + 1 + r, 1, 1); }
  }
}

/** ろうそくの炎 + あたりへのオレンジの反射 (夜だけ) */
function drawCandle(f: FrameCtx) {
  if (!candle) return;
  const { g, t, sky, vis } = f;
  const lit = clamp(sky.night * 1.3 + vis.dark * 1.5 - 0.15, 0, 1);
  if (lit < 0.1) return;
  const wx = PLANT.x + 8 + candle.wickX!, wy = BASE - candle.base! - 1 + candle.wickY!;
  const s1 = stepT(t, 11), s2 = stepT(t, 7);
  const lean = hash(s1 * 1.3) > 0.7 ? -1 : hash(s1 * 1.3) < 0.2 ? 1 : 0;
  const hgt = 5 + (hash(s2 * 2.1) > 0.55 ? 1 : 0) - (hash(s1 * 3.7) > 0.85 ? 1 : 0);
  const flick = 0.8 + hash(s1 * 5.3) * 0.2;
  g.save();
  g.globalAlpha = lit;
  // 反射の光: 輪郭のはっきりした 3 段の楕円 (加算)
  g.globalCompositeOperation = 'lighter';
  const fy = wy - 3;
  const rings: [number, number, number][] = [[28, 16, 0.07], [19, 11, 0.09], [11, 7, 0.12]];
  for (const [rx, ry, a] of rings) {
    g.fillStyle = `rgba(255,150,60,${(a * flick).toFixed(3)})`;
    for (let y = -ry; y <= ry; y++) {
      const hw = Math.floor(rx * Math.sqrt(1 - (y * y) / (ry * ry)) + 0.5);
      g.fillRect(wx - hw, Math.round(fy + y), hw * 2 + 1, 1);
    }
  }
  g.globalCompositeOperation = 'source-over';
  // 窓枠のふち (ガラス下のモールディング・窓台の上端と下端・カウンターの縁) に映る光: 横に 2〜4 ドットずつ
  const edges: [number, number, number][] = [[188, 14, 0.5], [190, 20, 0.8], [199, 18, 0.7], [203, 16, 0.6]];
  edges.forEach(([ey, reach, str], ei) => {
    for (let i = 0; i < 9; i++) {
      const cx0 = wx + Math.round((hash(i * 4.7 + ei * 9.1) - 0.5) * reach * 2);
      const near = 1 - Math.abs(cx0 - wx) / (reach + 1);
      if (near <= 0 || hash(i * 2.3 + ei * 5.9 + s2 * 0.37) > 0.25 + near * 0.7 * str) continue;
      const run = near > 0.55 ? 3 : 2;
      g.fillStyle = near > 0.55 ? `rgba(255,206,128,${(0.9 * flick).toFixed(2)})` : `rgba(255,150,64,${(0.65 * flick).toFixed(2)})`;
      g.fillRect(cx0, ey, run, 1);
    }
  });
  // 炎 (外=橙 / 中=黄 / 芯=白 / 根もと=青)
  const fx = wx + lean;
  const px = (c: string, x: number, y: number, ww = 1, hh = 1) => { g.fillStyle = c; g.fillRect(x, y, ww, hh); };
  px('#ff8a2a', fx - 1, wy - 3, 3, 3);
  px('#ff8a2a', fx, wy - hgt, 1, hgt - 2);
  if (hgt >= 6) px('#ff8a2a', fx + lean * 0, wy - hgt - 0, 1, 1);
  px('#ffc84a', fx, wy - 3, 1, 3); px('#ffc84a', fx, wy - hgt + 1, 1, 2);
  px('#fff6c8', fx, wy - 2, 1, 2);
  px('#6aa0ff', fx, wy, 1, 1);
  g.restore();
}

function drawTeru(f: FrameCtx) {
  const { g, t, w, dt } = f;
  const want = w.kind === 'rain' || w.kind === 'cloudy' || w.kind === 'thunder';
  teruA += ((want ? 1 : 0) - teruA) * Math.min(1, dt * 2.5);
  if (teruA < 0.03) return;
  const T = f.it;
  const night = f.sky.night;
  const rimQ = Math.round(clamp(night * 6, 0, 6) * (1 - f.vis.gray * 0.4));
  const k = `${T.key}|${rimQ}`;
  if (!teru || teruKey !== k) { teru = sprTeru((h) => T.c(h), rimQ > 0 ? (rimQ / 6) * 0.62 : 0); teruKey = k; }
  const wind = f.vis.wind;
  const amp = wind < 0.5 ? 0 : clamp(0.6 + wind * 0.38, 0, 3.6);
  const gust = Math.sin(t * 0.9) * 0.5 + Math.sin(t * 2.3) * 0.25;
  const sway = (Math.sin(t * (1.7 + wind * 0.07)) * 0.75 + gust * 0.5) * amp;
  const X = 172, Y = 12;     // ひもを掛ける釘 (窓枠の上のすみ。方立のとなり)
  g.save();
  g.globalAlpha = teruA;
  g.imageSmoothingEnabled = false;
  g.fillStyle = T.c('#2a1a0d'); g.fillRect(X - 1, Y - 1, 3, 1); g.fillStyle = T.c('#b8a070'); g.fillRect(X, Y - 1, 1, 1);   // 釘
  const H = teru.h;
  // 行ごとに 1 ドット単位でずらす (上ほど小さく、下ほど大きく振れる)
  for (let r = 0; r < H; r++) {
    const off = Math.round(sway * Math.pow(r / (H - 1), 1.35));
    g.drawImage(teru.cv, 0, r * 2, teru.cv.width, 2, X - teru.cx! + off, Y + r, teru.w, 1);
  }
  g.restore();
}
let teruA = 0;

/** カウンター上のこものすべて */
export function drawProps(f: FrameCtx) {
  const season = seasonOf(f.w.month);
  ensure(f, season);
  blit(f.g, layer!, 0, Y0);
  if (season === 'summer') drawChimeStrip(f);
  if (season === 'winter') drawCandle(f);
  drawClockHands(f);
  drawSteam(f);
  drawTeru(f);
}

/** てるてる坊主を出す天気か (確認用) */
export const teruVisible = () => teruA;
