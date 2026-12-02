import { useState } from 'react';
import CopyButton from './CopyButton.jsx';

const INITIAL_COUNT = 12;

function Swatch({ color }) {
  return (
    <div className="ds-swatch">
      <span className="ds-swatch__chip" style={{ background: color.rgb }} aria-hidden="true" />
      <div className="ds-swatch__info">
        <code>{color.hex}</code>
        <small className="ds-muted">{color.count}× · {color.rgb}</small>
      </div>
      <CopyButton value={color.hex} label="Copy" />
    </div>
  );
}

function Group({ title, list }) {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? list : list.slice(0, INITIAL_COUNT);
  return (
    <>
      <h3 className="ds-sub">{title} <span className="ds-muted">({list.length})</span></h3>
      {list.length === 0 ? <p className="ds-empty">None detected.</p> : <div className="ds-swatches">{visible.map((c) => <Swatch key={c.hex} color={c} />)}</div>}
      {list.length > INITIAL_COUNT && (
        <button type="button" className="btn btn--small btn--ghost" onClick={() => setShowAll(!showAll)}>
          {showAll ? 'Show fewer' : `Show all ${list.length}`}
        </button>
      )}
    </>
  );
}

export default function ColorsSection({ colors }) {
  return (
    <>
      {colors.brand.length > 0 && (
        <>
          <h3 className="ds-sub">Likely brand / accent colors <span className="ds-muted">(inferred)</span></h3>
          <div className="ds-swatches">{colors.brand.map((c) => <Swatch key={c.hex} color={c} />)}</div>
        </>
      )}
      <Group title="Text colors" list={colors.text} />
      <Group title="Background colors" list={colors.background} />
      <Group title="Border colors" list={colors.border} />
      {colors.similarGroups.length > 0 && (
        <>
          <h3 className="ds-sub">Near-identical shades</h3>
          <ul className="ds-rows">
            {colors.similarGroups.slice(0, 6).map((g) => (
              <li key={g.leader.hex} className="ds-row">
                <div className="ds-row__main">
                  <div className="ds-dots">
                    {g.members.map((m) => <span key={m.hex} className="ds-swatch__chip ds-swatch__chip--sm" style={{ background: m.rgb }} title={m.hex} />)}
                  </div>
                  <small className="ds-muted">{g.members.map((m) => `${m.hex} (${m.count})`).join(', ')}</small>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
