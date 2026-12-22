export type WeatherKind = 'clear' | 'cloudy' | 'rain' | 'snow' | 'thunder' | 'fog';
export type TimeBand = 'morning' | 'day' | 'evening' | 'night';

export const WEATHER_LABEL: Record<WeatherKind, string> = {
  clear: '晴れ', cloudy: '曇り', rain: '雨', snow: '雪', thunder: '雷雨', fog: '霧',
};
export const BAND_LABEL: Record<TimeBand, string> = {
  morning: '朝', day: '昼', evening: '夕', night: '夜',
};

/** 時間ごとの予報 1 件 (現地時刻) */
export interface HourlyPoint {
  /** 'YYYY-MM-DDTHH:00' (現地時刻) */
  t: string;
  code: number;
  temp: number;
  /** 降水確率 % (取得できなければ NaN) */
  pop: number;
  day: boolean;
}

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
  /** 降雪量 cm/h (Open-Meteo の current.snowfall。無ければ 0) */
  snowfall: number;
  /** 紫外線指数 (Open-Meteo の current.uv_index)。取得できなければ NaN */
  uvIndex: number;
  sunrise: number;   // 現地の 0:00 からの分
  sunset: number;
  utcOffset: number; // 秒
  /** 今日の最高/最低気温 (℃)・降水確率の最大値 (%)。取得できなければ NaN */
  tmax: number;
  tmin: number;
  pop: number;
  /** 今日から明日までの時間ごとの予報 */
  hourly: HourlyPoint[];
  fetchedAt: number;
  offline: boolean;  // 取得できずに既定値で動いている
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
  /** 雪が降り続いている時間 (時間)。積雪の厚みの目安 */
  snowHours: number;
  month: number;       // 1..12
  minutes: number;     // 0..1440 (小数可)
  sunrise: number;
  sunset: number;
  band: TimeBand;
}

export interface Place {
  /** 市区町村名 (取得前は空) */
  city: string;
  /** 都道府県名 (日本国外・未取得は空) */
  prefName: string;
  /** 都道府県コード 1..47 (日本国外・未特定は null) */
  prefCode: number | null;
  /** 日本国外のときの国名 */
  country: string;
  lat: number;
  lon: number;
  /** geolocation=今の端末の現在地 / cache=前回の現在地 / default=位置情報なし(横浜の空を代わりに表示) */
  source: 'geolocation' | 'cache' | 'default';
  /** 位置情報が使えなかった理由 */
  error?: 'denied' | 'unavailable' | 'timeout' | 'unsupported';
}
