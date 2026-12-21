/**
 * ご当地の植物 (高精細ドット絵)。樹形・葉・花のつき方を種ごとに描き分ける。
 * 1 度だけ S 倍密度のキャンバスに焼き、風のゆれは呼び出し側が傾けて表現する。
 */
import { Px, Ctx, Col, sh, thickLine } from './px';
import { PlantSpec } from '../data/prefectureData';
import { mulberry32 } from '../util';
import { S } from './hires';

export const FW = 76, FH = 64, FAX = 38, FAY = 59;

type Rnd = () => number;
const has = (f: string[] | undefined, k: string) => !!f && f.includes(k);

/* ───────── 共通部品 ───────── */

/** 点描の葉・花 (光は左上) */
function speckle(px: Px, rnd: Rnd, cx: number, cy: number, rx: number, ry: number, n: number, cs: string[], sz = 0.5) {
  for (let k = 0; k < n; k++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd());
    const x = cx + Math.cos(a) * r * rx, y = cy + Math.sin(a) * r * ry;
    const lightness = (-Math.cos(a) * 0.5 - Math.sin(a) * 0.6) * r;      // 左上ほど明るい
    const ci = Math.max(0, Math.min(cs.length - 1, Math.floor((lightness * 0.8 + 0.5 + (rnd() - 0.5) * 0.5) * cs.length)));
    px.rect(cs[ci], x, y, sz, sz);
  }
}

/** 房状の樹冠: 暗い土台 → 後ろの房 → 前の房 (それぞれ 4 階調で立体に) */
function crown(px: Px, rnd: Rnd, cx: number, cy: number, rx: number, ry: number, n: number, r: number, c: string, o: { flat?: number } = {}) {
  px.ell(sh(c, -0.34), cx, cy + 0.6, rx, ry);
  const pts: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.6, rr = 0.55 + rnd() * 0.4;
    pts.push([cx + Math.cos(a) * rx * rr, cy + Math.sin(a) * ry * rr * (o.flat ?? 1), r * (0.8 + rnd() * 0.5)]);
  }
  pts.push([cx, cy - ry * 0.1, r * 1.25]);
  pts.sort((a, b) => (b[1] - a[1]) + (b[0] - a[0]) * 0.2);                 // 右下 → 左上の順に
  for (const [x, y, rad] of pts) px.blob(c, x, y, rad, rad * 0.85, { dark: -0.28, light: 0.18 });
}

function trunk(px: Px, c: string, x: number, h: number, w0: number, w1: number, lean = 0) {
  const top = FAY - h;
  px.poly(c, [[x - w0 / 2, FAY], [x + w0 / 2, FAY], [x + lean + w1 / 2, top], [x + lean - w1 / 2, top]]);
  px.poly(sh(c, 0.22), [[x - w0 / 2, FAY], [x - w0 / 2 + 0.5, FAY], [x + lean - w1 / 2 + 0.5, top], [x + lean - w1 / 2, top]]);
  px.poly(sh(c, -0.34), [[x + w0 / 2 - 1, FAY], [x + w0 / 2, FAY], [x + lean + w1 / 2, top], [x + lean + w1 / 2 - 1, top]]);
  // 根元の張り
  px.poly(c, [[x - w0 / 2 - 1.4, FAY], [x - w0 / 2, FAY - 2], [x + w0 / 2, FAY - 2], [x + w0 / 2 + 1.4, FAY]]);
}
const branch = (px: Px, c: string, x0: number, y0: number, x1: number, y1: number, w0 = 1.4, w1 = 0.6) => thickLine(px, c, x0, y0, x1, y1, w0, w1);
function shadow(px: Px, w: number) { px.g.globalAlpha = 0.28; px.ell('#1a2410', FAX + 1, FAY + 0.6, w, w * 0.14); px.g.globalAlpha = 1; }

/** 花の頭を (ox,oy) を中心に k 倍に拡大して描くための Px の写し */
function scalePx(px: Px, ox: number, oy: number, k: number): Px {
  const X = (v: number) => ox + (v - ox) * k, Y = (v: number) => oy + (v - oy) * k;
  const P = (pts: [number, number][]) => pts.map(([a, b]) => [X(a), Y(b)] as [number, number]);
  return {
    g: px.g,
    rect: (c: string, x: number, y: number, w = 0.5, h = 0.5) => px.rect(c, X(x), Y(y), w * k, h * k),
    ell: (c: string, x: number, y: number, rx: number, ry = rx) => px.ell(c, X(x), Y(y), rx * k, ry * k),
    blob: (c: string, x: number, y: number, rx: number, ry: number, o?: object) => px.blob(c, X(x), Y(y), rx * k, ry * k, o),
    poly: (c: string, pts: [number, number][]) => px.poly(c, P(pts)),
    line: (c: string, x0: number, y0: number, x1: number, y1: number, w = 0.5) => px.line(c, X(x0), Y(y0), X(x1), Y(y1), Math.max(0.5, w * k)),
    curve: (c: string, x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, w = 0.5, w1 = w) => px.curve(c, X(x0), Y(y0), X(cx), Y(cy), X(x1), Y(y1), Math.max(0.5, w * k), Math.max(0.5, w1 * k)),
  } as unknown as Px;
}
const HEAD_K: Record<string, number> = { lily: 1.35, tulip: 1.35, bell: 1.4, trumpet: 1.3, iris: 1.2, daisy: 1.25, spider: 1.1, thistle: 1.2, bud: 1.25, pea: 1.3, peony: 1.1, rose: 1.15, hibiscus: 1.0 };

