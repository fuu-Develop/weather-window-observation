/**
 * 高精細ドット絵の描画基盤。
 * 論理 1 ユニット = 内部 2 ドット (S=2)。ここでは「ハーフドット」を 1 マスとして
 * スキャンラインで塗る (アンチエイリアスなし → ドット絵のくっきり感を保つ)。
 * 座標はすべて「論理座標」。0.5 刻みで描ける。
 */
import { shade } from '../util';

export type Ctx = CanvasRenderingContext2D;
export type Col = (hex: string) => string;

const memo = new Map<string, string>();
export const sh = (h: string, t: number) => {
  const k = h + t;
  let v = memo.get(k);
  if (!v) { v = shade(h, t); memo.set(k, v); }
  return v;
};


export class Px {
  /** Q = 1 論理px あたりのマス数。2: ハーフドット (大きな景色), 1: 手前のスズメや桜と同じ 1px = 1ドット */
  constructor(public g: Ctx, public col: Col, public Q = 2) {}
  q(v: number) { return Math.round(v * this.Q) / this.Q; }

  rect(c: string, x: number, y: number, w = 0.5, h = 0.5) {
    const g = this.g;
    g.fillStyle = this.col(c);
    const x0 = this.q(x), y0 = this.q(y), m = 1 / this.Q;
    g.fillRect(x0, y0, Math.max(m, this.q(x + w) - x0), Math.max(m, this.q(y + h) - y0));
  }

  /** 横ひと筋 [xa, xb) を y 行に */
  private span(xa: number, xb: number, y: number) {
    const Q = this.Q;
    const a = Math.round(xa * Q) / Q, b = Math.round(xb * Q) / Q;
    if (b > a) this.g.fillRect(a, y, b - a, 1 / Q);
  }

  /** 楕円 (スキャンライン)。fill 色は set() 済みで呼ぶ */
  private ellSpans(cx: number, cy: number, rx: number, ry: number, fn: (xa: number, xb: number, y: number) => void) {
    const Q = this.Q;
    const y0 = Math.floor((cy - ry) * Q), y1 = Math.ceil((cy + ry) * Q);
    for (let iy = y0; iy < y1; iy++) {
      const y = (iy + 0.5) / Q;
      const k = 1 - ((y - cy) * (y - cy)) / (ry * ry);
      if (k <= 0) continue;
      const hw = rx * Math.sqrt(k);
      fn(cx - hw, cx + hw, iy / Q);
    }
  }

  ell(c: string, cx: number, cy: number, rx: number, ry = rx) {
    this.g.fillStyle = this.col(c);
    this.ellSpans(cx, cy, rx, ry, (a, b, y) => this.span(a, b, y));
  }

  /**
   * 立体感のある楕円: 影(暗) → 地色 → 光(明) → ハイライトの 4 階調。
   * light = 光の来る向き (-1..1, 左上が既定)。
   */
  blob(c: string, cx: number, cy: number, rx: number, ry = rx, o: { lx?: number; ly?: number; dark?: number; light?: number; spec?: boolean } = {}) {
    const lx = o.lx ?? -0.55, ly = o.ly ?? -0.7;
    const dk = o.dark ?? -0.3, lt = o.light ?? 0.2;
    this.ell(sh(c, dk), cx, cy, rx, ry);
    // 地色: 光側へ少しずらした楕円を重ねる
    this.clipEll(sh(c, dk * 0.45), cx, cy, rx, ry, cx + lx * rx * 0.14, cy + ly * ry * 0.14, rx * 0.97, ry * 0.97);
    this.clipEll(c, cx, cy, rx, ry, cx + lx * rx * 0.2, cy + ly * ry * 0.2, rx * 0.86, ry * 0.86);
    this.clipEll(sh(c, lt), cx, cy, rx, ry, cx + lx * rx * 0.34, cy + ly * ry * 0.34, rx * 0.58, ry * 0.58);
    if (o.spec) this.clipEll(sh(c, lt * 2), cx, cy, rx, ry, cx + lx * rx * 0.5, cy + ly * ry * 0.5, rx * 0.26, ry * 0.26);
  }

  /** 楕円 A (外側) と楕円 B の交差を c で塗る */
  private clipEll(c: string, ax: number, ay: number, arx: number, ary: number, bx: number, by: number, brx: number, bry: number) {
    this.g.fillStyle = this.col(c);
    const Q = this.Q;
    const y0 = Math.floor(Math.max(ay - ary, by - bry) * Q), y1 = Math.ceil(Math.min(ay + ary, by + bry) * Q);
    for (let iy = y0; iy < y1; iy++) {
      const y = (iy + 0.5) / Q;
      const ka = 1 - ((y - ay) * (y - ay)) / (ary * ary), kb = 1 - ((y - by) * (y - by)) / (bry * bry);
      if (ka <= 0 || kb <= 0) continue;
      const ha = arx * Math.sqrt(ka), hb = brx * Math.sqrt(kb);
      const xa = Math.max(ax - ha, bx - hb), xb = Math.min(ax + ha, bx + hb);
      this.span(xa, xb, iy / Q);
    }
  }

