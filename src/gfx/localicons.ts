import { Prefecture, LocalPart } from '../data/prefectureData';
import { drawCreature, drawLandmark, drawPlant, creatureBox, landmarkBox, plantBox } from './localart';

const ID = (h: string) => h;

export interface LocalIcon { cv: HTMLCanvasElement; w: number; h: number }

/** 図鑑用のご当地アイコン (silhouette を渡すと未発見のシルエット) */
export function localIcon(p: Prefecture, part: LocalPart, silhouette?: string): LocalIcon {
  const col = silhouette ? () => silhouette : ID;
  let w = 40, h = 40;
  if (part === 'landmark') {
    const bs = p.landmarks.map(landmarkBox);
    w = bs.reduce((a, b) => a + b.w, 0) + (bs.length - 1) * 8 + 8;
    h = Math.max(...bs.map((b) => b.h)) + 8;
  } else if (part === 'creature') {
    const b = creatureBox(p.creature); w = Math.max(b.w + 12, 36); h = b.h + 10;
    if (p.creature.tpl === 'seabird') h = 30;
  } else {
    const b = plantBox(p.plant); w = b.w + 10; h = b.h + 8;
  }
  const cv = document.createElement('canvas');
  cv.width = Math.round(w); cv.height = Math.round(h);
  const g = cv.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  if (part === 'landmark') {
    let x = 4;
    for (const l of p.landmarks) {
      const b = landmarkBox(l);
      drawLandmark(g, col, l, x + b.w / 2, h - 4 - (l.type === 'dune' || l.type === 'bridge' ? 2 : 0), { night: 0 });
      x += b.w + 8;
    }
  } else if (part === 'creature') {
    const s = p.creature;
    const base = s.tpl === 'seabird' ? h / 2 : h - 3;
    drawCreature(g, col, s, w / 2, base, { dir: 1, t: 0.3, moving: false, act: 0 });
  } else {
    drawPlant(g, col, p.plant, w / 2, h - 3, 0, true, 0);
  }
  return { cv, w: cv.width, h: cv.height };
}
