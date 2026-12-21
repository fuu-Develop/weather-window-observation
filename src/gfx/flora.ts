/**
 * ご当地の植物 (1 ドット = 論理 1px のドット絵)。
 * 窓の外の桜の木・庭の植え込みと同じ描き方:
 *   ・葉は「房 (クラスター)」ごとに 5 階調の明暗をつけて 1 ドットずつ塗る (ぼかした丸ではなく、葉の塊の重なり)
 *   ・幹は樹皮の筋と根張り、枝は光側のハイライト/影側の暗部つき
 *   ・花は花びらの 1 ドット単位の塊。接地部には必ず落ち影を焼き込む
 * 1x のキャンバスに描いてから Scale2x (EPX) で 2x にする。拡大縮小はしない。
 */
import { Px, Col, sh } from './px';
import { dot, dline, shaded } from './dot';
import { PlantSpec } from '../data/prefectureData';
import { mulberry32, hash2 } from '../util';
import { scale2x } from './hires';

export const FW = 76, FH = 64, FAX = 38, FAY = 58;

type Rnd = () => number;
const has = (f: string[] | undefined, k: string) => !!f && f.includes(k);
const R = Math.round;

/* ───────── 部品 ───────── */

/** 葉の房 (庭の桜の木と同じ: ぎざぎざの縁・房ごとの明暗・左上からの光) */
interface MassOpt { seed: number; tone?: number; dens?: number; accent?: string[]; rate?: number; jag?: number }
function mass(px: Px, cx: number, cy: number, rx: number, ry: number, cols: string[], o: MassOpt) {
  const g = px.g;
  const seed = o.seed | 0, jag = o.jag ?? 0.26, tone = o.tone ?? 0;
  const RX = Math.ceil(rx) + 1, RY = Math.ceil(ry) + 1;
  for (let dy = -RY; dy <= RY; dy++) {
    for (let dx = -RX; dx <= RX; dx++) {
      const nx = dx / rx, ny = dy / ry;
      const d = Math.sqrt(nx * nx + ny * ny);
      const hs = hash2(dx + 70, dy + 70, seed);
      if (d > 1 - jag + jag * hs) continue;
      if (o.dens !== undefined && o.dens < 1 && hash2(dx + 70, dy + 70, seed * 3) > o.dens) continue;
      const cl = hash2((dx + 80) >> 2, (dy + 80) >> 2, seed * 11) - 0.5;
      const l = -(nx * 0.45 + ny * 0.85) * 0.95 + (hs - 0.5) * 0.6 + cl * 0.55 + tone - (dy > 0 ? d * 0.18 : 0);
      const idx = l > 0.62 ? 4 : l > 0.3 ? 3 : l > -0.05 ? 2 : l > -0.42 ? 1 : 0;
      let c = cols[idx];
      if (o.accent && hash2(dx + 70, dy + 70, seed * 7) < (o.rate ?? 0)) c = o.accent[Math.floor(hash2(dx + 70, dy + 70, seed * 5) * o.accent.length)];
      g.fillStyle = px.col(c);
      g.fillRect(R(cx + dx), R(cy + dy), 1, 1);
    }
  }
}

const ramp = (c: string) => [sh(c, -0.5), sh(c, -0.28), c, sh(c, 0.2), sh(c, 0.4)];

/** 先細りの枝/幹 (左=光 中=地 右=影の 3 色で 1 ドット幅の筋を作る) */
function limb(px: Px, cs: [string, string, string], x0: number, y0: number, x1: number, y1: number, w0: number, w1: number) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
    const w = Math.max(1, R(w0 + (w1 - w0) * t));
    const xl = R(x - (w - 1) / 2);
    for (let k = 0; k < w; k++) dot(px, w === 1 ? cs[1] : k === 0 ? cs[0] : k === w - 1 ? cs[2] : cs[1], xl + k, R(y), 1, 1);
  }
}
const barkCols = (c: string): [string, string, string] => [sh(c, 0.22), c, sh(c, -0.34)];

/** 幹: 樹皮の縦の筋・根張り・光と影 */
function trunk(px: Px, c: string, x: number, topY: number, w0: number, w1: number, lean = 0, seed = 1) {
  const by = FAY, hgt = by - topY;
  for (let y = by - 1; y >= topY; y--) {
    const p = (by - 1 - y) / Math.max(1, hgt);
    const flare = by - 1 - y < 4 ? (4 - (by - 1 - y)) * 0.8 : 0;
    const hw = Math.round((w0 + (w1 - w0) * p) / 2 + flare);
    const cx = x + Math.round(lean * p + Math.sin(y * 0.2 + seed) * 0.6);
    for (let k = -hw; k <= hw; k++) {
      const u = (k + hw) / Math.max(1, hw * 2);
      const ridge = hash2(k + 20, (y >> 2) + (k > 0 ? 7 : 0), seed * 17);
      let cc = u < 0.2 ? sh(c, 0.26) : u < 0.5 ? c : u < 0.8 ? sh(c, -0.2) : sh(c, -0.4);
      if (ridge > 0.78 && u > 0.2) cc = sh(cc, -0.22);
      else if (ridge < 0.1 && u < 0.6) cc = sh(cc, 0.14);
      if (k === -hw || k === hw) cc = u < 0.5 ? sh(c, 0.05) : sh(c, -0.5);
      dot(px, cc, cx + k, y, 1, 1);
    }
  }
}

/** 接地の落ち影 (木の根元・草むらの足元)。2 トーンの扁平な楕円 */
function groundShadow(px: Px, cx: number, rx: number, ry = 2) {
  const g = px.g;
  g.save();
  for (let dy = -ry; dy <= ry; dy++) {
    for (let dx = -rx; dx <= rx; dx++) {
      const d = (dx / rx) ** 2 + (dy / ry) ** 2;
      if (d > 1) continue;
      if (d > 0.62 && hash2(dx + 30, dy + 30, 5) > 0.75) continue;
      g.globalAlpha = d < 0.4 ? 0.42 : 0.26;
      g.fillStyle = px.col('#1c2a14');
      g.fillRect(R(cx + dx), FAY + dy + 1, 1, 1);
    }
  }
  g.restore();
}

