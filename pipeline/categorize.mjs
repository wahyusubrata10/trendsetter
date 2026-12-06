// Klasifikasi kategori berbasis kata kunci/frasa (gratis, deterministik, bisa diaudit).
// Frasa dipisah koma. Dicocokkan ke n-gram (1–3 kata) teks yang sudah dinormalisasi.
import { norm } from './text.mjs';

export const CATEGORIES = {
  politik: {
    label: 'Politik & Pemerintahan',
    kw: 'aklamasi, musda, munas, ketua dpd, knpi, ormas, dprd provinsi, pilkada, pemilu, pilpres, pileg, dprd, dpr, mpr, bupati, wakil bupati, wali kota, walikota, gubernur, wagub, partai, caleg, kampanye, koalisi, oposisi, pemkab, pemkot, pemprov, kemendagri, menteri, presiden, wapres, istana, kebijakan, apbd, apbn, perda, perbup, perwali, kepala desa, kades, lurah, camat, musrenbang, pelantikan, dilantik, mutasi pejabat, asn, pns, pppk, honorer, reshuffle, makar, parlemen, legislatif, pemekaran, rapat paripurna, paripurna, fraksi, kpu, bawaslu, prabowo, jokowi',
  },
  kriminal: {
    label: 'Kriminal & Hukum',
    kw: 'aniaya, menganiaya, penyerangan, diserang, kekerasan, kdrt, tembak, ditembak, penembakan, brimob, propam, oknum, ricuh, kericuhan, dipatsus, asusila, pelecehan, pelecehan seksual, ditemukan tewas, kasus, penyidikan, tilang, polisi, polres, polresta, polrestabes, polsek, polda, polri, ditangkap, diamankan polisi, ditahan, tersangka, terdakwa, pembunuhan, dibunuh, curanmor, pencurian, mencuri, maling, begal, pembegalan, penipuan, tertipu, narkoba, sabu, ganja, ekstasi, pengeroyokan, dikeroyok, tawuran, geng motor, penganiayaan, dianiaya, cabul, pencabulan, pemerkosaan, rudapaksa, korupsi, koruptor, kejari, kejati, kejaksaan, kpk, pengadilan, vonis, divonis, sidang, hakim, jaksa, buron, dpo, rampok, perampokan, judi, judol, judi online, pungli, pemerasan, penculikan, diculik, pembacokan, dibacok, penusukan, ditusuk, residivis, lapas, rutan, penyelundupan, kerusuhan',
  },
  kuliner: {
    label: 'Kuliner',
    kw: 'kuliner, makanan, minuman, resep, warung makan, rumah makan, restoran, resto, kafe, cafe, kedai, kedai kopi, bakso, mie ayam, mi ayam, sate, soto, nasi goreng, nasi uduk, nasi padang, sambal, jajanan, takjil, camilan, cemilan, mencicipi, lezat, gurih, kuliner malam, hidangan, durian, seblak, rendang, martabak, pempek, gudeg, rawon, cilok, cireng, street food, festival kuliner, oleh oleh, kopi, bikin nagih, nagih',
  },
  ekonomi: {
    label: 'Ekonomi & Harga',
    kw: 'kemiskinan, angka kemiskinan, pertamina, harga, inflasi, deflasi, pasar tradisional, pedagang, sembako, beras, cabai, cabai rawit, bawang merah, bawang putih, minyak goreng, minyakita, harga telur, daging ayam, daging sapi, gula pasir, bbm, pertalite, pertamax, solar, elpiji, lpg, gas melon, umkm, investasi, investor, ekspor, impor, pajak, upah, umr, ump, umk, gaji, thr, bansos, bantuan sosial, blt, saham, harga emas, emas antam, rupiah, kredit, pinjol, pinjaman online, perbankan, lowongan kerja, loker, phk, pengangguran, pabrik, daya beli, omzet, pasar murah, operasi pasar, ekonomi',
  },
  bencana: {
    label: 'Bencana & Cuaca',
    kw: 'ambruk, roboh, tertimbun, ledakan, meledak, gedung roboh, hujan, prakiraan cuaca, berpotensi hujan, hujan ringan, hujan sedang, gelombang tinggi, banjir, banjir bandang, longsor, tanah longsor, gempa, gempa bumi, tsunami, erupsi, gunung api, letusan, awan panas, kebakaran, terbakar, karhutla, kebakaran hutan, angin kencang, puting beliung, cuaca, cuaca ekstrem, hujan deras, hujan lebat, bmkg, kekeringan, krisis air, abrasi, rob, banjir rob, pohon tumbang, tersambar petir, petir, evakuasi, pengungsi, mengungsi, bpbd, basarnas, tim sar, siaga bencana, tanggap darurat, hanyut, tenggelam, vulkanik, bencana',
  },
  event: {
    label: 'Event & Hiburan',
    kw: 'mtq, hari jadi, pesta rakyat, keraton, revitalisasi cagar budaya, cagar budaya, festival, konser, pameran, expo, bazar, lomba, karnaval, pawai, pentas, pertunjukan, wisata, wisatawan, liburan, libur panjang, libur natal, nataru, natal, tahun baru, malam tahun baru, car free day, fun run, kembang api, artis, film, bioskop, seni budaya, upacara adat, tradisi, ritual, destinasi, objek wisata, pariwisata, okupansi hotel, perayaan, pagelaran, event',
  },
  lalin: {
    label: 'Lalu Lintas & Infrastruktur',
    kw: 'parkir, juru parkir, jukir, sim keliling, samsat, spbu, kecelakaan, tabrakan, laka lantas, lalu lintas, macet, kemacetan, jalan rusak, jalan berlubang, perbaikan jalan, pengaspalan, jembatan, jalan tol, tarif tol, rekayasa lalu lintas, ganjil genap, contraflow, one way, terminal, stasiun, bandara, pelabuhan, kereta, kereta api, krl, lrt, mrt, angkot, angkutan umum, transjakarta, ojol, drainase, gorong gorong, listrik padam, pemadaman listrik, pln, pdam, air bersih, infrastruktur, trotoar, mudik, arus balik',
  },
  kesehatan: {
    label: 'Kesehatan',
    kw: 'rumah sakit, rsud, puskesmas, dokter, perawat, pasien, dbd, demam berdarah, covid, varian baru, virus, wabah, klb, diare, keracunan, keracunan makanan, stunting, gizi buruk, imunisasi, vaksin, vaksinasi, bpjs kesehatan, penyakit, tbc, hiv, malaria, campak, rabies, leptospirosis, ispa, kanker, jantung, diabetes, kesehatan',
  },
  pendidikan: {
    label: 'Pendidikan',
    kw: 'sekolah, siswa, siswi, pelajar, guru, murid, mahasiswa, kampus, universitas, perguruan tinggi, ppdb, spmb, ujian, beasiswa, pendidikan, madrasah, pesantren, ponpes, santri, paud, kurikulum, wisuda, rektor, dosen, sas, uas, soal ujian',
  },
  olahraga: {
    label: 'Olahraga',
    kw: 'vs, klasemen, fc, laliga, la liga, premier league, liga inggris, liga champions, serie a, bundesliga, k league, j league, a league, man city, man united, real madrid, barcelona, jadwal live, live streaming, sepak bola, sepakbola, liga 1, super league, persib, persebaya, arema, persija, psm, psis, pss, bali united, madura united, timnas, pertandingan, skor, gol, pemain, pelatih, turnamen, atlet, porprov, pon, bulu tangkis, badminton, voli, futsal, basket, marathon, maraton, half marathon, motogp, medali, stadion, prediksi skor, mma',
  },
  viral: {
    label: 'Viral & Sosial',
    kw: 'viral, heboh, geger, warganet, netizen, medsos, media sosial, tiktok, video amatir, unggahan, bullying, perundungan, dibully, demo, demonstrasi, unjuk rasa, protes, warga resah, keluhan, mengeluh, mengadu, kisah inspiratif, diserbu',
  },
  dicari: {
    label: 'Barang Dicari',
    kw: 'langka, kelangkaan, diburu, memburu, antre, antrean, antri, ludes, laris, laris manis, borong, memborong, stok habis, stok kosong, kehabisan, sold out, harga naik, naik tajam, melonjak, meroket, sulit didapat, inden, terlaris, paling dicari',
  },
};

