import { useCallback, useEffect, useMemo, useState, lazy, Suspense } from 'react';
import { loadIndex, lineage, parentOf, levelLabel, search, fmtNum, type Wilayah, type WilayahIndex } from './lib/wilayah';
import { useInstallPrompt } from './lib/install';
import ComingSoon from './components/ComingSoon';

const MapView = lazy(() => import('./components/MapView'));

type Tab = 'peta' | 'trending' | 'dicari' | 'ikuti';
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'peta', label: 'Peta', icon: 'M12 2 4 6v14l8-4 8 4V6l-8-4Zm0 2.2 6 3v10.6l-6-3V4.2Z' },
  { id: 'trending', label: 'Trending', icon: 'M13 2s1 3-1 6-4 4-4 8a6 6 0 0 0 12 0c0-4-3-6-3-9-2 2-2 4-2 4s-1-4-2-9Z' },
  { id: 'dicari', label: 'Lagi Dicari', icon: 'M10 2a8 8 0 0 1 6.3 12.9l5.4 5.4-1.4 1.4-5.4-5.4A8 8 0 1 1 10 2Zm0 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z' },
  { id: 'ikuti', label: 'Ikuti', icon: 'M12 2a6 6 0 0 1 6 6v4l2 3v2H4v-2l2-3V8a6 6 0 0 1 6-6Zm-2 17h4a2 2 0 0 1-4 0Z' },
];

/** Hash: #/peta/32.73.01  #/trending  #/dicari  #/ikuti */
function parseHash(): { tab: Tab; kode: string } {
  const [, tab = 'peta', kode = ''] = location.hash.split('/');
  const t = (TABS.some((x) => x.id === tab) ? tab : 'peta') as Tab;
  return { tab: t, kode: /^[0-9.]+$/.test(kode) ? kode : '' };
}