/** 葉 (3〜5 ドットの小さな葉。向き dx,dy) */
function leaf(px: Px, c: string, x: number, y: number, dx: number, dy: number, hi = true) {
  const n = Math.max(Math.abs(dx), Math.abs(dy), 1);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const lx = x + dx * t, ly = y + dy * t;
    dot(px, i === 0 ? sh(c, -0.25) : c, lx, ly, 1, 1);
    if (i > 0 && i < n && n >= 3) dot(px, hi ? sh(c, 0.18) : c, lx, ly - 1, 1, 1);
    if (i > 0 && i < n && n >= 4) dot(px, sh(c, -0.15), lx, ly + 1, 1, 1);
  }
}

/* ───────── 花の頭 ───────── */
/** 放射状の花びら */
function petals(px: Px, x: number, y: number, n: number, L: number, c0: string, c1: string, o: { wide?: boolean; rot?: number; flat?: number } = {}) {
  const flat = o.flat ?? 0.92;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + (o.rot ?? -Math.PI / 2);
    const ca = Math.cos(a), sa = Math.sin(a) * flat;
    for (let r = 1; r <= L; r++) {
      const px0 = R(x + ca * r), py0 = R(y + sa * r);
      const c = k % 2 ? c0 : sh(c0, 0.06);
      dot(px, r > L * 0.7 ? c1 : c, px0, py0, 1, 1);
      if (o.wide && r >= 2 && r < L) { const nx = R(x + ca * r - sa * 0.9), ny = R(y + sa * r + ca * 0.9); dot(px, sh(c, k % 2 ? -0.12 : 0.04), nx, ny, 1, 1); }
    }
  }
}

function bloomHead(px: Px, s: PlantSpec, x: number, y: number, i: number) {
  const [c0, c1] = s.c, f = s.f;
  const cx = R(x), cy = R(y);
  if (has(f, 'lily')) {                         // ヤマユリ: 反り返る大きな 6 弁
    petals(px, cx, cy, 6, 6, c0, c1, { wide: true, rot: 0.3 });
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + 0.3; dot(px, '#a8402e', cx + R(Math.cos(a) * 3.2), cy + R(Math.sin(a) * 2.8), 1, 1); }
    for (let k = 0; k < 4; k++) dot(px, '#b8501c', cx + (k - 1.5) * 1.5 + 0.5, cy - 4 + Math.abs(k - 1.5), 1, 1);
    dot(px, '#e8c850', cx, cy, 1, 1);
    return;
  }
  if (has(f, 'hibiscus')) {                     // ハイビスカス: 大きな 5 弁と長い雄しべ
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 - 1.3;
      shaded(px, k % 2 ? c0 : sh(c0, 0.06), cx + Math.cos(a) * 3.8, cy + Math.sin(a) * 3.3, 3.4, 3.0, { dark: -0.25 });
    }
    shaded(px, sh(c0, -0.45), cx, cy, 1.8, 1.6, { dark: -0.2 });
    dline(px, '#f6d84a', cx, cy, cx + 3, cy - 6); dot(px, '#e8a020', cx + 2, cy - 7, 3, 1); dot(px, '#fff2a0', cx + 3, cy - 8, 1, 1); dot(px, '#d8283c', cx + 4, cy - 6, 1, 1);
    return;
  }
  if (has(f, 'tulip')) {                        // チューリップ: カップ形
    px.poly(c0, [[cx - 2.5, cy - 2], [cx - 1.5, cy - 5], [cx - 0.5, cy - 3], [cx + 0.5, cy - 5], [cx + 1.5, cy - 3], [cx + 2.5, cy - 5], [cx + 3, cy - 1.5], [cx + 1.5, cy + 1.6], [cx - 1.5, cy + 1.6]]);
    px.poly(c1, [[cx - 2.2, cy - 2.2], [cx - 1.5, cy - 4.6], [cx - 0.6, cy - 2.4], [cx - 1, cy + 0.6], [cx - 2, cy]]);
    px.poly(sh(c0, -0.3), [[cx + 1.5, cy - 2.6], [cx + 3, cy - 1.5], [cx + 1.5, cy + 1.6], [cx + 1, cy + 0.6]]);
    return;
  }
  if (has(f, 'bell')) {                         // リンドウ・クロユリ: 釣り鐘
    px.poly(c0, [[cx - 2, cy - 4.5], [cx + 2.5, cy - 4.5], [cx + 3.5, cy + 0.5], [cx - 3, cy + 0.5]]);
    px.poly(c1, [[cx - 2, cy - 4.5], [cx - 0.6, cy - 4.5], [cx - 1.4, cy + 0.5], [cx - 3, cy + 0.5]]);
    px.poly(sh(c0, -0.3), [[cx + 1.4, cy - 4.5], [cx + 2.5, cy - 4.5], [cx + 3.5, cy + 0.5], [cx + 2, cy + 0.5]]);
    for (let k = 0; k < 3; k++) dot(px, sh(c0, k % 2 ? -0.3 : -0.1), cx - 2 + k * 2, cy + 1, 1, 1);
    dot(px, sh(c0, -0.5), cx - 1, cy - 3, 1, 3);
    return;
  }
  if (has(f, 'trumpet')) {                      // スイセン: 6 弁 + 黄色いラッパ
    petals(px, cx, cy, 6, 4, c0, sh(c0, 0.1), { wide: true, rot: 0.2 });
    px.poly(c1, [[cx - 1.5, cy - 1.5], [cx + 2, cy - 1.5], [cx + 2.5, cy + 1.5], [cx - 1.5, cy + 1.5]]);
    dot(px, sh(c1, -0.4), cx, cy, 1, 1); dot(px, sh(c1, 0.3), cx - 1, cy - 1, 1, 1);
    return;
  }
  if (has(f, 'iris')) {                         // アヤメ: 立つ 3 弁と垂れる 3 弁
    px.poly(c0, [[cx - 1.4, cy], [cx - 1, cy - 5], [cx + 0.3, cy - 6], [cx + 1.5, cy - 5], [cx + 1.8, cy]]);
    px.poly(sh(c0, 0.2), [[cx - 1.4, cy], [cx - 1, cy - 5], [cx - 0.2, cy - 5], [cx - 0.5, cy]]);
    px.poly(c0, [[cx - 2, cy - 3], [cx - 5, cy - 4], [cx - 6, cy - 1.4], [cx - 2.4, cy - 0.4]]);
    px.poly(sh(c0, -0.1), [[cx + 2.4, cy - 3], [cx + 5, cy - 4], [cx + 6, cy - 1.4], [cx + 2.8, cy - 0.4]]);
    px.poly(sh(c0, -0.2), [[cx - 3, cy + 0.5], [cx - 1, cy + 1], [cx - 0.4, cy + 4], [cx - 2.6, cy + 3.4]]);
    px.poly(sh(c0, -0.12), [[cx + 3, cy + 0.5], [cx + 1, cy + 1], [cx + 0.4, cy + 4], [cx + 2.6, cy + 3.4]]);
    dot(px, '#f4e07a', cx, cy + 1, 1, 3);
    return;
  }
  if (has(f, 'peony') || has(f, 'rose')) {      // ボタン・バラ: 重なる花びら
    const w = has(f, 'peony') ? 5 : 4;
    px.poly(sh(c0, -0.2), [[cx - w, cy], [cx - w + 1, cy - w + 1], [cx, cy - w - 0.5], [cx + w - 1, cy - w + 1], [cx + w, cy], [cx + w - 1, cy + w - 1.5], [cx, cy + w - 0.5], [cx - w + 1, cy + w - 1.5]]);
    px.poly(c0, [[cx - w + 1, cy - 0.5], [cx - w + 2, cy - w + 2], [cx, cy - w + 0.6], [cx + w - 2, cy - w + 2], [cx + w - 1, cy], [cx, cy + w - 2]]);
    px.poly(c1, [[cx - w + 2, cy - 1], [cx - 1, cy - w + 2], [cx + 1, cy - w + 3], [cx, cy + 1], [cx - 2, cy + 1.4]]);
    dline(px, sh(c0, -0.42), cx - 2, cy + 1, cx + 1, cy - 1); dline(px, sh(c0, -0.35), cx - 1, cy - 2, cx + 2, cy + 0);
    if (has(f, 'peony')) { dot(px, '#f6d84a', cx - 1, cy - 1, 2, 1); }
    return;
  }
  if (has(f, 'daisy')) {                        // ノジギク: 細い花びらが放射、黄色い芯
    petals(px, cx, cy, 12, 4, c0, c0, { flat: 1 });
    dot(px, c1, cx - 1, cy - 1, 2, 2); dot(px, sh(c1, 0.25), cx - 1, cy - 1, 1, 1);
    return;
  }
  if (has(f, 'spider')) {                       // ハマユウ: 細く反り返る花びらが傘状に
    for (let k = 0; k < 9; k++) {
      const a = -Math.PI / 2 + (k - 4) * 0.42;
      for (let r = 1; r <= 7; r++) dot(px, r > 5 ? c1 : c0, R(cx + Math.cos(a) * r * 0.9), R(cy + Math.sin(a) * r * 0.75 + (r > 4 ? (r - 4) * 0.8 : 0)), 1, 1);
    }
    dot(px, '#e8e0a0', cx, cy + 1, 1, 2);
    return;
  }
  if (has(f, 'thistle')) {                      // ベニバナ: あざみ形の花
    petals(px, cx, cy - 1, 11, 4, c0, c1, { flat: 0.75 });
    px.poly(sh(c0, -0.3), [[cx - 2, cy], [cx + 2, cy], [cx + 1, cy + 3], [cx - 1, cy + 3]]);
    dot(px, '#5a8a44', cx - 2, cy + 3, 4, 1);
    return;
  }
  if (has(f, 'bud')) {                          // フキノトウ: 蕾の苞
    px.poly('#b8d070', [[cx - 2.5, cy + 1.5], [cx - 3, cy - 2], [cx, cy - 4.5], [cx + 3, cy - 2], [cx + 2.5, cy + 1.5]]);
    px.poly(sh('#b8d070', 0.2), [[cx - 2.4, cy + 1], [cx - 2.8, cy - 2], [cx - 0.6, cy - 3.6], [cx - 0.8, cy]]);
    for (let k = 0; k < 3; k++) dline(px, '#8aa850', cx - 2, cy - 2 + k * 1.4, cx + 2, cy - 2 + k * 1.4);
    dot(px, '#e6f0b0', cx - 1, cy - 4, 2, 1);
    return;
  }
  if (has(f, 'pea')) {                          // レンゲソウ: 小さな花が輪になる
    for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; const ox = R(cx + Math.cos(a) * 3), oy = R(cy + Math.sin(a) * 2.5); dot(px, k % 2 ? c0 : c1, ox, oy, 2, 2); dot(px, sh(c0, -0.3), ox + 1, oy + 1, 1, 1); }
    dot(px, sh(c0, -0.1), cx - 1, cy - 1, 2, 2);
    return;
  }
  // 標準: 5 弁 (サクラソウ・カキツバタ…)
  petals(px, cx, cy, 5, 3, c0, c1, { wide: true, rot: i * 0.7 - 1.2 });
  dot(px, '#f6d630', cx, cy, 1, 1);
}

