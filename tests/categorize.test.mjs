import { describe, it, expect } from 'vitest';
import { categorize } from '../pipeline/categorize.mjs';

describe('kategori berita', () => {
  it.each([
    ['Polri Usut Penembakan Warga dalam Sengketa Lahan Aceh Timur', 'kriminal'],
    ['Sopir Pengantar MBG Dikeroyok Sopir Angkot di Cimahi', 'kriminal'],
    ['Banjir Rendam 4 Kecamatan di Palangka Raya', 'bencana'],
    ['Waspada! Medan-Deli Serdang Berpotensi Hujan Sedang Malam Ini', 'bencana'],
    ['45 Menit Terjebak Macet di Domas Gresik', 'lalin'],
    ['Pedas Segar Bikin Nagih! Mencicipi Sate Rembiga Khas Lombok', 'kuliner'],
    ['Eks Bupati Tulungagung Dituntut 7 Tahun Penjara karena Korupsi', 'kriminal'],
    ['Harga Cabai Rawit di Pasar Tradisional Melonjak Jelang Nataru', 'ekonomi'],
    ['Persebaya Surabaya vs Persib Bandung: Prediksi Skor', 'olahraga'],
    ['Kronologi Bullying Pelajar di Sintang Viral di TikTok', 'viral'],
    ['Gas Melon Langka, Warga Antre Berjam-jam', 'dicari'],
  ])('%s → %s', (title, cat) => {
    expect(categorize(title)).toContain(cat);
  });
  it('tanpa kata kunci → umum', () => {
    expect(categorize('Palembang Raih Kota Terinovatif 2027')).toEqual(['umum']);
  });
});
