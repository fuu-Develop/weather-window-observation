import '@fontsource/dotgothic16';
import './style.css';
import { BW, BH } from './scene/core';
import { Scene } from './scene/scene';
import { hooks as creatureHooks } from './scene/creatures';
import { hooks as weatherHooks } from './scene/weatherfx';
import { DEFAULT_LIVE, buildWorld } from './world';
import { LiveWeather, Override, Place, WEATHER_LABEL, World } from './types';
import { DEFAULT_COORDS, fetchWeather, getPosition, reverseGeocode } from './api';
import { SPECIES, SPECIES_BY_ID } from './data/species';
import { Discovery, loadSave, writeSave } from './storage';
import { AmbientAudio } from './audio';
import { createHud } from './ui/hud';
import { createNotebook } from './ui/notebook';
import { createDebug } from './ui/debug';
import { pad2 } from './util';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const hudRoot = document.getElementById('hud')!;

const scene = new Scene();
const audio = new AmbientAudio();
const save = loadSave();

/* ───────── 状態 ───────── */
let live: LiveWeather = { ...DEFAULT_LIVE };
let place: Place = { name: '現在地を探しています…', sub: '', lat: DEFAULT_COORDS.lat, lon: DEFAULT_COORDS.lon, source: 'default' };
let override: Override = {};
let timelapse = false;
let statusMsg = '';
let world: World = buildWorld(live, override, place.lat, new Date());

const calcWorld = () => buildWorld(live, override, place.lat, new Date());

function setOverride(o: Override) {
  const prev = override;
  const wPrev = world;
  override = o;
  const wNew = calcWorld();
  const dm = Math.abs(((wNew.minutes - wPrev.minutes + 720) % 1440) - 720);
  const big = wNew.kind !== wPrev.kind || wNew.month !== wPrev.month || dm > 20 || (Object.keys(prev).length > 0 && Object.keys(o).length === 0);
  if (big) { scene.transition(); scene.snap(wNew); }
  world = wNew;
}

/* ───────── HUD ───────── */
const hud = createHud(hudRoot, {
  onToggleSound: () => toggleSound(),
  onVolume: (v) => { save.volume = v; audio.setVolume(v); writeSave(save); },
  onOpenNotebook: () => notebook.open(),
  onRelocate: () => locate(true),
  onRefreshWeather: () => loadWeather(true),
  onResetNotebook: () => { save.discovered = {}; writeSave(save); refreshBadge(); notebook.refresh(); hud.toast('図鑑をリセットしました'); },
});
const notebook = createNotebook(document.body, () => save);
const debug = createDebug(hudRoot, {
  getOverride: () => override,
  setOverride,
  getWorld: () => world,
  getLive: () => live,
  getLat: () => place.lat,
  setTimelapse: (on) => { timelapse = on; },
});

function refreshBadge() {
  hud.setBadge(Object.keys(save.discovered).length, SPECIES.length);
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
    statusMsg = live.fetchedAt ? '天気の更新に失敗しました（前回の値を表示中）' : 'オフライン: 天気を取得できないため既定値で表示中';
    if (manual) hud.toast('天気を取得できませんでした');
  } finally {
    weatherBusy = false;
    hud.setBusy('refresh', false);
    world = calcWorld();
  }
}

let locating = false;
async function locate(fresh = false) {
  if (locating) return;
  locating = true;
  hud.setBusy('relocate', true);
  statusMsg = '位置情報を取得しています…';
  const p = await getPosition(fresh);
  place = p;
  if (p.source === 'default') {
    place.name = DEFAULT_COORDS.name; place.sub = '初期座標 (横浜)';
    statusMsg = '位置情報を使えないため、初期座標（横浜市）で表示しています';
  } else {
    place.name = '現在地'; place.sub = `${p.lat.toFixed(2)}, ${p.lon.toFixed(2)}`;
    statusMsg = '';
    save.lastGeo = { lat: p.lat, lon: p.lon }; writeSave(save);
  }
  const wxP = loadWeather();
  if (p.source === 'geolocation') {
    try {
      const n = await reverseGeocode(p.lat, p.lon);
      place.name = n.name; place.sub = n.sub;
    } catch (e) { console.warn('reverse geocode failed', e); }
  }
  await wxP;
  locating = false;
  hud.setBusy('relocate', false);
  updateSettingsInfo();
}
function updateSettingsInfo() {
  const t = live.fetchedAt ? new Date(live.fetchedAt) : null;
  hud.setSettings({
    place: `${place.name}${place.sub ? ` (${place.sub})` : ''}`,
    coord: `${place.lat.toFixed(4)}, ${place.lon.toFixed(4)}${place.source === 'default' ? ' [既定]' : ''}`,
    wx: t ? `${pad2(t.getHours())}:${pad2(t.getMinutes())} 更新` : 'オフライン(既定値)',
  });
}
void locate();
setInterval(() => void loadWeather(), 20 * 60 * 1000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && Date.now() - live.fetchedAt > 15 * 60 * 1000) void loadWeather();
});

