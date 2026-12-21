/**
 * ご当地の生き物・植物を「シールのように浮かせない」ための光のなじませ。
 * 描き終えた絵 (S 倍密度, 論理座標で scale 済み) に source-atop で
 *   空気のかすみ / 雨のトーン / 朝夕の色っぽい縁光 / 夜の月あかり
 * を重ねる。絵の不透明な部分にだけ乗る。
 */
import { RGB } from '../util';
import { S } from './hires';

export interface Light {
  hor: RGB; night: number; elev: number; dawn: boolean; daylight: number;
  rain: number; fog: number; gray: number;
}

export function gradeLight(g: CanvasRenderingContext2D, w: number, h: number, L: Light) {
  g.save();
  g.setTransform(S, 0, 0, S, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  const rgb = (c: RGB | number[], a: number) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
  // 空気 (かすみ): 地平の色をほんのり
  const haze = 0.07 + L.fog * 0.34 + L.gray * 0.08;
  g.fillStyle = rgb(L.hor, Math.min(0.5, haze)); g.fillRect(0, 0, w, h);
  // 雨・曇り: 落ち着いた青灰色
  const dull = L.rain * 0.2 + L.gray * 0.1;
  if (dull > 0.01) { g.fillStyle = rgb([78, 92, 112], dull); g.fillRect(0, 0, w, h); }
  // 朝夕: 低い太陽の色っぽい縁光 (太陽側から)
  const gold = Math.max(0, 1 - Math.abs(L.elev) / 0.36) * (L.daylight > 0.05 ? 1 : 0) * (1 - L.rain * 0.7) * (1 - L.fog * 0.6);
  if (gold > 0.02) {
    const x0 = L.dawn ? 0 : w, x1 = L.dawn ? w * 0.62 : w * 0.38;
    const gr = g.createLinearGradient(x0, 0, x1, 0);
    gr.addColorStop(0, rgb([255, 168, 92], 0.2 * gold)); gr.addColorStop(1, rgb([255, 168, 92], 0));
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // 反対側はやや冷たい影
    const gr2 = g.createLinearGradient(L.dawn ? w : 0, 0, L.dawn ? w * 0.4 : w * 0.6, 0);
    gr2.addColorStop(0, rgb([70, 80, 150], 0.1 * gold)); gr2.addColorStop(1, rgb([70, 80, 150], 0));
    g.fillStyle = gr2; g.fillRect(0, 0, w, h);
  }
  // 夜: 上から月あかり
  if (L.night > 0.05) {
    const gr = g.createLinearGradient(0, 0, 0, h * 0.7);
    gr.addColorStop(0, rgb([150, 182, 255], 0.2 * L.night)); gr.addColorStop(1, rgb([150, 182, 255], 0));
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }
  g.restore();
}

/** 光の状態を量子化したキー (植物のキャッシュ用) */
export function lightKey(L: Light): string {
  return [L.hor.map((v) => Math.round(v / 10)).join(','), Math.round(L.night * 5), Math.round(L.elev * 6), L.dawn ? 1 : 0, Math.round(L.rain * 4), Math.round(L.fog * 4), Math.round(L.gray * 4)].join('|');
}
