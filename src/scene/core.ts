import { RGB, clamp, hex, lerp, mixRGB, smooth } from '../util';
import { World } from '../types';
import { Tinter } from '../gfx/tint';
import { Ctx } from '../gfx/sprite';
import type { Prefecture } from '../data/prefectureData';

export { S } from '../gfx/hires';
export const BW = 384;
export const BH = 240;

/** ガラス領域 (窓枠の内側) */
export const GL = { x0: 12, y0: 12, x1: 372, y1: 190 };
/** 方立・無双 */
export const MX0 = 188, MX1 = 196, MY0 = 84, MY1 = 90;
export const PANES = [
  { x0: 12, y0: 12, x1: 188, y1: 84 },
  { x0: 196, y0: 12, x1: 372, y1: 84 },
  { x0: 12, y0: 90, x1: 188, y1: 190 },
  { x0: 196, y0: 90, x1: 372, y1: 190 },
];
export const HORIZON = 140;

/** なめらかに追従する見た目用パラメータ */
export interface Vis {
  cloud: number; gray: number; dark: number;
  rain: number; snow: number; fog: number; thunder: number;
  wind: number; snowCover: number; snowDepth: number; snowAge: number; frost: number; frostLevel: number;
  humid: number;
}
export function newVis(): Vis {
  return { cloud: 0, gray: 0, dark: 0, rain: 0, snow: 0, fog: 0, thunder: 0, wind: 0, snowCover: 0, snowDepth: 0, snowAge: 0, frost: 0, frostLevel: 1, humid: 0 };
}
const ease = (cur: number, target: number, up: number, down: number, dt: number) =>
  cur + (target - cur) * (1 - Math.exp(-(target > cur ? up : down) * dt));

export function updateVis(v: Vis, w: World, dt: number, snap = false) {
  const k = snap ? 1000 : 1;
  const grayT = { clear: w.cloud * 0.25, cloudy: 0.6, rain: 0.72, snow: 0.62, thunder: 0.88, fog: 0.78 }[w.kind];
  const darkT = { clear: 0, cloudy: 0.05, rain: 0.16, snow: 0.04, thunder: 0.38, fog: 0 }[w.kind];
  v.cloud = ease(v.cloud, w.cloud, 0.6 * k, 0.6 * k, dt);
  v.gray = ease(v.gray, grayT, 0.8 * k, 0.8 * k, dt);
  v.dark = ease(v.dark, darkT, 0.8 * k, 0.8 * k, dt);
  v.rain = ease(v.rain, w.kind === 'rain' || w.kind === 'thunder' ? w.intensity : 0, 0.7 * k, 0.5 * k, dt);
  v.snow = ease(v.snow, w.kind === 'snow' ? w.intensity : 0, 0.7 * k, 0.5 * k, dt);
  v.fog = ease(v.fog, w.kind === 'fog' ? w.intensity : 0, 0.5 * k, 0.4 * k, dt);
  v.thunder = ease(v.thunder, w.kind === 'thunder' ? 1 : 0, 1 * k, 0.5 * k, dt);
  v.wind = ease(v.wind, w.wind, 0.8 * k, 0.8 * k, dt);
  v.humid = ease(v.humid, w.humidity / 100, 0.5 * k, 0.5 * k, dt);
  const winterish = w.month === 12 || w.month <= 2;
  const coverT = w.kind === 'snow' ? 1 : winterish && w.temp <= 0 ? 0.55 : 0;
  v.snowCover = ease(v.snowCover, coverT, 0.25 * k, 0.3 * k, dt);
  // 積雪の厚み 0..1: 降り始めは薄く、降り続くほど (降雪の強さ・継続時間・見続けた時間で) 厚くなる。
  //   ~0.35 未満=うっすら / ~0.7 未満=ふつう / それ以上=たっぷり
  const snowing = w.kind === 'snow';
  v.snowAge = snowing ? v.snowAge + dt : Math.max(0, v.snowAge - dt * 2);
  const depthT = snowing
    ? clamp(0.16 + w.snowHours * 0.1 + w.intensity * 0.3 + Math.min(0.12, v.snowAge / 900), 0.12, 1)
    : coverT > 0 ? 0.3 : 0;
  v.snowDepth = ease(v.snowDepth, depthT, 0.07 * k, 0.04 * k, dt);
  v.frost = ease(v.frost, w.temp <= 3 ? 1 : 0, 0.5 * k, 0.5 * k, dt);
  if (w.temp <= 3) v.frostLevel = w.temp > 0 ? 1 : w.temp > -4 ? 2 : 3;
}

