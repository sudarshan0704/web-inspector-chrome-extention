import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseColor, toHex, toRgbString, contrastRatio, compositeOver, deltaE } from '../src/utils/design/color.js';
import { analyzeTypography } from '../src/utils/design/typography.js';
import { analyzeColors } from '../src/utils/design/palette.js';
import { analyzeSpacing, detectBaseUnit } from '../src/utils/design/spacing.js';
import { analyzeDesign } from '../src/utils/design/analyze.js';
import { buildDesignMd, buildTokens } from '../src/utils/design/markdown.js';

// ---- color ----------------------------------------------------------------------------
test('parseColor handles hex, rgb, rgba, color(srgb) and transparent', () => {
  assert.deepEqual(parseColor('#fff'), { r: 255, g: 255, b: 255, a: 1 });
  assert.deepEqual(parseColor('#1a2b3c'), { r: 26, g: 43, b: 60, a: 1 });
  assert.deepEqual(parseColor('rgb(10, 20, 30)'), { r: 10, g: 20, b: 30, a: 1 });
  assert.deepEqual(parseColor('rgba(10, 20, 30, 0.5)'), { r: 10, g: 20, b: 30, a: 0.5 });
  assert.deepEqual(parseColor('rgb(10 20 30 / 50%)'), { r: 10, g: 20, b: 30, a: 0.5 });
  assert.deepEqual(parseColor('color(srgb 1 0 0)'), { r: 255, g: 0, b: 0, a: 1 });
  assert.equal(parseColor('transparent').a, 0);
  assert.equal(parseColor('oklch(0.5 0.1 200)'), null);
});

test('hex and rgb string output', () => {
  assert.equal(toHex({ r: 37, g: 99, b: 235, a: 1 }), '#2563eb');
  assert.equal(toHex({ r: 0, g: 0, b: 0, a: 0.5 }), '#00000080');
  assert.equal(toRgbString({ r: 1, g: 2, b: 3, a: 1 }), 'rgb(1, 2, 3)');
  assert.equal(toRgbString({ r: 1, g: 2, b: 3, a: 0.5 }), 'rgba(1, 2, 3, 0.5)');
});

test('WCAG contrast matches known values', () => {
  const black = { r: 0, g: 0, b: 0, a: 1 };
  const white = { r: 255, g: 255, b: 255, a: 1 };
  assert.equal(Math.round(contrastRatio(black, white)), 21);
  const grey777 = parseColor('#777777');
  assert.ok(contrastRatio(grey777, white) < 4.5, '#777 on white fails AA (4.48)');
  assert.ok(contrastRatio(parseColor('#767676'), white) >= 4.5, '#767676 on white passes AA');
});

test('compositeOver and deltaE', () => {
  const half = compositeOver({ r: 0, g: 0, b: 0, a: 0.5 }, { r: 255, g: 255, b: 255, a: 1 });
  assert.deepEqual([half.r, half.a], [128, 1]);
  assert.ok(deltaE(parseColor('#ffffff'), parseColor('#fefefe')) < 3);
  assert.ok(deltaE(parseColor('#ffffff'), parseColor('#000000')) > 50);
});

// ---- typography -----------------------------------------------------------------------
const role = (size, count = 1, extra = {}) => ({ count, sizes: { [size]: count }, weights: { 400: count }, lineHeights: { 1.5: count }, families: { Inter: count }, ...extra });
const baseText = (roles, families = { Inter: { count: 10, chars: 500, stack: 'Inter, sans-serif' } }) => ({
  families,
  sizes: Object.fromEntries(Object.values(roles).flatMap((r) => Object.entries(r.sizes)).map(([s, n]) => [s, { count: n, chars: n * 10 }])),
  weights: { 400: 10, 700: 4 },
  lineHeights: { 1.5: 10 },
  roles,
});

