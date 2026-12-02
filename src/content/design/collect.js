// Reads computed styles of each rendered element and aggregates them into counters.
// The result is a small JSON "snapshot" (counts, not per-element records), so it stays
// cheap to send to the popup even for huge pages. All judging happens later in the popup.
import { parseColor, toHex, compositeOver, contrastRatio } from '../../utils/design/color.js';

const WHITE = { r: 255, g: 255, b: 255, a: 1 }; // browsers paint the canvas white by default
const SIDES = ['Top', 'Right', 'Bottom', 'Left'];
const BODY_TAGS = new Set(['p', 'li', 'td', 'th', 'dd', 'dt', 'blockquote', 'figcaption']);
const MAX_CONTRAST_GROUPS = 40;
const MAX_SPACING_VALUE = 200; // larger values are layout offsets, not spacing choices

const bump = (obj, key, by = 1) => {
  obj[key] = (obj[key] || 0) + by;
};

// ---- color normalisation ---------------------------------------------------------------
let canvasContext = null;
const colorCache = new Map();

/** Computed colors are usually rgb()/rgba(); for oklch(), color-mix() etc. fall back to a canvas. */
function readColor(value) {
  if (colorCache.has(value)) return colorCache.get(value);
  let color = parseColor(value);
  if (!color) {
    try {
      canvasContext ||= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      canvasContext.clearRect(0, 0, 1, 1);
      canvasContext.fillStyle = '#000';
      canvasContext.fillStyle = value;
      canvasContext.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = canvasContext.getImageData(0, 0, 1, 1).data;
      color = { r, g, b, a: Math.round((a / 255) * 100) / 100 };
    } catch {
      color = null;
    }
  }
  colorCache.set(value, color);
  return color;
}

// ---- text helpers ----------------------------------------------------------------------
function firstFamily(fontFamily) {
  const m = /^\s*(?:"([^"]+)"|'([^']+)'|([^,]+))/.exec(fontFamily || '');
  return m ? (m[1] || m[2] || m[3]).trim() : 'unknown';
}

function ownTextLength(el) {
  let chars = 0;
  for (const node of el.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) chars += node.nodeValue.trim().length;
  }
  return chars;
}

function lineHeightValue(style) {
  if (style.lineHeight === 'normal') return 'normal';
  const ratio = parseFloat(style.lineHeight) / parseFloat(style.fontSize);
  return Number.isFinite(ratio) ? String(Math.round(ratio * 100) / 100) : 'normal';
}

/** Role comes from the semantic tag first. A big <div> is never promoted to a heading. */
function roleFor(el, size) {
  const tag = el.tagName.toLowerCase();
  if (/^h[1-6]$/.test(tag)) return tag;
  if (tag === 'button' || tag === 'label' || tag === 'summary' || el.getAttribute('role') === 'button') return 'ui';
  if (tag === 'small') return 'small';
  if (BODY_TAGS.has(tag)) return 'body';
  return size >= 32 ? 'display' : 'other';
}

