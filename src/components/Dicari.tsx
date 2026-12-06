import { useEffect, useMemo, useState } from 'react';
import { loadTrends, loadHarga, loadNasional, fmtTime, type Trends, type HargaData, type Nasional } from '../lib/hype';
import type { WilayahIndex } from '../lib/wilayah';
import TrendRow from './TrendRow';
import HargaTable from './HargaTable';
import TopicCard from './TopicCard';
import Umkm from './Umkm';

const KEY = 'ts.dicariScope';
const readScope = () => {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
};

export default function Dicari({ idx, onPlace }: { idx: WilayahIndex; onPlace: (kode: string) => void }) {
  const [scope, setScope] = useState(readScope); // '' = nasional, '32' = provinsi
  const [trends, setTrends] = useState<Trends | null | undefined>(undefined);
  const [harga, setHarga] = useState<HargaData | null | undefined>(undefined);
  const [nas, setNas] = useState<Nasional | null>(null);
  const [shopOnly, setShopOnly] = useState(false);
  const [mode, setMode] = useState<'ringkas' | 'umkm'>('ringkas');

  useEffect(() => {
    loadTrends().then(setTrends, () => setTrends(null));
    loadHarga().then(setHarga, () => setHarga(null));
    loadNasional().then(setNas, () => setNas(null));
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, scope);
    } catch {
      /* abaikan */
    }
  }, [scope]);

  const provs = idx.children.get('') ?? [];
  const scopeName = scope ? idx.byKode.get(scope)?.nama ?? scope : 'Indonesia';
  const tlist = useMemo(() => {
    const l = (scope ? trends?.prov[scope] : trends?.nasional) ?? [];
    return (shopOnly ? l.filter((t) => t.shop) : l).slice(0, 15);
  }, [trends, scope, shopOnly]);
  const hrows = (scope ? harga?.prov[scope] : harga?.nasional) ?? [];
  const naik = harga?.naik[scope || 'ID'] ?? [];
  const langka = useMemo(
    () => (nas?.topics ?? []).filter((t) => t.cats.includes('dicari') && (!scope || t.locs.some((l) => l.split('.')[0] === scope))).slice(0, 8),
    [nas, scope],
  );

  return (
    <section className="page">
      <header>
        <h1>Lagi Dicari</h1>
      </header>
      <div className="seg big">
        <button className={mode === 'ringkas' ? 'on' : ''} onClick={() => setMode('ringkas')}>
          Ringkasan wilayah
        </button>
        <button className={mode === 'umkm' ? 'on' : ''} onClick={() => setMode('umkm')}>
          Mode UMKM
        </button>
      </div>
      {mode === 'umkm' ? (
        <Umkm idx={idx} onPlace={onPlace} />
      ) : (
      <>
      <label className="scope">
        <span>Wilayah</span>
        <select value={scope} onChange={(e) => setScope(e.target.value)}>
          <option value="">Seluruh Indonesia</option>
          {provs.map((p) => (
            <option key={p.kode} value={p.kode}>
              {p.nama}
            </option>
          ))}
        </select>
      </label>

      <h2>
        Dicari di Google <small>{scopeName}</small>
      </h2>
      <div className="seg">
        <button className={!shopOnly ? 'on' : ''} onClick={() => setShopOnly(false)}>
          Semua
        </button>
        <button className={shopOnly ? 'on' : ''} onClick={() => setShopOnly(true)}>
          Barang & belanja
        </button>
      </div>
      {trends === undefined && <p className="muted-text">Memuat…</p>}
      {trends === null && <p className="muted-text">Data pencarian belum tersedia.</p>}
      {trends && tlist.length === 0 && <p className="muted-text">{shopOnly ? 'Belum ada pencarian soal barang/belanja yang sedang naik di sini.' : 'Belum ada data.'}</p>}
      <ol className="trend-list">
        {tlist.map((t, i) => (
          <TrendRow key={t.q} trend={t} rank={i + 1} />
        ))}
      </ol>
      {trends && (
        <p className="source">
          Google Trends “sedang tren” 3 hari terakhir, angka = perkiraan jumlah pencarian. Update {fmtTime(trends.updated)}.
          {(scope === '93' || scope === '94' || scope === '95' || scope === '96') && ' ' + trends.papuaNote}
        </p>
      )}

      <h2>
        Harga pangan <small>{scopeName}</small>
      </h2>
      {naik.length > 0 && (
        <p className="note">
          Naik tajam: <b>{naik.join(', ')}</b>
        </p>
      )}
      {harga === undefined && <p className="muted-text">Memuat…</p>}
      {harga === null && <p className="muted-text">Data harga belum tersedia.</p>}
      {harga && hrows.length === 0 && <p className="muted-text">Belum ada laporan harga untuk wilayah ini hari ini.</p>}
      {harga && hrows.length > 0 && <HargaTable rows={hrows} hasWeek={!!harga.weekRef} />}
      {harga && (
        <p className="source">
          {harga.source ?? 'Panel Harga Badan Pangan Nasional'}, rata-rata {scope ? 'provinsi' : 'nasional'}, data tanggal {harga.date}.
          {!harga.weekRef && ' Perubahan 7 hari muncul setelah seminggu data terkumpul.'}
        </p>
      )}

      <h2>
        Diberitakan langka / diburu <small>{scopeName}</small>
      </h2>
      {langka.length === 0 && <p className="muted-text">Belum ada berita soal barang langka/diburu di sini dalam 48 jam terakhir.</p>}
      <div className="topic-list">
        {langka.map((t) => (
          <TopicCard key={t.id} topic={t} idx={idx} onPlace={onPlace} />
        ))}
      </div>
      </>
      )}
    </section>
  );
}
