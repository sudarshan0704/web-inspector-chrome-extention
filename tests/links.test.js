import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyHref, statusFromCheck, applyCheck, linkHealth, statusText,
  filterLinks, sortLinks, summarizeLinks, linksToCsv,
} from '../src/utils/links.js';

const ctx = { baseUrl: 'https://site.com/blog/', pageOrigin: 'https://site.com' };
const classify = (rawHref, extra = {}) => classifyHref({ rawHref, ...ctx, ...extra });
const codes = (r) => r.issues.map((i) => i.code);

test('placeholder and empty links', () => {
  assert.deepEqual(codes(classify('#')), ['placeholder-hash']);
  assert.equal(classify('#').type, 'placeholder');
  assert.deepEqual(codes(classify('javascript:void(0)')), ['placeholder-js']);
  assert.deepEqual(codes(classify('javascript:;')), ['placeholder-js']);
  assert.deepEqual(codes(classify('javascript:openMenu()')), ['javascript-href']);
  assert.deepEqual(codes(classify('')), ['empty-href']);
  assert.deepEqual(codes(classify(null)), ['no-href']);
});

test('in-page anchors are validated against the DOM', () => {
  assert.deepEqual(codes(classify('#pricing', { anchorExists: () => true })), []);
  assert.deepEqual(codes(classify('#pricing', { anchorExists: () => false })), ['missing-anchor']);
  assert.deepEqual(codes(classify('#top', { anchorExists: () => false })), []);
});

test('mailto and tel validation', () => {
  assert.deepEqual(codes(classify('mailto:hi@site.com?subject=Hi')), []);
  assert.deepEqual(codes(classify('mailto:')), ['invalid-mailto']);
  assert.deepEqual(codes(classify('mailto:not-an-email')), ['invalid-mailto']);
  assert.deepEqual(codes(classify('tel:+91 98765-43210')), []);
  assert.deepEqual(codes(classify('tel:')), ['invalid-tel']);
});

test('http links: scope, hash stripping, dev URLs, insecure links', () => {
  const internal = classify('/about#team');
  assert.deepEqual([internal.type, internal.kind, internal.url], ['http', 'internal', 'https://site.com/about']);
  assert.equal(classify('https://other.com/x').kind, 'external');
  assert.deepEqual(codes(classify('http://localhost:3000/page')), ['local-url']);
  assert.deepEqual(codes(classify('http://other.com/')), ['insecure-link']);
  assert.equal(classify('ftp://files.site.com/a').type, 'other');
  assert.equal(classify('https://').type, 'invalid');
});

test('localhost links are fine when the page itself is local', () => {
  const r = classifyHref({ rawHref: 'http://localhost:3000/a', baseUrl: 'http://localhost:3000/', pageOrigin: 'http://localhost:3000' });
  assert.deepEqual(codes(r), []);
});

test('statusFromCheck', () => {
  assert.equal(statusFromCheck({ ok: true, status: 200 }), 'ok');
  assert.equal(statusFromCheck({ ok: true, status: 200, redirected: true }), 'redirect');
  assert.equal(statusFromCheck({ ok: true, status: 404 }), 'broken');
  assert.equal(statusFromCheck({ ok: true, status: 410 }), 'broken');
  assert.equal(statusFromCheck({ ok: true, status: 500 }), 'broken');
  assert.equal(statusFromCheck({ ok: true, status: 403 }), 'restricted');
  assert.equal(statusFromCheck({ ok: true, status: 429 }), 'restricted');
  assert.equal(statusFromCheck({ ok: false, error: 'network' }), 'error');
});

const make = (over) => ({
  id: 'x', order: 0, rawHref: '/a', url: 'https://site.com/a', type: 'http', kind: 'internal',
  text: 'A', occurrences: 1, issues: [], status: 'checking', httpStatus: null, finalUrl: null, checkError: null,
  ...over,
});

test('linkHealth and statusText', () => {
  assert.equal(linkHealth(make({})), 'pending');
  assert.equal(linkHealth(applyCheck(make({}), { ok: true, status: 200 })), 'ok');
  assert.equal(linkHealth(applyCheck(make({}), { ok: true, status: 404 })), 'broken');
  assert.equal(linkHealth(applyCheck(make({}), { ok: false, error: 'timeout' })), 'broken');
  assert.equal(linkHealth(applyCheck(make({}), { ok: true, status: 403 })), 'warning');
  assert.equal(linkHealth(make({ status: 'static', type: 'placeholder', issues: [{ code: 'p', severity: 'error', message: 'm' }] })), 'broken');
  assert.equal(linkHealth(make({ status: 'static', issues: [{ code: 'n', severity: 'info', message: 'm' }] })), 'ok');
  assert.equal(statusText(applyCheck(make({}), { ok: true, status: 404 })), 'Broken · 404');
  assert.equal(statusText(applyCheck(make({}), { ok: false, error: 'timeout' })), 'Timed out');
  const redirected = applyCheck(make({}), { ok: true, status: 200, redirected: true, finalUrl: 'https://site.com/b' });
  assert.equal(redirected.finalUrl, 'https://site.com/b');
});

const set = [
  make({ id: 'ok', order: 0, status: 'ok', httpStatus: 200 }),
  make({ id: 'bad', order: 1, status: 'broken', httpStatus: 404, kind: 'external', url: 'https://z.com/' }),
  make({ id: 'warn', order: 2, status: 'restricted', httpStatus: 403 }),
];

test('filter, sort, summarize', () => {
  assert.deepEqual(filterLinks(set, { health: 'broken' }).map((l) => l.id), ['bad']);
  assert.deepEqual(filterLinks(set, { scope: 'external' }).map((l) => l.id), ['bad']);
  assert.deepEqual(filterLinks(set, { query: 'z.com' }).map((l) => l.id), ['bad']);
  assert.deepEqual(sortLinks(set, 'problems').map((l) => l.id), ['bad', 'warn', 'ok']);
  assert.deepEqual(sortLinks(set, 'page').map((l) => l.id), ['ok', 'bad', 'warn']);
  const s = summarizeLinks(set);
  assert.deepEqual([s.total, s.broken, s.warning, s.ok, s.external, s.internal], [3, 1, 1, 1, 1, 2]);
});

test('CSV escapes quotes and neutralises formulas', () => {
  const csv = linksToCsv([make({ text: '=HYPERLINK("x")', status: 'ok', httpStatus: 200 })]);
  const [header, row] = csv.split('\r\n');
  assert.ok(header.startsWith('Text,Href'));
  assert.ok(row.startsWith('"\'=HYPERLINK(""x"")"'));
});
