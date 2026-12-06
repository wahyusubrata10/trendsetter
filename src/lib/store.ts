// Penyimpanan lokal kecil + hook React. Semua akses dibungkus try/catch (mode privat, storage diblokir).
import { useSyncExternalStore } from 'react';

export function readLocal<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
export function writeLocal(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* abaikan */
  }
}

/** Store sederhana dengan persistensi localStorage. */
export function createStore<T>(key: string, initial: T) {
  let value = readLocal<T>(key, initial);
  const subs = new Set<() => void>();
  return {
    get: () => value,
    set(next: T | ((v: T) => T)) {
      value = typeof next === 'function' ? (next as (v: T) => T)(value) : next;
      writeLocal(key, value);
      subs.forEach((f) => f());
    },
    subscribe(f: () => void) {
      subs.add(f);
      return () => subs.delete(f);
    },
  };
}
export function useStore<T>(s: ReturnType<typeof createStore<T>>): T {
  return useSyncExternalStore(s.subscribe, s.get, s.get);
}

// ---------- data pengguna ----------
export interface Follows {
  regions: string[];
  keywords: string[];
}
export interface Prefs {
  quiet: [number, number];
  maxPerDay: number;
}
export interface Note {
  id: string;
  kode: string; // wilayah
  text: string;
  ts: number;
  commentId?: number; // sudah tersinkron ke GitHub
}
export interface SyncConf {
  token: string;
  login: string;
  pass: string; // kata sandi catatan (hanya di perangkat ini)
  push: boolean;
  lastSync?: number;
  lastError?: string;
}

export const followsStore = createStore<Follows>('ts.follows', { regions: [], keywords: [] });
export const prefsStore = createStore<Prefs>('ts.prefs', { quiet: [22, 6], maxPerDay: 10 });
export const notesStore = createStore<Note[]>('ts.notes', []);
export const syncStore = createStore<SyncConf>('ts.sync', { token: '', login: '', pass: '', push: false });

export function toggleRegion(kode: string) {
  followsStore.set((f) => ({ ...f, regions: f.regions.includes(kode) ? f.regions.filter((k) => k !== kode) : [...f.regions, kode].slice(-30) }));
}
export function addKeyword(k: string) {
  const kw = k.trim().toLowerCase().slice(0, 40);
  if (kw.length < 3) return;
  followsStore.set((f) => (f.keywords.includes(kw) ? f : { ...f, keywords: [...f.keywords, kw].slice(-30) }));
}
export function removeKeyword(k: string) {
  followsStore.set((f) => ({ ...f, keywords: f.keywords.filter((x) => x !== k) }));
}
