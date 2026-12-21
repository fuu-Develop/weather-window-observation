import { S, BW, BH, FrameCtx, SkyState, Vis, computeSky, newVis, updateVis, GL } from './core';
import { World } from '../types';
import { Tinter } from '../gfx/tint';
import { drawSky } from './sky';
import { drawClouds, drawFar, drawOvercast } from './far';
import { drawGarden } from './garden';
import { drawOutsideWeather, drawGlassDrops, drawGlassOverlay } from './weatherfx';
import { drawFrameBack, drawCounterItems, drawRoomOverlay, drawRimLight } from './frame';
import { drawAtmos, drawSunPatches } from './atmos';
import { CreatureManager } from './creatures';
import { Sparkles } from './sparkle';
import { makeLocals } from './local';
import type { Prefecture } from '../data/prefectureData';

export class Scene {
  readonly buf: HTMLCanvasElement;
  readonly g: CanvasRenderingContext2D;
  vis: Vis = newVis();
  sky!: SkyState;
  ot = new Tinter();
  it = new Tinter();
  creatures = new CreatureManager();
  sparkles = new Sparkles();
  t = 0;
  private first = true;
  private prefCode = -1;
  private shot: HTMLCanvasElement;
  private fade = 0;

  constructor() {
    this.buf = document.createElement('canvas');
    this.buf.width = BW * S; this.buf.height = BH * S;
    this.g = this.buf.getContext('2d')!;
    this.g.imageSmoothingEnabled = false;
    this.shot = document.createElement('canvas');
    this.shot.width = BW * S; this.shot.height = BH * S;
  }

  /** 状態を急に切り替えるとき: 直前の画面を残してクロスフェード */
  transition() {
    this.shot.getContext('2d')!.drawImage(this.buf, 0, 0);
    this.fade = 1;
  }
  /** 天気の見た目パラメータを即座に目標値へ */
  snap(w: World) {
    updateVis(this.vis, w, 0.016, true);
  }

  frame(w: World, dt: number, now: Date, pref: Prefecture | null): FrameCtx {
    this.t += dt;
    updateVis(this.vis, w, dt, this.first);
    this.sky = computeSky(w, this.vis);
    this.first = false;
    this.ot.set(this.sky.amb);
    this.it.set(this.sky.ambIn);
    const f: FrameCtx = { g: this.g, t: this.t, dt, w, vis: this.vis, sky: this.sky, ot: this.ot, it: this.it, now, pref };
    const code = pref ? pref.code : 0;
    if (code !== this.prefCode) { this.prefCode = code; this.creatures.setLocals(code, makeLocals(pref)); }
    this.creatures.update(f);
    return f;
  }

  render(f: FrameCtx) {
    const g = f.g;
    const C = this.creatures;
    g.setTransform(S, 0, 0, S, 0, 0);
    g.imageSmoothingEnabled = false;
    g.globalAlpha = 1;
    g.fillStyle = '#000';
    g.fillRect(0, 0, BW, BH);
    g.save();
    g.beginPath(); g.rect(GL.x0, GL.y0, GL.x1 - GL.x0, GL.y1 - GL.y0); g.clip();
    drawSky(f);
    drawOvercast(f);
    drawClouds(f);
    drawFar(f);
    drawGarden(f);
    C.drawSlot(f, 'outside');
    drawOutsideWeather(f);
    C.drawSlot(f, 'glass');
    drawGlassDrops(f);
    drawGlassOverlay(f);
    drawAtmos(f);
    g.restore();
    drawFrameBack(f);
    drawSunPatches(f);
    drawCounterItems(f);
    C.drawSlot(f, 'front');
    drawRimLight(f);
    drawRoomOverlay(f);
    C.drawHover(f);
    this.sparkles.draw(f);
    if (this.fade > 0) {
      g.globalAlpha = Math.min(1, this.fade);
      g.drawImage(this.shot, 0, 0, BW, BH);
      g.globalAlpha = 1;
      this.fade -= f.dt * 2.4;
    }
  }
}
