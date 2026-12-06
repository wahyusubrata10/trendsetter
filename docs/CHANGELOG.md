# Changelog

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
