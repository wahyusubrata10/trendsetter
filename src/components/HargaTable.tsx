import { useState } from 'react';
import { fmtRp, type Harga } from '../lib/hype';

function Delta({ v, label }: { v: number | null; label: string }) {
  if (v == null) return <span className="delta none">–</span>;
  const cls = v >= 3 ? 'up hot' : v > 0 ? 'up' : v < 0 ? 'down' : 'flat';
  return (
    <span className={`delta ${cls}`} title={label}>
      {v > 0 ? '▲' : v < 0 ? '▼' : '•'} {Math.abs(v).toLocaleString('id-ID')}%
    </span>
  );
}

export default function HargaTable({ rows, limit = 8, hasWeek }: { rows: Harga[]; limit?: number; hasWeek: boolean }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, limit);
  return (
    <>
      <table className="harga">
        <thead>
          <tr>
            <th>Komoditas</th>
            <th>Harga</th>
            <th>{hasWeek ? '7 hari' : 'Kemarin'}</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.n}>
              <td>{r.n}</td>
              <td className="num">
                {fmtRp(r.p)}
                <small>{r.sat}</small>
              </td>
              <td className="num">
                <Delta v={hasWeek ? r.w : r.d} label={hasWeek ? 'dibanding 7 hari lalu' : 'dibanding kemarin'} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > limit && (
        <button className="link-btn" onClick={() => setAll(!all)}>
          {all ? 'Lebih sedikit' : `Semua ${rows.length} komoditas`}
        </button>
      )}
    </>
  );
}
