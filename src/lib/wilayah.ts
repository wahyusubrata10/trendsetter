// Indeks wilayah (prov/kab/kec) + helper hierarki & pencarian.

export type Level = 1 | 2 | 3;

export interface Wilayah {
  kode: string;
  nama: string;
  level: Level;
  lat: number | null;
  lng: number | null;
  penduduk: number | null;
}

export interface WilayahIndex {
  byKode: Map<string, Wilayah>;
  children: Map<string, Wilayah[]>; // '' = daftar provinsi
  all: Wilayah[];
  sumber: string;
}

export const BASE = import.meta.env.BASE_URL;
export const dataUrl = (path: string) => `${BASE}data/${path}`;

export const levelOf = (kode: string) => kode.split('.').length as Level;
export const parentOf = (kode: string) => kode.split('.').slice(0, -1).join('.');
export const provOf = (kode: string) => kode.split('.')[0];

export const LEVEL_LABEL: Record<Level, string> = { 1: 'Provinsi', 2: 'Kab/Kota', 3: 'Kecamatan' };

export function levelLabel(w: Wilayah): string {
  if (w.level === 2) return /^Kota\b/.test(w.nama) ? 'Kota' : 'Kabupaten';
  return LEVEL_LABEL[w.level];
}

type Row = [string, string, number | null, number | null, number | null];

export function buildIndex(json: { sumber: string; data: Row[] }): WilayahIndex {
  const byKode = new Map<string, Wilayah>();
  const children = new Map<string, Wilayah[]>();
  const all: Wilayah[] = [];
  for (const [kode, nama, lat, lng, penduduk] of json.data) {
    const w: Wilayah = { kode, nama, level: levelOf(kode), lat, lng, penduduk };
    byKode.set(kode, w);
    all.push(w);
    const p = w.level === 1 ? '' : parentOf(kode);
    if (!children.has(p)) children.set(p, []);
    children.get(p)!.push(w);
  }
  return { byKode, children, all, sumber: json.sumber };
}

let cache: Promise<WilayahIndex> | null = null;
export function loadIndex(): Promise<WilayahIndex> {
  cache ??= fetch(dataUrl('wilayah.json'))
    .then((r) => {
      if (!r.ok) throw new Error(`Gagal memuat data wilayah (${r.status})`);
      return r.json();
    })
    .then(buildIndex);
  return cache;
}

/** Rantai dari provinsi sampai wilayah ini. */
export function lineage(idx: WilayahIndex, kode: string): Wilayah[] {
  const parts = kode.split('.');
  const out: Wilayah[] = [];
  for (let i = 1; i <= parts.length; i++) {
    const w = idx.byKode.get(parts.slice(0, i).join('.'));
    if (w) out.push(w);
  }
  return out;
}

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/^(kabupaten|kab\.?|kota|kecamatan|kec\.?)\s+/, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Pencarian nama wilayah: awalan nama dulu, lalu yang mengandung kata. Wilayah besar diutamakan. */
export function search(idx: WilayahIndex, q: string, limit = 12): Wilayah[] {
  const nq = normalize(q);
  if (nq.length < 2) return [];
  const scored: [number, Wilayah][] = [];
  for (const w of idx.all) {
    const n = normalize(w.nama);
    let s = -1;
    if (n === nq) s = 0;
    else if (n.startsWith(nq)) s = 1;
    else if (n.includes(' ' + nq)) s = 2;
    else if (n.includes(nq)) s = 3;
    if (s >= 0) scored.push([s * 10 + w.level, w]);
  }
  scored.sort((a, b) => a[0] - b[0] || a[1].nama.localeCompare(b[1].nama));
  return scored.slice(0, limit).map(([, w]) => w);
}

export const fmtNum = (n: number) => n.toLocaleString('id-ID');
