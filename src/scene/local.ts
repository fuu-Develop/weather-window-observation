import { FrameCtx, HORIZON } from './core';
import { Creature, Rect, Slot, hooks } from './creatures';
import { SpeciesId } from '../data/species';
import { Prefecture, LandmarkSpec, LocalPart } from '../data/prefectureData';
import { drawCreature, creatureBox, drawPlant, plantBox, landmarkBox, Pose } from '../gfx/localart';
import { clamp } from '../util';

/** ご当地ランドマークを遠景に置く x (1つ目 / 2つ目) */
export const LM_X = [118, 218];
export const LM_BASE = HORIZON + 2;

export function landmarkRects(l: LandmarkSpec, idx: number): Rect {
  const b = landmarkBox(l);
  const w = l.type === 'mountain' ? Math.round(b.w * 0.55) : b.w;
  return { x: LM_X[idx] - w / 2, y: LM_BASE - b.h, w, h: b.h };
}

/** 遠景に焼き込まれているランドマーク。描画は far.ts、ここはクリック判定だけ */
export class LocalLandmark extends Creature {
  id: SpeciesId = 'sparrow'; slot: Slot = 'outside';
  local: { code: number; part: LocalPart };
  constructor(public pref: Prefecture) {
    super();
    this.local = { code: pref.code, part: 'landmark' };
    this.rects = pref.landmarks.map((l, i) => landmarkRects(l, i));
  }
  cond = () => true;
  poke(t: number) { this.pokeT = t; }
  draw() {}
}

const calm = (f: FrameCtx) => f.w.kind !== 'thunder' && !(f.w.kind === 'rain' && f.w.intensity > 0.6);

export class LocalCreature extends Creature {
  id: SpeciesId = 'sparrow'; slot: Slot = 'outside';
  local: { code: number; part: LocalPart };
  x = 0; y = 0; dir: 1 | -1 = 1; moving = false; until = 2; vx = 0; act = -10; lo = 104; hi = 184;
  private tpl;
  private box;
  constructor(public pref: Prefecture) {
    super();
    this.local = { code: pref.code, part: 'creature' };
    const s = pref.creature;
    this.tpl = s.tpl;
    this.box = creatureBox(s);
    switch (s.tpl) {
      case 'bird': this.x = 150; this.y = 141; this.lo = 100; this.hi = 176; break;
      case 'wader': this.x = 150; this.y = 180; this.lo = 100; this.hi = 184; break;
      case 'walker': this.x = 140; this.y = 175; this.lo = 100; this.hi = 186; break;
      case 'shade': this.x = 208; this.y = 177; break;
      case 'seabird': this.x = 30 + Math.random() * 200; this.y = 50; this.dir = Math.random() < 0.5 ? 1 : -1; break;
    }
  }
  cond = (f: FrameCtx) => {
    const band = f.w.band;
    if (this.tpl === 'shade') return (band === 'evening' || band === 'night') && f.w.kind !== 'thunder';
    return band !== 'night' && calm(f);
  };
  poke(t: number) { this.pokeT = t; this.act = t; if (this.tpl === 'bird') hooks.onVoice('sparrow'); }
  protected tick(f: FrameCtx) {
    const { t, dt } = f;
    if (this.tpl === 'seabird') {
      this.x += this.dir * 17 * dt;
      this.y = 48 + Math.sin(t * 0.6 + this.pref.code) * 14 + Math.sin(t * 1.9) * 2;
      if (this.x > 410) { this.x = -30; this.dir = 1; } else if (this.x < -40) { this.x = 400; this.dir = -1; }
      return;
    }
    if (this.tpl === 'shade') return;
    if (t > this.until) {
      this.moving = this.tpl === 'bird' ? false : Math.random() < 0.55;
      this.until = t + (this.moving ? 1.6 + Math.random() * 2.6 : 1.2 + Math.random() * 3);
      if (this.tpl === 'bird') { if (Math.random() < 0.4) { this.dir = Math.random() < 0.5 ? 1 : -1; this.vx = this.dir * 22; this.moving = true; this.until = t + 0.25; } else if (Math.random() < 0.5) this.act = t; }
      else if (this.moving) { this.dir = this.x > this.hi - 10 ? -1 : this.x < this.lo + 10 ? 1 : Math.random() < 0.5 ? -1 : 1; this.vx = this.dir * (this.tpl === 'wader' ? 5 : 8); }
      else if (Math.random() < 0.4) this.act = t;
    }
    if (this.moving) {
      this.x += this.vx * dt;
      if (this.x < this.lo || this.x > this.hi) { this.vx *= -1; this.dir = (this.dir * -1) as 1 | -1; this.x = clamp(this.x, this.lo, this.hi); }
    }
  }
  draw(f: FrameCtx) {
    const { g, t } = f;
    const a = clamp(this.presence * 1.5, 0, 1);
    let y = this.y;
    const hopT = this.tpl === 'bird' && this.moving ? Math.abs(Math.sin((t - (this.until - 0.25)) * 12)) * 4 : 0;
    y -= hopT;
    const actK = clamp(1 - (t - this.act) / 0.7, 0, 1);
    const pose: Pose = { dir: this.dir, t, moving: this.moving || this.tpl === 'seabird', act: Math.sin(actK * Math.PI) };
    g.globalAlpha = a * (this.tpl === 'shade' ? 0.9 : 1);
    if (this.tpl === 'shade') {
      const gl = f.sky.night * 0.5 + 0.35;
      g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.12 * a * gl;
      g.fillStyle = '#7fe0c8'; g.beginPath(); g.ellipse(this.x, y - 9, 11, 15, 0, 0, Math.PI * 2); g.fill(); g.restore();
      g.globalAlpha = a * 0.9;
    }
    drawCreature(g, (h) => f.ot.c(h), this.pref.creature, this.x, y + (this.tpl === 'shade' ? Math.round(Math.sin(t * 1.2)) : 0), pose);
    g.globalAlpha = 1;
    const b = this.box;
    const bx = this.tpl === 'seabird' ? this.x - b.w / 2 : this.x - b.w / 2;
    this.rects = [{ x: bx, y: y - b.h + (this.tpl === 'seabird' ? b.h / 2 : 0), w: b.w, h: b.h }];
  }
}

