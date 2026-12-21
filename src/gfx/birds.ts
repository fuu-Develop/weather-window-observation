/**
 * ご当地の鳥・水鳥・海鳥・かっぱの影 (1 ドット = 論理 1px のドット絵)。
 * 手前のスズメと同じ粒度で、1 ドットずつ描く。
 *   ・輪郭は体色を暗くした色 (真っ黒にしない)
 *   ・羽・体は 3〜4 階調 (影 / 地色 / 光 / ハイライト)
 *   ・くちばし・目・足は 1 ドット単位
 * 原点は接地点 (足の下)、右向き。
 */
import { Px, Col, sh } from './px';
import { dot, dline, shaded, inEll, dotBake } from './dot';
import { CreatureSpec } from '../data/prefectureData';
import type { Pose } from './mammals';

const has = (f: string[] | undefined, k: string) => !!f && f.includes(k);
type P2 = [number, number];

export const BIRD_W = 60, BIRD_H = 56, BIRD_AX = 30, BIRD_AY = 46;

/** 論理サイズ (当たり判定・影用) */
export function birdSize(s: CreatureSpec): { w: number; h: number } {
  const f = s.f;
  switch (s.tpl) {
    case 'bird': return has(f, 'longtail') ? { w: 22, h: 15 } : has(f, 'round') ? { w: 12, h: 12 } : { w: 14, h: 13 };
    case 'seabird': return has(f, 'big') ? { w: 34, h: 12 } : { w: 24, h: 10 };
    case 'wader': return has(f, 'short') ? { w: 14, h: 11 } : has(f, 'swan') ? { w: 24, h: 24 } : has(f, 'hook') ? { w: 18, h: 20 } : has(f, 'crane') || has(f, 'stork') ? { w: 20, h: 34 } : { w: 18, h: 30 };
    default: return { w: 14, h: 22 };
  }
}

