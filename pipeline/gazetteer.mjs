// Deteksi lokasi di teks berita → kode wilayah Kepmendagri (prov / kab-kota / kecamatan).
// Prinsip: lebih baik tidak memasang lokasi daripada salah pasang.
import { norm, escapeRe } from './text.mjs';

const PROV_ALIASES = {
  11: ['Aceh', 'NAD'],
  12: ['Sumatera Utara', 'Sumut'],
  13: ['Sumatera Barat', 'Sumbar'],
  14: ['Riau'],
  15: ['Jambi'],
  16: ['Sumatera Selatan', 'Sumsel'],
  17: ['Bengkulu'],
  18: ['Lampung'],
  19: ['Kepulauan Bangka Belitung', 'Bangka Belitung', 'Babel'],
  21: ['Kepulauan Riau', 'Kepri'],
  31: ['DKI Jakarta', 'Jakarta', 'DKI'],
  32: ['Jawa Barat', 'Jabar'],
  33: ['Jawa Tengah', 'Jateng'],
  34: ['DI Yogyakarta', 'Daerah Istimewa Yogyakarta', 'DIY', 'Yogyakarta', 'Jogja', 'Yogya'],
  35: ['Jawa Timur', 'Jatim'],
  36: ['Banten'],
  51: ['Bali'],
  52: ['Nusa Tenggara Barat', 'NTB'],
  53: ['Nusa Tenggara Timur', 'NTT'],
  61: ['Kalimantan Barat', 'Kalbar'],
  62: ['Kalimantan Tengah', 'Kalteng'],
  63: ['Kalimantan Selatan', 'Kalsel'],
  64: ['Kalimantan Timur', 'Kaltim'],
  65: ['Kalimantan Utara', 'Kaltara'],
  71: ['Sulawesi Utara', 'Sulut'],
  72: ['Sulawesi Tengah', 'Sulteng'],
  73: ['Sulawesi Selatan', 'Sulsel'],
  74: ['Sulawesi Tenggara', 'Sultra'],
  75: ['Gorontalo'],
  76: ['Sulawesi Barat', 'Sulbar'],
  81: ['Maluku'],
  82: ['Maluku Utara', 'Malut'],
  91: ['Papua'],
  92: ['Papua Barat'],
  93: ['Papua Selatan'],
  94: ['Papua Tengah'],
  95: ['Papua Pegunungan'],
  96: ['Papua Barat Daya'],
};

// Singkatan kota/kabupaten yang umum di berita.
const KAB_ALIASES = {
  'Jakarta Pusat': ['Jakpus'],
  'Jakarta Utara': ['Jakut'],
  'Jakarta Barat': ['Jakbar'],
  'Jakarta Selatan': ['Jaksel'],
  'Jakarta Timur': ['Jaktim'],
  'Kepulauan Seribu': ['Kepulauan Seribu'],
  'Bandung Barat': ['KBB'],
  'Toba': ['Tobasa'],
  'Pangkajene Dan Kepulauan': ['Pangkep'],
  'Sidenreng Rappang': ['Sidrap'],
  'Kepulauan Selayar': ['Selayar'],
  'Tana Toraja': ['Tator'],
};

// Nama kab/kota yang juga kata umum / nama lain → hanya diterima kalau ada "Kabupaten/Kota" di depannya.
const KAB_NEED_CUE = new Set(['Batu', 'Banjar', 'Kudus', 'Pati', 'Puncak', 'Malaka', 'Agam', 'Bone', 'Karo', 'Kota', 'Paser', 'Lingga', 'Buru', 'Aru', 'Sula', 'Muna', 'Sigi', 'Alor', 'Ende', 'Belu', 'Kaur', 'Asahan', 'Seram', 'Barru', 'Lebak', 'Kendal']);

// Kecamatan bernama generik tidak dipakai tanpa kata "Kecamatan".
const GENERIC = new Set(
  ('kota baru lama barat timur utara selatan tengah pusat raya ilir ulu hulu hilir seberang pasar kampung pulau gunung sungai bukit tanjung muara air batu lima puluh dua tiga empat satu besar kecil jaya indah makmur sari mulya mulia ' +
    'sumber karang jati cempaka melati mawar kenanga anggrek merdeka pancasila harapan damai sejahtera maju permai asri mandiri bahagia sentosa sakti agung wetan kulon lor kidul rawa danau laut pantai teluk ' +
    // nama kecamatan yang juga hari raya / kata umum di judul berita
    'natal paskah lebaran idul fitri imlek nyepi waisak sabtu minggu senin selasa rabu kamis jumat panti')
    .split(' '),
);