/* ───────── 花 (茎 + 頭) ───────── */
function drawBloom(px: Px, s: PlantSpec, rnd: Rnd, bloom: boolean) {
  const lc = s.c[2];
  const hib = has(s.f, 'hibiscus'), big = hib || has(s.f, 'lily') || has(s.f, 'peony') || has(s.f, 'rose');
  const n = hib ? 3 : 5;
  const lcs = [sh(lc, -0.32), sh(lc, -0.12), lc, sh(lc, 0.2)];
  const seed = s.name.length * 3 + 5;
  groundShadow(px, FAX, 19, 2);
  // 株元の葉のこんもりした茂み (茎が細く目立たないよう、葉で包む)
  mass(px, FAX, FAY - 5, hib ? 17 : 15, 6.5, ramp(sh(lc, -0.05)), { seed, tone: -0.05, jag: 0.34 });
  for (let k = -5; k <= 5; k++) {
    const dir = k < 0 ? -1 : 1;
    leaf(px, (k + 5) % 2 ? lcs[3] : lcs[2], FAX + k * 2.6, FAY - 5, dir * (5 + (5 - Math.abs(k)) * 0.5), -4 - (k % 2 ? 1 : 0));
  }
  const heads: { x: number; y: number; i: number }[] = [];
  for (let i = 0; i < n; i++) {
    const x0 = R(FAX + (i - (n - 1) / 2) * (hib ? 11 : 7.5) + (rnd() - 0.5) * 2);
    const h = (big ? 21 : 17) + ((i * 7) % 5) + (i === Math.floor(n / 2) ? 3 : 0);
    const topX = R(x0 + (rnd() - 0.5) * 4);
    for (let y = 0; y <= h; y++) {
      const u = y / h, x = x0 + (topX - x0) * u * u + Math.sin(u * 3 + i) * 0.6;
      dot(px, y % 5 === 0 ? lcs[3] : u > 0.5 ? lcs[2] : lcs[1], x, FAY - 1 - y, 1, 1);
      if (y < h * 0.8) dot(px, lcs[0], x + 1, FAY - 1 - y, 1, 1);
    }
    const nl = big ? 4 : 3;
    for (let k = 0; k < nl; k++) {
      const u = (k + 0.8) / (nl + 1.2), yy = FAY - 1 - u * h, xx = x0 + (topX - x0) * u * u, side = (k + i) % 2 ? 1 : -1;
      leaf(px, k % 2 ? lcs[3] : lcs[2], xx, yy, side * (hib ? 7 : 5), -2 - k % 2);
    }
    heads.push({ x: topX, y: FAY - 1 - h - 3, i });
  }
  heads.sort((a, b) => a.y - b.y);                      // 高い(奥)ものから描き、手前の花を上に重ねる
  for (const hd of heads) {
    if (bloom) bloomHead(px, s, hd.x, hd.y, hd.i);
    else { px.poly(lcs[3], [[hd.x - 1, hd.y + 2], [hd.x, hd.y - 2], [hd.x + 1.5, hd.y + 2]]); dot(px, lcs[1], hd.x + 1, hd.y, 1, 2); }
  }
}

