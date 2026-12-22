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
  /** 紫外線指数を表示するか。未設定は表示する */
  showUv?: boolean;
  lastGeo?: { lat: number; lon: number };
  /** 図鑑をリセット / バックアップから復元した時刻。古い写しと突き合わせたとき、消した記録が復活しないようにする印 */
  epoch?: number;
}

// 保存キーは旧名称のまま (変更すると既存ユーザーの図鑑が消えるため)
const KEY = 'madobe-save-v1';

const emptySave = (): SaveData => ({ discovered: {}, local: {}, soundOn: false, volume: 0.6 });

/* ───────── 読み込みと検査 ───────── */
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' ? v.slice(0, 80) : '');
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const PARTS: LocalPart[] = ['landmark', 'creature', 'plant'];

/** 1 件の記録。日時が読めないものは壊れているとみなして捨てる (図鑑の表示が止まらないように) */
function cleanRecord(v: unknown): LocalDiscovery | null {
  if (!isObj(v) || !str(v.date)) return null;
  return { ts: num(v.ts, 0), date: str(v.date), place: str(v.place), weather: str(v.weather), temp: num(v.temp, 0) };
}

/** 保存データとして読める形か確認し、知っている項目だけを取り出す。形が違えば null */
function parseSave(raw: string | null): SaveData | null {
  if (!raw) return null;
  try {
    const j: unknown = JSON.parse(raw);
    if (!isObj(j) || !isObj(j.discovered) || (j.local != null && !isObj(j.local))) return null;
    const out = emptySave();
    for (const [id, v] of Object.entries(j.discovered)) {
      const r = /^[a-z][\w-]*$/i.test(id) ? cleanRecord(v) : null;
      if (r) out.discovered[id as SpeciesId] = { id: id as SpeciesId, ...r };
    }
    for (const [code, parts] of Object.entries(j.local ?? {})) {
      if (!/^\d{1,2}$/.test(code) || !isObj(parts)) continue;
      for (const part of PARTS) {
        const r = cleanRecord(parts[part]);
        if (r) (out.local[code] ??= {})[part] = r;
      }
    }
    out.soundOn = j.soundOn === true;
    out.volume = Math.min(1, Math.max(0, num(j.volume, out.volume)));
    if (typeof j.showUv === 'boolean') out.showUv = j.showUv;
    if (isObj(j.lastGeo) && typeof j.lastGeo.lat === 'number' && typeof j.lastGeo.lon === 'number') out.lastGeo = { lat: j.lastGeo.lat, lon: j.lastGeo.lon };
    if (num(j.epoch, 0) > 0) out.epoch = j.epoch as number;
    return out;
  } catch { return null; }
}

const readLocal = () => { try { return parseSave(localStorage.getItem(KEY)); } catch { return null; } };

let startedEmpty = false;   // 起動した瞬間に localStorage が空だったか (その後の書き込みに影響されないよう覚えておく)
export function loadSave(): SaveData {
  const d = readLocal();
  startedEmpty = !d;
  return d ?? emptySave();
}

/** localStorage に書き、同じ内容を IndexedDB にもミラーする (片方だけ消えても戻せるように) */
export function writeSave(d: SaveData) {
  const json = JSON.stringify(d);
  try { localStorage.setItem(KEY, json); } catch { /* ignore */ }
  mirror(json);
}

/* ───────── IndexedDB ミラー ───────── */
const DB_NAME = 'madobe-mirror', STORE = 'kv', IDB_KEY = 'save';

/** IndexedDB で 1 回だけ操作する。使えない・失敗したときは例外 (「空だった」と「読めなかった」を区別するため) */
function idbRun<T>(mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((res, rej) => {
    // iOS では返事が来ないまま止まることがあるので、待ちすぎない
    setTimeout(() => rej(new Error('IndexedDB timeout')), 4000);
    const open = indexedDB.open(DB_NAME, 1);
    open.onupgradeneeded = () => { open.result.createObjectStore(STORE); };
    open.onerror = () => rej(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction(STORE, mode);
        const rq = op(tx.objectStore(STORE));
        tx.oncomplete = () => { db.close(); res(rq.result); };
        tx.onabort = () => { db.close(); rej(tx.error); };
      } catch (e) { db.close(); rej(e); }
    };
  });
}

