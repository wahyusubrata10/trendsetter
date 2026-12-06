// Utilitas teks: bersihkan HTML, normalisasi, token.

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”' };

export function decodeEntities(s) {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
}

export function stripHtml(s) {
  if (!s) return '';
  let t = String(s);
  // Entitas dulu (deskripsi Google News berisi HTML yang di-escape), lalu tag.
  if (/&lt;/.test(t)) t = decodeEntities(t);
  t = t.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ');
  return decodeEntities(t).replace(/\s+/g, ' ').trim();
}

/** Huruf kecil, tanpa diakritik, hanya alfanumerik + spasi. */
export function norm(s) {
  return String(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’'`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const STOPWORDS = new Set(
  (
    'yang di ke dari dan atau untuk dengan pada dalam ini itu ada akan jadi sudah telah masih juga tak tidak bukan ' +
    'karena saat usai jelang hingga sampai sejak oleh bagi soal tentang antara para sang si kian makin lebih paling ' +
    'jadi buat kata begini begitu ini inilah itulah apa siapa kenapa mengapa bagaimana kapan dimana mana berapa ' +
    'pun lah kah nya sebut sebutkan ungkap ungkapkan minta imbau beri berikan bikin buat jadi hari ini kemarin besok ' +
    'baru lagi kembali mulai tetap terus sebanyak sejumlah usai warga pemkab pemkot pemprov kabupaten kota kecamatan ' +
    'desa kelurahan provinsi kab kec kel news breaking berita video foto update terkini terbaru simak cek daftar viral ' +
    'tahun bulan pekan minggu jam wib 2025 2026 2027 rp ribu juta miliar triliun persen orang dua tiga satu empat lima'
  ).split(/\s+/),
);

export function tokens(s) {
  return norm(s)
    .split(' ')
    .filter((w) => w.length > 2 && !STOPWORDS.has(w) && !/^\d+$/.test(w));
}

/** Hash pendek stabil (FNV-1a 32-bit, base36). */
export function hash(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}