/* ═════════════════ 小鳥 ═════════════════ */
function smallBird(px: Px, mid: () => void, s: CreatureSpec, p: Pose, k = 1) {
  const [c0, c1, c2, c3] = s.c, f = s.f;
  const round = has(f, 'round'), owl = has(f, 'owl'), lt = has(f, 'longtail');
  const dkBeak = ['#222222', '#555555', '#333333', '#444444', '#777777'].includes(c3);
  const peck = Math.round(p.act * 2.4);
  const bry = (round ? 4.9 : 3.7) * k, brx = (round ? 5.4 : 5.6) * k, bcx = 0;
  const bcy = -(1.6 + 1.8 * k) - bry;
  const hx = (round ? 2.5 : 4) * k + (peck ? Math.round(peck * 0.6) : 0), hy = bcy - (round ? 3.9 : 3.8) * k + peck;
  const hr = (round ? 3.8 : 3.2) * k;
  const tailC = round && lt ? sh(c2, 0.12) : has(f, 'bluewing') ? sh(c2, -0.1) : has(f, 'whiterump') ? sh(c0, -0.2) : sh(c0, -0.22);
  const bodyM = inEll(bcx, bcy, brx, bry);

  /* ── 尾 ── */
  const L = Math.round((lt ? 10 : round ? 3 : 5) * k);
  const drop = lt ? 2.4 : round ? 0 : 1.2;
  const tw = lt ? 1.6 : round ? 1.6 : 2.4;
  px.poly(sh(tailC, 0.0), [[-3, bcy - 1.6], [-3 - L, bcy - 0.6 + drop - tw / 2], [-3 - L, bcy - 0.6 + drop + tw / 2], [-3, bcy + 1.4]]);
  px.poly(sh(tailC, 0.15), [[-3, bcy - 1.6], [-3 - L, bcy - 0.6 + drop - tw / 2], [-3 - L, bcy - 0.6 + drop], [-3, bcy - 0.2]]);
  for (let i = 1; i < L; i += 2) dot(px, sh(tailC, i % 4 === 1 ? -0.2 : 0.22), -3 - i, Math.round(bcy - 0.6 + drop * (i / L)), 1, 1);
  if (has(f, 'whiterump')) dot(px, c2, -5, bcy - 1, 2, 2);
  if (lt && !round) { dot(px, sh(tailC, -0.25), -3 - L, bcy - 0.6 + drop - 1, 1, 1); }       // 長い尾の先の影
  if (has(f, 'sail')) {                                 // オシドリのイチョウ羽 (背の上に立つオレンジの帆)
    px.poly('#e8841c', [[-2, bcy - 2.5], [1, bcy - 8], [2.4, bcy - 7], [2.4, bcy - 2]]);
    px.poly('#f6b04a', [[-1.4, bcy - 2.8], [1, bcy - 7.4], [1.6, bcy - 6.4], [1.2, bcy - 3]]);
    px.poly('#b85a10', [[1.4, bcy - 6.4], [2.4, bcy - 7], [2.4, bcy - 2], [1.6, bcy - 2]]);
  }

  /* ── 体 ── */
  shaded(px, c0, bcx, bcy, brx, bry, { hi: true });
  // 腹・胸 (前下がり)
  const belly = inEll(bcx + 1.6 * k, bcy + 1.8 * k, brx - 0.8, bry - 0.7);
  shaded(px, c1, bcx + 1.6 * k, bcy + 1.9 * k, brx - 0.5, bry - 0.4, { mask: (x, y) => bodyM(x, y) && belly(x, y) && (round ? true : y >= bcy - 0.2 || x >= bcx + 2) });
  if (has(f, 'barred')) for (let y = Math.round(bcy + 0.5); y < bcy + bry; y += 2) for (let x = 0; x < 6; x++) if (bodyM(x, y) && belly(x, y)) dot(px, sh(c1, -0.38), x, y);
  if (has(f, 'speckle')) for (let k = 0; k < 9; k++) { const x = -1 + (k % 4) * 1.6 + (Math.floor(k / 4) % 2), y = bcy + 0.6 + Math.floor(k / 3) * 1.3; if (belly(x, y)) dot(px, sh(c2, 0.05), x, y); }
  if (has(f, 'colorful')) { dot(px, '#e8a050', 0, bcy + 0.6, 5, 2); dot(px, c3, -2, bcy + 1.8, 2, 2); }
  // 翼 (たたんだ翼 → 羽の列で段をつける)
  const wingM = inEll(-0.8 * k, bcy - 0.4, 4.2 * k, 2.7 * k);
  const wb = has(f, 'bluewing');
  shaded(px, wb ? sh(c0, -0.22) : c2, -0.8 * k, bcy - 0.2, 4.3 * k, 2.8 * k, { mask: (x, y) => bodyM(x, y) && wingM(x, y), dark: -0.28 });
  if (wb) shaded(px, c2, -1.4 * k, bcy - 0.8, 2.6 * k, 1.7 * k, { mask: (x, y) => bodyM(x, y) && wingM(x, y), hi: true });
  px.poly(sh(c2, -0.25), [[-3.6 * k, bcy - 0.4], [Math.max(-3 - L + 1, -3 - Math.min(L, 5) * 0.8 - 1), bcy + 0.5 + drop * 0.6], [-3.6 * k, bcy + 2 * k]]);     // 風切の先 (尾の上にのる)
  for (let x = -3; x <= 1; x++) { if (wingM(x, Math.round(bcy - 1.4))) dot(px, wb ? '#3a6ad8' : sh(c2, 0.36), x, Math.round(bcy - 1.4)); }        // 雨覆の明るい列
  for (let x = -3; x <= 0; x++) { if (wingM(x, Math.round(bcy + 0.4))) dot(px, wb ? (x % 2 ? '#f4f4f8' : '#1c2a68') : sh(c2, 0.2), x, Math.round(bcy + 0.4)); }
  if (wb) { dot(px, '#5a8af0', -4, Math.round(bcy), 1, 1); dot(px, '#1c2a68', -2, Math.round(bcy - 2), 2, 1); }

  /* ── 頭 ── */
  if (round) shaded(px, c0, hx, hy, hr, hr - 0.1, { hi: true });
  else shaded(px, c0, hx, hy, hr, hr - 0.1, { hi: true });
  const headM = inEll(hx, hy, hr, hr - 0.1);
  // のど・ほおの明るい部分
  if (!owl) shaded(px, c1, hx + 0.8, hy + 1.8, hr - 0.4, 1.7, { mask: (x, y) => headM(x, y) && y >= hy + 1 });
  if (has(f, 'crest')) { px.poly(sh(c0, -0.2), [[hx - 1, hy - 2.6], [hx - 4.4, hy - 5], [hx - 3, hy - 1.6]]); px.poly(sh(c0, 0.1), [[hx - 0.4, hy - 3], [hx - 3.2, hy - 5.4], [hx - 2.4, hy - 2]]); dot(px, sh(c0, 0.25), hx - 3, hy - 4); }
  if (has(f, 'blueface')) dot(px, c3, hx + 1, hy - 2, 4, 3);
  if (has(f, 'orangeface')) { shaded(px, '#e8803a', hx + 1.3, hy + 0.4, 2.8, 2.4, { mask: headM }); }
  if (has(f, 'mask')) dot(px, '#161616', hx - 1, hy - 1, 6, 2);
  if (has(f, 'redface')) { dot(px, '#d8362a', hx + 1, hy - 1, 3, 2); dot(px, '#a82018', hx + 1, hy, 3, 1); }
  if (has(f, 'redbrow')) { dot(px, '#d8362a', hx + 0, hy - 2, 4, 1); dot(px, '#b02418', hx + 2, hy - 1, 2, 1); }
  if (has(f, 'stripe')) { for (let x = hx - 2; x <= hx + 3; x++) { if (headM(x, hy - 2)) dot(px, sh(c1, 0.1), x, hy - 2); if (headM(x, hy)) dot(px, sh(c1, 0.1), x, hy); if (headM(x, hy - 1)) dot(px, sh(c0, -0.5), x, hy - 1); } }
  if (has(f, 'eyering')) { dot(px, '#ffffff', hx + 1, hy - 2, 4, 1); dot(px, '#ffffff', hx + 1, hy, 4, 1); dot(px, '#ffffff', hx + 1, hy - 1, 1, 1); }
  if (owl) {                                           // コノハズク: 耳羽と大きな顔盤
    px.poly(sh(c0, -0.3), [[hx - 3, hy - 2.4], [hx - 3.4, hy - 5.4], [hx - 0.6, hy - 3.2]]);
    px.poly(sh(c0, -0.3), [[hx + 2.6, hy - 2.8], [hx + 3.6, hy - 5.6], [hx + 4.6, hy - 2.2]]);
    shaded(px, c1, hx + 0.6, hy + 0.4, 3.0, 2.6, { mask: headM });
    shaded(px, c3, hx + 0.4, hy - 0.2, 2.2, 2.2, { mask: headM });
  }
  mid();   // ここまでの形に輪郭

  /* ── くちばし・目・足 (1 ドット単位) ── */
  const bx = Math.round(hx + hr - 0.4), by = Math.round(hy);
  const bc = dkBeak ? '#3a3a3a' : c3;
  if (!owl) {
    if (round) { dot(px, bc, bx, by, 1, 1); dot(px, sh(bc, -0.3), bx, by + 1, 1, 1); }
    else { dot(px, sh(bc, 0.12), bx, by, 2, 1); dot(px, sh(bc, -0.25), bx, by + 1, 1, 1); if (!has(f, 'mask') && !has(f, 'crest')) dot(px, sh(bc, 0.2), bx + 2, by, 1, 1); }
  } else { dot(px, '#e8c050', bx - 1, by + 1, 1, 1); }
  const ex = Math.round(hx + 1.4), ey = Math.round(hy - 1);
  if (owl) { dot(px, '#1a1410', ex - 1, ey + 1, 1, 1); dot(px, '#1a1410', ex + 1, ey + 1, 1, 1); dot(px, '#fff3c0', ex - 1, ey, 1, 1); dot(px, '#fff3c0', ex + 1, ey, 1, 1); }
  else { dot(px, '#0c0a0a', ex, ey, 1, 1); }
  const legC = has(f, 'colorful') ? '#b07a60' : '#cf9a78', toeC = sh(legC, -0.15);
  const lx1 = round ? -1 : -1, lx2 = round ? 2 : 2;
  const y0 = Math.round(bcy + bry - 0.5 + (1 - k) * 3);
  for (let y = y0; y < -1; y++) { dot(px, legC, lx1, y); dot(px, sh(legC, -0.25), lx2, y); }
  dot(px, toeC, lx1 - 1, -1, 3, 1); dot(px, sh(toeC, -0.1), lx2 - 1, -1, 3, 1);
}

