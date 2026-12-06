// Pengelompokan topik + skor hype per wilayah. Lihat docs/METHODOLOGY.md.
import { tokens, hash } from './text.mjs';
import { CATEGORY_IDS } from './categorize.mjs';

export const HOUR = 3600_000;
export const DAY = 24 * HOUR;
const WIB = 7 * HOUR;

/** Tanggal WIB "YYYY-MM-DD" dari epoch ms. */
export const wibDate = (ms) => new Date(ms + WIB).toISOString().slice(0, 10);

const levelOf = (k) => k.split('.').length;
/** Semua kode leluhur + dirinya: 32.73.02 → [32, 32.73, 32.73.02] */
export function chain(kode) {
  const p = kode.split('.');
  return p.map((_, i) => p.slice(0, i + 1).join('.'));
}

/** Kode wilayah yang "terkena" sebuah item (tiap level dihitung sekali). */
export function regionsOf(item) {
  const set = new Set();
  for (const k of item.loc ?? []) for (const c of chain(k)) set.add(c);
  return [...set];
}

// ---------- topik ----------

function jaccard(a, b) {
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return { j: inter / (a.size + b.size - inter || 1), inter };
}

/**
 * Kelompokkan item (48 jam terakhir) jadi topik. Dikelompokkan per kab/kota (atau provinsi).
 * @returns {Topic[]}
 */
export function clusterTopics(items, now) {
  const groups = new Map();
  for (const it of items) {
    if (!it.loc?.length) continue;
    const key = it.loc[0].split('.').slice(0, 2).join('.');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(it);
  }
  const topics = [];
  for (const list of groups.values()) {
    list.sort((a, b) => b.ts - a.ts);
    const toks = list.map((it) => new Set(tokens(it.t)));
    const parent = list.map((_, i) => i);
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const { j: jac, inter } = jaccard(toks[i], toks[j]);
        if (inter >= 2 && jac >= 0.3) parent[find(j)] = find(i);
      }
    }
    const byRoot = new Map();
    list.forEach((it, i) => {
      const r = find(i);
      if (!byRoot.has(r)) byRoot.set(r, []);
      byRoot.get(r).push(i);
    });
    for (const idxs of byRoot.values()) {
      const its = idxs.map((i) => list[i]);
      // Judul wakil: yang paling mirip dengan anggota lain (pusat cluster).
      let best = idxs[0];
      let bestScore = -1;
      for (const i of idxs) {
        let s = 0;
        for (const j of idxs) if (i !== j) s += jaccard(toks[i], toks[j]).j;
        if (s > bestScore) [best, bestScore] = [i, s];
      }
      const rep = list[best];
      const catCount = {};
      for (const it of its) for (const c of it.cat) catCount[c] = (catCount[c] ?? 0) + 1;
      const cat = Object.entries(catCount).sort((a, b) => b[1] - a[1] || (a[0] === 'umum') - (b[0] === 'umum'))[0][0];
      const locCount = {};
      for (const it of its) for (const l of it.loc) locCount[l] = (locCount[l] ?? 0) + 1;
      const locs = Object.entries(locCount).sort((a, b) => b[1] - a[1] || levelOf(b[0]) - levelOf(a[0])).map(([k]) => k);
      const sources = new Set(its.map((it) => it.s));
      const lead = leadOf([rep, ...its.filter((x) => x !== rep)]);
      const n24 = its.filter((it) => it.ts >= now - DAY).length;
      topics.push({
        id: hash(rep.id + rep.t),
        label: rep.t,
        cat,
        cats: Object.keys(catCount),
        locs: locs.slice(0, 5),
        n: its.length,
        n24,
        src: sources.size,
        first: Math.min(...its.map((it) => it.ts)),
        last: Math.max(...its.map((it) => it.ts)),
        heat: heat(n24, its.length, sources.size, Math.max(...its.map((it) => it.ts)), now),
        sum: lead?.text ?? null,
        sumSrc: lead?.src ?? null,
        items: its.slice(0, 6).map((it) => ({ t: it.t, u: it.u, s: it.s, ts: it.ts })),
      });
    }
  }
  return topics.sort((a, b) => b.heat - a.heat);
}

// ---------- ringkasan ekstraktif ("kenapa rame") ----------

