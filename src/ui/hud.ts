import { ICON, UI_ICON } from '../gfx/sprites';
import { spriteToCanvas, Sprite } from '../gfx/sprite';
import { BAND_LABEL, WEATHER_LABEL, WeatherKind, World } from '../types';
import { moonIcon } from '../gfx/moonicon';
import { crispCanvas } from '../gfx/crisp';
import { fmtMinutes } from '../util';

export interface HudCallbacks {
  onToggleSound(): void;
  onVolume(v: number): void;
  onOpenNotebook(): void;
  onRelocate(): void;
  onRefreshWeather(): void;
  onResetNotebook(): void;
  onSnapshot(): void;
  onToggleUv(on: boolean): void;
  /** 図鑑データのバックアップ文字列 (メモリ上のデータからその場で作る) */
  onExportBackup(): string;
  /** バックアップ文字列を読む。読めなければ null。now/next はいまの記録数と復元後の記録数 */
  onReadBackup(text: string): { now: number; next: number; /** 反映はすぐ。端末に保存できたかを返す */ apply(): Promise<boolean> } | null;
}

/** 紫外線指数の目安 (WHO / 気象庁の区分) */
export function uvLabel(uv: number): string {
  return uv <= 2 ? '弱い' : uv <= 5 ? '中程度' : uv <= 7 ? '強い' : uv <= 10 ? '非常に強い' : '極端';
}

/** 時間ごとの予報 1 コマ (表示用) */
export interface HourlyView { label: string; kind: WeatherKind; day: boolean; temp: number; pop: number }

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
  /** 太陽が出ていない時間か (晴れアイコンを月にする) */
  night: boolean;
  /** 月齢 0..1 */
  moonPhase: number;
}

const icon = (s: Sprite, scale = 2) => crispCanvas(spriteToCanvas(s, scale), s.w * scale, s.h * scale);

/** クリップボードにコピーする。タップの処理の中から直接 (何も待たずに) 呼ぶこと */
function copyText(text: string): Promise<boolean> {
  const byCommand = () => {
    const t = document.createElement('textarea');
    t.value = text; t.readOnly = true;
    t.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;padding:0;border:0;opacity:0;font-size:16px;';   // 16px 未満だと iOS が拡大する
    document.body.appendChild(t);
    try { t.focus({ preventScroll: true }); t.select(); t.setSelectionRange(0, text.length); return document.execCommand('copy'); }
    catch { return false; }
    finally { t.remove(); }
  };
  try {
    const writing = navigator.clipboard.writeText(text).then(() => true);
    const late = new Promise<boolean>((_, rej) => setTimeout(() => rej(new Error('clipboard timeout')), 1500));   // 返事が来ないブラウザ対策
    return Promise.race([writing, late]).catch(byCommand);
  } catch { return Promise.resolve(byCommand()); }   // navigator.clipboard が無い
}

