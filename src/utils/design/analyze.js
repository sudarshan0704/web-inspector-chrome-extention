// Turns the raw snapshot from the content script into a report the UI and Design.md can use.
import { analyzeTypography } from './typography.js';
import { analyzeColors } from './palette.js';
import { analyzeSpacing } from './spacing.js';

const SEVERITY_ORDER = { warning: 0, info: 1 };
const AREA_ORDER = { Color: 0, Typography: 1, Hierarchy: 2, Spacing: 3 };

export function analyzeDesign(snapshot) {
  const typography = analyzeTypography(snapshot.text, snapshot.headings);
  const colors = analyzeColors(snapshot.colors, snapshot.contrast, snapshot.contrastStats);
  const spacing = analyzeSpacing(snapshot.spacing);

  const findings = [...typography.findings, ...colors.findings, ...spacing.findings]
    .map((f, i) => ({ ...f, id: `f${i}` }))
    .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || AREA_ORDER[a.area] - AREA_ORDER[b.area]);

  return {
    meta: snapshot.meta,
    typography,
    colors,
    spacing,
    findings,
    counts: {
      warning: findings.filter((f) => f.severity === 'warning').length,
      info: findings.filter((f) => f.severity === 'info').length,
    },
  };
}
