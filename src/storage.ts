import { SpeciesId } from './data/species';

export interface Discovery {
  id: SpeciesId;
  ts: number;       // 発見した実時間 (ms)
  date: string;     // 表示用の日付
  place: string;
  weather: string;
  temp: number;
  sim: boolean;     // シミュレーション中の発見
}

export interface SaveData {
  discovered: Partial<Record<SpeciesId, Discovery>>;
  soundOn: boolean;
  volume: number;
  lastGeo?: { lat: number; lon: number };
}

const KEY = 'madobe-save-v1';

export function loadSave(): SaveData {
  const base: SaveData = { discovered: {}, soundOn: false, volume: 0.6 };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...base, ...JSON.parse(raw) };
  } catch { /* ignore */ }
  return base;
}

export function writeSave(d: SaveData) {
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* ignore */ }
}

const GEO_KEY = 'madobe-geocode-v1';
export function cachedPlaceName(lat: number, lon: number): { name: string; sub: string } | null {
  try {
    const m = JSON.parse(localStorage.getItem(GEO_KEY) || '{}');
    return m[`${lat.toFixed(2)},${lon.toFixed(2)}`] ?? null;
  } catch { return null; }
}
export function storePlaceName(lat: number, lon: number, v: { name: string; sub: string }) {
  try {
    const m = JSON.parse(localStorage.getItem(GEO_KEY) || '{}');
    m[`${lat.toFixed(2)},${lon.toFixed(2)}`] = v;
    localStorage.setItem(GEO_KEY, JSON.stringify(m));
  } catch { /* ignore */ }
}
