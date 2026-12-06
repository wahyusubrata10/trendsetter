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

/** Ambil harga semua provinsi + nasional. Dijalankan paling sering tiap 6 jam (data harian). */
export async function collectHarga(prev, now, log = () => {}) {
  const state = { history: {}, ...(prev ?? {}) };
  if (state.lastFetch && now - state.lastFetch < 6 * 3600_000) return { state, skipped: true };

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
  }
  // simpan 35 hari
  const keep = new Set(Object.keys(state.history).sort().slice(-35));
  for (const d of Object.keys(state.history)) if (!keep.has(d)) delete state.history[d];
  return { state, ok, total: provs.length + 1 };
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
  return { date: last, weekRef: weekAgo ?? null, updated: state.lastFetch, nasional: regions.ID ?? [], prov: Object.fromEntries(Object.entries(regions).filter(([k]) => k !== 'ID')), naik };
}

function shiftDay(day, n) {
  const d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
