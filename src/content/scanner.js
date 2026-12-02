// CONTENT SCRIPT: runs inside the inspected page (isolated world).
// It can read the page's DOM and Performance entries, which the popup cannot.
// Injected on demand by the popup via chrome.scripting.executeScript, then
// answers a { type: 'SCAN_IMAGES' } message with the list of images found.
import { detectFormat, parseDataUri } from '../utils/format.js';
import { scanLinks, highlightLinks } from './links.js';

const MAX_ELEMENTS_FOR_BACKGROUNDS = 6000;
const BACKGROUND_LOAD_TIMEOUT_MS = 4000;
const LAZY_ATTRIBUTES = ['data-src', 'data-lazy-src', 'data-original', 'data-lazy'];

function toAbsoluteUrl(value) {
  try {
    return new URL(value, document.baseURI).href;
  } catch {
    return null;
  }
}

/** URL a lazy-loader intends to load later (before it swaps it into `src`). */
function findLazyUrl(img) {
  for (const attr of LAZY_ATTRIBUTES) {
    const value = img.getAttribute(attr);
    if (value && !value.includes(' ')) return toAbsoluteUrl(value);
  }
  return null;
}

function isInViewportRange(el) {
  const rect = el.getBoundingClientRect();
  return rect.bottom > -200 && rect.top < window.innerHeight + 200;
}

/** Decide loaded / failed / loading / lazy for an <img>. */
function getImgStatus(img, url, isLazyPlaceholder) {
  if (isLazyPlaceholder) return 'lazy';
  if (img.complete) {
    // complete + naturalWidth 0 = the request failed or the data is not an image.
    // (SVGs without intrinsic size can legitimately report 0.)
    if (img.naturalWidth > 0) return 'loaded';
    return detectFormat({ url }) === 'svg' ? 'loaded' : 'failed';
  }
  if (img.loading === 'lazy' && !isInViewportRange(img)) return 'lazy';
  return 'loading';
}

function collectImgElements() {
  const found = [];
  for (const img of document.images) {
    const lazyUrl = findLazyUrl(img);
    const current = img.currentSrc || img.src;
    // Placeholder = no real src yet, or a tiny data: URI standing in for a lazy image.
    const isLazyPlaceholder = !!lazyUrl && (!current || current.startsWith('data:')) && lazyUrl !== current;
    const url = isLazyPlaceholder ? lazyUrl : current;
    if (!url) continue;
    found.push({
      url,
      kind: 'img',
      alt: img.alt || '',
      hasAlt: img.hasAttribute('alt'),
      width: img.naturalWidth || null,
      height: img.naturalHeight || null,
      renderedWidth: Math.round(img.clientWidth) || null,
      renderedHeight: Math.round(img.clientHeight) || null,
      lazyAttr: img.loading === 'lazy' || isLazyPlaceholder,
      status: getImgStatus(img, url, isLazyPlaceholder),
    });
  }
  return found;
}

