import { SPECIES, SpeciesId } from '../data/species';
import { BAND_LABEL, LiveWeather, Override, TimeBand, WEATHER_LABEL, WeatherKind, World } from '../types';
import { bandMinutes, buildWorld } from '../world';
import { ICON } from '../gfx/sprites';
import { spriteToCanvas } from '../gfx/sprite';
import { fmtMinutes } from '../util';

export interface DebugApi {
  getOverride(): Override;
  setOverride(o: Override): void;
  getWorld(): World;
  getLive(): LiveWeather;
  getLat(): number;
  setTimelapse(on: boolean): void;
}

const KINDS: WeatherKind[] = ['clear', 'cloudy', 'rain', 'snow', 'thunder', 'fog'];
const BANDS: TimeBand[] = ['morning', 'day', 'evening', 'night'];
const SEASONS: [string, number][] = [['春', 4], ['夏', 7], ['秋', 10], ['冬', 1]];
const NEUTRAL = { temp: 18, pressure: 1013, wind: 2, humidity: 55 };

type NumKey = 'temp' | 'pressure' | 'wind' | 'humidity';
const SLIDERS: { key: NumKey; label: string; min: number; max: number; step: number; unit: string }[] = [
  { key: 'temp', label: '気温', min: -15, max: 40, step: 0.5, unit: '℃' },
  { key: 'pressure', label: '気圧', min: 960, max: 1040, step: 1, unit: 'hPa' },
  { key: 'wind', label: '風速', min: 0, max: 20, step: 0.5, unit: 'm/s' },
  { key: 'humidity', label: '湿度', min: 0, max: 100, step: 1, unit: '%' },
];

