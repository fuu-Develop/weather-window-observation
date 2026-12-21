/**
 * 確認用の隠し URL パラメータ (通常の利用では何も起きない)。
 *   ?pref=hokkaido|北海道|1     都道府県を指定 (ご当地の景色・生き物・植物が出る)
 *   ?weather=snow|rain|cloudy|thunder|fog|clear   天気を固定
 *   ?time=night|day|morning|evening|HH:MM          時刻を固定
 *   ?month=1..12   月 (snow のときは未指定なら 1 月)
 *   ?wind=m/s  ?temp=℃  ?intensity=0..1  ?snowh=雪が降り続いた時間(h)
 */
import { PREFECTURES, Prefecture } from './data/prefectureData';
import { LiveWeather, World } from './types';
import { bandOf, classifyWeather } from './world';

const ROMAJI = ['hokkaido', 'aomori', 'iwate', 'miyagi', 'akita', 'yamagata', 'fukushima', 'ibaraki', 'tochigi', 'gunma', 'saitama', 'chiba', 'tokyo', 'kanagawa', 'niigata', 'toyama', 'ishikawa', 'fukui', 'yamanashi', 'nagano', 'gifu', 'shizuoka', 'aichi', 'mie', 'shiga', 'kyoto', 'osaka', 'hyogo', 'nara', 'wakayama', 'tottori', 'shimane', 'okayama', 'hiroshima', 'yamaguchi', 'tokushima', 'kagawa', 'ehime', 'kochi', 'fukuoka', 'saga', 'nagasaki', 'kumamoto', 'oita', 'miyazaki', 'kagoshima', 'okinawa'];

export interface Preview {
  pref: Prefecture | null;
  kind?: World['kind'];
  minutes?: number;
  month?: number;
  wind?: number;
  temp?: number;
  intensity?: number;
  snowh?: number;
}

export function readPreview(search: string): Preview | null {
  const q = new URLSearchParams(search);
  if (![...q.keys()].some((k) => ['pref', 'weather', 'time', 'month', 'wind', 'temp', 'intensity', 'snowh'].includes(k))) return null;
  const out: Preview = { pref: null };
  const pv = q.get('pref');
  if (pv) {
    const key = pv.toLowerCase().replace(/(ken|fu|to)$/, '');
    out.pref = PREFECTURES.find((p) => String(p.code) === pv || p.name === pv || p.name.replace(/[都道府県]$/, '') === pv
      || ROMAJI[p.code - 1] === pv.toLowerCase() || ROMAJI[p.code - 1] === key) ?? null;
  }
  const wv = q.get('weather');
  if (wv) {
    const m: Record<string, World['kind']> = { snow: 'snow', rain: 'rain', cloudy: 'cloudy', clouds: 'cloudy', thunder: 'thunder', storm: 'thunder', fog: 'fog', clear: 'clear', sunny: 'clear' };
    out.kind = m[wv.toLowerCase()];
  }
  const tv = q.get('time');
  if (tv) {
    const named: Record<string, number> = { night: 23 * 60, midnight: 24 * 60 - 1, day: 12 * 60, noon: 12 * 60, morning: 7 * 60 + 30, evening: 17 * 60 + 10, dusk: 17 * 60 + 40 };
    const hm = /^(\d{1,2}):?(\d{2})$/.exec(tv);
    out.minutes = named[tv.toLowerCase()] ?? (hm ? (+hm[1]) * 60 + (+hm[2]) : undefined);
  }
  const n = (k: string) => { const v = q.get(k); return v != null && v !== '' && Number.isFinite(+v) ? +v : undefined; };
  out.month = n('month'); out.wind = n('wind'); out.temp = n('temp'); out.intensity = n('intensity'); out.snowh = n('snowh');
  return out;
}

/** 実際の天気・時刻の上に、指定された値を重ねる */
export function applyPreview(w: World, live: LiveWeather, pv: Preview): World {
  const o: World = { ...w };
  if (pv.kind) {
    o.kind = pv.kind;
    const rep = classifyWeather({ clear: 0, cloudy: 3, rain: 63, snow: 73, thunder: 95, fog: 45 }[pv.kind]);
    o.intensity = rep.intensity; o.cloud = rep.cloud;
    if (pv.kind === 'snow') { o.temp = -2; o.humidity = 80; o.wind = 1.5; o.snowHours = 3; }
    if (pv.kind === 'rain') { o.temp = 14; o.humidity = 88; o.wind = 3.2; }
  }
  if (pv.intensity != null) o.intensity = Math.max(0, Math.min(1, pv.intensity));
  if (pv.wind != null) o.wind = pv.wind;
  if (pv.temp != null) o.temp = pv.temp;
  if (pv.snowh != null) o.snowHours = pv.snowh;
  if (o.kind !== 'snow') o.snowHours = 0;
  if (pv.month != null) o.month = pv.month;
  else if (o.kind === 'snow' && (o.month >= 4 && o.month <= 10)) o.month = 1;
  if (pv.minutes != null) o.minutes = pv.minutes;
  o.band = bandOf(o.minutes, o.sunrise, o.sunset);
  void live;
  return o;
}
