/** 「いまの窓」をポラロイド風の1枚画像にして保存・共有する */
/** スマホ・タブレットか: UA のモバイル判定、または主な入力が指 (pointer: coarse) でホバー不可のタッチ端末 */
function isMobileDevice(): boolean {
  try { return detectMobile(); } catch { return false; }
}
function detectMobile(): boolean {
  const ua = navigator.userAgent || '';
  if (/Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(ua)) return true;
  // iPadOS は Macintosh を名乗るので、タッチ点数で見分ける
  if (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1) return true;
  const mq = (q: string) => typeof matchMedia === 'function' && matchMedia(q).matches;
  return mq('(pointer: coarse)') && mq('(hover: none)');
}

export interface SnapInfo {
  date: Date;
  place: string;
  weather: string;   // 例: 晴れ 1.6℃
}

const pad = (n: number) => String(n).padStart(2, '0');
const FONT = "'DotGothic16', 'Hiragino Kaku Gothic ProN', 'Yu Gothic', 'Meiryo', sans-serif";

export async function makePolaroid(src: HTMLCanvasElement, info: SnapInfo): Promise<Blob> {
  try { await document.fonts.load(`28px DotGothic16`, info.place + info.weather + 'ここだけの窓0123456789/:'); } catch { /* フォントが無くても続行 */ }
  const P = 40, TOP = 40, BOT = 150;
  const W = src.width + P * 2, H = TOP + src.height + BOT;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!;
  // 紙 (ほんのり温かい白 + かすかなムラ)
  const paper = g.createLinearGradient(0, 0, W, H);
  paper.addColorStop(0, '#fbf8f0'); paper.addColorStop(1, '#f1ece0');
  g.fillStyle = paper; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(120,100,70,0.025)';
  for (let i = 0; i < 900; i++) g.fillRect(Math.random() * W, Math.random() * H, 2, 2);
  // 写真のまわりのへこみ
  g.fillStyle = 'rgba(60,45,30,0.16)'; g.fillRect(P - 3, TOP - 3, src.width + 6, src.height + 6);
  g.imageSmoothingEnabled = false;
  g.drawImage(src, P, TOP);
  // 写真の端のごく薄い陰
  const vg = g.createLinearGradient(0, TOP, 0, TOP + 14);
  vg.addColorStop(0, 'rgba(0,0,0,0.12)'); vg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = vg; g.fillRect(P, TOP, src.width, 14);
  // スタンプ文字
  const d = info.date;
  const stamp = `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const y0 = TOP + src.height;
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#4a3a2c'; g.font = `34px ${FONT}`; g.textAlign = 'left';
  g.fillText(stamp, P + 6, y0 + 62);
  g.fillStyle = '#6b5a48'; g.font = `28px ${FONT}`;
  g.fillText(info.place, P + 6, y0 + 108);
  g.textAlign = 'right';
  g.fillStyle = '#4a3a2c'; g.font = `30px ${FONT}`;
  g.fillText(info.weather, W - P - 6, y0 + 62);
  g.fillStyle = '#9a8a74'; g.font = `24px ${FONT}`;
  g.fillText('ここだけの窓', W - P - 6, y0 + 108);
  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('toBlob failed'))), 'image/png'));
}

/** 画像のプレビューを出す。ファイル共有に対応した端末(スマホ)は「写真に保存 / 共有」、それ以外(PC)は「画像を保存」(PNGダウンロード) */
export function showSnapshot(blob: Blob, info: SnapInfo, onClose: () => void) {
  const d = info.date;
  const name = `kokodake-no-mado_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.png`;
  const url = URL.createObjectURL(blob);
  const file = new File([blob], name, { type: 'image/png' });
  // 共有シートを使うのはモバイル端末 (スマホ・タブレット) だけ。PC は canShare が true でも直接ダウンロードする
  const canShare = isMobileDevice() && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
  const wrap = document.createElement('div');
  wrap.className = 'snap-modal';
  wrap.innerHTML = `
    <div class="snap-card" role="dialog" aria-modal="true" aria-label="いまの窓の画像">
      <img class="snap-img" alt="いまの窓のポラロイド写真" />
      <div class="snap-actions">
        ${canShare ? '<button class="txt-btn snap-share">写真に保存 / 共有</button>' : '<button class="txt-btn snap-save">画像を保存</button>'}
        <button class="txt-btn snap-close">閉じる</button>
      </div>
    </div>`;
  (wrap.querySelector('.snap-img') as HTMLImageElement).src = url;
  const close = () => { wrap.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); /* 保存の途中で閉じても失敗しないよう少し待つ */ document.removeEventListener('keydown', onKey); onClose(); };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
  wrap.querySelector('.snap-close')!.addEventListener('click', close);
  wrap.querySelector('.snap-save')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget as HTMLButtonElement;
    const done = () => { const t = btn.textContent; btn.textContent = '保存しました ✓'; setTimeout(() => { btn.textContent = t; }, 2200); };
    // PC: 対応ブラウザ (Edge / Chrome) では「名前を付けて保存」ダイアログを出す。使えなければ通常のダウンロード
    const picker = (window as unknown as { showSaveFilePicker?: (o: unknown) => Promise<{ createWritable(): Promise<{ write(b: Blob): Promise<void>; close(): Promise<void> }> }> }).showSaveFilePicker;
    if (picker) {
      try {
        const h = await picker({ suggestedName: name, types: [{ description: 'PNG 画像', accept: { 'image/png': ['.png'] } }] });
        const w = await h.createWritable(); await w.write(blob); await w.close(); done(); return;
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') return;   // ダイアログをキャンセル
      }
    }
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); done();
  });
  wrap.querySelector('.snap-share')?.addEventListener('click', async () => {
    try { await navigator.share({ files: [file], title: 'ここだけの窓', text: `${info.place} ${info.weather} — ここだけの窓` }); } catch { /* キャンセル */ }
  });
  document.body.appendChild(wrap);
}
