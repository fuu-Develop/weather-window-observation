/**
 * ご当地の四つ足の生き物 (高精細ドット絵)。
 * 種ごとに骨格・頭・模様を描き分ける。原点は接地面の中央、右向き。
 *   deer / rabbit / panda / akabeko / cow / fox / monkey / cat / dog
 */
import { Px, Ctx, Col, sh, thickLine } from './px';
import { CreatureSpec } from '../data/prefectureData';
import { hash } from '../util';

export interface Pose { dir: 1 | -1; t: number; moving: boolean; act: number }

type Pt = [number, number];
const rot = (pts: Pt[], ox: number, oy: number, a: number): Pt[] => {
  const c = Math.cos(a), s = Math.sin(a);
  return pts.map(([x, y]) => [ox + x * c - y * s, oy + x * s + y * c]);
};
const has = (f: string[] | undefined, k: string) => !!f && f.includes(k);

interface LegO { amp?: number; fwd?: 1 | -1; hoof?: string; wU?: number; wL?: number; lower?: string; toe?: boolean }
function leg(px: Px, p: Pose, ph: number, hx: number, hy: number, total: number, cU: string, o: LegO = {}) {
  const a = p.moving ? Math.sin(p.t * 7 + ph) : 0;
  const lift = p.moving ? Math.max(0, Math.cos(p.t * 7 + ph)) * 1.8 : 0;
  const fx = hx + a * (o.amp ?? 3), fy = -lift;
  const dx = fx - hx, dy = fy - hy, d = Math.max(0.01, Math.hypot(dx, dy));
  const half = d / 2, h = Math.sqrt(Math.max(0, (total / 2) * (total / 2) - half * half));
  const nx = -dy / d, ny = dx / d, sgn = (o.fwd ?? 1) * -1;
  const kx = (hx + fx) / 2 + nx * h * sgn, ky = (hy + fy) / 2 + ny * h * sgn;
  const wU = o.wU ?? 1.7, wL = o.wL ?? 1.0;
  thickLine(px, cU, hx, hy, kx, ky, wU, wU * 0.75);
  thickLine(px, o.lower ?? cU, kx, ky, fx, fy - 0.4, wU * 0.7, wL);
  px.rect(o.hoof ?? '#2a2018', fx - wL * 0.7, fy - 0.6, wL * 1.4 + (o.toe ? 0.8 : 0), 0.9);
}

const eye = (px: Px, x: number, y: number, r = 0.6, c = '#1a1210') => { px.rect(c, x - r / 2, y - r / 2, r, r); px.rect('#ffffff', x - r / 2 + 0.1, y - r / 2, 0.5, 0.5); };

/* ─────────────── シカ ─────────────── */
function deer(px: Px, p: Pose, s: CreatureSpec) {
  const [cb, cl, cs, cd] = s.c;
  const bow = p.act;
  const dark = sh(cb, -0.22);
  // 奥の脚
  leg(px, p, Math.PI, 5.4, -13, 13.6, dark, { fwd: 1, wU: 1.5, wL: 0.9, hoof: '#241a12', lower: sh(cl, -0.35) });
  leg(px, p, 0, -6.6, -13, 13.6, dark, { fwd: -1, wU: 2.2, wL: 0.9, hoof: '#241a12', lower: sh(cl, -0.35) });
  // しっぽ
  px.poly(cl, [[-10.6, -18.8], [-12.2, -20.6], [-11.6, -16.6]]);
  // 胴 (背は明るく、腹はクリーム)
  px.blob(cb, 0, -16.6, 9.8, 4.9, { dark: -0.28, light: 0.16 });
  px.blob(cb, -6.2, -16.0, 4.4, 4.6, { dark: -0.25 });
  px.blob(cb, 5.8, -16.6, 4.5, 4.7, { dark: -0.25 });
  px.poly(cl, [[-7.6, -13.4], [7.4, -13.4], [6.0, -11.8], [-5.4, -11.8]]);
  px.ell(sh(cl, 0.05), 0, -13.0, 7.6, 1.0);
  px.ell(sh(cb, 0.18), -0.5, -20.6, 7.8, 0.9);                       // 背の光
  px.ell(cl, -10.0, -17.2, 1.5, 2.1);                                 // 尻の白斑
  if (has(s.f, 'spots')) for (let k = 0; k < 12; k++) px.rect(cs, -8 + hash(k * 3.1) * 14, -20 + hash(k * 1.7 + 4) * 4.4, 0.9, 0.9);
  // 近い脚
  leg(px, p, 0, 5.6, -13, 13.6, cb, { fwd: 1, wU: 1.8, wL: 1.0, hoof: '#241a12', lower: sh(cb, -0.05) });
  leg(px, p, Math.PI, -6.2, -13, 13.6, cb, { fwd: -1, wU: 2.5, wL: 1.0, hoof: '#241a12', lower: sh(cb, -0.05) });
  // 首と頭 (おじぎでうなだれる)
  const hx = 13.6 + bow * 3.2, hy = -27.2 + bow * 14.6, ang = -0.12 + bow * 0.95;
  px.poly(cb, [[4.6, -19.5], [8.6, -21.5], [hx - 0.6, hy - 1.6], [hx - 1.2, hy + 2.2], [9.2, -14.6], [5.4, -13.4]]);
  px.poly(sh(cb, 0.14), [[5.6, -19.8], [8.8, -21.4], [hx - 0.4, hy - 1.7], [hx - 2.2, hy - 0.4], [8.0, -17.8]]);
  px.poly(cl, [[8.4, -15.4], [hx - 1.1, hy + 2.2], [hx - 1.9, hy + 2.6], [7.4, -13.8]]);
  const head = rot([[-2.8, -1.9], [0.4, -2.5], [3.6, -1.0], [5.6, -0.4], [5.9, 0.9], [3.8, 1.8], [0.2, 2.6], [-2.5, 1.7]], hx, hy, ang);
  px.poly(sh(cb, 0.02), head);
  const nose = rot([[4.4, -0.7], [6.0, -0.4], [6.0, 1.0], [4.4, 1.5]], hx, hy, ang);
  px.poly('#3a2a22', nose);
  const [ex, ey] = rot([[1.0, -0.9]], hx, hy, ang)[0];
  eye(px, ex, ey, 0.8);
  px.poly(sh(cl, -0.08), rot([[0.2, 1.3], [3.8, 1.2], [3.4, 2.2], [0.0, 2.5]], hx, hy, ang));
  // 耳
  px.poly(sh(cb, -0.15), rot([[-1.8, -1.6], [-5.6, -4.4], [-3.4, -0.6]], hx, hy, ang));
  px.poly('#e8c8b0', rot([[-2.2, -1.6], [-4.6, -3.4], [-3.2, -1.0]], hx, hy, ang));
  // 角 (枝分かれ)
  if (has(s.f, 'antlers')) {
    const a0 = rot([[-0.6, -2.2]], hx, hy, ang)[0];
    const ant = '#e9ddbf', antD = '#bca97a';
    const seg = (x0: number, y0: number, x1: number, y1: number, w = 0.7) => { const P0 = rot([[x0, y0]], hx, hy, ang)[0], P1 = rot([[x1, y1]], hx, hy, ang)[0]; thickLine(px, ant, P0[0], P0[1], P1[0], P1[1], w, w * 0.7); };
    seg(-0.6, -2.2, -2.2, -7.4); seg(-2.2, -7.4, -1.0, -11.6); seg(-1.8, -5.6, 1.8, -7.6, 0.55); seg(-1.6, -9.0, 1.2, -11.6, 0.5); seg(-2.2, -7.4, -4.8, -9.0, 0.5);
    px.rect(antD, a0[0], a0[1], 0.7, 0.9);
  }
  void cd;
}

