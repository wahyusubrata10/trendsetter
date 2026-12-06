import { dataUrl, provOf, levelOf } from './wilayah';

export type Bbox = [number, number, number, number]; // [minLng, minLat, maxLng, maxLat]

export interface Feature {
  type: 'Feature';
  properties: { kode: string; nama: string };
  geometry: { type: 'Polygon' | 'MultiPolygon'; coordinates: unknown };
}
export interface FC {
  type: 'FeatureCollection';
  features: Feature[];
}

export const EMPTY_FC: FC = { type: 'FeatureCollection', features: [] };
export const INDONESIA_BBOX: Bbox = [94.9, -11.1, 141.1, 6.2];

export function bboxOf(f: Feature): Bbox {
  const b: Bbox = [Infinity, Infinity, -Infinity, -Infinity];
  const walk = (c: unknown): void => {
    if (Array.isArray(c) && typeof c[0] === 'number') {
      const [x, y] = c as [number, number];
      if (x < b[0]) b[0] = x;
      if (y < b[1]) b[1] = y;
      if (x > b[2]) b[2] = x;
      if (y > b[3]) b[3] = y;
    } else if (Array.isArray(c)) c.forEach(walk);
  };
  walk(f.geometry.coordinates);
  return b;
}

const cache = new Map<string, Promise<FC>>();
function load(path: string): Promise<FC> {
  if (!cache.has(path)) {
    cache.set(
      path,
      fetch(dataUrl(path)).then((r) => {
        if (!r.ok) {
          cache.delete(path);
          throw new Error(`Gagal memuat peta ${path} (${r.status})`);
        }
        return r.json() as Promise<FC>;
      }),
    );
  }
  return cache.get(path)!;
}

export const loadProv = () => load('geo/prov.json');
export const loadKab = (prov: string) => load(`geo/kab/${prov}.json`);
export const loadKec = (prov: string) => load(`geo/kec/${prov}.json`);

/** Ambil feature batas untuk kode apa pun (prov/kab/kec). */
export async function featureOf(kode: string): Promise<Feature | undefined> {
  const lvl = levelOf(kode);
  const fc = lvl === 1 ? await loadProv() : lvl === 2 ? await loadKab(provOf(kode)) : await loadKec(provOf(kode));
  return fc.features.find((f) => f.properties.kode === kode);
}
