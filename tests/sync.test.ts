import { describe, it, expect } from 'vitest';
import { generateKeyPairSync } from 'node:crypto';
import { sealForAction, encryptWithPass, decryptWithPass, wrapBlock, extractBlock } from '../src/lib/crypto';
// @ts-expect-error modul .mjs tanpa tipe
import { openEnvelope, cleanSettings, extractBlock as extractNode, sealState, openState } from '../pipeline/sync.mjs';
// @ts-expect-error modul .mjs tanpa tipe
import { planNotifications, inQuiet } from '../pipeline/notify.mjs';

const { publicKey, privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'der' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

describe('enkripsi pengaturan (browser → Action)', () => {
  it('amplop WebCrypto bisa dibuka Node dengan kunci privat', async () => {
    const payload = { follows: { regions: ['32.73.02'], keywords: ['gas melon'] }, sub: null, updated: 1 };
    const blob = await sealForAction(payload, Buffer.from(publicKey).toString('base64'));
    const body = wrapBlock(blob, 'catatan');
    expect(body).not.toContain('gas melon');
    expect(openEnvelope(extractNode(body), privateKey)).toEqual(payload);
  });

  it('pengaturan dari luar dibersihkan ketat', () => {
    const s = cleanSettings({
      follows: { regions: ['32.73.02', 'DROP TABLE', '32'], keywords: ['  Gas Melon ', 'x', 42] },
      sub: { endpoint: 'http://evil', keys: { p256dh: 'a', auth: 'b' } },
      prefs: { quiet: [25, -3], maxPerDay: 999 },
    });
    expect(s.regions).toEqual(['32.73.02', '32']);
    expect(s.keywords).toEqual(['gas melon']);
    expect(s.sub).toBeNull();
    expect(s.quiet).toEqual([23, 0]);
    expect(s.maxPerDay).toBe(30);
  });

  it('state notifikasi terenkripsi', () => {
    const sealed = sealState({ sent: { a: 1 } }, privateKey);
    expect(sealed).not.toContain('"a"');
    expect(openState(sealed, privateKey)).toEqual({ sent: { a: 1 } });
    expect(openState('rusak', privateKey)).toBeNull();
  });
});

describe('catatan terenkripsi kata sandi', () => {
  it('benar → terbuka, salah → null', async () => {
    const note = { id: 'n1', kode: '32.73.02', text: 'Antrean gas di pangkalan Jl. Dago', ts: 1 };
    const blob = await encryptWithPass(note, 'rahasia-ku');
    expect(extractBlock(wrapBlock(blob, 'x'))).toBe(blob);
    expect(await decryptWithPass(blob, 'rahasia-ku')).toEqual(note);
    expect(await decryptWithPass(blob, 'salah')).toBeNull();
  });
});

describe('rencana notifikasi', () => {
  const now = Date.UTC(2026, 11, 6, 5); // 12:00 WIB
  const names = new Map([['32.73', 'Kota Bandung'], ['32.73.02', 'Coblong'], ['32', 'Jawa Barat']]);
  const topics = [
    { id: 't1', label: 'Banjir Rendam Coblong, Warga Mengungsi', cat: 'bencana', locs: ['32.73.02'], n24: 5, src: 3, last: now },
    { id: 't2', label: 'Gas Melon Langka di Bandung', cat: 'dicari', locs: ['32.73'], n24: 3, src: 2, last: now },
    { id: 't3', label: 'Topik kecil', cat: 'umum', locs: ['32.73.02'], n24: 1, src: 1, last: now },
  ];
  const settings = { regions: ['32.73'], keywords: ['gas melon'], quiet: [22, 6], maxPerDay: 10, sub: null, test: null };

  it('wilayah & keyword cocok, satu per tag, tidak dobel di run berikutnya', () => {
    const a = planNotifications(settings, { topics, trends: null, names }, {}, now);
    expect(a.messages.map((m: { tag: string }) => m.tag).sort()).toEqual(['k-gas melon', 'r-32.73']);
    expect(a.messages.find((m: { tag: string }) => m.tag === 'r-32.73').url).toBe('/trendsetter/#/peta/32.73.02');
    const b = planNotifications(settings, { topics, trends: null, names }, a.state, now + 1800_000);
    expect(b.messages.map((m: { body: string }) => m.body)).toEqual(['Gas Melon Langka di Bandung (3 berita, 2 media)']);
  });

  it('jam tenang 22–06 WIB', () => {
    expect(inQuiet(Date.UTC(2026, 11, 6, 16), [22, 6])).toBe(true); // 23:00 WIB
    expect(inQuiet(now, [22, 6])).toBe(false);
    const q = planNotifications(settings, { topics, trends: null, names }, {}, Date.UTC(2026, 11, 6, 16));
    expect(q.messages).toHaveLength(0);
  });
});
