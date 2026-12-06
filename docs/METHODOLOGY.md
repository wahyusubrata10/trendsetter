# Metodologi

Status: rancangan (dipakai mulai Phase 2). Angka ambang akan dikalibrasi dengan data nyata.

## 1. Deteksi lokasi (gazetteer)
- Kamus: semua nama prov/kab/kota/kec/desa dari Kepmendagri 2025 (`data/gazetteer.json`).
- Pola kuat: "Kecamatan X", "Kec. X", "Desa/Kelurahan X", "warga X". Nama kab/kota disebut tanpa awalan.
- **Nama ganda** (mis. "Sukamaju" ada di banyak daerah): pilih kandidat yang konsisten dengan
  (a) wilayah asal portal berita (mis. tribunjabar → Jawa Barat), dan (b) kab/kota yang ikut disebut di artikel.
- Kalau tetap ambigu → artikel hanya dipasang di level kab/kota (atau provinsi). Tidak menebak.

## 2. Kategori
Aturan kata kunci per kategori (bisa lebih dari satu kategori per artikel):
Politik & Pemerintahan · Kriminal & Hukum · Kuliner · Ekonomi & Harga · Bencana & Cuaca · Event & Hiburan ·
Lalu Lintas & Infrastruktur · Kesehatan · Pendidikan · Olahraga · Viral & Sosial · Barang Dicari.

## 3. Skor Hype
Per (wilayah, kategori/topik), jendela 24 jam:

```
amati   = jumlah artikel 24 jam terakhir
harap   = rata-rata harian 14 hari sebelumnya (min 0,5)
z       = (amati − harap) / √(harap + 1)          # lonjakan ala Poisson
media   = jumlah portal berbeda yang memberitakan
skor    = z × min(1, media / 3)                    # satu portal saja tidak bisa menggelembungkan skor
```

- Ambang tampil: `amati ≥ 2` dan `media ≥ 2` (kecuali Catatan Lapangan sendiri).
- Agregasi naik: kecamatan → kab/kota → provinsi (artikel dihitung sekali per level).
- Wilayah kecil tidak kalah oleh Jakarta karena skor relatif terhadap normalnya sendiri.

## 4. Pengelompokan topik
Artikel dalam wilayah & kategori yang sama dikelompokkan berdasarkan kemiripan judul (token bersama).
Label topik = frasa yang paling sering muncul; ringkasan AI (bila kuota ada) hanya untuk topik teratas.

## 5. Netralitas
Ringkasan hanya merangkum fakta di artikel sumber, selalu menampilkan link sumber, dan tidak memberi opini politik.
