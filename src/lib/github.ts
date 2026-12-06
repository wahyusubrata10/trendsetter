// Sinkronisasi lewat GitHub Issues memakai token milik pengguna (hanya izin Issues di repo ini).
import { SYNC_PUBLIC_KEY_SPKI, VAPID_PUBLIC_KEY } from '../keys';
import { sealForAction, encryptWithPass, decryptWithPass, wrapBlock, extractBlock, unb64 } from './crypto';
import { followsStore, prefsStore, notesStore, syncStore, type Note } from './store';

export const REPO = 'wahyusubrata10/trendsetter';
export const OWNER = REPO.split('/')[0];
const API = 'https://api.github.com';
const LABEL_SETTINGS = 'ts-sync';
const LABEL_NOTES = 'ts-notes';

async function gh<T>(path: string, init: RequestInit = {}, token = syncStore.get().token): Promise<T> {
  const r = await fetch(API + path, {
    ...init,
    headers: {
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(init.body ? { 'content-type': 'application/json' } : {}),
      ...init.headers,
    },
  });
  if (!r.ok) {
    const msg = r.status === 401 ? 'Token tidak valid / kedaluwarsa' : r.status === 403 ? 'Token tidak punya izin Issues (read & write) di repo ini' : r.status === 404 ? 'Repo/issue tidak ditemukan atau token tidak punya akses' : `GitHub ${r.status}`;
    throw new Error(msg);
  }
  return r.status === 204 ? (undefined as T) : r.json();
}

interface Issue { number: number; body: string | null; author_association: string; updated_at: string }
interface Comment { id: number; body: string; author_association: string; created_at: string }

/** Cek token: harus milik pemilik repo & bisa membaca issues. */
export async function verifyToken(token: string): Promise<string> {
  const me = await gh<{ login: string }>('/user', {}, token).catch(() => null);
  // Token fine-grained tanpa izin akun tetap bisa dipakai; cek akses issues repo.
  await gh(`/repos/${REPO}/issues?per_page=1`, {}, token);
  if (me && me.login.toLowerCase() !== OWNER.toLowerCase()) throw new Error(`Token milik ${me.login}, bukan ${OWNER}`);
  return me?.login ?? OWNER;
}

async function findIssue(label: string): Promise<Issue | null> {
  const list = await gh<Issue[]>(`/repos/${REPO}/issues?labels=${label}&state=open&per_page=10`);
  return list.filter((i) => i.author_association === 'OWNER').sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))[0] ?? null;
}
async function ensureIssue(label: string, title: string, body: string): Promise<Issue> {
  const found = await findIssue(label);
  if (found) return found;
  return gh<Issue>(`/repos/${REPO}/issues`, { method: 'POST', body: JSON.stringify({ title, body, labels: [label] }) });
}

// ---------- pengaturan Ikuti + push ----------
export function pushSupported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}
export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
export const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

/** Minta izin & berlangganan push (harus dipanggil dari ketukan pengguna). */
export async function subscribePush(): Promise<PushSubscription> {
  if (!pushSupported()) throw new Error('Browser ini tidak mendukung notifikasi push');
  if (isIos() && !isStandalone()) throw new Error('Di iPhone, install dulu: Bagikan → Tambah ke Layar Utama, lalu buka dari ikon Trendsetter');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Izin notifikasi ditolak. Aktifkan dari pengaturan browser/HP');
  const reg = await navigator.serviceWorker.ready;
  const existing = await reg.pushManager.getSubscription();
  if (existing) return existing;
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64(VAPID_PUBLIC_KEY.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(VAPID_PUBLIC_KEY.length / 4) * 4, '=')) });
}

export async function unsubscribePush() {
  const sub = await currentSubscription();
  await sub?.unsubscribe();
}

