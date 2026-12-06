// Data hype yang dihasilkan pipeline (public/data/hype/*).
import { dataUrl, levelOf } from './wilayah';

export type CatId =
  | 'politik' | 'kriminal' | 'kuliner' | 'ekonomi' | 'bencana' | 'event' | 'lalin'
  | 'kesehatan' | 'pendidikan' | 'olahraga' | 'viral' | 'dicari' | 'umum';

export const CATS: { id: CatId; label: string; short: string; color: string }[] = [
  { id: 'politik', label: 'Politik & Pemerintahan', short: 'Politik', color: '#6c5ce7' },
  { id: 'kriminal', label: 'Kriminal & Hukum', short: 'Kriminal', color: '#d63031' },
  { id: 'bencana', label: 'Bencana & Cuaca', short: 'Bencana', color: '#0984e3' },
  { id: 'ekonomi', label: 'Ekonomi & Harga', short: 'Ekonomi', color: '#00a37a' },
  { id: 'dicari', label: 'Barang Dicari', short: 'Dicari', color: '#e17055' },
  { id: 'kuliner', label: 'Kuliner', short: 'Kuliner', color: '#e67e22' },
  { id: 'event', label: 'Event & Hiburan', short: 'Event', color: '#e84393' },
  { id: 'lalin', label: 'Lalu Lintas & Infrastruktur', short: 'Lalin', color: '#636e72' },
  { id: 'kesehatan', label: 'Kesehatan', short: 'Kesehatan', color: '#00b894' },
  { id: 'pendidikan', label: 'Pendidikan', short: 'Pendidikan', color: '#0097a7' },
  { id: 'olahraga', label: 'Olahraga', short: 'Olahraga', color: '#2d9cdb' },
  { id: 'viral', label: 'Viral & Sosial', short: 'Viral', color: '#a55eea' },
  { id: 'umum', label: 'Umum', short: 'Umum', color: '#8395a7' },
];
export const CAT = Object.fromEntries(CATS.map((c) => [c.id, c])) as Record<CatId, (typeof CATS)[number]>;

export interface RegionHype {
  n: number; // berita 24 jam
  e: number; // rata-rata harian 14 hari (baseline)
  m: number; // jumlah media berbeda
  s: number; // skor hype
  c: Partial<Record<CatId, [number, number]>>; // per kategori: [jumlah, skor]
  t: string[]; // id topik teratas
}

export interface TopicItem { t: string; u: string; s: string; ts: number }
export interface Topic {
  id: string;
  label: string;
  cat: CatId;
  cats: CatId[];
  locs: string[];
  n: number;
  n24: number;
  src: number;
  first: number;
  last: number;
  items: TopicItem[];
  sum?: string | null; // ringkasan ekstraktif (lead berita)
  sumSrc?: string | null;
}

export interface Trend {
  q: string;
  traffic: number;
  ts: number;
  first?: number;
  cat: CatId;
  shop: boolean;
  news: { t: string; u: string; s: string }[];
}
export interface Trends { updated: number; nasional: Trend[]; prov: Record<string, Trend[]>; papuaNote?: string }

export interface Harga { n: string; p: number; sat: string; d: number | null; w: number | null }
export interface HargaData {
  date: string;
  weekRef: string | null;
  updated: number;
  source?: string | null;
  nasional: Harga[];
  prov: Record<string, Harga[]>;
  naik: Record<string, string[]>;
}

export interface Meta {
  updated: number;
  days: number;
  calibrating: boolean;
  items24: number;
  itemsStored: number;
  topics: number;
  run: { feedsOk: number; feeds: number; feedsFail: string[]; gnOk: number };
}
export interface Nasional { updated: number; prov: Record<string, RegionHype>; topics: Topic[] }
export interface ProvHype {
  updated: number;
  prov: RegionHype | null;
  kab: Record<string, RegionHype>;
  kec: Record<string, RegionHype>;
  topics: Record<string, Topic>;
}

// Cache sederhana 5 menit; data di server berganti tiap 30 menit.
const TTL = 5 * 60_000;
const cache = new Map<string, { at: number; p: Promise<unknown> }>();
function get<T>(path: string): Promise<T> {
  const c = cache.get(path);
  if (c && Date.now() - c.at < TTL) return c.p as Promise<T>;
  const p = fetch(dataUrl(path), { cache: 'no-cache' }).then((r) => {
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`Gagal memuat ${path} (${r.status})`);
    return r.json();
  });
  p.catch(() => cache.delete(path));
  cache.set(path, { at: Date.now(), p });
  return p as Promise<T>;
}