export function createHud(root: HTMLElement, cb: HudCallbacks) {
  root.innerHTML = `
    <div class="hud-tl" aria-live="polite">
      <div class="h-place"><span class="h-pref"></span><span class="h-name">…</span></div>
      <div class="h-clock"><span class="h-time">--:--</span><span class="h-band"></span></div>
      <div class="h-wx" role="button" tabindex="0" title="タップで今後24時間の天気"><span class="h-wicon"></span><span class="h-wlabel"></span><span class="h-temp"></span><span class="h-hum"></span><span class="h-pres"></span><span class="h-wind"></span><span class="h-uv" hidden></span><span class="h-chev">▾</span></div>
      <div class="hourly hr-pc" aria-label="今後24時間の天気"></div>
      <div class="h-status"></div>
      <button class="h-locbtn" hidden>📍 位置情報を許可して現在の空を見る</button>
    </div>
    <div class="hud-tr">
      <div class="btn-group sound-group">
        <input class="vol" type="range" min="0" max="100" value="60" aria-label="音量" />
        <button class="ibtn sound-btn" aria-label="環境音のオン/オフ" title="環境音"></button>
      </div>
      <button class="ibtn cam-btn" aria-label="いまの窓を画像で保存" title="いまの窓を画像で保存"></button>
      <button class="ibtn book-btn" aria-label="フィールドノート" title="フィールドノート"><span class="badge">0</span></button>
      <button class="ibtn gear-btn" aria-label="設定" title="設定"></button>
      <div class="pop settings" hidden>
        <h4>設定</h4>
        <p class="s-brand">ここだけの窓<small>— いまいる街の、天気と空の窓 —</small></p>
        <div class="s-row"><span class="s-k">現在地</span><span class="s-v s-place">-</span></div>
        <div class="s-row"><span class="s-k">座標</span><span class="s-v s-coord">-</span></div>
        <div class="s-row"><span class="s-k">天気データ</span><span class="s-v s-wx">-</span></div>
        <div class="s-row"><span class="s-k">日の出/日の入</span><span class="s-v s-sun">-</span></div>
        <label class="s-toggle"><span>紫外線（UV）を表示</span><input type="checkbox" role="switch" class="s-uv" /></label>
        <div class="s-actions">
          <button class="txt-btn s-relocate">位置情報を再取得</button>
          <button class="txt-btn s-refresh">天気を今すぐ更新</button>
          <button class="txt-btn danger s-reset">図鑑をリセット</button>
        </div>
        <div class="s-backup">
          <h5>図鑑データのバックアップ</h5>
          <button type="button" class="txt-btn bk-copy">図鑑データをコピーする</button>
          <div class="bk-manual" hidden>
            <p class="s-note">下の文字列を長押しして「すべてを選択」→「コピー」してください。</p>
            <textarea class="bk-out" rows="3" readonly aria-label="コピーする文字列"></textarea>
          </div>
          <p class="bk-msg bk-copymsg" role="status" hidden></p>
          <textarea class="bk-text" rows="3" spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off" aria-label="復元する文字列" placeholder="復元する文字列をここに貼り付け"></textarea>
          <button type="button" class="txt-btn bk-restore">復元する</button>
          <div class="bk-confirm" hidden>
            <p class="bk-ask"></p>
            <div class="bk-btns">
              <button type="button" class="txt-btn bk-yes">置き換える</button>
              <button type="button" class="txt-btn bk-no">やめる</button>
            </div>
          </div>
          <p class="bk-msg bk-restmsg" role="status" hidden></p>
          <p class="s-note">iPhone では、Safari とホーム画面のアイコンで記録が別々になることがあります。「コピーする」→ もう一方で貼り付けて「復元する」と引き継げます。</p>
        </div>
        <p class="s-note">天気は Open-Meteo、地名は BigDataCloud から取得しています。位置情報はこの端末の外へ保存されません。</p>
      </div>
    </div>
    <div class="fc-wrap">
    <div class="fc-card" role="button" tabindex="0" aria-label="今日の天気予報 (タップで今後24時間)">
      <span class="fc-chev">▾</span>
      <div class="fc-col"><span class="fc-k">最高 / 最低</span><span class="fc-v"><b class="fc-max">--</b><i>/</i><b class="fc-min">--</b><small>℃</small></span></div>
      <div class="fc-col"><span class="fc-k">降水確率</span><span class="fc-v"><b class="fc-pop">--</b><small>%</small></span></div>
      <div class="fc-col"><span class="fc-k">日の出 / 日の入</span><span class="fc-v"><b class="fc-sr">--:--</b><i>/</i><b class="fc-ss">--:--</b></span></div>
    </div>
    <div class="hourly hr-mb" aria-label="今後24時間の天気"></div>
    </div>
    <div class="hint" hidden></div>
    <div class="toast" hidden></div>`;
  const $ = <T extends HTMLElement>(s: string) => root.querySelector(s) as T;
  const soundBtn = $('.sound-btn'), vol = $<HTMLInputElement>('.vol');
  const gearBtn = $('.gear-btn'), settings = $('.settings'), bookBtn = $('.book-btn');
  const camBtn = $('.cam-btn');
  camBtn.append(icon(UI_ICON.camera)); camBtn.addEventListener('click', () => cb.onSnapshot());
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
  const uvSw = $<HTMLInputElement>('.s-uv');
  uvSw.addEventListener('change', () => cb.onToggleUv(uvSw.checked));
  /* 図鑑データのバックアップ */
  const bkSay = (el: HTMLElement, m: string, bad = false) => {
    el.hidden = !m; el.textContent = m; el.classList.toggle('bad', bad);
    if (m) el.scrollIntoView({ block: 'nearest' });
  };
  const copyMsg = $('.bk-copymsg'), manual = $('.bk-manual'), bkOut = $<HTMLTextAreaElement>('.bk-out');
  $('.bk-copy').addEventListener('click', () => {
    // iOS は「タップした直後」しかコピーを許さないので、ここから copyText を呼ぶまで何も待たない
    const code = cb.onExportBackup();
    const copying = copyText(code);
    manual.hidden = true; bkSay(copyMsg, '');
    void copying.then((ok) => {
      if (ok) { bkSay(copyMsg, 'コピーしました'); return; }
      bkOut.value = code; manual.hidden = false;
      bkSay(copyMsg, '自動でコピーできませんでした。上の文字列を手動でコピーしてください', true);
    });
  });
  bkOut.addEventListener('focus', () => { bkOut.select(); bkOut.setSelectionRange(0, bkOut.value.length); });

  const bkText = $<HTMLTextAreaElement>('.bk-text'), restMsg = $('.bk-restmsg');
  const bkConfirm = $('.bk-confirm'), bkRestore = $<HTMLButtonElement>('.bk-restore');
  let ready: ReturnType<HudCallbacks['onReadBackup']> = null;
  const endConfirm = () => { ready = null; bkConfirm.hidden = true; bkRestore.hidden = false; };
  bkText.addEventListener('input', () => { endConfirm(); bkSay(restMsg, ''); });
  bkRestore.addEventListener('click', () => {
    if (!bkText.value.trim()) { bkSay(restMsg, '復元する文字列を貼り付けてください', true); return; }
    ready = cb.onReadBackup(bkText.value);
    if (!ready) { bkSay(restMsg, `データ形式が正しくありません。もう一度コピーして貼り付けてください（${bkText.value.length}文字・先頭「${bkText.value.trim().slice(0, 10)}」）`, true); return; }
    // confirm() はアプリ内ブラウザなどで出ずに「いいえ」扱いになることがあるので、画面の中でたずねる
    bkSay(restMsg, '');
    $('.bk-ask').textContent = `いまの図鑑（${ready.now}件）を、バックアップの図鑑（${ready.next}件）で置き換えます。よろしいですか？`;
    bkConfirm.hidden = false; bkRestore.hidden = true;
    bkText.blur();
    bkConfirm.scrollIntoView({ block: 'nearest' });
  });
  $('.bk-no').addEventListener('click', endConfirm);
  $('.bk-yes').addEventListener('click', () => {
    if (!ready) return;
    const { next } = ready, saving = ready.apply();
    endConfirm(); bkText.value = '';
    bkSay(restMsg, `復元しました（${next}件）`);
    void saving.then((ok) => { if (!ok) bkSay(restMsg, '画面には復元しましたが、この端末に保存できませんでした。プライベートブラウズや空き容量を確かめてください', true); });
  });
  $('.s-reset').addEventListener('click', () => { if (confirm('図鑑の記録をすべて消去します。よろしいですか？')) cb.onResetNotebook(); });

  // 時間ごとの予報のひらく/とじる (スマホはカード、PC は左上の天気表示をタップ)
  let hourlyOpen = false;
  const hourlyEls = [$('.hr-pc'), $('.hr-mb')];
  const setHourlyOpen = (o: boolean) => {
    hourlyOpen = o;
    for (const e of hourlyEls) e.classList.toggle('open', o);
    $('.fc-card').classList.toggle('open', o); $('.h-wx').classList.toggle('open', o);
  };
  for (const el of [$('.fc-card'), $('.h-wx')]) {
    el.addEventListener('click', () => setHourlyOpen(!hourlyOpen));
    el.addEventListener('keydown', (e) => { const k = (e as KeyboardEvent).key; if (k === 'Enter' || k === ' ') { e.preventDefault(); setHourlyOpen(!hourlyOpen); } });
  }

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
      // 夜の晴れは太陽ではなく、いまの月齢の月
      const useMoon = info.night && w.kind === 'clear';
      const ik = useMoon ? `moon${Math.round(info.moonPhase * 30)}` : w.kind;
      if (lastIcon !== ik) { lastIcon = ik; $('.h-wicon').replaceChildren(useMoon ? moonIcon(info.moonPhase, 2) : icon(ICON[w.kind])); }
    },
    /** 紫外線指数。OFF のとき・値が無い (NaN) ときは出さない。0 はラベルなしの薄い色 */
    setUv(on: boolean, uv: number) {
      uvSw.checked = on;
      const el = $('.h-uv'), v = Math.max(0, Math.round(uv));
      el.hidden = !on || !Number.isFinite(uv);
      if (el.hidden) return;
      el.textContent = v === 0 ? 'UV 0' : `UV ${v}（${uvLabel(v)}）`;
      el.classList.toggle('zero', v === 0);
    },
    /** スマホ縦画面の窓の下に出すミニ天気予報 (PC では CSS で非表示) */
    setForecast(f: { tmax: number; tmin: number; pop: number; sunrise: number; sunset: number; ready: boolean }) {
      const t = (v: number) => (Number.isFinite(v) ? String(Math.round(v)) : '--');
      $('.fc-max').textContent = t(f.tmax); $('.fc-min').textContent = t(f.tmin);
      $('.fc-pop').textContent = t(f.pop);
      $('.fc-sr').textContent = f.ready ? fmtMinutes(f.sunrise) : '--:--';
      $('.fc-ss').textContent = f.ready ? fmtMinutes(f.sunset) : '--:--';
    },
    /** 今後24時間 (3時間おき) の予報。夜の晴れは月アイコン */
    setHourly(items: HourlyView[], moonPhase: number) {
      for (const el of hourlyEls) {
        el.replaceChildren(...items.map((it, i) => {
          const col = document.createElement('div'); col.className = 'hr-col';
          const t = document.createElement('span'); t.className = 'hr-t'; t.textContent = i === 0 ? 'いま' : it.label;
          const ic = document.createElement('span'); ic.className = 'hr-i';
          ic.append(!it.day && it.kind === 'clear' ? moonIcon(moonPhase, 2) : icon(ICON[it.kind]));
          const tp = document.createElement('span'); tp.className = 'hr-temp'; tp.textContent = `${Math.round(it.temp)}°`;
          const pp = document.createElement('span'); pp.className = 'hr-pop'; pp.textContent = Number.isFinite(it.pop) ? `${Math.round(it.pop)}%` : '--';
          col.append(t, ic, tp, pp);
          return col;
        }));
        if (!items.length) el.textContent = '予報を取得できていません';
      }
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