/* ───────── ラベンダー / ハギ ───────── */
function drawHagi(px: Px, s: PlantSpec, rnd: Rnd, bloom: boolean) {
  const [c0, c1, lc] = s.c;
  groundShadow(px, FAX, 24, 2);
  const lcs = ramp(sh(lc, -0.05));
  mass(px, FAX, FAY - 6, 12, 6, lcs, { seed: 9, tone: -0.12, jag: 0.34 });
  // 弓なりに垂れる枝を後ろ (高い) から手前へ
  const N = 13;
  for (let n = 0; n < N; n++) {
    const i = (n * 5) % N;
    const dir = i % 2 ? 1 : -1, x0 = FAX + (i - 6) * 1.4;
    const reach = 9 + (i % 4) * 5, h = 18 + (i % 5) * 4;
    const pts: [number, number][] = [];
    for (let k = 0; k <= 26; k++) { const u = k / 26; pts.push([x0 + dir * reach * Math.pow(u, 1.4) * (0.5 + u * 0.5), FAY - 4 - h * Math.sin(u * Math.PI * 0.6) + Math.pow(u, 3) * 10]); }
    for (let k = 0; k < pts.length; k++) dot(px, k % 3 === 0 ? sh(lc, 0.1) : sh(lc, -0.3), pts[k][0], pts[k][1], 1, 1);
    for (let k = 1; k < pts.length; k++) {
      const [x, y] = pts[k];
      if (k % 2 === 1) {
        const lcol = (k + i) % 3 === 0 ? sh(lc, 0.2) : (k + i) % 3 === 1 ? sh(lc, 0.02) : sh(lc, -0.16);
        leaf(px, lcol, x, y, dir * 2, 2); leaf(px, lcol, x, y, -dir * 2, -1);
      }
      if (bloom && k > 4) {
        const cc = (k + i) % 2 ? c0 : c1;
        dot(px, cc, x + dir, y - 1, 2, 2); dot(px, sh(cc, 0.3), x + dir, y - 1, 1, 1); dot(px, sh(c0, -0.35), x + dir + 1, y, 1, 1);
        if (k % 3 === 0) { dot(px, c0, x - dir * 2, y + 1, 2, 1); dot(px, sh(c1, 0.2), x - dir * 2, y + 1, 1, 1); }
      }
    }
  }
  void rnd;
}

function drawSpike(px: Px, s: PlantSpec, rnd: Rnd, bloom: boolean) {
  const [c0, c1, lc] = s.c;
  if (has(s.f, 'arch')) { drawHagi(px, s, rnd, bloom); return; }
  groundShadow(px, FAX, 26, 2);
  // 株元の葉
  for (let k = 0; k < 30; k++) {
    const x = FAX - 24 + k * 1.6, dir = k % 2 ? 1 : -1;
    dline(px, k % 3 ? sh(lc, -0.2) : sh(lc, 0.1), x, FAY - 1, x + dir * 2, FAY - 6 - (k % 5));
  }
  const N = 9;
  for (let i = 0; i < N; i++) {
    const x0 = R(FAX - 24 + i * (48 / (N - 1)) + (rnd() - 0.5) * 2);
    const h = 26 + R(rnd() * 6);
    const lean = R((rnd() - 0.5) * 4);
    const pts: [number, number][] = [];
    for (let k = 0; k <= h; k++) { const u = k / h; pts.push([x0 + lean * u * u + Math.sin(u * 2 + i) * 0.5, FAY - 1 - k]); }
    for (let k = 0; k < pts.length; k++) dot(px, k % 3 === 0 ? sh(lc, 0.12) : sh(lc, -0.12), pts[k][0], pts[k][1], 1, 1);
    if (bloom) {
      for (let k = Math.floor(h * 0.55); k <= h; k++) {
        const [x, y] = pts[k], u = k / h, w = u > 0.93 ? 1 : 2;
        const a = k % 3 === 0 ? c1 : c0;
        dot(px, a, x - w + 1 - (k % 2 ? 1 : 0), y, w + 1, 1);
        if (k % 2 === 0) dot(px, sh(c0, 0.28), x - w, y, 1, 1);
        if (k % 3 === 1) dot(px, sh(c0, -0.3), x + 1, y, 1, 1);
      }
    }
  }
}

