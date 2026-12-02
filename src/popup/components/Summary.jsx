import { formatBytes } from '../../utils/format.js';

function Stat({ label, value, tone }) {
  return (
    <div className={`stat${tone ? ` stat--${tone}` : ''}`}>
      <span className="stat__value">{value}</span>
      <span className="stat__label">{label}</span>
    </div>
  );
}

export default function Summary({ summary }) {
  return (
    <section className="summary" aria-label="Summary">
      <Stat label="Images" value={summary.total} />
      <Stat label="Total size" value={formatBytes(summary.totalBytes)} />
      <Stat label="Over 500 KB" value={summary.large} tone={summary.large ? 'warn' : ''} />
      <Stat label="Failed" value={summary.failed} tone={summary.failed ? 'bad' : ''} />
    </section>
  );
}
