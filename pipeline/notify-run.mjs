// Dijalankan Action: (1) setelah pipeline → kirim notifikasi yang cocok; (2) saat issue pengaturan diubah → kirim notifikasi tes.
// Env: SYNC_PRIVATE_KEY, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, GITHUB_TOKEN, GITHUB_REPOSITORY, STATE_DIR, MODE=run|sync
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as webpush from 'web-push';
import { readSettingsIssue, openState, sealState } from './sync.mjs';
import { planNotifications, sendPush } from './notify.mjs';

const ROOT = join(import.meta.dirname, '..');
const STATE = process.env.STATE_DIR ?? join(ROOT, 'state');
const OUT = join(ROOT, 'public', 'data', 'hype');
const MODE = process.env.MODE ?? 'run';
// Secret bisa terbawa spasi/baris baru saat diset dari terminal → dirapikan.
const env = (k) => (process.env[k] ?? '').trim() || undefined;
const pem = env('SYNC_PRIVATE_KEY');
const vpub = env('VAPID_PUBLIC_KEY');
const vpriv = env('VAPID_PRIVATE_KEY');
const token = env('GITHUB_TOKEN');
const repo = env('GITHUB_REPOSITORY');

async function main() {
  if (!pem || !vpub || !vpriv) {
    console.log('notifikasi: secret belum diset (SYNC_PRIVATE_KEY / VAPID_*) → dilewati');
    return;
  }
  const found = await readSettingsIssue({ repo, token, privatePem: pem }).catch((e) => {
    console.log('notifikasi: gagal membaca pengaturan:', e.message);
    return null;
  });
  if (!found) {
    console.log('notifikasi: belum ada pengaturan dari aplikasi');
    return;
  }
  const { settings } = found;
  const statePath = join(STATE, 'notify.enc');
  const state = openState(await readFile(statePath, 'utf8').catch(() => ''), pem) ?? {};
  webpush.setVapidDetails('https://github.com/' + repo, vpub, vpriv);
  console.log(`notifikasi: ${settings.regions.length} wilayah, ${settings.keywords.length} keyword, langganan ${settings.sub ? 'ada' : 'belum'}`);

  const now = Date.now();
  const messages = [];
  if (settings.test && settings.test !== state.lastTest) {
    messages.push({ title: 'Trendsetter ✅', body: `Notifikasi aktif. Mengikuti ${settings.regions.length} wilayah & ${settings.keywords.length} kata kunci.`, url: '/trendsetter/#/ikuti', tag: 'test' });
    state.lastTest = settings.test;
  }
  if (MODE === 'run') {
    const search = JSON.parse(await readFile(join(OUT, 'search.json'), 'utf8'));
    const trends = JSON.parse(await readFile(join(OUT, 'trends.json'), 'utf8').catch(() => 'null'));
    const wil = JSON.parse(await readFile(join(ROOT, 'public', 'data', 'wilayah.json'), 'utf8')).data;
    const names = new Map(wil.map((r) => [r[0], r[1]]));
    const topics = search.topics.map(([id, label, cat, locs, n24, src, last]) => ({ id, label, cat, locs: locs.split(','), n24, src, last }));
    const plan = planNotifications(settings, { topics, trends, names }, state.plan, now);
    state.plan = plan.state;
    messages.push(...plan.messages);
    console.log(`notifikasi: ${plan.candidates} kandidat, ${plan.messages.length} dikirim, hari ini ${plan.state.count}/${settings.maxPerDay}`);
  }
  if (settings.sub) {
    for (const m of messages) {
      const r = await sendPush(webpush, settings.sub, m);
      console.log(`push "${m.title}": ${r}`);
      if (r === 'gone') {
        state.subGone = now;
        break;
      }
    }
  }
  await writeFile(statePath, sealState(state, pem));
}

await main();
