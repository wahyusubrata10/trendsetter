// Harga pangan harian per provinsi dari Panel Harga Badan Pangan Nasional (level konsumen).
import { fetchText } from './fetch.mjs';
import { wibDate } from './hype.mjs';

const API = 'https://api-panelhargav2.badanpangan.go.id/api';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Server Bapanas kadang memutus koneksi → coba sampai 3x dengan jeda bertambah. */
async function getJson(url) {
  let last;
  for (let i = 0; i < 3; i++) {
    try {
      return JSON.parse(await fetchText(url, 25000));
    } catch (e) {
      last = e;
      await sleep(1500 * (i + 1));
    }
  }
  throw last;
}

/**
 * Ambil harga semua provinsi + nasional (paling sering tiap 6 jam; data harian).
 * Sumber utama Bapanas; kalau tidak terjangkau (server GitHub di luar negeri kena blokir) → PIHPS Bank Indonesia.
 * @param provNames Map nama provinsi ternormalisasi → kode Kepmendagri (untuk PIHPS)
 */
export async function collectHarga(prev, now, log = () => {}, provNames = new Map()) {
  const state = { history: {}, ...(prev ?? {}) };
  if (state.lastFetch && now - state.lastFetch < 6 * 3600_000) return { state, skipped: true };

  if (!(state.bapanasBlockedUntil > now)) {
    try {
      return await collectBapanas(state, now, log);
    } catch (e) {
      log(`Bapanas tidak terjangkau (${e.message ?? e}) → pakai PIHPS BI`);
      state.bapanasBlockedUntil = now + 24 * 3600_000;
    }
  }
  return collectPihps(state, now, log, provNames);
}

async function collectBapanas(state, now, log) {
  const provs = (await getJson(`${API}/provinces?search=`)).data.map((p) => ({ id: p.id, kode: String(p.national_id).trim(), nama: p.nama }));
  const today = wibDate(now);
  const snap = {};
  let ok = 0;
  for (const p of [{ id: '', kode: 'ID', nama: 'Nasional' }, ...provs]) {
    try {
      const url = `${API}/front/harga-pangan-informasi?province_id=${p.id}&city_id=&level_harga_id=3`;
      const j = await getJson(url);
      const rows = {};
      for (const d of j.data ?? []) {
        if (d.today > 0) rows[d.name] = { p: d.today, y: d.yesterday > 0 ? d.yesterday : null, sat: d.satuan };
      }
      if (Object.keys(rows).length) {
        snap[p.kode] = rows;
        ok++;
      }
    } catch (e) {
      log(`harga ${p.nama} gagal: ${e.message ?? e}`);
    }
    await sleep(350);
  }
  if (ok) {
    state.history[today] = snap;
    state.lastFetch = now;
    state.source = 'Panel Harga Badan Pangan Nasional (harga konsumen)';
  }
  prune(state);
  return { state, ok, total: provs.length + 1 };
}

function prune(state) {
  const keep = new Set(Object.keys(state.history).sort().slice(-35));
  for (const d of Object.keys(state.history)) if (!keep.has(d)) delete state.history[d];
}

// ---------- PIHPS Bank Indonesia (pasar tradisional) ----------
const PIHPS = 'https://www.bi.go.id/hargapangan/WebSite/Home';
const PIHPS_COMMODITIES = { 1: 'Beras', 2: 'Daging Ayam', 3: 'Daging Sapi', 4: 'Telur Ayam', 5: 'Bawang Merah', 6: 'Bawang Putih', 7: 'Cabai Merah', 8: 'Cabai Rawit', 9: 'Minyak Goreng', 10: 'Gula Pasir' };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ID_MONTHS = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, Mei: 5, Jun: 6, Jul: 7, Agu: 8, Agt: 8, Sep: 9, Okt: 10, Nov: 11, Des: 12 };
// Provinsi pemekaran Papua belum ada di PIHPS → ikut induknya.
const PAPUA_CHILD = { '91': ['93', '94', '95'], '92': ['96'] };
const normName = (s) => String(s).toLowerCase().replace(/[^a-z]+/g, ' ').replace(/^daerah khusus ibukota |^dki /, '').replace(/^di |^daerah istimewa /, '').trim();

