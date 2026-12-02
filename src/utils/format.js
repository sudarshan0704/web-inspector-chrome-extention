// Pure helpers shared by the content script, service worker and popup.
// No chrome.* or DOM access here, so they are easy to unit test.

/** Images above this size (bytes) are flagged as "large". */
export const LARGE_IMAGE_BYTES = 500 * 1024;

const MIME_TO_FORMAT = {
  'image/png': 'png',
  'image/apng': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/pjpeg': 'jpg',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'image/avif': 'avif',
  'image/gif': 'gif',
};

const EXT_TO_FORMAT = {
  png: 'png', jpg: 'jpg', jpeg: 'jpg', jpe: 'jpg', jfif: 'jpg',
  webp: 'webp', svg: 'svg', avif: 'avif', gif: 'gif',
};

export function formatFromMime(mime) {
  if (!mime) return null;
  return MIME_TO_FORMAT[mime.split(';')[0].trim().toLowerCase()] || null;
}

/** Parse "data:image/png;base64,...." -> { mime, bytes } (or null). */
export function parseDataUri(url) {
  const match = /^data:([^;,]*)((?:;[^;,]*)*),/i.exec(url || '');
  if (!match) return null;
  const mime = match[1].toLowerCase() || 'text/plain';
  const payload = url.slice(match[0].length);
  const isBase64 = /;base64/i.test(match[2]);
  let bytes;
  if (isBase64) {
    const padding = (payload.match(/=+$/) || [''])[0].length;
    bytes = Math.floor((payload.length * 3) / 4) - padding;
  } else {
    // each %XX escape is one byte
    bytes = payload.replace(/%[0-9a-f]{2}/gi, 'x').length;
  }
  return { mime, bytes };
}

/** Best-effort guess from the URL alone (extension, data URI, CDN ?format=). */
export function formatFromUrl(url) {
  if (!url) return null;
  const data = parseDataUri(url);
  if (data) return formatFromMime(data.mime);
  try {
    const { pathname, searchParams } = new URL(url);
    for (const key of ['format', 'fm', 'f', 'ext']) {
      const value = (searchParams.get(key) || '').toLowerCase();
      if (EXT_TO_FORMAT[value]) return EXT_TO_FORMAT[value];
    }
    const ext = pathname.split('.').pop().toLowerCase();
    return EXT_TO_FORMAT[ext] || null;
  } catch {
    return null;
  }
}

/**
 * Format detection priority: real Content-Type > URL hints > 'unknown'.
 * Extensions alone are unreliable, which is why `mime` wins when we have it.
 */
export function detectFormat({ mime, url } = {}) {
  return formatFromMime(mime) || formatFromUrl(url) || 'unknown';
}

export function isLarge(bytes) {
  return typeof bytes === 'number' && bytes > LARGE_IMAGE_BYTES;
}

export function formatBytes(bytes) {
  if (bytes == null || Number.isNaN(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDuration(ms) {
  if (ms == null) return '—';
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${ms} ms`;
}

/** Build a safe download filename from a URL. */
export function filenameFromUrl(url, format) {
  const fallback = `image.${format && format !== 'unknown' ? format : 'png'}`;
  if (!url || url.startsWith('data:') || url.startsWith('blob:')) return fallback;
  try {
    const last = decodeURIComponent(new URL(url).pathname.split('/').pop() || '');
    const clean = last.replace(/[\/:*?"<>|]+/g, '_');
    if (!clean) return fallback;
    return /\.[a-z0-9]{2,5}$/i.test(clean) ? clean : `${clean}.${format && format !== 'unknown' ? format : 'png'}`;
  } catch {
    return fallback;
  }
}
