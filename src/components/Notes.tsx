import { useState } from 'react';
import { notesStore, syncStore, useStore, type Note } from '../lib/store';
import { uploadNote, deleteRemoteNote } from '../lib/github';
import { timeAgo } from '../lib/hype';
import { lineage, type WilayahIndex } from '../lib/wilayah';

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export function placeName(idx: WilayahIndex, kode: string) {
  return lineage(idx, kode)
    .map((w) => w.nama.replace(/^Kabupaten\s+/, 'Kab. '))
    .slice(-2)
    .reverse()
    .join(', ');
}

/** Tulis catatan untuk satu wilayah. Disimpan lokal; kalau sinkron aktif, juga ke GitHub (terenkripsi). */
export function NoteComposer({ kode, onDone }: { kode: string; onDone?: () => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const sync = useStore(syncStore);

  const save = async () => {
    const t = text.trim();
    if (!t) return;
    const note: Note = { id: newId(), kode, text: t.slice(0, 2000), ts: Date.now() };
    notesStore.set((l) => [note, ...l]);
    setText('');
    if (sync.token && sync.pass) {
      setBusy(true);
      try {
        const id = await uploadNote(note);
        notesStore.set((l) => l.map((x) => (x.id === note.id ? { ...x, commentId: id } : x)));
        setMsg('Tersimpan & tersinkron (terenkripsi).');
      } catch (e) {
        setMsg(`Tersimpan di HP ini. Sinkron gagal: ${(e as Error).message}`);
      } finally {
        setBusy(false);
      }
    } else setMsg('Tersimpan di HP ini. Aktifkan sinkron di tab Ikuti supaya aman & bisa dibuka di HP lain.');
    onDone?.();
  };

  return (
    <div className="composer">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Apa yang kamu lihat/dengar di sini? (mis. antrean gas di pangkalan, warung baru rame, jalan rusak)"
        rows={3}
        maxLength={2000}
      />
      <div className="composer-row">
        <small>{msg ?? '🔒 Hanya kamu yang bisa membaca catatan ini.'}</small>
        <button className="btn" onClick={save} disabled={busy || !text.trim()}>
          {busy ? 'Menyimpan…' : 'Simpan'}
        </button>
      </div>
    </div>
  );
}

export function NoteList({ notes, idx, onPlace, showPlace = true }: { notes: Note[]; idx: WilayahIndex; onPlace?: (k: string) => void; showPlace?: boolean }) {
  const sync = useStore(syncStore);
  const remove = async (n: Note) => {
    if (!confirm('Hapus catatan ini? Tidak bisa dibatalkan.')) return;
    if (n.commentId && sync.token) {
      try {
        await deleteRemoteNote(n.commentId);
      } catch (e) {
        alert(`Gagal menghapus dari GitHub: ${(e as Error).message}`);
        return;
      }
    }
    notesStore.set((l) => l.filter((x) => x.id !== n.id));
  };
  if (!notes.length) return null;
  return (
    <ul className="notes">
      {notes.map((n) => (
        <li key={n.id}>
          <p>{n.text}</p>
          <div className="note-meta">
            {showPlace && (
              <button className="topic-place inline" onClick={() => onPlace?.(n.kode)}>
                📍 {placeName(idx, n.kode)}
              </button>
            )}
            <small>
              {timeAgo(n.ts)} · {n.commentId ? 'tersinkron' : 'hanya di HP ini'}
            </small>
            <button className="icon-btn" onClick={() => remove(n)} aria-label="Hapus catatan">
              🗑
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}