export class LocalPlant extends Creature {
  id: SpeciesId = 'clover'; slot: Slot;
  local: { code: number; part: LocalPart };
  x: number; base: number;
  constructor(public pref: Prefecture) {
    super();
    this.local = { code: pref.code, part: 'plant' };
    const pot = pref.plant.spot === 'pot';
    this.slot = pot ? 'front' : 'outside';
    this.x = pot ? 150 : 214;
    this.base = pot ? 207 : 187;
  }
  cond = () => true;
  poke(t: number) { this.pokeT = t; }
  draw(f: FrameCtx) {
    const { g, t } = f;
    const s = this.pref.plant;
    const pot = s.spot === 'pot';
    const T = pot ? f.it : f.ot;
    const bloom = s.months.includes(f.w.month);
    const a = clamp(this.presence * 1.5, 0, 1);
    g.globalAlpha = a;
    if (pot) {
      const cx = this.x, b = 219;
      g.fillStyle = 'rgba(40,24,10,0.28)'; g.fillRect(cx - 9, b, 19, 2);
      const R = (c: string, x: number, y: number, w: number, h: number) => { g.fillStyle = T.c(c); g.fillRect(x, y, w, h); };
      R('#8f4426', cx - 8, b - 11, 17, 3); R('#c4683c', cx - 8, b - 11, 17, 2); R('#e08a58', cx - 8, b - 11, 17, 1); R('#3b2a22', cx - 7, b - 12, 15, 2);
      for (let y = 0; y < 8; y++) { const half = 6 - Math.floor(y / 3); R('#b85a32', cx - half, b - 8 + y, half * 2 + 1, 1); R('#d27a4c', cx - half, b - 8 + y, 2, 1); R('#8a4222', cx + half - 1, b - 8 + y, 2, 1); }
    }
    drawPlant(g, (h) => T.c(h), s, this.x, this.base, t, bloom, f.vis.wind);
    g.globalAlpha = 1;
    const b = plantBox(s);
    this.rects = [{ x: this.x - b.w / 2, y: this.base - b.h, w: b.w, h: b.h }];
  }
}

export function makeLocals(p: Prefecture | null): Creature[] {
  if (!p) return [];
  return [new LocalLandmark(p), new LocalPlant(p), new LocalCreature(p)];
}