function useDarkMode() {
  const q = '(prefers-color-scheme: dark)';
  const [dark, setDark] = useState(() => matchMedia(q).matches);
  useEffect(() => {
    const mq = matchMedia(q);
    const on = () => setDark(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return dark;
}

export default function App() {
  const [route, setRoute] = useState(parseHash);
  const [idx, setIdx] = useState<WilayahIndex | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const dark = useDarkMode();

  useEffect(() => {
    loadIndex().then(setIdx, (e) => setLoadErr(String(e)));
    const on = () => setRoute(parseHash());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);

  const go = useCallback((tab: Tab, kode = '') => {
    const h = tab === 'peta' ? `#/peta${kode ? '/' + kode : ''}` : `#/${tab}`;
    if (location.hash !== h) location.hash = h;
  }, []);
  const select = useCallback((kode: string) => go('peta', kode), [go]);

  const selected = idx && route.kode && idx.byKode.has(route.kode) ? route.kode : '';

  return (
    <div className="app">
      <TopBar idx={idx} onPick={select} />
      <main className="main">
        {route.tab === 'peta' && (
          <>
            {idx && (
              <Suspense fallback={<div className="map-overlay">Memuat peta…</div>}>
                <MapView idx={idx} selected={selected} onSelect={select} dark={dark} />
              </Suspense>
            )}
            {loadErr && <div className="map-error">{loadErr}</div>}
            {idx && <Breadcrumb idx={idx} kode={selected} onPick={select} />}
            {idx && <DetailSheet key={selected} idx={idx} kode={selected} onPick={select} />}
          </>
        )}
        {route.tab === 'trending' && <ComingSoon kind="trending" />}
        {route.tab === 'dicari' && <ComingSoon kind="dicari" />}
        {route.tab === 'ikuti' && <ComingSoon kind="ikuti" />}
      </main>
      <nav className="bottom-nav" aria-label="Navigasi utama">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={route.tab === t.id ? 'active' : ''}
            aria-current={route.tab === t.id ? 'page' : undefined}
            onClick={() => go(t.id, t.id === 'peta' ? selected : '')}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={t.icon} />
            </svg>
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

function TopBar({ idx, onPick }: { idx: WilayahIndex | null; onPick: (k: string) => void }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const results = useMemo(() => (idx ? search(idx, q) : []), [idx, q]);
  const install = useInstallPrompt();

  const pick = (w: Wilayah) => {
    onPick(w.kode);
    setQ('');
    setOpen(false);
    (document.activeElement as HTMLElement | null)?.blur();
  };

  return (
    <header className="top-bar">
      <div className="brand">
        <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="28" height="28" />
        <span>Trendsetter</span>
      </div>
      <div className="search">
        <input
          type="search"
          placeholder="Cari provinsi, kota, kecamatan…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && results[0]) pick(results[0]);
            if (e.key === 'Escape') setOpen(false);
          }}
          aria-label="Cari wilayah"
          enterKeyHint="search"
        />
        {open && q.trim().length >= 2 && idx && (
          <ul className="search-results" role="listbox">
            {results.length === 0 && <li className="empty">Tidak ketemu “{q}”</li>}
            {results.map((w) => (
              <li key={w.kode} role="option" aria-selected="false" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(w)}>
                <strong>{w.nama}</strong>
                <span>
                  {levelLabel(w)}
                  {w.level > 1 &&
                    ' · ' +
                      lineage(idx, parentOf(w.kode))
                        .map((p) => p.nama.replace(/^Kabupaten\s+/, 'Kab. '))
                        .reverse()
                        .join(', ')}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {install.canInstall && (
        <button className="install-btn" onClick={install.prompt}>
          Install
        </button>
      )}
      {install.iosHint && (
        <div className="ios-hint" role="note">
          Pasang di iPhone: ketuk <b>Bagikan</b> lalu <b>Tambah ke Layar Utama</b>.
          <button onClick={install.dismissIos} aria-label="Tutup">
            ×
          </button>
        </div>
      )}
    </header>
  );
}

function Breadcrumb({ idx, kode, onPick }: { idx: WilayahIndex; kode: string; onPick: (k: string) => void }) {
  const chain = kode ? lineage(idx, kode) : [];
  return (
    <ol className="crumbs" aria-label="Lokasi">
      <li>
        <button onClick={() => onPick('')} className={!kode ? 'current' : ''}>
          Indonesia
        </button>
      </li>
      {chain.map((w, i) => (
        <li key={w.kode}>
          <button onClick={() => onPick(w.kode)} className={i === chain.length - 1 ? 'current' : ''}>
            {w.nama.replace(/^Kabupaten\s+/, 'Kab. ')}
          </button>
        </li>
      ))}
    </ol>
  );
}

function DetailSheet({ idx, kode, onPick }: { idx: WilayahIndex; kode: string; onPick: (k: string) => void }) {
  const [expanded, setExpanded] = useState(false);
  const w = kode ? idx.byKode.get(kode) : undefined;
  const kids = idx.children.get(kode) ?? [];
  const kidLabel = !w ? 'provinsi' : w.level === 1 ? 'kabupaten/kota' : 'kecamatan';
  const parent = w && w.level > 1 ? idx.byKode.get(parentOf(w.kode)) : undefined;

  return (
    <section className={`sheet ${expanded ? 'expanded' : ''}`} aria-label="Detail wilayah">
      <button className="sheet-handle" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
        <span className="grip" aria-hidden="true" />
        <span className="sheet-title">
          <small>{w ? levelLabel(w) : 'Negara'}</small>
          <strong>{w ? w.nama : 'Indonesia'}</strong>
        </span>
        <span className="pill muted">Belum ada sinyal</span>
      </button>

      <div className="sheet-body">
        <div className="stats">
          {(w?.penduduk ?? (!w ? 284973643 : null)) != null && (
            <div>
              <b>{fmtNum(w?.penduduk ?? 284973643)}</b>
              <span>penduduk</span>
            </div>
          )}
          {kids.length > 0 && (
            <div>
              <b>{fmtNum(kids.length)}</b>
              <span>{kidLabel}</span>
            </div>
          )}
          {!w && (
            <div>
              <b>{fmtNum(idx.all.filter((x) => x.level === 3).length)}</b>
              <span>kecamatan</span>
            </div>
          )}
        </div>

        <div className="empty-signal">
          <b>Belum ada topik yang terpantau di sini.</b>
          <p>
            Pengumpulan berita daerah dimulai di Phase 2 (update tiap jam). Nanti di sini muncul topik terhangat per kategori, skor
            hype, dan “kenapa rame” beserta link sumbernya.
          </p>
        </div>

        {parent && (
          <button className="link-btn" onClick={() => onPick(parent.kode)}>
            ← Kembali ke {parent.nama}
          </button>
        )}
        {w && w.level === 1 && (
          <button className="link-btn" onClick={() => onPick('')}>
            ← Kembali ke Indonesia
          </button>
        )}

        {kids.length > 0 && (
          <>
            <h3>
              {kids.length} {kidLabel}
            </h3>
            <ul className="chips">
              {kids.map((k) => (
                <li key={k.kode}>
                  <button onClick={() => onPick(k.kode)}>{k.nama.replace(/^Kabupaten\s+/, 'Kab. ')}</button>
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="source">Kode & batas wilayah: Kepmendagri 300.2.2-2430/2025 (cahyadsn, MIT).</p>
      </div>
    </section>
  );
}
