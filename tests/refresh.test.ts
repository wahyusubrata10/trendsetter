import { describe, it, expect, vi, beforeEach } from 'vitest';
import { syncStore } from '../src/lib/store';
import { ensureFresh, refreshStore } from '../src/lib/refresh';

const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status });

describe('pemicu update dari aplikasi', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    refreshStore.set({ state: 'idle', lastDispatch: 0 });
    syncStore.set({ token: 'tkn', login: 'x', pass: '', push: false });
  });

  it('tanpa token → tidak memicu', async () => {
    syncStore.set({ token: '', login: '', pass: '', push: false });
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    expect(await ensureFresh(0, () => {})).toBe('no-token');
    expect(f).not.toHaveBeenCalled();
  });

  it('data masih segar → tidak memanggil GitHub', async () => {
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    expect(await ensureFresh(Date.now() - 10 * 60_000, () => {})).toBe('fresh');
    expect(f).not.toHaveBeenCalled();
  });

  it('data basi & tidak ada run aktif → workflow_dispatch', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? 'GET'} ${url}`);
      if (url.includes('/runs?')) return json({ total_count: 0 });
      if (url.endsWith('/dispatches')) return new Response(null, { status: 204 });
      return json({ updated: 0 });
    }));
    expect(await ensureFresh(Date.now() - 60 * 60_000, () => {})).toBe('dispatched');
    expect(calls.some((c) => c.startsWith('POST') && c.endsWith('/actions/workflows/update.yml/dispatches'))).toBe(true);
    expect(refreshStore.get().state).toBe('running');
    // dipanggil lagi segera → tidak memicu dobel
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (url.includes('/runs?') ? json({ total_count: 0 }) : json({}))));
    expect(await ensureFresh(Date.now() - 60 * 60_000, () => {})).toBe('recent');
  });

  it('run sedang berjalan → tidak memicu, hanya menunggu', async () => {
    const f = vi.fn(async (url: string) => (url.includes('status=in_progress') ? json({ total_count: 1 }) : json({ total_count: 0 })));
    vi.stubGlobal('fetch', f);
    expect(await ensureFresh(0, () => {})).toBe('running');
    expect(f.mock.calls.some(([u]) => String(u).endsWith('/dispatches'))).toBe(false);
  });

  it('token tanpa izin Actions → pesan jelas', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ message: 'Resource not accessible' }, 403)));
    expect(await ensureFresh(0, () => {})).toBe('no-permission');
    expect(refreshStore.get().msg).toMatch(/Actions: Read and write/);
  });
});
