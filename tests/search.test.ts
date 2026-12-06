import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildIndex, search, lineage, normalize } from '../src/lib/wilayah';

const idx = buildIndex(JSON.parse(readFileSync('public/data/wilayah.json', 'utf8')));

describe('pencarian wilayah', () => {
  it('normalisasi awalan administratif', () => {
    expect(normalize('Kota Bandung')).toBe('bandung');
    expect(normalize('Kec. Coblong')).toBe('coblong');
  });
  it('Bandung → kota/kab muncul duluan', () => {
    const r = search(idx, 'bandung');
    expect(r[0].level).toBe(2);
    expect(r.slice(0, 3).map((w) => w.nama)).toContain('Kota Bandung');
  });
  it('kecamatan bisa dicari & punya rantai induk', () => {
    const r = search(idx, 'coblong');
    expect(r[0].nama).toBe('Coblong');
    expect(lineage(idx, r[0].kode).map((w) => w.nama)).toEqual(['Jawa Barat', 'Kota Bandung', 'Coblong']);
  });
});
