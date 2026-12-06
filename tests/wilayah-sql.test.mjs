import { describe, it, expect } from 'vitest';
import { parseWilayah, parsePenduduk, parseBoundaries, pathToGeometry, shortKabName, levelOf, parentOf } from '../scripts/lib/wilayah-sql.mjs';

describe('parser SQL wilayah', () => {
  it('membaca kode & nama, termasuk apostrof', () => {
    const m = parseWilayah("('11','Aceh'),\n('11.01','Kabupaten Aceh Selatan'),\n('11.01.01','Ma''rang'),\n('11.01.01.2001','Desa')", 3);
    expect([...m.entries()]).toEqual([
      ['11', 'Aceh'],
      ['11.01', 'Kabupaten Aceh Selatan'],
      ['11.01.01', "Ma'rang"],
    ]);
  });
  it('membaca penduduk total', () => {
    const m = parsePenduduk("('11','Aceh','2815060','2808419','5623479'),");
    expect(m.get('11')).toBe(5623479);
  });
  it('Polygon & MultiPolygon, lat/lng ditukar jadi [lng,lat]', () => {
    expect(pathToGeometry([[[-7.1, 110.2], [-7.2, 110.3], [-7.1, 110.2]]])).toEqual({
      type: 'Polygon',
      coordinates: [[[110.2, -7.1], [110.3, -7.2], [110.2, -7.1]]],
    });
    expect(pathToGeometry([[[[-1, 100], [-2, 101], [-1, 100]]]]).type).toBe('MultiPolygon');
  });
  it('baris batas dengan/tanpa spasi setelah koma', () => {
    const sql = "('63','Kalimantan Selatan',-3.48, 114.83,'[[[[-4.9,115.6],[-4.8,115.7],[-4.9,115.6]]]]'),\n('34.01.07','Pengasih',-7.83,110.15,'[[[-7.7,110.1],[-7.8,110.2],[-7.7,110.1]]]')";
    const f = parseBoundaries(sql);
    expect(f.map((x) => x.properties.kode)).toEqual(['63', '34.01.07']);
    expect(f[0].properties.lng).toBeCloseTo(114.83);
  });
  it('helper kode', () => {
    expect(levelOf('32.73.01')).toBe(3);
    expect(parentOf('32.73.01')).toBe('32.73');
    expect(shortKabName('Kabupaten Bandung Barat')).toBe('Bandung Barat');
    expect(shortKabName('Kota Bandung')).toBe('Bandung');
  });
});