const CUE_KAB = /^(kabupaten|kab|bupati|pemkab)$/i;
const KAB_NEED_CUE_N = new Set([...KAB_NEED_CUE].map(norm));
const NAME_TAIL = "(?:\\s+(?:[A-Z][A-Za-z'’\\-]*|[IVX]+|\\d+)){0,3}";
const CAP = "[A-Z][A-Za-z'’\\-]*";

const isKota = (kode) => Number(kode.split('.')[1]) >= 71;
const provOf = (kode) => kode.split('.')[0];
const kabOf = (kode) => kode.split('.').slice(0, 2).join('.');

/** Nama resmi bisa berisi "A/B" atau "A (B)" → beberapa alias. */
function variants(nama) {
  const out = new Set();
  const base = nama.replace(/^(Kabupaten\s+)?Administrasi\s+/i, '').trim();
  for (const part of base.split('/')) {
    const m = part.match(/^(.*?)\s*\((.*)\)\s*$/);
    if (m) {
      out.add(m[1].trim());
      out.add(m[2].trim());
    } else out.add(part.trim());
  }
  return [...out].filter((x) => x.length >= 3);
}

export class Gazetteer {
  /** @param {{data: [string,string,number][]}} gaz  data/gazetteer.json */
  constructor(gaz) {
    this.names = new Map(); // kode → nama
    this.prov = new Map(); // norm alias → kode prov
    this.kab = new Map(); // norm nama → [kode]
    this.kec = new Map(); // norm nama → [kode]
    this.desa = new Map(); // norm nama → [kode kec induk]
    this.kecByKab = new Map(); // kode kab → [[norm, kode]]
    this.kabNames = new Set();

    for (const [kode, nama, lvl] of gaz.data) {
      this.names.set(kode, nama);
      if (lvl === 2) {
        for (const v of [...variants(nama), ...(KAB_ALIASES[nama] ?? [])]) {
          const k = norm(v);
          this.kabNames.add(k);
          if (!this.kab.has(k)) this.kab.set(k, []);
          if (!this.kab.get(k).includes(kode)) this.kab.get(k).push(kode);
        }
      }
    }
    for (const [p, aliases] of Object.entries(PROV_ALIASES)) {
      for (const a of aliases) this.prov.set(norm(a), String(p));
    }
    for (const [kode, nama, lvl] of gaz.data) {
      if (lvl === 3) {
        for (const v of variants(nama)) {
          const k = norm(v);
          if (!this.kec.has(k)) this.kec.set(k, []);
          this.kec.get(k).push(kode);
          const kb = kabOf(kode);
          if (!this.kecByKab.has(kb)) this.kecByKab.set(kb, []);
          this.kecByKab.get(kb).push([k, kode, v]);
        }
      } else if (lvl === 4) {
        const k = norm(nama);
        if (k.length < 3) continue;
        if (!this.desa.has(k)) this.desa.set(k, []);
        this.desa.get(k).push(kode.split('.').slice(0, 3).join('.'));
      }
    }

    // Satu regex besar untuk nama kab/kota + provinsi (terpanjang dulu).
    const all = new Set();
    for (const [, nama, lvl] of gaz.data) if (lvl === 2) for (const v of variants(nama)) all.add(v);
    for (const al of Object.values(KAB_ALIASES)) for (const a of al) all.add(a);
    for (const al of Object.values(PROV_ALIASES)) for (const a of al) all.add(a);
    const alts = [...all].sort((a, b) => b.length - a.length).map((n) => n.split(/\s+/).map(escapeRe).join('\\s+'));
    this.reKab = new RegExp(
      `(?:\\b(Kabupaten|Kab\\.?|Bupati|Pemkab|Kota(?:madya)?(?:\\s+Administrasi|\\s+Adm\\.?)?|Walikota|Pemkot)\\s+)?\\b(${alts.join('|')})\\b`,
      'gi',
    );
    this.reKec = new RegExp(`\\b(?:Kecamatan|Kec\\.)\\s*(${CAP}${NAME_TAIL})`, 'g');
    this.reDesa = new RegExp(`\\b(?:Desa|Kelurahan|Kel\\.|Nagari|Gampong)\\s+(${CAP}${NAME_TAIL})`, 'g');
    this.kecRe = new Map(); // cache regex kecamatan per kab
  }