/* ───────── 低木 (つつじ・シャクナゲ・クスノキ) ───────── */
function drawShrub(px: Px, s: PlantSpec, rnd: Rnd, bloom: boolean) {
  const [c0, c1, lc] = s.c;
  const name = s.name;
  const seed = name.length * 7 + 3;
  if (name === 'クスノキ') {
    groundShadow(px, FAX, 24, 2);
    trunk(px, '#5a4632', FAX, FAY - 26, 8, 5, -1, seed);
    limb(px, barkCols('#5a4632'), FAX, FAY - 20, FAX - 13, FAY - 30, 3, 1); limb(px, barkCols('#5a4632'), FAX, FAY - 20, FAX + 13, FAY - 31, 3, 1);
    const lcs = ramp(sh(lc, -0.12));
    const blobs: [number, number, number, number][] = [[-16, -32, 11, 8], [16, -32, 11, 8], [0, -30, 15, 10], [-9, -42, 11, 8], [10, -42, 11, 8], [0, -48, 10, 7], [-21, -40, 8, 6], [22, -40, 8, 6]];
    blobs.forEach(([dx, dy, rx, ry], i) => mass(px, FAX + dx, FAY + dy, rx, ry, lcs, { seed: seed + i * 13, tone: dy < -40 ? 0.1 : dy < -34 ? -0.02 : -0.18, accent: bloom ? [c0, c1] : undefined, rate: 0.16 }));
    return;
  }
  const carpet = name === 'ウンゼンツツジ' || name === 'ミヤマキリシマ';
  const shaku = name === 'シャクナゲ';
  const rx = carpet ? 28 : 21, ry = carpet ? 11 : 17, cy = FAY - ry;
  groundShadow(px, FAX + 1, rx - 2, 2);
  if (!carpet) { limb(px, barkCols('#4a3a2c'), FAX - 4, FAY - 1, FAX - 9, FAY - 11, 2, 1); limb(px, barkCols('#4a3a2c'), FAX + 4, FAY - 1, FAX + 8, FAY - 12, 2, 1); }
  const lcs = ramp(sh(lc, -0.1));
  const flower = bloom ? [c0, c1, sh(c0, 0.18), sh(c0, -0.22)] : undefined;
  const fr = bloom ? (carpet ? 0.62 : name === 'ヤシオツツジ' ? 0.42 : 0.3) : 0;
  const cells: [number, number, number, number][] = carpet
    ? [[-18, -6, 11, 7], [-6, -8, 12, 8], [8, -8, 12, 8], [19, -6, 10, 7], [0, -12, 13, 7], [-12, -11, 9, 6], [13, -11, 9, 6]]
    : [[-11, -9, 11, 9], [11, -9, 11, 9], [0, -10, 14, 10], [-8, -18, 10, 8], [9, -18, 10, 8], [0, -23, 10, 8], [-14, -17, 7, 6], [15, -17, 7, 6]];
  cells.forEach(([dx, dy, rrx, rry], i) => mass(px, FAX + dx, FAY + dy, rrx, rry, lcs, { seed: seed + i * 9, tone: dy < -16 ? 0.12 : dy < -9 ? 0 : -0.2, accent: flower, rate: fr }));
  if (shaku) {
    // 艶のある長い葉が放射状に + 丸い花房
    for (let k = 0; k < 14; k++) { const a = Math.PI + (k / 13) * Math.PI; leaf(px, k % 2 ? sh(lc, 0.14) : sh(lc, -0.12), FAX + Math.cos(a) * 9, cy + 9 + Math.sin(a) * 4, Math.cos(a) * 8, Math.sin(a) * 6); }
    if (bloom) for (let k = 0; k < 6; k++) {
      const bx = R(FAX - 14 + k * 5.6 + (rnd() - 0.5) * 2), by = R(FAY - 27 - (k % 3) * 3 + (rnd() - 0.5) * 2);
      for (let j = 0; j < 7; j++) { const a = (j / 7) * Math.PI * 2; const ox = bx + R(Math.cos(a) * 2.8), oy = by + R(Math.sin(a) * 2.4); dot(px, j % 2 ? c0 : c1, ox, oy, 2, 2); dot(px, sh(c0, -0.3), ox + 1, oy + 1, 1, 1); }
      dot(px, sh(c0, 0.12), bx - 1, by - 1, 2, 2);
    }
  }
  if (bloom && !shaku) for (let k = 0; k < 16; k++) { const a = Math.PI + rnd() * Math.PI, rr = Math.sqrt(rnd()); const x = FAX + Math.cos(a) * rx * 0.86 * rr, y = cy + Math.sin(a) * ry * 0.8 * rr; dot(px, '#f6d630', x, y, 1, 1); }
}

/* ───────── 樹木 ───────── */
function treeFlowers(px: Px, rnd: Rnd, cx: number, cy: number, rx: number, ry: number, n: number, c0: string, c1: string, sz = 2) {
  for (let k = 0; k < n; k++) {
    const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd());
    const x = cx + Math.cos(a) * rx * rr, y = cy + Math.sin(a) * ry * rr;
    const lit = -Math.cos(a) * 0.4 - Math.sin(a) * 0.6;
    const c = lit > 0.25 ? c1 : lit > -0.2 ? c0 : sh(c0, -0.2);
    dot(px, c, x, y, sz, sz);
    if (sz > 1 && lit > 0) dot(px, sh(c1, 0.3), x, y, 1, 1);
  }
}