/* ─────────────── ウサギ ─────────────── */
function rabbit(px: Px, p: Pose, s: CreatureSpec) {
  const [cb, cl, , cn] = s.c;
  const hop = p.moving ? Math.abs(Math.sin(p.t * 5)) * 4.2 : 0;
  const up = -hop;
  const sit = !p.moving;
  const tw = Math.sin(p.t * 6) * (p.act > 0 ? 0.35 : 0.05);
  // うしろ足 (長い足の裏)
  px.blob(sh(cb, -0.12), -4.4, -1.4 + up * 0.4, 4.0, 1.5, { dark: -0.2 });
  // しっぽ
  px.blob(cl, -10.2, -9.0 + up, 2.6, 2.6, { dark: -0.14, light: 0.1 });
  // 胴と腰
  px.blob(cb, 0.4, -8.4 + up, 7.8, 6.4, { dark: -0.2, light: 0.14 });
  px.blob(cb, -3.4, -6.8 + up, 5.6, 5.4, { dark: -0.18, light: 0.1 });
  px.poly('#ffffff', [[2.4, -8 + up], [6.4, -9 + up], [6.0, -3.4 + up], [3.0, -2.8 + up]]);
  // 前足
  px.blob(sh(cb, -0.06), 6.2, -2.2 + up * 0.4, 1.6, 2.4, { dark: -0.16 });
  px.blob(sh(cb, -0.06), 3.6, -1.6 + up * 0.3, 1.6, 1.6, { dark: -0.16 });
  // 頭
  const hx = 8.0, hy = -14.2 + up + (sit ? 0 : 0.4);
  px.blob(cb, hx, hy, 4.7, 4.2, { dark: -0.18, light: 0.16 });
  px.blob(cb, hx + 3.4, hy + 1.0, 2.6, 2.0, { dark: -0.12 });
  px.blob(sh(cb, 0.06), hx + 0.8, hy + 2.2, 3.4, 1.6, { dark: -0.1 });                // ほお
  // 耳 (長く立つ。内側はうすいピンク)
  const ear = (ox: number, a: number, L: number) => {
    const pts: Pt[] = [[-1.3, 0], [-1.5, -L * 0.45], [-0.8, -L * 0.88], [0.2, -L], [1.1, -L * 0.86], [1.5, -L * 0.45], [1.2, 0]];
    px.poly(sh(cb, -0.12), rot(pts, hx + ox, hy - 3.2, a));
    px.poly('#f0b6c0', rot([[-0.7, -0.6], [-0.8, -L * 0.45], [-0.2, -L * 0.82], [0.3, -L * 0.88], [0.7, -L * 0.45], [0.6, -0.6]], hx + ox, hy - 3.2, a));
    px.poly(sh(cb, 0.16), rot([[-1.3, 0], [-1.5, -L * 0.45], [-1.2, -L * 0.45], [-0.9, 0]], hx + ox, hy - 3.2, a));
  };
  ear(-1.6, -0.28 + tw, 10.4); ear(0.9, 0.12 + tw * 1.4, 11.2);
  // 顔: 赤い目・ピンクの鼻・ひげ
  eye(px, hx + 2.6, hy - 0.6, 1.0, '#7a1c2c'); px.rect('#fff2f2', hx + 2.6, hy - 1.0, 0.5, 0.5);
  px.rect('#e898a8', hx + 6.4, hy + 0.6, 0.9, 0.9);
  px.rect('#d8a0aa', hx + 6.0, hy + 1.6, 0.5, 0.5);
  px.line(sh(cb, -0.38), hx + 5.2, hy + 1.2, hx + 8.8, hy + 0.2, 0.25);
  px.line(sh(cb, -0.38), hx + 5.2, hy + 1.6, hx + 8.8, hy + 2.2, 0.25);
  void cn;
}

