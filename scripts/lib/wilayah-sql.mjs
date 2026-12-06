// Parser data mentah cahyadsn (dump SQL). File diperlakukan murni sebagai data teks:
// tidak ada yang dieksekusi, hanya dibaca pakai regex.

const unq = (s) => s.replace(/''/g, "'").replace(/\\'/g, "'");

/** Level wilayah dari kode: 11 → 1 (prov), 11.01 → 2 (kab/kota), 11.01.01 → 3 (kec), 4 = desa/kel. */
export const levelOf = (kode) => kode.split('.').length;

/** Kode induk: 11.01.01 → 11.01 */
export const parentOf = (kode) => kode.split('.').slice(0, -1).join('.') || null;

/** wilayah.sql → Map kode → nama */
export function parseWilayah(sql, maxLevel = 3) {
  const out = new Map();
  const re = /\('([0-9.]+)','((?:[^'\\]|''|\\')*)'\)/g;
  let m;
  while ((m = re.exec(sql))) {
    if (levelOf(m[1]) <= maxLevel) out.set(m[1], unq(m[2]).trim());
  }
  return out;
}

/** wilayah_penduduk.sql → Map kode → total penduduk */
export function parsePenduduk(sql) {
  const out = new Map();
  const re = /\('([0-9.]+)','(?:[^'\\]|''|\\')*','(\d+)','(\d+)','(\d+)'\)/g;
  let m;
  while ((m = re.exec(sql))) out.set(m[1], Number(m[4]));
  return out;
}

const depth = (a) => (Array.isArray(a) ? 1 + depth(a[0]) : 0);
const swapRing = (ring) => ring.map(([lat, lng]) => [lng, lat]);

/** Path cahyadsn ([lat,lng], kedalaman 3 = Polygon, 4 = MultiPolygon) → geometri GeoJSON ([lng,lat]). */
export function pathToGeometry(path) {
  const d = depth(path);
  if (d === 3) return { type: 'Polygon', coordinates: path.map(swapRing) };
  if (d === 4) return { type: 'MultiPolygon', coordinates: path.map((poly) => poly.map(swapRing)) };
  if (d === 2) return { type: 'Polygon', coordinates: [swapRing(path)] };
  throw new Error(`kedalaman path tidak dikenal: ${d}`);
}

/** wilayah_boundaries_*.sql → array Feature GeoJSON {kode, nama, lat, lng} */
export function parseBoundaries(sql) {
  const feats = [];
  // Spasi setelah koma kadang ada (mis. Kalimantan Selatan), jadi diberi \s*.
  const re = /\(\s*'([0-9.]+)'\s*,\s*'((?:[^'\\]|''|\\')*)'\s*,\s*(-?[0-9.]+|NULL)\s*,\s*(-?[0-9.]+|NULL)\s*,\s*'(\[[^']*\])'\s*\)/g;
  let m;
  while ((m = re.exec(sql))) {
    const geometry = pathToGeometry(JSON.parse(m[5]));
    feats.push({
      type: 'Feature',
      properties: {
        kode: m[1],
        nama: unq(m[2]).trim(),
        lat: m[3] === 'NULL' ? null : Number(m[3]),
        lng: m[4] === 'NULL' ? null : Number(m[4]),
      },
      geometry,
    });
  }
  return feats;
}

/** "Kabupaten Aceh Selatan" → "Aceh Selatan", "Kota Bandung" → "Bandung" (untuk pencocokan teks). */
export function shortKabName(nama) {
  return nama.replace(/^(Kabupaten|Kab\.|Kota Administrasi|Kota Adm\.|Kota)\s+/i, '').trim();
}
