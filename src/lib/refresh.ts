// Jadwal cron GitHub Actions tidak bisa diandalkan (banyak laporan 2026: tidak terpicu/telat berjam-jam).
// Solusi Rp0 tanpa akun tambahan: saat aplikasi dibuka dan data > 35 menit, aplikasi memicu workflow
// "Update data & deploy" lewat API (workflow_dispatch) memakai token pengguna (izin Actions: Read & write).
import { createStore } from './store';
import { syncStore } from './store';
import { REPO } from './github';
import { dataUrl } from './wilayah';

const API = 'https://api.github.com';
const STALE_MS = 35 * 60_000;
const MIN_GAP_MS = 25 * 60_000; // jangan memicu lebih sering dari ini
const POLL_MS = 30_000;
const POLL_MAX_MS = 8 * 60_000;

export type RefreshState = 'idle' | 'running' | 'error' | 'no-permission';
export const refreshStore = createStore<{ state: RefreshState; msg?: string; lastDispatch: number }>('ts.refresh', { state: 'idle', lastDispatch: 0 });

async function api(path: string, init: RequestInit = {}) {
  const { token } = syncStore.get();
  return fetch(API + path, {
    ...init,
    headers: {
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      authorization: `Bearer ${token}`,
      ...(init.body ? { 'content-type': 'application/json' } : {}),
    },
  });
}

/** Ada run update yang sedang antre/jalan? (supaya tidak memicu dobel) */
async function runActive(): Promise<boolean> {
  for (const status of ['in_progress', 'queued']) {
    const r = await api(`/repos/${REPO}/actions/workflows/update.yml/runs?status=${status}&per_page=1`);
    if (r.status === 403 || r.status === 404) throw Object.assign(new Error('no-permission'), { code: r.status });
    if (r.ok && (await r.json()).total_count > 0) return true;
  }
  return false;
}

async function metaUpdated(): Promise<number> {
  const r = await fetch(dataUrl('hype/meta.json') + `?t=${Date.now()}`, { cache: 'no-store' });
  return r.ok ? (await r.json()).updated : 0;
}

let polling = false;
/** Tunggu sampai meta.json berganti, lalu panggil onFresh. */
async function pollUntilFresh(since: number, onFresh: () => void) {
  if (polling) return;
  polling = true;
  const start = Date.now();
  try {
    while (Date.now() - start < POLL_MAX_MS) {
      await new Promise((r) => setTimeout(r, POLL_MS));
      const u = await metaUpdated().catch(() => 0);
      if (u > since) {
        refreshStore.set((s) => ({ ...s, state: 'idle', msg: undefined }));
        onFresh();
        return;
      }
    }
    refreshStore.set((s) => ({ ...s, state: 'idle', msg: 'Update belum selesai, coba buka lagi nanti.' }));
  } finally {
    polling = false;
  }
}

/**
 * @param updated waktu data sekarang (meta.updated)
 * @param force   abaikan batas 35 menit (tombol "Perbarui sekarang")
 * @returns alasan bila tidak memicu
 */
export async function ensureFresh(updated: number, onFresh: () => void, force = false): Promise<string> {
  const { token } = syncStore.get();
  if (!token) return 'no-token';
  const now = Date.now();
  if (!force && now - updated < STALE_MS) return 'fresh';
  const st = refreshStore.get();
  try {
    if (await runActive()) {
      refreshStore.set((s) => ({ ...s, state: 'running', msg: undefined }));
      void pollUntilFresh(updated, onFresh);
      return 'running';
    }
    if (!force && now - st.lastDispatch < MIN_GAP_MS) return 'recent';
    const r = await api(`/repos/${REPO}/actions/workflows/update.yml/dispatches`, { method: 'POST', body: JSON.stringify({ ref: 'main' }) });
    if (r.status === 403 || r.status === 404) throw Object.assign(new Error('no-permission'), { code: r.status });
    if (!r.ok) throw new Error(`GitHub ${r.status}`);
    refreshStore.set({ state: 'running', lastDispatch: now });
    void pollUntilFresh(updated, onFresh);
    return 'dispatched';
  } catch (e) {
    const noPerm = (e as Error).message === 'no-permission';
    refreshStore.set((s) => ({
      ...s,
      state: noPerm ? 'no-permission' : 'error',
      msg: noPerm ? 'Token belum punya izin Actions: Read and write → update otomatis tidak aktif.' : `Gagal memicu update: ${(e as Error).message}`,
    }));
    return noPerm ? 'no-permission' : 'error';
  }
}
