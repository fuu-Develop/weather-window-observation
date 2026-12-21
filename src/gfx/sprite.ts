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
  /** true なら 1ドット単位で描く (図鑑アイコンなど DOM 用) */
  flat?: boolean;
}

/**
 * Scale2x (EPX) を文字グリッドに適用して 2 倍密度の行にする。
 * 輪郭の斜めの階段・角張りが 1/2 ドット単位でなめらかになる (色は増えない)。
 */
const hiCache = new WeakMap<Sprite, string[]>();
function hiRows(s: Sprite): string[] {
  let hr = hiCache.get(s);
  if (hr) return hr;
  const w = s.w, h = s.h;
  const at = (x: number, y: number, p: string) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return p;
    const ch = s.rows[y][x];
    return ch === undefined || ch === ' ' ? '.' : ch;
  };
  hr = [];
  for (let y = 0; y < h; y++) {
    let r0 = '', r1 = '';
    for (let x = 0; x < w; x++) {
      const p = at(x, y, '.');
      const a = at(x, y - 1, p), b = at(x + 1, y, p), c = at(x - 1, y, p), d = at(x, y + 1, p);
      let e0 = p, e1 = p, e2 = p, e3 = p;
      if (c !== b && a !== d) {
        if (a === c) e0 = a;
        if (a === b) e1 = b;
        if (d === c) e2 = c;
        if (d === b) e3 = d;
      }
      r0 += e0 + e1; r1 += e2 + e3;
    }
    hr.push(r0, r1);
  }
  hiCache.set(s, hr);
  return hr;
}

/** 文字列スプライトをランレングスで描く。x,y は左上 (整数化される) */
export function drawSprite(g: Ctx, s: Sprite, x: number, y: number, o: DrawOpts = {}) {
  const q = o.flat ? 1 : 0.5;
  const rows = o.flat ? s.rows : hiRows(s);
  x = o.flat ? Math.round(x) : Math.round(x * 2) / 2;
  y = o.flat ? Math.round(y) : Math.round(y * 2) / 2;
  const prev = g.globalAlpha;
  if (o.alpha !== undefined) g.globalAlpha = prev * o.alpha;
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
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
        g.fillRect(x + c * q, y + r * q, (e - c) * q, q);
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
  drawSprite(g, s, pad, pad, { mono: silhouette, flat: true });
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