/* ───────── 花の形 ───────── */
function bloomHead(px: Px, s: PlantSpec, x: number, y: number, rnd: Rnd, i: number) {
  const [c0, c1] = s.c, f = s.f;
  const P = (c: string, pts: [number, number][]) => px.poly(c, pts.map(([a, b]) => [x + a, y + b] as [number, number]));
  if (has(f, 'lily')) {                       // ヤマユリ: 反り返る 6 枚の大きな花びらと斑点
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + 0.2, ca = Math.cos(a), sa = Math.sin(a) * 0.78, L = 5.6;
      px.poly(k % 2 ? c0 : sh(c0, -0.06), [[x + ca * 0.6, y + sa * 0.6 - 0.4], [x + ca * L * 0.55 - sa * 1.6, y + sa * L * 0.55 + ca * 0.8], [x + ca * L, y + sa * L], [x + ca * L * 0.55 + sa * 1.6, y + sa * L * 0.55 - ca * 0.8]]);
      px.line('#e8c850', x, y, x + ca * L * 0.65, y + sa * L * 0.65, 0.5);                 // 中央の黄すじ
      for (let m = 0; m < 3; m++) px.rect('#a8402e', x + ca * (2.2 + m * 0.9) + ((m + k) % 2) * 0.4, y + sa * (2.2 + m * 0.9), 0.5, 0.5);
    }
    for (let k = 0; k < 4; k++) { px.line('#d8d0a0', x, y, x + (k - 1.5) * 1.5, y - 3.6 + Math.abs(k - 1.5) * 0.6, 0.5); px.rect('#b8501c', x + (k - 1.5) * 1.5 - 0.25, y - 4.2 + Math.abs(k - 1.5) * 0.6, 0.9, 0.9); }
    return;
  }
  if (has(f, 'hibiscus')) {                   // ハイビスカス: 大きな 5 枚の花びらと長い雄しべ
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 - 1.3;
      px.blob(k % 2 ? c0 : sh(c0, 0.06), x + Math.cos(a) * 3.6, y + Math.sin(a) * 3.2, 3.1, 2.8, { dark: -0.22, light: 0.2 });
    }
    px.blob(sh(c0, -0.5), x, y, 1.7, 1.5, { dark: -0.2 });
    thickLine(px, '#f6d84a', x, y, x + 3.6, y - 5.6, 0.7, 0.5);
    for (let k = 0; k < 5; k++) px.rect(k % 2 ? '#f6c830' : '#e8a020', x + 3.2 + (k - 2) * 0.35, y - 6.1 + Math.abs(k - 2) * 0.35, 0.5, 0.5);
    px.rect('#fff2a0', x + 3.2, y - 6.3, 0.5, 0.5);
    px.rect('#d8283c', x + 4.0, y - 6.5, 0.7, 0.7);
    return;
  }
  if (has(f, 'tulip')) { px.blob(c0, x, y - 0.5, 2.6, 3.2, { dark: -0.22, light: 0.18 }); px.poly(sh(c0, -0.3), [[x - 2.4, y - 1.5], [x - 1.2, y - 4.4], [x, y - 2.0]]); px.poly(sh(c0, 0.1), [[x + 2.4, y - 1.5], [x + 1.2, y - 4.4], [x, y - 2.0]]); px.poly(c1, [[x - 1.0, y - 1.2], [x - 0.5, y - 3.6], [x + 0.1, y - 1.2]]); return; }
  if (has(f, 'bell')) {                       // リンドウ・クロユリ: 釣り鐘
    px.poly(c0, [[x - 1.6, y - 4], [x + 1.6, y - 4], [x + 2.6, y], [x - 2.6, y]]);
    px.poly(c1, [[x - 1.6, y - 4], [x - 0.8, y - 4], [x - 1.4, y]]); px.poly(sh(c0, -0.3), [[x + 1.0, y - 4], [x + 1.6, y - 4], [x + 2.6, y], [x + 1.6, y]]);
    for (let k = 0; k < 5; k++) px.poly(sh(c0, k % 2 ? -0.12 : 0.05), [[x - 2.6 + k * 1.06, y], [x - 1.6 + k * 1.06, y], [x - 2.0 + k * 1.06, y + 1.1]]);
    return;
  }
  if (has(f, 'trumpet')) {                    // スイセン: 6 枚の白い花びらと黄色いラッパ
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; px.blob(c0, x + Math.cos(a) * 2.8, y + Math.sin(a) * 2.5, 1.9, 1.6, { dark: -0.1, light: 0.06 }); }
    px.blob(c1, x + 0.4, y, 1.6, 1.4, { dark: -0.2, light: 0.15 }); px.rect(sh(c1, -0.4), x - 0.1, y - 0.1, 1, 0.8); return;
  }
  if (has(f, 'iris')) {                       // アヤメ類: 立つ 3 枚と垂れる 3 枚
    P(c0, [[-1.2, -0.5], [-0.8, -4.8], [0.2, -5.2], [1.2, -4.8], [1.4, -0.5]]); P(sh(c0, 0.18), [[-1.2, -0.5], [-0.8, -4.8], [-0.4, -4.6], [-0.5, -0.5]]);
    P(c0, [[-2.2, -2.8], [-4.6, -3.6], [-5.2, -1.4], [-3.0, -0.6]]); P(sh(c0, -0.08), [[2.2, -2.8], [4.6, -3.6], [5.2, -1.4], [3.0, -0.6]]);
    P(sh(c0, -0.18), [[-2.6, 0], [-1.0, 0.6], [-0.2, 3.4], [-2.4, 3.0]]); P(sh(c0, -0.1), [[2.6, 0], [1.0, 0.6], [0.2, 3.4], [2.4, 3.0]]);
    P('#f4e07a', [[-0.5, 0.2], [0.5, 0.2], [0.4, 2.4], [-0.4, 2.4]]); return;
  }
  if (has(f, 'peony')) {                      // ボタン・シャクヤク: 幾重にも重なる花びら
    px.blob(sh(c0, -0.12), x, y, 5.0, 4.2, { dark: -0.2, light: 0.1 });
    px.blob(c0, x - 0.3, y - 0.4, 4.0, 3.3, { dark: -0.15, light: 0.18 });
    px.blob(c1, x - 0.5, y - 0.6, 2.4, 1.9, { dark: -0.1, light: 0.18 });
    for (let k = 0; k < 8; k++) px.rect(sh(c0, -0.3), x - 3.4 + k * 0.9, y - 1.6 + (k % 3) * 1.4, 0.5, 0.5);
    px.rect('#f6d84a', x - 0.5, y - 0.8, 1.2, 1); return;
  }
  if (has(f, 'rose')) { px.blob(sh(c0, -0.2), x, y, 4.2, 3.7, { dark: -0.2 }); px.blob(c0, x, y, 3.2, 2.8, { dark: -0.15, light: 0.15 }); px.blob(c1, x - 0.6, y - 0.6, 1.8, 1.5, { dark: -0.15, light: 0.1 }); px.curve(sh(c0, -0.45), x - 2, y + 0.4, x, y - 1.8, x + 1.8, y + 0.6, 0.5); px.curve(sh(c0, -0.4), x - 1.2, y - 0.6, x + 0.2, y + 1.2, x + 1.2, y - 0.8, 0.5); return; }
  if (has(f, 'daisy')) { for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; px.line(c0, x + Math.cos(a) * 1.4, y + Math.sin(a) * 1.4, x + Math.cos(a) * 3.8, y + Math.sin(a) * 3.8, 0.75); } px.blob(c1, x, y, 1.5, 1.5, { dark: -0.25, light: 0.15 }); return; }
  if (has(f, 'spider')) { for (let k = 0; k < 9; k++) { const a = -Math.PI / 2 + (k - 4) * 0.4; px.curve(c0, x, y, x + Math.cos(a) * 3.4, y + Math.sin(a) * 4.4 - 1.6, x + Math.cos(a) * 6.2, y + Math.sin(a) * 5.4 + 0.6, 0.5); } px.rect('#e8e0a0', x - 0.25, y - 0.5, 0.5, 1); return; }
  if (has(f, 'thistle')) { for (let k = 0; k < 11; k++) { const a = (k / 11) * Math.PI * 2; px.line(k % 2 ? c0 : c1, x, y, x + Math.cos(a) * 3.8, y + Math.sin(a) * 3.0, 0.5); } px.blob(sh(c0, -0.3), x, y + 0.6, 2.1, 1.8, { dark: -0.2 }); for (let k = 0; k < 6; k++) px.rect('#5a8a44', x - 2.6 + k, y + 2.4, 0.5, 1.2); return; }
  if (has(f, 'bud')) { px.blob('#b8d070', x, y - 0.4, 2.8, 3.2, { dark: -0.26, light: 0.2 }); for (let k = 0; k < 4; k++) px.curve('#8aa850', x - 2.2, y - 1.5 + k * 1.1, x, y - 0.6 + k * 1.1, x + 2.2, y - 1.5 + k * 1.1, 0.5); px.rect('#e6f0b0', x - 0.6, y - 3.2, 1.2, 0.9); return; }
  if (has(f, 'pea')) { for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; px.blob(k % 2 ? c0 : c1, x + Math.cos(a) * 2.4, y + Math.sin(a) * 2.0, 1.3, 1.2, { dark: -0.14, light: 0.14 }); } px.blob(sh(c0, -0.1), x, y, 1.3, 1.2); return; }
  // 標準: 5 枚の花びら (サクラソウは先が割れる)
  for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2 + i * 0.7 - 1.2; px.blob(k % 2 ? c0 : sh(c0, 0.05), x + Math.cos(a) * 2.8, y + Math.sin(a) * 2.5, 2.1, 1.9, { dark: -0.18, light: 0.16 }); }
  px.blob('#f6d630', x, y, 1.1, 1.0, { dark: -0.1 }); void rnd;
}