/* ═════════════════ 水辺の鳥 ═════════════════ */
function wader(px: Px, mid: () => void, s: CreatureSpec, p: Pose) {
  const [c0, c1, c2, c3] = s.c, f = s.f;
  const short = has(f, 'short'), swan = has(f, 'swan'), rail = has(f, 'rail'), crane = has(f, 'crane'), stork = has(f, 'stork'), egret = has(f, 'egret'), hook = has(f, 'hook');
  const L = short ? (rail ? 5 : 4) : swan ? 2 : crane ? 12 : stork ? 12 : egret ? 11 : hook ? 3 : 8;
  const legC = has(f, 'redlegs') || rail ? '#d8362a' : egret ? '#2a2a2a' : hook ? '#3a3a3a' : crane ? '#2c2c2c' : swan ? '#2c2c2c' : short ? '#d8a070' : '#6a5a50';
  const step = p.moving ? Math.round(Math.sin(p.t * 6)) : 0;
  const bcy = -L - 4, bcx = 0;
  const brx = swan ? 8 : short ? 5.4 : rail ? 5 : hook ? 5.6 : crane ? 6.6 : 5.8, bry = swan ? 4.6 : short ? 3.8 : rail ? 3.6 : hook ? 3.8 : 3.8;
  const bodyM = inEll(bcx, bcy, brx, bry);

  // 後ろの足 (体の後ろ) は輪郭後に描く
  /* ── 尾 ── */
  const tcol = crane ? '#2a2a2a' : stork ? '#1a1a1a' : hook ? '#202226' : rail ? sh(c0, -0.2) : sh(c0, -0.12);
  px.poly(tcol, [[-brx + 1.4, bcy - 2], [-brx - (swan ? 3 : 3.4), bcy - 1.4 + (swan ? -1 : 1)], [-brx - (swan ? 3 : 3), bcy + 0.8], [-brx + 1.4, bcy + 2]]);
  if (egret) for (let k = 0; k < 6; k++) dot(px, k % 2 ? '#ffffff' : '#e6e6ec', -brx - 3 + Math.floor(k * 0.6), bcy - 3 + k * 0.7, 1, 1);        // 婚姻色の飾り羽
  /* ── 体 ── */
  shaded(px, c0, bcx, bcy, brx, bry, { hi: true });
  if (swan) shaded(px, c0, -3, bcy - 1, 6, 3.4, { hi: true });
  // 翼 (体の上にたたんだ翼)
  const wc = stork ? '#1a1a1a' : crane ? '#26282c' : hook ? '#2e3036' : rail ? sh(c2, -0.15) : swan ? sh(c0, -0.1) : sh(c1, -0.02);
  const wingM = inEll(bcx - 1.2, bcy - 0.4, brx - 1.2, bry - 1.0);
  shaded(px, wc, bcx - 1.2, bcy - 0.4, brx - 1.0, bry - 0.8, { mask: (x, y) => bodyM(x, y) && wingM(x, y), dark: -0.24 });
  if (stork || crane || hook) for (let x = Math.round(-brx + 2); x < brx - 2; x += 2) dot(px, sh(wc, 0.26), x, Math.round(bcy), 1, 1);        // 風切の列
  if (rail) for (let k = 0; k < 4; k++) dot(px, c1, -3 + k * 2, Math.round(bcy + 1 + (k % 2)), 1, 1);                   // 脇の白い横しま
  if (swan) { px.poly(sh(c0, -0.12), [[-brx + 2, bcy - 3], [-brx - 1, bcy - 4.4], [-brx + 1, bcy - 1.6]]); }
  if (hook) { for (let x = -3; x <= 3; x += 2) dot(px, sh('#5a5e66', 0.1), x, Math.round(bcy - 1), 1, 1); }
  // 腹の明るい帯
  if (!swan && !stork && !hook && !rail) shaded(px, c1, bcx + 1, bcy + 1.8, brx - 1.4, 1.6, { mask: (x, y) => bodyM(x, y) && y >= bcy + 1 });
  if (rail) shaded(px, c1, bcx + 1, bcy + 2, brx - 1.6, 1.4, { mask: (x, y) => bodyM(x, y) && y >= bcy + 1.4 });

  /* ── 首 ── */
  const act = Math.round(p.act * 3);
  const nl = short ? 1 : swan ? 9 : crane ? 10 : stork ? 9 : egret ? 11 : hook ? 6 : 6;
  const nc = crane ? c2 : hook ? '#26282c' : c0;
  const ncl = crane ? sh(c2, 0.25) : sh(nc, 0.14), ncd = sh(nc, -0.22);
  const nbx = brx - 1.2;                                                      // 首の付け根 (体の前)
  const pts: P2[] = [];
  for (let k = 0; k <= nl; k++) {
    const u = k / nl;
    let x: number, y: number;
    if (swan) { x = nbx + Math.sin(u * Math.PI * 0.9) * 3.4 - (u > 0.55 ? (u - 0.55) * -3 : 0); y = bcy - 1 - u * 10 + (u > 0.85 ? (u - 0.85) * 5 : 0); }
    else if (short) { x = nbx + 1 + u * 2; y = bcy - 2 - u * 2; }
    else { x = nbx + Math.sin(u * Math.PI) * (egret || stork ? 2.4 : 1.8) + u * 1.4; y = bcy - 2 - u * (nl + 1.6) + (u > 0.8 ? 0 : 0); }
    pts.push([x + (u > 0.7 ? act * 0.5 * u : 0), y + (u > 0.85 ? act * u * 1.6 : 0)]);
  }
  const nw = short ? 3 : swan ? 3 : hook ? 2.6 : egret ? 2 : 2.2;
  for (let k = 0; k < pts.length - 1; k++) {
    const [x0, y0] = pts[k], [x1, y1] = pts[k + 1];
    const steps = 3;
    for (let m = 0; m < steps; m++) {
      const t = m / steps, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, w = Math.max(2, Math.round(nw));
      dot(px, ncd, x + w / 2 - 0.5, y, 1, 1);
      for (let i = 0; i < w - 1; i++) dot(px, i === 0 ? ncl : nc, x - w / 2 + 0.5 + i, y, 1, 1);
    }
  }
  const hd = pts[pts.length - 1];
  const hx = hd[0] + 1, hy = hd[1];
  const hr = short ? 2.3 : swan ? 2.6 : hook ? 2.4 : 2.5;
  shaded(px, crane ? '#f4f0e8' : hook ? '#2e3036' : c0, hx, hy, hr, hr - 0.2, { hi: true });
  if (has(f, 'redface')) { dot(px, c2, Math.round(hx - 0.5), Math.round(hy - 1), 3, 2); dot(px, sh(c2, -0.2), Math.round(hx), Math.round(hy + 0), 2, 1); }
  if (crane) { dot(px, c3, Math.round(hx - 1), Math.round(hy - 3), 3, 1); dot(px, sh(c3, -0.2), Math.round(hx), Math.round(hy - 2), 2, 1); }
  if (has(f, 'crest')) { px.poly(sh(c0, -0.1), [[hx - 1, hy - 1.4], [hx - 5, hy - 0.4], [hx - 2, hy + 1.2]]); dot(px, c1, hx - 4, hy, 2, 1); }
  if (short) { dot(px, '#2a2a2a', Math.round(hx - 1), Math.round(hy - 1), 3, 1); dot(px, '#2a2a2a', Math.round(hx - 3), Math.round(hy + 1), 1, 2); }
  if (hook) { dot(px, '#f0c050', Math.round(hx + 1), Math.round(hy + 0.4), 2, 2); }
  mid();

  /* ── くちばし・目 ── */
  const bl = short ? 3 : swan ? 4 : rail ? 4 : egret ? 6 : crane ? 5 : stork ? 8 : hook ? 5 : 5;
  const bx = Math.round(hx + hr - 0.6), by = Math.round(hy + (hook ? 0 : 0));
  const beak = swan ? c3 : hook ? '#a09a90' : rail ? c3 : stork ? c3 : crane ? '#c8c0a0' : c3;
  if (swan) {
    dot(px, sh(beak, 0.08), bx, by, bl, 1); dot(px, sh(beak, -0.15), bx, by + 1, bl - 1, 1); dot(px, '#1a1a1a', bx - 1, by, 1, 1); dot(px, '#1a1a1a', bx + bl - 1, by, 1, 1);
  } else if (hook) {
    dot(px, beak, bx, by, bl - 1, 1); dot(px, beak, bx + bl - 2, by, 1, 2); dot(px, sh(beak, -0.3), bx + bl - 2, by + 2, 1, 1);
  } else if (short) {
    dot(px, '#2a2a2a', bx, by, bl - 1, 1);
  } else {
    dot(px, sh(beak, 0.1), bx, by, bl, 1);
    if (stork || egret || rail) dot(px, sh(beak, -0.22), bx, by + 1, bl - 1, 1);
  }
  const eyeC = hook ? '#ffd24a' : '#101010';
  dot(px, eyeC, Math.round(hx + 0.8), Math.round(hy - 0.8), 1, 1);
  if (hook) dot(px, '#101010', Math.round(hx + 0.8), Math.round(hy - 0.8), 1, 1);
  /* ── 足 ── */
  const ly = Math.round(bcy + bry - 0.5);
  const legX = [-1 - step, 2 + step];
  for (let i = 0; i < 2; i++) {
    const x = legX[i];
    const c = i ? sh(legC, -0.2) : legC;
    for (let y = ly; y < -1; y++) dot(px, c, x, y, short ? 1 : 1, 1);
    dot(px, sh(legC, -0.1), x - 1, -1, 3, 1);
    if (!short && L > 6) dot(px, sh(legC, 0.2), x, ly + Math.round((-1 - ly) * 0.55), 1, 1);               // 関節
  }
}