/* ───────── 空の状態 ───────── */
export interface SkyState {
  elev: number;       // -1..1
  dawn: boolean;
  sunU: number | null;   // 昼間の進行 0..1
  moonU: number | null;  // 夜間の進行 0..1
  daylight: number;   // 0..1
  night: number;      // 0..1 夜の深さ
  amb: RGB;           // 屋外の環境光
  ambIn: RGB;         // 室内の環境光
  top: RGB; mid: RGB; hor: RGB;
  key: string;
}

type Stop<T> = [number, T];
const SKY_DAWN: Stop<[string, string, string]>[] = [
  [-1.0, ['#0a0f2c', '#141c47', '#232b5c']],
  [-0.30, ['#0a0f2c', '#141c47', '#232b5c']],
  [-0.14, ['#1f2557', '#4b3d78', '#b3677e']],
  [-0.04, ['#3a4a8a', '#a0608a', '#f09a7c']],
  [0.04, ['#5a78b8', '#e8a08c', '#ffcf9a']],
  [0.15, ['#6a9ad8', '#b0cfe6', '#ffe3b8']],
  [0.40, ['#5aa0e0', '#96cdf0', '#e0f0ff']],
  [1.0, ['#4a98e0', '#86c6f2', '#d4eeff']],
];
const SKY_DUSK: Stop<[string, string, string]>[] = [
  [-1.0, ['#0a0f2c', '#141c47', '#232b5c']],
  [-0.30, ['#0a0f2c', '#141c47', '#232b5c']],
  [-0.14, ['#241f55', '#5a3a72', '#b2506a']],
  [-0.04, ['#42407f', '#b05a80', '#ff7a5c']],
  [0.04, ['#5560a8', '#e8856e', '#ffb468']],
  [0.15, ['#5f8ccc', '#d9b4a0', '#ffd9a0']],
  [0.40, ['#5aa0e0', '#96cdf0', '#e0f0ff']],
  [1.0, ['#4a98e0', '#86c6f2', '#d4eeff']],
];
const AMB_DAWN: Stop<RGB>[] = [
  [-1, [0.28, 0.33, 0.55]], [-0.30, [0.28, 0.33, 0.55]], [-0.12, [0.45, 0.45, 0.68]],
  [-0.02, [0.85, 0.72, 0.75]], [0.08, [1.0, 0.88, 0.82]], [0.3, [1, 0.97, 0.93]], [0.6, [1, 1, 1]], [1, [1, 1, 1]],
];
const AMB_DUSK: Stop<RGB>[] = [
  [-1, [0.28, 0.33, 0.55]], [-0.30, [0.28, 0.33, 0.55]], [-0.12, [0.5, 0.42, 0.65]],
  [-0.02, [0.95, 0.65, 0.6]], [0.08, [1.0, 0.78, 0.65]], [0.3, [1, 0.93, 0.86]], [0.6, [1, 1, 1]], [1, [1, 1, 1]],
];

function sample<T>(stops: Stop<T>[], x: number, conv: (v: T) => RGB[]): RGB[] {
  let i = 0;
  while (i < stops.length - 2 && x > stops[i + 1][0]) i++;
  const [x0, a] = stops[i];
  const [x1, b] = stops[i + 1];
  const t = clamp((x - x0) / (x1 - x0), 0, 1);
  const ca = conv(a), cb = conv(b);
  return ca.map((c, k) => mixRGB(c, cb[k], t));
}

