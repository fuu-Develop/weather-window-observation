import { FrameCtx, GL, BW, BH } from './core';
import { clamp, hash, hash2, lerp, smooth } from '../util';
import { seasonOf } from '../world';

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16);

let beamCv: HTMLCanvasElement | null = null;
let beamKey = '';
let patchCv: HTMLCanvasElement | null = null;
let patchKey = '';

/** 晴れた昼ほど強い (0..1) */
function clearness(f: FrameCtx): number {
  const { sky, vis } = f;
  if (sky.sunU == null) return 0;
  return clamp(
    smooth(0.08, 0.45, sky.elev) * (1 - vis.gray * 1.15) * (1 - vis.fog) * (1 - vis.cloud * 0.55) * (1 - vis.rain) * (1 - vis.snow * 0.8),
    0, 1,
  );
}

interface Beam { x: number; w: number; a: number }
/** 光の筋の位置 (上端のx, 幅, 強さ) と傾き */
function beams(f: FrameCtx) {
  const u = f.sky.sunU ?? 0.5;
  const slope = (0.5 - u) * 1.1 + 0.18;      // 1行下がるごとの横ずれ (太陽が左なら右下へ)
  const list: Beam[] = [];
  for (let i = 0; i < 6; i++) {
    const pulse = 0.78 + 0.22 * Math.sin(f.t * 0.35 + i * 1.9);
    list.push({
      x: 20 + i * 62 + hash(i * 7.3) * 30 + lerp(-20, 20, u) - 40,
      w: 9 + hash(i * 3.1) * 20,
      a: (0.6 + 0.4 * hash(i * 5.9)) * pulse,
    });
  }
  return { slope, list };
}

/** ガラスごしの光の筋 (ゴッドレイ) と、舞うほこり・花粉 */
export function drawAtmos(f: FrameCtx) {
  const k = clearness(f);
  const { g, t } = f;
  if (k < 0.03) {
    // 曇りや夜でも、室内灯が当たるほこりが少しだけ見える
    return;
  }
  const { slope, list } = beams(f);
  // 光の筋は条件が変わるまでキャッシュ (ゆらぎは全体の透明度で表現)
  const key = `${Math.round((f.sky.sunU ?? 0.5) * 80)}|${Math.round(k * 12)}|${f.sky.elev < 0.35 ? 1 : 0}`;
  if (!beamCv) { beamCv = document.createElement('canvas'); beamCv.width = BW; beamCv.height = 192; }
  if (key !== beamKey) {
    beamKey = key;
    const c = beamCv.getContext('2d')!;
    c.clearRect(0, 0, BW, 192);
    const warm = f.sky.elev < 0.35 ? '255,214,150' : '255,244,206';
    for (const b of list) {
      for (let y = GL.y0; y < 176; y += 1) {
        const fy = (y - GL.y0) / (176 - GL.y0);
        const fade = Math.sin(Math.PI * Math.min(1, fy * 1.25 + 0.04)) * (1 - fy * 0.5);
        const cx = b.x + (y - GL.y0) * slope * 1.9;
        const half = b.w * (0.55 + fy * 0.65) / 2;
        const alpha = 0.15 * k * (0.6 + 0.4 * hash(b.x * 0.3)) * fade;
        if (alpha < 0.004) continue;
        c.fillStyle = `rgba(${warm},${alpha.toFixed(3)})`;
        const x0 = Math.round(cx - half), x1 = Math.round(cx + half);
        c.fillRect(x0 + 3, y, x1 - x0 - 6, 1);
        for (let e = 0; e < 3; e++) {
          c.fillStyle = `rgba(${warm},${(alpha * (0.3 + e * 0.25)).toFixed(3)})`;
          if (BAYER[(y & 3) * 4 + ((x0 + e) & 3)] < 0.6) c.fillRect(x0 + e, y, 1, 1);
          if (BAYER[(y & 3) * 4 + ((x1 - e) & 3)] < 0.6) c.fillRect(x1 - e - 1, y, 1, 1);
        }
      }
    }
  }
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 0.82 + 0.18 * Math.sin(t * 0.35);
  g.drawImage(beamCv, 0, 0);
  g.restore();
  // ほこり・花粉
  const spring = seasonOf(f.w.month) === 'spring';
  const n = 46;
  for (let i = 0; i < n; i++) {
    const sp = 0.6 + hash(i * 3.7) * 1.2;
    const px = (hash(i * 1.3) * 360 + t * (2.2 + sp * 1.6) + Math.sin(t * 0.5 + i) * 6 + f.vis.wind * t * 2) % 360;
    const py = (hash(i * 2.9) * 170 + t * (1.1 * sp) + Math.sin(t * 0.7 + i * 2.1) * 5) % 170;
    const x = GL.x0 + px, y = GL.y0 + py;
    // 中央の方立の裏には描かない
    if (x > 186 && x < 198) continue;
    const tw = 0.45 + 0.55 * Math.sin(t * (1.1 + sp) + i * 1.7) ** 2;
    let inBeam = 0;
    const yy = y - GL.y0;
    for (const b of list) {
      const cx = b.x + yy * slope * 1.9;
      if (Math.abs(x - cx) < b.w * 0.45) inBeam = 1;
    }
    g.globalAlpha = clamp(k * (0.18 + inBeam * 0.55) * tw, 0, 0.85);
    g.fillStyle = spring && i % 2 ? '#ffe9a0' : '#fffbe8';
    const big = hash2(i, 5, 3) > 0.82;
    g.fillRect(Math.round(x), Math.round(y), big ? 2 : 1, 1);
    if (big) g.fillRect(Math.round(x), Math.round(y) + 1, 1, 1);
  }
  g.globalAlpha = 1;
}