function drawTree(px: Px, s: PlantSpec, rnd: Rnd, bloom: boolean) {
  const [c0, c1, lc] = s.c;
  const name = s.name, f = s.f;
  const bark = '#6a4a34', barkD = '#3a2a20';
  const seed = name.length * 5 + (name.charCodeAt(0) & 31);
  const leafRamp = ramp(sh(lc, -0.1));

  /* ── ウメ: ごつごつした幹と細く角ばった枝、点々と小さな花 ── */
  if (name.startsWith('ウメ') || name === 'ブンゴウメ') {
    groundShadow(px, FAX, 20, 2);
    trunk(px, '#5a4636', FAX - 1, FAY - 24, 8, 5, -3, seed);
    const tips: [number, number][] = [];
    const bc = barkCols('#5a4636');
    const grow = (x: number, y: number, ang: number, len: number, w: number, depth: number) => {
      const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
      limb(px, bc, x, y, x2, y2, w, Math.max(1, w * 0.7));
      if (depth <= 0) { tips.push([x2, y2]); return; }
      const k = depth > 2 ? 3 : 2;
      for (let i = 0; i < k; i++) grow(x2, y2, ang + (rnd() - 0.5) * 1.5 + (i - (k - 1) / 2) * 0.55, len * (0.66 + rnd() * 0.2), Math.max(1, w * 0.68), depth - 1);
    };
    const tx = FAX - 3, ty = FAY - 24;
    grow(tx, ty, -Math.PI / 2 - 1.0, 11, 3, 3); grow(tx, ty, -Math.PI / 2 + 0.9, 12, 3, 3); grow(tx + 1, FAY - 16, -0.3, 10, 2.4, 3); grow(tx, FAY - 14, -Math.PI + 0.35, 11, 2.4, 3); grow(tx, ty, -Math.PI / 2 - 0.1, 10, 2.4, 3);
    if (bloom) {
      for (const [x, y] of tips) for (let m = 0; m < 4; m++) {
        const fx = x + (rnd() - 0.5) * 5, fy = y + (rnd() - 0.5) * 4;
        dot(px, m % 2 ? c0 : c1, fx, fy, 2, 2); dot(px, sh(c1, 0.3), fx, fy, 1, 1); dot(px, sh(c0, -0.35), fx + 1, fy + 1, 1, 1);
        if (m === 0) dot(px, '#e8b838', fx - 1, fy + 1, 1, 1);
      }
    } else for (const [x, y] of tips) { leaf(px, sh(lc, 0.05), x, y, -3, -2); leaf(px, sh(lc, -0.15), x, y, 3, -2); leaf(px, sh(lc, 0.2), x, y, 0, -3); }
    return;
  }

  /* ── シダレザクラ: 長く垂れる枝が花のカーテンになる ── */
  if (has(f, 'weep')) {
    groundShadow(px, FAX, 22, 2);
    trunk(px, barkD, FAX - 1, FAY - 28, 8, 5, -1, seed);
    const bc = barkCols('#4a3628');
    limb(px, bc, FAX - 2, FAY - 26, FAX - 15, FAY - 34, 3, 1); limb(px, bc, FAX - 2, FAY - 26, FAX + 14, FAY - 35, 3, 1);
    const cs = bloom ? ramp(c0).map((c, i) => (i === 3 ? c1 : i === 4 ? sh(c1, 0.2) : c)) : leafRamp;
    mass(px, FAX - 1, FAY - 37, 17, 8, cs, { seed, tone: 0.05, accent: bloom ? [sh(lc, 0.1), sh(lc, -0.1)] : undefined, rate: 0.07 });
    mass(px, FAX - 12, FAY - 34, 9, 6, cs, { seed: seed + 3, tone: -0.1 });
    mass(px, FAX + 11, FAY - 35, 9, 6, cs, { seed: seed + 5, tone: -0.05 });
    for (let k = -14; k <= 14; k += 1) {                       // 垂れる枝
      const len = 15 + R(rnd() * 12) - Math.abs(k) * 0.5, x0 = R(FAX - 1 + k * 1.2), y0 = FAY - 33 + Math.abs(k) * 0.3;
      for (let j = 0; j < len; j++) {
        const sway = Math.round(Math.sin(j * 0.22 + k) * 0.8);
        const c = j % 4 === 0 ? cs[3] : j % 3 === 0 ? cs[1] : cs[2];
        dot(px, c, x0 + sway, y0 + j, 1, 1);
        if (bloom && j % 2 === 0 && rnd() > 0.35) dot(px, rnd() > 0.5 ? cs[3] : cs[2], x0 + sway + (rnd() > 0.5 ? 1 : -1), y0 + j, 1, 1);
      }
    }
    return;
  }

  /* ── ブドウ棚 (マスカット): 棚の上に葉、房がぶら下がる ── */
  if (has(f, 'grape')) {
    groundShadow(px, FAX, 26, 2);
    for (const x of [FAX - 25, FAX + 25]) { dot(px, barkD, x - 1, FAY - 34, 3, 34); dot(px, sh(barkD, 0.3), x - 1, FAY - 34, 1, 34); }
    dot(px, sh(barkD, 0.05), FAX - 28, FAY - 35, 57, 2); dot(px, sh(barkD, 0.3), FAX - 28, FAY - 35, 57, 1);
    for (let k = -4; k <= 4; k++) dot(px, barkD, FAX + k * 6, FAY - 34, 1, 2);
    for (let i = 0; i < 7; i++) mass(px, FAX - 24 + i * 8, FAY - 40 + (i % 2) * 1, 9, 6, leafRamp, { seed: seed + i * 7, tone: -0.02 + (i % 3) * 0.04, jag: 0.3 });
    if (bloom) for (let b = 0; b < 6; b++) {
      const bx = R(FAX - 20 + b * 8 + (rnd() - 0.5) * 2), by = FAY - 34;
      const widths = [3, 3, 2, 2, 1].slice(0, 4 + (b % 2));
      dot(px, '#6a5a3a', bx + 2, by, 1, 2);
      widths.forEach((w, r) => {
        for (let c = 0; c < w; c++) {
          const gx = bx + 3 - w + c * 2 + (r % 2 ? 0 : 0), gy = by + 2 + r * 2;
          dot(px, c0, gx, gy, 2, 2); dot(px, sh(c0, -0.35), gx + 1, gy + 1, 1, 1); dot(px, c1, gx, gy, 1, 1);
        }
      });
    }
    return;
  }

  /* ── モミジ: 薄い樹冠が段になって重なる ── */
  if (name === 'モミジ') {
    groundShadow(px, FAX, 20, 2);
    trunk(px, '#5a4a40', FAX, FAY - 28, 6, 3, 1, seed);
    const bc = barkCols('#5a4a40');
    limb(px, bc, FAX, FAY - 16, FAX - 14, FAY - 22, 2, 1); limb(px, bc, FAX, FAY - 22, FAX + 15, FAY - 28, 2, 1); limb(px, bc, FAX + 1, FAY - 27, FAX - 11, FAY - 35, 2, 1);
    const cs = bloom ? [sh(c0, -0.4), sh(c0, -0.2), c0, c1, '#f6c04a'] : leafRamp;
    const tiers: [number, number, number, number][] = [[-13, -21, 11, 6], [14, -27, 11, 6], [-10, -34, 11, 6], [4, -40, 13, 7], [18, -17, 8, 5]];
    tiers.forEach(([dx, dy, rx, ry], i) => mass(px, FAX + dx, FAY + dy, rx, ry, cs, { seed: seed + i * 11, tone: dy < -30 ? 0.12 : 0, jag: 0.34, accent: bloom ? ['#f2a22a', '#c8281c'] : undefined, rate: 0.2 }));
    return;
  }

  /* ── オリーブ: よじれた太い幹、銀緑のまばらな葉 ── */
  if (has(f, 'olive')) {
    groundShadow(px, FAX, 22, 2);
    trunk(px, '#6a5a48', FAX, FAY - 22, 9, 5, 2, seed);
    const bc = barkCols('#6a5a48');
    limb(px, bc, FAX + 2, FAY - 22, FAX - 12, FAY - 33, 3, 1); limb(px, bc, FAX + 2, FAY - 22, FAX + 14, FAY - 32, 3, 1); limb(px, bc, FAX + 2, FAY - 24, FAX + 2, FAY - 38, 2, 1);
    const cs = ['#3e4e30', '#566a40', '#7a9068', '#a8b88a', '#d4e0b0'];
    ([[-14, -36, 11, 7], [14, -35, 11, 7], [1, -40, 14, 9], [-6, -47, 9, 6], [9, -46, 9, 6]] as [number, number, number, number][]).forEach(([dx, dy, rx, ry], i) => mass(px, FAX + dx, FAY + dy, rx, ry, cs, { seed: seed + i * 9, tone: dy < -42 ? 0.2 : 0.02, dens: 0.72, jag: 0.4 }));
    for (let k = 0; k < 90; k++) {
      const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd());
      const x = FAX + 1 + Math.cos(a) * 24 * rr, y = FAY - 40 + Math.sin(a) * 11 * rr;
      const lit = -Math.cos(a) * 0.4 - Math.sin(a) * 0.6;
      const d = rnd() > 0.5 ? 1 : -1;
      dot(px, lit > 0.2 ? '#d4e0b0' : k % 3 === 0 ? '#566a40' : '#a8b88a', x, y, 2, 1); dot(px, '#8fa476', x + d, y - 1, 1, 1);
    }
    if (bloom) for (let k = 0; k < 9; k++) { const x = FAX - 14 + rnd() * 30, y = FAY - 36 - rnd() * 8; dot(px, '#2a2230', x, y, 2, 2); dot(px, '#6a5a78', x, y, 1, 1); }
    return;
  }

  /* ── 実のなる木・花の木 (一般形) ── */
  const fruit = has(f, 'fruit');
  const apple = name === 'リンゴ', momo = name === 'モモ';
  const citrus = ['ミカン', 'ナツミカン', 'スダチ', 'ユズ'].includes(name);
  const nashi = name === 'ニジッセイキナシ';
  const fuji = name === 'フジザクラ', yae = name === 'ナラヤエザクラ';
  let th = 24, cw = 27, ch = 17, ccy = FAY - 36;
  if (momo) { th = 22; cw = 19; ch = 22; ccy = FAY - 38; }
  if (citrus) { th = 12; cw = name === 'スダチ' ? 17 : 24; ch = name === 'ユズ' ? 15 : 18; ccy = FAY - 24; }
  if (fuji) { th = 11; cw = 22; ch = 14; ccy = FAY - 22; }
  if (apple) { th = 17; cw = 23; ch = 17; ccy = FAY - 31; }
  if (nashi) { th = 24; cw = 21; ch = 19; ccy = FAY - 38; }
  const tc = momo ? '#6a4a3a' : bark;
  groundShadow(px, FAX + 1, Math.min(cw, 24), 2);
  trunk(px, tc, FAX, FAY - th - 4, citrus ? 8 : fuji ? 9 : 8, 5, -1, seed);
  const bc = barkCols(tc);
  if (fuji) { limb(px, bc, FAX - 1, FAY - 8, FAX - 12, FAY - 15, 3, 1); limb(px, bc, FAX + 1, FAY - 8, FAX + 12, FAY - 16, 3, 1); }
  else if (!citrus) {
    limb(px, bc, FAX, FAY - th, FAX - cw * 0.55, ccy + 3, 3, 1); limb(px, bc, FAX, FAY - th, FAX + cw * 0.55, ccy + 3, 3, 1);
    limb(px, bc, FAX, FAY - th, FAX - 2, ccy - 3, 2, 1);
  }
  const blossomOn = bloom && !fruit;
  const gcs = blossomOn ? [sh(c0, -0.42), sh(c0, -0.22), c0, c1, sh(c1, 0.22)] : citrus ? ramp(sh(lc, -0.2)) : leafRamp;
  const r0 = citrus ? 9 : momo ? 7.6 : yae ? 8 : 8.4;
  // 房の配置: 外周に 9 個 + 中心 + 上
  const blobs: [number, number, number, number][] = [];
  const nb = 9;
  for (let i = 0; i < nb; i++) {
    const a = (i / nb) * Math.PI * 2 + 0.3;
    blobs.push([Math.cos(a) * cw * 0.62, Math.sin(a) * ch * 0.6, r0 * (0.95 + rnd() * 0.25), r0 * 0.82 * (0.95 + rnd() * 0.25)]);
  }
  blobs.push([0, 0, r0 * 1.5, r0 * 1.15], [-cw * 0.2, -ch * 0.45, r0 * 1.15, r0 * 0.95], [cw * 0.2, -ch * 0.4, r0 * 1.1, r0 * 0.9]);
  blobs.sort((a, b) => (b[1] - a[1]) + (b[0] - a[0]) * 0.1);       // 下→上の順に塗る (上の房が手前)
  blobs.forEach(([dx, dy, rx, ry], i) => mass(px, FAX - 1 + dx, ccy + dy, rx, ry, gcs, {
    seed: seed + i * 13, tone: dy < -ch * 0.4 ? 0.1 : dy > ch * 0.25 ? -0.2 : -0.04,
    accent: blossomOn ? [sh(lc, 0.12), sh(lc, -0.08), '#ffffff'] : undefined, rate: blossomOn ? (nashi ? 0.1 : 0.09) : 0,
  }));
  if (blossomOn) {
    treeFlowers(px, rnd, FAX - 2, ccy - 1, cw * 0.95, ch * 0.9, nashi ? 70 : yae ? 54 : 80, c0, c1, yae ? 3 : 2);
    if (nashi) for (let k = 0; k < 14; k++) dot(px, '#e86a6a', FAX - 14 + rnd() * 28, ccy - 10 + rnd() * 18, 1, 1);
    if (momo) for (let k = 0; k < 24; k++) leaf(px, '#6aa44a', FAX - 14 + rnd() * 28, ccy - 16 + rnd() * 30, rnd() > 0.5 ? 3 : -3, -2);
    for (let k = 0; k < 8; k++) dot(px, c1, FAX - 22 + rnd() * 44, ccy + ch - 1 + rnd() * 6, 1, 1);        // 散る花びら
  } else {
    // 葉の細かな房で輪郭をざらつかせ、ツヤの点を足す
    for (let k = 0; k < 44; k++) { const a = rnd() * Math.PI * 2, rr = 0.85 + rnd() * 0.25; const x = FAX - 1 + Math.cos(a) * cw * rr, y = ccy + Math.sin(a) * ch * rr * 0.95; dot(px, a > Math.PI ? gcs[3] : gcs[1 + (k % 2)], x, y, 2, 1); dot(px, gcs[2], x + 1, y - 1, 1, 1); }
    if (citrus) for (let k = 0; k < 26; k++) dot(px, sh(lc, 0.42), FAX - cw * 0.8 + rnd() * cw * 1.5, ccy - ch * 0.8 + rnd() * ch * 1.2, 1, 1);
  }
  if (fruit && bloom) {
    const r = name === 'スダチ' ? 2 : 3;
    const cnt = name === 'スダチ' ? 24 : name === 'ナツミカン' ? 11 : 17;
    for (let k = 0; k < cnt; k++) {
      const a = Math.PI * 0.05 + rnd() * Math.PI * 1.1, rr = 0.35 + rnd() * 0.62;
      const x = R(FAX + Math.cos(a) * cw * 0.9 * rr * (rnd() > 0.5 ? 1 : -1)), y = R(ccy - 1 + Math.sin(a) * ch * 0.8 * rr * (rnd() > 0.3 ? 1 : -0.7));
      dot(px, sh(c0, -0.3), x, y, r, r); dot(px, c0, x, y, r - 1, r - 1); dot(px, c1, x, y, 1, 1);
      if (r > 2) dot(px, sh(c0, -0.5), x + r - 1, y + r - 1, 1, 1);
      if (apple) dot(px, '#4a3a24', x + 1, y - 1, 1, 1);
    }
  }
}