// 起動時の突き合わせが済むまでは書かない (残っていた記録を、空のデータで上書きしてしまわないように)
let mirrorReady = false, mirrorBusy = false;
let pending: string | null = null;
/** 書き込みは 1 つずつ。待っている間に何度変わっても、最後の内容だけを書く */
function mirror(json: string) {
  pending = json;
  if (mirrorReady && !mirrorBusy) void flushMirror();
}
async function flushMirror() {
  mirrorBusy = true;
  while (pending !== null) {
    const json = pending; pending = null;
    try { await idbRun('readwrite', (s) => s.put(json, IDB_KEY)); } catch { /* localStorage 側には保存済み */ }
  }
  mirrorBusy = false;
}

/* ───────── 突き合わせ ───────── */
const older = <T extends LocalDiscovery>(a: T | undefined, b: T | undefined) => (!a ? b : !b ? a : b.ts < a.ts ? b : a);

/**
 * 別の写し (IndexedDB や別のタブ) の図鑑を save に取り込む。
 * 新しくリセット/復元された側があればそちらに従い、同じなら足し合わせる (同じ項目は先に見つけた方)。変化があれば true
 */
function absorb(save: SaveData, other: SaveData): boolean {
  const before = JSON.stringify([save.discovered, save.local]);
  const mine = save.epoch ?? 0, theirs = other.epoch ?? 0;
  if (theirs > mine) { save.discovered = other.discovered; save.local = other.local; save.epoch = other.epoch; }
  else if (theirs === mine) {
    for (const id of Object.keys(other.discovered) as SpeciesId[]) save.discovered[id] = older(save.discovered[id], other.discovered[id]);
    for (const [code, parts] of Object.entries(other.local)) {
      const dst = (save.local[code] ??= {});
      for (const part of PARTS) { const r = older(dst[part], parts[part]); if (r) dst[part] = r; }
    }
  }
  return JSON.stringify([save.discovered, save.local]) !== before;
}

export const countRecords = (d: SaveData) => Object.keys(d.discovered).length
  + Object.values(d.local).reduce((n, p) => n + Object.keys(p).length, 0);

/**
 * 起動時の自動復元。localStorage が消えていても IndexedDB に残っていれば戻し、
 * IndexedDB が空なら localStorage の内容を写す。save は同じオブジェクトのまま書き換える。記録が戻ったら true。
 */
export async function syncFromMirror(save: SaveData): Promise<boolean> {
  let raw: unknown;
  for (let i = 0; ; i++) {
    try { raw = await idbRun('readonly', (s) => s.get(IDB_KEY)); break; }
    catch { if (i >= 2) return false; }   // 何度か試しても読めないときは、残っているかもしれない写しに触らない
    await new Promise((r) => setTimeout(r, 1500));
  }
  const saved = parseSave(typeof raw === 'string' ? raw : null);
  let restored = false;
  if (saved) {
    restored = absorb(save, saved) && countRecords(save) > 0;
    if (startedEmpty && (save.epoch ?? 0) <= (saved.epoch ?? 0)) { save.soundOn = saved.soundOn; save.volume = saved.volume; save.showUv ??= saved.showUv; save.lastGeo ??= saved.lastGeo; }
  }
  mirrorReady = true;
  writeSave(save);
  return restored;
}

/** 別のタブで図鑑が更新されたら取り込む (古い内容のまま上書きして、発見を消してしまわないように) */
export function watchOtherTabs(save: SaveData, onChange: () => void) {
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    const other = parseSave(e.newValue);
    if (other && absorb(save, other)) onChange();
  });
}

/** 図鑑をすべて消す */
export function resetRecords(save: SaveData) {
  save.discovered = {}; save.local = {}; save.epoch = Date.now();
  writeSave(save);
}

/** OS による自動消去を避けるよう、永続ストレージをお願いする (非対応・拒否・エラーは無視) */
export function requestPersistentStorage() {
  try { navigator.storage?.persist?.()?.catch(() => {}); } catch { /* ignore */ }
}

