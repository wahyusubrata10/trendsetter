# Metodologi

Berlaku sejak Phase 2 (2026-12-06). Kode: `pipeline/`. Semua aturan deterministik & bisa diaudit, tanpa AI berbayar.

## 0. Alur tiap 30 menit
1. Ambil 87 feed RSS (Antara, Tribun, detik regional + 5 nasional) dan 40 query Google News per kab/kota (bergiliran; 514 kab/kota habis ±6,5 jam).
2. Buang item > 3 hari & duplikat (kunci = judul ternormalisasi, lintas media).
3. Deteksi lokasi → kalau tidak ketemu, item **dibuang** (tidak ditebak).
4. Kategori, simpan ke histori (`branch data`, 15 hari).
5. Proses ulang seluruh histori dengan aturan terbaru → topik + skor → JSON publik.

## 1. Deteksi lokasi (`pipeline/gazetteer.mjs`)
Kamus: Kepmendagri 2025 (38 prov, 514 kab/kota, 7.285 kec, 83.762 desa/kel) + singkatan (Jabar, Jaksel, KBB, Sidrap…).

Urutan:
1. **Kab/kota & provinsi** di teks (harus diawali huruf kapital). Penanda mempersempit: "Kabupaten/Kab./Bupati/Pemkab" → kabupaten, "Kota/Wali Kota/Pemkot" → kota. Nama yang sama dengan provinsi (Jambi, Gorontalo) tanpa penanda → provinsi.
2. **Nama ganda** (Bandung, Malang, Bogor… ada Kota & Kabupaten): dicari kecamatannya di teks; kalau tidak ada → kota (lebih sering diberitakan), keyakinan rendah.
3. **Nama rawan** (Kudus, Batu, Bone, Puncak, Malaka…) hanya diterima dengan penanda, atau dari feed provinsinya sendiri. ("Roh Kudus" ≠ Kabupaten Kudus.)
4. **Kecamatan**: "Kecamatan X / Kec. X" (dipersempit ke kab/kota yang disebut, atau provinsi feed; diterima juga kalau unik nasional); "Desa/Kelurahan/Nagari/Gampong X" → kecamatan induknya; nama kecamatan tanpa penanda hanya di dalam kab/kota yang disebut.
5. Feed regional tanpa kab/kota disebut: nama kecamatan yang **unik di provinsi feed** diterima (keyakinan 0,65).
6. Nama kecamatan generik/hari raya (Kota Baru, Tengah, Natal, Sabtu…) tidak dipakai tanpa kata "Kecamatan".
7. Query Google News per kab/kota: kalau teks tidak menyebut lokasi, pakai kab/kota query (keyakinan 0,55).

Hasil: maks. 3 lokasi per berita, paling spesifik dulu (kecamatan > kab/kota > provinsi).
Uji: `tests/gazetteer.test.mjs` (contoh berita nyata).

Run pertama (2026-12-06): 74% berita berhasil dipetakan; dari yang terpetakan ±14% sampai kecamatan, ±63% kab/kota, ±19% provinsi.

## 2. Kategori (`pipeline/categorize.mjs`)
Frasa kunci per kategori dicocokkan ke n-gram (1–3 kata). Judul bobot 2, ringkasan bobot 1; frasa multi-kata 1,5; kata umum ("harga", "kopi") 0,5. Ambang 1,5; maksimal 2 kategori; selain itu → Umum.
Kategori: Politik & Pemerintahan · Kriminal & Hukum · Bencana & Cuaca · Ekonomi & Harga · Barang Dicari · Kuliner · Event & Hiburan · Lalu Lintas & Infrastruktur · Kesehatan · Pendidikan · Olahraga · Viral & Sosial · Umum.

## 3. Topik (`pipeline/hype.mjs`)
Berita 48 jam, dikelompokkan per kab/kota. Dua judul satu topik kalau berbagi ≥ 2 kata penting dan Jaccard ≥ 0,3 (union-find). Label = judul paling sentral. Kategori = mayoritas.
Panas topik = (berita 24 jam + 0,3 × berita 24–48 jam) × min(1, media/2) × (0,5 + 0,5 × e^(−umur/18 jam)).

## 4. Skor hype wilayah
Per wilayah (kec, kab/kota, prov — tiap berita dihitung sekali per level) dan per kategori:

```
amati  = berita 24 jam terakhir
harap  = rata-rata harian dalam ≤ 14 hari sebelumnya (hanya hari ketika pengumpulan sudah berjalan)
z      = (amati − max(harap, 0,5)) / √(max(harap, 0,5) + 1)
skor   = z × min(1, media / 3)
```

