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

## Aktif (Phase 2) — berita

| Sumber | Jumlah | Pola URL | Item/feed |
|---|---|---|---|
| Antara regional | 31 | `https://{daerah}.antaranews.com/rss/terkini.xml` | 20 |
| Tribun Network regional | 42 | `https://{daerah}.tribunnews.com/rss` | 20 |
| detik regional | 9 | `https://www.detik.com/{daerah}/rss` | 100 |
| Nasional (Antara, Tribunnews, CNN Indonesia, iNews, Okezone) | 5 | — | 20–100 |
| Google News per kab/kota | 40 query/run, bergiliran | `news.google.com/rss/search?q="Kabupaten X" when:1d` | ≤100 |

Daftar lengkap & wilayah liputan: `pipeline/feeds.mjs`. Kesehatan tiap feed dicatat di branch `data` (`health.json`) dan ringkasannya di `hype/meta.json`.
Tidak punya RSS publik (dicek 2026-12-06): Kompas regional, Suara, Liputan6, Kumparan, Pikiran Rakyat, Radar Jawapos.
User-Agent generik `TrendsetterBot`; hanya judul, ringkasan pendek, dan link yang disimpan.

Histori: branch `data` (satu commit yang ditimpa tiap run, 15 hari terakhir).
Output publik: `/data/hype/meta.json`, `/data/hype/nasional.json`, `/data/hype/p/{prov}.json`.

## Aktif (Phase 3) — pencarian & harga

| Data | Sumber | Frekuensi | Catatan |
|---|---|---|---|
| Pencarian yang sedang tren | Google Trends RSS `trends.google.com/trending/rss?geo=ID` dan `geo=ID-JB` dst. | tiap run (30 menit) | 34 provinsi lama. Papua Selatan/Tengah/Pegunungan ikut `ID-PA`, Papua Barat Daya ikut `ID-PB`. Disimpan 3 hari. |
| Harga pangan konsumen per provinsi | Panel Harga Badan Pangan Nasional (`api-panelhargav2.badanpangan.go.id/api/front/harga-pangan-informasi`) | maks. tiap 6 jam | 27 komoditas, harga hari ini & kemarin. Data kab/kota sering kosong → dipakai level provinsi. Histori 35 hari untuk perubahan 7 hari. |

| Harga pangan pasar tradisional (cadangan) | PIHPS Bank Indonesia (`bi.go.id/hargapangan/WebSite/Home/GetGridData1`) | maks. tiap 6 jam | 10 komoditas, semua provinsi dalam 1 request per komoditas; data tertinggal 1–2 hari. |

**Catatan:** API Bapanas tidak bisa dijangkau dari server GitHub Actions (connect timeout — kemungkinan blokir IP luar negeri), padahal dari Indonesia jalan. Pipeline mencoba Bapanas dulu; kalau gagal, ditandai diblokir 24 jam dan otomatis pakai PIHPS BI. Sumber yang dipakai tertulis di `harga.json` (`source`) dan ditampilkan di aplikasi.

Output publik: `/data/hype/trends.json`, `/data/hype/harga.json`.

## Ringkasan "kenapa rame"
- **GitHub Models sudah dihentikan GitHub per 30 Juli 2026** (playground, katalog, dan API inferensi tidak tersedia), jadi rencana AI gratis via GitHub batal.
- Pengganti (Rp0, tanpa akun tambahan): ringkasan **ekstraktif** = 1–2 kalimat lead dari berita paling representatif di topik, kop media dibuang, sumber disebut. Tidak mengarang, netral.
- Opsi ke depan: ringkasan AI dengan API key gratis milik sendiri (mis. Gemini free tier) sebagai secret repo — butuh Wahyu membuat key sendiri.

## Batas yang disadari
- Batas kecamatan kota kecil kasar karena sumbernya. Upgrade bila tersedia data resolusi tinggi dengan lisensi terbuka.
- Media sosial (X, FB, IG, TikTok) tidak dipakai: API tertutup/berbayar, scraping melanggar ToS.
