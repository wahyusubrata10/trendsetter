import { describe, it, expect } from 'vitest';
import { parseTrends, parseTraffic, trendsOutput } from '../pipeline/trends.mjs';
import { hargaOutput } from '../pipeline/harga.mjs';

const xml = `<?xml version="1.0"?><rss xmlns:ht="https://trends.google.com/trending/rss" version="2.0"><channel>
<item><title>harga emas antam hari ini</title><ht:approx_traffic>2.000+</ht:approx_traffic><pubDate>Sat, 5 Dec 2026 21:30:00 -0800</pubDate>
<ht:news_item><ht:news_item_title>Harga Emas Antam Naik Rp 10.000</ht:news_item_title><ht:news_item_url>https://x/1</ht:news_item_url><ht:news_item_source>detikFinance</ht:news_item_source></ht:news_item></item>
<item><title>persebaya vs persib</title><ht:approx_traffic>10K+</ht:approx_traffic><pubDate>Sat, 5 Dec 2026 20:00:00 -0800</pubDate></item>
</channel></rss>`;

describe('Google Trends', () => {
  it('parse item, traffic, kategori, belanja', () => {
    const t = parseTrends(xml);
    expect(t).toHaveLength(2);
    expect(t[0]).toMatchObject({ q: 'harga emas antam hari ini', traffic: 2000, shop: true });
    expect(t[0].news[0]).toEqual({ t: 'Harga Emas Antam Naik Rp 10.000', u: 'https://x/1', s: 'detikFinance' });
    expect(t[1]).toMatchObject({ traffic: 10000, cat: 'olahraga', shop: false });
    expect(parseTraffic('500+')).toBe(500);
  });
  it('Papua pemekaran ikut provinsi induk', () => {
    const out = trendsOutput({ byGeo: { 'ID-PA': [{ q: 'x', traffic: 1, ts: 1 }], 'ID-PB': [] } }, 2);
    expect(out.prov['95']).toEqual(out.prov['91']);
    expect(out.prov['96']).toEqual(out.prov['92']);
  });
});

describe('harga pangan', () => {
  it('perubahan harian & mingguan, daftar naik', () => {
    const out = hargaOutput({
      lastFetch: 1,
      history: {
        '2026-11-29': { '32': { 'Cabai Rawit Merah': { p: 60000 } } },
        '2026-12-06': { ID: { Beras: { p: 14000, y: 14000 } }, '32': { 'Cabai Rawit Merah': { p: 72000, y: 70000, sat: 'Rp./Kg' } } },
      },
    });
    expect(out.date).toBe('2026-12-06');
    expect(out.prov['32'][0]).toMatchObject({ n: 'Cabai Rawit Merah', p: 72000, d: 2.9, w: 20 });
    expect(out.naik['32']).toEqual(['Cabai Rawit Merah']);
  });
});

import { pihpsDate } from '../pipeline/harga.mjs';
describe('PIHPS', () => {
  it('tanggal "04 Des 26" → ISO', () => {
    expect(pihpsDate('04 Des 26')).toBe('2026-12-04');
    expect(pihpsDate('1 Mei 27')).toBe('2027-05-01');
  });
});
