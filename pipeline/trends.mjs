// Google Trends "Trending now" RSS: nasional + 34 provinsi (kode ISO lama; 4 provinsi Papua baru ikut induknya).
import { XMLParser } from 'fast-xml-parser';
import { fetchText } from './fetch.mjs';
import { stripHtml, norm } from './text.mjs';
import { categorize } from './categorize.mjs';

// ISO 3166-2 (versi Google) → kode Kepmendagri. PA & PB juga dipakai untuk pemekaran Papua.
export const TREND_GEO = {
  AC: ['11'], SU: ['12'], SB: ['13'], RI: ['14'], JA: ['15'], SS: ['16'], BE: ['17'], LA: ['18'], BB: ['19'],
  KR: ['21'], JK: ['31'], JB: ['32'], JT: ['33'], YO: ['34'], JI: ['35'], BT: ['36'], BA: ['51'], NB: ['52'],
  NT: ['53'], KB: ['61'], KT: ['62'], KS: ['63'], KI: ['64'], KU: ['65'], SA: ['71'], ST: ['72'], SN: ['73'],
  SG: ['74'], GO: ['75'], SR: ['76'], MA: ['81'], MU: ['82'], PA: ['91', '93', '94', '95'], PB: ['92', '96'],
};

const parser = new XMLParser({ ignoreAttributes: true, processEntities: true, htmlEntities: true });
const arr = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
const str = (v) => (v == null ? '' : typeof v === 'object' ? String(v['#text'] ?? '') : String(v));

/** "2.000+" / "10K+" / "500+" → angka kasar */
export function parseTraffic(s) {
  const m = String(s).replace(/[.,]/g, '').match(/(\d+)\s*([KkMm]?)/);
  if (!m) return 0;
  return Number(m[1]) * (m[2].toLowerCase() === 'k' ? 1000 : m[2].toLowerCase() === 'm' ? 1e6 : 1);
}

// Pencarian yang mengarah ke belanja/barang.
const SHOP = new Set(
  ('harga beli jual promo diskon flash sale cicilan kredit murah termurah spesifikasi spek review rilis launching ' +
    'hp iphone samsung xiaomi redmi poco oppo vivo realme infinix tecno laptop tablet ipad macbook ps5 nintendo ' +
    'motor mobil honda yamaha suzuki toyota daihatsu mitsubishi wuling byd hyundai ev listrik emas antam ubs ' +
    'tiket token pulsa kuota paket sepatu baju kaos jaket tas skincare parfum serum sunscreen lipstik ' +
    'rumah kpr apartemen tanah kontrakan kos gas elpiji beras minyakita minyak telur cabai bawang gula ' +
    'shopee tokopedia lazada tiktok shop blibli bukalapak grab gojek voucher kupon cashback').split(' '),
);
export function isShopping(text) {
  return norm(text)
    .split(' ')
    .some((w) => SHOP.has(w));
}

export function parseTrends(xml) {
  const doc = parser.parse(xml);
  return arr(doc?.rss?.channel?.item).map((it) => {
    const news = arr(it['ht:news_item']).map((n) => ({
      t: stripHtml(str(n['ht:news_item_title'])),
      u: str(n['ht:news_item_url']).trim(),
      s: str(n['ht:news_item_source']),
    }));
    const q = stripHtml(str(it.title));
    const ts = Date.parse(str(it.pubDate));
    const text = `${q}. ${news.map((n) => n.t).join('. ')}`;
    return {
      q,
      traffic: parseTraffic(str(it['ht:approx_traffic'])),
      ts: Number.isFinite(ts) ? ts : Date.now(),
      cat: categorize(q, news.map((n) => n.t).join('. '))[0],
      shop: isShopping(q) || (isShopping(text) && /harga|jual|beli|promo|diskon|langka|antre/i.test(text)),
      news: news.slice(0, 3),
    };
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Ambil semua geo, gabungkan dengan histori 3 hari supaya daftar tidak kosong saat RSS hanya berisi sedikit item.
 * @param {{byGeo?: Record<string, any[]>}} prev  state/trends.json
 */
export async function collectTrends(prev, now, log = () => {}) {
  const byGeo = prev?.byGeo ?? {};
  const geos = ['ID', ...Object.keys(TREND_GEO).map((c) => `ID-${c}`)];
  let ok = 0;
  let fail = 0;
  for (const geo of geos) {
    try {
      const items = parseTrends(await fetchText(`https://trends.google.com/trending/rss?geo=${geo}`));
      const merged = new Map((byGeo[geo] ?? []).map((t) => [norm(t.q), t]));
      for (const t of items) {
        const k = norm(t.q);
        const old = merged.get(k);
        merged.set(k, old ? { ...t, first: old.first ?? old.ts, traffic: Math.max(old.traffic, t.traffic) } : { ...t, first: t.ts });
      }
      byGeo[geo] = [...merged.values()].filter((t) => t.ts >= now - 3 * 86400_000);
      ok++;
    } catch (e) {
      fail++;
      log(`trends ${geo} gagal: ${e.message ?? e}`);
      if (/HTTP 429/.test(String(e.message))) break;
    }
    await sleep(400);
  }
  return { state: { byGeo, updated: now }, ok, fail };
}

/** Bentuk output publik: nasional + per kode provinsi, terbaru & terbesar dulu. */
export function trendsOutput(state, now) {
  const rank = (list) =>
    [...(list ?? [])]
      .sort((a, b) => b.ts - a.ts || b.traffic - a.traffic)
      .slice(0, 25)
      .map(({ q, traffic, ts, first, news }) => {
        // Kategori & label belanja dihitung ulang supaya perbaikan aturan langsung berlaku.
        const titles = (news ?? []).map((n) => n.t).join('. ');
        const text = `${q}. ${titles}`;
        const shop = isShopping(q) || (isShopping(text) && /harga|jual|beli|promo|diskon|langka|antre/i.test(text));
        return { q, traffic, ts, first, cat: categorize(q, titles)[0], shop, news };
      });
  const prov = {};
  for (const [iso, codes] of Object.entries(TREND_GEO)) {
    const list = rank(state.byGeo[`ID-${iso}`]);
    for (const c of codes) prov[c] = list;
  }
  return { updated: state.updated ?? now, nasional: rank(state.byGeo.ID), prov, papuaNote: 'Papua Selatan/Tengah/Pegunungan memakai data Papua; Papua Barat Daya memakai Papua Barat.' };
}
