import { CreatureSpec } from '../data/prefectureData';
import { bakeMammal, mammalSize, isMammal, MAM_AX, MAM_AY, MAM_W, MAM_H } from './mammals';
import { bakeBird, birdSize, BIRD_AX, BIRD_AY, BIRD_W, BIRD_H } from './birds';
import { Col } from './px';
import type { Pose } from './localart';

export function creatureBox(s: CreatureSpec): { w: number; h: number } {
  return isMammal(s) ? mammalSize(s) : birdSize(s);
}

/**
 * 生き物を S 倍密度の g (論理座標で scale 済み) に描く。(x, y) = 接地点。
 * 1 ドット = 論理 1px で描き、Scale2x で 2x にした絵を整数倍のまま貼る (拡大縮小はしない)。
 */
/** far: 壁の上など遠くにいる小鳥は、手前のスズメより少し小さく (遠近) */
export const FAR_K = 0.8;
export function renderCreature(g: CanvasRenderingContext2D, col: Col, s: CreatureSpec, x: number, y: number, p: Pose, k = 1) {
  const m = isMammal(s);
  const cv = m ? bakeMammal(col, s, p) : bakeBird(col, s, p, k);
  const ax = m ? MAM_AX : BIRD_AX, w = m ? MAM_W : BIRD_W, h = m ? MAM_H : BIRD_H;
  const ay = m ? MAM_AY : s.tpl === 'seabird' ? 28 : BIRD_AY;
  g.save();
  g.imageSmoothingEnabled = false;
  g.drawImage(cv, Math.round(x * 2) / 2 - ax, Math.round(y * 2) / 2 - ay, w, h);
  g.restore();
}