/* ─────────────── パンダ ─────────────── */
function panda(px: Px, p: Pose, s: CreatureSpec) {
  const [cw, , ck] = s.c;
  const bk = ck, bkD = sh(ck, -0.3);
  const sway = p.moving ? Math.sin(p.t * 3.5) * 0.4 : 0;
  // 奥の脚 (黒)
  leg(px, p, Math.PI, 6.0, -8.6, 9.4, bkD, { wU: 3.2, wL: 2.6, amp: 2.4, hoof: '#101010', fwd: 1 });
  leg(px, p, 0, -6.4, -8.6, 9.4, bkD, { wU: 3.6, wL: 2.8, amp: 2.4, hoof: '#101010', fwd: -1 });
  // しっぽ (白い丸)
  px.blob(cw, -10.6, -13.6, 2.4, 2.4, { dark: -0.14 });
  // 胴 (白) と腰
  px.blob(cw, -0.4, -12.8 + sway * 0.2, 10.0, 6.8, { dark: -0.16, light: 0.06 });
  px.blob(cw, -5.4, -11.6, 5.6, 5.6, { dark: -0.13 });
  // 肩の黒い帯 → 前脚へ
  px.poly(bk, [[3.8, -18.8], [8.4, -18.0], [9.6, -12.0], [8.6, -7.6], [4.6, -7.4], [4.0, -12.4]]);
  px.poly(sh(bk, 0.2), [[3.8, -18.8], [4.8, -18.7], [5.2, -12.4], [4.4, -8.0], [4.6, -7.4], [4.0, -12.4]]);
  // 近い脚 (黒)
  leg(px, p, 0, 6.4, -8.6, 9.4, bk, { wU: 3.4, wL: 2.8, amp: 2.4, hoof: '#101010', fwd: 1 });
  leg(px, p, Math.PI, -5.8, -8.6, 9.4, bk, { wU: 3.8, wL: 3.0, amp: 2.4, hoof: '#101010', fwd: -1 });
  px.rect(sh(bk, 0.25), 5.4, -7.0, 0.5, 5.0);
  // 頭 (正面向きの丸い頭)
  const hx = 12.0, hy = -16.8 + sway * 0.4 + (p.act > 0 ? p.act * 1.2 : 0);
  px.blob(cw, hx, hy, 5.9, 5.3, { dark: -0.15, light: 0.1 });
  // 丸い耳
  px.blob(bk, hx - 4.4, hy - 4.6, 2.2, 2.2, { dark: -0.2, light: 0.2 });
  px.blob(bk, hx + 4.4, hy - 4.6, 2.2, 2.2, { dark: -0.2, light: 0.2 });
  // 目のまわりの黒い斑 (ななめに垂れる)
  px.poly(bk, [[hx - 4.6, hy - 0.6], [hx - 2.0, hy - 2.0], [hx - 0.8, hy - 0.2], [hx - 1.8, hy + 2.0], [hx - 3.8, hy + 2.0]]);
  px.poly(bk, [[hx + 4.6, hy - 0.6], [hx + 2.0, hy - 2.0], [hx + 0.8, hy - 0.2], [hx + 1.8, hy + 2.0], [hx + 3.8, hy + 2.0]]);
  px.rect('#ffffff', hx - 3.0, hy - 0.4, 0.8, 0.8); px.rect('#ffffff', hx + 2.4, hy - 0.4, 0.8, 0.8);
  px.rect('#101010', hx - 2.6, hy - 0.2, 0.5, 0.5); px.rect('#101010', hx + 2.6, hy - 0.2, 0.5, 0.5);
  // 鼻・口
  px.blob('#1a1a1a', hx, hy + 2.2, 1.3, 0.9, { dark: -0.1 });
  px.rect('#1a1a1a', hx - 0.25, hy + 3.0, 0.5, 0.9);
  px.curve('#1a1a1a', hx - 1.4, hy + 3.9, hx, hy + 4.6, hx + 1.4, hy + 3.9, 0.5);
}

