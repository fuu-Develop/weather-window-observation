import { HourlyPoint, LiveWeather, Place } from './types';
import { classifyWeather } from './world';
import { GeoName, cachedPlaceName, storePlaceName } from './storage';
import { nearestPref, prefByIso, prefByName } from './data/prefectureData';

/** 位置情報が使えないときに「空だけ」借りる座標 (横浜)。ご当地要素は出さない */
export const DEFAULT_COORDS = { lat: 35.4437, lon: 139.638 };

async function fetchJson(url: string, timeoutMs = 10000): Promise<any> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

const hhmm = (iso: string) => {
  const m = /T(\d{2}):(\d{2})/.exec(iso);
  return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : NaN;
};

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);

function parseHourly(h: any): HourlyPoint[] {
  const t: string[] = h?.time ?? [];
  return t.map((time, i) => ({
    t: time,
    code: num(h.weather_code?.[i]),
    temp: num(h.temperature_2m?.[i]),
    pop: num(h.precipitation_probability?.[i]),
    day: h.is_day ? h.is_day[i] === 1 : true,
  })).filter((p) => Number.isFinite(p.code) && Number.isFinite(p.temp));
}

/** Open-Meteo (キー不要) から現在の気象と日の出・日の入りを取得 */
export async function fetchWeather(lat: number, lon: number): Promise<LiveWeather> {
  const url =
    'https://api.open-meteo.com/v1/forecast' +
    `?latitude=${lat}&longitude=${lon}` +
    '&current=temperature_2m,relative_humidity_2m,surface_pressure,wind_speed_10m,weather_code,is_day,snowfall,uv_index' +
    '&hourly=weather_code,temperature_2m,precipitation_probability,is_day' +
    '&daily=sunrise,sunset,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&wind_speed_unit=ms&forecast_days=2';
  const j = await fetchJson(url);
  const c = j.current;
  if (!c) throw new Error('no current data');
  const snowfall = num(c.snowfall) > 0 ? num(c.snowfall) : 0;
  let cls = classifyWeather(c.weather_code);
  // 天気コードが雪でなくても降雪量があれば雪として扱う
  if (snowfall > 0 && cls.kind !== 'snow') cls = { kind: 'snow', intensity: Math.min(1, 0.3 + snowfall * 0.35), cloud: 0.95 };
  const sunrise = hhmm(j.daily?.sunrise?.[0] ?? '');
  const sunset = hhmm(j.daily?.sunset?.[0] ?? '');
  return {
    kind: cls.kind, code: c.weather_code, intensity: cls.intensity, cloud: cls.cloud,
    temp: c.temperature_2m, humidity: c.relative_humidity_2m, pressure: c.surface_pressure,
    wind: c.wind_speed_10m, snowfall, uvIndex: num(c.uv_index),
    sunrise: Number.isFinite(sunrise) ? sunrise : 6 * 60,
    sunset: Number.isFinite(sunset) ? sunset : 18 * 60,
    utcOffset: j.utc_offset_seconds ?? 0,
    tmax: num(j.daily?.temperature_2m_max?.[0]),
    tmin: num(j.daily?.temperature_2m_min?.[0]),
    pop: num(j.daily?.precipitation_probability_max?.[0]),
    hourly: parseHourly(j.hourly),
    fetchedAt: Date.now(), offline: false,
  };
}

/** BigDataCloud (キー不要) の逆ジオコーディングで 都道府県 + 市区町村 を特定する */
export async function reverseGeocode(lat: number, lon: number): Promise<GeoName> {
  const hit = cachedPlaceName(lat, lon);
  if (hit) return hit;
  const url =
    'https://api.bigdatacloud.net/data/reverse-geocode-client' +
    `?latitude=${lat}&longitude=${lon}&localityLanguage=ja`;
  const j = await fetchJson(url, 8000);
  const jp = j.countryCode === 'JP';
  const pref = jp ? (prefByIso(j.principalSubdivisionCode) ?? prefByName(j.principalSubdivision)) : null;
  const city = (j.city || j.locality || '').toString();
  if (!pref && !city && !j.principalSubdivision) throw new Error('no place');
  const v: GeoName = {
    city: city || (pref ? '' : j.principalSubdivision || ''),
    prefName: pref ? pref.name : '',
    prefCode: pref ? pref.code : null,
    country: jp ? '日本' : j.countryName || '',
  };
  storePlaceName(lat, lon, v);
  return v;
}

/** 逆ジオコーディングが失敗したときの近似 (県庁所在地がいちばん近い県) */
export function approxPlace(lat: number, lon: number): GeoName {
  const p = nearestPref(lat, lon);
  return { city: '', prefName: p ? p.name : '', prefCode: p ? p.code : null, country: p ? '日本' : '' };
}

/** 2 地点のおおよその距離 (km) */
export function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad), y = (b.lat - a.lat) * rad;
  return Math.hypot(x, y) * 6371;
}

/** 位置情報の取得。拒否/失敗時は理由つきで横浜の座標にフォールバック (ご当地要素なし)。fresh なら端末に残っている古い位置を使わない */
export function getPosition(fresh = false): Promise<Place> {
  const fallback = (error: Place['error']): Place => ({
    city: '', prefName: '', prefCode: null, country: '', lat: DEFAULT_COORDS.lat, lon: DEFAULT_COORDS.lon, source: 'default', error,
  });
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) return resolve(fallback('unsupported'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ city: '', prefName: '', prefCode: null, country: '', lat: p.coords.latitude, lon: p.coords.longitude, source: 'geolocation' }),
      (e) => resolve(fallback(e.code === 1 ? 'denied' : e.code === 3 ? 'timeout' : 'unavailable')),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: fresh ? 0 : 60 * 1000 },
    );
  });
}
