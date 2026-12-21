import { clamp, hex, RGB } from '../util';

/** 環境光 (乗算色) を掛けた色文字列を返すキャッシュ付きヘルパー */
export class Tinter {
  m: RGB = [1, 1, 1];
  key = '1,1,1';
  private cache = new Map<string, string>();
  set(m: RGB): boolean {
    const q = m.map((v) => Math.round(v * 40) / 40) as RGB;
    const k = q.join(',');
    if (k === this.key) return false;
    this.key = k;
    this.m = q;
    this.cache.clear();
    return true;
  }
  c(h: string): string {
    let s = this.cache.get(h);
    if (!s) {
      const [r, g, b] = hex(h);
      s = `rgb(${clamp(Math.round(r * this.m[0]), 0, 255)},${clamp(Math.round(g * this.m[1]), 0, 255)},${clamp(Math.round(b * this.m[2]), 0, 255)})`;
      this.cache.set(h, s);
    }
    return s;
  }
}
