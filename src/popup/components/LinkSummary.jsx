function Stat({ label, value, tone }) {
  return (
    <div className={`stat${tone ? ` stat--${tone}` : ''}`}>
      <span className="stat__value">{value}</span>
      <span className="stat__label">{label}</span>
    </div>
  );
}

export default function LinkSummary({ summary }) {
  return (
    <section className="summary" aria-label="Link summary">
      <Stat label="Links" value={summary.total} />
      <Stat label="Broken" value={summary.broken} tone={summary.broken ? 'bad' : ''} />
      <Stat label="Warnings" value={summary.warning} tone={summary.warning ? 'warn' : ''} />
      <Stat label="OK" value={summary.ok} tone={summary.ok ? 'good' : ''} />
    </section>
  );
}