/** Buang kop media di awal lead: "TRIBUNJABAR.ID, BANDUNG -", "Jakarta (ANTARA) -", "BANDUNG, KOMPAS.com -". */
export function cleanLead(s) {
  let t = String(s ?? '').trim();
  t = t.replace(/^[A-Z][A-Z0-9]*(?:\.[A-Z]{2,4})+(?:\s*,\s*[A-Z][A-Za-z .'-]{1,30})?\s*[-–—:]\s*/, '');
  t = t.replace(/^[A-Z][A-Za-z .'-]{1,30}\s*\((?:ANTARA|Antara)[^)]*\)\s*[-–—:]\s*/, '');
  t = t.replace(/^[A-Z][A-Z .'-]{2,30},\s*[A-Za-z]+(?:\.[A-Za-z]{2,4})+\s*[-–—:]\s*/, '');
  t = t.replace(/^(?:detik|Liputan6|Kompas|Tribun)[A-Za-z.]*\s*[-–—:]\s*/i, '');
  t = t.replace(/\s*(Baca juga|BACA JUGA|Simak|Lihat juga)[:\s].*$/, '');
  return t.replace(/\s+/g, ' ').trim();
}

/** Ambil maksimal 2 kalimat, ≤ 300 karakter. */
export function twoSentences(s, max = 300) {
  // Batas kalimat = tanda baca + spasi + huruf kapital/kutip (angka "16.30" & singkatan "Rp." tidak terpotong).
  const parts = s.split(/(?<=[.!?])\s+(?=["“A-Z])|(?<=[.!?])(?=["“][A-Z])/);
  let out = '';
  for (const p of parts.slice(0, 2)) {
    if (out && /^["“]/.test(p)) break; // kalimat kedua berupa kutipan → cukup satu kalimat
    const next = out ? `${out} ${p}` : p;
    if (next.length > max) break;
    out = next;
  }
  if (!out) out = s.slice(0, max).replace(/\s+\S*$/, '');
  out = out.trim().replace(/\s*(\.{3}|…)$/, '…');
  return /[.!?…"”]$/.test(out) ? out : out + '…';
}

/** Lead terbaik: dari berita wakil, kalau kurang informatif pakai lead terpanjang di topik. */
export function leadOf(its) {
  const cands = its
    .map((it) => ({ text: cleanLead(it.d), src: it.s, t: it.t }))
    .filter((c) => c.text.length >= 50 && c.text.toLowerCase() !== c.t.toLowerCase());
  if (!cands.length) return null;
  // Lead yang dibuka dengan kutipan kurang menjelaskan → dipakai hanya kalau tidak ada pilihan lain.
  const good = (c) => c.text.length >= 80 && !/^["“']/.test(c.text);
  const pick = good(cands[0]) ? cands[0] : cands.find(good) ?? cands.sort((a, b) => b.text.length - a.text.length)[0];
  return { text: twoSentences(pick.text), src: pick.src };
}

/** Panas topik: jumlah berita 24 jam, dibobot keragaman media & kesegaran. */
export function heat(n24, n48, sources, last, now) {
  const fresh = Math.exp(-(now - last) / (18 * HOUR));
  return Math.round((n24 + 0.3 * (n48 - n24)) * Math.min(1, sources / 2) * (0.5 + 0.5 * fresh) * 100) / 100;
}

// ---------- skor wilayah ----------

/**
 * @param {Item[]} items  semua item tersimpan (≤ 15 hari) yang punya lokasi
 * @param {number} now
 * @returns {{regions: Map<string, Region>, days: number}}
 */
export function scoreRegions(items, now, startedAt = 0) {
  const winStart = now - DAY;
  // Baseline hanya dari periode saat pengumpulan sudah berjalan (item lama dari RSS pertama tidak lengkap).
  const baseStart = Math.max(winStart - 14 * DAY, startedAt);
  const days = Math.max(0, Math.min(14, Math.floor((winStart - baseStart) / DAY)));

  const acc = new Map();
  const get = (k) => {
    if (!acc.has(k)) acc.set(k, { n: 0, base: 0, media: new Set(), c: {}, cb: {} });
    return acc.get(k);
  };
  for (const it of items) {
    if (!it.loc?.length) continue;
    const inWin = it.ts >= winStart;
    if (!inWin && (it.ts < baseStart || !days)) continue;
    for (const r of regionsOf(it)) {
      const a = get(r);
      if (inWin) {
        a.n++;
        a.media.add(it.s);
        for (const c of it.cat) a.c[c] = (a.c[c] ?? 0) + 1;
      } else {
        a.base++;
        for (const c of it.cat) a.cb[c] = (a.cb[c] ?? 0) + 1;
      }
    }
  }

  const regions = new Map();
  for (const [k, a] of acc) {
    if (!a.n) continue;
    const exp = days ? a.base / days : 0;
    const m = a.media.size;
    const s = zScore(a.n, exp, m);
    const cs = {};
    for (const c of [...CATEGORY_IDS, 'umum']) {
      if (!a.c[c]) continue;
      const ce = days ? (a.cb[c] ?? 0) / days : 0;
      cs[c] = [a.c[c], round1(zScore(a.c[c], ce, m))];
    }
    regions.set(k, { n: a.n, e: round1(exp), m, s: round1(s), c: cs });
  }
  return { regions, days };
}

export function zScore(obs, exp, media) {
  const e = Math.max(exp, 0.5);
  const z = (obs - e) / Math.sqrt(e + 1);
  return z * Math.min(1, media / 3);
}

const round1 = (x) => Math.round(x * 10) / 10;
