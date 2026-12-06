import { useEffect, useMemo, useState } from 'react';
import { loadNasional, loadMeta, fmtTime, fmtTraffic, type CatId, type Nasional, type Meta, type Trends } from '../lib/hype';
import type { WilayahIndex } from '../lib/wilayah';
import CategoryBar from './CategoryBar';
import TopicCard from './TopicCard';

export default function Trending({
  idx,
  onPlace,
  mode,
  trends,
}: {
  idx: WilayahIndex;
  onPlace: (kode: string) => void;
  mode: 'trending' | 'dicari';
  trends?: Trends | null;
}) {
  const [nas, setNas] = useState<Nasional | null | undefined>(undefined);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [cat, setCat] = useState<CatId | null>(mode === 'dicari' ? 'dicari' : null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    loadNasional().then(setNas, (e) => setErr(String(e)));
    loadMeta().then(setMeta, () => {});
  }, []);

  const topics = useMemo(() => {
    if (!nas) return [];
    const list = cat ? nas.topics.filter((t) => t.cats.includes(cat)) : nas.topics;
    return list.slice(0, 40);
  }, [nas, cat]);

  return (
    <section className="page">
      <header>
        <h1>{mode === 'dicari' ? 'Lagi Dicari' : 'Trending'}</h1>
        {meta && <span className="pill muted">Update {fmtTime(meta.updated)}</span>}
      </header>
      <p className="lead">
        {mode === 'dicari'
          ? 'Barang & kebutuhan yang diberitakan langka, diburu, atau harganya melonjak, plus kabar harga.'
          : 'Topik paling rame se-Indonesia dalam 24–48 jam terakhir, dari berita daerah. Ketuk topik untuk lihat sumbernya.'}
      </p>
      {meta?.calibrating && (
        <p className="note">
          Masih mengumpulkan data pembanding ({meta.days}/14 hari). Sementara ini “rame” = paling banyak diberitakan; deteksi
          lonjakan makin akurat setelah 7–14 hari.
        </p>
      )}
      {mode === 'trending' && trends && trends.nasional.length > 0 && (
        <div className="gstrip">
          <small>Dicari di Google:</small>
          {trends.nasional.slice(0, 8).map((t) => (
            <span key={t.q} className="gchip">
              {t.q} <em>{fmtTraffic(t.traffic)}</em>
            </span>
          ))}
        </div>
      )}
      <CategoryBar
        value={cat}
        onChange={(c) => setCat(mode === 'dicari' ? c ?? 'dicari' : c)}
        only={mode === 'dicari' ? ['dicari', 'ekonomi', 'kuliner'] : undefined}
        className="static"
      />
      {err && <p className="map-error static">{err}</p>}
      {nas === undefined && !err && <p className="muted-text">Memuat…</p>}
      {nas === null && <p className="muted-text">Data belum tersedia. Pipeline pertama sedang berjalan, coba lagi beberapa menit lagi.</p>}
      {nas && topics.length === 0 && <p className="muted-text">Belum ada topik di kategori ini.</p>}
      <div className="topic-list">
        {topics.map((t, i) => (
          <TopicCard key={t.id} topic={t} idx={idx} onPlace={onPlace} rank={i + 1} />
        ))}
      </div>
      {mode === 'dicari' && (
        <p className="source">Phase 3 menambah sinyal pencarian Google Trends & panel harga pangan per kota.</p>
      )}
    </section>
  );
}
