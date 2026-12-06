// Tentukan notifikasi untuk wilayah/keyword yang diikuti, lalu kirim lewat Web Push.
import { norm } from './text.mjs';

const WIB = 7 * 3600_000;
const hourWib = (ms) => new Date(ms + WIB).getUTCHours();
const dayWib = (ms) => new Date(ms + WIB).toISOString().slice(0, 10);

export function inQuiet(now, [from, to]) {
  const h = hourWib(now);
  return from === to ? false : from < to ? h >= from && h < to : h >= from || h < to;
}

const BASE = '/trendsetter/';

/**
 * @param settings cleanSettings(...)
 * @param data {topics: Topic[] (kompak: {id,label,cat,locs,n24,src,last}), trends: {nasional, prov}, names: Map<kode,nama>}
 * @param state {sent: Record<key, ts>, day, count}
 * @returns {{messages: {title, body, url, tag, key}[], state}}
 */
export function planNotifications(settings, data, state, now) {
  const st = { sent: {}, day: dayWib(now), count: 0, ...(state ?? {}) };
  if (st.day !== dayWib(now)) Object.assign(st, { day: dayWib(now), count: 0 });
  for (const [k, ts] of Object.entries(st.sent)) if (now - ts > 3 * 86400_000) delete st.sent[k];

  const cands = [];
  const name = (k) => data.names.get(k) ?? k;
  const short = (n) => n.replace(/^Kabupaten\s+/, 'Kab. ');

  // 1) Wilayah: topik yang cukup ramai (≥3 berita 24 jam dari ≥2 media) di dalam wilayah itu.
  for (const r of settings.regions) {
    for (const t of data.topics) {
      if (t.n24 < 3 || t.src < 2) continue;
      const loc = t.locs.find((l) => l === r || l.startsWith(r + '.'));
      if (!loc) continue;
      cands.push({
        key: `r:${r}:${t.id}`,
        score: t.n24 * Math.min(1, t.src / 3),
        title: `📍 ${short(name(r))} lagi rame`,
        body: `${t.label} (${t.n24} berita, ${t.src} media)`,
        url: `${BASE}#/peta/${loc}`,
        tag: `r-${r}`,
      });
    }
  }
  // 2) Keyword: di judul topik berita atau pencarian Google yang sedang naik.
  for (const kw of settings.keywords) {
    const nk = norm(kw);
    const re = new RegExp(`(^| )${nk.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( |$)`);
    for (const t of data.topics) {
      if (t.n24 < 2 || !re.test(norm(t.label))) continue;
      cands.push({
        key: `k:${nk}:${t.id}`,
        score: t.n24 * Math.min(1, t.src / 3) + 1,
        title: `🔑 "${kw}" diberitakan`,
        body: `${t.label} — ${short(name(t.locs[0] ?? ''))}`,
        url: `${BASE}#/peta/${t.locs[0] ?? ''}`,
        tag: `k-${nk}`,
      });
    }
    const seenQ = new Set();
    for (const [geo, list] of [['', data.trends?.nasional ?? []], ...Object.entries(data.trends?.prov ?? {})]) {
      for (const tr of list) {
        if (now - tr.ts > 12 * 3600_000 || !re.test(norm(tr.q)) || seenQ.has(norm(tr.q))) continue;
        seenQ.add(norm(tr.q));
        cands.push({
          key: `g:${nk}:${norm(tr.q)}`,
          score: Math.log10(tr.traffic + 10),
          title: `🔎 "${tr.q}" lagi dicari`,
          body: `Naik di Google ${geo ? 'di ' + name(geo) : 'se-Indonesia'} (${tr.traffic.toLocaleString('id-ID')}+ pencarian)`,
          url: `${BASE}#/dicari`,
          tag: `g-${nk}`,
        });
      }
    }
  }

  const messages = [];
  if (!inQuiet(now, settings.quiet)) {
    const fresh = cands.filter((c) => !st.sent[c.key]).sort((a, b) => b.score - a.score);
    const usedTag = new Set();
    for (const c of fresh) {
      if (st.count >= settings.maxPerDay || messages.length >= 3) break;
      if (usedTag.has(c.tag)) continue; // satu notifikasi per wilayah/keyword per run
      usedTag.add(c.tag);
      messages.push(c);
      st.sent[c.key] = now;
      st.count++;
    }
  }
  return { messages, state: st, candidates: cands.length };
}

/** Kirim ke satu langganan. Mengembalikan 'ok' | 'gone' (langganan kedaluwarsa) | pesan error. */
export async function sendPush(webpush, sub, msg) {
  try {
    await webpush.sendNotification(sub, JSON.stringify({ title: msg.title, body: msg.body, url: msg.url, tag: msg.tag }), { TTL: 6 * 3600, urgency: 'normal' });
    return 'ok';
  } catch (e) {
    if (e.statusCode === 404 || e.statusCode === 410) return 'gone';
    return `error ${e.statusCode ?? ''} ${e.body ?? e.message}`.trim();
  }
}
