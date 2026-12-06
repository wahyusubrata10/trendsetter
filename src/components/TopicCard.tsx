import { useState } from 'react';
import { CAT, timeAgo, type Topic } from '../lib/hype';
import { lineage, type WilayahIndex } from '../lib/wilayah';

export function placeLabel(idx: WilayahIndex, kode: string): string {
  const chain = lineage(idx, kode);
  const short = (n: string) => n.replace(/^Kabupaten\s+/, 'Kab. ');
  if (chain.length >= 3) return `${chain[2].nama}, ${short(chain[1].nama)}`;
  if (chain.length === 2) return `${short(chain[1].nama)}, ${chain[0].nama}`;
  return chain[0]?.nama ?? '';
}

export default function TopicCard({
  topic,
  idx,
  onPlace,
  rank,
}: {
  topic: Topic;
  idx: WilayahIndex;
  onPlace?: (kode: string) => void;
  rank?: number;
}) {
  const [open, setOpen] = useState(false);
  const cat = CAT[topic.cat] ?? CAT.umum;
  const loc = topic.locs[0];
  return (
    <article className="topic">
      <button className="topic-main" onClick={() => setOpen(!open)} aria-expanded={open}>
        {rank != null && <span className="rank">{rank}</span>}
        <span className="topic-body">
          <span className="topic-meta">
            <span className="cat-dot" style={{ background: cat.color }} />
            {cat.short}
            <span className="sep">·</span>
            {topic.n24 || topic.n} berita
            <span className="sep">·</span>
            {topic.src} media
            <span className="sep">·</span>
            {timeAgo(topic.last)}
          </span>
          <strong>{topic.label}</strong>
          {topic.sum && <span className={open ? 'sum' : 'sum clamp'}>{topic.sum}</span>}
        </span>
      </button>
      {loc && (
        <button className="topic-place" onClick={() => onPlace?.(loc)} disabled={!onPlace}>
          📍 {placeLabel(idx, loc)}
          {topic.locs.length > 1 && ` +${topic.locs.length - 1}`}
        </button>
      )}
      {open && (
        <ul className="topic-items">
          <li className="why">
            {topic.sum && topic.sumSrc ? `Ringkasan dikutip dari ${topic.sumSrc}. ` : ''}
            Diberitakan {topic.n}× oleh {topic.src} media dalam 48 jam terakhir. Cek sumbernya:
          </li>
          {topic.items.map((it) => (
            <li key={it.u}>
              <a href={it.u} target="_blank" rel="noopener noreferrer">
                {it.t}
              </a>
              <small>
                {it.s} · {timeAgo(it.ts)}
              </small>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