/* ───────── バックアップ (書き出し / 復元) ───────── */
// 以前は 'KKM1:' だったが、iPhone が「英字 + コロン」を URL とみなして小文字に変えることがあるため、URL に見えない形にする
const BACKUP_PREFIX = 'KKM1_';
const toB64 = (s: string) => { const b = new TextEncoder().encode(s); let t = ''; b.forEach((c) => { t += String.fromCharCode(c); }); return btoa(t); };
const fromB64 = (s: string) => { const t = atob(s); const b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return new TextDecoder().decode(b); };

/** 図鑑・設定を 1 本の文字列にする (現在地の座標は含めない) */
export function exportBackup(d: SaveData): string {
  const { discovered, local, soundOn, volume, showUv } = d;
  return BACKUP_PREFIX + toB64(JSON.stringify({ discovered, local, soundOn, volume, showUv }));
}

/** 文章の中から最初の {...} を取り出す (前後に余計な文字が付いていても読めるように)。閉じていなければ null */
function cutJson(s: string): string | null {
  const from = s.indexOf('{');
  if (from < 0) return null;
  let depth = 0, quoted = false;
  for (let i = from; i < s.length; i++) {
    const c = s[i];
    if (quoted) { if (c === '\\') i++; else if (c === '"') quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return s.slice(from, i + 1);
  }
  return null;
}
function readB64(s: string): SaveData | null {
  let body = /^[A-Za-z0-9+/]*/.exec(s)![0];
  if (body.length % 4 === 1) body = body.slice(0, -1);
  try { return parseSave(cutJson(fromB64(body + '='.repeat((4 - (body.length % 4)) % 4)))); } catch { return null; }
}
/** Base64 の本体を探して読む。先頭の目印には頼らない (本体は必ず '{"' = 'eyJ' で始まる)。二重に貼られていれば後ろを優先 */
function findB64(s: string): SaveData | null {
  for (let i = s.lastIndexOf('eyJ'); i >= 0; i = i ? s.lastIndexOf('eyJ', i - 1) : -1) {
    const d = readB64(s.slice(i));
    if (d) return d;
  }
  return null;
}

/**
 * バックアップ文字列を読む。形式が違えば null。
 * コピーや貼り付けの途中で、先頭の目印が変わる・URL 用の記号になる・改行や見えない文字が混ざる・
 * 前後に文章が付く・二重に貼られる、といったことがあっても読む。素の JSON も受け付ける
 */
export function parseBackup(text: string): SaveData | null {
  const clean = text.replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g, '').trim();
  const plain = [clean];
  if (/%[0-9a-f]{2}/i.test(clean)) { try { plain.push(decodeURIComponent(clean)); } catch { /* URL 用の記号ではなかった */ } }
  for (const t of plain) {
    const d = findB64(t.replace(/\s+/g, '')) ?? findB64(t.replace(/ /g, '+'))   // '+' が空白に化けた場合
      ?? parseSave(cutJson(t)) ?? parseSave(cutJson(t.replace(/[\r\n]+/g, '')));
    if (d) return d;
  }
  return null;
}

/**
 * 復元: 図鑑と設定を置き換えて localStorage と IndexedDB の両方に書く (現在地はこの端末のものを残す)。
 * save はその場で書き換わる。戻り値は、どちらかに実際に保存できたか
 */
export async function applyBackup(save: SaveData, data: SaveData): Promise<boolean> {
  const { discovered, local, soundOn, volume } = data;
  Object.assign(save, { discovered, local, soundOn, volume, epoch: Date.now() });
  if (data.showUv !== undefined) save.showUv = data.showUv;   // 古いバックアップには無いので、そのときは今の設定のまま
  mirrorReady = true;   // 本人が置き換えると決めたので、起動時の突き合わせを待たずに書く
  writeSave(save);
  if (readLocal()?.epoch === save.epoch) return true;
  try { await idbRun('readwrite', (s) => s.put(JSON.stringify(save), IDB_KEY)); return true; } catch { return false; }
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