/** 窓から差し込んだ光がカウンターに落ちる日だまり (窓枠の影つき) */
export function drawSunPatches(f: FrameCtx) {
  const k = clearness(f);
  if (k < 0.05) return;
  const { g } = f;
  const u = f.sky.sunU ?? 0.5;
  const key = `${Math.round(u * 80)}|${Math.round(k * 12)}|${f.sky.elev < 0.35 ? 1 : 0}`;
  if (!patchCv) { patchCv = document.createElement('canvas'); patchCv.width = BW; patchCv.height = BH; }
  if (key !== patchKey) {
    patchKey = key;
    const c = patchCv.getContext('2d')!;
    c.clearRect(0, 0, BW, BH);
    const shift = (u - 0.5) * 110 + 30;   // 太陽が西に傾くほど左へ
    const warm = f.sky.elev < 0.35 ? '255,196,120' : '255,232,176';
    for (const [x0, x1] of [[16, 186], [200, 368]]) {
      for (let y = 205; y < 222; y++) {
        const ky = (y - 205) / 17;
        c.fillStyle = `rgba(${warm},${(0.3 * k * (1 - ky * 0.35)).toFixed(3)})`;
        const sx0 = x0 + shift, sx1 = x1 + shift;
        let runStart = -1;
        const flush = (x: number) => { if (runStart >= 0) { c.fillRect(runStart, y, x - runStart, 1); runStart = -1; } };
        for (let x = Math.max(4, Math.round(sx0)); x < Math.min(BW - 4, Math.round(sx1)); x++) {
          const mullion = Math.abs(x - (192 + shift)) < 5;
          const edge = Math.min(x - sx0, sx1 - x);
          const skip = mullion || (edge < 4 && BAYER[(y & 3) * 4 + (x & 3)] > edge / 4);
          if (skip) flush(x); else if (runStart < 0) runStart = x;
        }
        flush(Math.min(BW - 4, Math.round(sx1)));
      }
    }
  }
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.drawImage(patchCv, 0, 0);
  g.restore();
}
