import { CATS, type CatId } from '../lib/hype';

export default function CategoryBar({
  value,
  onChange,
  only,
  className = '',
}: {
  value: CatId | null;
  onChange: (c: CatId | null) => void;
  only?: CatId[];
  className?: string;
}) {
  const list = only ? CATS.filter((c) => only.includes(c.id)) : CATS;
  return (
    <div className={`catbar ${className}`} role="tablist" aria-label="Filter kategori">
      <button role="tab" aria-selected={value === null} className={value === null ? 'on' : ''} onClick={() => onChange(null)}>
        Semua
      </button>
      {list.map((c) => (
        <button
          key={c.id}
          role="tab"
          aria-selected={value === c.id}
          className={value === c.id ? 'on' : ''}
          onClick={() => onChange(value === c.id ? null : c.id)}
          style={{ ['--c' as string]: c.color }}
        >
          <span className="cat-dot" style={{ background: c.color }} />
          {c.short}
        </button>
      ))}
    </div>
  );
}
