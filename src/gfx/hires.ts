/** 内部解像度の倍率。論理座標 (384×240) のまま、描画先だけ S 倍の密度にする */
export const S = 2;

/** 論理サイズ w×h を S 倍の密度で持つキャンバス。g は論理座標で描ける (scale 済み) */
export function hiCanvas(w: number, h: number): { cv: HTMLCanvasElement; g: CanvasRenderingContext2D } {
  const cv = document.createElement('canvas');
  cv.width = Math.round(w * S); cv.height = Math.round(h * S);
  const g = cv.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  g.scale(S, S);
  return { cv, g };
}

/** hiCanvas を論理座標で貼る */
export function blit(g: CanvasRenderingContext2D, cv: HTMLCanvasElement, x = 0, y = 0) {
  g.drawImage(cv, x, y, cv.width / S, cv.height / S);
}

/**
 * Scale2x (EPX) : ドット絵の斜めの階段を滑らかにしつつ、色は増やさない。
 * 入力 1x → 出力 2x
 */
export function scale2x(src: HTMLCanvasElement, into?: HTMLCanvasElement): HTMLCanvasElement {
  const w = src.width, h = src.height;
  const sg = src.getContext('2d')!;
  const sd = sg.getImageData(0, 0, w, h).data;
  const out = into ?? document.createElement('canvas');
  out.width = w * 2; out.height = h * 2;
  const og = out.getContext('2d')!;
  const od = og.createImageData(w * 2, h * 2);
  const o32 = new Uint32Array(od.data.buffer);
  const s32 = new Uint32Array(sd.buffer.slice(0));
  const px = (x: number, y: number, p: number) => (x < 0 || y < 0 || x >= w || y >= h ? p : s32[y * w + x]);
  const W2 = w * 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = s32[y * w + x];
      const a = px(x, y - 1, p), b = px(x + 1, y, p), c = px(x - 1, y, p), d = px(x, y + 1, p);
      let e0 = p, e1 = p, e2 = p, e3 = p;
      if (c !== b && a !== d) {
        if (a === c) e0 = a;
        if (a === b) e1 = b;
        if (d === c) e2 = c;
        if (d === b) e3 = d;
      }
      const i = y * 2 * W2 + x * 2;
      o32[i] = e0; o32[i + 1] = e1; o32[i + W2] = e2; o32[i + W2 + 1] = e3;
    }
  }
  og.putImageData(od, 0, 0);
  return out;
}

/**
 * 毎フレーム形が変わるもの (ご当地の生き物・植物) 用: 1x の小さな作業キャンバスに描き、
 * Scale2x で滑らかにしてから g に貼る。fn には (x,y,w,h) の領域が論理座標のまま見えるコンテキストが渡る。
 */
let wk: HTMLCanvasElement | null = null;
let wkOut: HTMLCanvasElement | null = null;
export function drawSmooth(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fn: (tg: CanvasRenderingContext2D) => void) {
  const ix = Math.floor(x), iy = Math.floor(y), iw = Math.ceil(w) + 1, ih = Math.ceil(h) + 1;
  if (!wk) { wk = document.createElement('canvas'); wkOut = document.createElement('canvas'); }
  wk.width = iw; wk.height = ih;            // 幅・高さの再設定でクリアされる
  const tg = wk.getContext('2d', { willReadFrequently: true })!;
  tg.imageSmoothingEnabled = false;
  tg.translate(-ix, -iy);
  fn(tg);
  const big = scale2x(wk, wkOut!);
  g.drawImage(big, ix, iy, iw, ih);
}
