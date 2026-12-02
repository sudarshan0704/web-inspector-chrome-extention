import CopyButton from './CopyButton.jsx';

const px = (n) => `${+Number(n).toFixed(1)}px`;

export default function TypographySection({ typography }) {
  const { families, roles, sizes, weights, lineHeights } = typography;
  const maxSize = Math.max(...roles.map((r) => r.size), 1);

  return (
    <>
      <h3 className="ds-sub">Font families</h3>
      <ul className="ds-rows">
        {families.map((f) => (
          <li key={f.name} className="ds-row">
            <div className="ds-row__main">
              <strong>{f.name}</strong>
              {f.isIcon && <span className="badge">icon font</span>}
              <div className="ds-bar" title={`${Math.round(f.share * 100)}% of text`}>
                <span style={{ width: `${Math.max(2, f.share * 100)}%` }} />
              </div>
              <small className="ds-muted">{f.count} elements · {Math.round(f.share * 100)}% of text</small>
            </div>
            <CopyButton value={f.stack} label="Copy stack" title={f.stack} />
          </li>
        ))}
      </ul>

      <h3 className="ds-sub">Text hierarchy</h3>
      {roles.length === 0 ? (
        <p className="ds-empty">No text found.</p>
      ) : (
        <ul className="ds-rows">
          {roles.map((r) => (
            <li key={r.key} className="ds-row ds-row--hier">
              <div className="ds-row__main">
                <div className="ds-hier__head">
                  <strong>{r.label}</strong>
                  <span className="ds-muted">{r.tag} · {r.count}×</span>
                </div>
                <div className="ds-bar ds-bar--size"><span style={{ width: `${Math.max(3, (r.size / maxSize) * 100)}%` }} /></div>
                <small className="ds-muted">
                  {px(r.size)} · weight {r.weight} · line-height {r.lineHeight} · {r.family}
                  {r.sizeList.length > 1 && ` · also ${r.sizeList.filter((v) => v !== r.size).map(px).join(', ')}`}
                </small>
              </div>
            </li>
          ))}
        </ul>
      )}

      <h3 className="ds-sub">All font sizes</h3>
      <div className="chips">
        {sizes.map((s) => <span key={s.px} className="chip">{px(s.px)} ×{s.count}</span>)}
      </div>
      <h3 className="ds-sub">Weights and line heights</h3>
      <div className="chips">
        {weights.map((w) => <span key={w.weight} className="chip">{w.weight} ×{w.count}</span>)}
        {lineHeights.slice(0, 6).map((l) => <span key={l.value} className="chip">lh {l.value} ×{l.count}</span>)}
      </div>
    </>
  );
}
