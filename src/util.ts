export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** 決定的な 0..1 の疑似乱数 */
export function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
/** 2D 整数ハッシュ (0..1)。格子状のパターンが出にくい */
export function hash2(x: number, y: number, s = 0): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** ゆるいノイズ (1D value noise) */
export function noise1(x: number, seed = 0): number {
  const i = Math.floor(x), f = x - i;
  const a = hash(i + seed * 17.3), b = hash(i + 1 + seed * 17.3);
  const u = f * f * (3 - 2 * f);
  return a + (b - a) * u;
}

export type RGB = [number, number, number];
const hexCache = new Map<string, RGB>();
export function hex(h: string): RGB {
  let c = hexCache.get(h);
  if (!c) {
    const s = h.replace('#', '');
    const f = s.length === 3 ? s.split('').map((x) => x + x).join('') : s;
    c = [parseInt(f.slice(0, 2), 16), parseInt(f.slice(2, 4), 16), parseInt(f.slice(4, 6), 16)];
    hexCache.set(h, c);
  }
  return c;
}
export const mixRGB = (a: RGB, b: RGB, t: number): RGB => [
  lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t),
];
export const rgbStr = (c: RGB, a = 1) =>
  a >= 1
    ? `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`
    : `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
export const mixHex = (a: string, b: string, t: number) => rgbStr(mixRGB(hex(a), hex(b), t));

export const pad2 = (n: number) => String(n).padStart(2, '0');
export function fmtMinutes(m: number): string {
  const mm = ((Math.round(m) % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(mm / 60))}:${pad2(mm % 60)}`;
}

/** 色を暗く(t<0)/明るく(t>0)する (hex を返す)。t は -1..1 */
export function shade(h: string, t: number): string {
  const c = mixRGB(hex(h), t < 0 ? [8, 14, 30] : [255, 244, 210], Math.abs(t));
  return '#' + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
}