/* ═════════════════ 飛ぶ鳥 (海鳥・猛禽) ═════════════════ */
function flyer(px: Px, mid: () => void, s: CreatureSpec, p: Pose) {
  const [c0, c1, c2, c3] = s.c, f = s.f;
  const big = has(f, 'big'), band = has(f, 'tailband');
  const L = big ? 16 : 11;                          // 片翼の長さ
  const ph = Math.sin(p.t * (big ? 3.0 : 7));        // 羽ばたき (+ で上)
  const H = big ? 5.5 : 6;
  const g = px.g;
  const put = (c: string, x: number, y: number) => { g.fillStyle = px.col(c); g.fillRect(Math.round(x), Math.round(y), 1, 1); };
  // 翼: 付け根から先へ 1 列ずつ。上縁(明) → 面 → 下面(影) を重ねる
  for (const side of [-1, 1]) {
    const far = side < 0;
    for (let k = 0; k <= L; k++) {
      const u = k / L;
      const x = side * (2 + k);
      const lift = -ph * H * Math.pow(u, 1.35) - Math.sin(Math.min(1, u * 1.2) * Math.PI) * (big ? 1.4 : 1.1);
      const th = Math.max(big ? 2 : 1.6, (big ? 5.4 : 3.6) * Math.pow(1 - u, 0.55));
      const yT = Math.round(lift - th * 0.5), yB = Math.round(lift + th * 0.5);
      const tip = u > (big ? 0.8 : 0.78);
      for (let y = yT; y <= yB; y++) {
        let c = c0;
        if (y === yT) c = sh(c0, far ? 0.04 : 0.16);
        else if (y === yB) c = tip ? c2 : sh(c1, far ? -0.3 : -0.14);
        else if (y === yB - 1 && th > 3) c = sh(c1, far ? -0.2 : -0.04);
        if (tip) c = far ? sh(c2, -0.1) : c2;
        else if (far && y !== yT && y !== yB) c = sh(c, -0.14);
        put(c, x, y);
      }
      if (big && u > 0.62 && k % 2 === 0) put(sh(c2, -0.1), x, yB + 1);        // 先端の風切羽 (指のように開く)
    }
  }
  // 胴・尾・頭
  px.poly(band ? sh(c0, -0.1) : sh(c0, -0.18), [[-2, 0], [-7, 0.8 + ph * 0.5], [-7.4, 2.8 + ph * 0.5], [-2, 3.4]]);
  shaded(px, c0, 0, 1, 3.4, 2.4, { hi: true });
  shaded(px, c1, 0.4, 1.9, 2.8, 1.5, { mask: (x, y) => y >= 1 });
  shaded(px, c0, 3.8, -0.4, 2.3, 2.1, { hi: true });
  if (big) { dot(px, sh(c1, 0.0), 2, -2, 3, 1); dot(px, c1, 1, 0, 2, 1); }
  mid();
  if (band) dot(px, '#2a2a2a', -7, 1 + Math.round(ph * 0.5), 1, 2);
  dot(px, c3, 6, -1, 2, 1); dot(px, sh(c3, -0.3), 6, 0, 1, 1);
  dot(px, '#0c0a0a', 4, -1, 1, 1);
  dot(px, sh(c3, -0.25), -1, 4, 1, 1); dot(px, sh(c3, -0.25), 1, 4, 1, 1);          // たたんだ足
}

