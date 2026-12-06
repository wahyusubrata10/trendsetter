import { useState } from 'react';
import { CAT, fmtTraffic, timeAgo, type Trend } from '../lib/hype';

export default function TrendRow({ trend, rank }: { trend: Trend; rank?: number }) {
  const [open, setOpen] = useState(false);
  const cat = CAT[trend.cat] ?? CAT.umum;
  return (
    <li className="trend">
      <button className="trend-main" onClick={() => setOpen(!open)} aria-expanded={open} disabled={!trend.news.length}>
        {rank != null && <span className="rank">{rank}</span>}
        <span className="trend-q">
          <strong>{trend.q}</strong>
          <small>
            <span className="cat-dot" style={{ background: cat.color }} /> {cat.short} · {timeAgo(trend.ts)}
            {trend.shop && <span className="badge">belanja</span>}
          </small>
        </span>
        <span className="traffic">{fmtTraffic(trend.traffic)}</span>
      </button>
      {open && (
        <ul className="topic-items">
          {trend.news.map((n) => (
            <li key={n.u}>
              <a href={n.u} target="_blank" rel="noopener noreferrer">
                {n.t}
              </a>
              <small>{n.s}</small>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
