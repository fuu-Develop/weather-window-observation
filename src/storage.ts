import { SpeciesId } from './data/species';
import { LocalPart } from './data/prefectureData';

export interface Discovery {
  id: SpeciesId;
  ts: number;       // 発見した実時間 (ms)
  date: string;     // 表示用の日付
  place: string;    // 発見した市区町村
  weather: string;
  temp: number;
}

/** ご当地コレクションの記録 (都道府県コード × 遠景/生き物/植物) */
export interface LocalDiscovery {
  ts: number;
  date: string;
  place: string;    // 発見した市区町村 (都道府県名つき)
  weather: string;
  temp: number;
}
export type LocalSave = Record<string, Partial<Record<LocalPart, LocalDiscovery>>>;

export interface SaveData {
  discovered: Partial<Record<SpeciesId, Discovery>>;
  local: LocalSave;
  soundOn: boolean;
  volume: number;
  lastGeo?: { lat: number; lon: number };
}

// 保存キーは旧名称のまま (変更すると既存ユーザーの図鑑が消えるため)
const KEY = 'madobe-save-v1';

export function loadSave(): SaveData {
  const base: SaveData = { discovered: {}, local: {}, soundOn: false, volume: 0.6 };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...base, ...JSON.parse(raw) };
  } catch { /* ignore */ }
  return base;
}

export function writeSave(d: SaveData) {
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* ignore */ }
}

export interface GeoName { city: string; prefName: string; prefCode: number | null; country: string }
const GEO_KEY = 'madobe-geocode-v2';
export function cachedPlaceName(lat: number, lon: number): GeoName | null {
  try {
    const m = JSON.parse(localStorage.getItem(GEO_KEY) || '{}');
    return m[`${lat.toFixed(2)},${lon.toFixed(2)}`] ?? null;
  } catch { return null; }
}
export function storePlaceName(lat: number, lon: number, v: GeoName) {
  try {
    const m = JSON.parse(localStorage.getItem(GEO_KEY) || '{}');
    m[`${lat.toFixed(2)},${lon.toFixed(2)}`] = v;
    localStorage.setItem(GEO_KEY, JSON.stringify(m));
  } catch { /* ignore */ }
}
