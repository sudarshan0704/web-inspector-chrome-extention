import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectFormat, parseDataUri, formatBytes, formatDuration, isLarge, filenameFromUrl } from '../src/utils/format.js';
import { filterImages, sortImages, countByFormat, summarize } from '../src/utils/filters.js';

test('detectFormat prefers MIME over URL extension', () => {
  assert.equal(detectFormat({ mime: 'image/webp', url: 'https://x.com/a.png' }), 'webp');
  assert.equal(detectFormat({ url: 'https://x.com/a.JPEG?v=1' }), 'jpg');
  assert.equal(detectFormat({ url: 'https://cdn.x.com/img?id=5&fm=avif' }), 'avif');
  assert.equal(detectFormat({ url: 'https://x.com/img?id=5' }), 'unknown');
  assert.equal(detectFormat({ url: 'data:image/svg+xml;utf8,<svg/>' }), 'svg');
});

test('parseDataUri computes byte size', () => {
  assert.deepEqual(parseDataUri('data:image/gif;base64,R0lGODlhAQABAAAAACw='), { mime: 'image/gif', bytes: 14 });
  assert.equal(parseDataUri('https://x.com/a.png'), null);
});

test('formatters', () => {
  assert.equal(formatBytes(null), '—');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(3 * 1024 * 1024), '3.00 MB');
  assert.equal(formatDuration(250), '250 ms');
  assert.equal(formatDuration(1500), '1.50 s');
  assert.equal(isLarge(500 * 1024), false);
  assert.equal(isLarge(500 * 1024 + 1), true);
  assert.equal(isLarge(null), false);
});

test('filenameFromUrl', () => {
  assert.equal(filenameFromUrl('https://x.com/a/b/photo.jpg?x=1', 'jpg'), 'photo.jpg');
  assert.equal(filenameFromUrl('https://x.com/img', 'webp'), 'img.webp');
  assert.equal(filenameFromUrl('data:image/png;base64,AAAA', 'png'), 'image.png');
});

const sample = [
  { id: 'a', order: 0, url: 'https://x.com/a.png', alt: 'Logo', format: 'png', size: 1000, duration: 50, status: 'loaded' },
  { id: 'b', order: 1, url: 'https://x.com/b.webp', alt: '', format: 'webp', size: 900 * 1024, duration: 400, status: 'loaded' },
  { id: 'c', order: 2, url: 'https://x.com/c.jpg', alt: '', format: 'jpg', size: null, duration: null, status: 'failed' },
];

test('filterImages', () => {
  assert.deepEqual(filterImages(sample, { format: 'webp' }).map((i) => i.id), ['b']);
  assert.deepEqual(filterImages(sample, { onlyLarge: true }).map((i) => i.id), ['b']);
  assert.deepEqual(filterImages(sample, { onlyFailed: true }).map((i) => i.id), ['c']);
  assert.deepEqual(filterImages(sample, { query: 'logo' }).map((i) => i.id), ['a']);
});

test('sortImages puts unknown sizes last in both directions', () => {
  assert.deepEqual(sortImages(sample, 'size-desc').map((i) => i.id), ['b', 'a', 'c']);
  assert.deepEqual(sortImages(sample, 'size-asc').map((i) => i.id), ['a', 'b', 'c']);
  assert.deepEqual(sortImages(sample, 'page').map((i) => i.id), ['a', 'b', 'c']);
});

test('countByFormat and summarize', () => {
  assert.deepEqual(countByFormat(sample), { png: 1, webp: 1, jpg: 1 });
  const s = summarize(sample);
  assert.equal(s.total, 3);
  assert.equal(s.failed, 1);
  assert.equal(s.large, 1);
  assert.equal(s.unknownSize, 1);
});
