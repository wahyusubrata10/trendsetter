// Pengaturan Ikuti/push dari aplikasi, dikirim terenkripsi lewat GitHub Issue (repo public).
// Aplikasi mengenkripsi pakai kunci publik RSA (src/keys.ts); hanya Action yang memegang kunci privat (secret SYNC_PRIVATE_KEY).
import { privateDecrypt, createDecipheriv, createCipheriv, createHash, randomBytes, constants } from 'node:crypto';

export const SYNC_LABEL = 'ts-sync';
const BLOCK = /```enc\s+([A-Za-z0-9+/=\s]+?)```/;

/** Ambil blok terenkripsi dari body issue. */
export function extractBlock(body) {
  const m = String(body ?? '').match(BLOCK);
  return m ? m[1].replace(/\s+/g, '') : null;
}

/**
 * Dekripsi amplop hibrida dari WebCrypto: {v:1, k: RSA-OAEP-256(aesKey), iv, ct (AES-GCM, tag 16 byte di akhir)}.
 * @param {string} b64  base64 JSON amplop
 * @param {string} privatePem
 */
export function openEnvelope(b64, privatePem) {
  const env = JSON.parse(Buffer.from(b64, 'base64').toString('utf8'));
  if (env.v !== 1) throw new Error('versi amplop tidak dikenal');
  const aesKey = privateDecrypt({ key: privatePem, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, Buffer.from(env.k, 'base64'));
  const iv = Buffer.from(env.iv, 'base64');
  const data = Buffer.from(env.ct, 'base64');
  const tag = data.subarray(data.length - 16);
  const d = createDecipheriv('aes-256-gcm', aesKey, iv);
  d.setAuthTag(tag);
  const plain = Buffer.concat([d.update(data.subarray(0, data.length - 16)), d.final()]);
  return JSON.parse(plain.toString('utf8'));
}

/** Validasi & normalisasi pengaturan (data dari luar → dibatasi ketat). */
export function cleanSettings(s) {
  const kodeRe = /^\d{2}(\.\d{2}){0,2}$/;
  const regions = [...new Set((s?.follows?.regions ?? []).filter((k) => typeof k === 'string' && kodeRe.test(k)))].slice(0, 30);
  const keywords = [...new Set((s?.follows?.keywords ?? []).filter((k) => typeof k === 'string').map((k) => k.trim().toLowerCase().slice(0, 40)).filter((k) => k.length >= 3))].slice(0, 30);
  const sub = s?.sub && typeof s.sub.endpoint === 'string' && /^https:\/\//.test(s.sub.endpoint) && s.sub.keys?.p256dh && s.sub.keys?.auth ? { endpoint: s.sub.endpoint, keys: { p256dh: String(s.sub.keys.p256dh), auth: String(s.sub.keys.auth) } } : null;
  const quiet = Array.isArray(s?.prefs?.quiet) && s.prefs.quiet.length === 2 ? s.prefs.quiet.map((h) => Math.max(0, Math.min(23, Number(h) | 0))) : [22, 6];
  const maxPerDay = Math.max(1, Math.min(30, Number(s?.prefs?.maxPerDay) || 10));
  return { regions, keywords, sub, quiet, maxPerDay, test: typeof s?.test === 'number' ? s.test : null, updated: Number(s?.updated) || 0 };
}

/** Baca issue pengaturan milik pemilik repo (bukan orang lain) lewat GitHub API. */
export async function readSettingsIssue({ repo, token, privatePem }) {
  const r = await fetch(`https://api.github.com/repos/${repo}/issues?labels=${SYNC_LABEL}&state=open&per_page=10`, {
    headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'trendsetter-action' },
  });
  if (!r.ok) throw new Error(`GitHub API ${r.status}`);
  const list = (await r.json()).filter((i) => i.author_association === 'OWNER' && !i.pull_request);
  if (!list.length) return null;
  list.sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
  const block = extractBlock(list[0].body);
  if (!block) return null;
  return { issue: list[0].number, settings: cleanSettings(openEnvelope(block, privatePem)) };
}

// ---------- state notifikasi terenkripsi (disimpan di branch data yang public) ----------
const stateKey = (privatePem) => createHash('sha256').update('notify-state:' + privatePem).digest();

export function sealState(obj, privatePem) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', stateKey(privatePem), iv);
  const ct = Buffer.concat([c.update(JSON.stringify(obj)), c.final(), c.getAuthTag()]);
  return JSON.stringify({ v: 1, iv: iv.toString('base64'), ct: ct.toString('base64') });
}

export function openState(text, privatePem) {
  try {
    const env = JSON.parse(text);
    const data = Buffer.from(env.ct, 'base64');
    const d = createDecipheriv('aes-256-gcm', stateKey(privatePem), Buffer.from(env.iv, 'base64'));
    d.setAuthTag(data.subarray(data.length - 16));
    return JSON.parse(Buffer.concat([d.update(data.subarray(0, data.length - 16)), d.final()]).toString('utf8'));
  } catch {
    return null;
  }
}
