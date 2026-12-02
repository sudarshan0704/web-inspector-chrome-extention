import { LINK_SORT_OPTIONS } from '../../utils/links.js';

const HEALTH_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'broken', label: 'Broken' },
  { value: 'warning', label: 'Warnings' },
  { value: 'ok', label: 'OK' },
  { value: 'pending', label: 'Checking' },
];
const SCOPE_FILTERS = [
  { value: 'all', label: 'Any' },
  { value: 'internal', label: 'Internal' },
  { value: 'external', label: 'External' },
  { value: 'special', label: 'Special' },
];

export default function LinkToolbar({ filters, onFiltersChange, sortKey, onSortChange, onExport, canExport }) {
  const set = (patch) => onFiltersChange({ ...filters, ...patch });

  return (
    <section className="toolbar">
      <div className="chips" role="group" aria-label="Filter by health">
        {HEALTH_FILTERS.map((f) => (
          <button key={f.value} type="button" className={`chip${filters.health === f.value ? ' chip--on' : ''}`} onClick={() => set({ health: f.value })}>
            {f.label}
          </button>
        ))}
      </div>
      <div className="chips" role="group" aria-label="Filter by scope">
        {SCOPE_FILTERS.map((f) => (
          <button key={f.value} type="button" className={`chip${filters.scope === f.value ? ' chip--on' : ''}`} onClick={() => set({ scope: f.value })}>
            {f.label}
          </button>
        ))}
      </div>
      <div className="toolbar__row">
        <input className="input" type="search" placeholder="Search URL or link text" value={filters.query} onChange={(e) => set({ query: e.target.value })} />
        <select className="input" value={sortKey} onChange={(e) => onSortChange(e.target.value)} aria-label="Sort links">
          {LINK_SORT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        <button type="button" className="btn btn--ghost" onClick={onExport} disabled={!canExport}>Export CSV</button>
      </div>
    </section>
  );
}
