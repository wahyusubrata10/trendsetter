import { useEffect, useMemo, useState } from 'react';
import { loadSearch, loadTrends, loadHarga, matchKeyword, fmtTraffic, fmtRp, timeAgo, CAT, type SearchTopic, type Trends, type HargaData } from '../lib/hype';
import { provOf, type WilayahIndex } from '../lib/wilayah';
import { addKeyword, followsStore, useStore } from '../lib/store';
import { placeName } from './Notes';

const CONTOH = ['gas melon', 'beras', 'cabai', 'sepatu', 'kopi', 'motor listrik', 'tiket', 'iphone'];
// Kategori berita yang menandakan permintaan/kebutuhan (bukan sekadar disebut).
const DEMAND = new Set(['dicari', 'ekonomi', 'kuliner']);

interface ProvSignal { kode: string; searches: number; traffic: number; news: number; demand: number; score: number }

/** Mode UMKM: di mana sebuah produk lagi dicari/dibicarakan, dan sinyal harganya. */
export default function Umkm({ idx, onPlace }: { idx: WilayahIndex; onPlace: (k: string) => void }) {
  const [q, setQ] = useState('');
  const [kw, setKw] = useState('');
  const [search, setSearch] = useState<SearchTopic[] | null>(null);
  const [trends, setTrends] = useState<Trends | null>(null);
  const [harga, setHarga] = useState<HargaData | null>(null);
  const follows = useStore(followsStore);

  useEffect(() => {
    loadSearch().then(setSearch, () => setSearch([]));
    loadTrends().then(setTrends, () => {});
    loadHarga().then(setHarga, () => {});
  }, []);

  const res = useMemo(() => {
    if (kw.length < 3 || !search) return null;
    const topics = search.filter((t) => matchKeyword(t.label, kw)).sort((a, b) => b.n24 - a.n24);
    const byProv = new Map<string, ProvSignal>();
    const get = (k: string) => byProv.get(k) ?? (byProv.set(k, { kode: k, searches: 0, traffic: 0, news: 0, demand: 0, score: 0 }), byProv.get(k)!);
    for (const t of topics) {
      for (const p of new Set(t.locs.map(provOf))) {
        const s = get(p);
        s.news += 1;
        if (DEMAND.has(t.cat)) s.demand += 1;
      }
    }
    const searches: { q: string; traffic: number; geo: string; ts: number }[] = [];
    for (const [geo, list] of Object.entries(trends?.prov ?? {})) {
      for (const t of list) {
        if (!matchKeyword(t.q, kw)) continue;
        searches.push({ q: t.q, traffic: t.traffic, geo, ts: t.ts });
        const s = get(geo);
        s.searches += 1;
        s.traffic += t.traffic;
      }
    }
    for (const s of byProv.values()) s.score = s.demand * 3 + s.news + s.searches * 2 + Math.log10(s.traffic + 1);
    const prov = [...byProv.values()].sort((a, b) => b.score - a.score).slice(0, 10);
    const nasionalSearch = (trends?.nasional ?? []).filter((t) => matchKeyword(t.q, kw));
    const hargaRows = (harga?.nasional ?? []).filter((h) => matchKeyword(h.n, kw) || matchKeyword(kw, h.n.split(' ')[0]));
    // pencarian unik (gabung lintas provinsi)
    const uniq = new Map<string, { q: string; traffic: number; geos: string[]; ts: number }>();
    for (const s of searches) {
      const u = uniq.get(s.q) ?? { q: s.q, traffic: 0, geos: [], ts: s.ts };
      u.traffic = Math.max(u.traffic, s.traffic);
      u.geos.push(s.geo);
      uniq.set(s.q, u);
    }
    return { topics: topics.slice(0, 8), prov, searches: [...uniq.values()].sort((a, b) => b.traffic - a.traffic).slice(0, 8), nasionalSearch, hargaRows };
  }, [kw, search, trends, harga]);

  const submit = (v: string) => {
    setQ(v);
    setKw(v.trim().toLowerCase());
  };
  const followed = follows.keywords.includes(kw);

  return (
    <div className="umkm">
      <p className="lead">Ketik produk/barang dagangan. Trendsetter mencari di mana barang itu lagi dicari di Google dan diberitakan (langka, diburu, harga naik).</p>
      <form
        className="kw-form"
        onSubmit={(e) => {
          e.preventDefault();
          submit(q);
        }}
      >
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="mis. gas melon, sepatu, kopi" maxLength={40} enterKeyHint="search" />
        <button className="btn" disabled={q.trim().length < 3}>
          Cek
        </button>
      </form>
      {!kw && (
        <div className="chips static examples">
          {CONTOH.map((c) => (
            <button key={c} className="gchip as-btn" onClick={() => submit(c)}>
              {c}
            </button>
          ))}
        </div>
      )}
      {kw && !search && <p className="muted-text">Memuat data…</p>}
      {res && (
        <>
          <div className="umkm-head">
            <b>“{kw}”</b>
            <button className={followed ? 'btn on' : 'btn ghost'} onClick={() => addKeyword(kw)} disabled={followed}>
              {followed ? '★ Diikuti' : '☆ Ikuti kata kunci'}
            </button>
          </div>

          {!res.prov.length && !res.nasionalSearch.length && !res.hargaRows.length && (
            <p className="muted-text">Belum ada sinyal untuk “{kw}” di berita 48 jam & pencarian Google 3 hari terakhir. Coba kata yang lebih umum, atau ikuti kata kuncinya untuk dapat notifikasi saat muncul.</p>
          )}

          {res.prov.length > 0 && (
            <>
              <h3>Sinyal permintaan per provinsi</h3>
              <ol className="hot-list">
                {res.prov.map((p) => (
                  <li key={p.kode}>
                    <button onClick={() => onPlace(p.kode)}>
                      <span className="name">{idx.byKode.get(p.kode)?.nama ?? p.kode}</span>
                      <span className="count">
                        {[p.searches && `${p.searches} pencarian naik`, p.news && `${p.news} berita`, p.demand && `${p.demand} soal kebutuhan`].filter(Boolean).join(' · ')}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </>
          )}

          {(res.searches.length > 0 || res.nasionalSearch.length > 0) && (
            <>
              <h3>Dicari di Google</h3>
              <ul className="kw-list">
                {res.nasionalSearch.map((s) => (
                  <li key={'n' + s.q} className="kw-hit">
                    🔎 <b>{s.q}</b> · nasional <em>{fmtTraffic(s.traffic)}</em> <small>· {timeAgo(s.ts)}</small>
                  </li>
                ))}
                {res.searches.map((s) => (
                  <li key={s.q} className="kw-hit">
                    🔎 <b>{s.q}</b> <em>{fmtTraffic(s.traffic)}</em>
                    <small>
                      {' '}
                      · {s.geos.slice(0, 3).map((g) => idx.byKode.get(g)?.nama ?? g).join(', ')}
                      {s.geos.length > 3 ? ` +${s.geos.length - 3}` : ''}
                    </small>
                  </li>
                ))}
              </ul>
            </>
          )}

          {res.hargaRows.length > 0 && (
            <>
              <h3>Harga nasional</h3>
              <ul className="chips static">
                {res.hargaRows.map((h) => (
                  <li key={h.n}>
                    <span>
                      {h.n} {fmtRp(h.p)}
                      {h.d != null && <b className={`delta ${h.d > 0 ? 'up' : h.d < 0 ? 'down' : 'flat'}`}> {h.d > 0 ? '▲' : h.d < 0 ? '▼' : '•'}{Math.abs(h.d)}%</b>}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}

          {res.topics.length > 0 && (
            <>
              <h3>Diberitakan</h3>
              <ul className="kw-list">
                {res.topics.map((t) => (
                  <li key={t.id}>
                    <button className="kw-hit as-btn" onClick={() => t.locs[0] && onPlace(t.locs[0])}>
                      <span className="cat-dot" style={{ background: CAT[t.cat]?.color }} /> {t.label}
                      <small>
                        {' '}
                        · {t.locs[0] ? placeName(idx, t.locs[0]) : ''} · {t.n24} berita
                      </small>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="source">Ini sinyal, bukan jaminan permintaan. Skor = berita soal kebutuhan ×3 + berita lain + pencarian Google ×2. Data: berita 48 jam, Google Trends 3 hari.</p>
        </>
      )}
    </div>
  );
}