/* ═════════════════ かっぱの影 ═════════════════ */
function shade(px: Px, mid: () => void, s: CreatureSpec, p: Pose) {
  const [c0, c1, c2, c3] = s.c;
  // 夕暮れの川辺にぼんやり立つ影。暗い草むらでも読めるよう、体を明るめの青緑にして、光側にリムライトを入れる
  const body = sh(c0, 0.34);
  shaded(px, body, 0, -7, 5, 6.6, { dark: -0.3, hi: true });                 // 胴 (甲羅)
  shaded(px, sh(body, -0.15), 1, -6, 3.2, 4.2, { dark: -0.25 });
  for (let y = -11; y < -2; y += 3) for (let x = -2; x <= 3; x += 2) dot(px, sh(body, 0.22), x + (y % 2 ? 1 : 0), y, 1, 1);   // 甲羅の模様
  px.poly(sh(body, -0.12), [[-4, -9], [-7, -6], [-4.6, -3.4]]);              // 腕
  px.poly(sh(body, -0.2), [[4, -10], [7, -7.4], [4.6, -5]]);
  dot(px, sh(body, -0.2), -3, -2, 2, 2); dot(px, sh(body, -0.2), 2, -2, 2, 2);
  dot(px, sh(body, -0.35), -4, -1, 3, 1); dot(px, sh(body, -0.35), 1, -1, 3, 1);
  shaded(px, body, 1, -14.6, 3.8, 3.4, { dark: -0.3, hi: true });            // 頭
  dot(px, sh(c1, -0.1), -1, -18, 4, 1); dot(px, sh(c1, 0.2), 0, -19, 2, 1);   // 皿
  dot(px, sh(body, 0.1), 4, -14, 3, 1); dot(px, sh(body, -0.1), 4, -13, 2, 1);  // くちばし
  mid();
  const blink = Math.sin(p.t * 1.7) > 0.93 ? 0 : 1;
  if (blink) { dot(px, c3, 0, -15, 2, 2); dot(px, c3, 3, -15, 2, 2); dot(px, '#ffffff', 0, -15, 1, 1); dot(px, '#ffffff', 3, -15, 1, 1); }
  for (let y = -12; y < -3; y++) dot(px, sh(c1, -0.1), -5, y, 1, 1);           // 左側のリムライト
  void c2;
}

/* ═════════════════ 公開 API ═════════════════ */
/** 鳥類を 1 ドット = 論理 1px で描き、Scale2x した S 密度キャンバスを返す (論理 BIRD_W×BIRD_H) */
export function bakeBird(col: Col, s: CreatureSpec, p: Pose, k = 1): HTMLCanvasElement {
  const fn = s.tpl === 'bird' ? (a: Px, b: () => void, c: CreatureSpec, d: Pose) => smallBird(a, b, c, d, k) : s.tpl === 'wader' ? wader : s.tpl === 'seabird' ? flyer : shade;
  return dotBake({
    w: BIRD_W, h: BIRD_H, ax: BIRD_AX, ay: s.tpl === 'seabird' ? 28 : BIRD_AY,
    flip: p.dir < 0,
    fn: (px, mid) => fn(px, mid, s, p),
    outline: true,
  }, col);
}