export function computeSky(w: World, vis: Vis): SkyState {
  const m = ((w.minutes % 1440) + 1440) % 1440;
  const sr = w.sunrise, ss = w.sunset;
  let elev: number, dawn: boolean, sunU: number | null = null, moonU: number | null = null;
  if (m >= sr && m <= ss) {
    const u = (m - sr) / Math.max(1, ss - sr);
    elev = Math.sin(Math.PI * u); dawn = u < 0.5; sunU = u;
    // 昼でも月が見える (薄く) ように夜の進行も計算
    moonU = null;
  } else {
    const nightLen = 1440 - (ss - sr);
    const mm = m > ss ? m - ss : m + 1440 - ss;
    const u = mm / Math.max(1, nightLen);
    elev = -Math.sin(Math.PI * u); dawn = u > 0.5; moonU = u;
  }
  const stops = dawn ? SKY_DAWN : SKY_DUSK;
  const toRGB = (v: [string, string, string]) => v.map((h) => hex(h)) as RGB[];
  let [top, mid, hor] = sample(stops, elev, toRGB);
  let amb = sample(dawn ? AMB_DAWN : AMB_DUSK, elev, (v) => [v])[0];

  const daylight = smooth(-0.15, 0.3, elev);
  const night = 1 - smooth(-0.32, -0.04, elev);
  // 天気による灰色化
  const gray = vis.gray;
  if (gray > 0.001) {
    const nightGray: RGB[] = [[22, 26, 44], [30, 36, 56], [44, 50, 70]];
    const dayGray: RGB[] = [[132, 146, 162], [160, 172, 184], [196, 204, 212]];
    const tw = 1 - Math.abs(elev) * 0 ; // 将来の調整用
    const gs = nightGray.map((c, i) => mixRGB(c, dayGray[i], daylight));
    const keep = 1 - 0.3 * (1 - Math.abs(clamp(elev * 5, -1, 1))) * tw; // 朝夕は元の色を少し残す
    top = mixRGB(top, gs[0], gray * 0.95 * keep);
    mid = mixRGB(mid, gs[1], gray * 0.9 * keep);
    hor = mixRGB(hor, gs[2], gray * 0.8 * keep);
  }
  const dk = 1 - vis.dark * daylight;
  top = top.map((v) => v * dk) as RGB;
  mid = mid.map((v) => v * dk) as RGB;
  hor = hor.map((v) => v * dk) as RGB;
  // 環境光も曇天で少し落とす (彩度を下げつつ暗く)
  const gm = 1 - 0.16 * gray * daylight - vis.dark * 0.6 * daylight;
  const grayAmb: RGB = [gm, gm, gm * 1.02];
  amb = mixRGB(amb, [amb[0] * 0.5 + 0.5, amb[1] * 0.5 + 0.5, amb[2] * 0.5 + 0.5], gray * 0.4 * daylight).map((v, i) => v * grayAmb[i]) as RGB;

  // 室内: 夜は暖色のランプ光でうすく照らされる
  const lamp: RGB = [1.0, 0.78, 0.58];
  const inDay = mixRGB(amb, [1, 1, 1], 0.55);
  const ambIn = mixRGB(inDay, [lamp[0] * 0.78, lamp[1] * 0.74, lamp[2] * 0.78], night * 0.85);

  const key = `${Math.round(elev * 120)}|${Math.round(gray * 40)}|${Math.round(vis.dark * 30)}|${dawn ? 1 : 0}`;
  return { elev, dawn, sunU, moonU, daylight, night, amb, ambIn, top, mid, hor, key };
}

/** 1フレームの描画コンテキスト */
export interface FrameCtx {
  g: Ctx;
  t: number;
  dt: number;
  w: World;
  vis: Vis;
  sky: SkyState;
  ot: Tinter;   // 屋外の色
  it: Tinter;   // 室内の色
  now: Date;
  /** いま居る都道府県 (位置情報が無い・日本国外なら null) */
  pref: Prefecture | null;
}

export const seasonKey = (month: number) => month;
export { lerp };
