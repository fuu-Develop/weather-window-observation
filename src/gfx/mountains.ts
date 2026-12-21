/**
 * 山の描き分け。山ごとに稜線(プロファイル)を持ち、
 *   受光面 / 中間 / 影面 / 深い影 の 4 階調 + 雪(雪渓の舌) + 樹林帯 + 火山の山肌
 * を内部 2 倍密度でひと柱ずつ塗る。空気遠近法 (空色へのとけこみ) は呼び出し側で重ねる。
 */
import { hash, hash2, noise1 } from '../util';
import { Px, Ctx, Col, sh } from './px';
import { LandmarkSpec } from '../data/prefectureData';

type Fn = (x: number) => number;      // x: 中心からの論理座標 → 山の高さ (論理px)

export interface MtProfile {
  w: number; h: number;
  fn: Fn;
  /** 雪線 (高さに対する比。0 なら雪なし) */
  snow: number;
  /** 雪渓の舌の長さ */
  tongue?: number;
  /** 樹林帯の上限 (高さに対する比) */
  forest: number;
  /** 沢のすじの強さ / 荒さ */
  gully: number;
  rough: number;
  /** 火山: 山肌を灰褐色に、樹林を低く */
  volcano?: boolean;
  /** 崩壊跡 (磐梯山): [x0,x1,上端比] の赤茶けた面 */
  scar?: [number, number, number];
  /** 噴煙 / 湯けむり: [x, 向き, 量] */
  plume?: { x: number; kind: 'ash' | 'steam'; lean: number };
  /** 溶岩台地: 水平の地層と断崖 */
  mesa?: boolean;
  /** 草原の山肌 (阿蘇) */
  grass?: boolean;
  /** 山頂のとがり (0..1) */
  tip?: number;
  seed: number;
}

const bump = (x: number, cx: number, w: number, h: number, k = 2) => h * Math.exp(-Math.pow(Math.abs(x - cx) / w, k));
const cone = (x: number, cx: number, hw: number, h: number, k: number) => { const u = Math.abs(x - cx) / hw; return u >= 1 ? 0 : h * Math.pow(1 - u, k); };
const mx = (...v: number[]) => Math.max(...v);

