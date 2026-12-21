import { Prefecture, LocalPart } from '../data/prefectureData';
import { renderLandmark, landmarkBox } from './landmarkRender';
import { creatureBox, renderCreature } from './creatureRender';
import { bakePlant, FW, FH, FAX, FAY } from './flora';
import { S } from './hires';
import { cropOpaque } from './icons';

const ID = (h: string) => h;

/** cv は S 倍密度。w,h は論理サイズ (CSS で表示するときの基準) */
export interface LocalIcon { cv: HTMLCanvasElement; w: number; h: number }

/** 図鑑用のご当地アイコン (silhouette を渡すと未発見のシルエット) */
export function localIcon(p: Prefecture, part: LocalPart, silhouette?: string, opt: { haze?: { rgb: [number, number, number]; top: number; bot: number } } = {}): LocalIcon {
  const col = silhouette ? () => silhouette : ID;
  let w = 40, h = 40;
  if (part === 'landmark') {
    const bs = p.landmarks.map(landmarkBox);
    w = bs.reduce((a, b) => a + b.w, 0) + (bs.length - 1) * 8 + 8;
    h = Math.max(...bs.map((b) => b.h)) + 8;
  } else if (part === 'creature') {
    const b = creatureBox(p.creature); w = Math.max(b.w + 12, 36); h = b.h + 10;
    if (p.creature.tpl === 'seabird') h = 40;
  } else {
    w = FW; h = FH;
  }
  w = Math.round(w); h = Math.round(h);
  const cv = document.createElement('canvas');
  cv.width = w * S; cv.height = h * S;
  const g = cv.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  g.scale(S, S);
  if (part === 'landmark') {
    let x = 4;
    for (const l of p.landmarks) {
      const b = landmarkBox(l);
      renderLandmark(g, col, l, x + b.w / 2, h - 4, { night: 0, pref: p.code, haze: opt.haze });
      x += b.w + 8;
    }
  } else if (part === 'creature') {
    const s = p.creature;
    const base = s.tpl === 'seabird' ? h / 2 : h - 3;
    renderCreature(g, col, s, w / 2, base, { dir: 1, t: 0.3, moving: false, act: 0 });
  } else {
    const art = bakePlant(p.plant, col, true, p.code);
    g.drawImage(art.cv, w / 2 - FAX, h - 3 - FAY, FW, FH);
  }
  const c = cropOpaque(cv, 2);
  return { cv: c.cv, w: c.w, h: c.h };
}
