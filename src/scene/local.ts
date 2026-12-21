import { FrameCtx, HORIZON } from './core';
import { Creature, Rect, Slot, hooks } from './creatures';
import { SpeciesId } from '../data/species';
import { Prefecture, LandmarkSpec, LocalPart } from '../data/prefectureData';
import type { Pose } from '../gfx/localart';
import { landmarkBox } from '../gfx/landmarkRender';
import { creatureBox, renderCreature, FAR_K } from '../gfx/creatureRender';
import { bakePlant, plantBox, FW, FH, FAX, FAY, PlantArt } from '../gfx/flora';
import { gradeLight, lightKey, Light } from '../gfx/grade';
import { clamp } from '../util';
import { S } from '../gfx/hires';

/** 時間帯・天気の光 (なじませ用) */
function lightOf(f: FrameCtx): Light {
  return { hor: f.sky.hor, night: f.sky.night, elev: f.sky.elev, dawn: f.sky.dawn, daylight: f.sky.daylight, rain: f.vis.rain, fog: f.vis.fog, gray: f.vis.gray };
}

const WCW = 110, WCH = 84, WAX = 55, WAY = 68;      // 生き物の作業キャンバス (論理サイズ / 接地点)
let wc: HTMLCanvasElement | null = null;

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
  private box: { w: number; h: number };
  constructor(public pref: Prefecture) {
    super();
    this.local = { code: pref.code, part: 'creature' };
    const s = pref.creature;
    this.tpl = s.tpl;
    this.box = creatureBox(s);
    if (s.tpl === 'bird') this.box = { w: this.box.w * FAR_K, h: this.box.h * FAR_K };
    switch (s.tpl) {
      case 'bird': this.x = 150; this.y = 141; this.lo = 100; this.hi = 176; break;
      case 'wader': this.x = 150; this.y = 180; this.lo = 100; this.hi = 184; break;
      case 'walker': this.x = 140; this.y = 175; this.lo = 100; this.hi = 186; break;
      case 'shade': this.x = 258; this.y = 177; break;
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
    const hopT = this.tpl === 'bird' && this.moving ? Math.round(Math.abs(Math.sin((t - (this.until - 0.25)) * 12)) * 3) : 0;
    y -= hopT;
    const actK = clamp(1 - (t - this.act) / 0.7, 0, 1);
    const pose: Pose = { dir: this.dir, t, moving: this.moving || this.tpl === 'seabird', act: Math.sin(actK * Math.PI) };
    g.globalAlpha = a * (this.tpl === 'shade' ? 0.9 : 1);
    if (this.tpl === 'shade') {
      const gl = f.sky.night * 0.5 + 0.35;
      g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.34 * a * gl;
      g.translate(this.x, y - 9); g.scale(11, 15); const rg = g.createRadialGradient(0, 0, 0, 0, 0, 1); rg.addColorStop(0, '#7fe0c8'); rg.addColorStop(1, 'rgba(127,224,200,0)'); g.fillStyle = rg; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore();
      g.globalAlpha = a * 0.9;
    }
    const b = this.box;
    const yy = y + (this.tpl === 'shade' ? Math.round(Math.sin(t * 1.2)) : 0);
    const sp = this.pref.creature;
    const flying = this.tpl === 'seabird';
    if (!wc) { wc = document.createElement('canvas'); wc.width = WCW * S; wc.height = WCH * S; }
    const w = wc.getContext('2d')!;
    w.setTransform(1, 0, 0, 1, 0, 0); w.clearRect(0, 0, wc.width, wc.height);
    w.setTransform(S, 0, 0, S, 0, 0);
    w.imageSmoothingEnabled = false;
    renderCreature(w, (h) => f.ot.c(h), sp, WAX, flying ? WAY - 24 : WAY, pose, this.tpl === 'bird' ? FAR_K : 1);
    gradeLight(w, WCW, WCH, lightOf(f));
    // 接地の影 (空を飛ぶものは落とさない)。太陽の反対側へ少しのびる
    if (!flying && this.tpl !== 'shade') {
      const sd = f.sky.dawn ? 1 : -1, len = clamp(1 - f.sky.elev, 0.3, 1) * 0.35;
      g.save(); g.globalAlpha = a * (0.16 + 0.14 * clamp(f.sky.daylight, 0, 1) * (1 - f.vis.gray * 0.6));
      g.fillStyle = 'rgb(24,34,52)';
      g.beginPath(); g.ellipse(this.x + sd * b.w * len * 0.35, y + 0.4, b.w * (0.3 + len * 0.35), 1.7, 0, 0, Math.PI * 2); g.fill(); g.restore();
    }
    g.drawImage(wc, Math.round(this.x * 2) / 2 - WAX, Math.round(yy * 2) / 2 - (flying ? WAY - 24 : WAY), WCW, WCH);
    g.globalAlpha = 1;
    this.rects = [{ x: this.x - b.w / 2, y: y - b.h + (flying ? b.h / 2 : 0), w: b.w, h: b.h }];
  }
}

