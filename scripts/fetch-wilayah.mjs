// Unduh data wilayah mentah (kode Kepmendagri 2025 + batas wilayah) ke data-raw/.
// Sumber: github.com/cahyadsn/wilayah & github.com/cahyadsn/wilayah_boundaries (MIT).
// Commit di-pin supaya hasil build bisa diulang persis sama.
import { mkdir, writeFile, access } from 'node:fs/promises';
import { join } from 'node:path';

export const SOURCES = {
  wilayah: { repo: 'cahyadsn/wilayah', sha: 'c2eff0881e3c75b8822f8c84ea9d23affc11aadb' },
  boundaries: { repo: 'cahyadsn/wilayah_boundaries', sha: '2c0d8c791af7ca55ee06d17b8f34813e8e6bf1b1' },
};

export const PROV_CODES = [
  11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 31, 32, 33, 34, 35, 36, 51, 52, 53,
  61, 62, 63, 64, 65, 71, 72, 73, 74, 75, 76, 81, 82, 91, 92, 93, 94, 95, 96,
];

const RAW = join(import.meta.dirname, '..', 'data-raw');
const raw = (s, path) => `https://raw.githubusercontent.com/${s.repo}/${s.sha}/${path}`;

function jobs() {
  const list = [
    [raw(SOURCES.wilayah, 'db/wilayah.sql'), 'wilayah.sql'],
    [raw(SOURCES.wilayah, 'db/wilayah_penduduk.sql'), 'wilayah_penduduk.sql'],
  ];
  for (let i = 1; i <= 8; i++) {
    list.push([raw(SOURCES.boundaries, `db/prov/wilayah_boundaries_prov_${i}.sql`), `prov/${i}.sql`]);
  }
  for (const p of PROV_CODES) {
    list.push([raw(SOURCES.boundaries, `db/kab/wilayah_boundaries_kab_${p}.sql`), `kab/${p}.sql`]);
    list.push([raw(SOURCES.boundaries, `db/kec/wilayah_boundaries_kec_${p}.sql`), `kec/${p}.sql`]);
  }
  return list;
}

async function exists(p) {
  try { await access(p); return true; } catch { return false; }
}

async function main() {
  for (const d of ['', 'prov', 'kab', 'kec']) await mkdir(join(RAW, d), { recursive: true });
  let bytes = 0;
  const queue = jobs();
  const worker = async () => {
    while (queue.length) {
      const [url, rel] = queue.shift();
      const out = join(RAW, rel);
      if (await exists(out)) continue;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      const buf = Buffer.from(await res.arrayBuffer());
      bytes += buf.length;
      await writeFile(out, buf);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  console.log(`selesai, ${(bytes / 1e6).toFixed(1)} MB diunduh ke data-raw/`);
}

if (import.meta.main ?? process.argv[1]?.endsWith('fetch-wilayah.mjs')) await main();