function stemLeaf(px: Px, c: string, x0: number, y0: number, x1: number, y1: number) {
  thickLine(px, sh(c, -0.1), x0, y0, x1, y1, 0.9, 0.5);
}
function leaf(px: Px, c: string, x: number, y: number, dx: number, dy: number, w = 1.4) {
  px.poly(c, [[x, y], [x + dx * 0.5 - dy * w * 0.4, y + dy * 0.5 + dx * w * 0.4], [x + dx, y + dy], [x + dx * 0.5 + dy * w * 0.4, y + dy * 0.5 - dx * w * 0.4]]);
  px.line(sh(c, 0.25), x, y, x + dx * 0.9, y + dy * 0.9, 0.25);
}

/* ───────── 花 (stem + head) ───────── */
function drawBloom(px: Px, s: PlantSpec, rnd: Rnd, bloom: boolean) {
  const lc = s.c[2];
  const hib = has(s.f, 'hibiscus'), big = hib || has(s.f, 'lily') || has(s.f, 'peony') || has(s.f, 'rose');
  const n = hib ? 2 : 3;
  for (let i = 0; i < n; i++) {
    const x0 = FAX + (i - (n - 1) / 2) * (hib ? 13 : 9) + (rnd() - 0.5) * 1.5;
    const h = (big ? 24 : 21) + (i % 2) * 4 + (i === 1 ? 2 : 0);
    const topX = x0 + (rnd() - 0.5) * 4;
    px.curve(sh(lc, -0.05), x0, FAY, x0 + (topX - x0) * 0.1, FAY - h * 0.5, topX, FAY - h, 1.1, 0.7);
    // 根生葉と茎葉
    const nl = big ? 4 : 3;
    for (let k = 0; k < nl; k++) {
      const yy = FAY - 3 - k * (h / (nl + 0.8)), side = k % 2 ? 1 : -1;
      leaf(px, k % 2 ? sh(lc, 0.12) : sh(lc, -0.12), x0 + (topX - x0) * (1 - (yy - (FAY - h)) / h) , yy, side * (hib ? 6.4 : 5.6), -1.8 - k * 0.2, hib ? 1.9 : 1.5);
    }
    for (let k = -1; k <= 1; k++) leaf(px, sh(lc, -0.2), x0, FAY - 0.5, k * 4.2, -5.4 + Math.abs(k) * 2.2, 1.2);
    if (bloom) {
      const key = Object.keys(HEAD_K).find((k) => has(s.f, k));
      const hk = key ? HEAD_K[key] : 1.35;
      bloomHead(scalePx(px, topX, FAY - h - 1.5, hk), s, topX, FAY - h - 1.5, rnd, i);
    }
    else { px.blob(sh(lc, 0.18), topX, FAY - h - 1.5, 1.5, 2.0, { dark: -0.25, light: 0.15 }); }
  }
  void stemLeaf;
}