/* ───────── 畑 ───────── */
function drawField(px: Px, s: PlantSpec, rnd: Rnd, bloom: boolean) {
  const [c0, c1, lc] = s.c;
  const tea = has(s.f, 'tea'), rape = has(s.f, 'rape');
  if (tea) {
    // 畝の丸い茶畑。手前ほど大きく明るい
    for (let r = 0; r < 4; r++) {
      const y = FAY - 4 - r * 5, w = 66 - r * 6, x0 = FAX - w / 2;
      px.g.globalAlpha = 0.5; dot(px, '#2a1c10', x0, y + 2, w, 2); px.g.globalAlpha = 1;
      const cnt = 5 - (r > 2 ? 1 : 0);
      for (let i = 0; i < cnt; i++) {
        const bw = w / cnt, x = x0 + i * bw + bw / 2;
        mass(px, x, y - 1, bw * 0.56, 3.6 - r * 0.2, ramp(lc), { seed: 40 + i + r * 7, tone: 0.06, jag: 0.2 });
      }
    }
    return;
  }
  // 菜の花・そば: 葉の茂みの上に、小さな花が絨毯のように一面に咲く (棒の並びにならないよう、房で塗る)
  px.g.globalAlpha = 0.4; dot(px, '#2a1c10', FAX - 34, FAY - 1, 68, 2); px.g.globalAlpha = 1;
  const lcs = [sh(lc, -0.42), sh(lc, -0.22), sh(lc, -0.04), sh(lc, 0.16), sh(lc, 0.32)];
  for (let r = 4; r >= 0; r--) {                      // 奥から手前へ
    const y = FAY - 3 - r * 3.4, w = 34 - r * 1.5, hh = 5.2 - r * 0.3;
    for (let m = -2; m <= 2; m++) mass(px, FAX + m * (w * 0.4), y, w * 0.34, hh, lcs, { seed: 70 + r * 5 + m, tone: -0.08 + (4 - r) * 0.04, jag: 0.4 });
    if (bloom) {
      const hh2 = Math.round(hh * 0.8);
      for (let k = 0; k < 70 - r * 6; k++) {
        const x = FAX + (rnd() * 2 - 1) * (w + 1), y2 = y - hh2 * 0.6 - rnd() * hh2 * 1.1;
        const lit = rnd();
        const cc = lit > 0.62 ? c1 : lit > 0.18 ? c0 : sh(c0, -0.22);
        dot(px, cc, x, y2, rnd() > 0.45 ? 2 : 1, 1);
        if (rnd() > 0.7) dot(px, cc, x + 1, y2 - 1, 1, 1);
      }
    }
  }
  void rape;
}

