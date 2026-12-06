# Trendsetter — Blueprint

Radar pribadi untuk melihat **apa yang lagi rame di Indonesia sampai tingkat kecamatan**: topik perbincangan warga per kategori (politik, kuliner, kriminal, harga, event, dll) dan barang yang lagi dicari.

- **Bentuk:** PWA (link web, bisa di-install di Android & iPhone lewat "Tambah ke Layar Utama").
- **Bahasa:** Indonesia.
- **Pengguna:** pribadi (Wahyu).
- **Budget:** Rp0 / bulan → hanya GitHub (Actions + Pages). Tidak ada server, database, atau AI berbayar.
- **Repo:** public (syarat GitHub Pages gratis). Isinya hanya data publik.

## Model data 3 lapis

| Lapis | Sumber | Tingkat detail | Fase |
|---|---|---|---|
| A. Tren makro | Google Trends "sedang tren" per provinsi + harga pangan Bapanas per provinsi | Nasional / provinsi | 3 |
| B. Berita lokal | RSS portal berita daerah → deteksi lokasi (kamus wilayah) + kategori (aturan kata kunci) | **Kecamatan** bila disebut, sisanya kab/kota | 2 |
| C. Catatan Lapangan | Catatan pribadi lewat form GitHub Issue → diproses Action | Kecamatan / desa | V2 |

Tidak ada scraping Facebook/marketplace (melanggar ToS, berisiko blokir & UU PDP).

## Arsitektur (Rp0)

```
GitHub Actions (cron tiap 30 menit)
  └─ ambil RSS → deteksi lokasi & kategori → hitung skor hype → JSON
GitHub Pages
  └─ PWA (Vite + React + TS + MapLibre) + data JSON statis
```

- Peta dasar: OpenFreeMap (gratis, tanpa API key). Kalau gagal, peta tetap jalan tanpa basemap.
- Batas wilayah: Kepmendagri 300.2.2-2430/2025 (38 prov, 514 kab/kota, 7.285 kec) dari `cahyadsn/wilayah_boundaries` (MIT), dipecah per provinsi agar ringan di HP.
- Ringkasan "kenapa rame": ekstraktif dari lead berita (Rp0). GitHub Models sudah dihentikan (30 Juli 2026); AI hanya opsional via API key gratis milik sendiri.
- Offline: service worker menyimpan app shell, data wilayah, dan tile peta yang pernah dibuka.

## Fase

| Fase | Isi | Status |
|---|---|---|
| 0 | Diskusi, keputusan, blueprint | ✅ 2026-12-06 |
| 1 | Repo, PWA live di Pages, peta drill-down prov → kab/kota → kec, pencarian wilayah | ✅ 2026-12-06 |
| 2 | Lapisan B: ingest RSS daerah tiap 30 menit, gazetteer, kategori, skor hype, peta berwarna, tab Trending | ✅ 2026-12-06 |
| 3 | Lapisan A (Google Trends + harga pangan) + tab Lagi Dicari + ringkasan "kenapa rame" ekstraktif | ✅ 2026-12-06 |
| V2 | Ikuti wilayah/keyword + push notif, Catatan Lapangan, Mode UMKM | ✅ 2026-12-06 (push aktif setelah secret diset) |
| V3 | Riwayat/timeline, ekspor, sumber marketplace bila ada jalur resmi | ⏳ |

## Prinsip
1. Tidak mengarang data: wilayah tanpa sinyal ditampilkan "Belum ada sinyal".
2. Setiap topik punya link sumber yang bisa dicek.
3. Moderasi politik: label sumber, ringkasan netral, tanpa opini AI.
4. Setiap fase ditutup dengan build hijau, tes lulus, link live terverifikasi, docs diperbarui.