  /** Cari kandidat terpanjang dari frasa kapital yang diawali kata kunci (Kecamatan X Y Z → "X Y Z", "X Y", "X"). */
  static prefixes(phrase) {
    const w = phrase.trim().split(/\s+/);
    const out = [];
    for (let n = w.length; n >= 1; n--) out.push(norm(w.slice(0, n).join(' ')));
    return out;
  }

  /** Regex nama kecamatan (tanpa kata kunci) dalam satu kab/kota ("32.73") atau satu provinsi ("32"). */
  kecRegexFor(scope) {
    if (!this.kecRe.has(scope)) {
      let raw;
      if (scope.includes('.')) raw = this.kecByKab.get(scope) ?? [];
      else {
        raw = [];
        for (const [kab, list] of this.kecByKab) if (provOf(kab) === scope) raw.push(...list);
        // Nama yang dobel di provinsi yang sama tidak bisa dipastikan → buang.
        const count = new Map();
        for (const [k] of raw) count.set(k, (count.get(k) ?? 0) + 1);
        raw = raw.filter(([k]) => count.get(k) === 1);
      }
      const list = raw.filter(
        ([k]) => !k.split(' ').every((w) => GENERIC.has(w)) && !this.kabNames.has(k) && !this.prov.has(k) && k.length >= 4,
      );
      const re = list.length
        ? new RegExp(`\\b(${list.map(([, , v]) => v.split(/\s+/).map(escapeRe).join('\\s+')).sort((a, b) => b.length - a.length).join('|')})\\b`, 'gi')
        : null;
      this.kecRe.set(scope, { re, map: new Map(list.map(([k, kode]) => [k, kode])) });
    }
    return this.kecRe.get(scope);
  }

