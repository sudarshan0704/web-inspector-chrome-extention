// Link scanning for the content script (DOM side). Classification rules live in
// utils/links.js so they can be unit tested without a browser.
import { classifyHref } from '../utils/links.js';

const REGISTRY_KEY = '__webInspectorLinkElements';
const HIGHLIGHT_MS = 2500;

function anchorExists(id) {
  return !!document.getElementById(id) || document.getElementsByName(id).length > 0;
}

function readText(el) {
  const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
  if (text) return text.slice(0, 100);
  const label = el.getAttribute('aria-label') || el.getAttribute('title') || el.querySelector('img[alt]')?.getAttribute('alt') || '';
  return label.replace(/\s+/g, ' ').trim().slice(0, 100);
}

/** Find every <a>/<area>, classify it, and merge repeats of the same destination. */
export function scanLinks() {
  const pageOrigin = location.origin;
  const baseUrl = document.baseURI;
  // Elements stay in the page; the popup refers to them by index (messages can't carry DOM nodes).
  // Kept on globalThis so a re-injected script still finds the elements of the latest scan.
  const registry = [];
  globalThis[REGISTRY_KEY] = registry;

  const byKey = new Map();
  for (const el of document.querySelectorAll('a, area')) {
    const rawHref = el.getAttribute('href');
    // <a name="x"> without href is an anchor target, not a link.
    if (rawHref == null && (el.hasAttribute('name') || el.tagName === 'AREA')) continue;

    const index = registry.push(el) - 1;
    const { type, kind, url, issues } = classifyHref({ rawHref, baseUrl, pageOrigin, anchorExists });
    const text = readText(el);
    const extra = [];
    if (!text && type !== 'no-href') {
      extra.push({ code: 'no-text', severity: 'warning', message: 'Link has no text or accessible label' });
    }
    if (kind === 'external' && el.target === '_blank' && !/\b(noopener|noreferrer)\b/i.test(el.rel)) {
      extra.push({ code: 'no-noopener', severity: 'info', message: 'target="_blank" without rel="noopener"' });
    }

    const key = type === 'http' ? url : type === 'no-href' ? `no-href:${index}` : `${type}:${rawHref}`;
    const existing = byKey.get(key);
    if (existing) {
      existing.occurrences += 1;
      existing.elementIndexes.push(index);
      if (!existing.text && text) existing.text = text;
      for (const i of extra) if (!existing.issues.some((x) => x.code === i.code)) existing.issues.push(i);
      continue;
    }
    byKey.set(key, {
      rawHref,
      url,
      type,
      kind,
      text,
      occurrences: 1,
      elementIndexes: [index],
      issues: [...issues, ...extra],
      status: type === 'http' ? 'unchecked' : 'static',
      httpStatus: null,
      finalUrl: null,
      checkError: null,
    });
  }
  return [...byKey.values()].map((link, i) => ({ ...link, id: `link-${i}`, order: i }));
}

/** Scroll to and outline the elements behind a link row. */
export function highlightLinks(indexes) {
  const registry = globalThis[REGISTRY_KEY] || [];
  const elements = indexes.map((i) => registry[i]).filter((el) => el && el.isConnected);
  const visible = elements.filter((el) => {
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  });
  visible[0]?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  for (const el of visible) {
    const previous = { outline: el.style.outline, offset: el.style.outlineOffset };
    el.style.setProperty('outline', '3px solid #f43f5e', 'important');
    el.style.setProperty('outline-offset', '2px', 'important');
    setTimeout(() => {
      el.style.outline = previous.outline;
      el.style.outlineOffset = previous.offset;
    }, HIGHLIGHT_MS);
  }
  return { found: elements.length, visible: visible.length };
}
