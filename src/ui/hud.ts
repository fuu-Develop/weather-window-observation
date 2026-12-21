import { ICON, UI_ICON } from '../gfx/sprites';
import { spriteToCanvas, Sprite } from '../gfx/sprite';
import { BAND_LABEL, WEATHER_LABEL, World } from '../types';
import { fmtMinutes } from '../util';

export interface HudCallbacks {
  onToggleSound(): void;
  onVolume(v: number): void;
  onOpenNotebook(): void;
  onRelocate(): void;
  onRefreshWeather(): void;
  onResetNotebook(): void;
}

export interface HudInfo {
  /** 都道府県 (空なら非表示) */
  pref: string;
  /** 市区町村・地名 */
  city: string;
  world: World;
  status: string;
  /** 「位置情報を許可して…」ボタンを出すか */
  needLocation: boolean;
  locating: boolean;
}

const icon = (s: Sprite, scale = 2) => spriteToCanvas(s, scale);

export function createHud(root: HTMLElement, cb: HudCallbacks) {
  root.innerHTML = `
    <div class="hud-tl" aria-live="polite">
      <div class="h-place"><span class="h-pref"></span><span class="h-name">…</span></div>
      <div class="h-clock"><span class="h-time">--:--</span><span class="h-band"></span></div>
      <div class="h-wx"><span class="h-wicon"></span><span class="h-wlabel"></span><span class="h-temp"></span><span class="h-hum"></span><span class="h-pres"></span><span class="h-wind"></span></div>
      <div class="h-status"></div>
      <button class="h-locbtn" hidden>📍 位置情報を許可して現在の空を見る</button>
    </div>
    <div class="hud-tr">
      <div class="btn-group sound-group">
        <input class="vol" type="range" min="0" max="100" value="60" aria-label="音量" />
        <button class="ibtn sound-btn" aria-label="環境音のオン/オフ" title="環境音"></button>
      </div>
      <button class="ibtn book-btn" aria-label="フィールドノート" title="フィールドノート"><span class="badge">0</span></button>
      <button class="ibtn gear-btn" aria-label="設定" title="設定"></button>
      <div class="pop settings" hidden>
        <h4>設定</h4>
        <p class="s-brand">ここだけの窓<small>— いまいる街の、天気と空の窓 —</small></p>
        <div class="s-row"><span class="s-k">現在地</span><span class="s-v s-place">-</span></div>
        <div class="s-row"><span class="s-k">座標</span><span class="s-v s-coord">-</span></div>
        <div class="s-row"><span class="s-k">天気データ</span><span class="s-v s-wx">-</span></div>
        <div class="s-row"><span class="s-k">日の出/日の入</span><span class="s-v s-sun">-</span></div>
        <div class="s-actions">
          <button class="txt-btn s-relocate">位置情報を再取得</button>
          <button class="txt-btn s-refresh">天気を今すぐ更新</button>
          <button class="txt-btn danger s-reset">図鑑をリセット</button>
        </div>
        <p class="s-note">天気は Open-Meteo、地名は BigDataCloud から取得しています。位置情報はこの端末の外へ保存されません。</p>
      </div>
    </div>
    <div class="fc-card" aria-label="今日の天気予報">
      <div class="fc-col"><span class="fc-k">最高 / 最低</span><span class="fc-v"><b class="fc-max">--</b><i>/</i><b class="fc-min">--</b><small>℃</small></span></div>
      <div class="fc-col"><span class="fc-k">降水確率</span><span class="fc-v"><b class="fc-pop">--</b><small>%</small></span></div>
      <div class="fc-col"><span class="fc-k">日の出 / 日の入</span><span class="fc-v"><b class="fc-sr">--:--</b><i>/</i><b class="fc-ss">--:--</b></span></div>
    </div>
    <div class="hint" hidden></div>
    <div class="toast" hidden></div>`;
  const $ = <T extends HTMLElement>(s: string) => root.querySelector(s) as T;
  const soundBtn = $('.sound-btn'), vol = $<HTMLInputElement>('.vol');
  const gearBtn = $('.gear-btn'), settings = $('.settings'), bookBtn = $('.book-btn');
  bookBtn.prepend(icon(UI_ICON.book)); gearBtn.append(icon(UI_ICON.gear));
  let soundOn = false;
  const setSoundIcon = () => { soundBtn.replaceChildren(icon(soundOn ? UI_ICON.soundOn : UI_ICON.soundOff)); soundBtn.classList.toggle('on', soundOn); };
  setSoundIcon();
  soundBtn.addEventListener('click', () => cb.onToggleSound());
  vol.addEventListener('input', () => cb.onVolume(+vol.value / 100));
  bookBtn.addEventListener('click', () => cb.onOpenNotebook());
  gearBtn.addEventListener('click', (e) => { e.stopPropagation(); settings.hidden = !settings.hidden; });
  document.addEventListener('pointerdown', (e) => { if (!settings.hidden && !(e.target as HTMLElement).closest('.settings, .gear-btn')) settings.hidden = true; });
  $('.s-relocate').addEventListener('click', () => cb.onRelocate());
  $('.h-locbtn').addEventListener('click', () => cb.onRelocate());
  $('.s-refresh').addEventListener('click', () => cb.onRefreshWeather());
  $('.s-reset').addEventListener('click', () => { if (confirm('図鑑の記録をすべて消去します。よろしいですか？')) cb.onResetNotebook(); });

  let lastIcon = '';
  let toastTimer = 0;
  return {
    update(info: HudInfo) {
      const w = info.world;
      $('.h-pref').textContent = info.pref;
      $('.h-pref').toggleAttribute('hidden', !info.pref);
      $('.h-name').textContent = info.city;
      $('.h-time').textContent = fmtMinutes(w.minutes);
      $('.h-band').textContent = BAND_LABEL[w.band];
      $('.h-wlabel').textContent = WEATHER_LABEL[w.kind];
      $('.h-temp').textContent = `${w.temp.toFixed(1)}℃`;
      $('.h-hum').textContent = `湿度 ${Math.round(w.humidity)}%`;
      $('.h-pres').textContent = `${Math.round(w.pressure)}hPa`;
      $('.h-wind').textContent = `風 ${w.wind.toFixed(1)}m/s`;
      $('.h-status').textContent = info.status;
      const lb = $<HTMLButtonElement>('.h-locbtn');
      lb.hidden = !info.needLocation;
      lb.disabled = info.locating;
      lb.textContent = info.locating ? '位置情報を取得しています…' : '📍 位置情報を許可して現在の空を見る';
      if (lastIcon !== w.kind) { lastIcon = w.kind; $('.h-wicon').replaceChildren(icon(ICON[w.kind])); }
    },
    /** スマホ縦画面の窓の下に出すミニ天気予報 (PC では CSS で非表示) */
    setForecast(f: { tmax: number; tmin: number; pop: number; sunrise: number; sunset: number; ready: boolean }) {
      const t = (v: number) => (Number.isFinite(v) ? String(Math.round(v)) : '--');
      $('.fc-max').textContent = t(f.tmax); $('.fc-min').textContent = t(f.tmin);
      $('.fc-pop').textContent = t(f.pop);
      $('.fc-sr').textContent = f.ready ? fmtMinutes(f.sunrise) : '--:--';
      $('.fc-ss').textContent = f.ready ? fmtMinutes(f.sunset) : '--:--';
    },
    setSound(on: boolean, volume: number) {
      soundOn = on; setSoundIcon(); vol.value = String(Math.round(volume * 100));
    },
    setBadge(found: number, total: number, local = 0) { $('.badge').textContent = local ? `${found}/${total}+${local}` : `${found}/${total}`; },
    pulseBook() { bookBtn.classList.remove('pulse'); void bookBtn.offsetWidth; bookBtn.classList.add('pulse'); },
    toast(msg: string) {
      const hintEl = $('.hint'); hintEl.hidden = true;
      const el = $('.toast');
      el.textContent = msg; el.hidden = false; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => { el.classList.remove('show'); window.setTimeout(() => (el.hidden = true), 600); }, 3600);
    },
    hint(msg: string, ms = 9000) {
      const el = $('.hint'); el.textContent = msg; el.hidden = false; el.classList.add('show');
      window.setTimeout(() => { el.classList.remove('show'); window.setTimeout(() => (el.hidden = true), 800); }, ms);
    },
    pulseSound(on: boolean) { soundBtn.classList.toggle('attn', on); },
    setSettings(i: { place: string; coord: string; wx: string; sun: string }) {
      $('.s-place').textContent = i.place; $('.s-coord').textContent = i.coord; $('.s-wx').textContent = i.wx; $('.s-sun').textContent = i.sun;
    },
    setBusy(key: 'relocate' | 'refresh', busy: boolean) {
      const b = $(key === 'relocate' ? '.s-relocate' : '.s-refresh') as HTMLButtonElement;
      b.disabled = busy;
    },
  };
}
export type Hud = ReturnType<typeof createHud>;
