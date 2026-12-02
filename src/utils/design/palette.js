// Color analysis: lists by category, near-duplicate detection, likely brand colors, contrast findings.
import { deltaE, saturationLightness, toRgbString } from './color.js';

const NEAR_DUPLICATE_DELTA_E = 3;
const DISTINCT_BRAND_DELTA_E = 12;

const asColor = (rgba) => ({ r: rgba[0], g: rgba[1], b: rgba[2], a: rgba[3] });

function toList(bucket = {}) {
  return Object.entries(bucket)
    .map(([hex, v]) => ({ hex, rgb: toRgbString(asColor(v.rgba)), count: v.count, alpha: v.rgba[3], color: asColor(v.rgba) }))
    .sort((a, b) => b.count - a.count);
}

export function analyzeColors(colors, contrast = [], contrastStats = { checked: 0, unknown: 0, failed: 0 }) {
  const text = toList(colors.text);
  const background = toList(colors.background);
  const border = toList(colors.border);

  // Merge all categories to look at the palette as a whole.
  const merged = new Map();
  for (const item of [...text, ...background, ...border]) {
    const existing = merged.get(item.hex);
    if (existing) existing.count += item.count;
    else merged.set(item.hex, { ...item });
  }
  const all = [...merged.values()].sort((a, b) => b.count - a.count);
  const opaque = all.filter((c) => c.alpha === 1);

  // Near-duplicates: shades closer than ΔE 3 are visually the same color. Original values are kept.
  const clusters = [];
  for (const color of opaque) {
    const home = clusters.find((cl) => deltaE(cl.leader.color, color.color) < NEAR_DUPLICATE_DELTA_E);
    if (home) home.members.push(color);
    else clusters.push({ leader: color, members: [color] });
  }
  const similarGroups = clusters.filter((c) => c.members.length > 1);
  const redundant = similarGroups.reduce((sum, c) => sum + c.members.length - 1, 0);

  const usedOnce = all.filter((c) => c.count === 1).length;

  // Likely brand/accent colors (INFERRED): saturated, not near-white/black, most used, visually distinct.
  const brand = [];
  for (const c of opaque) {
    const { s, l } = saturationLightness(c.color);
    if (s < 0.3 || l < 0.15 || l > 0.9) continue;
    if (brand.some((b) => deltaE(b.color, c.color) < DISTINCT_BRAND_DELTA_E)) continue;
    brand.push(c);
    if (brand.length === 3) break;
  }

  const findings = [];
  const add = (severity, title, detail, indexes) => findings.push({ area: 'Color', severity, title, detail, indexes });

  if (contrastStats.failed > 0) {
    const worst = contrast.slice(0, 3)
      .map((g) => `${g.fg} on ${g.bg} is ${g.ratio}:1 (needs ${g.required}:1), ${g.count}×`)
      .join(' · ');
    const n = contrastStats.failed;
    add('warning', `${n} text element${n === 1 ? ' has' : 's have'} low contrast`,
      `${worst}. Checked ${contrastStats.checked} text elements against WCAG AA (${contrastStats.unknown} on images or gradients were skipped).`,
      contrast.flatMap((g) => g.samples).slice(0, 12));
  }
  if (redundant >= 3) {
    const example = similarGroups[0].members.slice(0, 3).map((m) => m.hex).join(', ');
    add('info', `${redundant} colors are almost identical to another`, `Example: ${example}. Near-duplicate shades often come from copy-pasted values instead of one shared token.`);
  }
  if (usedOnce >= 5) {
    add('info', `${usedOnce} colors are used only once`, 'One-off colors can be intentional, but many of them suggest the palette is not systematic.');
  }

  return {
    text, background, border, brand, similarGroups, redundant, usedOnce,
    distinct: all.length,
    contrast: { ...contrastStats, groups: contrast },
    findings,
  };
}
