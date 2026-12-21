import { SpeciesId } from './data/species';
import { clamp, smooth } from './util';
import { World } from './types';
import { Vis } from './scene/core';

type Voice = { osc: OscillatorNode; gain: GainNode };

/** Web Audio API だけで作る環境音 (外部音源ファイルなし) */
export class AmbientAudio {
  ctx: AudioContext | null = null;
  enabled = false;
  volume = 0.6;
  private master!: GainNode;
  private muffle!: BiquadFilterNode;
  private pink!: AudioBuffer; private white!: AudioBuffer; private brown!: AudioBuffer;
  private rainGain!: GainNode; private rainHiss!: GainNode; private rainRoar!: GainNode;
  private windGain!: GainNode; private windFilt!: BiquadFilterNode; private whistleGain!: GainNode;
  private insectBus!: GainNode; private birdBus!: GainNode; private dropBus!: GainNode;
  private insects: Voice[] = [];
  private level = { rain: 0, insect: 0, bird: 0 };
  private timers: number[] = [];

  get supported() { return typeof window !== 'undefined' && !!(window.AudioContext || (window as any).webkitAudioContext); }

  /** ユーザー操作の中で呼ぶ (自動再生ポリシー対策) */
  async enable(on: boolean) {
    this.enabled = on;
    if (on) {
      if (!this.ctx) this.init();
      if (this.ctx && this.ctx.state !== 'running') { try { await this.ctx.resume(); } catch { /* ignore */ } }
    }
    this.applyMaster();
  }
  setVolume(v: number) { this.volume = clamp(v, 0, 1); this.applyMaster(); }
  private applyMaster() {
    if (!this.ctx) return;
    const target = this.enabled ? Math.pow(this.volume, 1.6) * 0.9 : 0;
    this.master.gain.setTargetAtTime(target, this.ctx.currentTime, 0.35);
  }