/* ─────────────── 赤べこ (会津の張り子の牛) ─────────────── */
function akabeko(px: Px, p: Pose, s: CreatureSpec) {
  const [cr, cw, ck, cy] = s.c;
  const nod = Math.sin(p.t * 4.5) * 1.5 + (p.act > 0 ? p.act * 1.0 : 0);
  const body = cr, bd = sh(cr, -0.3);
  // 脚 (ずんぐり)
  const leg2 = (x: number, c: string) => { px.poly(c, [[x - 1.7, -7], [x + 1.7, -7], [x + 1.5, -0.6], [x - 1.5, -0.6]]); px.rect(sh(c, 0.18), x - 1.7, -7, 0.5, 6.4); px.rect('#f6e8c8', x - 1.5, -1.2, 3, 1.2); px.rect('#1a1a1a', x - 1.5, -0.5, 3, 0.5); };
  leg2(5.2, bd); leg2(-6.0, bd);
  // しっぽ (黒い房)
  px.curve(ck, -9.8, -13.2, -12.6, -12.4, -12.2, -8.4, 0.6);
  px.blob(ck, -12.2, -7.6, 0.9, 1.5);
  // 胴
  px.blob(body, 0, -11.2, 9.3, 5.8, { dark: -0.26, light: 0.14 });
  px.blob(body, -5.2, -10.8, 4.6, 5.0, { dark: -0.2 });
  // 背の黒い模様と白い丸
  for (let k = 0; k < 3; k++) px.poly(ck, [[-5.4 + k * 3.6, -16.2], [-3.4 + k * 3.6, -16.4], [-3.0 + k * 3.6, -13.6], [-5.0 + k * 3.6, -13.4]]);
  for (let k = 0; k < 3; k++) { px.ell(cw, -4.6 + k * 4.2, -9.4, 1.6, 1.6); px.ell(cr, -4.6 + k * 4.2, -9.4, 0.8, 0.8); }
  leg2(6.6, body); leg2(-4.6, body);
  // くびふり: 首の台と大きな頭
  px.poly(sh(body, -0.12), [[5.2, -16.4], [9.4, -15.4], [9.6, -9.2], [5.6, -8.4]]);
  const hx = 11.4 + Math.sin(p.t * 4.5) * 0.5, hy = -13.8 + nod * 0.4;
  px.blob(body, hx, hy, 5.8, 5.6, { dark: -0.22, light: 0.18, spec: true });
  px.poly(cw, [[hx - 4.2, hy - 5.2], [hx - 3.0, hy - 7.4], [hx - 2.2, hy - 5.4]]);               // 角
  px.poly(cw, [[hx + 2.4, hy - 5.4], [hx + 3.6, hy - 7.4], [hx + 4.4, hy - 4.8]]);
  px.blob(ck, hx - 5.6, hy - 1.4, 1.2, 1.9, { dark: -0.1 });                                    // 黒い耳
  // 大きな丸い目
  px.ell('#ffffff', hx - 1.6, hy - 1.6, 1.7, 1.9); px.ell('#ffffff', hx + 2.6, hy - 1.8, 1.7, 1.9);
  px.ell(ck, hx - 1.2, hy - 1.4, 0.9, 1.1); px.ell(ck, hx + 3.0, hy - 1.6, 0.9, 1.1);
  px.rect('#ffffff', hx - 1.4, hy - 1.9, 0.5, 0.5); px.rect('#ffffff', hx + 2.8, hy - 2.1, 0.5, 0.5);
  // 鼻づら
  px.blob('#f6e8c8', hx + 5.0, hy + 2.2, 2.8, 2.5, { dark: -0.2 });
  px.rect(ck, hx + 4.8, hy + 1.6, 0.5, 0.9); px.rect(ck, hx + 6.0, hy + 1.8, 0.5, 0.9);
  px.curve(ck, hx + 3.6, hy + 3.9, hx + 5.4, hy + 4.7, hx + 7.0, hy + 3.7, 0.5);
  px.curve(cy, hx + 4.2, hy + 4.0, hx + 5.2, hy + 5.4, hx + 6.2, hy + 4.0, 0.4);                 // 鼻輪
}

