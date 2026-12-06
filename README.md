# Trendsetter

Radar apa yang lagi rame di Indonesia, sampai tingkat kecamatan. PWA pribadi, biaya Rp0 (GitHub Actions + Pages).

**Buka:** https://wahyusubrata10.github.io/trendsetter/

Di HP: buka link di atas → Android: tombol **Install** / menu ⋮ → *Instal aplikasi*. iPhone (Safari): **Bagikan** → *Tambah ke Layar Utama*.

## Pengembangan

```
npm install
npm run dev          # http://localhost:5173/trendsetter/
npm test
npm run build
```

Data wilayah sudah ada di repo. Untuk membangun ulang dari sumber: `npm run data:fetch && npm run data:build`.

Dokumen: [Blueprint](docs/BLUEPRINT.md) · [Metodologi](docs/METHODOLOGY.md) · [Sumber data](docs/DATA_SOURCES.md) · [Changelog](docs/CHANGELOG.md)

Batas wilayah: [cahyadsn/wilayah_boundaries](https://github.com/cahyadsn/wilayah_boundaries) (MIT). Peta dasar: [OpenFreeMap](https://openfreemap.org), © OpenStreetMap contributors.
