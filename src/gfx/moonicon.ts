/** 月齢に合わせた小さな月アイコン (HUD・時間ごとの予報用)。phase: 0=新月 … 0.5=満月 */
export function moonIcon(phase: number, scale = 2, size = 12): HTMLCanvasElement {
  const dpr = window.devicePixelRatio || 1;
  const px = Math.round(size * scale * dpr);   // 端末の画素に合わせた密度で描く
  const cv = document.createElement('canvas');
  cv.width = cv.height = px;
  cv.style.width = cv.style.height = `${px / dpr}px`;
  const g = cv.getContext('2d')!;
  const R = px * 0.4;
  const waxing = phase < 0.5;
  const p = waxing ? phase : 1 - phase;
  const k = Math.cos(p * Math.PI * 2);
  g.translate(px / 2, px / 2);
  // うっすらしたグロー
  const gl = g.createRadialGradient(0, 0, R * 0.8, 0, 0, px / 2);
  gl.addColorStop(0, 'rgba(190,212,255,0.28)'); gl.addColorStop(1, 'rgba(190,212,255,0)');
  g.fillStyle = gl; g.fillRect(-px / 2, -px / 2, px, px);
  g.fillStyle = '#34406a';
  g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.fill();
  if ((1 - k) / 2 > 0.015) {
    if (!waxing) g.scale(-1, 1);
    const path = () => {
      g.beginPath();
      g.arc(0, 0, R, -Math.PI / 2, Math.PI / 2, false);
      g.ellipse(0, 0, Math.max(0.001, Math.abs(k) * R), R, 0, Math.PI / 2, -Math.PI / 2, k > 0);
      g.closePath();
    };
    path(); g.fillStyle = '#f6f0d2'; g.fill();
    g.save(); path(); g.clip();
    g.fillStyle = 'rgba(150,140,110,0.4)';
    for (const [x, y, r] of [[-0.28, -0.35, 0.16], [0.3, 0.12, 0.18], [-0.4, 0.4, 0.1]] as [number, number, number][]) { g.beginPath(); g.arc(x * R, y * R, r * R, 0, Math.PI * 2); g.fill(); }
    g.restore();
  }
  return cv;
}
