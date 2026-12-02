/** Collapsible section built on the native <details> element (no state needed). */
export default function Section({ title, badge, defaultOpen = false, children }) {
  return (
    <details className="ds-section" open={defaultOpen}>
      <summary>
        <span>{title}</span>
        {badge != null && <span className="badge">{badge}</span>}
      </summary>
      <div className="ds-section__body">{children}</div>
    </details>
  );
}
