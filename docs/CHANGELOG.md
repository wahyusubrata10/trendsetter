# Changelog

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