/* ───────── 公開 API ───────── */
export function plantBox(s: PlantSpec): { w: number; h: number } {
  switch (s.tpl) {
    case 'spike': return { w: 50, h: 32 };
    case 'bloom': return { w: 30, h: 36 };
    case 'cluster': return { w: 46, h: 36 };
    case 'tree': return has(s.f, 'grape') ? { w: 58, h: 46 } : { w: 52, h: 54 };
    case 'field': return { w: 62, h: 22 };
  }
}

export interface PlantArt { cv: HTMLCanvasElement; ax: number; ay: number }

/** 1 ドット = 論理 1px で 1x に描いて Scale2x した S 倍密度のキャンバス (論理 FW×FH、接地点 = (FAX, FAY)) */
export function bakePlant(s: PlantSpec, col: Col, bloom: boolean, seed = 7): PlantArt {
  const c1 = document.createElement('canvas');
  c1.width = FW; c1.height = FH;
  const g = c1.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingEnabled = false;
  const px = new Px(g, col, 1);
  let h = 0; for (const ch of s.name) h = (h * 31 + ch.charCodeAt(0)) | 0;
  const rnd = mulberry32(h ^ seed);
  switch (s.tpl) {
    case 'bloom': drawBloom(px, s, rnd, bloom); break;
    case 'spike': drawSpike(px, s, rnd, bloom); break;
    case 'cluster': drawShrub(px, s, rnd, bloom); break;
    case 'tree': drawTree(px, s, rnd, bloom); break;
    case 'field': drawField(px, s, rnd, bloom); break;
  }
  return { cv: scale2x(c1), ax: FAX, ay: FAY };
}
