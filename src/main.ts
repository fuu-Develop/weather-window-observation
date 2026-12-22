import '@fontsource/dotgothic16';
import './style.css';
import { BW, BH, S } from './scene/core';
import { Scene } from './scene/scene';
import { hooks as creatureHooks, Creature } from './scene/creatures';
import { hooks as weatherHooks } from './scene/weatherfx';
import { DEFAULT_LIVE, buildWorld, classifyWeather, localClock, moonPhase } from './world';
import { LiveWeather, Place, WEATHER_LABEL, World } from './types';
import { DEFAULT_COORDS, approxPlace, fetchWeather, getPosition, reverseGeocode } from './api';
import { SPECIES, SPECIES_BY_ID } from './data/species';
import { PREF_BY_CODE, LocalPart, PART_LABEL } from './data/prefectureData';
import { Discovery, LocalDiscovery, applyBackup, cachedPlaceName, countRecords, exportBackup, loadSave, parseBackup, requestPersistentStorage, resetRecords, syncFromMirror, watchOtherTabs, writeSave } from './storage';
import { AmbientAudio } from './audio';
import { createHud } from './ui/hud';
import { createNotebook, localCounts } from './ui/notebook';
import { createBlitter } from './gfx/crisp';
import { pad2 } from './util';
import { applyPreview, readPreview } from './preview';
import { makePolaroid, showSnapshot } from './ui/snapshot';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const hudRoot = document.getElementById('hud')!;

const scene = new Scene();
const audio = new AmbientAudio();
const save = loadSave();

/* ───────── 状態 (すべて現実の値: 現在地・現地時刻・実際の天気) ───────── */
let live: LiveWeather = { ...DEFAULT_LIVE };
let place: Place = { city: '', prefName: '', prefCode: null, country: '', lat: DEFAULT_COORDS.lat, lon: DEFAULT_COORDS.lon, source: 'default' };
let located = false;       // 位置情報の取得を一度でも試したか
let locating = false;
let statusMsg = '';
let world: World = buildWorld(live, new Date());   // 起動直後に calcWorld() で上書きされる
const preview = readPreview(location.search);   // 確認用の隠しパラメータ (通常は null)
const calcWorld = () => {
  const w = buildWorld(live, new Date());
  return preview ? applyPreview(w, live, preview) : w;
};
/** ご当地要素を出すのは「いまの端末の現在地」が日本の都道府県だと分かったときだけ (確認用パラメータの指定があればそれを優先) */
const currentPref = () => (preview?.pref ? preview.pref : place.source === 'geolocation' && place.prefCode ? PREF_BY_CODE[place.prefCode] ?? null : null);

/* ───────── HUD ───────── */
const hud = createHud(hudRoot, {
  onToggleSound: () => toggleSound(),
  onVolume: (v) => { save.volume = v; audio.setVolume(v); writeSave(save); },
  onOpenNotebook: () => notebook.open(),
  onRelocate: () => void locate(true),
  onRefreshWeather: () => void loadWeather(true),
  onSnapshot: () => void takeSnapshot(),
  onToggleUv: (on) => { save.showUv = on; writeSave(save); updateUv(); },
  onExportBackup: () => exportBackup(save),
  onReadBackup: (text) => {
    const d = parseBackup(text);
    if (!d) return null;
    return {
      now: countRecords(save), next: countRecords(d),
      apply: () => {
        const saved = applyBackup(save, d);
        afterSaveReplaced();
        if (save.soundOn !== soundOn) void setSound(save.soundOn);
        return saved;
      },
    };
  },
  onResetNotebook: () => { resetRecords(save); refreshBadge(); notebook.refresh(); hud.toast('図鑑をリセットしました'); },
});
const notebook = createNotebook(document.body, () => save, currentPref);

/** 図鑑データが差し替わったとき (起動時の自動復元・バックアップの復元) に画面へ反映する */
function afterSaveReplaced() {
  audio.setVolume(save.volume);
  hud.setSound(soundOn, save.volume);
  refreshBadge(); notebook.refresh(); updateUv();
}
// 保存の二重化 (localStorage + IndexedDB): 起動時に自動復元・ミラー、永続ストレージのお願い
requestPersistentStorage();
void syncFromMirror(save).then((restored) => {
  afterSaveReplaced();
  if (save.soundOn && !soundOn) { pendingResume = true; hud.pulseSound(true); }
  if (restored) hud.toast('保存されていた図鑑データを復元しました');
});
watchOtherTabs(save, () => { refreshBadge(); notebook.refresh(); });

function refreshBadge() {
  hud.setBadge(Object.keys(save.discovered).filter((k) => k in SPECIES_BY_ID).length, SPECIES.length, localCounts(save).parts);
}
refreshBadge();

