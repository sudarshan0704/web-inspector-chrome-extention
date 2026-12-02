// Typography analysis: families, sizes, weights, the heading/body hierarchy, and basic checks.
// Pure function of the snapshot's `text` and `headings` data.

const ICON_FONT = /icon|awesome|glyph|material|symbols|fontello|dashicons|ionicons|feather|remix|boxicons|lucide|eicons/i;

export const ROLE_META = [
  { key: 'display', label: 'Display text', tag: 'not a heading tag' },
  { key: 'h1', label: 'Heading 1', tag: '<h1>' },
  { key: 'h2', label: 'Heading 2', tag: '<h2>' },
  { key: 'h3', label: 'Heading 3', tag: '<h3>' },
  { key: 'h4', label: 'Heading 4', tag: '<h4>' },
  { key: 'h5', label: 'Heading 5', tag: '<h5>' },
  { key: 'h6', label: 'Heading 6', tag: '<h6>' },
  { key: 'body', label: 'Body text', tag: 'p, li, td…' },
  { key: 'small', label: 'Small text', tag: '<small>' },
  { key: 'ui', label: 'Buttons & labels', tag: 'button, label' },
];

/** Key with the highest count in a { key: count } map. */
export function topKey(map = {}) {
  let best = null;
  let bestCount = -1;
  for (const [key, count] of Object.entries(map)) {
    if (count > bestCount) {
      best = key;
      bestCount = count;
    }
  }
  return best;
}

const px = (n) => `${+n.toFixed(1)}px`;

export function analyzeTypography(text, headings = []) {
  const totalChars = Object.values(text.families).reduce((sum, f) => sum + f.chars, 0) || 1;
  const families = Object.entries(text.families)
    .map(([name, f]) => ({ name, count: f.count, chars: f.chars, stack: f.stack, share: f.chars / totalChars, isIcon: ICON_FONT.test(name) }))
    .sort((a, b) => b.chars - a.chars);

  const sizes = Object.entries(text.sizes)
    .map(([size, v]) => ({ px: Number(size), count: v.count, chars: v.chars }))
    .sort((a, b) => b.px - a.px);
  const weights = Object.entries(text.weights)
    .map(([weight, count]) => ({ weight: Number(weight), count }))
    .sort((a, b) => a.weight - b.weight);
  const lineHeights = Object.entries(text.lineHeights)
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count);

  const roles = ROLE_META.filter((meta) => text.roles[meta.key]).map((meta) => {
    const data = text.roles[meta.key];
    return {
      ...meta,
      count: data.count,
      size: Number(topKey(data.sizes)),
      sizeList: Object.keys(data.sizes).map(Number).sort((a, b) => b - a),
      weight: Number(topKey(data.weights)),
      lineHeight: topKey(data.lineHeights),
      family: topKey(data.families),
    };
  });

  const bodyRole = roles.find((r) => r.key === 'body');
  const bodySize = bodyRole ? bodyRole.size : sizes.slice().sort((a, b) => b.chars - a.chars)[0]?.px ?? null;

  const findings = buildFindings({ families, sizes, weights, roles, bodyRole, bodySize, headings });
  return { families, sizes, weights, lineHeights, roles, bodySize, findings };
}

