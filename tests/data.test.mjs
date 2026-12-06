// Cek integritas data yang dikirim ke aplikasi.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';

const idx = JSON.parse(readFileSync('public/data/wilayah.json', 'utf8')).data;
const lvl = (k) => k.split('.').length;

describe('data wilayah publik', () => {
  it('jumlah wilayah sesuai Kepmendagri 2025', () => {
    expect(idx.filter((r) => lvl(r[0]) === 1)).toHaveLength(38);
    expect(idx.filter((r) => lvl(r[0]) === 2)).toHaveLength(514);
    expect(idx.filter((r) => lvl(r[0]) === 3)).toHaveLength(7285);
  });
  it('setiap kecamatan punya batas peta di file provinsinya', () => {
    const geo = new Set();
    for (const f of readdirSync('public/data/geo/kec')) {
      for (const ft of JSON.parse(readFileSync(`public/data/geo/kec/${f}`, 'utf8')).features) geo.add(ft.properties.kode);
    }
    const missing = idx.filter((r) => lvl(r[0]) === 3 && !geo.has(r[0])).map((r) => r[0]);
    expect(missing).toEqual([]);
  });
  it('setiap kab/kota & provinsi punya batas peta', () => {
    const prov = JSON.parse(readFileSync('public/data/geo/prov.json', 'utf8')).features.map((f) => f.properties.kode);
    expect(prov).toHaveLength(38);
    let kab = 0;
    for (const f of readdirSync('public/data/geo/kab')) kab += JSON.parse(readFileSync(`public/data/geo/kab/${f}`, 'utf8')).features.length;
    expect(kab).toBe(514);
  });
});
