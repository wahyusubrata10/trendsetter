import { useEffect, useMemo, useState } from 'react';
import {
  loadNasional, loadProvHype, loadSearch, loadTrends, loadMeta, clearHypeCache, matchKeyword, regionOf, timeAgo, fmtTraffic, CAT,
  type Nasional, type ProvHype, type SearchTopic, type Trends,
} from '../lib/hype';
import { provOf, type WilayahIndex } from '../lib/wilayah';
import { followsStore, notesStore, syncStore, prefsStore, useStore, toggleRegion, addKeyword, removeKeyword } from '../lib/store';
import {
  verifyToken, pushSettings, subscribePush, unsubscribePush, currentSubscription, pullNotes, pushPendingNotes,
  pushSupported, isIos, isStandalone, scheduleSettingsSync, REPO,
} from '../lib/github';
import { NoteList, placeName } from './Notes';
import { refreshStore, ensureFresh } from '../lib/refresh';

export default function Ikuti({ idx, onPlace }: { idx: WilayahIndex; onPlace: (k: string) => void }) {
  const follows = useStore(followsStore);
  const notes = useStore(notesStore);
  const [nas, setNas] = useState<Nasional | null>(null);
  const [provData, setProvData] = useState<Record<string, ProvHype | null>>({});
  const [search, setSearch] = useState<SearchTopic[] | null>(null);
  const [trends, setTrends] = useState<Trends | null>(null);
  const [kw, setKw] = useState('');

  useEffect(() => {
    loadNasional().then(setNas, () => {});
    loadTrends().then(setTrends, () => {});
  }, []);
  useEffect(() => {
    if (follows.keywords.length && !search) loadSearch().then(setSearch, () => setSearch([]));
  }, [follows.keywords.length, search]);
  useEffect(() => {
    const provs = [...new Set(follows.regions.filter((k) => k.includes('.')).map(provOf))];
    for (const p of provs) if (!(p in provData)) loadProvHype(p).then((d) => setProvData((x) => ({ ...x, [p]: d })), () => {});
  }, [follows.regions, provData]);

  const kwMatches = useMemo(() => {
    const out: Record<string, { topics: SearchTopic[]; searches: { q: string; traffic: number; geo: string }[] }> = {};
    for (const k of follows.keywords) {
      const topics = (search ?? []).filter((t) => matchKeyword(t.label, k)).sort((a, b) => b.n24 - a.n24).slice(0, 5);
      const searches: { q: string; traffic: number; geo: string }[] = [];
      const seen = new Set<string>();
      for (const [geo, list] of [['', trends?.nasional ?? []] as const, ...Object.entries(trends?.prov ?? {})]) {
        for (const t of list) if (matchKeyword(t.q, k) && !seen.has(t.q + geo)) {
          seen.add(t.q + geo);
          searches.push({ q: t.q, traffic: t.traffic, geo });
        }
      }
      out[k] = { topics, searches: searches.sort((a, b) => b.traffic - a.traffic).slice(0, 5) };
    }
    return out;
  }, [follows.keywords, search, trends]);

  return (
    <section className="page">
      <header>
        <h1>Ikuti</h1>
      </header>
      <p className="lead">Pantau wilayah & kata kunci pilihanmu. Bisa dapat notifikasi kalau tiba-tiba rame.</p>

      <h2>Wilayah</h2>
      {follows.regions.length === 0 && <p className="muted-text">Belum ada. Buka wilayah di Peta lalu ketuk ☆ Ikuti.</p>}
      <ul className="follow-list">
        {follows.regions.map((k) => {
          const w = idx.byKode.get(k);
          const r = regionOf(k, nas, provData[provOf(k)] ?? null);
          const topicId = r?.t[0];
          const topic = topicId ? provData[provOf(k)]?.topics[topicId] ?? nas?.topics.find((t) => t.id === topicId) : undefined;
          return (
            <li key={k}>
              <button className="follow-main" onClick={() => onPlace(k)}>
                <strong>{w ? placeName(idx, k) : k}</strong>
                <small>{r ? `${r.n} berita 24 jam · ${r.m} media` : 'Belum ada sinyal 24 jam terakhir'}</small>
                {topic && <span className="follow-topic">🔥 {topic.label}</span>}
              </button>
              <button className="icon-btn" onClick={() => toggleRegion(k)} aria-label="Berhenti ikuti">
                ✕
              </button>
            </li>
          );
        })}
      </ul>

      <h2>Kata kunci</h2>
      <form
        className="kw-form"
        onSubmit={(e) => {
          e.preventDefault();
          addKeyword(kw);
          setKw('');
        }}
      >
        <input value={kw} onChange={(e) => setKw(e.target.value)} placeholder="mis. gas melon, banjir, sepatu lari" maxLength={40} enterKeyHint="done" />
        <button className="btn" disabled={kw.trim().length < 3}>
          Ikuti
        </button>
      </form>
      {follows.keywords.map((k) => {
        const m = kwMatches[k];
        return (
          <div key={k} className="kw-block">
            <div className="kw-head">
              <b>“{k}”</b>
              <button className="icon-btn" onClick={() => removeKeyword(k)} aria-label="Hapus kata kunci">
                ✕
              </button>
            </div>
            {!search && <small className="muted-text">Memuat…</small>}
            {search && m && !m.topics.length && !m.searches.length && <small className="muted-text">Belum muncul di berita 48 jam & pencarian Google 3 hari terakhir.</small>}
            {m?.searches.map((s) => (
              <div key={s.q + s.geo} className="kw-hit">
                🔎 <b>{s.q}</b> dicari di Google {s.geo ? `· ${idx.byKode.get(s.geo)?.nama ?? s.geo}` : '· nasional'} <em>{fmtTraffic(s.traffic)}</em>
              </div>
            ))}
            {m?.topics.map((t) => (
              <button key={t.id} className="kw-hit as-btn" onClick={() => t.locs[0] && onPlace(t.locs[0])}>
                <span className="cat-dot" style={{ background: CAT[t.cat]?.color }} /> {t.label}
                <small>
                  {' '}
                  · {t.locs[0] ? placeName(idx, t.locs[0]) : ''} · {t.n24} berita · {timeAgo(t.last)}
                </small>
              </button>
            ))}
          </div>
        );
      })}

      <h2>Catatan Lapangan</h2>
      {notes.length === 0 && <p className="muted-text">Belum ada. Buka wilayah di Peta → “📝 Catatan”.</p>}
      <NoteList notes={notes} idx={idx} onPlace={onPlace} />

      <SyncSettings />
    </section>
  );
}

