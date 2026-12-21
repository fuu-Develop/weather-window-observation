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

const emptySave = (): SaveData => ({ discovered: {}, local: {}, soundOn: false, volume: 0.6 });

export function loadSave(): SaveData {
  const base = emptySave();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...base, ...JSON.parse(raw) };
  } catch { /* ignore */ }
  return base;
}

/** localStorage に書き、同じ内容を IndexedDB にもミラーする (iOS が localStorage だけ消してしまうことがあるため) */
export function writeSave(d: SaveData) {
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* ignore */ }
  void idbPut(JSON.stringify(d));
}

/* ───────── IndexedDB ミラー ───────── */
const DB_NAME = 'madobe-mirror', STORE = 'kv', IDB_KEY = 'save';

function idbOpen(): Promise<IDBDatabase | null> {
  return new Promise((res) => {
    try {
      if (typeof indexedDB === 'undefined') return res(null);
      const rq = indexedDB.open(DB_NAME, 1);
      rq.onupgradeneeded = () => { rq.result.createObjectStore(STORE); };
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => res(null);
      rq.onblocked = () => res(null);
    } catch { res(null); }
  });
}
async function idbGet(): Promise<string | null> {
  const db = await idbOpen();
  if (!db) return null;
  return new Promise((res) => {
    try {
      const rq = db.transaction(STORE, 'readonly').objectStore(STORE).get(IDB_KEY);
      rq.onsuccess = () => { db.close(); res(typeof rq.result === 'string' ? rq.result : null); };
      rq.onerror = () => { db.close(); res(null); };
    } catch { res(null); }
  });
}
async function idbPut(json: string): Promise<boolean> {
  const db = await idbOpen();
  if (!db) return false;
  return new Promise((res) => {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(json, IDB_KEY);
      tx.oncomplete = () => { db.close(); res(true); };
      tx.onerror = tx.onabort = () => { db.close(); res(false); };
    } catch { res(false); }
  });
}

/** 保存データとして読める形か確認して取り出す */
function parseSave(raw: string | null): SaveData | null {
  if (!raw) return null;
  try {
    const j = JSON.parse(raw);
    if (!j || typeof j !== 'object' || typeof j.discovered !== 'object' || j.discovered === null || Array.isArray(j.discovered)) return null;
    if (j.local != null && (typeof j.local !== 'object' || Array.isArray(j.local))) return null;
    return { ...emptySave(), ...j, local: j.local ?? {} };
  } catch { return null; }
}

/** 2 つの記録を足し合わせる (同じ項目は、先に見つけた方=ts が小さい方を残す) */
function mergeSaves(a: SaveData, b: SaveData): SaveData {
  const out: SaveData = { ...b, ...a, discovered: { ...b.discovered }, local: {} };
  for (const [k, v] of Object.entries(a.discovered)) {
    const cur = (out.discovered as Record<string, Discovery>)[k];
    if (!cur || (v as Discovery).ts < cur.ts) (out.discovered as Record<string, Discovery>)[k] = v as Discovery;
  }
  for (const src of [b.local, a.local]) {
    for (const [pref, parts] of Object.entries(src ?? {})) {
      const dst = (out.local[pref] ??= {});
      for (const [part, v] of Object.entries(parts ?? {})) {
        const cur = (dst as Record<string, LocalDiscovery>)[part];
        if (!cur || (v as LocalDiscovery).ts < cur.ts) (dst as Record<string, LocalDiscovery>)[part] = v as LocalDiscovery;
      }
    }
  }
  return out;
}

const countOf = (d: SaveData) => Object.keys(d.discovered).length + Object.values(d.local ?? {}).reduce((n, p) => n + Object.keys(p ?? {}).length, 0);

/**
 * 起動時の自動復元。localStorage が空でも IndexedDB に残っていれば戻し、
 * IndexedDB が空なら localStorage の内容を書き込む。どちらにもある場合は足し合わせて両方へ揃える。
 * save は参照を保ったまま中身を書き換える。何か戻したら true。
 */
export async function syncFromMirror(save: SaveData): Promise<boolean> {
  let restored = false;
  const before = countOf(save);
  try {
    const fromIdb = parseSave(await idbGet());
    let fromLs: SaveData | null = null;
    try { fromLs = parseSave(localStorage.getItem(KEY)); } catch { /* ignore */ }
    const lsEmpty = !fromLs;
    if (fromIdb) {
      const merged = mergeSaves(save, fromIdb);
      if (countOf(merged) > countOf(save) || lsEmpty) {
        // localStorage が消えていた場合は設定 (音量など) も戻す
        const base = lsEmpty ? { ...merged, soundOn: fromIdb.soundOn, volume: fromIdb.volume } : merged;
        replaceSave(save, base);
        restored = countOf(base) > before;
      }
    }
    writeSave(save);   // 両方を同じ内容にそろえる (IndexedDB が空ならここで初回ミラー)
  } catch { /* ignore */ }
  return restored;
}

function replaceSave(target: SaveData, src: SaveData) {
  for (const k of Object.keys(target)) delete (target as unknown as Record<string, unknown>)[k];
  Object.assign(target, src);
}

/** OS による自動消去を避けるよう、永続ストレージをお願いする (非対応・拒否・エラーは無視) */
export function requestPersistentStorage() {
  try { void navigator.storage?.persist?.().catch(() => {}); } catch { /* ignore */ }
}

/* ───────── バックアップ (書き出し / 復元) ───────── */
const BACKUP_PREFIX = 'KKM1:';
const toB64 = (s: string) => { const b = new TextEncoder().encode(s); let t = ''; b.forEach((c) => { t += String.fromCharCode(c); }); return btoa(t); };
const fromB64 = (s: string) => { const t = atob(s); const b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return new TextDecoder().decode(b); };

/** 図鑑・設定を 1 本の文字列にする (現在地の座標は含めない) */
export function exportBackup(d: SaveData): string {
  const { discovered, local, soundOn, volume } = d;
  return BACKUP_PREFIX + toB64(JSON.stringify({ discovered, local, soundOn, volume }));
}

/** バックアップ文字列を読む。形式が違えば null。(素の JSON も受け付ける) */
export function parseBackup(text: string): SaveData | null {
  const t = text.trim().replace(/\s+/g, '');
  try {
    const json = t.startsWith(BACKUP_PREFIX) ? fromB64(t.slice(BACKUP_PREFIX.length)) : text.trim().startsWith('{') ? text.trim() : fromB64(t);
    return parseSave(json);
  } catch { return null; }
}

/** 復元: 中身を置き換えて localStorage と IndexedDB の両方に書く */
export function applyBackup(target: SaveData, data: SaveData) {
  const keepGeo = target.lastGeo;
  replaceSave(target, { ...emptySave(), ...data, lastGeo: keepGeo });
  writeSave(target);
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
