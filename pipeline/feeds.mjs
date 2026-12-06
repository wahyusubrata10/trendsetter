// Daftar feed RSS berita daerah. `provs` = provinsi liputan utama (dipakai untuk memutus nama ganda).
// Semua dicek 2026-12-06. Feed yang gagal dicatat di meta.json tiap run.

const antara = {
  aceh: ['11'], sumut: ['12'], sumbar: ['13'], riau: ['14'], jambi: ['15'], sumsel: ['16'], bengkulu: ['17'],
  lampung: ['18'], babel: ['19'], kepri: ['21'], megapolitan: ['31', '32', '36'], jabar: ['32'], jateng: ['33'],
  jogja: ['34'], jatim: ['35'], banten: ['36'], bali: ['51'], mataram: ['52'], kupang: ['53'], kalbar: ['61'],
  kalteng: ['62'], kalsel: ['63'], kaltim: ['64'], kaltara: ['65'], manado: ['71'], gorontalo: ['75'],
  sulteng: ['72'], makassar: ['73'], sultra: ['74'], ambon: ['81'], papua: ['91', '93', '94', '95'],
};

const tribun = {
  aceh: ['11'], medan: ['12'], padang: ['13'], pekanbaru: ['14'], jambi: ['15'], palembang: ['16'], sumsel: ['16'],
  bengkulu: ['17'], lampung: ['18'], bangka: ['19'], batam: ['21'], wartakota: ['31', '32', '36'], jakarta: ['31'],
  jabar: ['32'], bogor: ['32'], cirebon: ['32'], jateng: ['33'], solo: ['33'], pantura: ['33'], jogja: ['34'],
  jatim: ['35'], surabaya: ['35'], madura: ['35'], banten: ['36'], bali: ['51'], lombok: ['52'], kupang: ['53'],
  pontianak: ['61'], kalteng: ['62'], banjarmasin: ['63'], kaltim: ['64'], kaltara: ['65'], manado: ['71'],
  gorontalo: ['75'], palu: ['72'], makassar: ['73'], sultra: ['74'], sulbar: ['76'], ambon: ['81'], ternate: ['82'],
  papua: ['91', '93', '94', '95'], sorong: ['92', '96'],
};

const detik = {
  jabar: ['32'], jateng: ['33'], jatim: ['35'], sumut: ['12'], sulsel: ['73', '76', '74'], bali: ['51', '52', '53'],
  sumbagsel: ['16', '15', '17', '18', '19'], kalimantan: ['61', '62', '63', '64', '65'], jogja: ['34'],
};

export const FEEDS = [
  ...Object.entries(antara).map(([s, provs]) => ({ id: `antara-${s}`, src: `Antara ${s}`, url: `https://${s}.antaranews.com/rss/terkini.xml`, provs })),
  ...Object.entries(tribun).map(([s, provs]) => ({ id: `tribun-${s}`, src: `Tribun ${s}`, url: `https://${s}.tribunnews.com/rss`, provs })),
  ...Object.entries(detik).map(([s, provs]) => ({ id: `detik-${s}`, src: `detik ${s}`, url: `https://www.detik.com/${s}/rss`, provs })),
  // Nasional: lokasi tetap dideteksi dari teks, tanpa prior provinsi.
  { id: 'antara', src: 'Antara', url: 'https://www.antaranews.com/rss/terkini.xml', provs: [] },
  { id: 'tribunnews', src: 'Tribunnews', url: 'https://www.tribunnews.com/rss', provs: [] },
  { id: 'cnn-nasional', src: 'CNN Indonesia', url: 'https://www.cnnindonesia.com/nasional/rss', provs: [] },
  { id: 'inews', src: 'iNews', url: 'https://www.inews.id/feed', provs: [] },
  { id: 'okezone', src: 'Okezone', url: 'https://www.okezone.com/rss', provs: [] },
];

/** Google News per kab/kota, diputar bergiliran supaya tidak kena rate limit. */
export function googleNewsFeed(kab) {
  // kab = { kode, nama } dengan nama resmi ("Kabupaten Garut", "Kota Bandung", "Kota Administrasi Jakarta Barat")
  const q = `"${kab.nama.replace(/^Kota Administrasi\s+/, '').replace(/^Kabupaten Administrasi\s+/, '')}" when:1d`;
  return {
    id: `gn-${kab.kode}`,
    src: 'Google News',
    url: `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=id&gl=ID&ceid=ID:id`,
    provs: [kab.kode.split('.')[0]],
    kab: kab.kode,
    gn: true,
  };
}
