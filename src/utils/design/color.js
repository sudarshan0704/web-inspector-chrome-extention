// Pure color helpers (no DOM). Used by the content script (to normalise computed colors)
// and by the popup (contrast, similarity, display strings).

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

function channel(token) {
  const t = token.trim();
  return t.endsWith('%') ? parseFloat(t) * 2.55 : parseFloat(t);
}

function alphaOf(token) {
  if (token == null || token === '') return 1;
  return token.endsWith('%') ? parseFloat(token) / 100 : parseFloat(token);
}

/** Parse #hex, rgb()/rgba(), color(srgb …) and "transparent" into {r,g,b,a} (0–255, a 0–1). */
export function parseColor(input) {
  if (typeof input !== 'string') return null;
  const s = input.trim().toLowerCase();
  if (s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };

  let m = /^#([0-9a-f]{3,8})$/.exec(s);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
      a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1,
    };
  }

  m = /^rgba?\(\s*([^\s,/)]+)[\s,]+([^\s,/)]+)[\s,]+([^\s,/)]+)(?:\s*[,/]\s*([^\s)]+))?\s*\)$/.exec(s);
  if (m) {
    const [r, g, b] = [m[1], m[2], m[3]].map((t) => clamp(Math.round(channel(t)), 0, 255));
    const a = clamp(alphaOf(m[4]), 0, 1);
    return [r, g, b, a].some(Number.isNaN) ? null : { r, g, b, a };
  }

  m = /^color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.%]+))?\s*\)$/.exec(s);
  if (m) {
    const [r, g, b] = [m[1], m[2], m[3]].map((t) => clamp(Math.round(parseFloat(t) * 255), 0, 255));
    return { r, g, b, a: clamp(alphaOf(m[4]), 0, 1) };
  }
  return null;
}

const hex2 = (n) => Math.round(n).toString(16).padStart(2, '0');

/** "#rrggbb", or "#rrggbbaa" when translucent. Used as the canonical key for a color. */
export function toHex({ r, g, b, a = 1 }) {
  return `#${hex2(r)}${hex2(g)}${hex2(b)}${a < 1 ? hex2(a * 255) : ''}`;
}

export function toRgbString({ r, g, b, a = 1 }) {
  return a < 1 ? `rgba(${r}, ${g}, ${b}, ${+a.toFixed(2)})` : `rgb(${r}, ${g}, ${b})`;
}

/** Paint `fg` (maybe translucent) over `bg`. */
export function compositeOver(fg, bg) {
  const a = fg.a + bg.a * (1 - fg.a);
  if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
  const mix = (f, b2) => Math.round((f * fg.a + b2 * bg.a * (1 - fg.a)) / a);
  return { r: mix(fg.r, bg.r), g: mix(fg.g, bg.g), b: mix(fg.b, bg.b), a };
}

function luminance({ r, g, b }) {
  const lin = (v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG contrast ratio between two OPAQUE colors (1–21). */
export function contrastRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function toLab({ r, g, b }) {
  const lin = (v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

/** Perceptual distance (CIE76 ΔE). Below ~3 two colors are hard to tell apart. */
export function deltaE(c1, c2) {
  const [l1, a1, b1] = toLab(c1);
  const [l2, a2, b2] = toLab(c2);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

/** HSL saturation and lightness (0–1). Used to tell brand-ish colors from grays. */
export function saturationLightness({ r, g, b }) {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const l = (max + min) / 2;
  if (max === min) return { s: 0, l };
  const d = max - min;
  return { s: d / (1 - Math.abs(2 * l - 1)), l };
}