/* ─────────────── あか牛 ─────────────── */
function cow(px: Px, p: Pose, s: CreatureSpec) {
  const [cb, cl, cd, cn] = s.c;
  const graze = p.act;
  const hdark = sh(cb, -0.22);
  leg(px, p, Math.PI, 7.6, -14, 14.6, hdark, { wU: 3.0, wL: 1.8, amp: 3.0, hoof: '#241a12', fwd: 1, lower: sh(cd, 0.1) });
  leg(px, p, 0, -8.2, -14, 14.6, hdark, { wU: 3.8, wL: 1.8, amp: 3.0, hoof: '#241a12', fwd: -1, lower: sh(cd, 0.1) });
  px.curve(cd, -13.0, -20.2, -16.6, -16.0, -14.8, -9.0, 0.8);
  px.blob(cd, -14.6, -8.0, 1.1, 2.4, { dark: -0.1 });
  px.blob(cb, 0, -18.6, 12.4, 6.8, { dark: -0.28, light: 0.16 });
  px.blob(cb, -8.4, -18.2, 5.6, 6.1, { dark: -0.24 });
  px.blob(cb, 8.0, -19.6, 5.4, 6.2, { dark: -0.24 });
  px.poly(cl, [[-9.0, -14.2], [9.0, -14.2], [7.0, -12.0], [-6.0, -12.0]]);                    // 腹の明るい毛
  px.ell(sh(cb, 0.2), -1, -24.2, 9.6, 1.1);
  px.blob(sh(cb, -0.08), 10.8, -23.8, 2.4, 2.0, { dark: -0.1 });                              // 肩のこぶ
  leg(px, p, 0, 8.4, -14, 14.6, cb, { wU: 3.2, wL: 2.0, amp: 3.0, hoof: '#241a12', fwd: 1, lower: sh(cd, 0.18) });
  leg(px, p, Math.PI, -7.4, -14, 14.6, cb, { wU: 4.0, wL: 2.0, amp: 3.0, hoof: '#241a12', fwd: -1, lower: sh(cd, 0.18) });
  // 首と頭 (草を食むとうなだれる)
  const hx = 17.0 + graze * 1.4, hy = -17.4 + graze * 13.0, ang = 0.28 + graze * 0.95;
  px.poly(sh(cb, -0.04), [[8.2, -25.4], [13.6, -23.0], [hx - 1.0, hy - 2.6], [hx - 1.2, hy + 3.6], [11.6, -13.6], [8.2, -14.0]]);
  px.poly(sh(cb, 0.06), [[9.0, -25.2], [13.4, -23.0], [hx - 0.8, hy - 2.7], [hx - 3.4, hy - 1.4], [11.4, -20.2]]);
  px.poly(sh(cb, -0.16), [[10.6, -16.6], [hx - 1.2, hy + 3.6], [hx - 2.4, hy + 4.4], [9.0, -14.6]]);          // のどのたるみ
  const head = rot([[-3.4, -2.8], [1.8, -3.2], [5.0, -1.8], [6.4, 0.4], [6.2, 2.9], [3.4, 3.6], [-1.2, 3.2], [-3.4, 1.4]], hx, hy, ang);
  px.poly(cb, head);
  px.poly('#e6bf9e', rot([[3.8, 0.0], [6.5, 0.4], [6.3, 2.9], [3.4, 3.6]], hx, hy, ang));
  const [nx, ny] = rot([[5.6, 1.5]], hx, hy, ang)[0];
  px.rect('#4a2a20', nx, ny, 0.7, 0.9);
  const [ex, ey] = rot([[0.8, -0.8]], hx, hy, ang)[0];
  eye(px, ex, ey, 0.9);
  px.poly(sh(cb, -0.2), rot([[-3.0, -1.6], [-6.8, -1.8], [-3.4, 0.4]], hx, hy, ang));
  const hornA = rot([[-1.2, -2.8], [-2.0, -5.2], [0.4, -6.4]], hx, hy, ang);
  px.poly('#eee0c0', [hornA[0], hornA[1], hornA[2], [hornA[2][0] + 0.7, hornA[2][1] + 0.4], [hornA[1][0] + 1.0, hornA[1][1] + 0.4], [hornA[0][0] + 1.2, hornA[0][1]]]);
  void cn;
}

/* ─────────────── キツネ ─────────────── */
function fox(px: Px, p: Pose, s: CreatureSpec) {
  const [cb, cw, ck] = s.c;
  const scarf = has(s.f, 'scarf');
  const sock = scarf ? '#d8d0c4' : '#2a1a10';
  const sw = p.moving ? Math.sin(p.t * 3) * 0.8 : Math.sin(p.t * 1.4) * 0.5;
  leg(px, p, Math.PI, 7.0, -8.6, 9.2, sh(cb, -0.26), { wU: 1.5, wL: 0.9, amp: 2.6, hoof: sock, lower: sock, fwd: 1 });
  leg(px, p, 0, -6.4, -8.6, 9.2, sh(cb, -0.26), { wU: 2.0, wL: 0.9, amp: 2.6, hoof: sock, lower: sock, fwd: -1 });
  // ふさふさの尾 (先は白)
  const tail = [[-9.0, -10.4], [-13.4, -14.4 + sw], [-18.6, -13.4 + sw], [-22.0, -9.4 + sw], [-20.0, -5.6 + sw], [-15.6, -5.6], [-11.6, -7.0], [-9.6, -8.2]] as Pt[];
  px.poly(sh(cb, -0.04), tail);
  px.poly(sh(cb, 0.14), [[-9.0, -10.4], [-13.4, -14.4 + sw], [-18.6, -13.4 + sw], [-16.4, -11.4 + sw], [-12.0, -10.6]]);
  px.poly(cw, [[-19.2, -13.0 + sw], [-22.0, -9.4 + sw], [-20.0, -5.6 + sw], [-17.6, -7.4 + sw], [-18.2, -10.8 + sw]]);
  // 胴
  px.blob(cb, 0, -11.0, 9.2, 3.9, { dark: -0.26, light: 0.14 });
  px.blob(cb, -6.0, -10.8, 4.0, 3.8, { dark: -0.22 });
  px.blob(cb, 5.8, -11.0, 3.8, 4.2, { dark: -0.22 });
  px.poly(cw, [[3.0, -11.2], [8.0, -11.8], [7.4, -7.8], [3.8, -7.2]]);                             // 胸の白
  px.ell(sh(cw, -0.02), 0, -8.2, 6.0, 0.8);
  leg(px, p, 0, 7.2, -8.6, 9.2, cb, { wU: 1.7, wL: 1.0, amp: 2.6, hoof: sock, lower: sock, fwd: 1 });
  leg(px, p, Math.PI, -5.8, -8.6, 9.2, cb, { wU: 2.2, wL: 1.0, amp: 2.6, hoof: sock, lower: sock, fwd: -1 });
  // 首・頭
  const hx = 13.4, hy = -15.6 + sw * 0.3 + p.act * 1.0, ang = 0.05;
  px.poly(cb, [[5.6, -13.8], [9.2, -14.8], [hx - 1.0, hy - 1.4], [hx - 1.4, hy + 2.4], [9.6, -8.8], [6.0, -8.4]]);
  px.poly(cw, [[7.8, -10.2], [hx - 1.2, hy + 2.4], [hx - 2.2, hy + 3.0], [7.0, -8.6]]);
  const head = rot([[-3.0, -2.2], [1.0, -2.8], [4.4, -1.0], [8.4, 0.6], [8.6, 1.6], [4.6, 2.4], [1.0, 3.0], [-2.8, 2.2]], hx, hy, ang);
  px.poly(sh(cb, 0.06), head);
  px.poly(cw, rot([[1.0, 1.0], [5.0, 1.0], [8.2, 1.6], [4.4, 2.6], [0.4, 3.0]], hx, hy, ang));          // 口まわりの白
  px.poly(scarf ? '#cfc6ba' : ck, rot([[7.6, 0.3], [9.0, 0.4], [9.1, 1.6], [7.8, 1.7]], hx, hy, ang));  // 鼻
  const [ex, ey] = rot([[2.2, -0.8]], hx, hy, ang)[0];
  eye(px, ex, ey, 0.8, scarf ? '#3a2a2a' : '#1a1210');
  px.poly(scarf ? '#a89c90' : ck, rot([[-0.8, -2.0], [-1.6, -6.8], [2.4, -2.4]], hx, hy, ang));        // 耳
  px.poly(cb, rot([[-0.6, -2.0], [-1.2, -5.6], [1.6, -2.4]], hx, hy, ang));
  px.poly(scarf ? '#a89c90' : ck, rot([[-3.2, -1.4], [-4.6, -6.0], [-0.4, -2.2]], hx, hy, ang));
  if (scarf) {                                                                            // 赤い前掛けとしめ縄
    px.poly('#d8362a', [[4.6, -14.4], [9.4, -15.0], [10.0, -10.6], [8.6, -7.6], [6.8, -10.4], [4.8, -10.0]]);
    px.rect('#f6d37a', 6.2, -12.2, 0.8, 0.8); px.rect('#f6d37a', 8.0, -13.0, 0.8, 0.8);
  }
}