/* ───────── ラベンダー / ハギ (spike) ───────── */
function drawHagi(px: Px, s: PlantSpec, rnd: Rnd, bloom: boolean) {
  const [c0, c1, lc] = s.c;
  // 株元から立ち上がって、弓なりにしなる枝。枝いっぱいに小さな蝶形花がつく
  for (let i = 0; i < 7; i++) {
    const dir = i % 2 ? 1 : -1, x0 = FAX + (i - 3) * 3.2;
    const reach = 11 + (i % 3) * 5, h = 20 + (i % 4) * 3;
    const pts: [number, number][] = [];
    for (let k = 0; k <= 16; k++) { const u = k / 16; pts.push([x0 + dir * reach * Math.pow(u, 1.5) * (0.55 + u * 0.45), FAY - h * Math.sin(u * Math.PI * 0.62) + Math.pow(u, 3) * 8]); }
    for (let k = 0; k + 1 < pts.length; k++) thickLine(px, k % 4 === 0 ? sh(lc, 0.1) : sh(lc, -0.18), pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1], 0.9, 0.5);
    for (let k = 1; k < pts.length; k += 2) {
      const [x, y] = pts[k];
      leaf(px, k % 4 === 1 ? sh(lc, 0.08) : sh(lc, -0.1), x, y, dir * 2.2, 1.2, 0.9); leaf(px, sh(lc, 0.14), x, y, -dir * 1.6, -1.6, 0.8);
      if (bloom && k > 3) { px.blob(c0, x + dir * 0.6, y - 0.7, 1.15, 0.95, { dark: -0.22, light: 0.22 }); px.blob(c1, x - dir * 0.6, y + 0.7, 0.95, 0.85, { dark: -0.2, light: 0.2 }); }
    }
  }
}

function drawSpike(px: Px, s: PlantSpec, rnd: Rnd, bloom: boolean) {
  const [c0, c1, lc] = s.c;
  if (has(s.f, 'arch')) { drawHagi(px, s, rnd, bloom); return; }
  const arch = false;
  const N = arch ? 6 : 9;
  for (let i = 0; i < N; i++) {
    const x0 = FAX - 24 + i * (48 / (N - 1)) + (rnd() - 0.5) * 2;
    const h = (arch ? 17 : 22) + rnd() * 5;
    const lean = arch ? (i - (N - 1) / 2) * 3.0 : (rnd() - 0.5) * 3;
    const pts: [number, number][] = [];
    for (let k = 0; k <= 12; k++) { const u = k / 12; pts.push([x0 + lean * Math.pow(u, 1.6) + Math.sin(u * 2 + i) * 0.5, FAY - u * h + (arch ? Math.pow(u, 3) * 5 : 0)]); }
    for (let k = 0; k + 1 < pts.length; k++) thickLine(px, k % 3 === 0 ? sh(lc, 0.12) : sh(lc, -0.08), pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1], 0.8, 0.5);
    if (bloom) {
      const from = arch ? 0.28 : 0.62;
      for (let k = Math.floor(from * 12); k <= 12; k++) {
        const [x, y] = pts[k], u = k / 12;
        const w = arch ? 1.6 : 1.2 * (1 - (u - from) * 0.35);
        px.blob(k % 2 ? c0 : c1, x - w * 0.6, y, w, arch ? 1.0 : 1.5, { dark: -0.22, light: 0.2 });
        px.blob(k % 2 ? c1 : c0, x + w * 0.6, y - 0.6, w * 0.9, arch ? 0.9 : 1.3, { dark: -0.2, light: 0.2 });
      }
    }
    leaf(px, sh(lc, -0.22), x0, FAY - 0.5, -3.4, -4.8, 0.9); leaf(px, sh(lc, -0.12), x0, FAY - 0.5, 3.4, -5.2, 0.9);
  }
}