test('typography: healthy hierarchy produces no warnings', () => {
  const t = analyzeTypography(baseText({ h1: role(40), h2: role(28), h3: role(20), body: role(16, 8) }), ['h1', 'h2', 'h3']);
  assert.equal(t.bodySize, 16);
  assert.deepEqual(t.findings.filter((f) => f.severity === 'warning'), []);
});

test('typography: H1 smaller than H2, skipped levels, many fonts and sizes are flagged', () => {
  const families = Object.fromEntries(['A', 'B', 'C', 'D', 'Font Awesome 6'].map((n) => [n, { count: 2, chars: 20, stack: n }]));
  const roles = { h1: role(20), h2: role(32), h4: role(18), body: role(12, 5, { lineHeights: { 1.0: 5 } }) };
  const t = analyzeTypography({ ...baseText(roles, families), sizes: Object.fromEntries([10, 11, 12, 13, 14, 15, 16, 18, 20, 24, 32].map((s) => [s, { count: 1, chars: 5 }])) }, ['h1', 'h2', 'h4']);
  const titles = t.findings.map((f) => f.title).join(' | ');
  assert.match(titles, /4 different font families/); // icon font excluded
  assert.match(titles, /<h1> \(20px\) is smaller than <h2> \(32px\)/);
  assert.match(titles, /11 different font sizes/);
  assert.match(titles, /Body text is 12px/);
  assert.match(titles, /Body line-height is 1/);
  assert.match(t.findings.find((f) => f.title === 'Heading levels are skipped').detail, /h2 → h4/);
});

test('typography: large non-heading text is reported but never treated as a heading', () => {
  const t = analyzeTypography(baseText({ display: role(64), body: role(16, 5) }), []);
  assert.ok(t.findings.some((f) => /not a heading|not headings/.test(f.title)));
  assert.equal(t.roles.find((r) => r.key === 'display').label, 'Display text');
  assert.equal(t.roles.some((r) => r.key === 'h1'), false);
});

// ---- colors ---------------------------------------------------------------------------
const entry = (r, g, b, count, a = 1) => ({ count, rgba: [r, g, b, a] });

test('palette: near-duplicates, one-offs, brand inference and contrast finding', () => {
  const colors = {
    text: { '#111111': entry(17, 17, 17, 50), '#777777': entry(119, 119, 119, 9) },
    background: { '#ffffff': entry(255, 255, 255, 30), '#fefefe': entry(254, 254, 254, 4), '#fdfdfd': entry(253, 253, 253, 3), '#fcfcfc': entry(252, 252, 252, 2), '#2563eb': entry(37, 99, 235, 12) },
    border: { '#e5e5e5': entry(229, 229, 229, 6), '#e6e6e6': entry(230, 230, 230, 1), '#abcdef': entry(171, 205, 239, 1), '#fedcba': entry(254, 220, 186, 1), '#123456': entry(18, 52, 86, 1), '#654321': entry(101, 67, 33, 1) },
  };
  const contrast = [{ fg: '#777777', bg: '#ffffff', ratio: 4.48, large: false, required: 4.5, count: 9, samples: [1, 2], sampleText: 'x' }];
  const p = analyzeColors(colors, contrast, { checked: 59, unknown: 2, failed: 9 });
  assert.equal(p.brand[0].hex, '#2563eb');
  assert.ok(p.redundant >= 3);
  assert.ok(p.usedOnce >= 5);
  const titles = p.findings.map((f) => f.title);
  assert.ok(titles.includes('9 text elements have low contrast'));
  assert.deepEqual(p.findings.find((f) => f.severity === 'warning').indexes, [1, 2]);
  assert.equal(p.text[0].hex, '#111111'); // sorted by usage
});

// ---- spacing --------------------------------------------------------------------------
const sp = (margin, padding, gap = 0) => ({ margin, padding, gap, samples: [0] });