  private mkBuffers(ctx: AudioContext) {
    const sr = ctx.sampleRate, n = sr * 5, fade = Math.floor(sr * 0.5);
    const w = new Float32Array(n), p = new Float32Array(n), b = new Float32Array(n);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < n; i++) {
      const x = Math.random() * 2 - 1;
      w[i] = x;
      b0 = 0.99886 * b0 + x * 0.0555179; b1 = 0.99332 * b1 + x * 0.0750759; b2 = 0.969 * b2 + x * 0.153852;
      b3 = 0.8665 * b3 + x * 0.3104856; b4 = 0.55 * b4 + x * 0.5329522; b5 = -0.7616 * b5 - x * 0.016898;
      p[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + x * 0.5362) * 0.11; b6 = x * 0.115926;
      last = (last + 0.02 * x) / 1.02; b[i] = last * 3.5;
    }
    // 末尾をクロスフェードして、ループの継ぎ目のクリックを防ぐ
    const mk = (src: Float32Array) => {
      const buf = ctx.createBuffer(1, n - fade, sr);
      const d = buf.getChannelData(0);
      for (let i = 0; i < n - fade; i++) d[i] = src[i];
      for (let i = 0; i < fade; i++) { const k = i / fade; d[i] = src[i] * k + src[n - fade + i] * (1 - k); }
      return buf;
    };
    this.white = mk(w); this.pink = mk(p); this.brown = mk(b);
  }
  private loopNoise(buf: AudioBuffer, dest: AudioNode, chain: AudioNode[] = []) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    let node: AudioNode = src;
    for (const n of chain) { node.connect(n); node = n; }
    node.connect(dest);
    src.start(0, Math.random() * 3);
    return src;
  }

  private init() {
    if (!this.supported) return;
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    const ctx: AudioContext = new AC();
    this.ctx = ctx;
    this.mkBuffers(ctx);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.3;
    this.master = ctx.createGain(); this.master.gain.value = 0;
    this.muffle = ctx.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 18000;
    this.muffle.connect(this.master); this.master.connect(comp); comp.connect(ctx.destination);

    const mkGain = (v = 0) => { const g = ctx.createGain(); g.gain.value = v; g.connect(this.muffle); return g; };
    const bp = (f: number, q: number, type: BiquadFilterType = 'bandpass') => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };

    // 雨: ピンクノイズ (バンドパス) + 高域のしゃー音 + 低いごう音
    this.rainGain = mkGain();
    this.loopNoise(this.pink, this.rainGain, [bp(2400, 0.45), bp(9000, 0.5, 'lowpass')]);
    this.rainHiss = mkGain();
    this.loopNoise(this.white, this.rainHiss, [bp(6200, 0.7, 'highpass')]);
    this.rainRoar = mkGain();
    this.loopNoise(this.brown, this.rainRoar, [bp(520, 0.7, 'lowpass')]);
    this.dropBus = mkGain(0.5);

    // 風: ブラウンノイズ (うねるバンドパス) + 強風時のヒュー音
    this.windGain = mkGain();
    this.windFilt = bp(420, 1.1);
    this.loopNoise(this.brown, this.windGain, [this.windFilt]);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.13;
    const lfoG = ctx.createGain(); lfoG.gain.value = 160;
    lfo.connect(lfoG); lfoG.connect(this.windFilt.frequency); lfo.start();
    const lfo2 = ctx.createOscillator(); lfo2.frequency.value = 0.31;
    const lfo2G = ctx.createGain(); lfo2G.gain.value = 0.35;
    const gustG = ctx.createGain(); gustG.gain.value = 0.65;
    lfo2.connect(lfo2G); lfo2G.connect(gustG.gain); lfo2.start();
    // 風音量にガストをかける: windGain → gustG → muffle
    this.windGain.disconnect(); this.windGain.connect(gustG); gustG.connect(this.muffle);
    this.whistleGain = mkGain();
    const wh = bp(980, 16);
    this.loopNoise(this.white, this.whistleGain, [wh]);
    const wlfo = ctx.createOscillator(); wlfo.frequency.value = 0.22;
    const wlfoG = ctx.createGain(); wlfoG.gain.value = 140;
    wlfo.connect(wlfoG); wlfoG.connect(wh.frequency); wlfo.start();

    // 夜の虫: 高音の短いパルス
    this.insectBus = mkGain(0);
    [4100, 4780, 5450].forEach((f, i) => {
      const osc = ctx.createOscillator(); osc.type = 'sine'; osc.frequency.value = f;
      const vib = ctx.createOscillator(); vib.frequency.value = 5 + i; const vg = ctx.createGain(); vg.gain.value = 18;
      vib.connect(vg); vg.connect(osc.frequency); vib.start();
      const g = ctx.createGain(); g.gain.value = 0;
      osc.connect(g); g.connect(this.insectBus); osc.start();
      this.insects.push({ osc, gain: g });
      this.scheduleInsect(i, ctx.currentTime + 0.3 + i * 0.7);
    });
    this.birdBus = mkGain(0);

    this.timers.push(window.setInterval(() => this.tickDrops(), 120));
    this.timers.push(window.setInterval(() => this.tickBirds(), 700));
    this.timers.push(window.setInterval(() => this.tickInsects(), 400));
    this.applyMaster();
  }

  /* 虫: 3声部を独立にスケジュール */
  private nextInsect = [0, 0, 0];
  private scheduleInsect(i: number, at: number) { this.nextInsect[i] = at; this.tickInsects(); }
  private tickInsects() {
    const ctx = this.ctx; if (!ctx) return;
    const horizon = ctx.currentTime + 1.0;
    this.insects.forEach((v, i) => {
      let t = Math.max(this.nextInsect[i], ctx.currentTime);
      while (t < horizon) {
        const n = 3 + Math.floor(Math.random() * 3), period = 0.07 + i * 0.012;
        for (let k = 0; k < n; k++) {
          const s = t + k * period;
          v.gain.gain.setValueAtTime(0, s);
          v.gain.gain.linearRampToValueAtTime(0.1, s + 0.012);
          v.gain.gain.linearRampToValueAtTime(0, s + period * 0.7);
        }
        t += n * period + 0.35 + Math.random() * 1.6;
      }
      this.nextInsect[i] = t;
    });
  }

  /* 窓に当たる雨粒 */
  private dropRate = 0;
  private tickDrops() {
    const ctx = this.ctx; if (!ctx || !this.enabled || this.dropRate < 0.05) return;
    const n = Math.random() < this.dropRate * 0.9 ? 1 + (Math.random() < this.dropRate * 0.4 ? 1 : 0) : 0;
    for (let i = 0; i < n; i++) {
      const t = ctx.currentTime + Math.random() * 0.1;
      const f = 700 + Math.random() * 2200;
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.55, t + 0.05);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05 + Math.random() * 0.05, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      o.connect(g); g.connect(this.dropBus); o.start(t); o.stop(t + 0.09);
    }
  }

  /* 朝昼の小鳥 */
  private tickBirds() {
    const ctx = this.ctx; if (!ctx || !this.enabled || this.level.bird < 0.05) return;
    if (Math.random() > 0.35 * this.level.bird) return;
    const t0 = ctx.currentTime + 0.05;
    const base = 2800 + Math.random() * 1400;
    const notes = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < notes; i++) {
      const t = t0 + i * (0.11 + Math.random() * 0.04);
      this.tone(base * (1 + (Math.random() - 0.3) * 0.25), base * (1.25 + Math.random() * 0.3), 0.07, 'sine', 0.05 * this.level.bird, t, this.birdBus);
    }
  }

  private tone(f0: number, f1: number, dur: number, type: OscillatorType, vol: number, when: number, dest?: AudioNode, attack = 0.006) {
    const ctx = this.ctx; if (!ctx) return;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, when); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), when + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when); g.gain.linearRampToValueAtTime(vol, when + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g); g.connect(dest ?? this.muffle); o.start(when); o.stop(when + dur + 0.05);
  }

  /** 天気・時間帯に合わせて各レイヤーをクロスフェード */
  update(w: World, vis: Vis, night: number) {
    const ctx = this.ctx; if (!ctx) return;
    const T = (p: AudioParam, v: number, tc = 1.4) => p.setTargetAtTime(v, ctx.currentTime, tc);
    const rain = clamp(vis.rain, 0, 1);
    T(this.rainGain.gain, rain * 0.5);
    T(this.rainHiss.gain, rain * 0.07);
    T(this.rainRoar.gain, Math.pow(rain, 2) * 0.55);
    this.dropRate = rain;
    T(this.dropBus.gain, 0.5 + rain * 0.2);

    const wn = clamp(w.wind / 14, 0, 1.4);
    const eff = clamp(vis.wind / 14, 0, 1.4);
    T(this.windGain.gain, 0.04 + Math.pow(eff, 1.25) * 2.4);
    T(this.windFilt.frequency, 260 + eff * 520, 2);
    T(this.windFilt.Q, 0.8 + eff * 1.4, 2);
    T(this.whistleGain.gain, smooth(8, 16, vis.wind) * 0.06);

    const m = w.month;
    const season = m >= 6 && m <= 10 ? 1 : m === 5 || m === 11 ? 0.45 : 0;
    const warm = clamp((w.temp - 8) / 10, 0, 1);
    const insect = night * season * warm * (1 - rain * 0.9) * (1 - clamp(wn, 0, 1) * 0.8) * (1 - vis.snow) * 0.5;
    this.level.insect = insect;
    T(this.insectBus.gain, insect * 1.5, 2);

    const dayish = (w.band === 'morning' ? 1 : w.band === 'day' ? 0.7 : w.band === 'evening' ? 0.3 : 0);
    this.level.bird = dayish * (1 - rain) * (1 - clamp(wn * 1.2, 0, 1)) * (w.temp > -2 ? 1 : 0) * (1 - vis.snow * 0.8);
    T(this.birdBus.gain, 1);

    // 雪・霧は音をこもらせる
    const muff = 18000 - vis.snow * 13500 - vis.fog * 9000;
    T(this.muffle.frequency, Math.max(2500, muff), 1.5);
  }

  /** 遠雷 */
  thunder(delay: number, dist: number) {
    const ctx = this.ctx; if (!ctx || !this.enabled) return;
    const t = ctx.currentTime + delay;
    const dur = 3.2 + dist * 3.8;
    const src = ctx.createBufferSource(); src.buffer = this.brown; src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.setValueAtTime(640 - 360 * dist, t); lp.frequency.exponentialRampToValueAtTime(70, t + dur);
    const g = ctx.createGain();
    const peak = 0.95 - 0.55 * dist;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak * 0.7, t + 0.12 + dist * 0.4);
    // うねる
    let tt = t + 0.4;
    while (tt < t + dur * 0.85) {
      g.gain.linearRampToValueAtTime(peak * (0.35 + Math.random() * 0.65) * (1 - (tt - t) / dur), tt);
      tt += 0.25 + Math.random() * 0.5;
    }
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    src.connect(lp); lp.connect(g); g.connect(this.muffle);
    src.start(t, Math.random() * 3); src.stop(t + dur + 0.1);
    if (dist < 0.45) { // 近い雷は最初の「ビシッ」
      const n = ctx.createBufferSource(); n.buffer = this.white;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1400;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, t); ng.gain.linearRampToValueAtTime(0.35 * (1 - dist), t + 0.005); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      n.connect(hp); hp.connect(ng); ng.connect(this.muffle); n.start(t, Math.random() * 3); n.stop(t + 0.25);
    }
  }

  /** 発見の効果音 */
  chime() {
    const ctx = this.ctx; if (!ctx || !this.enabled) return;
    const t = ctx.currentTime + 0.02;
    [659.25, 830.61, 987.77, 1318.5].forEach((f, i) => {
      this.tone(f, f * 1.002, 1.1, 'triangle', 0.1, t + i * 0.085);
      this.tone(f * 2, f * 2.003, 0.7, 'sine', 0.035, t + i * 0.085);
    });
  }
  /** タップしたときの小さな声 */
  voice(id: SpeciesId) {
    const ctx = this.ctx; if (!ctx || !this.enabled) return;
    const t = ctx.currentTime + 0.01;
    switch (id) {
      case 'sparrow':
        this.tone(3600, 5000, 0.07, 'sine', 0.08, t); this.tone(3300, 4400, 0.1, 'sine', 0.08, t + 0.13); break;
      case 'frog':
        for (let i = 0; i < 2; i++) { this.tone(300, 170, 0.14, 'square', 0.035, t + i * 0.17); this.tone(600, 340, 0.14, 'sine', 0.03, t + i * 0.17); } break;
      case 'sleepy_owl':
        this.tone(330, 300, 0.9, 'sine', 0.1, t, undefined, 0.15); this.tone(330, 290, 0.8, 'sine', 0.1, t + 1.0, undefined, 0.15); break;
      case 'gecko':
        for (let i = 0; i < 4; i++) this.tone(2200, 1700, 0.04, 'square', 0.025, t + i * 0.09); break;
      case 'snail':
        this.tone(220, 330, 0.12, 'sine', 0.06, t); this.tone(330, 440, 0.14, 'sine', 0.05, t + 0.1); break;
      case 'clover':
        this.tone(880, 880, 0.35, 'triangle', 0.06, t); this.tone(1320, 1320, 0.3, 'sine', 0.03, t + 0.06); break;
      case 'glowing_mushroom':
        this.tone(300, 600, 0.12, 'sine', 0.08, t); this.tone(420, 760, 0.12, 'sine', 0.06, t + 0.12); break;
      case 'fluff_spirit':
        this.tone(700, 1100, 0.3, 'sine', 0.05, t, undefined, 0.08); this.tone(1000, 1500, 0.25, 'sine', 0.04, t + 0.12, undefined, 0.06); break;
      case 'frost_fairy':
        [2093, 2637, 3136].forEach((f, i) => this.tone(f, f, 0.8, 'sine', 0.045, t + i * 0.07)); break;
      case 'firefly':
        this.tone(1500, 1800, 0.25, 'sine', 0.045, t, undefined, 0.06); break;
      case 'rainbow_butterfly':
        [1568, 1760, 1976, 2349, 2637].forEach((f, i) => this.tone(f, f, 0.5, 'triangle', 0.035, t + i * 0.06)); break;
      case 'aurora_jelly':
        this.tone(440, 880, 0.8, 'sine', 0.07, t, undefined, 0.2); this.tone(660, 1100, 0.9, 'sine', 0.04, t + 0.15, undefined, 0.2); break;
    }
  }
}
