export type WeatherKind = 'clear' | 'cloudy' | 'rain' | 'snow' | 'thunder' | 'fog';
export type TimeBand = 'morning' | 'day' | 'evening' | 'night';

export const WEATHER_LABEL: Record<WeatherKind, string> = {
  clear: '晴れ', cloudy: '曇り', rain: '雨', snow: '雪', thunder: '雷雨', fog: '霧',
};
export const BAND_LABEL: Record<TimeBand, string> = {
  morning: '朝', day: '昼', evening: '夕', night: '夜',
};

/** Open-Meteo から得た (または既定の) 現実の気象 */
export interface LiveWeather {
  kind: WeatherKind;
  code: number;
  intensity: number; // 0..1 降水・降雪の強さ
  cloud: number;     // 0..1 雲量の目安
  temp: number;
  humidity: number;
  pressure: number;
  wind: number;      // m/s
  sunrise: number;   // 現地の 0:00 からの分
  sunset: number;
  utcOffset: number; // 秒
  fetchedAt: number;
  offline: boolean;  // 取得できずに既定値で動いている
}

/** デバッグシミュレーターによる上書き (undefined = ライブ) */
export interface Override {
  kind?: WeatherKind;
  minutes?: number;
  month?: number;
  temp?: number;
  pressure?: number;
  wind?: number;
  humidity?: number;
}

/** 描画・出現判定が参照する「有効な世界の状態」 */
export interface World {
  kind: WeatherKind;
  intensity: number;
  cloud: number;
  temp: number;
  humidity: number;
  pressure: number;
  wind: number;
  month: number;       // 1..12
  minutes: number;     // 0..1440 (小数可)
  sunrise: number;
  sunset: number;
  band: TimeBand;
  simulated: boolean;  // 何かが上書きされている
}

export interface Place {
  name: string;
  sub: string;
  lat: number;
  lon: number;
  source: 'geolocation' | 'default' | 'cache';
}
