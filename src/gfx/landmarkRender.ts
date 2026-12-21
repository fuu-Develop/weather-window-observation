import { LandmarkSpec } from '../data/prefectureData';
import { drawLandmark, landmarkBox as legacyBox } from './localart';
import { drawMountain, MOUNTAIN_BOX } from './mountains';
import { mkEnv, towerTokyo, pagodaFine, toriiFine, redtileFine } from './landmarksFine';
import { S, scale2x } from './hires';
import { Col } from './px';

export const LMW = 240, LMH = 150;
export const LM_FOOT = 14;      // 描画領域の下端から接地面までの余白

export type FineKind = 'mountain' | 'tokyo' | 'pagoda' | 'torii' | 'redtile' | null;
export function fineKind(l: LandmarkSpec): FineKind {
  if (l.type === 'mountain') return 'mountain';
  if (l.type === 'lattice' && l.o && l.o.shape === 1) return 'tokyo';
  if (l.type === 'pagoda') return 'pagoda';
  if (l.type === 'torii') return 'torii';
  if (l.type === 'redtile') return 'redtile';
  return null;
}

export function landmarkBox(l: LandmarkSpec): { w: number; h: number } {
  if (l.type === 'mountain') return MOUNTAIN_BOX(l);
  if (l.type === 'redtile') return { w: 58, h: 36 };
  if (l.type === 'torii') return l.o && l.o.tall ? { w: 34, h: 48 } : { w: 44, h: 34 };
  return legacyBox(l);
}

export interface RenderOpts {
  night: number;
  pref?: number;
  /** 空気遠近法: 空の地平色へ溶かす (top=頂上側, bot=接地面側) */
  haze?: { rgb: [number, number, number]; top: number; bot: number };
}

/**
 * ランドマークを S 倍密度のキャンバスに描いて g (論理座標で scale 済み) に貼る。
 * cx = 中心x, base = 接地面y (論理座標)。
 */
export function renderLandmark(g: CanvasRenderingContext2D, col: Col, l: LandmarkSpec, cx: number, base: number, op: RenderOpts) {
  const cv = document.createElement('canvas');
  cv.width = LMW * S; cv.height = LMH * S;
  const t = cv.getContext('2d')!;
  t.imageSmoothingEnabled = false;
  t.scale(S, S);
  const tcx = LMW / 2, tb = LMH - LM_FOOT;
  const kind = fineKind(l);
  if (kind === 'mountain') drawMountain(t, col, l, tcx, tb, op.night, op.pref);
  else if (kind) {
    const e = mkEnv(t, col, op.night);
    if (kind === 'tokyo') towerTokyo(e, l, tcx, tb);
    else if (kind === 'pagoda') pagodaFine(e, l, tcx, tb);
    else if (kind === 'torii') toriiFine(e, l, tcx, tb);
    else redtileFine(e, l, tcx, tb);
  } else {
    const t1 = document.createElement('canvas'); t1.width = LMW; t1.height = LMH;
    const tg = t1.getContext('2d')!;
    drawLandmark(tg, col, l, tcx, tb, { night: op.night });
    t.drawImage(scale2x(t1), 0, 0, LMW, LMH);
  }
  if (op.haze) {
    const b = landmarkBox(l);
    const top = tb - b.h - 4;
    t.save();
    t.setTransform(1, 0, 0, 1, 0, 0);
    t.globalCompositeOperation = 'source-atop';
    const gr = t.createLinearGradient(0, top * S, 0, (tb + 3) * S);
    const [r, gg, bb] = op.haze.rgb.map((v) => Math.round(v));
    gr.addColorStop(0, `rgba(${r},${gg},${bb},${op.haze.top})`);
    gr.addColorStop(1, `rgba(${r},${gg},${bb},${op.haze.bot})`);
    t.fillStyle = gr; t.fillRect(0, 0, cv.width, cv.height);
    t.restore();
  }
  g.drawImage(cv, cx - tcx, base - tb, LMW, LMH);
}
