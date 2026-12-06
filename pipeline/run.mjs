// Satu putaran pipeline: ambil feed → deteksi lokasi & kategori → simpan state → hitung hype → tulis JSON publik.
// Dipanggil GitHub Actions tiap 30 menit. Lokal: `npm run pipeline` (STATE_DIR default ./state).
import { readFile, writeFile, mkdir, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { FEEDS, googleNewsFeed } from './feeds.mjs';
import { fetchText, parseFeed, pool } from './fetch.mjs';
import { Gazetteer } from './gazetteer.mjs';
import { categorize, CATEGORY_LABELS } from './categorize.mjs';
import { clusterTopics, scoreRegions, regionsOf, wibDate, DAY, HOUR } from './hype.mjs';
import { norm, hash } from './text.mjs';
import { collectTrends, trendsOutput } from './trends.mjs';
import { collectHarga, hargaOutput } from './harga.mjs';

const ROOT = join(import.meta.dirname, '..');
const STATE = process.env.STATE_DIR ?? join(ROOT, 'state');
const OUT = process.env.OUT_DIR ?? join(ROOT, 'public', 'data', 'hype');
const KEEP_DAYS = 15;
const GN_PER_RUN = Number(process.env.GN_PER_RUN ?? 40);
const NO_FETCH = process.env.NO_FETCH === '1'; // hitung ulang dari state saja

const readJson = async (p, fallback) => {
  try {
    return JSON.parse(await readFile(p, 'utf8'));
  } catch {
    return fallback;
  }
};
const writeJson = (p, data) => writeFile(p, JSON.stringify(data));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function displaySource(feed, item) {
  if (feed.gn) return item.source || 'Google News';
  const [brand, region] = feed.src.split(' ');
  if (!region) return brand;
  const R = region.charAt(0).toUpperCase() + region.slice(1);
  return brand === 'detik' ? `detik${R}` : `${brand} ${R}`;
}

async function loadState(now) {
  await mkdir(join(STATE, 'items'), { recursive: true });
  const files = (await readdir(join(STATE, 'items'))).filter((f) => f.endsWith('.json')).sort();
  const cutoff = wibDate(now - KEEP_DAYS * DAY);
  const byDay = new Map();
  for (const f of files) {
    const day = f.replace('.json', '');
    if (day < cutoff) {
      await rm(join(STATE, 'items', f));
      continue;
    }
    byDay.set(day, await readJson(join(STATE, 'items', f), []));
  }
  return {
    byDay,
    gn: await readJson(join(STATE, 'gn.json'), { cursor: 0, started: now }),
    health: await readJson(join(STATE, 'health.json'), {}),
  };
}

async function main() {
  const now = Date.now();
  const t0 = performance.now();
  const gaz = new Gazetteer(JSON.parse(await readFile(join(ROOT, 'data', 'gazetteer.json'), 'utf8')));
  const wil = JSON.parse(await readFile(join(ROOT, 'public', 'data', 'wilayah.json'), 'utf8')).data;
  const kabList = wil.filter((r) => r[0].split('.').length === 2).map(([kode, nama]) => ({ kode, nama }));

  const state = await loadState(now);
  state.gn.started ??= now; // awal pengumpulan → menentukan berapa hari baseline yang sah
  const seen = new Set();
  for (const list of state.byDay.values()) for (const it of list) seen.add(it.id);

  const stats = { fetched: 0, fresh: 0, located: 0, unlocated: 0, dup: 0, feedsOk: 0, feedsFail: [], gnOk: 0, gnFail: 0 };
  const fresh = [];
  let trendsState = null;
  let hargaState = null;

  const ingest = (feed, items) => {
    for (const raw of items) {
      stats.fetched++;
      let title = raw.title;
      if (!title) continue;
      const source = displaySource(feed, raw);
      if (feed.gn && raw.source && title.endsWith(' - ' + raw.source)) title = title.slice(0, -(raw.source.length + 3));
      let ts = raw.time ?? now;
      if (ts > now) ts = now;
      if (ts < now - 3 * DAY) continue;
      const id = hash(norm(title));
      if (seen.has(id)) {
        stats.dup++;
        continue;
      }
      seen.add(id);
      stats.fresh++;
      const desc = feed.gn ? '' : raw.desc;
      const where = gaz.locate(`${title}. ${desc}`, { provs: feed.provs, kab: feed.kab });
      if (!where) {
        stats.unlocated++;
        continue;
      }
      stats.located++;
      fresh.push({
        id,
        t: title,
        d: desc.slice(0, 320),
        u: raw.link,
        s: source,
        f: feed.id,
        ts,
        loc: where.loc,
        lc: where.conf,
        v: where.via,
        cat: categorize(title, desc),
      });
    }
  };

  if (!NO_FETCH) {
    // Feed RSS daerah (paralel)
    const fetchOne = async (feed) => {
      const h = (state.health[feed.id] ??= { ok: 0, fail: 0 });
      try {
        let xml;
        try {
          xml = await fetchText(feed.url);
        } catch {
          // Beberapa portal (mis. detik) kadang menolak koneksi paralel → coba sekali lagi setelah jeda.
          await sleep(2500 + Math.random() * 2500);
          xml = await fetchText(feed.url, 20000);
        }
        const items = parseFeed(xml);
        ingest(feed, items);
        h.ok++;
        h.lastOk = now;
        h.lastN = items.length;
        delete h.lastError;
        stats.feedsOk++;
      } catch (e) {
        h.fail++;
        h.lastError = `${new Date(now).toISOString()} ${e.message ?? e}`;
        stats.feedsFail.push(feed.id);
      }
    };
    // detik.com menolak koneksi paralel dari satu IP → ambil berurutan dengan jeda; portal lain paralel.
    const isDetik = (f) => f.url.includes('detik.com');
    const fetchFeeds = Promise.all([
      pool(FEEDS.filter((f) => !isDetik(f)), 8, fetchOne),
      pool(FEEDS.filter(isDetik), 1, async (f) => {
        await fetchOne(f);
        await sleep(1500);
      }),
    ]);
    // Google News per kab/kota (berurutan, pelan-pelan, bergiliran)
    const fetchGn = (async () => {
      for (let i = 0; i < GN_PER_RUN; i++) {
        const kab = kabList[(state.gn.cursor + i) % kabList.length];
        const feed = googleNewsFeed(kab);
        try {
          ingest(feed, parseFeed(await fetchText(feed.url)));
          stats.gnOk++;
        } catch (e) {
          stats.gnFail++;
          if (/HTTP (429|503)/.test(String(e.message))) break; // kena rate limit → berhenti dulu
        }
        await sleep(1200);
      }
      state.gn.cursor = (state.gn.cursor + stats.gnOk + stats.gnFail) % kabList.length;
    })();
    // Google Trends & harga pangan jalan bersamaan dengan feed berita.
    const fetchTrends = collectTrends(await readJson(join(STATE, 'trends.json'), { byGeo: {} }), now, console.log).then((r) => {
      trendsState = r.state;
      stats.trendsOk = r.ok;
      stats.trendsFail = r.fail;
    });
    const provNames = new Map(
      wil.filter((r) => !r[0].includes('.')).map(([kode, nama]) => [nama.toLowerCase().replace(/[^a-z]+/g, ' ').replace(/^daerah khusus ibukota |^dki /, '').replace(/^di |^daerah istimewa /, '').trim(), kode]),
    );
    const fetchHarga = collectHarga(await readJson(join(STATE, 'harga.json'), {}), now, console.log, provNames)
      .then((r) => {
        hargaState = r.state;
        stats.harga = r.skipped ? 'skip (<6 jam)' : `${r.via ?? 'bapanas'} ${r.ok}/${r.total}`;
      })
      .catch((e) => {
        stats.harga = 'gagal: ' + (e.message ?? e);
      });
    await Promise.all([fetchFeeds, fetchGn, fetchTrends, fetchHarga]);
  }
  trendsState ??= await readJson(join(STATE, 'trends.json'), { byGeo: {} });
  hargaState ??= await readJson(join(STATE, 'harga.json'), {});
  await writeJson(join(STATE, 'trends.json'), trendsState);
  await writeJson(join(STATE, 'harga.json'), hargaState);

  // Simpan item baru per tanggal WIB
  for (const it of fresh) {
    const day = wibDate(it.ts);
    if (!state.byDay.has(day)) state.byDay.set(day, []);
    state.byDay.get(day).push(it);
  }
  for (const [day, list] of state.byDay) await writeJson(join(STATE, 'items', `${day}.json`), list);
  await writeJson(join(STATE, 'gn.json'), state.gn);
  await writeJson(join(STATE, 'health.json'), state.health);

  // ---------- hitung ----------
  // Proses ulang lokasi & kategori item lama supaya perbaikan aturan langsung berlaku ke seluruh histori.
  const feedById = new Map(FEEDS.map((f) => [f.id, f]));
  const tRe = performance.now();
  for (const list of state.byDay.values()) {
    for (const it of list) {
      const feed = feedById.get(it.f) ?? (it.f.startsWith('gn-') ? { provs: [it.f.slice(3).split('.')[0]], kab: it.f.slice(3) } : { provs: [] });
      const where = gaz.locate(`${it.t}. ${it.d}`, { provs: feed.provs, kab: feed.kab });
      if (where) Object.assign(it, { loc: where.loc, lc: where.conf, v: where.via });
      else it.loc = [];
      it.cat = categorize(it.t, it.d);
    }
  }
  stats.reprocessMs = Math.round(performance.now() - tRe);
  const all = [...state.byDay.values()].flat().filter((it) => it.ts >= now - KEEP_DAYS * DAY && it.loc.length);
  const recent = all.filter((it) => it.ts >= now - 2 * DAY);
  const topics = clusterTopics(recent, now);
  const { regions, days } = scoreRegions(all, now, state.gn.started);

  // Topik per wilayah (semua level)
  const topicsByRegion = new Map();
  for (const t of topics) {
    const regs = new Set(t.locs.flatMap((l) => regionsOf({ loc: [l] })));
    for (const r of regs) {
      if (!topicsByRegion.has(r)) topicsByRegion.set(r, []);
      const arr = topicsByRegion.get(r);
      if (arr.length < 8) arr.push(t.id); // topics sudah urut panas
    }
  }
  const entry = (k) => {
    const r = regions.get(k);
    return r ? { ...r, t: topicsByRegion.get(k) ?? [] } : null;
  };

  await rm(join(OUT, 'p'), { recursive: true, force: true });
  await mkdir(join(OUT, 'p'), { recursive: true });
  await writeJson(join(OUT, 'trends.json'), trendsOutput(trendsState, now));
  const hargaOut = hargaOutput(hargaState);
  if (hargaOut) await writeJson(join(OUT, 'harga.json'), hargaOut);

  const provCodes = [...new Set(wil.filter((r) => !r[0].includes('.')).map((r) => r[0]))];
  const topicById = new Map(topics.map((t) => [t.id, t]));
  const slimTopic = (t) => ({ ...t, heat: undefined });

  for (const p of provCodes) {
    const kab = {};
    const kec = {};
    const used = new Set(topicsByRegion.get(p) ?? []);
    for (const [k] of regions) {
      if (!k.startsWith(p + '.')) continue;
      const e = entry(k);
      if (k.split('.').length === 2) kab[k] = e;
      else kec[k] = e;
      for (const id of e.t) used.add(id);
    }
    const tps = {};
    for (const id of used) tps[id] = slimTopic(topicById.get(id));
    await writeJson(join(OUT, 'p', `${p}.json`), { updated: now, prov: entry(p), kab, kec, topics: tps });
  }

  // Nasional: skor provinsi + topik teratas (umum & per kategori)
  const prov = {};
  for (const p of provCodes) {
    const e = entry(p);
    if (e) prov[p] = e;
  }
  const nat = new Map();
  for (const t of topics.slice(0, 40)) nat.set(t.id, t);
  for (const c of Object.keys(CATEGORY_LABELS)) {
    for (const t of topics.filter((x) => x.cats.includes(c)).slice(0, 12)) nat.set(t.id, t);
  }
  await writeJson(join(OUT, 'nasional.json'), {
    updated: now,
    prov,
    topics: [...nat.values()].sort((a, b) => b.heat - a.heat).map(slimTopic),
  });

  // Indeks semua topik 48 jam (kompak) untuk pencarian keyword, Ikuti, Mode UMKM, dan notifikasi.
  await writeJson(join(OUT, 'search.json'), {
    updated: now,
    kolom: ['id', 'label', 'cat', 'locs', 'n24', 'src', 'last', 'url'],
    topics: topics.map((t) => [t.id, t.label, t.cat, t.locs.join(','), t.n24, t.src, t.last, t.items[0]?.u ?? '']),
  });
  const located24 = all.filter((it) => it.ts >= now - DAY).length;
  const meta = {
    updated: now,
    days,
    calibrating: days < 7,
    items24: located24,
    itemsStored: all.length,
    topics: topics.length,
    run: { ...stats, feedsFail: stats.feedsFail, feeds: FEEDS.length, gnPerRun: GN_PER_RUN, ms: Math.round(performance.now() - t0) },
    categories: CATEGORY_LABELS,
    via: all.reduce((m, it) => ((m[it.v] = (m[it.v] ?? 0) + 1), m), {}),
  };
  await writeJson(join(OUT, 'meta.json'), meta);
  console.log(
    `feeds ok ${stats.feedsOk}/${FEEDS.length}, GN ok ${stats.gnOk} gagal ${stats.gnFail} | item ${stats.fetched} → baru ${stats.fresh} (dup ${stats.dup}), berlokasi ${stats.located}, tanpa lokasi ${stats.unlocated} | ` +
      `tersimpan ${all.length}, 24 jam ${located24}, topik ${topics.length}, wilayah bersinyal ${regions.size}, hari baseline ${days} | ${meta.run.ms} ms`,
  );
  if (stats.feedsFail.length) console.log('feed gagal:', stats.feedsFail.join(', '));
  console.log(`trends ok ${stats.trendsOk ?? '-'} gagal ${stats.trendsFail ?? '-'} | harga ${stats.harga ?? '-'}`);
  void HOUR;
}

await main();