  /**
   * @param {string} text  judul + ringkasan (huruf besar/kecil asli)
   * @param {{provs?: string[], kab?: string}} prior  wilayah asal feed / query
   * @returns {{loc: string[], conf: number, via: string} | null}
   */
  locate(text, prior = {}) {
    const priorProvs = new Set(prior.provs ?? []);
    const provHits = new Set();
    const kabHits = new Map(); // kode → skor
    const ambiguous = []; // kandidat kab ganda tanpa penanda

    // 1) Kab/kota & provinsi
    for (const m of text.matchAll(this.reKab)) {
      const [whole, cue, raw] = m;
      const start = cue ? m.index + whole.indexOf(raw) : m.index;
      if (!/[A-Z]/.test(text[start])) continue; // harus kapital (nama diri)
      const k = norm(raw);
      const cueKab = cue && CUE_KAB.test(cue.replace(/\.$/, ''));
      const cueKota = cue && !cueKab;
      if (!cue && this.prov.has(k)) {
        provHits.add(this.prov.get(k));
        continue;
      }
      let codes = this.kab.get(k);
      if (!codes) {
        if (this.prov.has(k)) provHits.add(this.prov.get(k));
        continue;
      }
      // Nama rawan (Kudus, Batu, Bone…) tanpa "Kabupaten/Kota" hanya diterima dari feed provinsinya sendiri.
      if (!cue && KAB_NEED_CUE_N.has(k) && !codes.some((c) => priorProvs.has(provOf(c)))) continue;
      if (cueKab) codes = codes.filter((c) => !isKota(c));
      if (cueKota) codes = codes.filter((c) => isKota(c));
      if (!codes.length) continue;
      if (codes.length === 1) kabHits.set(codes[0], (kabHits.get(codes[0]) ?? 0) + (cue ? 3 : 2));
      else ambiguous.push(codes);
    }

    // Kab ganda (mis. "Bandung" = Kota & Kabupaten): pakai provinsi yang disebut / asal feed / kab lain.
    for (const codes of ambiguous) {
      let c = codes;
      const narrowed = c.filter((x) => provHits.has(provOf(x)) || priorProvs.has(provOf(x)));
      if (narrowed.length) c = narrowed;
      if (c.length > 1 && [...kabHits.keys()].some((k) => c.includes(k))) continue; // sudah ada yang eksplisit
      if (c.length > 1 && new Set(c.map(provOf)).size === 1) {
        // Kota vs Kabupaten di provinsi yang sama → dicoba lewat kecamatan; kalau tidak, kota (lebih sering diberitakan).
        const viaKec = c.find((kab) => {
          const { re } = this.kecRegexFor(kab);
          return re && hasCapitalMatch(text, re);
        });
        const pick = viaKec ?? c.find(isKota) ?? c[0];
        kabHits.set(pick, (kabHits.get(pick) ?? 0) + (viaKec ? 2 : 1));
      } else if (c.length === 1) kabHits.set(c[0], (kabHits.get(c[0]) ?? 0) + 1);
    }

    // 2) Kecamatan eksplisit ("Kecamatan X" / "Kec. X")
    const kecHits = new Map();
    const ctxKabs = new Set(kabHits.keys());
    const inScope = (kode) =>
      ctxKabs.size ? ctxKabs.has(kabOf(kode)) : priorProvs.size ? priorProvs.has(provOf(kode)) : provHits.size ? provHits.has(provOf(kode)) : true;
    for (const m of text.matchAll(this.reKec)) {
      for (const p of Gazetteer.prefixes(m[1])) {
        const codes = this.kec.get(p);
        if (!codes) continue;
        let c = codes.filter(inScope);
        if (!c.length && codes.length === 1 && !ctxKabs.size) c = codes; // unik nasional
        if (c.length === 1) kecHits.set(c[0], 3);
        break;
      }
    }
    // 3) Desa/Kelurahan eksplisit → kecamatan induk
    for (const m of text.matchAll(this.reDesa)) {
      for (const p of Gazetteer.prefixes(m[1])) {
        const kecs = this.desa.get(p);
        if (!kecs) continue;
        const c = [...new Set(kecs.filter(inScope))];
        if (c.length === 1 && (ctxKabs.size || priorProvs.size)) kecHits.set(c[0], Math.max(kecHits.get(c[0]) ?? 0, 2));
        break;
      }
    }
    // 4) Nama kecamatan tanpa kata kunci, hanya di dalam kab/kota yang disebut
    for (const kab of ctxKabs) {
      const { re, map } = this.kecRegexFor(kab);
      if (!re) continue;
      for (const m of text.matchAll(re)) {
        if (!/[A-Z]/.test(m[0][0])) continue;
        const kode = map.get(norm(m[1]));
        if (kode && !kecHits.has(kode)) kecHits.set(kode, 1);
      }
    }
    // 5) Tidak ada kab/kota disebut, tapi feed-nya regional (satu provinsi):
    //    nama kecamatan yang unik di provinsi itu diterima dengan keyakinan lebih rendah.
    let viaProvKec = false;
    if (!kecHits.size && !ctxKabs.size && priorProvs.size === 1) {
      const { re, map } = this.kecRegexFor([...priorProvs][0]);
      if (re) {
        for (const m of text.matchAll(re)) {
          if (!/[A-Z]/.test(m[0][0])) continue;
          const kode = map.get(norm(m[1]));
          if (kode) {
            kecHits.set(kode, 1);
            viaProvKec = true;
          }
        }
      }
    }

    if (kecHits.size) {
      const loc = [...kecHits.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k);
      const conf = Math.max(...kecHits.values()) >= 2 ? 0.9 : viaProvKec ? 0.65 : 0.75;
      return { loc, conf, via: viaProvKec ? 'kec-prov' : 'kec' };
    }
    if (kabHits.size) {
      const loc = [...kabHits.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k);
      return { loc, conf: Math.max(...kabHits.values()) >= 2 ? 0.85 : 0.6, via: 'kab' };
    }
    if (prior.kab) return { loc: [prior.kab], conf: 0.55, via: 'query' };
    if (provHits.size) return { loc: [...provHits].slice(0, 2), conf: 0.7, via: 'prov' };
    return null;
  }
}

function hasCapitalMatch(text, re) {
  for (const m of text.matchAll(re)) if (/[A-Z]/.test(m[0][0])) return true;
  return false;
}