export function createDebug(root: HTMLElement, api: DebugApi) {
  const el = document.createElement('div');
  el.className = 'dbg';
  el.innerHTML = `
    <button class="dbg-tab" aria-expanded="false"><span class="dbg-caret">▸</span> シミュレーター<span class="dbg-state">LIVE</span></button>
    <div class="dbg-body" hidden>
      <button class="txt-btn live-btn">● ライブ(現実)に戻す</button>
      <div class="dbg-sec"><h5>天気</h5><div class="dbg-row wx-row"></div></div>
      <div class="dbg-sec"><h5>時刻 <span class="dbg-time"></span></h5>
        <div class="dbg-row band-row"></div>
        <input class="time-range" type="range" min="0" max="1439" step="5" />
        <label class="chk"><input type="checkbox" class="lapse" /> タイムラプス (1時間=3秒)</label>
      </div>
      <div class="dbg-sec"><h5>季節</h5><div class="dbg-row season-row"></div>
        <select class="month-sel" aria-label="月"></select>
      </div>
      <div class="dbg-sec sliders"></div>
      <div class="dbg-sec"><h5>出現条件プリセット <small>(● = 出現中)</small></h5><div class="dbg-grid preset-grid"></div></div>
    </div>`;
  root.appendChild(el);
  const $ = <T extends HTMLElement>(s: string) => el.querySelector(s) as T;
  const body = $('.dbg-body'), tab = $('.dbg-tab');
  tab.addEventListener('click', () => {
    body.hidden = !body.hidden;
    tab.setAttribute('aria-expanded', String(!body.hidden));
    $('.dbg-caret').textContent = body.hidden ? '▸' : '▾';
  });
  const patch = (p: Override) => api.setOverride({ ...api.getOverride(), ...p });

  $('.live-btn').addEventListener('click', () => { api.setOverride({}); api.setTimelapse(false); ($('.lapse') as HTMLInputElement).checked = false; });

  // 天気
  const wxBtns = new Map<WeatherKind, HTMLButtonElement>();
  for (const k of KINDS) {
    const b = document.createElement('button');
    b.className = 'chip'; b.title = WEATHER_LABEL[k];
    b.append(spriteToCanvas(ICON[k], 1), document.createTextNode(WEATHER_LABEL[k]));
    b.addEventListener('click', () => patch({ kind: k }));
    $('.wx-row').appendChild(b); wxBtns.set(k, b);
  }
  // 時刻
  const bandBtns = new Map<TimeBand, HTMLButtonElement>();
  for (const b of BANDS) {
    const btn = document.createElement('button');
    btn.className = 'chip'; btn.textContent = BAND_LABEL[b];
    btn.addEventListener('click', () => { const w = api.getWorld(); patch({ minutes: bandMinutes(b, w.sunrise, w.sunset) }); });
    $('.band-row').appendChild(btn); bandBtns.set(b, btn);
  }
  const range = $<HTMLInputElement>('.time-range');
  range.addEventListener('input', () => patch({ minutes: +range.value }));
  $<HTMLInputElement>('.lapse').addEventListener('change', (e) => {
    const on = (e.target as HTMLInputElement).checked;
    if (on && api.getOverride().minutes === undefined) patch({ minutes: Math.floor(api.getWorld().minutes) });
    api.setTimelapse(on);
  });
  // 季節
  const seasonBtns: [HTMLButtonElement, number[]][] = [];
  const seasonMonths: number[][] = [[3, 4, 5], [6, 7, 8], [9, 10, 11], [12, 1, 2]];
  SEASONS.forEach(([name, m], i) => {
    const b = document.createElement('button');
    b.className = 'chip'; b.textContent = name;
    b.addEventListener('click', () => patch({ month: m }));
    $('.season-row').appendChild(b); seasonBtns.push([b, seasonMonths[i]]);
  });
  const monthSel = $<HTMLSelectElement>('.month-sel');
  for (let m = 1; m <= 12; m++) { const o = document.createElement('option'); o.value = String(m); o.textContent = `${m}月`; monthSel.appendChild(o); }
  monthSel.addEventListener('change', () => patch({ month: +monthSel.value }));
  // スライダー
  const sl = new Map<NumKey, { input: HTMLInputElement; val: HTMLElement; row: HTMLElement }>();
  for (const s of SLIDERS) {
    const row = document.createElement('div');
    row.className = 'sl-row';
    row.innerHTML = `<button class="sl-reset" title="ライブ値に戻す">↺</button><span class="sl-l">${s.label}</span><input type="range" min="${s.min}" max="${s.max}" step="${s.step}"><span class="sl-v"></span>`;
    const input = row.querySelector('input') as HTMLInputElement;
    input.addEventListener('input', () => patch({ [s.key]: +input.value } as Override));
    row.querySelector('.sl-reset')!.addEventListener('click', () => { const o = { ...api.getOverride() }; delete o[s.key]; api.setOverride(o); });
    $('.sliders').appendChild(row);
    sl.set(s.key, { input, val: row.querySelector('.sl-v') as HTMLElement, row });
  }
  // プリセット
  const presetBtns = new Map<SpeciesId, HTMLButtonElement>();
  for (const sp of SPECIES) {
    const b = document.createElement('button');
    b.className = `chip sm ${sp.tier === 'レア' ? 'rare' : ''}`;
    b.innerHTML = `<i class="dot"></i>${sp.name}`;
    b.title = sp.hint;
    b.addEventListener('click', () => {
      const p = sp.preset;
      const month = p.month ?? 5;
      const w0 = buildWorld(api.getLive(), { month }, api.getLat(), new Date());
      api.setTimelapse(false); ($('.lapse') as HTMLInputElement).checked = false;
      api.setOverride({
        kind: p.kind, month, minutes: bandMinutes(p.time, w0.sunrise, w0.sunset),
        temp: p.temp ?? NEUTRAL.temp, pressure: p.pressure ?? NEUTRAL.pressure,
        wind: p.wind ?? NEUTRAL.wind, humidity: p.humidity ?? NEUTRAL.humidity,
      });
    });
    $('.preset-grid').appendChild(b); presetBtns.set(sp.id, b);
  }

  return {
    sync(w: World, ov: Override, active: SpeciesId[]) {
      $('.dbg-state').textContent = w.simulated ? 'SIM' : 'LIVE';
      el.classList.toggle('sim', w.simulated);
      ($('.live-btn') as HTMLButtonElement).classList.toggle('lit', !w.simulated);
      if (body.hidden) return;
      for (const [k, b] of wxBtns) { b.classList.toggle('on', w.kind === k); b.classList.toggle('ov', ov.kind === k); }
      for (const [k, b] of bandBtns) b.classList.toggle('on', w.band === k);
      for (const [b, ms] of seasonBtns) b.classList.toggle('on', ms.includes(w.month));
      $('.dbg-time').textContent = fmtMinutes(w.minutes);
      if (document.activeElement !== range) range.value = String(Math.floor(w.minutes));
      if (document.activeElement !== monthSel) monthSel.value = String(w.month);
      for (const s of SLIDERS) {
        const e = sl.get(s.key)!;
        const v = w[s.key];
        if (document.activeElement !== e.input) e.input.value = String(v);
        e.val.textContent = `${s.step < 1 ? v.toFixed(1) : Math.round(v)}${s.unit}`;
        e.row.classList.toggle('ov', ov[s.key] !== undefined);
      }
      for (const [id, b] of presetBtns) b.classList.toggle('active', active.includes(id));
    },
  };
}
export type DebugPanel = ReturnType<typeof createDebug>;