const PROFILES: Record<string, () => MtProfile> = {
  /* 津軽の富士: 優美な円錐に、右肩に小さな 2 つの副峰 */
  岩木山: () => ({ w: 80, h: 52, snow: 0.8, tongue: 0.12, forest: 0.36, gully: 0.7, rough: 0.5, seed: 11, tip: 0.5,
    fn: (x) => mx(cone(x, -2, 38, 52, 1.35), bump(x, 18, 6, 21, 2.2), bump(x, 28, 5, 14, 2.2)) }),
  /* 南部片富士: 火口縁のえぐれと、左に低い外輪の肩 */
  岩手山: () => ({ w: 90, h: 58, snow: 0.82, tongue: 0.18, forest: 0.3, gully: 1.0, rough: 0.8, seed: 23,
    fn: (x) => { let y = mx(cone(x, 4, 44, 58, 1.2), bump(x, -26, 11, 32, 2)); y -= bump(x, 6, 3.2, 6, 2); return y; } }),
  /* 蔵王: 丸い連山が連なり、御釜のくぼみ */
  蔵王連峰: () => ({ w: 98, h: 50, snow: 0.55, tongue: 0.18, forest: 0.4, gully: 0.6, rough: 1.2, seed: 31,
    fn: (x) => { let y = mx(bump(x, -26, 17, 33, 2), bump(x, -4, 14, 46, 2), bump(x, 20, 15, 40, 2), bump(x, 38, 12, 24, 2)); y -= bump(x, 8, 2.8, 7, 2); return y; } }),
  /* 出羽富士: 広くなだらか、頂上は少し平ら。雪渓が筋になって落ちる */
  鳥海山: () => ({ w: 94, h: 56, snow: 0.58, tongue: 0.4, forest: 0.32, gully: 1.1, rough: 0.5, seed: 41,
    fn: (x) => Math.min(cone(x, 0, 47, 60, 1.45), 55) + bump(x, 7, 3, 3, 2) }),
  /* 牛の背: 横に長いなだらかな丸い背。雪田が頂の近くに残る */
  月山: () => ({ w: 108, h: 46, snow: 0.7, tongue: 0.1, forest: 0.45, gully: 0.4, rough: 0.35, seed: 53,
    fn: (x) => mx(bump(x, -4, 30, 46, 2.3), bump(x, -34, 20, 26, 2), bump(x, 30, 22, 30, 2)) }),
  /* 会津富士: 左にそびえる峰と、右に大きくえぐれた崩壊跡 (赤茶) */
  磐梯山: () => ({ w: 92, h: 52, snow: 0, forest: 0.4, gully: 0.9, rough: 0.9, seed: 61, scar: [-1, 34, 0.8],
    fn: (x) => { let y = mx(cone(x, -12, 30, 52, 1.25), cone(x, 26, 34, 34, 1.2)); if (x > 0 && x < 30) y = Math.min(y, 52 * (0.86 - (x - 0) * 0.011) + Math.sin(x * 0.9) * 0.8); return y; } }),
  /* 上毛三山: すそ野が広く、外輪山が連なる */
  赤城山: () => ({ w: 116, h: 42, snow: 0.84, tongue: 0.06, forest: 0.62, gully: 0.5, rough: 0.7, seed: 71,
    fn: (x) => { let y = cone(x, 0, 60, 30, 1.9); y = mx(y, bump(x, -16, 13, 41, 2), bump(x, 4, 12, 36, 2), bump(x, 22, 13, 34, 2), bump(x, 38, 11, 25, 2)); y -= bump(x, -5, 3.6, 4, 2); return y; } }),
  /* 北アルプス・立山: 鋸歯のように連なる急峻な稜線と雪渓 */
  立山連峰: () => ({ w: 124, h: 58, snow: 0.34, tongue: 0.5, forest: 0.18, gully: 1.4, rough: 2.4, tip: 1, seed: 83,
    fn: (x) => mx(cone(x, -44, 20, 34, 1.0), cone(x, -26, 20, 48, 0.95), cone(x, -4, 22, 58, 0.9), cone(x, 18, 20, 50, 0.95), cone(x, 38, 22, 40, 1.0), cone(x, 54, 14, 24, 1.0)) }),
  /* 長野: 槍のように尖った峰が主役の北アルプス */
  北アルプス: () => ({ w: 104, h: 52, snow: 0.38, tongue: 0.5, forest: 0.18, gully: 1.4, rough: 2.0, tip: 1, seed: 97,
    fn: (x) => mx(cone(x, -30, 22, 36, 1.0), cone(x, -8, 15, 52, 0.78), cone(x, 14, 20, 44, 1.0), cone(x, 34, 22, 30, 1.0), cone(x, 48, 10, 20, 1.0)) }),
  /* 日本一の山: 長い裾の凹曲線、頂は少しなだらか。雪の裾は筋になって垂れる */
  富士山: () => ({ w: 124, h: 66, snow: 0.6, tongue: 0.5, forest: 0.26, gully: 1.2, rough: 0.25, seed: 107,
    fn: (x) => Math.min(cone(x, 0, 62, 80, 1.95), 66) }),
  /* 静岡から見る富士: 右の肩に宝永山のこぶ */
  富士山静: () => ({ w: 124, h: 64, snow: 0.6, tongue: 0.5, forest: 0.26, gully: 1.2, rough: 0.25, seed: 109,
    fn: (x) => Math.min(mx(cone(x, 0, 62, 78, 1.95), bump(x, 20, 3.6, 28, 2) ), 64) }),
  /* 伯耆富士: 左はなだらか、右 (南壁) は崩れて荒々しい */
  大山: () => ({ w: 104, h: 52, snow: 0.58, tongue: 0.36, forest: 0.34, gully: 1.6, rough: 1.7, seed: 127,
    fn: (x) => { if (x < 6) return cone(x, 6, 56, 52, 1.5); const u = (x - 6) / 40; return u >= 1 ? 0 : 52 * Math.pow(1 - u, 0.8) * (0.93 + 0.1 * Math.sin(x * 0.9)); } }),
  /* 屋島: 屋根のように平らな頂、切り立つ断崖 (溶岩台地) */
  屋島: () => ({ w: 96, h: 30, snow: 0, forest: 0.7, gully: 0.6, rough: 0.3, seed: 131, mesa: true,
    fn: (x) => { const u = Math.abs(x) / 44; if (u >= 1) return 0; const edge = Math.pow(Math.min(1, (1 - u) / 0.34), 0.62); return 30 * edge * (1 + 0.025 * Math.sin(x * 1.3)) + (Math.abs(x + 14) < 3 ? 1.4 : 0) + (Math.abs(x - 18) < 2 ? 1.2 : 0); } }),
  /* 阿蘇五岳: 涅槃像のように横たわる 5 つの峰。中岳から白い噴煙 */
  阿蘇山: () => ({ w: 118, h: 42, snow: 0, forest: 0.5, gully: 0.8, rough: 0.8, grass: true, seed: 137, plume: { x: 6, kind: 'ash', lean: 0.55 },
    fn: (x) => mx(cone(x, -40, 22, 31, 0.9), bump(x, -17, 17, 33, 3), bump(x, 6, 20, 41, 3), bump(x, 30, 16, 31, 3), bump(x, 50, 14, 20, 3)) + 2.5 }),
  /* 豊後富士: 二つの峰。西峰はとがり、東峰はまるい。肩に湯けむり */
  由布岳: () => ({ w: 96, h: 46, snow: 0, forest: 0.62, gully: 1.0, rough: 0.5, seed: 149, tip: 0.8, plume: { x: -1, kind: 'steam', lean: 0.3 },
    fn: (x) => mx(cone(x, -15, 30, 46, 1.25), cone(x, 13, 28, 42, 1.0) * 0.98 + bump(x, 13, 9, 4, 2)) - bump(x, -1, 3, 3, 2) }),
  /* 桜島: 南岳の火口から灰がたなびく。山肌は灰褐色の火山灰と沢 */
  桜島: () => ({ w: 94, h: 44, snow: 0, forest: 0.1, gully: 1.4, rough: 0.9, volcano: true, seed: 151, plume: { x: -4, kind: 'ash', lean: -0.9 },
    fn: (x) => { let y = mx(cone(x, -4, 46, 44, 1.28), cone(x, 14, 24, 40, 1.05)); y -= bump(x, -4, 3.4, 5.5, 2); return y; } }),
};