/** Kosongkan cache data hype (dipakai setelah update baru selesai). */
export const clearHypeCache = () => cache.clear();

export const loadMeta = () => get<Meta | null>('hype/meta.json');
export const loadNasional = () => get<Nasional | null>('hype/nasional.json');
export const loadProvHype = (prov: string) => get<ProvHype | null>(`hype/p/${prov}.json`);
export const loadTrends = () => get<Trends | null>('hype/trends.json');

/** Indeks semua topik 48 jam (kompak). */
export interface SearchTopic { id: string; label: string; cat: CatId; locs: string[]; n24: number; src: number; last: number; url: string }
export const loadSearch = () =>
  get<{ updated: number; topics: [string, string, CatId, string, number, number, number, string][] } | null>('hype/search.json').then((d) =>
    d ? d.topics.map(([id, label, cat, locs, n24, src, last, url]) => ({ id, label, cat, locs: locs ? locs.split(',') : [], n24, src, last, url }) as SearchTopic) : [],
  );

/** Cocokkan kata kunci sebagai kata utuh (huruf kecil, tanpa tanda baca). */
export function matchKeyword(text: string, kw: string): boolean {
  const n = (s: string) => ' ' + s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  return n(text).includes(n(kw));
}
export const loadHarga = () => get<HargaData | null>('hype/harga.json');

export const fmtTraffic = (n: number) => (n >= 1e6 ? `${Math.round(n / 1e6)}jt+` : n >= 1000 ? `${Math.round(n / 1000)}rb+` : `${n}+`);
export const fmtRp = (n: number) => 'Rp' + Math.round(n).toLocaleString('id-ID');

/** Data hype untuk satu kode (prov/kab/kec). */
export function regionOf(kode: string, nas: Nasional | null, ph: ProvHype | null): RegionHype | null {
  if (!kode) return null;
  const lvl = levelOf(kode);
  if (lvl === 1) return nas?.prov[kode] ?? ph?.prov ?? null;
  if (lvl === 2) return ph?.kab[kode] ?? null;
  return ph?.kec[kode] ?? null;
}

/** Nilai yang diwarnai di peta: skor total, atau skor kategori terpilih. */
export function valueOf(r: RegionHype | null | undefined, cat: CatId | null): number | null {
  if (!r) return null;
  if (!cat) return r.n > 0 ? r.s : null;
  const c = r.c[cat];
  return c && c[0] > 0 ? c[1] : null;
}

/**
 * Kelas warna 1–5 berdasarkan peringkat relatif di antara wilayah yang sedang tampil
 * (tahan terhadap fase kalibrasi ketika skor absolut belum bermakna). 0 = tidak ada sinyal.
 */
export function heatClasses(values: Map<string, number | null>): Map<string, number> {
  const present = [...values.entries()].filter((e): e is [string, number] => e[1] != null);
  const sorted = present.map(([, v]) => v).sort((a, b) => a - b);
  const out = new Map<string, number>();
  for (const [k, v] of values) {
    if (v == null) {
      out.set(k, 0);
      continue;
    }
    if (sorted.length < 3) {
      out.set(k, 3);
      continue;
    }
    // persentil (≤) → kelas 1..5
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid] <= v) lo = mid + 1;
      else hi = mid;
    }
    out.set(k, Math.min(5, 1 + Math.floor((lo / sorted.length) * 5 - 1e-9)));
  }
  return out;
}

export const HEAT_COLORS = ['transparent', '#ffe8a3', '#ffc46b', '#ff9248', '#f4582f', '#c81e1e'];
export const HEAT_LABEL = ['Belum ada sinyal', 'Sepi', 'Biasa', 'Ramai', 'Rame banget', 'Paling rame'];

export function timeAgo(ms: number, now = Date.now()): string {
  const m = Math.round((now - ms) / 60_000);
  if (m < 1) return 'baru saja';
  if (m < 60) return `${m} mnt lalu`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} jam lalu`;
  return `${Math.round(h / 24)} hari lalu`;
}

export function fmtTime(ms: number): string {
  return new Date(ms).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }) + ' WIB';
}