/* ───────── 環境音 ───────── */
audio.volume = save.volume;
let pendingResume = save.soundOn;
let soundOn = false;
async function setSound(on: boolean) {
  soundOn = on; save.soundOn = on; writeSave(save);
  await audio.enable(on);
  hud.setSound(on, save.volume);
  hud.pulseSound(false);
  pendingResume = false;
}
function toggleSound() { void setSound(!soundOn); }
hud.setSound(false, save.volume);
if (!audio.supported) hud.setSound(false, save.volume);
if (save.soundOn) { hud.pulseSound(true); }
window.addEventListener('pointerdown', () => { if (pendingResume) void setSound(true); }, { once: false });
creatureHooks.onVoice = (id) => audio.voice(id);
weatherHooks.onThunder = (d, dist) => audio.thunder(d, dist);

/* ───────── 位置情報・天気 ───────── */
let weatherBusy = false;
async function loadWeather(manual = false) {
  if (weatherBusy) return;
  weatherBusy = true;
  if (manual) hud.setBusy('refresh', true);
  try {
    live = await fetchWeather(place.lat, place.lon);
    statusMsg = '';
    if (manual) hud.toast('天気を更新しました');
  } catch (e) {
    console.warn('weather fetch failed', e);
    statusMsg = live.fetchedAt ? '天気の更新に失敗しました（前回の値を表示中）' : 'オフライン: 天気を取得できないため仮の天気で表示中';
    if (manual) hud.toast('天気を取得できませんでした');
  } finally {
    weatherBusy = false;
    hud.setBusy('refresh', false);
    world = calcWorld();
    updateForecast();
  }
}

/** 位置情報 → 逆ジオコーディング (都道府県 + 市区町村) → 天気 */
async function locate(manual = false) {
  if (locating) return;
  locating = true;
  hud.setBusy('relocate', true);
  const p = await getPosition(manual);
  located = true;
  if (p.source === 'geolocation') {
    place = p;
    save.lastGeo = { lat: p.lat, lon: p.lon }; writeSave(save);
    statusMsg = '';
    const wxP = loadWeather();
    try {
      const n = await reverseGeocode(p.lat, p.lon);
      place = { ...place, ...n };
    } catch (e) {
      console.warn('reverse geocode failed', e);
      place = { ...place, ...approxPlace(p.lat, p.lon) };
    }
    await wxP;
    if (manual) hud.toast(`現在地を更新しました（${place.prefName} ${place.city}`.trim() + '）');
  } else {
    // 失敗: 前回の現在地があればそれを、なければ横浜の空を借りる (ご当地要素は出さない)
    if (save.lastGeo) {
      const g = save.lastGeo;
      const n = cachedPlaceName(g.lat, g.lon) ?? approxPlace(g.lat, g.lon);
      place = { ...n, lat: g.lat, lon: g.lon, source: 'cache', error: p.error };
    } else place = p;
    statusMsg = p.error === 'denied' ? '位置情報がオフです。許可すると、いまいる場所の空になります'
      : '位置情報を取得できませんでした。もう一度お試しください';
    if (manual && p.error === 'denied') hud.toast('ブラウザのアドレスバーの鍵アイコンから、位置情報を許可してください');
    await loadWeather();
  }
  locating = false;
  hud.setBusy('relocate', false);
  updateSettingsInfo();
}
const hhmm = (m: number) => `${pad2(Math.floor(m / 60) % 24)}:${pad2(Math.round(m % 60))}`;
function placeText() {
  if (place.source === 'default') return '位置情報なし (横浜の空を表示中)';
  const base = place.prefName ? `${place.prefName} ${place.city}`.trim() : [place.city, place.country].filter(Boolean).join(', ');
  return (base || '現在地') + (place.source === 'cache' ? ' (前回の現在地)' : '');
}
/** 今後24時間 (3時間おき) の予報を、いまの現地時刻から切り出して HUD に渡す */
let hourlyKey = '';
function updateHourly(force = false) {
  const c = localClock(new Date(), live.utcOffset);
  const hh = Math.floor(c.minutes / 60);
  const nowKey = `${c.year}-${pad2(c.month)}-${pad2(c.day)}T${pad2(hh)}:00`;
  const key = nowKey + '|' + live.fetchedAt;
  if (!force && key === hourlyKey) return;
  hourlyKey = key;
  let i = live.hourly.findIndex((p) => p.t >= nowKey);
  if (i < 0) i = 0;
  const items = [];
  for (let k = 0; k < 8; k++) {
    const p = live.hourly[i + k * 3];
    if (!p) break;
    const h = parseInt(p.t.slice(11, 13), 10);
    items.push({ label: `${h}時`, kind: classifyWeather(p.code).kind, day: p.day, temp: p.temp, pop: p.pop });
  }
  hud.setHourly(items, moonPhase(new Date()));
}
setInterval(() => updateHourly(), 60 * 1000);