const FALLBACK = (spec: LandmarkSpec): MtProfile => {
  const o = spec.o ?? {};
  const w = (o.w as number) ?? 90, h = (o.h as number) ?? 48;
  return { w, h, snow: o.snow ? 0.7 : 0, forest: 0.3, gully: 0.8, rough: 0.6, seed: 5, fn: (x) => cone(x, 0, w / 2, h, 1.3) };
};

export function mountainProfile(spec: LandmarkSpec, pref?: number): MtProfile {
  const key = spec.name === '富士山' && pref === 22 ? '富士山静' : spec.name;
  return (PROFILES[key] ?? (() => FALLBACK(spec)))();
}
export const hasMountainProfile = (spec: LandmarkSpec) => spec.type === 'mountain';

const mixHex = (a: string, b: string, t: number) => {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return '#' + [16, 8, 0].map((s) => ch(s).toString(16).padStart(2, '0')).join('');
};

export function drawMountain(g: Ctx, col: Col, spec: LandmarkSpec, cx: number, base: number, night: number, pref?: number) {
  const P = mountainProfile(spec, pref);
  const px = new Px(g, col);
  let [c1, c2, c3] = spec.c;
  if (P.volcano) { c1 = mixHex(c1, '#6a5c60', 0.25); }
  // 色の下地: 受光 / 中間 / 影 / 深い影
  const warm = '#fff1d6';
  const T = [mixHex(c3, '#10162e', 0.38), c3, c1, mixHex(mixHex(c1, warm, 0.2), c1, 0.0)];
  const snowT = [mixHex(c2, c3, 0.62), mixHex(c2, c3, 0.34), mixHex(c2, '#dfe8f6', 0.3), c2];
  const fT: string[] = [mixHex(c3, '#1c3a3a', 0.7), mixHex(c1, '#27484a', 0.66), mixHex(c1, '#365a58', 0.58), mixHex(c1, '#4a7068', 0.5)];
  const rockT = P.volcano
    ? [mixHex(c3, '#2a2226', 0.5), mixHex(c3, '#3c3238', 0.1), mixHex(c1, '#5a4c50', 0.25), mixHex(c1, '#8c7a78', 0.3)]
    : T;
  if (P.grass) { fT.splice(0, 4, '#4c5a44', '#63744f', '#7b8c5c', '#939f70'); }
  const scarT = ['#6a3a34', '#8a4a3c', '#a8604a', '#c47e60'];

  const half = P.w / 2;
  const n = Math.round(P.w * 2);
  const base0 = new Float32Array(n + 2);     // ゆるい形 (陰影の計算用)
  const hgt = new Float32Array(n + 2);       // 細かい凹凸つき (輪郭)
  for (let i = 0; i <= n + 1; i++) {
    const x = -half + i / 2;
    const y0 = Math.max(0, P.fn(x)) * Math.min(1, Math.max(0, (half - Math.abs(x)) / 9));
    base0[i] = y0;
    const nf = Math.min(1, y0 / 6);
    hgt[i] = Math.max(0, y0 + ((noise1(x * 0.55 + P.seed, P.seed) - 0.5) * 1.4 * P.rough + (hash(i * 1.37 + P.seed) - 0.5) * 0.9 * P.rough) * nf);
  }
  // 各列の「いちばん近い頂上」(沢はそこから放射状に流れ落ちる)
  const apex = new Int32Array(n + 2);
  for (let i = 0; i <= n; i++) {
    let j = i;
    for (let k = 0; k < 600; k++) {
      const a = base0[Math.max(0, j - 1)], b = base0[Math.min(n, j + 1)], c = base0[j];
      if (b > c && b >= a) j++; else if (a > c) j--; else break;
    }
    let l = j, r = j;
    while (l > 0 && base0[l - 1] >= base0[j] - 0.15) l--;
    while (r < n && base0[r + 1] >= base0[j] - 0.15) r++;
    apex[i] = Math.round((l + r) / 2);
  }
  const H = P.h;
  const gx = cx - half;
  const clampi = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

  for (let i = 0; i <= n; i++) {
    const x = -half + i / 2;
    const top = hgt[i];
    if (top < 0.5) continue;
    const slope = (base0[clampi(i + 6, 0, n)] - base0[clampi(i - 6, 0, n)]) / 6;      // 1 論理px あたりの傾き
    const ax = -half + apex[i] / 2, ah = base0[apex[i]];
    const sx = gx + i / 2;
    let runC = '', runY = 0;
    const total = Math.round((top + 3) * 2);
    for (let j = 0; j < total; j++) {
      const depth = j / 2;
      const yAlt = top - depth;
      const alt = yAlt / H;
      const dz = Math.max(0, (ah - yAlt) / H);
      const rad = (x - ax) / (0.09 + dz);                                  // 頂上から放射する筋の座標
      let gl = noise1(rad * 0.38 + P.seed * 1.7, P.seed) * 0.6 + noise1(rad * 0.95 + P.seed, 3) * 0.4;
      if (P.mesa) gl = noise1(alt * 38 + P.seed, P.seed) * 0.7 + noise1(x * 0.18 + alt * 4, 9) * 0.3;
      let L = (0.5 * slope + 0.85) / Math.sqrt(1 + slope * slope) * 0.95 - 0.12;       // 左上からの光 (面の法線と内積)
      L += (gl - 0.5) * 0.55 * Math.min(1, P.gully) + (alt - 0.4) * 0.12;
      if (depth < 1.0 && slope > 0.12) L += 0.3;                           // 稜線の受光縁
      if (yAlt < 5) L -= 0.1;
      const ti = clampi(Math.floor(L * 4), 0, 3);
      const tl = P.forest * (0.88 + 0.28 * noise1(rad * 0.3 + 40, P.seed)) + (hash2(Math.round(x * 2), j, P.seed) - 0.5) * 0.045;
      let isSnow = false;
      if (P.snow > 0 && !P.volcano) {
        const tong = P.tongue ?? 0.2;
        const ragged = noise1(rad * 0.5 + 70, P.seed) * tong + (hash2(Math.round(x * 2), j, P.seed + 5) - 0.5) * 0.025;
        if (alt > P.snow - ragged) isSnow = true;
      }
      let colr: string;
      if (P.scar && x > P.scar[0] && x < P.scar[1] && alt > 0.16 && depth > 0.6) {
        const e = (x - P.scar[0]) / (P.scar[1] - P.scar[0]);
        const upper = P.scar[2] * (1 - 0.3 * e) + (noise1(x * 0.7 + 3, 5) - 0.5) * 0.08;
        if (alt < upper && alt > 0.2 + 0.08 * e + (noise1(x * 0.6, 8) - 0.5) * 0.06) {
          colr = scarT[clampi(ti + (gl > 0.55 ? 1 : 0), 0, 3)];
          if (colr !== runC) { if (runC) px.rect(runC, sx, base - top + runY / 2, 0.5, (j - runY) / 2); runC = colr; runY = j; }
          continue;
        }
      }
      const speck = noise1(x * 1.15 + yAlt * 0.8, P.seed + 2) > 0.7 ? -1 : noise1(x * 0.9 - yAlt * 1.2 + 50, P.seed + 6) > 0.76 ? 1 : 0;
      if (P.mesa) {
        const cliffTop = 0.7;
        if (alt > cliffTop - 0.05) { const b = Math.floor(alt * 16 + noise1(x * 0.2, 4) * 2) % 3; colr = rockT[clampi(ti + (b === 0 ? -1 : b === 2 ? 1 : 0), 0, 3)]; }
        else if (alt > 0.5) colr = fT[clampi(ti + speck, 0, 3)];
        else colr = fT[clampi(ti - 1 + speck, 0, 3)];
      } else if (isSnow) colr = snowT[ti];
      else if (alt < tl) colr = fT[clampi(ti + speck, 0, 3)];
      else if (alt < tl + 0.06) colr = ti > 1 ? fT[clampi(ti - 1, 0, 3)] : rockT[ti];      // 森林限界のはいまつ帯
      else colr = rockT[ti];
      if (!isSnow && !P.mesa && P.rough > 1 && gl > 0.78 && alt > tl) colr = rockT[clampi(ti - 1, 0, 3)];
      if (colr !== runC) { if (runC) px.rect(runC, sx, base - top + runY / 2, 0.5, (j - runY) / 2); runC = colr; runY = j; }
    }
    if (runC) px.rect(runC, sx, base - top + runY / 2, 0.5, (total - runY) / 2);
  }

  // 山頂の雪庇・火口縁のきらめき (受光側)
  if (P.snow > 0 && night < 0.6) {
    for (let i = 2; i < n - 2; i += 1) {
      const dl = hgt[i - 2], dr = hgt[i + 2];
      if (dr - dl > 0.6 && hgt[i] / H > P.snow) px.rect(snowT[3], gx + i / 2, base - hgt[i], 0.5, 0.5);
    }
  }

  // 噴煙・湯けむり
  if (P.plume) {
    const pxX = P.plume.x;
    let pi = Math.round((pxX + half) * 2);
    pi = Math.max(0, Math.min(n, pi));
    const sy = base - hgt[pi] - 0.5;
    const steam = P.plume.kind === 'steam';
    const c = steam ? '#f6f8fa' : '#a79ca2';
    const cs = steam ? '#dfe6ee' : '#7a7078';
    for (let k = 0; k < 9; k++) {
      const t = k / 8;
      const x = cx + pxX + P.plume.lean * k * 3.2 + Math.sin(k * 1.3 + P.seed) * 1.2;
      const y = sy - k * (steam ? 2.4 : 3.1);
      const r = (steam ? 1.6 : 2.2) + t * (steam ? 3.2 : 5.6);
      g.globalAlpha = (steam ? 0.62 : 0.72) * (1 - t * 0.82);
      px.blob(c, x, y, r * 1.15, r * 0.82, { dark: -0.18, light: 0.12 });
      g.globalAlpha = (steam ? 0.35 : 0.5) * (1 - t * 0.8);
      px.ell(cs, x + r * 0.35, y + r * 0.25, r * 0.7, r * 0.45);
    }
    g.globalAlpha = 1;
  }
}

export const MOUNTAIN_BOX = (spec: LandmarkSpec, pref?: number) => { const p = mountainProfile(spec, pref); return { w: p.w, h: p.h + 6 }; };
export { sh };