/* ─────────────── サル (地獄谷の赤い顔) ─────────────── */
function monkey(px: Px, p: Pose, s: CreatureSpec) {
  const [cb, cl, cf, cd] = s.c;
  const sw = p.moving ? Math.sin(p.t * 7) : 0;
  const lg = sh(cb, -0.28);
  leg(px, p, Math.PI, 6.2, -10.2, 11.0, lg, { wU: 2.0, wL: 1.5, amp: 2.8, hoof: cd, lower: sh(cf, -0.5), fwd: 1, toe: true });
  leg(px, p, 0, -6.2, -10.2, 11.0, lg, { wU: 2.4, wL: 1.5, amp: 2.8, hoof: cd, lower: sh(cf, -0.5), fwd: -1, toe: true });
  px.curve(cb, -9.6, -13.4, -14.2, -15.4, -13.6, -9.4, 1.1);                                      // 短い尾
  px.blob(cb, -0.2, -13.2, 9.0, 5.6, { dark: -0.26, light: 0.14 });
  px.blob(cb, -5.4, -12.6, 4.6, 4.8, { dark: -0.22 });
  px.blob(cl, 2.2, -10.2, 5.0, 2.4, { dark: -0.1 });
  // 毛並みの筋
  for (let k = 0; k < 9; k++) px.rect(sh(cb, -0.2), -6 + k * 1.4, -16.4 + (k % 3) * 0.9, 0.5, 1.2);
  leg(px, p, 0, 6.8, -10.2, 11.0, cb, { wU: 2.2, wL: 1.6, amp: 2.8, hoof: cd, lower: sh(cf, -0.35), fwd: 1, toe: true });
  leg(px, p, Math.PI, -5.4, -10.2, 11.0, cb, { wU: 2.7, wL: 1.6, amp: 2.8, hoof: cd, lower: sh(cf, -0.35), fwd: -1, toe: true });
  // 頭 (丸い毛の輪の中に赤い顔)
  const hx = 11.8, hy = -17.4 + sw * 0.3 + p.act * 1.6;
  px.poly(sh(cb, -0.04), [[5.2, -16.4], [9.0, -17.4], [hx - 2.0, hy + 2.0], [8.4, -10.6]]);
  px.blob(cb, hx, hy, 5.7, 5.3, { dark: -0.24, light: 0.2 });
  px.blob(cl, hx + 0.6, hy + 2.0, 4.8, 2.4, { dark: -0.06 });                                        // ほおの明るい毛
  px.blob(cb, hx - 3.6, hy - 2.8, 2.0, 1.8, { dark: -0.2 });
  px.blob(cf, hx + 2.2, hy + 0.6, 3.4, 3.4, { dark: -0.12, light: 0.12 });                           // 赤い顔
  px.blob(sh(cf, 0.2), hx + 4.4, hy + 1.8, 1.7, 1.5, { dark: -0.1 });
  px.poly(sh(cb, -0.35), [[hx + 0.2, hy - 1.7], [hx + 4.4, hy - 1.8], [hx + 4.4, hy - 1.0], [hx + 0.2, hy - 0.9]]);   // 眉
  eye(px, hx + 2.2, hy - 0.2, 0.9, '#2a1410'); eye(px, hx + 4.4, hy - 0.2, 0.7, '#2a1410');
  px.rect(sh(cf, -0.5), hx + 5.0, hy + 1.8, 0.5, 0.5); px.rect(sh(cf, -0.5), hx + 3.6, hy + 2.8, 1.2, 0.5);
  px.blob(sh(cf, -0.1), hx - 3.4, hy + 0.4, 1.5, 1.8, { dark: -0.1 });                              // 耳
}