// ---- the collector ---------------------------------------------------------------------
export function createCollector() {
  const registry = []; // elements the popup can ask us to highlight, referenced by index
  const bgCache = new Map();

  const text = { families: {}, sizes: {}, weights: {}, lineHeights: {}, roles: {} };
  const colors = { text: {}, background: {}, border: {} };
  const spacing = { values: {}, containers: {} };
  const headings = [];
  const contrastGroups = new Map();
  const contrastStats = { checked: 0, unknown: 0, failed: 0 };

  const sample = (el) => registry.push(el) - 1;

  function addColor(bucket, color) {
    const key = toHex(color);
    const entry = (bucket[key] ||= { count: 0, rgba: [color.r, color.g, color.b, Math.round(color.a * 100) / 100] });
    entry.count += 1;
  }

  /** The color actually behind an element: walk up, blending translucent layers. null = unknown (image/gradient). */
  function effectiveBackground(el) {
    if (bgCache.has(el)) return bgCache.get(el);
    const root = el.getRootNode();
    const parent = el.parentElement || (root instanceof ShadowRoot ? root.host : null);
    const below = parent ? effectiveBackground(parent) : WHITE;
    const style = getComputedStyle(el);
    let result;
    if (style.backgroundImage !== 'none') {
      result = null;
    } else {
      const own = readColor(style.backgroundColor);
      if (!own || own.a === 0) result = below;
      else if (own.a >= 1) result = own;
      else result = below ? compositeOver(own, below) : null;
    }
    bgCache.set(el, result);
    return result;
  }

  function addSpacing(px, kind, el, seen) {
    const value = Math.round(px * 2) / 2; // half-pixel precision removes sub-pixel noise
    if (value <= 0 || value > MAX_SPACING_VALUE) return;
    const mark = `${kind}:${value}`;
    if (seen.has(mark)) return; // count each element once per property type
    seen.add(mark);
    const entry = (spacing.values[value] ||= { margin: 0, padding: 0, gap: 0, samples: [] });
    entry[kind] += 1;
    if (entry.samples.length < 3) entry.samples.push(sample(el));
  }

  function readSpacing(el, style, rect) {
    const seen = new Set();
    const inline = style.display === 'inline'; // vertical padding/margin have no layout effect on inline boxes
    const padding = SIDES.map((s) => parseFloat(style[`padding${s}`]));
    const margin = SIDES.map((s) => parseFloat(style[`margin${s}`]));

    padding.forEach((px, i) => {
      if (!(inline && i % 2 === 0)) addSpacing(px, 'padding', el, seen);
    });

    // margin: 0 auto resolves to equal px values on both sides; those are centring, not spacing
    const parentWidth = el.parentElement?.clientWidth ?? 0;
    const centred = margin[1] > 0 && margin[1] === margin[3] && Math.abs(parentWidth - rect.width - margin[1] * 2) < 2;
    margin.forEach((px, i) => {
      const vertical = i % 2 === 0;
      if (inline && vertical) return;
      if (centred && !vertical) return;
      addSpacing(px, 'margin', el, seen);
    });

    if (/flex|grid/.test(style.display)) {
      for (const value of [style.rowGap, style.columnGap]) {
        if (value !== 'normal') addSpacing(parseFloat(value), 'gap', el, seen);
      }
    }
    if (style.maxWidth.endsWith('px')) {
      const max = Math.round(parseFloat(style.maxWidth));
      if (max >= 320) bump(spacing.containers, max);
    }
  }

  function readText(el, style, chars) {
    const size = Math.round(parseFloat(style.fontSize) * 10) / 10;
    const weight = String(Number(style.fontWeight) || (style.fontWeight === 'bold' ? 700 : 400));
    const family = firstFamily(style.fontFamily);
    const lineHeight = lineHeightValue(style);
    const role = roleFor(el, size);

    const fam = (text.families[family] ||= { count: 0, chars: 0, stack: style.fontFamily });
    fam.count += 1;
    fam.chars += chars;
    const sz = (text.sizes[size] ||= { count: 0, chars: 0 });
    sz.count += 1;
    sz.chars += chars;
    bump(text.weights, weight);
    bump(text.lineHeights, lineHeight);

    const r = (text.roles[role] ||= { count: 0, sizes: {}, weights: {}, lineHeights: {}, families: {} });
    r.count += 1;
    bump(r.sizes, size);
    bump(r.weights, weight);
    bump(r.lineHeights, lineHeight);
    bump(r.families, family);
    if (/^h[1-6]$/.test(role) && headings.length < 300) headings.push(role);

    const fg = readColor(style.color);
    if (!fg) return;
    addColor(colors.text, fg);

    // WCAG contrast: text color vs the color actually behind it
    const behind = effectiveBackground(el);
    if (!behind) {
      contrastStats.unknown += 1;
      return;
    }
    const solidFg = fg.a < 1 ? compositeOver(fg, behind) : fg;
    const ratio = contrastRatio(solidFg, behind);
    const large = size >= 24 || (size >= 18.66 && Number(weight) >= 700);
    const required = large ? 3 : 4.5;
    contrastStats.checked += 1;
    if (ratio >= required) return;
    contrastStats.failed += 1;
    const key = `${toHex(solidFg)}|${toHex(behind)}|${large}`;
    let group = contrastGroups.get(key);
    if (!group) {
      group = {
        fg: toHex(solidFg),
        bg: toHex(behind),
        ratio: Math.round(ratio * 100) / 100,
        large,
        required,
        count: 0,
        samples: [],
        sampleText: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40),
      };
      contrastGroups.set(key, group);
    }
    group.count += 1;
    if (group.samples.length < 3) group.samples.push(sample(el));
  }

  function onElement(el, style, rect) {
    const bg = readColor(style.backgroundColor);
    if (bg && bg.a > 0) addColor(colors.background, bg);

    for (const side of SIDES) {
      const width = parseFloat(style[`border${side}Width`]);
      const borderStyle = style[`border${side}Style`];
      if (width > 0 && borderStyle !== 'none' && borderStyle !== 'hidden') {
        const c = readColor(style[`border${side}Color`]);
        if (c && c.a > 0) addColor(colors.border, c);
        break; // count the element once, not once per side
      }
    }

    readSpacing(el, style, rect);

    const chars = ownTextLength(el);
    if (chars > 0) readText(el, style, chars);
  }

  function snapshot() {
    const contrast = [...contrastGroups.values()].sort((a, b) => b.count - a.count).slice(0, MAX_CONTRAST_GROUPS);
    return { text, colors, spacing, headings, contrast, contrastStats };
  }

  return { onElement, snapshot, registry };
}