export class LocalPlant extends Creature {
  id: SpeciesId = 'clover'; slot: Slot;
  local: { code: number; part: LocalPart };
  x: number; base: number;
  private art: PlantArt | null = null; private artKey = '';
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
      g.fillStyle = 'rgba(40,24,10,0.28)'; g.beginPath(); g.ellipse(cx + 0.5, b + 0.8, 10, 1.6, 0, 0, Math.PI * 2); g.fill();
      const rg = g.createLinearGradient(cx - 8, 0, cx + 9, 0);
      rg.addColorStop(0, T.c('#e08a58')); rg.addColorStop(0.35, T.c('#c4683c')); rg.addColorStop(1, T.c('#8f4426'));
      g.fillStyle = T.c('#3b2a22'); g.beginPath(); g.ellipse(cx + 0.5, b - 11.4, 7.6, 1.3, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = rg; g.beginPath(); g.moveTo(cx - 8.5, b - 11); g.lineTo(cx + 9.5, b - 11); g.lineTo(cx + 9.5, b - 8); g.lineTo(cx - 8.5, b - 8); g.closePath(); g.fill();
      const bg = g.createLinearGradient(cx - 6, 0, cx + 7, 0);
      bg.addColorStop(0, T.c('#d27a4c')); bg.addColorStop(0.3, T.c('#b85a32')); bg.addColorStop(1, T.c('#7e3a1e'));
      g.fillStyle = bg; g.beginPath(); g.moveTo(cx - 6.5, b - 8); g.lineTo(cx + 7.5, b - 8); g.lineTo(cx + 4.6, b); g.lineTo(cx - 3.6, b); g.closePath(); g.fill();
    }
    const b = plantBox(s);
    const key = `${bloom}|${T.key}|${pot ? 'in' : lightKey(lightOf(f))}`;
    if (!this.art || key !== this.artKey) {
      this.artKey = key;
      this.art = bakePlant(s, (h) => T.c(h), bloom, this.pref.code);
      if (!pot) { const w = this.art.cv.getContext('2d')!; gradeLight(w, FW, FH, lightOf(f)); }
    }
    // 落ち影 (太陽の反対側へのびる。鉢植えは室内なので薄く)
    if (!pot) {
      const sd = f.sky.dawn ? 1 : -1, len = clamp(1 - f.sky.elev, 0.3, 1);
      g.save(); g.globalAlpha = a * (0.16 + 0.12 * clamp(f.sky.daylight, 0, 1) * (1 - f.vis.gray * 0.6));
      g.fillStyle = 'rgb(24,34,52)';
      g.beginPath(); g.ellipse(this.x + sd * b.w * len * 0.3, this.base + 1.2, b.w * (0.34 + len * 0.22), 2.2, 0, 0, Math.PI * 2); g.fill(); g.restore();
    }
    // 風にゆれる: 根元を支点に上の行ほど横へずらす。1 デバイスpx (=0.5ドット) 単位の帯ずらしで、ドットのまま揺れる
    const sway = Math.sin(t * 1.5 + this.pref.code) * 0.5 + f.vis.wind * 0.9 * Math.sin(t * 2.3 + 1.3) + f.vis.wind * 0.5;
    const lean = sway * 0.5 * (pot ? 0.6 : 1);
    const cv = this.art.cv, rows = cv.height, BAND = 3;
    const ox = this.x - FAX, oy = this.base - FAY;
    g.save();
    g.imageSmoothingEnabled = false;
    for (let r = 0; r < rows; r += BAND) {
      const hgt = Math.min(BAND, rows - r);
      const h = clamp((FAY * S - (r + hgt / 2)) / (FAY * S), 0, 1);
      const off = Math.round(lean * h * h * 2 * S) / S;
      g.drawImage(cv, 0, r, cv.width, hgt, Math.round(ox * 2) / 2 + off, oy + r / S, FW, hgt / S);
    }
    g.restore();
    g.globalAlpha = 1;
    this.rects = [{ x: this.x - b.w / 2, y: this.base - b.h, w: b.w, h: b.h }];
  }
}

export function makeLocals(p: Prefecture | null): Creature[] {
  if (!p) return [];
  return [new LocalLandmark(p), new LocalPlant(p), new LocalCreature(p)];
}