/** Kirim pengaturan (terenkripsi untuk Action) ke issue sinkronisasi. `test` → Action mengirim notifikasi tes. */
export async function pushSettings(opts: { test?: boolean } = {}) {
  const conf = syncStore.get();
  if (!conf.token) throw new Error('Token GitHub belum diisi');
  const sub = conf.push ? await currentSubscription() : null;
  const payload = {
    follows: followsStore.get(),
    prefs: prefsStore.get(),
    sub: sub ? sub.toJSON() : null,
    test: opts.test ? Date.now() : undefined,
    updated: Date.now(),
  };
  const blob = await sealForAction(payload, SYNC_PUBLIC_KEY_SPKI);
  const body = wrapBlock(blob, '⚙️ Pengaturan Ikuti & notifikasi dari aplikasi Trendsetter.\nTerenkripsi — hanya GitHub Action repo ini yang bisa membacanya. Jangan diedit manual.');
  const issue = await ensureIssue(LABEL_SETTINGS, '⚙️ Trendsetter: pengaturan notifikasi', body);
  await gh(`/repos/${REPO}/issues/${issue.number}`, { method: 'PATCH', body: JSON.stringify({ body }) });
  syncStore.set((c) => ({ ...c, lastSync: Date.now(), lastError: undefined }));
}

let timer: ReturnType<typeof setTimeout> | undefined;
/** Sinkron otomatis (debounce) setiap daftar Ikuti berubah, kalau token sudah ada. */
export function scheduleSettingsSync() {
  if (!syncStore.get().token) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    pushSettings().catch((e) => syncStore.set((c) => ({ ...c, lastError: String(e.message ?? e) })));
  }, 2500);
}

// Daftar Ikuti berubah (dari Peta maupun tab Ikuti) → kirim ke GitHub kalau sinkron aktif.
followsStore.subscribe(() => scheduleSettingsSync());

// ---------- Catatan Lapangan ----------
const notesIssue = () =>
  ensureIssue(LABEL_NOTES, '📝 Trendsetter: catatan lapangan', '📝 Catatan lapangan dari aplikasi Trendsetter.\nSetiap komentar = satu catatan, terenkripsi dengan kata sandi pemilik. Jangan diedit manual.');

export async function uploadNote(note: Note): Promise<number> {
  const { pass } = syncStore.get();
  if (!pass) throw new Error('Kata sandi catatan belum diisi');
  const issue = await notesIssue();
  const blob = await encryptWithPass(note, pass);
  const c = await gh<Comment>(`/repos/${REPO}/issues/${issue.number}/comments`, { method: 'POST', body: JSON.stringify({ body: wrapBlock(blob, '📝 catatan terenkripsi') }) });
  return c.id;
}

export async function deleteRemoteNote(commentId: number) {
  await gh(`/repos/${REPO}/issues/comments/${commentId}`, { method: 'DELETE' });
}

/** Ambil semua catatan dari GitHub, dekripsi, gabungkan dengan yang lokal. */
export async function pullNotes(): Promise<{ total: number; failed: number }> {
  const { pass, token } = syncStore.get();
  if (!pass || !token) return { total: 0, failed: 0 };
  const issue = await findIssue(LABEL_NOTES);
  if (!issue) return { total: 0, failed: 0 };
  const remote: Note[] = [];
  let failed = 0;
  for (let page = 1; page <= 5; page++) {
    const list = await gh<Comment[]>(`/repos/${REPO}/issues/${issue.number}/comments?per_page=100&page=${page}`);
    for (const c of list) {
      if (c.author_association !== 'OWNER') continue;
      const blob = extractBlock(c.body);
      const n = blob ? await decryptWithPass<Note>(blob, pass) : null;
      if (n && typeof n.text === 'string' && typeof n.kode === 'string') remote.push({ ...n, commentId: c.id });
      else failed++;
    }
    if (list.length < 100) break;
  }
  notesStore.set((local) => {
    const byId = new Map(local.map((n) => [n.id, n]));
    for (const n of remote) byId.set(n.id, n);
    return [...byId.values()].sort((a, b) => b.ts - a.ts);
  });
  return { total: remote.length, failed };
}

/** Kirim catatan lokal yang belum tersinkron. */
export async function pushPendingNotes() {
  const { pass, token } = syncStore.get();
  if (!pass || !token) return 0;
  let n = 0;
  for (const note of notesStore.get().filter((x) => !x.commentId)) {
    const id = await uploadNote(note);
    notesStore.set((list) => list.map((x) => (x.id === note.id ? { ...x, commentId: id } : x)));
    n++;
  }
  return n;
}
