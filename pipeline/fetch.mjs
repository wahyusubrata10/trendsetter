// Ambil & parse RSS/Atom.
import { XMLParser } from 'fast-xml-parser';
import { stripHtml } from './text.mjs';

export const UA = 'Mozilla/5.0 (compatible; TrendsetterBot/0.2; personal news radar)';
const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', textNodeName: '#text', cdataPropName: false, processEntities: true, htmlEntities: true });

const txt = (v) => {
  if (v == null) return '';
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  if (Array.isArray(v)) return txt(v[0]);
  return v['#text'] != null ? String(v['#text']) : '';
};

/** XML → [{title, desc, link, time (epoch ms), source}] */
export function parseFeed(xml) {
  const doc = parser.parse(xml);
  const channel = doc?.rss?.channel ?? doc?.['rdf:RDF'];
  let items = channel?.item ?? doc?.feed?.entry ?? [];
  if (!Array.isArray(items)) items = [items];
  return items.map((it) => {
    const link = typeof it.link === 'object' && it.link?.['@href'] ? it.link['@href'] : txt(it.link) || txt(it.guid);
    const date = txt(it.pubDate) || txt(it.published) || txt(it.updated) || txt(it['dc:date']);
    const time = Date.parse(date);
    return {
      title: stripHtml(txt(it.title)),
      desc: stripHtml(txt(it.description) || txt(it.summary) || txt(it['content:encoded'])).slice(0, 400),
      link: link.trim(),
      time: Number.isFinite(time) ? time : null,
      source: txt(it.source) || null,
    };
  });
}

export async function fetchText(url, timeoutMs = 15000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, {
      headers: { 'user-agent': UA, accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8' },
      signal: ctrl.signal,
      redirect: 'follow',
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.text();
  } catch (e) {
    // Sertakan penyebab jaringan (ECONNRESET, ENOTFOUND, timeout, …) supaya log CI bisa didiagnosis.
    if (/^HTTP \d/.test(e.message)) throw e;
    const why = e.name === 'AbortError' ? 'timeout' : [e.message, e.cause?.code, e.cause?.message].filter(Boolean).join(' / ');
    throw new Error(why);
  } finally {
    clearTimeout(t);
  }
}

/** Jalankan fungsi async untuk tiap elemen dengan batas paralel. */
export async function pool(list, n, fn) {
  const out = new Array(list.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, list.length) }, async () => {
      while (i < list.length) {
        const k = i++;
        out[k] = await fn(list[k], k);
      }
    }),
  );
  return out;
}
