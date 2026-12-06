// data-raw/ (SQL mentah) → public/data/ (GeoJSON ringan per provinsi + indeks wilayah).
// Jalankan: npm run data:fetch && npm run data:build
import { readFile, writeFile, mkdir, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import mapshaper from 'mapshaper';
import { parseWilayah, parsePenduduk, parseBoundaries, levelOf, parentOf, shortKabName } from './lib/wilayah-sql.mjs';
import { SOURCES } from './fetch-wilayah.mjs';

const ROOT = join(import.meta.dirname, '..');
const RAW = join(ROOT, 'data-raw');
const OUT = join(ROOT, 'public', 'data');
const GAZ = join(ROOT, 'data');

// Persentase titik yang dipertahankan saat penyederhanaan (Visvalingam, topologi dijaga).
// Sumber sudah disederhanakan (kecamatan kota kecil cuma ~8 titik), jadi kab/kec dibiarkan utuh
// supaya garis kab dan kec tetap berimpit; provinsi tetap diringkas untuk tampilan nasional.
const SIMPLIFY = { prov: '6%', kab: '100%', kec: '100%' };

const round = (n, d = 4) => Math.round(n * 10 ** d) / 10 ** d;

async function readDir(dir) {
  const files = (await readdir(join(RAW, dir))).filter((f) => f.endsWith('.sql'));
  const feats = [];
  for (const f of files) feats.push(...parseBoundaries(await readFile(join(RAW, dir, f), 'utf8')));
  return feats;
}

async function simplify(features, pct) {
  const input = JSON.stringify({ type: 'FeatureCollection', features });
  const cmd = `-i in.json -simplify ${pct} keep-shapes planar -o out.json format=geojson precision=0.0001`;
  const out = await mapshaper.applyCommands(cmd, { 'in.json': input });
  return JSON.parse(out['out.json'].toString());
}

async function writeJson(path, data) {
  await writeFile(path, JSON.stringify(data));
  return Buffer.byteLength(JSON.stringify(data));
}

async function main() {
  const names = parseWilayah(await readFile(join(RAW, 'wilayah.sql'), 'utf8'), 4);
  const pop = parsePenduduk(await readFile(join(RAW, 'wilayah_penduduk.sql'), 'utf8'));

  await rm(join(OUT, 'geo'), { recursive: true, force: true });
  for (const d of ['geo/kab', 'geo/kec']) await mkdir(join(OUT, d), { recursive: true });
  await mkdir(GAZ, { recursive: true });

  const levels = { prov: await readDir('prov'), kab: await readDir('kab'), kec: await readDir('kec') };
  const centroid = new Map();
  for (const feats of Object.values(levels)) {
    for (const f of feats) centroid.set(f.properties.kode, [f.properties.lat, f.properties.lng]);
  }

  // Properti peta dibuat seminimal mungkin: kode + nama.
  const slim = (f) => ({ ...f, properties: { kode: f.properties.kode, nama: names.get(f.properties.kode) ?? f.properties.nama } });

  const sizes = {};
  const prov = await simplify(levels.prov.map(slim), SIMPLIFY.prov);
  sizes.prov = await writeJson(join(OUT, 'geo', 'prov.json'), prov);

  const provCodes = [...new Set(levels.prov.map((f) => f.properties.kode))].sort();
  let kabBytes = 0;
  let kecBytes = 0;
  let maxKec = 0;
  for (const p of provCodes) {
    const kab = await simplify(levels.kab.filter((f) => f.properties.kode.startsWith(p + '.')).map(slim), SIMPLIFY.kab);
    kabBytes += await writeJson(join(OUT, 'geo', 'kab', `${p}.json`), kab);
    const kec = await simplify(levels.kec.filter((f) => f.properties.kode.startsWith(p + '.')).map(slim), SIMPLIFY.kec);
    const b = await writeJson(join(OUT, 'geo', 'kec', `${p}.json`), kec);
    kecBytes += b;
    maxKec = Math.max(maxKec, b);
  }

  // Indeks wilayah (prov/kab/kec) untuk pencarian & panel detail di aplikasi.
  // Format ringkas: [kode, nama, lat, lng, penduduk|null]
  const index = [];
  const missingGeo = [];
  for (const [kode, nama] of names) {
    if (levelOf(kode) > 3) continue;
    const c = centroid.get(kode);
    if (!c) missingGeo.push(kode);
    index.push([kode, nama, c ? round(c[0]) : null, c ? round(c[1]) : null, pop.get(kode) ?? null]);
  }
  index.sort((a, b) => a[0].localeCompare(b[0]));
  sizes.index = await writeJson(join(OUT, 'wilayah.json'), {
    sumber: `Kepmendagri 300.2.2-2430/2025 via ${SOURCES.wilayah.repo}@${SOURCES.wilayah.sha.slice(0, 7)}`,
    kolom: ['kode', 'nama', 'lat', 'lng', 'penduduk'],
    data: index,
  });

  // Gazetteer untuk pipeline Phase 2 (deteksi lokasi di teks berita). Termasuk desa/kelurahan.
  const gaz = [];
  for (const [kode, nama] of names) {
    const lvl = levelOf(kode);
    gaz.push([kode, lvl === 2 ? shortKabName(nama) : nama, lvl]);
  }
  await writeJson(join(GAZ, 'gazetteer.json'), { kolom: ['kode', 'nama', 'level'], data: gaz });

  const count = (l) => [...names.keys()].filter((k) => levelOf(k) === l).length;
  console.log(`wilayah: ${count(1)} prov, ${count(2)} kab/kota, ${count(3)} kec, ${count(4)} desa/kel`);
  console.log(`batas: ${levels.prov.length} prov, ${levels.kab.length} kab, ${levels.kec.length} kec`);
  console.log(`tanpa batas (kec ke atas): ${missingGeo.length}${missingGeo.length ? ' → ' + missingGeo.slice(0, 10).join(', ') : ''}`);
  console.log(
    `ukuran: prov ${(sizes.prov / 1024).toFixed(0)} KB, kab total ${(kabBytes / 1024).toFixed(0)} KB, ` +
      `kec total ${(kecBytes / 1024).toFixed(0)} KB (terbesar ${(maxKec / 1024).toFixed(0)} KB), indeks ${(sizes.index / 1024).toFixed(0)} KB`,
  );
  void parentOf;
}

await main();