test('spacing: detects 8px grid and classifies common / custom / possibly inconsistent', () => {
  const spacing = {
    values: { 8: sp(40, 60), 16: sp(80, 90), 24: sp(30, 20), 32: sp(20, 10), 15: sp(1, 1), 7: sp(0, 1), 100: sp(1, 1), 13: sp(1, 0) },
    containers: { 1200: 3, 960: 1 },
  };
  const s = analyzeSpacing(spacing);
  assert.equal(s.base, 8);
  const kind = (px) => s.rows.find((r) => r.px === px);
  assert.equal(kind(16).kind, 'common');
  assert.equal(kind(15).kind, 'inconsistent');
  assert.equal(kind(15).near, 16);
  assert.equal(kind(7).near, 8);
  assert.equal(kind(100).kind, 'custom', 'unusual but not near a token: not an error');
  assert.equal(kind(13).kind, 'custom', '13 is 3px from the grid, not flagged');
  assert.ok(s.findings.some((f) => /1px away/.test(f.title)));
  assert.equal(s.containers[0].px, 1200);
});

test('spacing: no dominant grid gives an informational finding only', () => {
  const values = Object.fromEntries([5, 9, 11, 13, 17, 19, 21, 23, 27, 29].map((n) => [n, sp(10, 10)]));
  const s = analyzeSpacing({ values, containers: {} });
  assert.equal(s.base, null);
  assert.ok(s.findings.every((f) => f.severity === 'info'));
  assert.equal(detectBaseUnit([]), null);
});

// ---- report + markdown ----------------------------------------------------------------
const snapshot = {
  meta: { url: 'https://example.com/', title: 'Example | Site', viewport: { width: 1280, height: 720 }, rootFontSize: 16, elementsInspected: 120, elementsTotal: 130, sampled: false },
  text: baseText({ h1: role(40), h2: role(28), body: role(16, 8) }),
  headings: ['h1', 'h2'],
  colors: {
    text: { '#111111': entry(17, 17, 17, 50) },
    background: { '#ffffff': entry(255, 255, 255, 30), '#2563eb': entry(37, 99, 235, 12) },
    border: { '#e5e5e5': entry(229, 229, 229, 6) },
  },
  contrast: [],
  contrastStats: { checked: 50, unknown: 0, failed: 0 },
  spacing: { values: { 8: sp(40, 60), 16: sp(80, 90), 24: sp(30, 20) }, containers: { 1200: 2 } },
};

test('analyzeDesign merges findings and sorts warnings first', () => {
  const report = analyzeDesign({ ...snapshot, text: baseText({ h1: role(20), h2: role(32), body: role(16, 8) }) });
  assert.equal(report.findings[0].severity, 'warning');
  assert.ok(report.counts.warning >= 1);
  assert.ok(report.findings.every((f) => f.id));
});

test('Design.md has every section, escapes table cells and labels inferred content', () => {
  const md = buildDesignMd(analyzeDesign(snapshot), new Date('2026-01-15T10:00:00Z'));
  for (const heading of ['# Website Design System', '## 1. Overview', '## 2. Typography', '## 3. Color Palette', '## 4. Spacing System', '## 5. Design Checks', '## 6. Suggested Design Tokens (inferred)']) {
    assert.ok(md.includes(heading), `missing ${heading}`);
  }
  assert.ok(md.includes('**Analysis date:** 2026-01-15'));
  assert.ok(md.includes('`#2563eb`'));
  assert.ok(md.includes('(inferred)'));
  assert.ok(md.includes('--font-size-h1: 40px;'));
  assert.ok(md.endsWith('\n'));
  assert.ok(!md.includes('Example | Site |'), 'pipes in cells must be escaped');
});

test('tokens: only solid colors, spacing names have no dots', () => {
  const report = analyzeDesign({ ...snapshot, spacing: { values: { 4.5: sp(40, 60), 16: sp(80, 90) }, containers: {} } });
  const css = buildTokens(report);
  assert.ok(css.startsWith(':root {'));
  assert.ok(css.includes('--spacing-4-5: 4.5px;'));
  assert.ok(css.includes('--color-text: #111111;'));
  assert.ok(css.includes('--color-accent: #2563eb;'));
});
