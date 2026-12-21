import { SpeciesId } from '../data/species';
import { drawSprite, Sprite } from './sprite';
import { SPARROW, GECKO, SNAIL, FROG, OWL, FAIRY, MUSH } from './sprites';

const L = 36;

function put(g: CanvasRenderingContext2D, s: Sprite) {
  drawSprite(g, s, Math.floor((L - s.w) / 2), Math.floor((L - s.h) / 2));
}
const px = (g: CanvasRenderingContext2D, c: string, x: number, y: number, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
function disc(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, c: string) {
  g.fillStyle = c;
  for (let y = -r; y <= r; y++) { const hw = Math.floor(Math.sqrt(r * r - y * y + 0.5)); g.fillRect(cx - hw, cy + y, hw * 2 + 1, 1); }
}

function drawIcon(id: SpeciesId, g: CanvasRenderingContext2D) {
  switch (id) {
    case 'sparrow': put(g, SPARROW); break;
    case 'gecko': put(g, GECKO[0]); break;
    case 'snail': put(g, SNAIL); break;
    case 'frog': put(g, FROG[0]); break;
    case 'sleepy_owl': put(g, OWL[0]); break;
    case 'frost_fairy': put(g, FAIRY[0]); break;
    case 'glowing_mushroom':
      drawSprite(g, MUSH[0], 6, 14); drawSprite(g, MUSH[1], 18, 18); drawSprite(g, MUSH[2], 1, 20); break;
    case 'clover': {
      px(g, '#4a9a40', 18, 14, 1, 16);
      disc(g, 18, 10, 4, '#e8dccc'); disc(g, 17, 9, 3, '#ffffff'); px(g, '#f4c8d4', 19, 12, 1, 1);
      for (const [x, y] of [[8, 28], [13, 25], [25, 26], [29, 29]]) {
        px(g, '#5aa844', x - 2, y - 1, 2, 2); px(g, '#5aa844', x + 1, y - 1, 2, 2); px(g, '#5aa844', x - 1, y - 3, 2, 2);
        px(g, '#3f8a38', x - 2, y + 1, 5, 1); px(g, '#8ad060', x - 2, y - 1, 1, 1);
      }
      break;
    }
    case 'fluff_spirit': {
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2;
        for (let r = 6; r <= 12; r++) px(g, r > 10 ? '#ffffff' : '#dfe9fb', Math.round(18 + Math.cos(a) * r), Math.round(16 + Math.sin(a) * r));
        const tip = 13 + (i % 2);
        px(g, '#ffffff', Math.round(18 + Math.cos(a) * tip), Math.round(16 + Math.sin(a) * tip));
      }
      disc(g, 18, 16, 6, '#ffffff'); px(g, '#f3e6c6', 15, 21, 7, 1);
      px(g, '#3a2a2a', 14, 14, 1, 3); px(g, '#3a2a2a', 21, 14, 1, 3);
      px(g, '#ffa8b4', 12, 18, 2, 1); px(g, '#ffa8b4', 22, 18, 2, 1); px(g, '#3a2a2a', 18, 18, 1, 1);
      px(g, '#d8c8a0', 17, 30, 1, 3); px(g, '#d8c8a0', 19, 30, 1, 3);
      break;
    }
    case 'firefly': {
      for (let r = 12; r > 3; r -= 3) { g.globalAlpha = 0.12; disc(g, 17, 22, r, '#d8ff5a'); }
      g.globalAlpha = 1;
      disc(g, 21, 22, 4, '#f4ffa0'); disc(g, 21, 22, 2, '#ffffff');
      px(g, '#3a3426', 10, 18, 9, 7); px(g, '#2a251a', 10, 24, 9, 1); px(g, '#3a3426', 8, 20, 2, 3);
      px(g, '#c8483a', 10, 18, 2, 7);
      px(g, '#2a251a', 6, 18, 1, 1); px(g, '#2a251a', 7, 17, 1, 1); px(g, '#2a251a', 6, 22, 1, 1); px(g, '#2a251a', 7, 23, 1, 1);
      px(g, '#cfe0f0', 12, 14, 8, 4); px(g, '#eef6ff', 13, 14, 5, 1);
      px(g, '#2a251a', 11, 26, 1, 3); px(g, '#2a251a', 14, 26, 1, 3); px(g, '#2a251a', 17, 26, 1, 3);
      break;
    }
    case 'rainbow_butterfly': {
      for (const side of [-1, 1]) {
        for (let r = 0; r < 14; r++) {
          const upper = r < 9;
          const w = upper ? Math.round(9 - Math.abs(r - 4) * 0.9) : Math.round(6 - (r - 9) * 1.1);
          if (w <= 0) continue;
          g.fillStyle = `hsl(${(r * 26) % 360},88%,${upper ? 68 : 62}%)`;
          g.fillRect(side > 0 ? 19 : 17 - w, 9 + r, w, 1);
          g.fillStyle = `hsla(${(r * 26) % 360},95%,88%,0.9)`; g.fillRect(side > 0 ? 19 : 16, 9 + r, 1, 1);
        }
      }
      px(g, '#3d2d52', 17, 10, 2, 14); px(g, '#3d2d52', 15, 6, 1, 3); px(g, '#3d2d52', 20, 6, 1, 3);
      break;
    }
    case 'aurora_jelly': {
      for (let i = 0; i < 7; i++) {
        for (let k = 0; k < 14; k++) {
          g.globalAlpha = 1 - k / 15; g.fillStyle = `hsl(${170 + k * 4 + i * 8},90%,${70 - k}%)`;
          g.fillRect(Math.round(10 + i * 2.6 + Math.sin(k * 0.5 + i) * 1.5), 21 + k, 1, 1);
        }
      }
      g.globalAlpha = 1;
      for (let dy = -9; dy <= 2; dy++) {
        const q = dy <= 0 ? Math.sqrt(1 - (dy * dy) / 81) : 1 - dy * 0.22;
        const hw = Math.round(13 * q);
        for (let dx = -hw; dx <= hw; dx++) {
          const edge = Math.abs(dx) >= hw - 1 || dy === -9;
          g.globalAlpha = edge ? 0.95 : 0.7;
          g.fillStyle = `hsl(${(150 + 100 * (0.5 + 0.5 * Math.sin((dx / 13) * 2.4)) + (dy / 9) * 30) % 360},88%,${edge ? 78 : 60}%)`;
          g.fillRect(18 + dx, 15 + dy, 1, 1);
        }
      }
      g.globalAlpha = 1; px(g, '#ffffff', 13, 8, 2, 1);
      break;
    }
  }
}

/** 図鑑用アイコン。silhouette 指定で影絵表示 */
export function speciesIcon(id: SpeciesId, scale = 3, silhouette?: string): HTMLCanvasElement {
  const tmp = document.createElement('canvas');
  tmp.width = tmp.height = L;
  const g = tmp.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  drawIcon(id, g);
  if (silhouette) {
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = silhouette;
    g.fillRect(0, 0, L, L);
  }
  const out = document.createElement('canvas');
  out.width = out.height = L * scale;
  const o = out.getContext('2d')!;
  o.imageSmoothingEnabled = false;
  o.drawImage(tmp, 0, 0, L * scale, L * scale);
  return out;
}