/* ───────── 低木 (つつじ・シャクナゲ・クスノキ) ───────── */
function drawShrub(px: Px, s: PlantSpec, rnd: Rnd, bloom: boolean) {
  const [c0, c1, lc] = s.c;
  const name = s.name;
  shadow(px, 22);
  if (name === 'クスノキ') {
    // 大きな常緑樹: 若葉の明るい黄緑が樹冠の上にのる
    trunk(px, '#5a4632', FAX, 20, 6, 4.4, -0.5);
    branch(px, '#5a4632', FAX, FAY - 16, FAX - 12, FAY - 26, 2.0, 0.8); branch(px, '#5a4632', FAX, FAY - 16, FAX + 12, FAY - 27, 2.0, 0.8);
    crown(px, rnd, FAX, FAY - 32, 26, 15, 14, 8.4, sh(lc, -0.1));
    if (bloom) for (let k = 0; k < 40; k++) { const a = rnd() * Math.PI, rr = 0.4 + rnd() * 0.6; px.blob(rnd() > 0.4 ? c1 : c0, FAX - Math.cos(a) * 25 * rr, FAY - 34 - Math.sin(a) * 14 * rr, 1.5, 1.1, { dark: -0.12, light: 0.2 }); }
    speckle(px, rnd, FAX, FAY - 32, 26, 15, 90, [sh(lc, -0.3), sh(lc, -0.12), lc, sh(lc, 0.22)]);
    return;
  }
  const carpet = name === 'ウンゼンツツジ' || name === 'ミヤマキリシマ';
  const rx = carpet ? 25 : 19, ry = carpet ? 11 : 15, cy = FAY - ry + 1;
  if (!carpet) { branch(px, '#4a3a2c', FAX - 4, FAY, FAX - 9, FAY - 8, 1.6, 0.8); branch(px, '#4a3a2c', FAX + 4, FAY, FAX + 8, FAY - 9, 1.6, 0.8); }
  crown(px, rnd, FAX, cy, rx, ry, carpet ? 13 : 11, carpet ? 7.5 : 6.4, sh(lc, -0.1));
  const shaku = name === 'シャクナゲ';
  if (shaku) {
    // 艶のある長い葉が放射状に、花は丸い房
    for (let k = 0; k < 16; k++) { const a = Math.PI + (k / 15) * Math.PI; leaf(px, k % 2 ? sh(lc, 0.1) : sh(lc, -0.15), FAX + Math.cos(a) * 6, cy + 5 + Math.sin(a) * 3, Math.cos(a) * 9, Math.sin(a) * 7.5, 1.4); }
    if (bloom) for (let k = 0; k < 6; k++) {
      const bx = FAX - 12 + k * 4.8 + (rnd() - 0.5) * 2, by = FAY - 22 - (k % 3) * 3.2 + (rnd() - 0.5) * 2;
      for (let j = 0; j < 7; j++) { const a = (j / 7) * Math.PI * 2; px.blob(j % 2 ? c0 : c1, bx + Math.cos(a) * 2.3, by + Math.sin(a) * 2.0, 1.6, 1.4, { dark: -0.2, light: 0.2 }); }
      px.blob(sh(c0, 0.12), bx, by, 1.6, 1.4, { dark: -0.12 });
    }
    return;
  }
  speckle(px, rnd, FAX, cy, rx, ry, 70, [sh(lc, -0.3), sh(lc, -0.12), lc, sh(lc, 0.2)]);
  if (bloom) {
    const dense = carpet ? 62 : name === 'ヤシオツツジ' ? 38 : 20;
    for (let k = 0; k < dense; k++) {
      const a = Math.PI + rnd() * Math.PI, rr = Math.sqrt(rnd());
      const x = FAX + Math.cos(a) * rx * 0.95 * rr, y = cy + Math.sin(a) * ry * 0.95 * rr - (carpet ? 1 : 0);
      const sz = carpet ? 1.5 : 1.9;
      // 漏斗形の花: 5 弁の小さな塊
      px.blob(k % 3 === 0 ? c1 : c0, x, y, sz, sz * 0.85, { dark: -0.22, light: 0.2 });
      if (!carpet && k % 4 === 0) { px.rect(sh(c0, -0.45), x - 0.25, y - 0.25, 0.5, 0.5); px.rect('#f6d630', x + 0.6, y - 1.2, 0.5, 0.5); }
    }
  }
}

/* ───────── 樹木 ───────── */
function treeFlower(px: Px, rnd: Rnd, cx: number, cy: number, rx: number, ry: number, n: number, c0: string, c1: string, sz = 1.4, centre = true) {
  for (let k = 0; k < n; k++) {
    const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd());
    const x = cx + Math.cos(a) * rx * rr, y = cy + Math.sin(a) * ry * rr;
    const lit = -Math.cos(a) * 0.4 - Math.sin(a) * 0.6;
    const c = lit > 0.25 ? c1 : lit > -0.2 ? c0 : sh(c0, -0.2);
    px.blob(c, x, y, sz, sz * 0.85, { dark: -0.14, light: 0.14 });
    if (centre && k % 3 === 0) px.rect(sh(c0, -0.5), x - 0.25, y - 0.25, 0.5, 0.5);
  }
}