/* ───────── 描画サイズ (整数倍でドット感を保つ) ───────── */
function resize() {
  const dpr = window.devicePixelRatio || 1;
  const sw = window.innerWidth * dpr, sh = window.innerHeight * dpr;
  let s = Math.floor(Math.min(sw / BW, sh / BH));
  if (s < 1) s = Math.min(sw / BW, sh / BH);
  canvas.width = Math.round(BW * s); canvas.height = Math.round(BH * s);
  canvas.style.width = `${canvas.width / dpr}px`; canvas.style.height = `${canvas.height / dpr}px`;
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
  discover(h.c.id, h.c.center().x, h.c.center().y, h.c);
});

function discover(id: typeof SPECIES[number]['id'], cx: number, cy: number, c: { poke(t: number): void }) {
  const first = !save.discovered[id];
  c.poke(scene.t);
  scene.sparkles.burst(cx, cy, first, scene.t);
  if (!first) return;
  const now = new Date();
  const d: Discovery = {
    id, ts: now.getTime(),
    date: `${now.getFullYear()}.${pad2(now.getMonth() + 1)}.${pad2(now.getDate())} ${pad2(now.getHours())}:${pad2(now.getMinutes())}`,
    place: place.name && place.name !== '現在地を探しています…' ? place.name : DEFAULT_COORDS.name,
    weather: WEATHER_LABEL[world.kind], temp: world.temp, sim: world.simulated,
  };
  save.discovered[id] = d;
  writeSave(save);
  audio.chime();
  hud.toast(`新しい発見！「${SPECIES_BY_ID[id].name}」をフィールドノートに記録しました`);
  hud.pulseBook();
  refreshBadge();
  notebook.refresh();
}

/* ───────── メインループ ───────── */
let last = performance.now();
let acc = 0, hudT = 0, audT = 0, dbgT = 0;
const FRAME = 1000 / 30;
function loop(now: number) {
  requestAnimationFrame(loop);
  const elapsed = now - last;
  if (elapsed < FRAME - 2) return;
  last = now;
  const dt = Math.min(0.1, elapsed / 1000);
  acc += dt;
  if (timelapse && override.minutes !== undefined) override = { ...override, minutes: (override.minutes + dt * 20) % 1440 };
  world = calcWorld();
  const f = scene.frame(world, dt, new Date());
  scene.render(f);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(scene.buf, 0, 0, canvas.width, canvas.height);

  hudT += dt; audT += dt; dbgT += dt;
  if (hudT > 0.5) {
    hudT = 0;
    hud.update({ placeName: place.name, placeSub: place.sub, world, status: statusMsg });
    updateSettingsInfo();
  }
  if (dbgT > 0.4) { dbgT = 0; debug.sync(world, override, scene.creatures.activeIds()); }
  if (audT > 0.25) { audT = 0; audio.update(world, scene.vis, scene.sky.night); }
}
requestAnimationFrame(loop);

/* ───────── 初回ヒント ───────── */
setTimeout(() => hud.hint('窓の外の生き物や植物をクリックすると、フィールドノートに記録されます'), 2500);
if (!save.soundOn && audio.supported) setTimeout(() => { if (!soundOn) hud.pulseSound(true); }, 6000);

// デバッグ・動作確認用
(window as any).__madobe = { setOverride, get world() { return world; }, scene, audio, save };
