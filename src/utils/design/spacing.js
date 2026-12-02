// Spacing analysis: which values the site uses, which look like deliberate tokens,
// and which are probably "off by a pixel". Unusual values are NOT automatically errors.

const COMMON_MIN_COUNT = 5;
const COMMON_MIN_SHARE = 0.02;
const NEAR_PX = 1;

const fmt = (n) => `${n}px`;

/** Smallest base unit (8 or 4) that most (>= 60%) of the weighted usage sits on, else null. */
export function detectBaseUnit(rows) {
  const total = rows.reduce((s, r) => s + r.count, 0);
  if (total === 0) return null;
  for (const base of [8, 4]) {
    const on = rows.filter((r) => r.px % base === 0).reduce((s, r) => s + r.count, 0);
    if (on / total >= 0.6) return base;
  }
  return null;
}

/**
 * @param spacing snapshot.spacing = { values: { "16": {margin,padding,gap,samples} }, containers: { "1200": n } }
 */
export function analyzeSpacing(spacing) {
  const rows = Object.entries(spacing.values).map(([key, v]) => ({
    px: Number(key),
    count: v.margin + v.padding + v.gap,
    margin: v.margin,
    padding: v.padding,
    gap: v.gap,
    samples: v.samples,
  }));
  const total = rows.reduce((s, r) => s + r.count, 0);
  const threshold = Math.max(COMMON_MIN_COUNT, Math.ceil(total * COMMON_MIN_SHARE));
  const base = detectBaseUnit(rows);

  const common = rows.filter((r) => r.count >= threshold);
  const commonValues = common.map((r) => r.px).sort((a, b) => a - b);

  for (const row of rows) {
    row.near = null;
    if (row.count >= threshold) {
      row.kind = 'common';
      continue;
    }
    // Rare AND within 1px of a common token (or of a multiple of the base unit) = possibly off by a pixel.
    const token = commonValues.find((v) => v !== row.px && Math.abs(v - row.px) <= NEAR_PX);
    const multiple = base && row.px % base !== 0 ? Math.round(row.px / base) * base : null;
    if (token != null) {
      row.kind = 'inconsistent';
      row.near = token;
    } else if (multiple && multiple >= base && Math.abs(multiple - row.px) <= NEAR_PX) {
      row.kind = 'inconsistent';
      row.near = multiple;
    } else {
      row.kind = 'custom';
    }
  }
  rows.sort((a, b) => b.count - a.count || a.px - b.px);

  const containers = Object.entries(spacing.containers)
    .map(([width, count]) => ({ px: Number(width), count }))
    .sort((a, b) => b.count - a.count);

  const findings = [];
  const odd = rows.filter((r) => r.kind === 'inconsistent');
  if (odd.length > 0) {
    const list = odd.slice(0, 5).map((r) => `${fmt(r.px)} (${r.count}×, close to ${fmt(r.near)})`).join(', ');
    findings.push({
      area: 'Spacing',
      severity: odd.length >= 3 ? 'warning' : 'info',
      title: odd.length > 1 ? `${odd.length} spacing values sit 1px away from a common value` : '1 spacing value sits 1px away from a common value',
      detail: `${list}. These may be typos (15px instead of 16px) or intentional; worth a quick look.`,
      indexes: odd.slice(0, 4).flatMap((r) => r.samples.slice(0, 2)),
    });
  }
  if (base == null && rows.length >= 10) {
    findings.push({
      area: 'Spacing',
      severity: 'info',
      title: 'No consistent spacing scale detected',
      detail: `${rows.length} different spacing values and no 4px/8px grid dominates. That is fine for custom layouts, but a scale makes spacing easier to maintain.`,
    });
  }

  return { rows, total, threshold, base, commonValues, containers, findings };
}
