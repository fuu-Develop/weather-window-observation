/**
 * 1 ドット = 論理 1px の描画基盤 (手前のスズメ・桜の木・窓辺の鉢と同じ粒度)。
 *   1x の小さなキャンバスに整数座標で描く → (任意) 輪郭 → Scale2x (EPX) → 2x の S 密度キャンバス
 * 拡大・縮小は一切しない。論理サイズ w×h のものは (w*S)×(h*S) のキャンバスになり、
 * 論理座標にそのまま (整数倍で) 貼れる。
 */
import { Px, Col, sh } from './px';
import { scale2x } from './hires';

export type Ctx = CanvasRenderingContext2D;

/** 暗い輪郭色: 隣の体の色を暗くしたもの (真っ黒にしない) */
export function darkOf(r: number, g: number, b: number): [number, number, number] {
  const l = 0.3 * r + 0.59 * g + 0.11 * b;
  const k = l > 200 ? 0.5 : l > 120 ? 0.42 : 0.36;
  return [Math.round(r * k * 0.95 + 8), Math.round(g * k * 0.92 + 8), Math.round(b * k + 12)];
}

/** 不透明ドットの外周 1px に、隣の色の暗色で輪郭をつける */
export function outlinePass(cv: HTMLCanvasElement, opt: { skipBottom?: boolean } = {}) {
  const w = cv.width, h = cv.height;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  const im = g.getImageData(0, 0, w, h), d = im.data;
  const src = new Uint8ClampedArray(d);
  const A = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : src[(y * w + x) * 4 + 3]);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (src[i + 3] >= 128) continue;
      let r = 0, gg = 0, b = 0, n = 0;
      const nb: [number, number][] = [[x, y - 1], [x - 1, y], [x + 1, y], [x, y + 1]];
      for (let k = 0; k < 4; k++) {
        const [nx, ny] = nb[k];
        if (A(nx, ny) < 128) continue;
        if (opt.skipBottom && k === 0 && false) continue;
        const j = (ny * w + nx) * 4;
        r += src[j]; gg += src[j + 1]; b += src[j + 2]; n++;
      }
      if (!n) continue;
      const [dr, dg, db] = darkOf(r / n, gg / n, b / n);
      d[i] = dr; d[i + 1] = dg; d[i + 2] = db; d[i + 3] = 255;
    }
  }
  g.putImageData(im, 0, 0);
}

export interface DotJob {
  /** 1x 論理サイズ */
  w: number; h: number;
  /** 接地点(原点)の位置 */
  ax: number; ay: number;
  /** 描く関数。px は Q=1 の Px。mid() を呼ぶとそこまでの形に輪郭がつく */
  fn: (px: Px, mid: () => void) => void;
  /** 輪郭を最後に自動でつける (mid() を呼ばなかった場合) */
  outline?: boolean;
  flip?: boolean;
}

/** 1x に描いて Scale2x した 2x キャンバスを返す。flip なら左右反転して描く */
export function dotBake(job: DotJob, col: Col): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = job.w; cv.height = job.h;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingEnabled = false;
  g.translate(job.flip ? job.w - job.ax : job.ax, job.ay);
  if (job.flip) g.scale(-1, 1);
  const px = new Px(g, col, 1);
  let done = false;
  const mid = () => { outlinePass(cv); done = true; };
  // mid() 後の描画も反転の影響を受けるよう、変換はそのまま
  job.fn(px, mid);
  if (job.outline !== false && !done) outlinePass(cv);
  return scale2x(cv);
}

/* ───────── 1 ドット単位の立体塗り ───────── */

export type Mask = (x: number, y: number) => boolean;

/** 楕円を 1 ドットずつ、光 (左上手前) に応じて 4 階調で塗る。mask があればその内側だけ */
export function shaded(px: Px, c: string, cx: number, cy: number, rx: number, ry = rx, o: { mask?: Mask; hi?: boolean; dark?: number; lx?: number; ly?: number } = {}) {
  const g = px.g;
  const lx = o.lx ?? -0.5, ly = o.ly ?? -0.66, lz = 0.56;
  const cD = sh(c, o.dark ?? -0.3), cM = sh(c, -0.12), cL = sh(c, 0.16), cH = sh(c, 0.3);
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / (rx + 0.2), dy = (y + 0.5 - cy) / (ry + 0.2);
      const r2 = dx * dx + dy * dy;
      if (r2 > 1) continue;
      if (o.mask && !o.mask(x, y)) continue;
      const nz = Math.sqrt(1 - r2);
      const I = dx * lx + dy * ly + nz * lz;
      const t = I < 0.02 ? cD : I < 0.34 ? cM : I < 0.68 ? c : o.hi && I > 0.9 ? cH : cL;
      g.fillStyle = px.col(t);
      g.fillRect(x, y, 1, 1);
    }
  }
}

export const inEll = (cx: number, cy: number, rx: number, ry = rx): Mask => (x, y) => {
  const dx = (x + 0.5 - cx) / (rx + 0.2), dy = (y + 0.5 - cy) / (ry + 0.2);
  return dx * dx + dy * dy <= 1;
};

/** 1 ドット */
export const dot = (px: Px, c: string, x: number, y: number, w = 1, h = 1) => {
  px.g.fillStyle = px.col(c);
  px.g.fillRect(Math.round(x), Math.round(y), w, h);
};

/** 整数ドットの線 (ブレゼンハム風) */
export function dline(px: Px, c: string, x0: number, y0: number, x1: number, y1: number, w = 1) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  px.g.fillStyle = px.col(c);
  for (let i = 0; i <= n; i++) {
    const t = n ? i / n : 0;
    px.g.fillRect(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), w, w);
  }
}

/** 多角形を整数ドットで塗る (偶奇) */
export function dpoly(px: Px, c: string, pts: [number, number][]) { px.poly(c, pts); }
