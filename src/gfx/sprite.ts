import { Tinter } from './tint';

export type Ctx = CanvasRenderingContext2D;

export interface Sprite {
  rows: string[];
  pal: Record<string, string>;
  w: number;
  h: number;
}

export function sprite(rows: string[], pal: Record<string, string>): Sprite {
  const w = Math.max(...rows.map((r) => r.length));
  return { rows, pal, w, h: rows.length };
}

export interface DrawOpts {
  flip?: boolean;
  tint?: Tinter | null;
  alpha?: number;
  /** 全ピクセルをこの色で塗る (シルエット/ハイライト用) */
  mono?: string;
}

/** 文字列スプライトをランレングスで描く。x,y は左上 (整数化される) */
export function drawSprite(g: Ctx, s: Sprite, x: number, y: number, o: DrawOpts = {}) {
  x = Math.round(x); y = Math.round(y);
  const prev = g.globalAlpha;
  if (o.alpha !== undefined) g.globalAlpha = prev * o.alpha;
  for (let r = 0; r < s.rows.length; r++) {
    const row = s.rows[r];
    const n = row.length;
    let c = 0;
    while (c < n) {
      const ch = o.flip ? row[n - 1 - c] : row[c];
      if (ch === '.' || ch === ' ') { c++; continue; }
      let e = c + 1;
      while (e < n && (o.flip ? row[n - 1 - e] : row[e]) === ch) e++;
      const col = s.pal[ch];
      if (col) {
        g.fillStyle = o.mono ?? (o.tint ? o.tint.c(col) : col);
        g.fillRect(x + c, y + r, e - c, 1);
      }
      c = e;
    }
  }
  g.globalAlpha = prev;
}

/** スプライトを DOM 用 canvas に (図鑑アイコン等)。silhouette でシルエット表示 */
export function spriteToCanvas(s: Sprite, scale: number, silhouette?: string, pad = 0): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = (s.w + pad * 2) * scale;
  cv.height = (s.h + pad * 2) * scale;
  const g = cv.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  g.scale(scale, scale);
  drawSprite(g, s, pad, pad, { mono: silhouette });
  return cv;
}

export interface Painter {
  set(x: number, y: number, c: string): void;
  get(x: number, y: number): string;
  ell(cx: number, cy: number, rx: number, ry: number, c: string): void;
  line(x0: number, y0: number, x1: number, y1: number, c: string): void;
}

/** コードで形を描いて文字スプライトにする (輪郭 'o' を自動付与) */
export function build(w: number, h: number, pal: Record<string, string>, fn: (p: Painter) => void, outline = true): Sprite {
  const grid: string[][] = Array.from({ length: h }, () => Array(w).fill('.'));
  const set = (x: number, y: number, c: string) => {
    x = Math.round(x); y = Math.round(y);
    if (x >= 0 && y >= 0 && x < w && y < h) grid[y][x] = c;
  };
  const get = (x: number, y: number) => (x >= 0 && y >= 0 && x < w && y < h ? grid[y][x] : '.');
  const ell = (cx: number, cy: number, rx: number, ry: number, c: string) => {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x - cx) / (rx + 0.35), dy = (y - cy) / (ry + 0.35);
        if (dx * dx + dy * dy <= 1) set(x, y, c);
      }
  };
  const line = (x0: number, y0: number, x1: number, y1: number, c: string) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= n; i++) {
      const t = n ? i / n : 0;
      set(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, c);
    }
  };
  fn({ set, get, ell, line });
  if (outline) {
    const mark: [number, number][] = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (grid[y][x] !== '.') continue;
      if (get(x - 1, y) !== '.' || get(x + 1, y) !== '.' || get(x, y - 1) !== '.' || get(x, y + 1) !== '.') mark.push([x, y]);
    }
    for (const [x, y] of mark) grid[y][x] = 'o';
  }
  return sprite(grid.map((r) => r.join('')), pal);
}
