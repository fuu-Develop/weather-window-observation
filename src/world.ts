import { LiveWeather, TimeBand, WeatherKind, World } from './types';

/** WMO weather code → 内部の天気種別 */
export function classifyWeather(code: number): { kind: WeatherKind; intensity: number; cloud: number } {
  if (code === 0 || code === 1) return { kind: 'clear', intensity: 0, cloud: 0.1 };
  if (code === 2) return { kind: 'clear', intensity: 0, cloud: 0.45 };
  if (code === 3) return { kind: 'cloudy', intensity: 0, cloud: 0.9 };
  if (code === 45 || code === 48) return { kind: 'fog', intensity: 0.6, cloud: 0.9 };
  const rain: Record<number, number> = {
    51: 0.25, 53: 0.35, 55: 0.45, 56: 0.35, 57: 0.5, 61: 0.45, 63: 0.7, 65: 0.95, 66: 0.6, 67: 0.9,
    80: 0.5, 81: 0.75, 82: 1,
  };
  if (rain[code] !== undefined) return { kind: 'rain', intensity: rain[code], cloud: 0.95 };
  const snow: Record<number, number> = { 71: 0.35, 73: 0.6, 75: 0.9, 77: 0.4, 85: 0.5, 86: 0.9 };
  if (snow[code] !== undefined) return { kind: 'snow', intensity: snow[code], cloud: 0.95 };
  if (code === 95) return { kind: 'thunder', intensity: 0.75, cloud: 1 };
  if (code === 96 || code === 99) return { kind: 'thunder', intensity: 1, cloud: 1 };
  return { kind: 'cloudy', intensity: 0, cloud: 0.8 };
}

export const DEFAULT_LIVE: LiveWeather = {
  kind: 'clear', code: 0, intensity: 0, cloud: 0.1, temp: 18, humidity: 55, pressure: 1013,
  wind: 2, snowfall: 0, uvIndex: NaN, sunrise: 6 * 60, sunset: 18 * 60, utcOffset: 9 * 3600, tmax: NaN, tmin: NaN, pop: NaN, hourly: [], fetchedAt: 0, offline: true,
};

export function bandOf(min: number, sunrise: number, sunset: number): TimeBand {
  const m = ((min % 1440) + 1440) % 1440;
  if (m < sunrise - 30 || m >= sunset + 30) return 'night';
  if (m < sunrise + 150) return 'morning';
  if (m >= sunset - 90) return 'evening';
  return 'day';
}

export function seasonOf(month: number): 'spring' | 'summer' | 'autumn' | 'winter' {
  if (month >= 3 && month <= 5) return 'spring';
  if (month >= 6 && month <= 8) return 'summer';
  if (month >= 9 && month <= 11) return 'autumn';
  return 'winter';
}

export interface LocalClock { minutes: number; month: number; day: number; year: number }
export function localClock(now: Date, utcOffsetSec: number): LocalClock {
  const d = new Date(now.getTime() + utcOffsetSec * 1000);
  return {
    minutes: d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60,
    month: d.getUTCMonth() + 1, day: d.getUTCDate(), year: d.getUTCFullYear(),
  };
}

const SNOW_CODES = new Set([71, 73, 75, 77, 85, 86]);
/** 現在の時刻までに雪が何時間続いているか (今日の時間ごとの実測・予報コードから数える) */
function snowHoursNow(live: LiveWeather, minutes: number): number {
  if (live.kind !== 'snow') return 0;
  const h = Math.floor(minutes / 60);
  let n = 1;
  const today = live.hourly.slice(0, 24);
  for (let i = h - 1; i >= 0 && i < today.length; i--) {
    if (SNOW_CODES.has(today[i].code)) n++; else break;
  }
  return n + (minutes % 60) / 60 - 1;
}

/** 現地の時刻・実際の天気から「いまの世界」を組み立てる */
export function buildWorld(live: LiveWeather, now: Date): World {
  const clk = localClock(now, live.utcOffset);
  const minutes = clk.minutes;
  return {
    kind: live.kind, intensity: live.intensity, cloud: live.cloud, temp: live.temp,
    humidity: live.humidity, pressure: live.pressure, wind: live.wind,
    snowHours: snowHoursNow(live, minutes),
    month: clk.month, minutes, sunrise: live.sunrise, sunset: live.sunset,
    band: bandOf(minutes, live.sunrise, live.sunset),
  };
}

/** 月の満ち欠け 0..1 (0=新月, 0.5=満月) */
export function moonPhase(now: Date): number {
  const synodic = 29.530588853;
  const ref = Date.UTC(2000, 0, 6, 18, 14);
  const days = (now.getTime() - ref) / 86400000;
  return (((days / synodic) % 1) + 1) % 1;
}