function SyncSettings() {
  const sync = useStore(syncStore);
  const refresh = useStore(refreshStore);
  const prefs = useStore(prefsStore);
  const [token, setToken] = useState('');
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [subscribed, setSubscribed] = useState<boolean | null>(null);

  useEffect(() => {
    currentSubscription().then((s) => setSubscribed(!!s), () => setSubscribed(false));
  }, [sync.push]);

  const run = async (label: string, fn: () => Promise<string | void>) => {
    setBusy(label);
    setMsg(null);
    try {
      const r = await fn();
      if (r) setMsg(r);
    } catch (e) {
      setMsg('⚠️ ' + (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const connect = () =>
    run('token', async () => {
      const login = await verifyToken(token.trim());
      syncStore.set((c) => ({ ...c, token: token.trim(), login }));
      setToken('');
      return `Terhubung sebagai ${login}.`;
    });
  const savePass = () =>
    run('pass', async () => {
      if (pass.length < 8) throw new Error('Kata sandi minimal 8 karakter');
      syncStore.set((c) => ({ ...c, pass }));
      setPass('');
      const up = await pushPendingNotes();
      const r = await pullNotes();
      return `Kata sandi disimpan di HP ini. ${up} catatan dikirim, ${r.total} catatan dari GitHub${r.failed ? `, ${r.failed} tidak bisa dibuka (kata sandi beda?)` : ''}.`;
    });
  const enablePush = () =>
    run('push', async () => {
      await subscribePush();
      syncStore.set((c) => ({ ...c, push: true }));
      setSubscribed(true);
      await pushSettings({ test: true });
      return 'Notifikasi aktif. Notifikasi tes akan masuk dalam ±1–2 menit.';
    });
  const disablePush = () =>
    run('push', async () => {
      await unsubscribePush();
      syncStore.set((c) => ({ ...c, push: false }));
      setSubscribed(false);
      if (sync.token) await pushSettings();
      return 'Notifikasi dimatikan.';
    });
  const disconnect = () => {
    if (!confirm('Putuskan token & kata sandi dari HP ini? Catatan lokal tetap ada.')) return;
    syncStore.set({ token: '', login: '', pass: '', push: false });
  };

  const iosNeedsInstall = isIos() && !isStandalone();

  return (
    <div className="settings">
      <h2>Notifikasi & sinkronisasi</h2>

      <div className="step">
        <b>1. Hubungkan GitHub</b>
        {sync.token ? (
          <>
          <p>
            ✅ Terhubung sebagai <b>{sync.login}</b>.{' '}
            <button className="link-btn inline" onClick={disconnect}>
              Putuskan
            </button>
          </p>
          <p>
            {refresh.state === 'no-permission' ? (
              <>⚠️ {refresh.msg} Edit token di GitHub → tambah <b>Actions: Read and write</b>.</>
            ) : refresh.state === 'running' ? (
              <>🔄 Sedang memperbarui data di GitHub (±2–3 menit)…</>
            ) : (
              <>🔄 Update otomatis aktif: data diperbarui saat aplikasi dibuka & data &gt; 35 menit.</>
            )}{' '}
            {refresh.state !== 'running' && (
              <button
                className="link-btn inline"
                disabled={!!busy}
                onClick={() =>
                  run('refresh', async () => {
                    const m = await loadMeta();
                    const r = await ensureFresh(m?.updated ?? 0, () => (clearHypeCache(), location.reload()), true);
                    return r === 'dispatched' ? 'Update dipicu. Data baru masuk ±2–3 menit, halaman akan dimuat ulang otomatis.' : r === 'running' ? 'Update sedang berjalan, tunggu sebentar.' : refreshStore.get().msg ?? r;
                  })
                }
              >
                Perbarui sekarang
              </button>
            )}
          </p>
          </>
        ) : (
          <>
            <p className="muted-text">
              Buat token di GitHub → Settings → Developer settings → <b>Fine-grained tokens</b> → Generate new token. Repository access: <b>Only select repositories → {REPO.split('/')[1]}</b>.
              Permissions → Repository → <b>Issues: Read and write</b> dan <b>Actions: Read and write</b> (untuk update otomatis). Salin tokennya ke sini. Token hanya disimpan di HP ini.
            </p>
            <div className="kw-form">
              <input type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder="github_pat_…" autoComplete="off" />
              <button className="btn" onClick={connect} disabled={!token.trim() || !!busy}>
                {busy === 'token' ? 'Mengecek…' : 'Hubungkan'}
              </button>
            </div>
          </>
        )}
      </div>

      <div className="step">
        <b>2. Kata sandi catatan</b>
        {sync.pass ? (
          <p>
            ✅ Tersimpan di HP ini.{' '}
            <button className="link-btn inline" onClick={() => run('pull', async () => {
              const r = await pullNotes();
              return `${r.total} catatan dari GitHub${r.failed ? `, ${r.failed} tidak bisa dibuka` : ''}.`;
            })} disabled={!sync.token || !!busy}>
              Ambil ulang catatan
            </button>
          </p>
        ) : (
          <>
            <p className="muted-text">Dipakai untuk mengunci catatan sebelum dikirim ke GitHub. Pakai kata sandi yang sama di HP lain. Kalau lupa, catatan lama tidak bisa dibuka.</p>
            <div className="kw-form">
              <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="min. 8 karakter" autoComplete="new-password" />
              <button className="btn" onClick={savePass} disabled={pass.length < 8 || !!busy}>
                Simpan
              </button>
            </div>
          </>
        )}
      </div>

      <div className="step">
        <b>3. Notifikasi push</b>
        {!pushSupported() ? (
          <p className="muted-text">Browser ini belum mendukung notifikasi push.</p>
        ) : iosNeedsInstall ? (
          <p className="muted-text">Di iPhone: install dulu (Safari → Bagikan → Tambah ke Layar Utama), lalu buka Trendsetter dari ikon di layar utama.</p>
        ) : sync.push && subscribed ? (
          <p>
            ✅ Aktif.{' '}
            <button className="link-btn inline" onClick={() => run('test', async () => (await pushSettings({ test: true }), 'Notifikasi tes dikirim, tunggu ±1–2 menit.'))} disabled={!!busy}>
              Kirim tes
            </button>{' '}
            ·{' '}
            <button className="link-btn inline" onClick={disablePush} disabled={!!busy}>
              Matikan
            </button>
          </p>
        ) : (
          <button className="btn" onClick={enablePush} disabled={!sync.token || !!busy}>
            {busy === 'push' ? 'Mengaktifkan…' : 'Aktifkan notifikasi'}
          </button>
        )}
        {!sync.token && <p className="muted-text">Perlu langkah 1 dulu.</p>}
        <label className="quiet">
          Jam tenang (WIB)
          <select value={prefs.quiet[0]} onChange={(e) => (prefsStore.set((p) => ({ ...p, quiet: [Number(e.target.value), p.quiet[1]] })), scheduleSettingsSync())}>
            {Array.from({ length: 24 }, (_, h) => (
              <option key={h} value={h}>
                {String(h).padStart(2, '0')}:00
              </option>
            ))}
          </select>
          –
          <select value={prefs.quiet[1]} onChange={(e) => (prefsStore.set((p) => ({ ...p, quiet: [p.quiet[0], Number(e.target.value)] })), scheduleSettingsSync())}>
            {Array.from({ length: 24 }, (_, h) => (
              <option key={h} value={h}>
                {String(h).padStart(2, '0')}:00
              </option>
            ))}
          </select>
        </label>
        <label className="quiet">
          Maks. per hari
          <select value={prefs.maxPerDay} onChange={(e) => (prefsStore.set((p) => ({ ...p, maxPerDay: Number(e.target.value) })), scheduleSettingsSync())}>
            {[3, 5, 10, 15, 20, 30].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>

      {msg && <p className="note">{msg}</p>}
      {sync.lastError && <p className="note">⚠️ Sinkron terakhir gagal: {sync.lastError}</p>}
      <p className="source">
        Semua yang dikirim ke GitHub terenkripsi: daftar Ikuti & langganan push hanya bisa dibuka oleh GitHub Action repo ini; catatan hanya bisa dibuka dengan kata sandimu.
        Notifikasi dicek tiap ±30 menit (maks. 3 per pengecekan).
      </p>
    </div>
  );
}
