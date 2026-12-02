import { SORT_OPTIONS } from '../../utils/filters.js';

export default function Toolbar({ filters, onFiltersChange, sortKey, onSortChange, formatCounts, total }) {
  const set = (patch) => onFiltersChange({ ...filters, ...patch });
  const formats = Object.keys(formatCounts).sort();

  return (
    <section className="toolbar">
      <div className="chips" role="group" aria-label="Filter by format">
        <button type="button" className={`chip${filters.format === 'all' ? ' chip--on' : ''}`} onClick={() => set({ format: 'all' })}>
          All ({total})
        </button>
        {formats.map((format) => (
          <button
            key={format}
            type="button"
            className={`chip${filters.format === format ? ' chip--on' : ''}`}
            onClick={() => set({ format })}
          >
            {format.toUpperCase()} ({formatCounts[format]})
          </button>
        ))}
      </div>
      <div className="toolbar__row">
        <input
          className="input"
          type="search"
          placeholder="Search URL or alt text"
          value={filters.query}
          onChange={(e) => set({ query: e.target.value })}
        />
        <select className="input" value={sortKey} onChange={(e) => onSortChange(e.target.value)} aria-label="Sort images">
          {SORT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>
      <div className="toolbar__row toolbar__row--checks">
        <label><input type="checkbox" checked={filters.onlyLarge} onChange={(e) => set({ onlyLarge: e.target.checked })} /> Only &gt; 500 KB</label>
        <label><input type="checkbox" checked={filters.onlyFailed} onChange={(e) => set({ onlyFailed: e.target.checked })} /> Only failed</label>
      </div>
    </section>
  );
}