/** いまの窓をポラロイド風の画像にする */
let snapBusy = false;
async function takeSnapshot() {
  if (snapBusy) return;
  snapBusy = true;
  try {
    const known = place.source !== 'default';
    const placeText = known ? (place.prefName ? `${place.prefName} ${place.city}`.trim() : [place.city, place.country].filter(Boolean).join(' ')) : '位置情報なし';
    const info = { date: new Date(), place: placeText || '現在地', weather: `${WEATHER_LABEL[world.kind]} ${world.temp.toFixed(1)}℃` };
    scene.render(scene.frame(world, 0, info.date, currentPref()));   // 最新の絵で撮る
    const blob = await makePolaroid(scene.buf, info);
    showSnapshot(blob, info, () => { snapBusy = false; });
  } catch (e) {
    console.warn('snapshot failed', e);
    hud.toast(`画像を作れませんでした (${(e as Error)?.message ?? e})`);
    snapBusy = false;
  }
}

/** 紫外線指数。更新が長く止まっているときは、昼の値が夜まで残らないように隠す */
function updateUv() {
  const fresh = Date.now() - live.fetchedAt < 90 * 60 * 1000;
  hud.setUv(save.showUv !== false, fresh ? live.uvIndex : NaN);
}
function updateForecast() {
  updateHourly(true);
  hud.setForecast({ tmax: live.tmax, tmin: live.tmin, pop: live.pop, sunrise: live.sunrise, sunset: live.sunset, ready: live.fetchedAt > 0 });
}
function updateSettingsInfo() {
  const t = live.fetchedAt ? new Date(live.fetchedAt) : null;
  hud.setSettings({
    place: placeText(),
    coord: `${place.lat.toFixed(4)}, ${place.lon.toFixed(4)}`,
    wx: t ? `${pad2(t.getHours())}:${pad2(t.getMinutes())} 更新 (15〜30分ごと)` : 'オフライン(仮の天気)',
    sun: `${hhmm(live.sunrise)} / ${hhmm(live.sunset)}`,
  });
}
if (preview?.pref) {
  // 確認用パラメータ: 指定の都道府県の「現在地」として表示する (位置情報は取りにいかない)
  const pf = preview.pref;
  place = { city: '', prefName: pf.name, prefCode: pf.code, country: '日本', lat: pf.lat, lon: pf.lon, source: 'geolocation' };
  located = true;
  void loadWeather();
} else void locate();
// 天気は 15〜30 分おき (ゆらぎ付き) に自動更新
const scheduleWeather = () => setTimeout(() => { void loadWeather(); scheduleWeather(); }, (15 + Math.random() * 15) * 60 * 1000);
scheduleWeather();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && Date.now() - live.fetchedAt > 15 * 60 * 1000) void loadWeather();
});
window.addEventListener('online', () => void loadWeather());

/* ───────── 描画サイズ (ドットの形を保ったまま画面いっぱいに) ───────── */
const blit = createBlitter();
function resize() {
  const dpr = window.devicePixelRatio || 1;
  const sw = window.innerWidth * dpr, sh = window.innerHeight * dpr;
  const BWp = BW * S, BHp = BH * S;
  // PC では窓いっぱいまで拡大。整数倍に近ければぴったり合わせ、半端な倍率は blit がドットの形を保って拡大する
  // スマホ縦画面は左右の余白をほとんど詰めて、窓を画面幅いっぱいに広げる
  const narrow = window.innerWidth <= 720 && window.innerHeight > window.innerWidth;
  const fit = Math.min(sw / BWp, sh / BHp);
  let s = fit * (narrow ? 0.995 : 0.94);
  const whole = Math.round(s);
  if (whole >= 1 && whole <= fit && Math.abs(whole - s) / s < 0.04) s = whole;
  canvas.width = Math.round(BWp * s); canvas.height = Math.round(BHp * s);
  canvas.style.width = `${canvas.width / dpr}px`; canvas.style.height = `${canvas.height / dpr}px`;
  // 中央寄せで半画素ずれるとにじむので、端末の画素にそろえる
  canvas.style.translate = 'none';
  const r = canvas.getBoundingClientRect();
  const snap = (v: number) => Math.round(v * dpr) / dpr - v;
  canvas.style.translate = `${snap(r.left)}px ${snap(r.top)}px`;
  // 窓の下の余白に置くミニ予報カードの位置 (縦画面のスマホ用)
  const cvBottom = (window.innerHeight + canvas.height / dpr) / 2;
  document.documentElement.style.setProperty('--cv-bottom', `${cvBottom}px`);
}
window.addEventListener('resize', resize);
resize();