function drawTree(px: Px, s: PlantSpec, rnd: Rnd, bloom: boolean, wind: number) {
  const [c0, c1, lc] = s.c;
  const name = s.name, f = s.f;
  const bark = '#5a4636', barkD = '#3a2a20';
  void wind;
  shadow(px, 22);

  /* ── ウメ: ごつごつした幹と細く角ばった枝に、点々と小さな花 ── */
  if (name.startsWith('ウメ') || name === 'ブンゴウメ') {
    const tw: [number, number][] = [[FAX - 1, FAY], [FAX - 3, FAY - 9], [FAX + 1, FAY - 15], [FAX - 2, FAY - 20]];
    for (let k = 0; k + 1 < tw.length; k++) branch(px, k % 2 ? bark : sh(bark, -0.1), tw[k][0], tw[k][1], tw[k + 1][0], tw[k + 1][1], 4.4 - k * 1.0, 3.4 - k * 0.9);
    px.rect(sh(bark, 0.25), FAX - 3.6, FAY - 8, 0.5, 6); px.rect(barkD, FAX + 0.5, FAY - 12, 0.5, 7);
    px.poly(bark, [[FAX - 5, FAY], [FAX - 2, FAY - 3], [FAX + 3, FAY - 3], [FAX + 6, FAY]]);
    const tips: [number, number][] = [];
    const grow = (x: number, y: number, ang: number, len: number, w: number, depth: number) => {
      const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
      branch(px, bark, x, y, x2, y2, w, Math.max(0.5, w * 0.6));
      if (depth <= 0) { tips.push([x2, y2]); return; }
      const k = depth > 2 ? 3 : 2;
      for (let i = 0; i < k; i++) grow(x2, y2, ang + (rnd() - 0.5) * 1.6 + (i - (k - 1) / 2) * 0.5, len * (0.62 + rnd() * 0.2), Math.max(0.5, w * 0.6), depth - 1);
    };
    grow(FAX - 2, FAY - 20, -Math.PI / 2 - 1.0, 9, 2.4, 3); grow(FAX - 2, FAY - 20, -Math.PI / 2 + 0.9, 10, 2.4, 3); grow(FAX + 0.5, FAY - 14, -0.3, 8, 2.0, 3); grow(FAX - 2, FAY - 12, -Math.PI + 0.35, 9, 2.0, 3); grow(FAX - 2, FAY - 20, -Math.PI / 2 - 0.1, 8, 2.0, 3);
    if (bloom) {
      for (const [x, y] of tips) {
        for (let m = 0; m < 3; m++) {
          const fx = x + (rnd() - 0.5) * 3.4, fy = y + (rnd() - 0.5) * 3.0;
          for (let a = 0; a < 5; a++) { const an = (a / 5) * Math.PI * 2; px.rect(a % 2 ? c0 : c1, fx + Math.cos(an) * 0.9 - 0.25, fy + Math.sin(an) * 0.9 - 0.25, 0.6, 0.6); }
          px.rect('#e8b838', fx - 0.25, fy - 0.25, 0.5, 0.5);
        }
      }
    } else for (const [x, y] of tips) { leaf(px, sh(lc, 0.05), x, y, -2, -1.4, 1); leaf(px, sh(lc, -0.15), x, y, 2, -1.6, 1); }
    return;
  }

  /* ── シダレザクラ: 長く垂れる枝が花のカーテンになる ── */
  if (has(f, 'weep')) {
    trunk(px, barkD, FAX - 1, 24, 6, 3.6, -1);
    branch(px, barkD, FAX - 2, FAY - 22, FAX - 15, FAY - 30, 2.4, 1); branch(px, barkD, FAX - 2, FAY - 22, FAX + 14, FAY - 31, 2.4, 1);
    const cc = bloom ? c0 : lc, cl = bloom ? c1 : sh(lc, 0.2), cd = bloom ? sh(c0, -0.2) : sh(lc, -0.3);
    crown(px, rnd, FAX - 1, FAY - 33, 17, 8, 8, 6.6, cc);
    for (let k = -12; k <= 12; k += 1.2) {            // 垂れる枝
      const len = 14 + rnd() * 12 - Math.abs(k) * 0.45, x0 = FAX - 1 + k * 1.15, y0 = FAY - 32 + Math.abs(k) * 0.28;
      for (let j = 0; j < len; j += 0.5) {
        const sway = Math.sin(j * 0.25 + k) * 0.5;
        px.rect(j % 3 === 0 ? cl : j % 2 ? cc : cd, x0 + sway, y0 + j, 0.5 + (j < 8 ? 0.5 : 0), 0.5);
        if (bloom && j % 2 === 0 && rnd() > 0.4) px.rect(rnd() > 0.5 ? cl : cc, x0 + sway + (rnd() > 0.5 ? 0.5 : -0.5), y0 + j, 0.9, 0.9);
      }
    }
    if (bloom) treeFlower(px, rnd, FAX - 1, FAY - 33, 16, 7, 40, c0, c1, 1.3);
    return;
  }

  /* ── ブドウ棚 (マスカット): 棚の上に葉、房がぶら下がる ── */
  if (has(f, 'grape')) {
    for (const x of [FAX - 24, FAX + 24]) { px.rect(barkD, x - 0.8, FAY - 30, 1.6, 30); px.rect(sh(barkD, 0.25), x - 0.8, FAY - 30, 0.5, 30); }
    px.rect(sh(barkD, 0.1), FAX - 27, FAY - 31, 54, 1.2); px.rect(sh(barkD, 0.25), FAX - 27, FAY - 31, 54, 0.5);
    for (let k = -4; k <= 4; k++) px.rect(barkD, FAX + k * 6, FAY - 30.5, 0.5, 1);
    crown(px, rnd, FAX, FAY - 35, 28, 5.5, 14, 7.4, lc, { flat: 0.7 });
    speckle(px, rnd, FAX, FAY - 35, 28, 5.5, 70, [sh(lc, -0.3), sh(lc, -0.1), lc, sh(lc, 0.24)], 0.7);
    if (bloom) for (let b = 0; b < 8; b++) {
      const bx = FAX - 21 + b * 6 + (rnd() - 0.5) * 2, by = FAY - 30;
      const rows = 6 + (b % 3);
      for (let r = 0; r < rows; r++) {
        const w = Math.max(1, Math.round((rows - r) * 0.6 + 0.8));
        for (let c = 0; c < w; c++) {
          const gx = bx + (c - (w - 1) / 2) * 1.5, gy = by + r * 1.5 + 1;
          px.blob(c0, gx, gy, 0.95, 0.95, { dark: -0.2, light: 0.2 });
          px.rect(c1, gx - 0.4, gy - 0.45, 0.5, 0.5);
        }
      }
      px.rect('#6a5a3a', bx - 0.25, by, 0.5, 1.4);
    }
    return;
  }

  /* ── モミジ: 薄い樹冠が段になって重なる。掌の形の葉が赤〜橙 ── */
  if (name === 'モミジ') {
    trunk(px, '#5a4a40', FAX, 26, 4.2, 2.2, 0.8);
    branch(px, '#5a4a40', FAX, FAY - 14, FAX - 14, FAY - 20, 1.6, 0.8); branch(px, '#5a4a40', FAX, FAY - 20, FAX + 15, FAY - 26, 1.6, 0.8); branch(px, '#5a4a40', FAX + 1, FAY - 25, FAX - 11, FAY - 33, 1.4, 0.7);
    const leaves = bloom ? [c0, c1, '#f2a22a', '#c8281c'] : [lc, sh(lc, 0.16), sh(lc, -0.14), sh(lc, 0.06)];
    const tiers: [number, number, number, number][] = [[FAX - 13, FAY - 19, 11, 4.6], [FAX + 14, FAY - 25, 11, 4.4], [FAX - 10, FAY - 32, 11, 4.4], [FAX + 4, FAY - 37, 13, 5]];
    for (const [x, y, rx, ry] of tiers) {
      px.ell(sh(leaves[0], -0.38), x, y + 0.8, rx, ry);
      for (let k = 0; k < 60; k++) {
        const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd());
        const lx = x + Math.cos(a) * rx * rr, ly = y + Math.sin(a) * ry * rr;
        const lit = -Math.cos(a) * 0.3 - Math.sin(a) * 0.7;
        const c = lit > 0.3 ? leaves[1] : lit > -0.1 ? leaves[(k % 2) ? 2 : 3] : leaves[0];
        // 掌状の葉: 5 本の指
        px.rect(c, lx - 0.25, ly - 0.75, 0.5, 1.5); px.rect(c, lx - 0.75, ly - 0.25, 1.5, 0.5); px.rect(c, lx - 0.5, ly - 0.5, 1.0, 1.0);
      }
    }
    return;
  }

  /* ── オリーブ: よじれた太い幹、まばらな銀緑の細い葉 ── */
  if (has(f, 'olive')) {
    const g = [FAX - 3, FAX + 2, FAX - 1, FAX + 3];
    for (let k = 0; k < 3; k++) branch(px, k % 2 ? bark : sh(bark, -0.1), g[k], FAY - k * 8, g[k + 1], FAY - (k + 1) * 8, 6 - k * 1.2, 5 - k * 1.2);
    px.poly(barkD, [[FAX - 1.4, FAY - 2], [FAX + 0.2, FAY - 12], [FAX - 0.4, FAY - 12]]);
    px.poly(bark, [[FAX - 5, FAY], [FAX - 2, FAY - 3], [FAX + 3, FAY - 3], [FAX + 6, FAY]]);
    branch(px, bark, FAX + 3, FAY - 22, FAX - 11, FAY - 31, 2.4, 0.9); branch(px, bark, FAX + 3, FAY - 22, FAX + 14, FAY - 30, 2.4, 0.9); branch(px, bark, FAX + 3, FAY - 24, FAX + 2, FAY - 36, 2, 0.9);
    const sil = '#a8b88a', dk = '#566a40';
    crown(px, rnd, FAX + 1, FAY - 31, 21, 11, 9, 5.4, '#6a7e50');
    px.g.globalAlpha = 0.55; px.ell(sh(dk, -0.2), FAX + 1, FAY - 31, 19, 10); px.g.globalAlpha = 1;
    for (let k = 0; k < 220; k++) {
      const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd());
      const x = FAX + 1 + Math.cos(a) * 21 * rr, y = FAY - 31 + Math.sin(a) * 11 * rr;
      const lit = -Math.cos(a) * 0.4 - Math.sin(a) * 0.6;
      const c = lit > 0.2 ? '#d4e0b0' : k % 3 === 0 ? dk : sil;
      const d = rnd() > 0.5 ? 1 : -1;
      px.line(c, x, y, x + d * 1.6, y - 0.8, 0.5);
    }
    if (bloom) for (let k = 0; k < 7; k++) px.blob('#2a2230', FAX - 12 + rnd() * 28, FAY - 26 - rnd() * 8, 0.8, 0.9, { dark: -0.1, light: 0.3 });
    return;
  }

  /* ── 実のなる木・花の木 (一般形) ── */
  const fruit = has(f, 'fruit');
  const apple = name === 'リンゴ', momo = name === 'モモ';
  const citrus = ['ミカン', 'ナツミカン', 'スダチ', 'ユズ'].includes(name);
  const nashi = name === 'ニジッセイキナシ';
  const fuji = name === 'フジザクラ', yae = name === 'ナラヤエザクラ';
  let th = 20, cw = 26, ch = 14, ccy = FAY - 30;
  if (momo) { th = 20; cw = 16; ch = 19; ccy = FAY - 31; }
  if (citrus) { th = 12; cw = name === 'スダチ' ? 17 : 22; ch = name === 'ユズ' ? 14 : 17; ccy = FAY - 22 - (name === 'スダチ' ? 1 : 0); }
  if (fuji) { th = 11; cw = 21; ch = 12; ccy = FAY - 19; }
  if (apple) { th = 16; cw = 22; ch = 15; ccy = FAY - 27; }
  if (nashi) { th = 22; cw = 20; ch = 17; ccy = FAY - 32; }
  const tc = momo ? '#6a4a3a' : bark;
  trunk(px, tc, FAX, th + 4, citrus ? 5.4 : fuji ? 6.4 : 5.6, citrus ? 4 : 3.8, -0.4);
  if (fuji) { branch(px, tc, FAX - 1, FAY - 4, FAX - 10, FAY - 11, 2.4, 1); branch(px, tc, FAX + 1, FAY - 4, FAX + 10, FAY - 12, 2.4, 1); }
  else if (!citrus) {
    branch(px, tc, FAX, FAY - th + 2, FAX - cw * 0.55, ccy + 3, 2.4, 1); branch(px, tc, FAX, FAY - th + 2, FAX + cw * 0.55, ccy + 3, 2.4, 1);
    branch(px, tc, FAX, FAY - th, FAX - 2, ccy - 3, 2, 1);
  }
  const blossomOn = bloom && !fruit;
  let main = blossomOn ? c0 : lc;
  if (citrus) main = sh(lc, -0.2);
  const n = citrus ? 12 : 11;
  crown(px, rnd, FAX, ccy, cw, ch, n, citrus ? 8.2 : yae ? 7.0 : 7.4, main);
  if (blossomOn) {
    // 花の房: 明るい点と影の点をちりばめる
    treeFlower(px, rnd, FAX - 2, ccy - 1, cw * 0.95, ch * 0.9, nashi ? 70 : yae ? 60 : 85, c0, c1, yae ? 2.0 : nashi ? 1.5 : 1.3, !yae);
    if (nashi) for (let k = 0; k < 16; k++) px.rect('#e86a6a', FAX - 14 + rnd() * 28, ccy - 10 + rnd() * 18, 0.5, 0.5);
    if (momo) for (let k = 0; k < 24; k++) leaf(px, '#6aa44a', FAX - 12 + rnd() * 24, ccy - 14 + rnd() * 26, rnd() > 0.5 ? 2.6 : -2.6, -1.4, 0.9);
    // 散る花びら
    for (let k = 0; k < 7; k++) px.rect(c1, FAX - 22 + rnd() * 44, ccy + ch - 2 + rnd() * 8, 0.6, 0.5);
  } else {
    speckle(px, rnd, FAX - 1, ccy - 1, cw * 0.95, ch * 0.9, 110, [sh(main, -0.32), sh(main, -0.14), main, sh(main, 0.2), sh(main, 0.34)], 0.6);
    if (citrus) {
      // つやのある葉の照り
      for (let k = 0; k < 30; k++) px.rect(sh(main, 0.42), FAX - cw * 0.8 + rnd() * cw * 1.5, ccy - ch * 0.8 + rnd() * ch * 1.2, 0.5, 0.5);
    }
  }
  if (fruit && bloom) {
    const r = name === 'ナツミカン' ? 1.9 : name === 'ユズ' ? 1.7 : name === 'スダチ' ? 1.0 : apple ? 1.6 : 1.5;
    const cnt = name === 'スダチ' ? 24 : name === 'ナツミカン' ? 12 : 18;
    for (let k = 0; k < cnt; k++) {
      const a = Math.PI * 0.05 + rnd() * Math.PI * 1.1, rr = 0.35 + rnd() * 0.62;
      const x = FAX + Math.cos(a) * cw * 0.9 * rr * (rnd() > 0.5 ? 1 : -1), y = ccy - 1 + Math.sin(a) * ch * 0.8 * rr * (rnd() > 0.3 ? 1 : -0.7);
      px.blob(c0, x, y, r, r, { dark: -0.28, light: 0.2 });
      px.rect(c1, x - r * 0.55, y - r * 0.6, 0.5, 0.5);
      if (apple) { px.rect('#4a3a24', x - 0.1, y - r - 0.3, 0.5, 0.8); }
    }
  }
  void barkD;
}