/* ─────────────── ネコ (しっぽの曲がった猫) ─────────────── */
function cat(px: Px, p: Pose, s: CreatureSpec) {
  const [cb, cl, cs, ck] = s.c;
  const sw = Math.sin(p.t * 2.2) * 0.6;
  leg(px, p, Math.PI, 5.8, -7.2, 7.6, sh(cb, -0.28), { wU: 1.5, wL: 1.0, amp: 2.2, hoof: cl, lower: sh(cl, -0.3), fwd: 1 });
  leg(px, p, 0, -5.4, -7.2, 7.6, sh(cb, -0.28), { wU: 2.0, wL: 1.0, amp: 2.2, hoof: cl, lower: sh(cl, -0.3), fwd: -1 });
  // 曲がったしっぽ (途中で鍵のように折れる)
  const tp: Pt[] = [[-8.0, -10.4], [-11.4, -12.0], [-12.4, -16.2 + sw], [-11.2, -19.4 + sw], [-8.6, -19.6 + sw], [-8.0, -21.6 + sw]];
  for (let k = 0; k + 1 < tp.length; k++) thickLine(px, sh(cb, -0.06), tp[k][0], tp[k][1], tp[k + 1][0], tp[k + 1][1], 1.5, 1.3);
  px.rect(cs, -12.6, -15.0 + sw, 0.9, 0.7); px.rect(cs, -12.4, -17.4 + sw, 0.9, 0.7); px.rect(cs, -11.0, -19.8 + sw, 0.7, 0.9);
  px.blob(cs, -8.3, -21.8 + sw, 0.9, 0.9);
  // 胴 (トラ模様)
  px.blob(cb, 0, -10.2, 8.2, 3.9, { dark: -0.24, light: 0.14 });
  px.blob(cb, -5.2, -10.0, 3.6, 3.8, { dark: -0.2 });
  px.blob(cb, 5.2, -10.2, 3.4, 3.8, { dark: -0.2 });
  px.ell(cl, 2.0, -7.6, 5.0, 0.9);
  for (let k = 0; k < 5; k++) px.poly(cs, [[-5.4 + k * 2.6, -13.6], [-4.2 + k * 2.6, -13.6], [-3.6 + k * 2.6, -9.4], [-4.8 + k * 2.6, -9.4]]);
  leg(px, p, 0, 6.2, -7.2, 7.6, cb, { wU: 1.7, wL: 1.0, amp: 2.2, hoof: cl, lower: cl, fwd: 1 });
  leg(px, p, Math.PI, -4.8, -7.2, 7.6, cb, { wU: 2.2, wL: 1.0, amp: 2.2, hoof: cl, lower: cl, fwd: -1 });
  // 頭
  const hx = 11.2, hy = -13.6 + p.act * 0.8;
  px.poly(cb, [[5.2, -12.0], [8.2, -13.6], [hx - 1.0, hy - 0.8], [hx - 1.0, hy + 2.4], [8.8, -7.6], [5.8, -7.6]]);
  px.blob(cb, hx, hy, 4.3, 3.9, { dark: -0.2, light: 0.16 });
  px.blob(cl, hx + 2.6, hy + 1.6, 2.2, 1.7, { dark: -0.05 });
  px.poly(cb, [[hx - 3.4, hy - 2.0], [hx - 3.0, hy - 6.4], [hx - 0.2, hy - 3.2]]);
  px.poly(cb, [[hx + 3.0, hy - 2.0], [hx + 2.8, hy - 6.4], [hx + 0.2, hy - 3.2]]);
  px.poly('#e8a8a0', [[hx - 2.8, hy - 2.6], [hx - 2.6, hy - 5.2], [hx - 0.9, hy - 3.2]]);
  px.poly('#e8a8a0', [[hx + 2.4, hy - 2.6], [hx + 2.4, hy - 5.2], [hx + 0.9, hy - 3.2]]);
  for (let k = 0; k < 3; k++) px.rect(cs, hx - 0.5 + k, hy - 3.2, 0.5, 1.0);
  px.ell('#b8d86a', hx - 1.2, hy - 0.4, 0.9, 0.8); px.ell('#b8d86a', hx + 2.4, hy - 0.4, 0.9, 0.8);
  px.rect(ck, hx - 1.2, hy - 1.0, 0.5, 1.2); px.rect(ck, hx + 2.4, hy - 1.0, 0.5, 1.2);
  px.rect('#e898a0', hx + 0.6, hy + 0.9, 0.7, 0.5);
  px.line('#f6f0e6', hx + 3.2, hy + 1.2, hx + 6.0, hy + 0.5, 0.25);
  px.line('#f6f0e6', hx + 3.2, hy + 1.8, hx + 6.0, hy + 2.4, 0.25);
}

