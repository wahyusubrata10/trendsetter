# Sumber Data

## Aktif (Phase 1)

| Data | Sumber | Lisensi | Catatan |
|---|---|---|---|
| Kode & nama wilayah (prov/kab/kec/desa) | [cahyadsn/wilayah](https://github.com/cahyadsn/wilayah) @ `c2eff08` | MIT | Kepmendagri 300.2.2-2430/2025. 38 prov, 514 kab/kota, 7.285 kec, 83.762 desa/kel |
| Penduduk prov & kab/kota | cahyadsn/wilayah `wilayah_penduduk.sql` | MIT | Untuk normalisasi skor hype (Phase 2) |
| Batas wilayah (poligon) | [cahyadsn/wilayah_boundaries](https://github.com/cahyadsn/wilayah_boundaries) @ `2c0d8c7` | MIT | Sudah disederhanakan di sumber; kecamatan kota kecil ±8 titik (bentuk kasar) |
| Peta dasar | [OpenFreeMap](https://openfreemap.org) | Data © OpenStreetMap contributors (ODbL) | Gratis, tanpa API key; fallback ke latar polos |

Commit sumber di-pin di `scripts/fetch-wilayah.mjs`. Cara regenerasi:

```
npm run data:fetch   # unduh ±26 MB ke data-raw/ (tidak di-commit)
npm run data:build   # → public/data/geo/*, public/data/wilayah.json, data/gazetteer.json
```

Output:
- `public/data/geo/prov.json` — 38 provinsi (diringkas 6%), ±110 KB
- `public/data/geo/kab/{prov}.json` — kab/kota per provinsi (utuh), maks ±312 KB
- `public/data/geo/kec/{prov}.json` — kecamatan per provinsi (utuh), maks ±402 KB
- `public/data/wilayah.json` — indeks prov/kab/kec + centroid + penduduk, ±365 KB
- `data/gazetteer.json` — semua nama wilayah termasuk desa, untuk deteksi lokasi (Phase 2)

## Rencana (perlu diverifikasi saat fase berjalan)

| Data | Sumber | Fase | Risiko |
|---|---|---|---|
| Berita daerah | RSS portal regional (jaringan Tribun per kota, Detik regional, Kompas regional, portal pemda) | 2 | RSS bisa berubah/hilang → daftar feed dicek otomatis tiap run |
| Tren pencarian | Google Trends Trending RSS (`geo=ID`) | 3 | Tidak resmi untuk tingkat provinsi; bisa kena rate limit dari IP Actions |
| Berita per topik | Google News RSS (query per provinsi/kota) | 3 | Rate limit |
| Harga pangan per kota | Panel harga pangan (PIHPS BI / Bapanas) | 3 | Format situs bisa berubah |
| Ringkasan AI | GitHub Models (kuota gratis) | 3 | Kuota harian terbatas → hanya topik teratas |

## Batas yang disadari
- Batas kecamatan kota kecil kasar karena sumbernya. Upgrade bila tersedia data resolusi tinggi dengan lisensi terbuka.
- Media sosial (X, FB, IG, TikTok) tidak dipakai: API tertutup/berbayar, scraping melanggar ToS.