/* ───────── 畑 ───────── */
function drawField(px: Px, s: PlantSpec, rnd: Rnd, bloom: boolean) {
  const [c0, c1, lc] = s.c;
  const tea = has(s.f, 'tea'), rape = has(s.f, 'rape'), soba = has(s.f, 'soba');
  if (tea) {
    // 畝の丸い茶畑。手前ほど大きく明るい
    for (let r = 0; r < 4; r++) {
      const y = FAY - 3 - r * 4.4, sc = 1 - r * 0.12;
      px.rect(sh('#6a4a30', -0.05 * r), FAX - 31 + r * 3, y + 1.6, 62 - r * 6, 1.2);
      const cnt = 5 - (r > 2 ? 1 : 0);
      for (let i = 0; i < cnt; i++) {
        const w = (62 - r * 6) / cnt, x = FAX - 31 + r * 3 + i * w + w / 2;
        px.blob(lc, x, y - 0.6, w * 0.58, 2.8 * sc + 0.8, { dark: -0.26, light: 0.22 });
        px.blob(c0, x - 1, y - 1.5, w * 0.42, 1.8 * sc, { dark: -0.12, light: 0.2 });
        for (let k = 0; k < 8; k++) px.rect(sh(c1, 0.1), x - w * 0.4 + rnd() * w * 0.8, y - 3.2 + rnd() * 2.2, 0.5, 0.5);
      }
    }
    return;
  }
  // 菜の花・そば: 一面にならぶ茎の先に小さな花がびっしり
  px.g.globalAlpha = 0.5; px.rect('#4a3a24', FAX - 31, FAY - 1, 62, 1.5); px.g.globalAlpha = 1;
  for (let r = 0; r < 5; r++) {
    const y = FAY - 1 - r * 3.2, dens = 30 - r * 3, scale = 1 - r * 0.09;
    for (let k = 0; k < dens; k++) {
      const x = FAX - 30 + (k + rnd() * 0.9) * (60 / dens);
      const h = ((rape ? 9.0 : 7.6) + rnd() * 3.4) * scale;
      px.line(soba ? '#b8704a' : sh(lc, -0.1), x, y + 0.6, x + (rnd() - 0.5) * 1.0, y - h, 0.5);
      if (k % 2 === 0) leaf(px, sh(lc, 0.1 - r * 0.03), x, y - 0.8, rnd() > 0.5 ? 2.2 : -2.2, -1.2, 0.7);
      if (bloom) {
        const hy = y - h - 0.3;
        if (rape) { for (let j = 0; j < 5; j++) px.rect(j % 2 ? c1 : c0, x - 1.1 + (j % 3) * 0.8, hy - 0.8 + (j > 2 ? 0.8 : 0) - (j === 1 ? 0.5 : 0), 0.9, 0.9); }
        else { px.blob(c0, x, hy, 1.4, 1.2, { dark: -0.14, light: 0.1 }); px.rect(c1, x - 0.7, hy - 0.8, 0.6, 0.5); px.rect('#e8a0a0', x + 0.6, hy + 0.4, 0.5, 0.5); px.blob(c0, x + 1.2, hy + 1.2, 1.0, 0.9, { dark: -0.14 }); }
      }
    }
  }
}

