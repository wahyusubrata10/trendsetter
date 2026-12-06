import { useCallback, useEffect, useMemo, useState, lazy, Suspense } from 'react';
import { loadIndex, lineage, parentOf, provOf, levelOf, levelLabel, search, fmtNum, type Wilayah, type WilayahIndex } from './lib/wilayah';
import {
  loadNasional, loadProvHype, loadMeta, loadTrends, loadHarga, regionOf, valueOf, heatClasses, fmtTime, fmtRp, CAT, HEAT_COLORS, HEAT_LABEL,
  type CatId, type Nasional, type ProvHype, type Meta, type RegionHype, type Topic, type Trends, type HargaData,
} from './lib/hype';
import { useInstallPrompt } from './lib/install';
import Ikuti from './components/Ikuti';
import { NoteComposer, NoteList } from './components/Notes';
import { followsStore, notesStore, useStore, toggleRegion } from './lib/store';
import { refreshStore, ensureFresh } from './lib/refresh';
import { clearHypeCache } from './lib/hype';
import CategoryBar from './components/CategoryBar';
import TopicCard from './components/TopicCard';
import Trending from './components/Trending';
import Dicari from './components/Dicari';
import TrendRow from './components/TrendRow';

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

/** Muat ulang data saat aplikasi dibuka lagi setelah >10 menit. */
function useRefreshTick() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let last = Date.now();
    const on = () => {
      if (document.visibilityState === 'visible' && Date.now() - last > 10 * 60_000) {
        last = Date.now();
        setTick((t) => t + 1);
      }
    };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  const bump = useCallback(() => setTick((t) => t + 1), []);
  return [tick, bump] as const;
}

