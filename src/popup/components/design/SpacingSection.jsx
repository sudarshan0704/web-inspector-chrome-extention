import { useState } from 'react';
import { highlightDesign } from '../../chromeApi.js';

const KINDS = [
  { value: 'all', label: 'All' },
  { value: 'common', label: 'Common' },
  { value: 'custom', label: 'Custom' },
  { value: 'inconsistent', label: 'Possibly inconsistent' },
];
const KIND_BADGE = { common: 'badge--ok', custom: '', inconsistent: 'badge--warning' };
const KIND_TEXT = { common: 'Common', custom: 'Custom', inconsistent: 'Possibly inconsistent' };
const INITIAL_COUNT = 15;

export default function SpacingSection({ spacing }) {
  const [kind, setKind] = useState('all');
  const [showAll, setShowAll] = useState(false);
  const rows = spacing.rows.filter((r) => kind === 'all' || r.kind === kind);
  const visible = showAll ? rows : rows.slice(0, INITIAL_COUNT);
  const max = Math.max(...spacing.rows.map((r) => r.count), 1);

  return (
    <>
      <p className="ds-muted ds-lede">
        {spacing.base ? `Looks like a ${spacing.base}px grid. ` : 'No 4px/8px grid dominates. '}
        Common tokens: <strong>{spacing.commonValues.map((v) => `${v}px`).join(', ') || 'none'}</strong>
      </p>
      <div className="chips" role="group" aria-label="Filter spacing values">
        {KINDS.map((k) => (
          <button key={k.value} type="button" className={`chip${kind === k.value ? ' chip--on' : ''}`} onClick={() => setKind(k.value)}>
            {k.label}
          </button>
        ))}
      </div>

      <table className="ds-table">
        <thead>
          <tr><th>Value</th><th>Usage</th><th title="margin / padding / gap">m / p / g</th><th>Status</th><th /></tr>
        </thead>
        <tbody>
          {visible.map((r) => (
            <tr key={r.px}>
              <td><strong>{r.px}px</strong></td>
              <td>
                <div className="ds-bar"><span style={{ width: `${Math.max(2, (r.count / max) * 100)}%` }} /></div>
                <small className="ds-muted">{r.count}×</small>
              </td>
              <td className="ds-muted">{r.margin} / {r.padding} / {r.gap}</td>
              <td>
                <span className={`badge ${KIND_BADGE[r.kind]}`}>{KIND_TEXT[r.kind]}</span>
                {r.near != null && <small className="ds-muted"> near {r.near}px</small>}
              </td>
              <td><ShowButton indexes={r.samples} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p className="ds-empty">No values in this group.</p>}
      {rows.length > INITIAL_COUNT && (
        <button type="button" className="btn btn--small btn--ghost" onClick={() => setShowAll(!showAll)}>
          {showAll ? 'Show fewer' : `Show all ${rows.length}`}
        </button>
      )}

      {spacing.containers.length > 0 && (
        <>
          <h3 className="ds-sub">Container widths (max-width)</h3>
          <div className="chips">
            {spacing.containers.slice(0, 8).map((c) => <span key={c.px} className="chip">{c.px}px ×{c.count}</span>)}
          </div>
        </>
      )}
      <p className="ds-muted ds-lede">
        Values are counted per element and property. “Possibly inconsistent” only means rare and 1px from a common value;
        custom spacing can be intentional.
      </p>
    </>
  );
}

function ShowButton({ indexes }) {
  const [state, setState] = useState('');
  async function handle() {
    setState('');
    try {
      const { found, visible } = await highlightDesign(indexes);
      if (found === 0) setState('gone');
      else if (visible === 0) setState('hidden');
    } catch {
      setState('error');
    }
  }
  return (
    <button type="button" className="btn btn--small btn--ghost" onClick={handle} title={state ? `Could not highlight (${state})` : 'Show an example on the page'}>
      {state ? '!' : 'Show'}
    </button>
  );
}
