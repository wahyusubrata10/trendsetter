# Changelog

## V2.1 — 2026-12-06
- Jadwal cron GitHub Actions tidak terpicu sama sekali (masalah umum GitHub 2026). Pengganti: **aplikasi memicu update** (`workflow_dispatch`) saat dibuka dan data > 35 menit, memakai token pengguna (izin tambahan **Actions: Read and write**). Tidak dobel bila run sedang berjalan; jeda minimal 25 menit; halaman memuat ulang otomatis saat data baru siap.
- Tombol "Perbarui sekarang" di tab Ikuti, status "Memperbarui…" di panel peta. Jadwal cron tetap dipasang (jalan lagi kalau GitHub pulih).
- Konsekuensi: tanpa aplikasi dibuka, data tidak diperbarui dan notifikasi push hanya terkirim saat ada update.

## V2 — 2026-12-06
- **Ikuti**: wilayah (☆ di panel peta) & kata kunci; tab Ikuti menampilkan status rame, topik teratas, dan kecocokan kata kunci di berita & Google Trends.
- **Notifikasi push** (Web Push, gratis): Action mengecek tiap run; topik ≥3 berita/≥2 media di wilayah yang diikuti, atau kata kunci muncul di berita/pencarian. Maks. 3 per run, batas harian & jam tenang bisa diatur. Notifikasi tes via issue → workflow `sync.yml` (±1 menit).
- **Catatan Lapangan**: per wilayah, terenkripsi kata sandi (AES-GCM, PBKDF2 210k) sebelum disimpan sebagai komentar GitHub Issue; tanpa token tetap tersimpan di HP.
- **Mode UMKM** (tab Lagi Dicari): cek produk → provinsi dengan sinyal permintaan, pencarian Google, harga nasional, berita terkait; bisa langsung diikuti.
- Privasi di repo public: pengaturan Ikuti + langganan push dienkripsi RSA-OAEP untuk Action; state notifikasi di branch data juga terenkripsi.
- Pipeline: `search.json` (indeks semua topik 48 jam). Tes: 52.

## Phase 3 — 2026-12-06
- Google Trends "sedang tren" nasional + 34 provinsi tiap 30 menit, kategori & label belanja, histori 3 hari.
- Harga pangan 27 komoditas per provinsi dari Panel Harga Bapanas (tiap 6 jam), perubahan harian/mingguan, daftar "naik tajam".
- Ringkasan "kenapa rame" ekstraktif (lead berita, tanpa AI berbayar) di setiap topik; GitHub Models ternyata sudah dihentikan (30 Juli 2026).
- Tab Lagi Dicari baru: pilih wilayah → Dicari di Google (semua / barang & belanja), tabel harga pangan, berita langka/diburu.
- Panel peta: pencarian Google & harga naik tingkat provinsi; tab Trending: strip pencarian Google nasional.
- Bapanas tidak terjangkau dari GitHub Actions → cadangan otomatis PIHPS Bank Indonesia (10 komoditas, semua provinsi).
- Pipeline: retry harga, log penyebab error jaringan, pencarian bola masuk kategori Olahraga. Tes: 46.

## Phase 2 — 2026-12-06
- Pipeline berita (`pipeline/`): 87 feed RSS daerah/nasional + Google News bergiliran per kab/kota, tiap 30 menit lewat GitHub Actions.
- Deteksi lokasi sampai kecamatan (kamus Kepmendagri 2025 + aturan penanda, nama ganda, nama rawan, prior feed).
- 13 kategori berbasis frasa kunci; pengelompokan topik; skor hype wilayah (lonjakan vs baseline 14 hari, dibobot keragaman media).
- Histori 15 hari di branch `data` (ditimpa, repo tidak membengkak); aturan baru otomatis diterapkan ulang ke histori.
- Peta berwarna (5 kelas relatif), filter kategori, panel wilayah: berita 24 jam, media, lonjakan, kategori, topik + link sumber, sub-wilayah paling rame.
- Tab Trending (topik nasional per kategori) dan Lagi Dicari (kategori Barang Dicari/Ekonomi/Kuliner).
- Tes baru: deteksi lokasi (11 kasus berita nyata), kategori (12), topik & skor (4). Total 39 tes.

## Phase 1 — 2026-12-06
- Kerangka PWA: Vite 8 + React 19 + TypeScript 7 + MapLibre 6 + vite-plugin-pwa 2.
- Data wilayah Kepmendagri 2025: 38 prov, 514 kab/kota, 7.285 kec (semua punya batas peta), dipecah per provinsi.
- Peta drill-down Indonesia → provinsi → kab/kota → kecamatan, label nama, breadcrumb, tombol kembali.
- Pencarian wilayah (prov/kab/kec) dengan rantai induk.
- Panel detail: penduduk (prov/kab), jumlah sub-wilayah, status "Belum ada sinyal", daftar sub-wilayah.
- Tab Trending / Lagi Dicari / Ikuti sebagai pratinjau fase berikutnya.
- PWA: manifest, ikon, service worker (offline untuk app & peta yang pernah dibuka), tombol Install (Android), petunjuk iPhone.
- Tema terang/gelap mengikuti sistem.
- Deploy otomatis ke GitHub Pages lewat GitHub Actions (tes + build tiap push).
- Tes: parser SQL, integritas data (jumlah & batas lengkap), pencarian wilayah.