export default function App() {
  const [route, setRoute] = useState(parseHash);
  const [idx, setIdx] = useState<WilayahIndex | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [cat, setCat] = useState<CatId | null>(null);
  const [nas, setNas] = useState<Nasional | null>(null);
  const [ph, setPh] = useState<ProvHype | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [trends, setTrends] = useState<Trends | null>(null);
  const [harga, setHarga] = useState<HargaData | null>(null);
  const dark = useDarkMode();
  const [tick, bump] = useRefreshTick();

  useEffect(() => {
    loadIndex().then(setIdx, (e) => setLoadErr(String(e)));
    const on = () => setRoute(parseHash());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  useEffect(() => {
    loadNasional().then(setNas, () => setNas(null));
    loadMeta().then(setMeta, () => setMeta(null));
    loadTrends().then(setTrends, () => setTrends(null));
    loadHarga().then(setHarga, () => setHarga(null));
  }, [tick]);
  // Data basi (>35 menit) → minta GitHub memperbarui (cron GitHub tidak bisa diandalkan).
  useEffect(() => {
    if (meta) void ensureFresh(meta.updated, () => (clearHypeCache(), bump()));
  }, [meta, bump]);

  const go = useCallback((tab: Tab, kode = '') => {
    const h = tab === 'peta' ? `#/peta${kode ? '/' + kode : ''}` : `#/${tab}`;
    if (location.hash !== h) location.hash = h;
  }, []);
  const select = useCallback((kode: string) => go('peta', kode), [go]);

  const selected = idx && route.kode && idx.byKode.has(route.kode) ? route.kode : '';
  const openProv = selected ? provOf(selected) : '';
  const openKab = selected && levelOf(selected) >= 2 ? selected.split('.').slice(0, 2).join('.') : '';

  useEffect(() => {
    if (!openProv) return setPh(null);
    let ok = true;
    loadProvHype(openProv).then(
      (d) => ok && setPh(d),
      () => ok && setPh(null),
    );
    return () => {
      ok = false;
    };
  }, [openProv, tick]);

  // Kelas panas per kelompok wilayah yang sedang tampil (peringkat relatif antar-saudara).
  const heat = useMemo(() => {
    const out = new Map<string, number>();
    if (!idx) return out;
    const group = (codes: string[], get: (k: string) => RegionHype | null | undefined) => {
      for (const [k, v] of heatClasses(new Map(codes.map((k) => [k, valueOf(get(k), cat)])))) out.set(k, v);
    };
    group((idx.children.get('') ?? []).map((w) => w.kode), (k) => nas?.prov[k]);
    const phOk = openProv ? ph : null;
    if (openProv && phOk) group((idx.children.get(openProv) ?? []).map((w) => w.kode), (k) => phOk.kab[k]);
    if (openKab && phOk) group((idx.children.get(openKab) ?? []).map((w) => w.kode), (k) => phOk.kec[k]);
    return out;
  }, [idx, nas, ph, cat, openProv, openKab]);

  return (
    <div className="app">
      <TopBar idx={idx} onPick={select} />
      <main className="main">
        {route.tab === 'peta' && (
          <>
            {idx && (
              <Suspense fallback={<div className="map-overlay">Memuat peta…</div>}>
                <MapView idx={idx} selected={selected} onSelect={select} dark={dark} heat={heat} />
              </Suspense>
            )}
            {loadErr && <div className="map-error">{loadErr}</div>}
            {idx && <Breadcrumb idx={idx} kode={selected} onPick={select} />}
            <CategoryBar value={cat} onChange={setCat} className="on-map" />
            {idx && (
              <DetailSheet
                key={selected}
                idx={idx}
                kode={selected}
                onPick={select}
                nas={nas}
                ph={ph && openProv ? ph : null}
                meta={meta}
                heat={heat}
                cat={cat}
                trends={trends}
                harga={harga}
              />
            )}
          </>
        )}
        {route.tab === 'trending' && idx && <Trending idx={idx} onPlace={select} mode="trending" trends={trends} />}
        {route.tab === 'dicari' && idx && <Dicari idx={idx} onPlace={select} />}
        {route.tab === 'ikuti' && idx && <Ikuti idx={idx} onPlace={select} />}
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

const shortName = (n: string) => n.replace(/^Kabupaten\s+/, 'Kab. ');

function DetailSheet({
  idx, kode, onPick, nas, ph, meta, heat, cat, trends, harga,
}: {
  idx: WilayahIndex;
  kode: string;
  onPick: (k: string) => void;
  nas: Nasional | null;
  ph: ProvHype | null;
  meta: Meta | null;
  heat: Map<string, number>;
  cat: CatId | null;
  trends: Trends | null;
  harga: HargaData | null;
}) {
  const [expanded, setExpanded] = useState(false);
  const [noting, setNoting] = useState(false);
  const follows = useStore(followsStore);
  const allNotes = useStore(notesStore);
  const regionNotes = kode ? allNotes.filter((n) => n.kode === kode || n.kode.startsWith(kode + '.')) : [];
  const followed = !!kode && follows.regions.includes(kode);
  const w = kode ? idx.byKode.get(kode) : undefined;
  const kids = idx.children.get(kode) ?? [];
  const kidLabel = !w ? 'provinsi' : w.level === 1 ? 'kabupaten/kota' : 'kecamatan';
  const parent = w && w.level > 1 ? idx.byKode.get(parentOf(w.kode)) : undefined;
  const region = regionOf(kode, nas, ph);
  const cls = kode ? heat.get(kode) ?? 0 : 0;
  const refreshing = useStore(refreshStore).state === 'running';

  // Topik untuk wilayah ini (Indonesia = topik nasional).
  const topics: Topic[] = useMemo(() => {
    let list: Topic[];
    if (!kode) list = nas?.topics ?? [];
    else {
      const ids = region?.t ?? [];
      const pool = { ...Object.fromEntries((nas?.topics ?? []).map((t) => [t.id, t])), ...(ph?.topics ?? {}) };
      list = ids.map((id) => pool[id]).filter(Boolean);
    }
    if (cat) list = list.filter((t) => t.cats.includes(cat));
    return list.slice(0, 8);
  }, [kode, region, nas, ph, cat]);

  // Anak wilayah terpanas
  const hotKids = useMemo(
    () =>
      kids
        .map((k) => ({ w: k, cls: heat.get(k.kode) ?? 0, r: regionOf(k.kode, nas, ph) }))
        .filter((x) => x.cls > 0)
        .sort((a, b) => b.cls - a.cls || (valueOf(b.r, cat) ?? 0) - (valueOf(a.r, cat) ?? 0))
        .slice(0, 5),
    [kids, heat, nas, ph, cat],
  );

  const catBreakdown = region
    ? Object.entries(region.c)
        .filter(([, v]) => v && v[0] > 0)
        .sort((a, b) => b[1]![0] - a[1]![0])
        .slice(0, 6)
    : [];
  const n24 = !kode ? meta?.items24 : region?.n;
  const lonjakan = region && meta && !meta.calibrating && region.e > 0 ? region.n / region.e : null;

  const pill = !kode ? (
    refreshing ? (
      <span className="pill muted pulse">Memperbarui…</span>
    ) : meta ? (
      <span className="pill muted">Update {fmtTime(meta.updated)}</span>
    ) : (
      <span className="pill muted">Memuat data…</span>
    )
  ) : cls > 0 ? (
    <span className="pill heat" style={{ background: HEAT_COLORS[cls], color: cls >= 4 ? '#fff' : '#3a2200' }}>
      {HEAT_LABEL[cls]}
    </span>
  ) : (
    <span className="pill muted">Belum ada sinyal</span>
  );

  return (
    <section className={`sheet ${expanded ? 'expanded' : ''}`} aria-label="Detail wilayah">
      <button className="sheet-handle" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
        <span className="grip" aria-hidden="true" />
        <span className="sheet-title">
          <small>
            {w ? levelLabel(w) : 'Negara'}
            {cat ? ` · ${CAT[cat].short}` : ''}
          </small>
          <strong>{w ? w.nama : 'Indonesia'}</strong>
        </span>
        {pill}
      </button>

      <div className="sheet-body">
        {kode && (
          <div className="actions">
            <button className={followed ? 'btn on' : 'btn ghost'} onClick={() => toggleRegion(kode)} aria-pressed={followed}>
              {followed ? '★ Diikuti' : '☆ Ikuti'}
            </button>
            <button className={noting ? 'btn on' : 'btn ghost'} onClick={() => (setNoting(!noting), setExpanded(true))}>
              📝 Catatan{regionNotes.length ? ` (${regionNotes.length})` : ''}
            </button>
          </div>
        )}
        {noting && kode && <NoteComposer kode={kode} />}
        {regionNotes.length > 0 && (noting || expanded) && <NoteList notes={regionNotes} idx={idx} onPlace={onPick} showPlace={regionNotes.some((n) => n.kode !== kode)} />}
        <div className="stats">
          {n24 != null && (
            <div>
              <b>{fmtNum(n24)}</b>
              <span>berita 24 jam</span>
            </div>
          )}
          {region && (
            <div>
              <b>{fmtNum(region.m)}</b>
              <span>media</span>
            </div>
          )}
          {lonjakan != null && (
            <div>
              <b>×{lonjakan.toFixed(1)}</b>
              <span>dari biasanya</span>
            </div>
          )}
          {(w?.penduduk ?? (!w ? 284973643 : null)) != null && (
            <div>
              <b>{fmtNum(w?.penduduk ?? 284973643)}</b>
              <span>penduduk</span>
            </div>
          )}
        </div>

        {meta?.calibrating && (
          <p className="note">
            Data pembanding baru {meta.days}/14 hari — warna = paling banyak diberitakan dibanding wilayah sekitarnya.
          </p>
        )}

        <div className="legend" aria-label="Legenda warna">
          {HEAT_COLORS.slice(1).map((c, i) => (
            <span key={c} style={{ background: c }} title={HEAT_LABEL[i + 1]} />
          ))}
          <small>sepi → paling rame (relatif)</small>
        </div>

        {catBreakdown.length > 0 && (
          <ul className="chips static cats">
            {catBreakdown.map(([c, v]) => (
              <li key={c}>
                <span>
                  <span className="cat-dot" style={{ background: CAT[c as CatId]?.color }} />
                  {CAT[c as CatId]?.short ?? c} {v![0]}
                </span>
              </li>
            ))}
          </ul>
        )}

        <h3>{kode ? `Lagi rame di ${w?.nama}` : 'Paling rame se-Indonesia'}</h3>
        {topics.length > 0 ? (
          <div className="topic-list">
            {topics.map((t) => (
              <TopicCard key={t.id} topic={t} idx={idx} onPlace={onPick} />
            ))}
          </div>
        ) : (
          <div className="empty-signal">
            <b>{nas ? 'Belum ada topik terdeteksi di sini dalam 48 jam terakhir.' : 'Data hype belum tersedia.'}</b>
            <p>
              {w?.level === 3
                ? 'Berita jarang menyebut nama kecamatan. Cek kab/kota induknya untuk gambaran lebih luas.'
                : 'Data diperbarui tiap 30 menit dari portal berita daerah.'}
            </p>
          </div>
        )}

        <ProvSignals idx={idx} kode={kode} trends={trends} harga={harga} />

        {hotKids.length > 0 && (
          <>
            <h3>{kidLabel} paling rame</h3>
            <ol className="hot-list">
              {hotKids.map(({ w: k, cls: c, r }) => (
                <li key={k.kode}>
                  <button onClick={() => onPick(k.kode)}>
                    <span className="swatch" style={{ background: HEAT_COLORS[c] }} />
                    <span className="name">{shortName(k.nama)}</span>
                    <span className="count">{r ? `${cat ? r.c[cat]?.[0] ?? 0 : r.n} berita` : ''}</span>
                  </button>
                </li>
              ))}
            </ol>
          </>
        )}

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
              Semua {kids.length} {kidLabel}
            </h3>
            <ul className="chips">
              {kids.map((k) => (
                <li key={k.kode}>
                  <button onClick={() => onPick(k.kode)}>
                    {(heat.get(k.kode) ?? 0) > 0 && <span className="swatch" style={{ background: HEAT_COLORS[heat.get(k.kode)!] }} />}
                    {shortName(k.nama)}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="source">
          Sumber: {meta ? `${meta.run.feedsOk}/${meta.run.feeds} feed berita daerah + Google News` : 'portal berita daerah'}. Lokasi & kategori
          dideteksi otomatis dari judul/ringkasan, bisa keliru — selalu cek link sumber. Batas wilayah: Kepmendagri 2025 (cahyadsn, MIT).
        </p>
      </div>
    </section>
  );
}


/** Pencarian Google & harga pangan tingkat provinsi (atau nasional) untuk panel peta. */
function ProvSignals({ idx, kode, trends, harga }: { idx: WilayahIndex; kode: string; trends: Trends | null; harga: HargaData | null }) {
  const prov = kode ? provOf(kode) : '';
  const name = prov ? idx.byKode.get(prov)?.nama ?? '' : 'Indonesia';
  const tl = ((prov ? trends?.prov[prov] : trends?.nasional) ?? []).slice(0, 5);
  const rows = ((prov ? harga?.prov[prov] : harga?.nasional) ?? []).filter((r) => (r.w ?? r.d ?? 0) > 0).slice(0, 4);
  const lvlNote = kode && levelOf(kode) > 1 ? ' (tingkat provinsi)' : '';
  if (!tl.length && !rows.length) return null;
  return (
    <>
      {tl.length > 0 && (
        <>
          <h3>
            Dicari di Google · {name}
            {lvlNote}
          </h3>
          <ol className="trend-list compact">
            {tl.map((t) => (
              <TrendRow key={t.q} trend={t} />
            ))}
          </ol>
        </>
      )}
      {rows.length > 0 && (
        <>
          <h3>
            Harga naik · {name}
            {lvlNote}
          </h3>
          <ul className="chips static">
            {rows.map((r) => (
              <li key={r.n}>
                <span>
                  {r.n} {fmtRp(r.p)} <b className="delta up">▲{(r.w ?? r.d)!.toLocaleString('id-ID')}%</b>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
