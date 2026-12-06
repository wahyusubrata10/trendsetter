// Enkripsi di perangkat (WebCrypto). Repo public → semua yang dikirim ke GitHub harus terenkripsi.

const enc = new TextEncoder();
const dec = new TextDecoder();

export function b64(buf: ArrayBuffer | Uint8Array): string {
  const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}
export function unb64(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const jsonB64 = (o: unknown) => b64(enc.encode(JSON.stringify(o)));

/**
 * Amplop untuk Action: AES-GCM acak, kuncinya dibungkus RSA-OAEP-256 (kunci publik Action).
 * Hanya Action (secret SYNC_PRIVATE_KEY) yang bisa membuka. Format sama dengan pipeline/sync.mjs.
 */
export async function sealForAction(obj: unknown, spkiB64: string): Promise<string> {
  const pub = await crypto.subtle.importKey('spki', unb64(spkiB64), { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']);
  const aes = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, enc.encode(JSON.stringify(obj)));
  const raw = await crypto.subtle.exportKey('raw', aes);
  const k = await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, pub, raw);
  return jsonB64({ v: 1, k: b64(k), iv: b64(iv), ct: b64(ct) });
}

async function passKey(pass: string, salt: Uint8Array<ArrayBuffer>) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 210_000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Catatan pribadi: dikunci kata sandi milik pengguna (tidak pernah dikirim ke mana pun). */
export async function encryptWithPass(obj: unknown, pass: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await passKey(pass, salt), enc.encode(JSON.stringify(obj)));
  return jsonB64({ v: 1, s: b64(salt), iv: b64(iv), ct: b64(ct) });
}

export async function decryptWithPass<T>(blob: string, pass: string): Promise<T | null> {
  try {
    const env = JSON.parse(dec.decode(unb64(blob)));
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(env.iv) }, await passKey(pass, unb64(env.s)), unb64(env.ct));
    return JSON.parse(dec.decode(pt)) as T;
  } catch {
    return null; // kata sandi salah / data rusak
  }
}

/** Blok terenkripsi di body issue/komentar GitHub. */
export const wrapBlock = (blob: string, note: string) => `${note}\n\n\`\`\`enc\n${blob.match(/.{1,76}/g)!.join('\n')}\n\`\`\`\n`;
export function extractBlock(body: string | null | undefined): string | null {
  const m = String(body ?? '').match(/```enc\s+([A-Za-z0-9+/=\s]+?)```/);
  return m ? m[1].replace(/\s+/g, '') : null;
}
