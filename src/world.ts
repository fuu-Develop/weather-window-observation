import { LiveWeather, Override, TimeBand, WeatherKind, World } from './types';
import { clamp } from './util';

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

/** デバッグ用: 天気種別を強制したときの既定の強さ・雲量 */
export const KIND_DEFAULTS: Record<WeatherKind, { intensity: number; cloud: number }> = {
  clear: { intensity: 0, cloud: 0.12 },
  cloudy: { intensity: 0, cloud: 0.9 },
  rain: { intensity: 0.7, cloud: 0.95 },
  snow: { intensity: 0.6, cloud: 0.95 },
  thunder: { intensity: 0.9, cloud: 1 },
  fog: { intensity: 0.6, cloud: 0.9 },
};

export const DEFAULT_LIVE: LiveWeather = {
  kind: 'clear', code: 0, intensity: 0, cloud: 0.1, temp: 18, humidity: 55, pressure: 1013,
  wind: 2, sunrise: 6 * 60, sunset: 18 * 60, utcOffset: 9 * 3600, fetchedAt: 0, offline: true,
};

export function bandOf(min: number, sunrise: number, sunset: number): TimeBand {
  const m = ((min % 1440) + 1440) % 1440;
  if (m < sunrise - 30 || m >= sunset + 30) return 'night';
  if (m < sunrise + 150) return 'morning';
  if (m >= sunset - 90) return 'evening';
  return 'day';
}

/** 時間帯プリセットに対応する代表的な時刻 (分) */
export function bandMinutes(b: TimeBand, sunrise: number, sunset: number): number {
  switch (b) {
    case 'morning': return sunrise + 60;
    case 'day': return Math.round((sunrise + sunset) / 2);
    case 'evening': return sunset - 25;
    default: return (sunset + 150) % 1440;
  }
}

export function seasonOf(month: number): 'spring' | 'summer' | 'autumn' | 'winter' {
  if (month >= 3 && month <= 5) return 'spring';
  if (month >= 6 && month <= 8) return 'summer';
  if (month >= 9 && month <= 11) return 'autumn';
  return 'winter';
}

/** 緯度と月から日の出・日の入りの日長を概算 (季節上書き時に使用) */
function dayLengthMinutes(lat: number, month: number): number {
  const doy = (month - 1) * 30.4 + 15;
  const decl = 23.44 * Math.sin(((2 * Math.PI) / 365) * (doy - 81)) * (Math.PI / 180);
  const x = clamp(-Math.tan((lat * Math.PI) / 180) * Math.tan(decl), -1, 1);
  return (2 * Math.acos(x) * (180 / Math.PI)) / 15 * 60;
}

export interface LocalClock { minutes: number; month: number; day: number; year: number }
export function localClock(now: Date, utcOffsetSec: number): LocalClock {
  const d = new Date(now.getTime() + utcOffsetSec * 1000);
  return {
    minutes: d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60,
    month: d.getUTCMonth() + 1, day: d.getUTCDate(), year: d.getUTCFullYear(),
  };
}

export function buildWorld(live: LiveWeather, ov: Override, lat: number, now: Date): World {
  const clk = localClock(now, live.utcOffset);
  const month = ov.month ?? clk.month;
  let sunrise = live.sunrise, sunset = live.sunset;
  if (ov.month !== undefined && ov.month !== clk.month) {
    const noon = (live.sunrise + live.sunset) / 2;
    const dl = dayLengthMinutes(lat, month);
    sunrise = Math.round(noon - dl / 2);
    sunset = Math.round(noon + dl / 2);
  }
  const minutes = ov.minutes ?? clk.minutes;
  let kind = live.kind, intensity = live.intensity, cloud = live.cloud;
  if (ov.kind) {
    kind = ov.kind;
    if (ov.kind === live.kind) { intensity = live.intensity; cloud = live.cloud; }
    else { intensity = KIND_DEFAULTS[ov.kind].intensity; cloud = KIND_DEFAULTS[ov.kind].cloud; }
  }
  const temp = ov.temp ?? live.temp;
  return {
    kind, intensity, cloud, temp,
    humidity: ov.humidity ?? live.humidity,
    pressure: ov.pressure ?? live.pressure,
    wind: ov.wind ?? live.wind,
    month, minutes, sunrise, sunset,
    band: bandOf(minutes, sunrise, sunset),
    simulated: Object.values(ov).some((v) => v !== undefined),
  };
}

/** 月の満ち欠け 0..1 (0=新月, 0.5=満月) */
export function moonPhase(now: Date): number {
  const synodic = 29.530588853;
  const ref = Date.UTC(2000, 0, 6, 18, 14);
  const days = (now.getTime() - ref) / 86400000;
  return (((days / synodic) % 1) + 1) % 1;
}
