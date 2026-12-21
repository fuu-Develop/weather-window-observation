import { CreatureSpec } from '../data/prefectureData';
import { drawCreature as drawLegacy, creatureBox as legacyBox, Pose } from './localart';
import { drawMammal, mammalSize, isMammal } from './mammals';
import { S, scale2x } from './hires';
import { Col } from './px';

/** 小さな鳥・水鳥・海鳥を拡大して見やすくする倍率 */
export const LEGACY_K = 1.5;

export function creatureBox(s: CreatureSpec): { w: number; h: number } {
  if (isMammal(s)) return mammalSize(s);
  const b = legacyBox(s);
  if (s.tpl === 'shade') return { w: b.w * 1.3, h: b.h * 1.3 };
  return { w: Math.round(b.w * LEGACY_K), h: Math.round(b.h * LEGACY_K) };
}

/**
 * 生き物を S 倍密度の g (論理座標で scale 済み) に描く。 (x, y) = 接地点。
 * 哺乳類は専用の高精細ドット絵、鳥などは 1x で描いて Scale2x → 拡大。
 */
export function renderCreature(g: CanvasRenderingContext2D, col: Col, s: CreatureSpec, x: number, y: number, p: Pose) {
  if (isMammal(s)) { drawMammal(g, col, s, x, y, p); return; }
  const k = s.tpl === 'shade' ? 1.3 : LEGACY_K;
  const W = 64, H = 54, ax = 32, ay = s.tpl === 'seabird' ? 27 : 44;
  const t1 = document.createElement('canvas'); t1.width = W; t1.height = H;
  const tg = t1.getContext('2d')!;
  tg.imageSmoothingEnabled = false;
  drawLegacy(tg, col, s, ax, ay, p);
  const big = scale2x(t1);
  g.save();
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(big, x - ax * k, y - ay * k, W * k, H * k);
  g.restore();
}
void S;