/** "04 Des 26" → "2026-12-04" */
export function pihpsDate(s) {
  const m = String(s).match(/(\d{1,2})\s+([A-Za-z]{3})\s+(\d{2})/);
  if (!m || !ID_MONTHS[m[2]]) return null;
  return `20${m[3]}-${String(ID_MONTHS[m[2]]).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

async function collectPihps(state, now, log, provNames) {
  const d = new Date(now + 7 * 3600_000);
  const tanggal = `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
  const snap = {};
  let dataDay = null;
  let ok = 0;
  for (const [id, name] of Object.entries(PIHPS_COMMODITIES)) {
    try {
      const url = `${PIHPS}/GetGridData1?tanggal=${encodeURIComponent(tanggal)}&commodity=${id}&priceType=1&isPasokan=1&jenis=1&periode=1&provId=0`;
      const rows = (await getJson(url)).data ?? [];
      for (const r of rows) {
        if (!(r.Nilai > 0)) continue;
        dataDay ??= pihpsDate(r.Tanggal);
        const kode = provNames.get(normName(r.Provinsi));
        if (!kode) continue;
        const y = r.Percentage != null ? Math.round(r.Nilai / (1 + r.Percentage / 100)) : null;
        for (const k of [kode, ...(PAPUA_CHILD[kode] ?? [])]) (snap[k] ??= {})[name] = { p: r.Nilai, y, sat: 'Rp./Kg' };
        if (r.SemuaProvinsi > 0) {
          const ny = r.SemuaPercentage != null ? Math.round(r.SemuaProvinsi / (1 + r.SemuaPercentage / 100)) : null;
          (snap.ID ??= {})[name] = { p: r.SemuaProvinsi, y: ny, sat: 'Rp./Kg' };
        }
      }
      if (rows.length) ok++;
    } catch (e) {
      log(`PIHPS ${name} gagal: ${e.message ?? e}`);
    }
    await sleep(400);
  }
  if (ok) {
    state.history[dataDay ?? wibDate(now)] = snap;
    state.lastFetch = now;
    state.source = 'PIHPS Bank Indonesia (pasar tradisional)';
  }
  prune(state);
  return { state, ok, total: Object.keys(PIHPS_COMMODITIES).length, via: 'pihps' };
}

const pct = (a, b) => (a && b ? Math.round(((a - b) / b) * 1000) / 10 : null);

/** Output publik: harga terbaru + perubahan harian & 7 hari per wilayah, plus daftar yang naik tajam. */
export function hargaOutput(state) {
  const days = Object.keys(state.history ?? {}).sort();
  if (!days.length) return null;
  const last = days[days.length - 1];
  const weekAgo = [...days].reverse().find((d) => d <= shiftDay(last, -7));
  const cur = state.history[last];
  const old = weekAgo ? state.history[weekAgo] : null;
  const regions = {};
  for (const [kode, rows] of Object.entries(cur)) {
    regions[kode] = Object.entries(rows)
      .map(([n, r]) => ({ n, p: r.p, sat: r.sat ? '/' + r.sat.replace(/^Rp\.?\s*\/?/, '') : '/Kg', d: pct(r.p, r.y), w: pct(r.p, old?.[kode]?.[n]?.p) }))
      .sort((a, b) => (b.w ?? b.d ?? 0) - (a.w ?? a.d ?? 0));
  }
  const naik = {};
  for (const [kode, list] of Object.entries(regions)) {
    naik[kode] = list.filter((x) => (x.d ?? 0) >= 3 || (x.w ?? 0) >= 8).slice(0, 6).map((x) => x.n);
  }
  return { date: last, weekRef: weekAgo ?? null, updated: state.lastFetch, source: state.source ?? null, nasional: regions.ID ?? [], prov: Object.fromEntries(Object.entries(regions).filter(([k]) => k !== 'ID')), naik };
}

function shiftDay(day, n) {
  const d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
