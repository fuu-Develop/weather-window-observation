import { FrameCtx } from './core';

interface P { x: number; y: number; vx: number; vy: number; life: number; max: number; c: string; big: boolean }
interface Ring { x: number; y: number; t0: number; c: string }

/** 発見演出: 小さな光の粒子とリング */
export class Sparkles {
  private ps: P[] = [];
  private rings: Ring[] = [];
  burst(x: number, y: number, first: boolean, t: number) {
    const n = first ? 38 : 10;
    const cols = ['#fff6c8', '#ffe58a', '#ffffff', '#bfeaff', '#ffc4e0'];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = (first ? 22 : 12) + Math.random() * (first ? 52 : 24);
      this.ps.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 14, life: 0, max: 0.8 + Math.random() * 0.9,
        c: cols[Math.floor(Math.random() * cols.length)], big: Math.random() < 0.3,
      });
    }
    this.rings.push({ x, y, t0: t, c: '#fff6c8' });
    if (first) this.rings.push({ x, y, t0: t + 0.15, c: '#bfeaff' });
  }
  draw(f: FrameCtx) {
    const { g, dt, t } = f;
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      const e = (t - r.t0) / 0.7;
      if (e < 0) continue;
      if (e > 1) { this.rings.splice(i, 1); continue; }
      const rad = 4 + e * 26;
      g.globalAlpha = (1 - e) * 0.9;
      g.fillStyle = r.c;
      const n = Math.round(rad * 1.6);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + e;
        if (k % 2) continue;
        g.fillRect(Math.round(r.x + Math.cos(a) * rad), Math.round(r.y + Math.sin(a) * rad), 1, 1);
      }
    }
    for (let i = this.ps.length - 1; i >= 0; i--) {
      const p = this.ps[i];
      p.life += dt;
      if (p.life > p.max) { this.ps.splice(i, 1); continue; }
      p.vx *= 1 - dt * 1.8; p.vy = p.vy * (1 - dt * 1.8) - dt * 6;
      p.x += p.vx * dt; p.y += p.vy * dt;
      const k = 1 - p.life / p.max;
      g.globalAlpha = Math.min(1, k * 1.5);
      g.fillStyle = p.c;
      const x = Math.round(p.x), y = Math.round(p.y);
      g.fillRect(x, y, 1, 1);
      if (p.big && k > 0.4) { g.fillRect(x - 1, y, 3, 1); g.fillRect(x, y - 1, 1, 3); }
    }
    g.globalAlpha = 1;
  }
}