/** CSS background-image urls, read from computed styles (so stylesheets count). */
function collectBackgroundUrls() {
  const urls = new Set();
  const elements = document.querySelectorAll('*');
  const limit = Math.min(elements.length, MAX_ELEMENTS_FOR_BACKGROUNDS);
  for (let i = 0; i < limit; i++) {
    const bg = getComputedStyle(elements[i]).backgroundImage;
    if (!bg || bg === 'none') continue;
    for (const match of bg.matchAll(/url\((['"]?)(.*?)\1\)/g)) {
      const abs = toAbsoluteUrl(match[2]);
      if (abs) urls.add(abs);
    }
  }
  return [...urls];
}

/** Load a background image off-DOM to learn its natural size and whether it loads. */
function probeImage(url) {
  return new Promise((resolve) => {
    const probe = new Image();
    const timer = setTimeout(() => resolve({ status: 'loading' }), BACKGROUND_LOAD_TIMEOUT_MS);
    probe.onload = () => {
      clearTimeout(timer);
      resolve({ status: 'loaded', width: probe.naturalWidth || null, height: probe.naturalHeight || null });
    };
    probe.onerror = () => {
      clearTimeout(timer);
      resolve({ status: 'failed' });
    };
    probe.src = url;
  });
}

async function collectBackgrounds() {
  const urls = collectBackgroundUrls();
  const probes = await Promise.all(urls.map(probeImage));
  return urls.map((url, i) => ({
    url,
    kind: 'background',
    alt: '',
    hasAlt: null,
    width: probes[i].width ?? null,
    height: probes[i].height ?? null,
    renderedWidth: null,
    renderedHeight: null,
    lazyAttr: false,
    status: probes[i].status,
  }));
}

/** Resource Timing -> size/duration. Values may be 0 for cross-origin or cached responses. */
function buildTimingMap() {
  const map = new Map();
  for (const entry of performance.getEntriesByType('resource')) {
    if (!map.has(entry.name)) map.set(entry.name, entry);
  }
  return map;
}

function readTiming(entry) {
  if (!entry) return { size: null, sizeSource: null, duration: null, cached: false };
  const body = entry.encodedBodySize;
  const transfer = entry.transferSize;
  let size = null;
  let sizeSource = null;
  if (body > 0) {
    size = body;
    sizeSource = 'timing';
  } else if (transfer > 0) {
    size = transfer; // includes headers, so slightly over the true file size
    sizeSource = 'transfer';
  }
  return {
    size,
    sizeSource,
    duration: entry.duration > 0 ? Math.round(entry.duration) : null,
    cached: transfer === 0 && body > 0,
  };
}

const STATUS_RANK = { loaded: 4, loading: 3, lazy: 2, failed: 1 };

/** Merge duplicates (same URL used several times) into one row with a counter. */
function dedupe(rawImages) {
  const byUrl = new Map();
  for (const image of rawImages) {
    const existing = byUrl.get(image.url);
    if (!existing) {
      byUrl.set(image.url, { ...image, occurrences: 1 });
      continue;
    }
    existing.occurrences += 1;
    if (STATUS_RANK[image.status] > STATUS_RANK[existing.status]) existing.status = image.status;
    if (!existing.width && image.width) {
      existing.width = image.width;
      existing.height = image.height;
    }
  }
  return [...byUrl.values()];
}

async function scanPage() {
  const rawImages = [...collectImgElements(), ...(await collectBackgrounds())];
  const timings = buildTimingMap(); // build after probes so they can contribute entries
  const images = dedupe(rawImages).map((image, index) => {
    const dataUri = parseDataUri(image.url);
    const timing = dataUri
      ? { size: dataUri.bytes, sizeSource: 'data-uri', duration: null, cached: false }
      : readTiming(timings.get(image.url));
    return {
      ...image,
      ...timing,
      id: `${image.kind}-${index}`,
      order: index,
      mime: dataUri ? dataUri.mime : null,
      format: detectFormat({ mime: dataUri?.mime, url: image.url }),
      httpStatus: null,
    };
  });
  return {
    images,
    page: { title: document.title, url: location.href, scannedAt: Date.now() },
  };
}

async function scanLinkPage() {
  return {
    links: scanLinks(),
    page: { title: document.title, url: location.href, scannedAt: Date.now() },
  };
}

/** Message router: returns a Promise for known messages, or null for unknown ones. */
function handleMessage(message) {
  switch (message?.type) {
    case 'SCAN_IMAGES': return scanPage();
    case 'SCAN_LINKS': return scanLinkPage();
    case 'HIGHLIGHT_LINK': return Promise.resolve(highlightLinks(message.indexes || []));
    default: return null;
  }
}

function onMessage(message, _sender, sendResponse) {
  const work = handleMessage(message);
  if (!work) return false;
  work
    .then((result) => sendResponse({ ok: true, ...result }))
    .catch((error) => sendResponse({ ok: false, error: String(error?.message || error) }));
  return true; // keep the message channel open for the async response
}

// The popup injects this file every time it needs the page. Remove the listener left by
// the previous injection first, so exactly one (the newest) is ever registered.
try {
  globalThis.__webInspectorCleanup?.();
} catch {
  // the previous copy belonged to an extension context that was reloaded; nothing to clean
}
chrome.runtime.onMessage.addListener(onMessage);
globalThis.__webInspectorCleanup = () => chrome.runtime.onMessage.removeListener(onMessage);