## 5. Warna peta
Peringkat **relatif antar-wilayah yang sedang tampil** (provinsi vs provinsi, kab vs kab di provinsi itu, kec vs kec di kab itu), dibagi 5 kelas (sepi → paling rame). Wilayah tanpa berita = tidak berwarna.
Selama data pembanding < 7 hari (fase kalibrasi), skor praktis setara "paling banyak diberitakan"; aplikasi menampilkan catatan ini.

## 5b. Ringkasan topik (ekstraktif)
Kandidat = ringkasan RSS tiap berita di topik, kop media dibuang ("TRIBUNJABAR.ID, BANDUNG -", "Jakarta (ANTARA) -").
Dipilih lead berita wakil bila ≥ 80 karakter dan tidak diawali kutipan; kalau tidak, lead lain yang memenuhi, atau yang terpanjang.
Dipotong maksimal 2 kalimat / 300 karakter; batas kalimat = tanda baca + spasi + huruf kapital (jam "16.30" aman). Sumber kutipan ditampilkan.

## 5c. Google Trends
"Sedang tren" per provinsi, digabung dengan histori 3 hari (kueri sama → traffic maksimum, waktu pertama tercatat).
Kategori = aturan kategori berita atas kueri + judul berita terkait. Label **belanja** bila kueri memuat kata barang/belanja
(harga, beli, promo, hp, motor, emas, tiket, gas, beras, …) atau berita terkaitnya membahas harga/jual-beli.

## 5d. Harga pangan
Harga rata-rata provinsi (Bapanas; dari CI memakai PIHPS BI karena Bapanas memblokir server luar negeri), perubahan vs kemarin dan vs ±7 hari lalu (bila histori ada).
**Naik tajam** = naik ≥ 3% dari kemarin atau ≥ 8% dalam 7 hari.

## 6. Batas yang disadari
- Wilayah yang sedang giliran Google News mendapat lebih banyak berita sesaat; dalam 24 jam semua kab/kota kebagian 3–4 kali dan baseline 14 hari menormalkan sisanya.
- Berita jarang menyebut kecamatan → banyak kecamatan "belum ada sinyal". Itu jujur, bukan bug.
- Deteksi berbasis aturan bisa keliru (nama orang = nama tempat, dsb.). Setiap topik menampilkan link sumber.

## 8. Ikuti, notifikasi & privasi
- Daftar Ikuti, kata kunci, dan catatan disimpan di HP (localStorage). Sinkron ke GitHub opsional dengan token fine-grained milik Wahyu (hanya **Issues: read & write** di repo ini), disimpan di HP saja.
- Pengaturan + langganan push → amplop **RSA-OAEP-256 + AES-GCM** (kunci publik di `src/keys.ts`) → body issue berlabel `ts-sync`. Hanya Action (secret `SYNC_PRIVATE_KEY`) yang bisa membuka; hanya issue milik OWNER yang dibaca; isi divalidasi ketat.
- Notifikasi (pipeline/notify.mjs): wilayah → topik di dalam wilayah itu dengan ≥3 berita 24 jam dari ≥2 media; kata kunci (kata utuh) → judul topik ≥2 berita atau pencarian Google ≤12 jam. Satu notifikasi per wilayah/keyword per run, maks. 3 per run, batas harian, jam tenang WIB. Yang sudah dikirim diingat 3 hari (state terenkripsi di branch data).
- Catatan Lapangan → **AES-GCM dengan kunci dari kata sandi** (PBKDF2-SHA256, 210.000 iterasi, salt acak per catatan) → komentar di issue `ts-notes`. Kata sandi tidak pernah dikirim; lupa kata sandi = catatan tidak bisa dibuka.
- Push: Web Push standar (VAPID). iPhone butuh iOS 16.4+ dan aplikasi di-install ke Layar Utama.

## 8b. Jadwal update
Cron GitHub Actions (`7,37 * * * *`) tidak terpicu di repo ini (banyak laporan serupa sepanjang 2026). Update dipicu dari aplikasi: data > 35 menit + token punya izin Actions → `POST /actions/workflows/update.yml/dispatches`. Tidak memicu jika ada run `queued`/`in_progress` atau pemicuan terakhir < 25 menit. Aplikasi memeriksa `meta.json` tiap 30 detik (maks. 8 menit) lalu memuat ulang data.

## 9. Mode UMKM
Untuk satu kata produk: skor provinsi = berita kategori kebutuhan (Barang Dicari/Ekonomi/Kuliner) × 3 + berita lain + pencarian Google yang cocok × 2 + log10(traffic). Ditampilkan sebagai **sinyal**, bukan rekomendasi bisnis.

## 7. Netralitas
Tidak ada ringkasan opini. Label topik = judul berita asli; selalu ada link ke sumber.