export const CATEGORY_IDS = Object.keys(CATEGORIES);
const PHRASES = Object.fromEntries(
  Object.entries(CATEGORIES).map(([id, c]) => [id, new Set(c.kw.split(',').map((s) => norm(s)).filter(Boolean))]),
);
// Kata yang terlalu umum kalau sendirian → bobot kecil.
const WEAK = new Set(['kasus', 'oknum', 'hujan', 'parkir', 'harga', 'kopi', 'sate', 'pasar', 'ekonomi', 'kesehatan', 'pendidikan', 'tradisi', 'ritual', 'event', 'skor', 'gol', 'pemain', 'cuaca', 'petir', 'kereta', 'stasiun', 'terminal', 'film', 'artis', 'perayaan', 'virus', 'jantung', 'ujian', 'sidang', 'protes', 'keluhan']);

function grams(text) {
  const w = norm(text).split(' ').filter(Boolean);
  const out = [];
  for (let i = 0; i < w.length; i++) {
    out.push(w[i]);
    if (i + 1 < w.length) out.push(w[i] + ' ' + w[i + 1]);
    if (i + 2 < w.length) out.push(w[i] + ' ' + w[i + 1] + ' ' + w[i + 2]);
  }
  return out;
}

/** @returns {string[]} 1–2 kategori, paling kuat dulu; 'umum' kalau tidak ada yang cocok. */
export function categorize(title, desc = '') {
  const score = {};
  const add = (g, weight) => {
    for (const id of CATEGORY_IDS) {
      if (PHRASES[id].has(g)) score[id] = (score[id] ?? 0) + (WEAK.has(g) ? 0.5 : g.includes(' ') ? 1.5 : 1) * weight;
    }
  };
  for (const g of grams(title)) add(g, 2);
  for (const g of grams(desc)) add(g, 1);
  const ranked = Object.entries(score)
    .filter(([, s]) => s >= 1.5)
    .sort((a, b) => b[1] - a[1]);
  if (!ranked.length) return ['umum'];
  const top = ranked[0][1];
  return ranked.filter(([, s]) => s >= top * 0.5).slice(0, 2).map(([id]) => id);
}

export const CATEGORY_LABELS = { ...Object.fromEntries(Object.entries(CATEGORIES).map(([id, c]) => [id, c.label])), umum: 'Umum' };
