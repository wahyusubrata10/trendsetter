import { describe, it, expect } from 'vitest';
import { clusterTopics, scoreRegions, zScore, chain, DAY, HOUR } from '../pipeline/hype.mjs';

const now = Date.UTC(2026, 11, 6, 6);
const item = (id, t, loc, hoursAgo, s = 'A', cat = ['umum']) => ({ id, t, d: '', u: 'https://x/' + id, s, ts: now - hoursAgo * HOUR, loc, cat });

describe('topik', () => {
  it('judul mirip di kab yang sama digabung, beda cerita dipisah', () => {
    const items = [
      item('1', 'Pasar Singosari Malang Ambruk, Dua Pedagang Tewas', ['35.07.10'], 1, 'Tribun', ['bencana']),
      item('2', 'Imbas Pasar Singosari Ambruk hingga Tewaskan 2 Orang', ['35.07.10'], 2, 'detik', ['bencana']),
      item('3', 'Bupati Malang Tinjau Pasar Singosari yang Ambruk', ['35.07'], 3, 'Antara', ['politik']),
      item('4', 'Festival Kopi Digelar di Lawang Akhir Pekan Ini', ['35.07.11'], 4, 'Tribun', ['event']),
    ];
    const t = clusterTopics(items, now);
    expect(t).toHaveLength(2);
    expect(t[0].n).toBe(3);
    expect(t[0].src).toBe(3);
    expect(t[0].cat).toBe('bencana');
    expect(t[0].locs[0]).toBe('35.07.10');
  });
});

describe('skor wilayah', () => {
  it('rantai kode', () => {
    expect(chain('32.73.02')).toEqual(['32', '32.73', '32.73.02']);
  });

  it('z dibatasi keragaman media (1 portal tidak bisa menggelembungkan skor)', () => {
    expect(zScore(10, 1, 1)).toBeCloseTo(zScore(10, 1, 3) / 3);
  });

  it('lonjakan vs baseline 14 hari; roll-up ke kab & prov sekali per item', () => {
    const items = [];
    // baseline: 1 berita/hari selama 14 hari di kec 32.73.02
    for (let d = 1; d <= 14; d++) items.push(item('b' + d, 'Rutin ' + d, ['32.73.02'], 24 * d + 2, 'A'));
    // jendela 24 jam: 6 berita dari 3 media
    for (let i = 0; i < 6; i++) items.push(item('w' + i, 'Lonjakan ' + i, ['32.73.02'], i + 1, ['A', 'B', 'C'][i % 3], ['bencana']));
    const { regions, days } = scoreRegions(items, now, now - 30 * DAY);
    expect(days).toBe(14);
    const kec = regions.get('32.73.02');
    expect(kec.n).toBe(6);
    expect(kec.e).toBe(1);
    expect(kec.m).toBe(3);
    expect(kec.s).toBeCloseTo((6 - 1) / Math.sqrt(2), 1);
    expect(regions.get('32.73').n).toBe(6);
    expect(regions.get('32').n).toBe(6);
    expect(kec.c.bencana[0]).toBe(6);
  });

  it('awal pengumpulan: baseline belum ada → days 0', () => {
    const items = [item('x', 'Baru', ['11.01'], 2), item('y', 'Lama dari RSS', ['11.01'], 40)];
    const { regions, days } = scoreRegions(items, now, now - 3 * HOUR);
    expect(days).toBe(0);
    expect(regions.get('11.01').n).toBe(1);
    expect(regions.get('11.01').e).toBe(0);
  });
});

import { cleanLead, twoSentences, leadOf } from '../pipeline/hype.mjs';
describe('ringkasan ekstraktif', () => {
  it('buang kop media', () => {
    expect(cleanLead('TRIBUNJABAR.ID, BANDUNG - Seorang sopir dikeroyok.')).toBe('Seorang sopir dikeroyok.');
    expect(cleanLead('Jakarta (ANTARA) - Polri memeriksa 10 anggota.')).toBe('Polri memeriksa 10 anggota.');
  });
  it('dua kalimat, jam & angka desimal tidak memotong', () => {
    expect(twoSentences('Laga dimulai pukul 16.30 WITA di Stadion. Tiket ludes. Kalimat ketiga.')).toBe('Laga dimulai pukul 16.30 WITA di Stadion. Tiket ludes.');
    expect(twoSentences('Berdasarkan keterangan saksi')).toBe('Berdasarkan keterangan saksi…');
  });
  it('lead kutipan dihindari bila ada lead lain', () => {
    const r = leadOf([
      { d: '"Saya atas nama Bapak Presiden menyampaikan terima kasih kepada semua pihak yang membantu…', s: 'A', t: 'x' },
      { d: 'Pemkab Aceh Tengah mengoperasikan dua ekskavator hibah Presiden untuk membuka akses jalan yang tertimbun longsor.', s: 'B', t: 'y' },
    ]);
    expect(r.src).toBe('B');
  });
});