/* ───────── 入力: ホバー・タップ ───────── */
function toBuf(e: PointerEvent) {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * BW, y: ((e.clientY - r.top) / r.height) * BH };
}
canvas.addEventListener('pointermove', (e) => {
  const p = toBuf(e);
  const h = scene.creatures.hit(p.x, p.y, 2);
  scene.creatures.hover = h;
  canvas.classList.toggle('hit', !!h);
});
canvas.addEventListener('pointerleave', () => { scene.creatures.hover = null; canvas.classList.remove('hit'); });
canvas.addEventListener('pointerdown', (e) => {
  const p = toBuf(e);
  const h = scene.creatures.hit(p.x, p.y, e.pointerType === 'touch' ? 7 : 3);
  if (!h) return;
  discover(h.c, h.c.center().x, h.c.center().y);
});

function stampBase() {
  const now = new Date();
  return {
    ts: now.getTime(),
    date: `${now.getFullYear()}.${pad2(now.getMonth() + 1)}.${pad2(now.getDate())} ${pad2(now.getHours())}:${pad2(now.getMinutes())}`,
    weather: WEATHER_LABEL[world.kind], temp: world.temp,
  };
}
function cityLabel() { return `${place.prefName} ${place.city}`.trim() || '現在地'; }

function discover(c: Creature, cx: number, cy: number) {
  if (c.local) return discoverLocal(c, cx, cy);
  const id = c.id;
  const first = !save.discovered[id];
  c.poke(scene.t);
  scene.sparkles.burst(cx, cy, first, scene.t);
  if (!first) return;
  const d: Discovery = { id, ...stampBase(), place: place.city || place.prefName || '現在地' };
  save.discovered[id] = d;
  writeSave(save);
  audio.chime();
  hud.toast(`新しい発見！「${SPECIES_BY_ID[id].name}」をフィールドノートに記録しました`);
  hud.pulseBook();
  refreshBadge();
  notebook.refresh();
}

function discoverLocal(c: Creature, cx: number, cy: number) {
  const { code, part } = c.local as { code: number; part: LocalPart };
  const pref = PREF_BY_CODE[code];
  const entry = (save.local[code] ??= {});
  const first = !entry[part];
  c.poke(scene.t);
  scene.sparkles.burst(cx, cy, first, scene.t);
  if (!first) return;
  const d: LocalDiscovery = { ...stampBase(), place: cityLabel() };
  entry[part] = d;
  writeSave(save);
  audio.chime();
  const name = part === 'landmark' ? pref.landmarks[0].name : part === 'creature' ? pref.creature.name : pref.plant.name;
  const done = entry.landmark && entry.creature && entry.plant;
  hud.toast(done ? `${pref.name}コンプリート！ご当地コレクションが全部そろいました` : `ご当地発見！${pref.name}の${PART_LABEL[part]}「${name}」を記録しました`);
  hud.pulseBook();
  refreshBadge();
  notebook.refresh();
}

/* ───────── メインループ ───────── */
let last = performance.now();
let hudT = 0, audT = 0;
const FRAME = 1000 / 30;
function loop(now: number) {
  requestAnimationFrame(loop);
  const elapsed = now - last;
  if (elapsed < FRAME - 2) return;
  last = now;
  const dt = Math.min(0.1, elapsed / 1000);
  world = calcWorld();
  const f = scene.frame(world, dt, new Date(), currentPref());
  scene.render(f);
  blit(ctx, scene.buf, canvas.width, canvas.height);

  hudT += dt; audT += dt;
  if (hudT > 0.5) {
    hudT = 0;
    const known = place.source !== 'default';
    hud.update({
      pref: known ? place.prefName : '',
      city: !located ? '現在地を探しています…' : known ? (place.city || place.country || (place.prefName ? '' : '現在地')) : '位置情報なし',
      world, needLocation: located && place.source !== 'geolocation', locating,
      night: !(world.minutes >= world.sunrise && world.minutes <= world.sunset), moonPhase: moonPhase(new Date()),
      status: !navigator.onLine ? 'オフライン: 最後に取得した天気を表示中' : place.source === 'default' && located ? statusMsg || '横浜の空を表示中' : statusMsg,
    });
    updateSettingsInfo();
    updateUv();
  }
  if (audT > 0.25) { audT = 0; audio.update(world, scene.vis, scene.sky.night); }
}
requestAnimationFrame(loop);

/* ───────── 初回ヒント ───────── */
const tapWord = window.matchMedia?.('(pointer: coarse)').matches ? 'タップ' : 'クリック';
setTimeout(() => hud.hint(`窓の外の生き物や植物を${tapWord}すると、フィールドノートに記録されます`), 2500);
if (!save.soundOn && audio.supported) setTimeout(() => { if (!soundOn) hud.pulseSound(true); }, 6000);

