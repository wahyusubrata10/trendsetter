import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { Gazetteer } from '../pipeline/gazetteer.mjs';

const raw = JSON.parse(readFileSync('data/gazetteer.json', 'utf8'));
const gz = new Gazetteer(raw);
const name = (k) => gz.names.get(k);
const where = (text, prior) => {
  const r = gz.locate(text, prior);
  return r ? r.loc.map(name) : null;
};
const fullName = (k) => raw.data.find((r) => r[0] === k)?.[1];

describe('deteksi lokasi dari berita', () => {
  it('kecamatan dari konteks kota (Cimahi Selatan)', () => {
    const r = gz.locate(
      'Sopir Pengantar MBG Dikeroyok Sopir Angkot di Cimahi, Berawal dari Kesalahpahaman Klakson. Seorang sopir menjadi korban pengeroyokan di Jalan Ibu Ganirah, Cimahi Selatan.',
      { provs: ['32'] },
    );
    expect(r.loc.map(name)).toEqual(['Cimahi Selatan']);
    expect(r.loc[0].startsWith('32.77')).toBe(true);
  });

  it('Kota vs Kabupaten diputus lewat kecamatan (Singosari → Kab. Malang)', () => {
    const r = gz.locate('Imbas Pasar Singosari Malang Ambruk hingga Tewaskan 2 Orang', { provs: ['35'] });
    expect(r.loc.map(name)).toEqual(['Singosari']);
    expect(r.loc[0].startsWith('35.07.')).toBe(true);
  });

  it('Bupati → kabupaten, Pemkot/Wali Kota → kota', () => {
    expect(gz.locate('Bupati Bandung resmikan pasar baru').loc).toEqual(['32.04']);
    expect(gz.locate('Wali Kota Bandung tinjau banjir').loc).toEqual(['32.73']);
    expect(gz.locate('Farhan Tinjau Lokasi Bencana di Coblong, Pemkot Bandung Siapkan Alternatif').loc.map(name)).toEqual(['Coblong']);
  });

  it('kabupaten + kecamatan tanpa kata kunci (Garut, Banjarwangi)', () => {
    expect(where('Bupati Garut Pastikan Perbaikan Jalan di Banjarwangi Terus Berjalan')).toEqual(['Banjarwangi']);
  });

  it('kata kunci eksplisit Kecamatan/Desa', () => {
    const r = gz.locate('Banjir merendam rumah warga di Desa Sukamaju, Kecamatan Cibadak, Kabupaten Sukabumi');
    expect(r.loc.map(name)).toContain('Cibadak');
    expect(r.loc[0].startsWith('32.02.')).toBe(true);
  });

  it('singkatan Jakarta', () => {
    expect(gz.locate('Kebakaran gudang di Jakbar hanguskan area 2.000 meter persegi').loc).toEqual(['31.73']);
    expect(fullName('31.73')).toMatch(/Jakarta Barat/);
  });

  it('nama rawan butuh penanda: Roh Kudus bukan Kabupaten Kudus', () => {
    expect(gz.locate('Misa Natal: umat memohon Roh Kudus menyertai keluarga')).toBeNull();
    expect(gz.locate('Harga cabai di Kabupaten Kudus naik tajam').loc).toEqual(['33.19']);
    expect(gz.locate('Pedagang Cendol di Bone Bernazar', { provs: ['73'] }).loc).toEqual(['73.08']);
  });

  it('berita non-lokal tidak dipasangi lokasi', () => {
    expect(gz.locate('Prediksi Skor Marseille vs Nice: Statistik dan Susunan Pemain', { provs: ['15'] })).toBeNull();
    expect(gz.locate('Ramalan Zodiak Aries dan Taurus Hari Ini', { provs: ['75'] })).toBeNull();
  });

  it('kecamatan unik di provinsi feed (Wonosari, DIY)', () => {
    const r = gz.locate('Ular Kobra Satroni Kamar Warga Wonosari', { provs: ['34'] });
    expect(r.loc.map(name)).toEqual(['Wonosari']);
    expect(r.via).toBe('kec-prov');
  });

  it('provinsi saja kalau hanya itu yang disebut', () => {
    expect(gz.locate('Gubernur Jawa Barat umumkan UMP 2027').loc).toEqual(['32']);
  });

  it('prior query Google News dipakai kalau teks tidak menyebut lokasi', () => {
    expect(gz.locate('Perbaikan jalan rampung pekan depan', { kab: '32.05' }).loc).toEqual(['32.05']);
  });
});