/* ───────── 公開 API ───────── */
export function plantBox(s: PlantSpec): { w: number; h: number } {
  switch (s.tpl) {
    case 'spike': return { w: 44, h: 30 };
    case 'bloom': return { w: 28, h: 32 };
    case 'cluster': return { w: 40, h: 28 };
    case 'tree': return has(s.f, 'grape') ? { w: 54, h: 38 } : { w: 46, h: 46 };
    case 'field': return { w: 56, h: 22 };
  }
}

export interface PlantArt { cv: HTMLCanvasElement; ax: number; ay: number }

export function bakePlant(s: PlantSpec, col: Col, bloom: boolean, seed = 7): PlantArt {
  const cv = document.createElement('canvas');
  cv.width = FW * S; cv.height = FH * S;
  const g = cv.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  g.scale(S, S);
  const px = new Px(g, col);
  let h = 0; for (const ch of s.name) h = (h * 31 + ch.charCodeAt(0)) | 0;
  const rnd = mulberry32(h ^ seed);
  switch (s.tpl) {
    case 'bloom': drawBloom(px, s, rnd, bloom); break;
    case 'spike': drawSpike(px, s, rnd, bloom); break;
    case 'cluster': drawShrub(px, s, rnd, bloom); break;
    case 'tree': drawTree(px, s, rnd, bloom, 0); break;
    case 'field': drawField(px, s, rnd, bloom); break;
  }
  return { cv, ax: FAX, ay: FAY };
}

export type { Ctx };
