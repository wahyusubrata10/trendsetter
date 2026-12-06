const CATEGORIES = [
  'Politik & Pemerintahan',
  'Kriminal & Hukum',
  'Kuliner',
  'Ekonomi & Harga',
  'Bencana & Cuaca',
  'Event & Hiburan',
  'Lalu Lintas & Infrastruktur',
  'Kesehatan',
  'Pendidikan',
  'Olahraga',
  'Viral & Sosial',
];

const CONTENT = {
  trending: {
    title: 'Trending',
    phase: 'Phase 2',
    lead: 'Topik yang lagi rame, se-Indonesia sampai per kecamatan, dikelompokkan per kategori.',
    points: [
      'Sumber: RSS portal berita daerah, diperbarui tiap jam lewat GitHub Actions.',
      'Skor Hype = lonjakan sebutan 24 jam vs normal 14 hari di wilayah itu, dibobot jumlah media berbeda.',
      '“Kenapa rame?” — ringkasan singkat + link sumber, supaya bisa dicek sendiri.',
    ],
    chips: CATEGORIES,
  },
  dicari: {
    title: 'Lagi Dicari',
    phase: 'Phase 3',
    lead: 'Barang & kebutuhan yang lagi diburu warga di suatu daerah.',
    points: [
      'Sinyal pencarian dari Google Trends (nasional/provinsi).',
      'Berita bernada “langka”, “diburu”, “antre”, “harga naik” yang menyebut lokasi.',
      'Panel harga pangan per kota sebagai pembanding.',
    ],
    chips: ['Sembako', 'Gas & BBM', 'Gadget', 'Fashion', 'Otomotif', 'Properti', 'Musiman'],
  },
  ikuti: {
    title: 'Ikuti',
    phase: 'V2',
    lead: 'Pantau wilayah & kata kunci pilihanmu, dapat notifikasi kalau tiba-tiba rame.',
    points: [
      'Ikuti kecamatan/kota/keyword → notifikasi push (Android & iPhone yang sudah di-install).',
      'Catatan Lapangan: catat sendiri apa yang kamu lihat di lapangan.',
      'Mode UMKM: daerah mana yang lagi butuh barang tertentu.',
    ],
    chips: [],
  },
} as const;

export default function ComingSoon({ kind }: { kind: keyof typeof CONTENT }) {
  const c = CONTENT[kind];
  return (
    <section className="page">
      <header>
        <h1>{c.title}</h1>
        <span className="pill">{c.phase}</span>
      </header>
      <p className="lead">{c.lead}</p>
      <ul className="points">
        {c.points.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      {c.chips.length > 0 && (
        <>
          <h3>{kind === 'trending' ? 'Kategori' : 'Contoh kelompok'}</h3>
          <ul className="chips static">
            {c.chips.map((x) => (
              <li key={x}>
                <span>{x}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
