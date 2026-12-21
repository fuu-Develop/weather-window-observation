import { LiveWeather, Place } from './types';
import { classifyWeather } from './world';
import { cachedPlaceName, storePlaceName } from './storage';

export const DEFAULT_COORDS = { lat: 35.4437, lon: 139.638, name: '横浜市', sub: '神奈川県' };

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

/** Open-Meteo (キー不要) から現在の気象と日の出・日の入りを取得 */
export async function fetchWeather(lat: number, lon: number): Promise<LiveWeather> {
  const url =
    'https://api.open-meteo.com/v1/forecast' +
    `?latitude=${lat}&longitude=${lon}` +
    '&current=temperature_2m,relative_humidity_2m,surface_pressure,wind_speed_10m,weather_code' +
    '&daily=sunrise,sunset&timezone=auto&wind_speed_unit=ms&forecast_days=1';
  const j = await fetchJson(url);
  const c = j.current;
  if (!c) throw new Error('no current data');
  const cls = classifyWeather(c.weather_code);
  const sunrise = hhmm(j.daily?.sunrise?.[0] ?? '');
  const sunset = hhmm(j.daily?.sunset?.[0] ?? '');
  return {
    kind: cls.kind, code: c.weather_code, intensity: cls.intensity, cloud: cls.cloud,
    temp: c.temperature_2m, humidity: c.relative_humidity_2m, pressure: c.surface_pressure,
    wind: c.wind_speed_10m,
    sunrise: Number.isFinite(sunrise) ? sunrise : 6 * 60,
    sunset: Number.isFinite(sunset) ? sunset : 18 * 60,
    utcOffset: j.utc_offset_seconds ?? 0,
    fetchedAt: Date.now(), offline: false,
  };
}

/** BigDataCloud (キー不要) の逆ジオコーディングで市区町村名を取得 */
export async function reverseGeocode(lat: number, lon: number): Promise<{ name: string; sub: string }> {
  const hit = cachedPlaceName(lat, lon);
  if (hit) return hit;
  const url =
    'https://api.bigdatacloud.net/data/reverse-geocode-client' +
    `?latitude=${lat}&longitude=${lon}&localityLanguage=ja`;
  const j = await fetchJson(url, 8000);
  const name = j.city || j.locality || j.principalSubdivision || '';
  if (!name) throw new Error('no place');
  const sub = j.principalSubdivision && j.principalSubdivision !== name ? j.principalSubdivision : j.countryName || '';
  const v = { name, sub };
  storePlaceName(lat, lon, v);
  return v;
}

/** 位置情報の取得。拒否/失敗時は横浜市にフォールバック */
export function getPosition(fresh = false): Promise<Place> {
  const fallback: Place = {
    name: DEFAULT_COORDS.name, sub: DEFAULT_COORDS.sub, lat: DEFAULT_COORDS.lat, lon: DEFAULT_COORDS.lon,
    source: 'default',
  };
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) return resolve(fallback);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ name: '', sub: '', lat: p.coords.latitude, lon: p.coords.longitude, source: 'geolocation' }),
      () => resolve(fallback),
      { enableHighAccuracy: false, timeout: 9000, maximumAge: fresh ? 0 : 10 * 60 * 1000 },
    );
  });
}
