import { FrameCtx, BW, GL } from './core';
import { SPECIES_BY_ID, SpeciesId } from '../data/species';
import { clamp, hash, lerp, noise1 } from '../util';
import { drawSprite, Sprite } from '../gfx/sprite';
import { SPARROW, GECKO, SNAIL, FROG, OWL, FAIRY, MUSH } from '../gfx/sprites';
import { SILL_Y, PLANT } from './frame';
import { TREE, sunShadow } from './garden';
import { Tinter } from '../gfx/tint';

export interface Rect { x: number; y: number; w: number; h: number }
export type Slot = 'outside' | 'glass' | 'front';

export const hooks = {
  onVoice: (_id: SpeciesId) => {},
};

const rh = (v: number) => Math.round(v * 2) / 2;
const easeOut = (p: number) => 1 - Math.pow(1 - clamp(p, 0, 1), 3);

function disc(g: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  for (let y = -r; y <= r; y++) {
    const hw = Math.floor(Math.sqrt(r * r - y * y + 0.5));
    g.fillRect(Math.round(cx) - hw, Math.round(cy) + y, hw * 2 + 1, 1);
  }
}
function glow(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, a: number) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(${color},${a})`);
  gr.addColorStop(1, `rgba(${color},0)`);
  g.fillStyle = gr;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.restore();
}

export abstract class Creature {
  abstract id: SpeciesId;
  abstract slot: Slot;
  presence = 0;
  want = false;
  /** ご当地要素は自前の出現条件と識別子を持つ */
  cond?: (f: FrameCtx) => boolean;
  local?: { code: number; part: import('../data/prefectureData').LocalPart };
  rects: Rect[] = [];
  pokeT = -10;

  step(f: FrameCtx) {
    const rate = this.want ? 1.1 : 1.4;
    const target = this.want ? 1 : 0;
    this.presence += clamp(target - this.presence, -rate * f.dt, rate * f.dt);
    if (this.presence > 0.001) this.tick(f);
  }
  get visible() { return this.presence > 0.001; }
  get interactive() { return this.presence > 0.6 && this.want; }
  poke(t: number) { this.pokeT = t; hooks.onVoice(this.id); }
  poked(f: FrameCtx, dur = 0.6) { const e = f.t - this.pokeT; return e >= 0 && e < dur ? e / dur : -1; }
  protected tick(_f: FrameCtx) {}
  abstract draw(f: FrameCtx): void;
  /** 当たった矩形を返す */
  hitTest(x: number, y: number, pad = 3): Rect | null {
    if (!this.interactive) return null;
    for (const r of this.rects) {
      if (x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad) return r;
    }
    return null;
  }
  /** 発見エフェクトの中心 */
  center(): { x: number; y: number } {
    const r = this.rects[0] ?? { x: 0, y: 0, w: 0, h: 0 };
    return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  }
}

/* ───────── 1. スズメ ───────── */
/** 地面・壁に落ちる反射光 (横長のにじみ) */
function flatGlow(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string, a: number) {
  if (a < 0.01) return;
  g.save();
  g.translate(x, y); g.scale(1, ry / rx);
  glow(g, 0, 0, rx, color, a);
  g.restore();
}
const SHADOW_T = new Tinter(); SHADOW_T.set([0.08, 0.11, 0.2]);
const GLASS_LIGHT = new Tinter(); GLASS_LIGHT.set([1.6, 1.7, 1.8]);
const NIGHT_T = new Tinter(); NIGHT_T.set([0.42, 0.58, 1.0]);

class Sparrow extends Creature {
  id: SpeciesId = 'sparrow'; slot: Slot = 'front';
  x = 112; dir = -1; hopT = -1; hopFrom = 0; hopTo = 0; next = 1.5; blinkT = -1;
  protected tick(f: FrameCtx) {
    const t = f.t;
    if (this.presence > 0.9 && t > this.next) {
      const r = Math.random();
      if (r < 0.45) {
        const nx = clamp(this.x + (Math.random() - 0.5) * 60, 64, 172);
        this.dir = nx < this.x ? -1 : 1; this.hopT = t; this.hopFrom = this.x; this.hopTo = nx;
      } else if (r < 0.7) this.dir *= -1;
      else this.blinkT = t;
      this.next = t + 1 + Math.random() * 3;
    }
    if (this.hopT >= 0) {
      const q = (t - this.hopT) / 0.26;
      if (q >= 1) { this.x = this.hopTo; this.hopT = -1; } else this.x = lerp(this.hopFrom, this.hopTo, q);
    }
  }
  draw(f: FrameCtx) {
    const { g, t } = f;
    const e = easeOut(this.presence);
    let y = SILL_Y - 12 - (1 - e) * 46;
    if (this.hopT >= 0) y -= Math.sin(clamp((t - this.hopT) / 0.26, 0, 1) * Math.PI) * 5;
    const pk = this.poked(f, 0.5);
    if (pk >= 0) y -= Math.sin(pk * Math.PI) * 9;
    y += Math.sin(t * 2.4) > 0.8 ? 0.5 : 0;   // ほんのわずかな呼吸
    const flip = this.dir > 0;
    const x0 = rh(this.x - 8);
    // 窓台に落ちる影 (太陽の向きに少しずれる。跳ねると小さく薄くなる)
    {
      const sun = sunShadow(f);
      const lift = clamp((SILL_Y - 12 - y) / 8, 0, 1);
      const day = f.sky.daylight * (1 - f.vis.gray * 0.8);
      const a = clamp((0.1 + 0.26 * day) * (1 - lift * 0.55) * clamp(this.presence * 2, 0, 1), 0, 0.4);
      const off = sun ? Math.round(sun.sx * 3 * sun.L) : 0;
      g.fillStyle = `rgba(30,16,6,${a.toFixed(3)})`;
      const sw = Math.round(7 - lift * 2);
      g.fillRect(Math.round(this.x) - sw + off, SILL_Y + 1, sw * 2, 1);
      g.fillRect(Math.round(this.x) - sw + 2 + off, SILL_Y + 2, sw * 2 - 4, 1);
    }
    g.globalAlpha = clamp(this.presence * 2, 0, 1);
    drawSprite(g, SPARROW, x0, y, { flip, tint: f.ot });
    // 夜は月明かりの青白い縁
    if (f.sky.night > 0.3) {
      g.globalAlpha = clamp(this.presence * 2, 0, 1) * 0.14 * f.sky.night;
      drawSprite(g, SPARROW, x0, y - 1, { flip, tint: NIGHT_T });
      g.globalAlpha = clamp(this.presence * 2, 0, 1);
    }
    if (t - this.blinkT < 0.16 || (Math.sin(t * 0.9) > 0.985)) {
      g.fillStyle = f.ot.c('#b3673a');
      g.fillRect(x0 + (flip ? 10 : 5), Math.round(y) + 3, 1, 1);
    }
    g.globalAlpha = 1;
    this.rects = [{ x: x0, y: Math.round(y), w: 16, h: 12 }];
  }
}

/* ───────── 2. シロツメクサ ───────── */
class Clover extends Creature {
  id: SpeciesId = 'clover'; slot: Slot = 'outside';
  private flowers: [number, number, number][] = [[104, 181, 9], [119, 178, 12], [132, 182, 8]];
  private leaves: [number, number][] = [[97, 185], [109, 186], [123, 185], [136, 186], [114, 182], [127, 180], [101, 182], [119, 186]];
  draw(f: FrameCtx) {
    const { g, t, vis } = f;
    const e = easeOut(this.presence);
    this.rects = [];
    g.globalAlpha = clamp(this.presence * 1.6, 0, 1);
    const sw = (i: number) => Math.round(Math.sin(t * 1.6 + i * 1.7) * 0.5 + vis.wind * 0.07 * Math.sin(t * 3 + i));
    this.leaves.forEach(([x, y], i) => {
      const lx = x + sw(i), ly = y - Math.round((1 - e) * 2);
      g.fillStyle = f.ot.c('#3f8a38'); g.fillRect(lx - 2, ly + 1, 5, 1);
      g.fillStyle = f.ot.c('#5aa844'); g.fillRect(lx - 2, ly - 1, 2, 2); g.fillRect(lx + 1, ly - 1, 2, 2); g.fillRect(lx - 1, ly - 3, 2, 2);
      g.fillStyle = f.ot.c('#8ad060'); g.fillRect(lx - 2, ly - 1, 1, 1); g.fillRect(lx - 1, ly - 3, 1, 1);
    });
    this.flowers.forEach(([x, y, h], i) => {
      const hh = Math.round(h * e);
      const dx = sw(i + 3);
      g.fillStyle = f.ot.c('#4a9a40');
      for (let k = 0; k < hh; k++) g.fillRect(x + Math.round(dx * (k / h)), y - k, 1, 1);
      if (hh >= h - 1) {
        const hx = x + dx, hy = y - h;
        g.fillStyle = f.ot.c('#e8dccc'); g.fillRect(hx - 2, hy - 1, 5, 4); g.fillRect(hx - 1, hy - 2, 3, 6);
        g.fillStyle = f.ot.c('#ffffff'); g.fillRect(hx - 2, hy - 1, 3, 2); g.fillRect(hx - 1, hy - 2, 2, 1); g.fillRect(hx + 1, hy + 1, 1, 1);
        g.fillStyle = f.ot.c('#f4c8d4'); g.fillRect(hx + 1, hy + 2, 1, 1); g.fillRect(hx - 2, hy + 2, 1, 1);
        this.rects.push({ x: hx - 3, y: hy - 3, w: 7, h: 8 });
      }
    });
    g.globalAlpha = 1;
  }
}

/* ───────── 3. ヤモリ ───────── */
class Gecko extends Creature {
  id: SpeciesId = 'gecko'; slot: Slot = 'glass';
  x = 96; y = 118; dir = 1; moving = true; until = 3; vx = 0; vy = 0;
  protected tick(f: FrameCtx) {
    const t = f.t, dt = f.dt;
    if (t > this.until) {
      this.moving = Math.random() < 0.6;
      this.until = t + (this.moving ? 2 + Math.random() * 3.5 : 1.5 + Math.random() * 4);
      if (this.moving) {
        this.dir = this.x > 130 ? -1 : this.x < 50 ? 1 : Math.random() < 0.5 ? -1 : 1;
        this.vx = this.dir * (5 + Math.random() * 4); this.vy = (Math.random() - 0.5) * 3;
      }
    }
    if (this.moving) {
      this.x += this.vx * dt; this.y = clamp(this.y + this.vy * dt, 98, 150);
      if (this.x < 40 || this.x > 150) { this.vx *= -1; this.dir *= -1; this.vy *= -1; this.x = clamp(this.x, 40, 150); }
    }
  }
  draw(f: FrameCtx) {
    const { g, t } = f;
    const fr = this.moving && Math.floor(t * 3.5) % 2 === 1 ? GECKO[1] : GECKO[0];
    const pk = this.poked(f, 0.4);
    const x = rh(this.x) + (pk >= 0 ? Math.round(Math.sin(pk * 20) * 1) : 0), y = rh(this.y);
    const pa = clamp(this.presence, 0, 1);
    // ガラスに貼りついている感じ: ずれた半透明の影 → 少し透けた本体 → 夜は青みを重ねる
    g.globalAlpha = pa * 0.3;
    drawSprite(g, fr, x - 15, y - 5, { flip: this.dir < 0, tint: SHADOW_T });
    g.globalAlpha = pa * 0.84;
    drawSprite(g, fr, x - 17, y - 8, { flip: this.dir < 0, tint: f.it });
    // お腹の透け: 明るい空を背景にした淡い光
    g.globalAlpha = pa * 0.12 * f.sky.daylight;
    drawSprite(g, fr, x - 17, y - 9, { flip: this.dir < 0, tint: GLASS_LIGHT });
    if (f.sky.night > 0.1) {
      g.globalAlpha = pa * 0.3 * f.sky.night;
      drawSprite(g, fr, x - 17, y - 8, { flip: this.dir < 0, tint: NIGHT_T });
    }
    g.globalAlpha = 1;
    this.rects = [{ x: x - 17 + (this.dir < 0 ? 0 : 4), y: y - 8, w: 30, h: 17 }];
  }
}

/* ───────── 4. カタツムリ ───────── */
class Snail extends Creature {
  id: SpeciesId = 'snail'; slot: Slot = 'glass';
  x = 120; dir = 1; trail: [number, number][] = [];
  /** ブロック塀の笠木の上面 (這う足の行)。雪がたまる日は出ない */
  static readonly FOOT = 142;
  protected tick(f: FrameCtx) {
    this.x += this.dir * 1.9 * f.dt;
    if (this.x > 176) this.dir = -1;
    if (this.x < 100) this.dir = 1;
    const last = this.trail[this.trail.length - 1];
    if (!last || Math.abs(last[0] - this.x) >= 1) {
      this.trail.push([Math.round(this.x), 0]);
      if (this.trail.length > 60) this.trail.shift();
    }
  }
  draw(f: FrameCtx) {
    const { g } = f;
    const a = clamp(this.presence, 0, 1);
    const x = Math.round(this.x), y = Snail.FOOT - 6;     // スプライトの最下行 (輪郭) が笠木の上に乗る
    const dir = this.dir;
    // 落ち影: くっきりした 3 段 (笠木の上面と、その前面に落ちる)
    const shadow = (yy: number, x0: number, x1: number, al: number) => {
      g.fillStyle = `rgba(48,34,26,${(al * a).toFixed(3)})`; g.fillRect(x + x0 * dir - (dir < 0 ? x1 - x0 : 0), yy, x1 - x0, 1);
    };
    shadow(Snail.FOOT, -10, 11, 0.5); shadow(Snail.FOOT + 1, -9, 13, 0.4); shadow(Snail.FOOT + 2, -7, 12, 0.22);
    // 這った跡: 笠木の上にうっすら光る粘液の線
    g.fillStyle = '#eaf3ff';
    for (let i = 0; i < this.trail.length; i++) {
      g.globalAlpha = a * 0.34 * (i / this.trail.length);
      g.fillRect(this.trail[i][0] - (dir > 0 ? 10 : -9), Snail.FOOT - 1, 1, 1);
    }
    g.globalAlpha = a;
    drawSprite(g, SNAIL, x - 12, y - 8, { flip: dir < 0, tint: f.ot });
    g.globalAlpha = 1;
    this.rects = [{ x: x - 12, y: y - 8, w: 24, h: 16 }];
  }
}

/* ───────── 5. アマガエル ───────── */
class Frog extends Creature {
  id: SpeciesId = 'frog'; slot: Slot = 'outside';
  croakT = -10; next = 4; blinkT = -10;
  /** 飛び石 (手前から 2 つめ) の右はしにちょこんと座る */
  static readonly X = 144; static readonly FOOT = 181;
  protected tick(f: FrameCtx) {
    if (f.t > this.next && this.presence > 0.9) {
      if (Math.random() < 0.55) { this.croakT = f.t; hooks.onVoice('frog'); } else this.blinkT = f.t;
      this.next = f.t + 3 + Math.random() * 6;
    }
  }
  draw(f: FrameCtx) {
    const { g, t } = f;
    const e = easeOut(this.presence);
    const croaking = t - this.croakT < 0.7 && Math.floor((t - this.croakT) * 8) % 2 === 0;
    const breath = Math.floor(t * 0.9) % 3 === 0 && (t * 0.9) % 1 < 0.35;
    const blinking = t - this.blinkT < 0.15;
    const fr = blinking ? FROG[2] : croaking || breath ? FROG[1] : FROG[0];
    let y = Frog.FOOT - 11 + (1 - e) * 8;
    const pk = this.poked(f, 0.45);
    const hop = pk >= 0 ? Math.sin(pk * Math.PI) * 6 : 0;
    y -= hop;
    const x = Frog.X, a = clamp(this.presence * 1.5, 0, 1);
    // 接地の落ち影 (濡れた石の上。ジャンプ中は小さく薄く)
    const k = 1 - hop / 8;
    g.fillStyle = `rgba(24,36,48,${(0.5 * a * k).toFixed(3)})`; g.fillRect(x + 3, Frog.FOOT + 1, 16, 1);
    g.fillStyle = `rgba(24,36,48,${(0.36 * a * k).toFixed(3)})`; g.fillRect(x + 4, Frog.FOOT + 2, 16, 1);
    g.fillStyle = `rgba(24,36,48,${(0.2 * a * k).toFixed(3)})`; g.fillRect(x + 6, Frog.FOOT + 3, 12, 1);
    g.globalAlpha = a;
    drawSprite(g, fr, x, y, { tint: f.ot });
    g.globalAlpha = 1;
    this.rects = [{ x: x + 1, y: Math.round(y), w: 22, h: 13 }];
  }
}

/* ───────── 6. 光るキノコ ───────── */
class Mushroom extends Creature {
  id: SpeciesId = 'glowing_mushroom'; slot: Slot = 'outside';
  private items: [Sprite, number, number][] = [[MUSH[0], 301, 179], [MUSH[1], 289, 182], [MUSH[2], 314, 184]];
  draw(f: FrameCtx) {
    const { g, t } = f;
    const e = easeOut(this.presence);
    const pulse = 0.8 + 0.2 * Math.sin(t * 2.1);
    this.rects = [];
    this.items.forEach(([s, x, y], i) => {
      const k = clamp(e * 1.4 - i * 0.2, 0, 1);
      const yy = y + Math.round((1 - k) * s.h);
      g.save();
      g.beginPath(); g.rect(x - 2, y - 14, s.w + 4, 203 - y); g.clip();
      g.globalAlpha = clamp(k * 1.6, 0, 1);
      drawSprite(g, s, x, yy);
      g.restore();
      glow(g, x + s.w / 2, y + 3, 12 + s.w, '90,255,215', 0.2 * pulse * k);
      // 周りの芝に落ちる反射光
      flatGlow(g, x + s.w / 2, y + s.h - 1, 26 + s.w, 6, '70,255,200', 0.2 * pulse * k);
      this.rects.push({ x, y: yy, w: s.w, h: s.h });
    });
    // 照らされた草の葉先
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 14; i++) {
      const gx = 270 + hash(i * 4.3) * 62, gy = 180 + hash(i * 2.1) * 8;
      const d = Math.hypot(gx - 302, (gy - 184) * 3) / 34;
      g.globalAlpha = clamp(1 - d, 0, 1) * 0.55 * pulse * e;
      g.fillStyle = '#7dffd0'; g.fillRect(Math.round(gx), Math.round(gy), 1, 2);
    }
    g.restore();
    // 胞子
    g.fillStyle = '#b8fff0';
    for (let i = 0; i < 9; i++) {
      const ph = (t * 0.18 + i / 9) % 1;
      const x = 290 + hash(i * 3.3) * 30 + Math.sin(t * 0.9 + i * 2) * 4;
      const y = 182 - ph * 34;
      g.globalAlpha = Math.sin(ph * Math.PI) * 0.8 * e;
      g.fillRect(Math.round(x), Math.round(y), 1, 1);
    }
    g.globalAlpha = 1;
  }
}

/* ───────── 7. 綿毛の精霊 ───────── */
class FluffSpirit extends Creature {
  id: SpeciesId = 'fluff_spirit'; slot: Slot = 'outside';
  x = -20; y = 60; baseY = 60; burst = -10;
  protected tick(f: FrameCtx) {
    const sp = 12 + f.vis.wind * 4.5;
    this.x += sp * f.dt;
    if (this.x > BW + 24) { this.x = -24; this.baseY = 34 + Math.random() * 80; }
    this.y = this.baseY + Math.sin(f.t * 1.3) * 7 + Math.sin(f.t * 0.5) * 4;
  }
  poke(t: number) { super.poke(t); }
  draw(f: FrameCtx) {
    const { g, t } = f;
    const x = Math.round(this.x), y = Math.round(this.y);
    const a = clamp(this.presence * 1.4, 0, 1);
    const spark = (this.presence > 0.6 ? 1 : 0);
    g.globalAlpha = a;
    // 綿毛 (放射状のスポーク) + 顔のある芯
    const W = f.ot.c('#ffffff'), W2 = f.ot.c('#e4edfb');
    const n = 22;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + Math.sin(t * 0.9) * 0.05;
      for (let r = 4; r <= 8; r++) {
        g.fillStyle = r > 6 ? W : W2;
        g.fillRect(Math.round(x + Math.cos(ang) * r), Math.round(y + Math.sin(ang) * r), 1, 1);
      }
      g.fillStyle = W;
      const tip = 9 + (i % 2);
      g.fillRect(Math.round(x + Math.cos(ang) * tip), Math.round(y + Math.sin(ang) * tip), 1, 1);
    }
    g.fillStyle = W; disc(g, x, y, 4);
    g.fillStyle = f.ot.c('#f3e6c6'); g.fillRect(x - 2, y + 3, 5, 1);
    g.fillStyle = '#3a2a2a'; g.fillRect(x - 2, y - 1, 1, 2); g.fillRect(x + 2, y - 1, 1, 2);
    g.fillStyle = '#ffa8b4'; g.fillRect(x - 3, y + 1, 1, 1); g.fillRect(x + 3, y + 1, 1, 1);
    g.fillStyle = '#3a2a2a'; g.fillRect(x, y + 1, 1, 1);
    const leg = Math.floor(t * 4) % 2;
    g.fillStyle = f.ot.c('#d8c8a0'); g.fillRect(x - 1, y + 10, 1, 2 + leg); g.fillRect(x + 1, y + 10, 1, 3 - leg);
    g.globalAlpha = 1;
    if (spark && Math.floor(t * 6) % 3 === 0) {
      g.fillStyle = '#fff'; g.globalAlpha = 0.6;
      g.fillRect(x - 14 - Math.floor(hash(Math.floor(t * 6)) * 6), y + Math.floor(hash(Math.floor(t * 6) + 1) * 10) - 4, 1, 1);
      g.globalAlpha = 1;
    }
    this.rects = [{ x: x - 11, y: y - 11, w: 23, h: 25 }];
  }
}

/* ───────── 8. 霜の妖精 ───────── */
class FrostFairy extends Creature {
  id: SpeciesId = 'frost_fairy'; slot: Slot = 'glass';
  draw(f: FrameCtx) {
    const { g, t } = f;
    const e = easeOut(this.presence);
    const x = 40 + Math.sin(t * 0.7) * 3, y = 150 + Math.sin(t * 1.3) * 3 - (1 - e) * 6;
    const fr = FAIRY[Math.floor(t * 2.2) % 2];
    glow(g, x, y + 8, 28, '170,225,255', 0.32 * e);
    g.globalAlpha = clamp(this.presence * 1.4, 0, 1);
    drawSprite(g, fr, Math.round(x - 8), Math.round(y - 9));
    g.globalAlpha = 1;
    // きらきら
    for (let i = 0; i < 7; i++) {
      const ph = (t * 0.7 + i / 7) % 1;
      const sx = x + Math.sin(i * 2.3 + t) * 14, sy = y - 6 + ph * 28;
      g.globalAlpha = Math.sin(ph * Math.PI) * e;
      g.fillStyle = i % 2 ? '#ffffff' : '#bfe6ff';
      g.fillRect(Math.round(sx), Math.round(sy), 1, 1);
      if (i % 3 === 0) { g.fillRect(Math.round(sx) - 1, Math.round(sy), 3, 1); g.fillRect(Math.round(sx), Math.round(sy) - 1, 1, 3); }
    }
    g.globalAlpha = 1;
    this.rects = [{ x: Math.round(x - 9), y: Math.round(y - 10), w: 18, h: 20 }];
  }
}

/* ───────── 9. ホタル ───────── */
class Firefly extends Creature {
  id: SpeciesId = 'firefly'; slot: Slot = 'outside';
  private n = 9;
  private fl = Array.from({ length: 9 }, (_, i) => ({
    x: 50 + hash(i * 3.1) * 290, y: 112 + hash(i * 5.7) * 58, vx: 0, vy: 0, ph: hash(i * 1.3) * 6.28, sp: 0.5 + hash(i * 9.1) * 0.5,
  }));
  protected tick(f: FrameCtx) {
    const t = f.t, dt = f.dt;
    this.fl.forEach((o, i) => {
      o.vx += (noise1(t * 0.35 + i * 7.1, 2) - 0.5) * 30 * dt - (o.x - 190) * 0.0008;
      o.vy += (noise1(t * 0.4 + i * 3.7, 5) - 0.5) * 24 * dt;
      o.vx = clamp(o.vx, -9, 9); o.vy = clamp(o.vy, -6, 6);
      o.x += o.vx * dt * o.sp; o.y += o.vy * dt * o.sp;
      if (o.y < 104) o.vy += 12 * dt; if (o.y > 176) o.vy -= 12 * dt;
      if (o.x < 22) o.vx += 14 * dt; if (o.x > 362) o.vx -= 14 * dt;
    });
  }
  draw(f: FrameCtx) {
    const { g, t } = f;
    this.rects = [];
    const count = Math.round(this.presence * this.n);
    for (let i = 0; i < count; i++) {
      const o = this.fl[i];
      const pulse = Math.pow(Math.max(0, Math.sin(t * 1.5 * o.sp + o.ph)), 3);
      const b = 0.2 + 0.8 * pulse;
      const x = Math.round(o.x), y = Math.round(o.y);
      glow(g, x, y, 9, '200,255,90', 0.5 * b);
      // 近くの地面と塀に落ちる淡い反射光 (高さが低いほど強い)
      const gy = clamp(y + 12, 160, 188);
      const near = clamp(1 - (gy - y) / 40, 0.15, 1);
      flatGlow(g, x, gy, 20, 5, '170,255,80', 0.2 * b * near);
      if (y > 112 && y < 156) flatGlow(g, x, 148, 16, 8, '190,255,110', 0.12 * b);
      g.globalAlpha = Math.min(1, b + 0.2);
      g.fillStyle = b > 0.6 ? '#f4ffa0' : '#cfe85a';
      g.fillRect(x, y, 1, 1);
      if (b > 0.55) { g.fillRect(x - 1, y, 3, 1); g.fillRect(x, y - 1, 1, 3); }
      g.fillStyle = '#5a6a30'; g.globalAlpha = 0.6;
      g.fillRect(x - 1, y + 1, 1, 1);
      g.globalAlpha = 1;
      this.rects.push({ x: x - 5, y: y - 5, w: 10, h: 10 });
    }
  }
}

/* ───────── 10. ミミズク ───────── */
class SleepyOwl extends Creature {
  id: SpeciesId = 'sleepy_owl'; slot: Slot = 'front';
  draw(f: FrameCtx) {
    const { g, t } = f;
    const e = easeOut(this.presence);
    const frame = Math.floor(t / 1.5) % 2;
    const sp = OWL[frame];
    const x = 331;
    let y = SILL_Y - sp.h + 1 - (1 - e) * 40;
    const pk = this.poked(f, 0.8);
    if (pk >= 0) y -= Math.sin(pk * Math.PI) * 3;
    const sway = Math.round(Math.sin(t * 0.6) * 0.6);
    g.globalAlpha = clamp(this.presence * 1.6, 0, 1);
    drawSprite(g, sp, x + sway, y, { tint: f.ot });
    g.globalAlpha = 1;
    // Zzz
    for (let i = 0; i < 3; i++) {
      const ph = (t * 0.28 + i / 3) % 1;
      const zx = x + 15 + ph * 10 + Math.sin(ph * 6 + i) * 2, zy = y - 2 - ph * 24;
      g.globalAlpha = Math.sin(ph * Math.PI) * 0.9 * e;
      g.fillStyle = '#dfe8ff';
      const big = ph > 0.4;
      if (big) { g.fillRect(Math.round(zx), Math.round(zy), 5, 1); g.fillRect(Math.round(zx) + 3, Math.round(zy) + 1, 1, 1); g.fillRect(Math.round(zx) + 2, Math.round(zy) + 2, 1, 1); g.fillRect(Math.round(zx) + 1, Math.round(zy) + 3, 1, 1); g.fillRect(Math.round(zx), Math.round(zy) + 4, 5, 1); }
      else { g.fillRect(Math.round(zx), Math.round(zy), 3, 1); g.fillRect(Math.round(zx) + 1, Math.round(zy) + 1, 1, 1); g.fillRect(Math.round(zx), Math.round(zy) + 2, 3, 1); }
    }
    g.globalAlpha = 1;
    this.rects = [{ x: x + sway, y: Math.round(y), w: sp.w, h: sp.h }];
  }
}

/* ───────── 11. 虹の蝶 ───────── */
class RainbowButterfly extends Creature {
  id: SpeciesId = 'rainbow_butterfly'; slot: Slot = 'front';
  mode: 'fly' | 'rest' = 'fly'; until = 8; x = 70; y = 168; restX = PLANT.x - 12; restY = 176;
  private sparks: { x: number; y: number; t0: number; h: number }[] = [];
  private lastSpark = 0;
  protected tick(f: FrameCtx) {
    const t = f.t;
    if (t > this.until) {
      this.mode = this.mode === 'fly' ? 'rest' : 'fly';
      this.until = t + (this.mode === 'fly' ? 8 + Math.random() * 6 : 4 + Math.random() * 4);
    }
    const fx = PLANT.x + 14 + 24 * Math.sin(t * 0.55) + 7 * Math.sin(t * 1.7), fy = 164 + 14 * Math.sin(t * 0.83 + 1) + 4 * Math.sin(t * 2.3);
    const tx = this.mode === 'fly' ? fx : this.restX, ty = this.mode === 'fly' ? fy : this.restY;
    const k = 1 - Math.exp(-f.dt * (this.mode === 'fly' ? 3 : 2));
    this.x += (tx - this.x) * k; this.y += (ty - this.y) * k;
    if (this.mode === 'fly' && t - this.lastSpark > 0.18) {
      this.lastSpark = t;
      this.sparks.push({ x: this.x, y: this.y + 2, t0: t, h: Math.random() * 360 });
      if (this.sparks.length > 14) this.sparks.shift();
    }
  }
  draw(f: FrameCtx) {
    const { g, t } = f;
    const e = easeOut(this.presence);
    const flapHz = this.mode === 'fly' ? 7 : 1.6;
    const open = Math.abs(Math.cos(t * flapHz * Math.PI * 0.5));
    const wing = 1 + Math.round(open * 5);
    const x = Math.round(this.x), y = Math.round(this.y);
    g.globalAlpha = clamp(this.presence * 1.4, 0, 1);
    // 光の粒
    for (const s of this.sparks) {
      const age = t - s.t0;
      if (age > 1.2) continue;
      g.globalAlpha = (1 - age / 1.2) * 0.8 * e;
      g.fillStyle = `hsl(${(s.h + age * 120) % 360},60%,78%)`;
      g.fillRect(Math.round(s.x), Math.round(s.y + age * 6), 1, 1);
    }
    g.globalAlpha = clamp(this.presence * 1.4, 0, 1);
    glow(g, x, y, 16, '255,236,250', 0.09 * e);
    // はね: 彩度を抑えた虹色。付け根→縁で色相と明度が変わり、縁は濃い輪郭、半透明で背景が透ける
    const amb = f.ot.m;
    const br = 0.5 + 0.5 * ((amb[0] + amb[1] + amb[2]) / 3);
    const baseA = clamp(this.presence * 1.4, 0, 1);
    for (let side = -1; side <= 1; side += 2) {
      for (let r = 0; r < 8; r++) {
        const upper = r < 5;
        const w = upper ? wing - (r > 2 ? Math.round((r - 2) * 0.6) : 0) : Math.max(1, Math.round(wing * 0.6));
        if (w <= 0) continue;
        const hue0 = (r * 38 + t * 40 + (side > 0 ? 20 : 0)) % 360;
        for (let c = 0; c < w; c++) {
          const edge = c === w - 1 || r === 0 || r === 7;
          const k = w > 1 ? c / (w - 1) : 0;
          const hue = (hue0 + k * 46) % 360;
          const col = edge
            ? `hsl(${hue},38%,${Math.round(36 * br)}%)`
            : `hsl(${hue},${Math.round(54 - k * 8)}%,${Math.round((upper ? 76 : 70) * br - k * 8)}%)`;
          g.globalAlpha = baseA * (edge ? 0.9 : 0.62 + (1 - k) * 0.2);
          g.fillStyle = col;
          g.fillRect(side > 0 ? x + 1 + c : x - 1 - c, y - 4 + r, 1, 1);
        }
        if (w >= 3) { g.globalAlpha = baseA * 0.55; g.fillStyle = `hsl(${hue0},70%,92%)`; g.fillRect(side > 0 ? x + 1 : x - 1, y - 4 + r, 1, 1); }
      }
    }
    g.globalAlpha = baseA;
    g.fillStyle = '#3d2d52'; g.fillRect(x, y - 3, 1, 7);
    g.fillRect(x - 1, y - 5, 1, 1); g.fillRect(x + 1, y - 5, 1, 1);
    g.globalAlpha = 1;
    this.rects = [{ x: x - 9, y: y - 9, w: 19, h: 19 }];
  }
}

/* ───────── 12. 空の精霊クラゲ ───────── */
class AuroraJelly extends Creature {
  id: SpeciesId = 'aurora_jelly'; slot: Slot = 'outside';
  draw(f: FrameCtx) {
    const { g, t } = f;
    const e = easeOut(this.presence);
    const cx = 150 + Math.sin(t * 0.13) * 70 + Math.sin(t * 0.37) * 8;
    const cy = 42 + Math.sin(t * 0.5) * 6 + Math.sin(t * 0.21) * 4 - (1 - e) * 24;
    const pulse = Math.sin(t * 1.8);
    const rx = 12 + pulse * 1.6, ry = 8.5 - pulse * 1.4;
    glow(g, cx, cy + 4, 42, '120,255,200', 0.2 * e);
    glow(g, cx, cy + 6, 30, '190,120,255', 0.12 * e);
    // 触手
    for (let i = 0; i < 7; i++) {
      const bx = cx - 9 + i * 3;
      const len = 14 + (i % 3) * 5 + pulse * 2;
      for (let k = 0; k < len; k++) {
        const x = bx + Math.sin(t * 2.2 + k * 0.35 + i) * (1 + k * 0.1);
        g.globalAlpha = (1 - k / len) * 0.75 * e;
        g.fillStyle = `hsl(${170 + k * 4 + i * 8},90%,${70 - k}%)`;
        g.fillRect(Math.round(x), Math.round(cy + ry * 0.4 + k), 1, 1);
      }
    }
    // 傘
    for (let dy = -Math.ceil(ry); dy <= 2; dy++) {
      const q = dy <= 0 ? Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry))) : 1 - dy * 0.22;
      const hw = Math.round(rx * q);
      for (let dx = -hw; dx <= hw; dx++) {
        const nx = dx / rx, ny = dy / ry;
        const hue = 150 + 100 * (0.5 + 0.5 * Math.sin(nx * 2.4 + t * 1.1)) + ny * 30;
        const edge = Math.abs(dx) >= hw - 1 || dy === -Math.ceil(ry);
        g.globalAlpha = (edge ? 0.95 : 0.55 + 0.2 * Math.sin(nx * 5 + t * 2)) * e;
        g.fillStyle = `hsl(${hue % 360},88%,${edge ? 78 : 60}%)`;
        g.fillRect(Math.round(cx + dx), Math.round(cy + dy), 1, 1);
      }
    }
    g.globalAlpha = 0.9 * e; g.fillStyle = '#ffffff';
    g.fillRect(Math.round(cx - 4), Math.round(cy - ry + 2), 2, 1); g.fillRect(Math.round(cx - 5), Math.round(cy - ry + 3), 1, 1);
    // 光の粒
    for (let i = 0; i < 8; i++) {
      const ph = (t * 0.25 + i / 8) % 1;
      g.globalAlpha = Math.sin(ph * Math.PI) * 0.8 * e;
      g.fillStyle = i % 2 ? '#b8ffe8' : '#e0c8ff';
      g.fillRect(Math.round(cx - 18 + hash(i * 4.2) * 36), Math.round(cy + 8 + ph * 30), 1, 1);
    }
    g.globalAlpha = 1;
    this.rects = [{ x: Math.round(cx - rx - 2), y: Math.round(cy - ry - 2), w: Math.round(rx * 2 + 5), h: Math.round(ry + 34) }];
  }
}

/* ───────── マネージャー ───────── */
export class CreatureManager {
  private base: Creature[] = [
    new FluffSpirit(), new AuroraJelly(), new Firefly(), new Frog(), new Mushroom(), new Clover(),
    new Gecko(), new Snail(), new FrostFairy(),
    new Sparrow(), new SleepyOwl(), new RainbowButterfly(),
  ];
  list: Creature[] = this.base;
  hover: { c: Creature; r: Rect } | null = null;
  private prefCode = -1;

  /** いま居る都道府県のご当地要素に入れ替える */
  setLocals(code: number, locals: Creature[]) {
    if (code === this.prefCode) return;
    this.prefCode = code;
    this.hover = null;
    this.list = [...locals, ...this.base];
  }

  update(f: FrameCtx) {
    for (const c of this.list) {
      c.want = c.cond ? c.cond(f) : SPECIES_BY_ID[c.id].cond(f.w);
      c.step(f);
    }
  }
  drawSlot(f: FrameCtx, slot: Slot) {
    for (const c of this.list) if (c.slot === slot && c.visible) c.draw(f);
  }
  /** 手前 (front → glass → outside) から順に判定 */
  hit(x: number, y: number, pad = 3): { c: Creature; r: Rect } | null {
    const order: Slot[] = ['front', 'glass', 'outside'];
    for (const s of order) {
      for (let i = this.list.length - 1; i >= 0; i--) {
        const c = this.list[i];
        if (c.slot !== s) continue;
        const r = c.hitTest(x, y, pad);
        if (r) return { c, r };
      }
    }
    return null;
  }
  /** ホバー中の強調: やわらかい光のにじみ + 半ドット幅の細いブラケット (世界観を壊さない程度) */
  drawHover(f: FrameCtx) {
    const h = this.hover;
    if (!h || !h.c.interactive) return;
    const { g, t } = f;
    const r = h.r;
    const pulse = 0.5 + 0.5 * Math.sin(t * 4.2);
    const x0 = r.x - 2, y0 = r.y - 2, x1 = r.x + r.w + 2, y1 = r.y + r.h + 2;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    glow(g, cx, cy, Math.max(x1 - x0, y1 - y0) * (0.75 + pulse * 0.08), '255,240,190', 0.14 + pulse * 0.05);
    g.globalAlpha = 0.5 + 0.3 * pulse;
    g.fillStyle = '#fff6c8';
    const L = 3.5, T = 0.5;
    for (const [px, py, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]] as [number, number, number, number][]) {
      g.fillRect(sx > 0 ? px : px - L, sy > 0 ? py : py - T, L, T);
      g.fillRect(sx > 0 ? px : px - T, sy > 0 ? py : py - L, T, L);
    }
    g.globalAlpha = 1;
  }
}
