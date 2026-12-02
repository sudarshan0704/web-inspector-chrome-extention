// Pure list helpers used by the popup (filtering, sorting, counting).
import { isLarge } from './format.js';

export const SORT_OPTIONS = [
  { value: 'page', label: 'Page order' },
  { value: 'size-desc', label: 'Size: large → small' },
  { value: 'size-asc', label: 'Size: small → large' },
  { value: 'time-desc', label: 'Load time: slowest' },
];

export function filterImages(images, { format = 'all', onlyLarge = false, onlyFailed = false, query = '' } = {}) {
  const q = query.trim().toLowerCase();
  return images.filter((img) => {
    if (format !== 'all' && img.format !== format) return false;
    if (onlyLarge && !isLarge(img.size)) return false;
    if (onlyFailed && img.status !== 'failed') return false;
    if (q && !img.url.toLowerCase().includes(q) && !(img.alt || '').toLowerCase().includes(q)) return false;
    return true;
  });
}

// Unknown values always sink to the bottom, in either direction.
function compareNullable(a, b, direction) {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  return direction === 'asc' ? a - b : b - a;
}

export function sortImages(images, sortKey) {
  const list = [...images];
  switch (sortKey) {
    case 'size-desc': return list.sort((a, b) => compareNullable(a.size, b.size, 'desc'));
    case 'size-asc': return list.sort((a, b) => compareNullable(a.size, b.size, 'asc'));
    case 'time-desc': return list.sort((a, b) => compareNullable(a.duration, b.duration, 'desc'));
    default: return list.sort((a, b) => a.order - b.order);
  }
}

export function countByFormat(images) {
  const counts = {};
  for (const img of images) counts[img.format] = (counts[img.format] || 0) + 1;
  return counts;
}

export function summarize(images) {
  return {
    total: images.length,
    failed: images.filter((i) => i.status === 'failed').length,
    large: images.filter((i) => isLarge(i.size)).length,
    totalBytes: images.reduce((sum, i) => sum + (i.size || 0), 0),
    unknownSize: images.filter((i) => i.size == null).length,
  };
}