/* ─────────────── 秋田犬 ─────────────── */
function dog(px: Px, p: Pose, s: CreatureSpec) {
  const [cb, cw, cd, ck] = s.c;
  const dk = sh(cb, -0.28);
  leg(px, p, Math.PI, 6.6, -9.4, 10.2, dk, { wU: 2.4, wL: 1.7, amp: 2.8, hoof: cw, lower: cw, fwd: 1 });
  leg(px, p, 0, -6.6, -9.4, 10.2, dk, { wU: 3.0, wL: 1.7, amp: 2.8, hoof: cw, lower: cw, fwd: -1 });
  // くるんと巻いた尾 (背の上で円を描く)
  px.blob(cb, -9.2, -15.6, 4.1, 4.1, { dark: -0.25, light: 0.14 });
  px.blob(cd, -9.0, -15.4, 2.2, 2.2, { dark: -0.1, light: 0.1 });
  px.blob(cw, -8.7, -15.1, 1.2, 1.2, { dark: -0.05 });
  // 胴
  px.blob(cb, 0, -12.4, 10.0, 5.4, { dark: -0.26, light: 0.14 });
  px.blob(cb, -6.4, -12.0, 5.0, 5.4, { dark: -0.22 });
  px.blob(cb, 6.2, -12.8, 5.0, 5.8, { dark: -0.22 });
  px.ell(sh(cb, 0.18), -0.4, -16.4, 8.0, 0.9);
  px.poly(cw, [[-6.6, -8.8], [5.6, -8.8], [4.4, -7.2], [-5.0, -7.2]]);                               // うらじろの腹
  px.blob(cw, 8.6, -9.4, 3.0, 3.4, { dark: -0.12 });                                                   // 胸の白い毛
  // 背中の黒っぽい毛 (すじ)
  for (let k = 0; k < 8; k++) px.rect(cd, -6 + k * 1.5, -16.8 + (k % 2) * 0.5, 0.9, 1.2);
  leg(px, p, 0, 7.2, -9.4, 10.2, cb, { wU: 2.6, wL: 1.8, amp: 2.8, hoof: cw, lower: cw, fwd: 1 });
  leg(px, p, Math.PI, -5.6, -9.4, 10.2, cb, { wU: 3.2, wL: 1.8, amp: 2.8, hoof: cw, lower: cw, fwd: -1 });
  // 首の毛
  px.blob(cb, 9.0, -15.2, 4.8, 4.4, { dark: -0.2, light: 0.1 });
  // 頭 (幅広の三角・小さな立ち耳)
  const hx = 13.4, hy = -17.6 + p.act * 1.4;
  px.blob(cb, hx, hy, 5.0, 4.4, { dark: -0.2, light: 0.16 });
  px.poly(sh(cb, 0.02), [[hx + 1.6, hy - 1.4], [hx + 6.0, hy + 0.8], [hx + 6.2, hy + 2.2], [hx + 1.4, hy + 3.0]]);
  px.poly(cw, [[hx + 0.6, hy + 1.2], [hx + 5.6, hy + 1.4], [hx + 5.8, hy + 2.6], [hx + 0.4, hy + 3.4]]);       // 白い口まわり
  px.rect(ck, hx + 5.4, hy + 0.6, 1.3, 1.3);                                                             // 鼻
  eye(px, hx + 2.6, hy - 0.2, 0.8, '#1a120c');
  px.poly(sh(cb, -0.06), [[hx - 3.8, hy - 2.0], [hx - 2.8, hy - 7.0], [hx - 0.4, hy - 3.2]]);              // 立ち耳
  px.poly(sh(cb, -0.06), [[hx + 0.6, hy - 3.2], [hx + 1.6, hy - 7.2], [hx + 3.2, hy - 2.0]]);
  px.poly('#d8a888', [[hx - 3.0, hy - 2.8], [hx - 2.6, hy - 5.6], [hx - 1.0, hy - 3.2]]);
  px.rect(cw, hx + 2.4, hy + 0.8, 0.5, 0.5);
}

export function mammalSize(s: CreatureSpec): { w: number; h: number } {
  const f = s.f;
  if (has(f, 'deer')) return { w: 40, h: 40 };
  if (has(f, 'rabbit')) return { w: 28, h: 30 };
  if (has(f, 'panda')) return { w: 36, h: 32 };
  if (has(f, 'cow') && has(f, 'redcow')) return { w: 44, h: 32 };
  if (has(f, 'cow')) return { w: 34, h: 28 };
  if (has(f, 'fox')) return { w: 42, h: 30 };
  if (has(f, 'monkey')) return { w: 34, h: 28 };
  if (has(f, 'cat')) return { w: 34, h: 30 };
  return { w: 36, h: 30 };
}
export const isMammal = (s: CreatureSpec) => s.tpl === 'walker';

/** g: 論理座標で scale 済みのコンテキスト。(x, y) = 接地面の中央 */
export function drawMammal(g: Ctx, col: Col, s: CreatureSpec, x: number, y: number, p: Pose) {
  g.save();
  g.translate(Math.round(x * 2) / 2, Math.round(y * 2) / 2);
  if (p.dir < 0) g.scale(-1, 1);
  const px = new Px(g, col);
  const f = s.f;
  if (has(f, 'deer')) deer(px, p, s);
  else if (has(f, 'rabbit')) rabbit(px, p, s);
  else if (has(f, 'panda')) panda(px, p, s);
  else if (has(f, 'cow') && has(f, 'nod')) akabeko(px, p, s);
  else if (has(f, 'cow')) cow(px, p, s);
  else if (has(f, 'fox')) fox(px, p, s);
  else if (has(f, 'monkey')) monkey(px, p, s);
  else if (has(f, 'cat')) cat(px, p, s);
  else dog(px, p, s);
  g.restore();
}