function buildFindings({ families, sizes, weights, roles, bodyRole, bodySize, headings }) {
  const out = [];
  const add = (area, severity, title, detail) => out.push({ area, severity, title, detail });

  // --- fonts, sizes, weights --------------------------------------------------------------
  const textFamilies = families.filter((f) => !f.isIcon);
  if (textFamilies.length > 3) {
    add('Typography', 'warning', `${textFamilies.length} different font families`,
      `${textFamilies.map((f) => f.name).slice(0, 6).join(', ')}. Most designs use 1–2 (plus a monospace for code).`);
  }
  if (sizes.length > 10) {
    add('Typography', 'warning', `${sizes.length} different font sizes`, 'A type scale usually needs 6–8 sizes. Check whether some are one-offs.');
  } else if (sizes.length > 8) {
    add('Typography', 'info', `${sizes.length} different font sizes`, 'Slightly more than a typical 6–8 step type scale.');
  }
  if (weights.length > 4) {
    add('Typography', 'info', `${weights.length} different font weights`, `Used: ${weights.map((w) => w.weight).join(', ')}. Most designs use 2–3.`);
  }
  const tiny = sizes.filter((s) => s.px < 12).reduce((sum, s) => sum + s.count, 0);
  if (tiny > 0) add('Typography', 'info', `${tiny} text element${tiny === 1 ? '' : 's'} under 12px`, 'Very small text can be hard to read.');

  if (bodySize != null) {
    if (bodySize < 14) add('Typography', 'warning', `Body text is ${px(bodySize)}`, 'Below 14px is usually uncomfortable to read.');
    else if (bodySize > 20) add('Typography', 'info', `Body text is ${px(bodySize)}`, 'Unusually large for body copy (16–18px is typical).');
  }
  const lh = bodyRole && Number(bodyRole.lineHeight);
  if (Number.isFinite(lh)) {
    if (lh < 1.2) add('Typography', 'warning', `Body line-height is ${lh}`, 'Tight line spacing hurts readability. 1.4–1.6 is typical for body text.');
    else if (lh > 1.9) add('Typography', 'info', `Body line-height is ${lh}`, 'Very loose line spacing. 1.4–1.6 is typical for body text.');
  }

  // --- heading hierarchy ------------------------------------------------------------------
  const levelSize = {};
  for (const r of roles) if (/^h[1-6]$/.test(r.key)) levelSize[Number(r.key[1])] = r.size;
  const levels = Object.keys(levelSize).map(Number).sort((a, b) => a - b);

  const h1Count = roles.find((r) => r.key === 'h1')?.count ?? 0;
  if (levels.length > 0 && h1Count === 0) add('Hierarchy', 'info', 'No <h1> on the page', 'Each page normally has one main heading.');
  if (h1Count > 1) add('Hierarchy', 'info', `${h1Count} <h1> elements`, 'Usually a page has a single <h1>.');

  for (let i = 0; i < levels.length - 1; i++) {
    const [a, b] = [levels[i], levels[i + 1]];
    if (levelSize[a] < levelSize[b]) {
      add('Hierarchy', 'warning', `<h${a}> (${px(levelSize[a])}) is smaller than <h${b}> (${px(levelSize[b])})`,
        'Higher-level headings should look more prominent than lower-level ones.');
    } else if (levelSize[a] === levelSize[b]) {
      add('Hierarchy', 'info', `<h${a}> and <h${b}> are both ${px(levelSize[a])}`, 'Equal sizes make the heading levels hard to tell apart (weight or color may still differ).');
    }
  }
  const skipped = new Set();
  for (let i = 1; i < headings.length; i++) {
    const [prev, cur] = [Number(headings[i - 1][1]), Number(headings[i][1])];
    if (cur > prev + 1) skipped.add(`h${prev} → h${cur}`);
  }
  if (skipped.size > 0) add('Hierarchy', 'info', 'Heading levels are skipped', `${[...skipped].slice(0, 4).join(', ')}. Skipping levels hurts document structure and accessibility.`);

  for (const r of roles) {
    if (/^h[1-6]$/.test(r.key) && r.sizeList.length >= 3) {
      add('Hierarchy', 'info', `<${r.key}> appears at ${r.sizeList.length} different sizes`, `${r.sizeList.map(px).join(', ')}. Same-level headings usually share one style.`);
    }
  }
  const display = roles.find((r) => r.key === 'display');
  if (display) {
    add('Hierarchy', 'info', display.count === 1 ? '1 large text element is not a heading' : `${display.count} large text elements are not headings`, 'Big text in <div>/<span> (32px or more) carries no heading semantics for screen readers or search engines.');
  }
  return out;
}