  /** 多角形 (偶奇塗り)。pts は [x,y] の配列 */
  poly(c: string, pts: [number, number][]) {
    this.g.fillStyle = this.col(c);
    this.polySpans(pts, (a, b, y) => this.span(a, b, y));
  }

  private polySpans(pts: [number, number][], fn: (xa: number, xb: number, y: number) => void) {
    let miny = Infinity, maxy = -Infinity;
    for (const p of pts) { miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); }
    const Q = this.Q;
    const y0 = Math.floor(miny * Q), y1 = Math.ceil(maxy * Q);
    const n = pts.length;
    const xs: number[] = [];
    for (let iy = y0; iy < y1; iy++) {
      const y = (iy + 0.5) / Q;
      xs.length = 0;
      for (let i = 0; i < n; i++) {
        const [x1, ya] = pts[i], [x2, yb] = pts[(i + 1) % n];
        if ((ya <= y && yb > y) || (yb <= y && ya > y)) xs.push(x1 + ((y - ya) / (yb - ya)) * (x2 - x1));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) fn(xs[k], xs[k + 1], iy / Q);
    }
  }

  /** 多角形を 上→下 (or 左→右) のグラデーションを 3〜4 段に量子化して塗る */
  polyGrad(cs: string[], pts: [number, number][], axis: 'y' | 'x' = 'y') {
    let lo = Infinity, hi = -Infinity;
    for (const p of pts) { const v = axis === 'y' ? p[1] : p[0]; lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const n = cs.length;
    if (axis === 'y') {
      this.polySpansTone(pts, cs, lo, hi, true);
    } else {
      this.polySpansTone(pts, cs, lo, hi, false);
    }
    void n;
  }
  private polySpansTone(pts: [number, number][], cs: string[], lo: number, hi: number, vertical: boolean) {
    const n = cs.length;
    const tone = (v: number) => Math.min(n - 1, Math.max(0, Math.floor(((v - lo) / Math.max(0.001, hi - lo)) * n)));
    if (vertical) {
      let last = -1;
      this.polySpans(pts, (a, b, y) => {
        const t = tone(y);
        if (t !== last) { this.g.fillStyle = this.col(cs[t]); last = t; }
        this.span(a, b, y);
      });
    } else {
      this.polySpans(pts, (a, b, y) => {
        // 横方向は区間を段で分割
        for (let t = 0; t < n; t++) {
          const xa = Math.max(a, lo + ((hi - lo) * t) / n), xb = Math.min(b, lo + ((hi - lo) * (t + 1)) / n + (t === n - 1 ? 9 : 0));
          const xa2 = t === 0 ? a : xa;
          if (xb > xa2) { this.g.fillStyle = this.col(cs[t]); this.span(xa2, xb, y); }
        }
      });
    }
  }

  /** 太さのある直線 (ハーフドット単位) */
  line(c: string, x0: number, y0: number, x1: number, y1: number, w = 0.5) {
    this.g.fillStyle = this.col(c);
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * this.Q;
    const steps = Math.max(1, Math.ceil(n)), ww = Math.max(w, 1 / this.Q);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      this.g.fillRect(this.q(x0 + (x1 - x0) * t - ww / 2), this.q(y0 + (y1 - y0) * t - ww / 2), ww, ww);
    }
  }

  /** 細い曲線 (2次ベジェ) */
  curve(c: string, x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, w = 0.5, w1 = w) {
    this.g.fillStyle = this.col(c);
    const len = Math.hypot(cx - x0, cy - y0) + Math.hypot(x1 - cx, y1 - cy);
    const steps = Math.max(2, Math.ceil(len * this.Q * 1.4));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, u = 1 - t;
      const x = u * u * x0 + 2 * u * t * cx + t * t * x1, y = u * u * y0 + 2 * u * t * cy + t * t * y1;
      const ww = Math.max(1 / this.Q, w + (w1 - w) * t);
      this.g.fillRect(this.q(x - ww / 2), this.q(y - ww / 2), ww, ww);
    }
  }
}

/** 太さが両端で違う線 (四角形で塗る) */
export function thickLine(px: Px, c: string, x0: number, y0: number, x1: number, y1: number, w0: number, w1 = w0) {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L, ny = dx / L;
  px.poly(c, [
    [x0 + nx * w0 / 2, y0 + ny * w0 / 2], [x1 + nx * w1 / 2, y1 + ny * w1 / 2],
    [x1 - nx * w1 / 2, y1 - ny * w1 / 2], [x0 - nx * w0 / 2, y0 - ny * w0 / 2],
  ]);
}
