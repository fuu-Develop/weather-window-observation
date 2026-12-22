/**
 * ドット絵を好きな大きさへ、できるだけくっきり拡大・縮小する。
 * - ちょうど整数倍: そのまま並べる
 * - 半端な拡大: いったん整数倍に並べてから仕上げの大きさへ補間する (にじむのはドットの境目 1px ほどだけ)
 * - 縮小: 半分ずつ、ならしながら縮める (間引くと細い線が消えるため)
 */
const canvasOf = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/** 下ごしらえの整数倍率。大きいほどくっきりするが重いので、3 倍を超えたら切り捨てで十分 */
const preScale = (r: number) => (r <= 3 ? Math.ceil(r) : Math.floor(r));

export function createBlitter() {
  let mid: HTMLCanvasElement | null = null;   // 毎フレーム使うので使い回す
  return (g: CanvasRenderingContext2D, src: HTMLCanvasElement, W: number, H: number) => {
    const r = W / src.width;
    let from = src;
    const exact = Number.isInteger(r) && H === src.height * r;
    if (!exact && r > 1) {
      const k = preScale(r), mw = src.width * k, mh = src.height * k;
      if (!mid || mid.width !== mw || mid.height !== mh) mid = canvasOf(mw, mh);
      const m = mid.getContext('2d')!;
      m.imageSmoothingEnabled = false;
      m.globalCompositeOperation = 'copy';   // 透明部分も含めて置き換える
      m.drawImage(src, 0, 0, mw, mh);
      from = mid;
    } else {
      while (from.width > W * 2 && from.height > H * 2) {
        const half = canvasOf(Math.ceil(from.width / 2), Math.ceil(from.height / 2));
        const h = half.getContext('2d')!;
        h.imageSmoothingEnabled = true;
        h.drawImage(from, 0, 0, half.width, half.height);
        from = half;
      }
    }
    g.imageSmoothingEnabled = !exact;
    g.imageSmoothingQuality = 'high';
    g.drawImage(from, 0, 0, W, H);
  };
}

/** 画面上で cssW × cssH px に見える canvas を、端末の画素ぴったりの密度で作る (図鑑・アイコン用) */
export function crispCanvas(src: HTMLCanvasElement, cssW: number, cssH: number): HTMLCanvasElement {
  const dpr = window.devicePixelRatio || 1;
  const cv = canvasOf(Math.max(1, Math.round(cssW * dpr)), Math.max(1, Math.round(cssH * dpr)));
  createBlitter()(cv.getContext('2d')!, src, cv.width, cv.height);
  cv.style.width = `${cv.width / dpr}px`; cv.style.height = `${cv.height / dpr}px`;
  return cv;
}
