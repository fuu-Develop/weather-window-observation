import { SpeciesId } from '../data/species';
import { drawSprite, Sprite } from './sprite';
import { S } from './hires';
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

export interface SpeciesIconArt { cv: HTMLCanvasElement; w: number; h: number }

/**
 * 図鑑用アイコン。窓の画面と同じ描画関数 (1 ドット = 論理 1px + Scale2x の S 倍密度) で描き、
 * 余白を切り詰めて返す。cv は S 倍密度、w,h は論理 (ドット) サイズ。silhouette 指定で影絵表示。
 * 表示側は w*k, h*k px (k は 2 の倍数なら 1 ドットが整数 px) で貼る。
 */
export function speciesIcon(id: SpeciesId, silhouette?: string, pad = 1): SpeciesIconArt {
  const tmp = document.createElement('canvas');
  tmp.width = tmp.height = L * S;
  const g = tmp.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingEnabled = false;
  g.scale(S, S);
  drawIcon(id, g);
  if (silhouette) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = silhouette;
    g.fillRect(0, 0, tmp.width, tmp.height);
    g.globalCompositeOperation = 'source-over';
  }
  return cropOpaque(tmp, pad);
}

/** S 倍密度キャンバスの不透明部分を (ドット単位で) 余白つきに切り詰める */
export function cropOpaque(src: HTMLCanvasElement, pad = 1): SpeciesIconArt {
  const W = src.width, H = src.height;
  const d = src.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, W, H).data;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) { x0 = y0 = 0; x1 = W - 1; y1 = H - 1; }
  const LW = W / S, LH = H / S;
  const dx0 = Math.max(0, Math.floor(x0 / S) - pad), dy0 = Math.max(0, Math.floor(y0 / S) - pad);
  const dx1 = Math.min(LW, Math.floor(x1 / S) + 1 + pad), dy1 = Math.min(LH, Math.floor(y1 / S) + 1 + pad);
  const w = dx1 - dx0, h = dy1 - dy0;
  const out = document.createElement('canvas');
  out.width = w * S; out.height = h * S;
  const o = out.getContext('2d')!;
  o.imageSmoothingEnabled = false;
  o.drawImage(src, dx0 * S, dy0 * S, w * S, h * S, 0, 0, w * S, h * S);
  return { cv: out, w, h };
}

/** 1 ドットが整数 CSS px になる倍率 (2 の倍数) を、枠に収まる最大で選ぶ。収まらなければ小数 */
export function crispK(w: number, h: number, maxW: number, maxH: number, maxK = 4): number {
  const fit = Math.min(maxW / w, maxH / h);
  for (let k = maxK; k >= 2; k -= 2) if (k <= fit) return k;
  return Math.min(maxK, fit);
}
