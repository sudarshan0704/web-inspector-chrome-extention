// Pure link logic (no DOM, no chrome.*): classification, health, filtering, CSV.
// Used by the content script (classification) and the popup (everything else).

const LOCAL_HOST = /^(localhost|127(?:\.\d+){3}|0\.0\.0\.0|\[::1\]|.+\.local)$/i;
const RESTRICTED_STATUSES = new Set([401, 403, 407, 429, 451, 999]);

const issue = (code, severity, message) => ({ code, severity, message });

export function stripHash(url) {
  const i = url.indexOf('#');
  return i === -1 ? url : url.slice(0, i);
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Look at one href and decide what kind of link it is and what is wrong with it
 * BEFORE any network request.
 *
 * @param {object} p
 * @param {string|null} p.rawHref     the raw attribute value (null = no href attribute)
 * @param {string} p.baseUrl          document.baseURI, used to resolve relative URLs
 * @param {string} p.pageOrigin       location.origin of the inspected page
 * @param {(id:string)=>boolean} p.anchorExists  does #id / name=id exist on the page?
 * @returns {{type:string, kind:'internal'|'external'|'special', url:string|null, issues:object[]}}
 */
export function classifyHref({ rawHref, baseUrl, pageOrigin, anchorExists = () => true }) {
  const special = (type, issues = []) => ({ type, kind: 'special', url: null, issues });

  if (rawHref == null) {
    return special('no-href', [issue('no-href', 'warning', 'Link has no href attribute')]);
  }
  const href = rawHref.trim();
  if (href === '') {
    return special('empty', [issue('empty-href', 'warning', 'Empty href (reloads the current page)')]);
  }
  if (href === '#' || href === '#!') {
    return special('placeholder', [issue('placeholder-hash', 'error', `Placeholder link: href="${href}" goes nowhere`)]);
  }
  if (href.startsWith('#')) {
    const id = safeDecode(href.slice(1));
    if (id.toLowerCase() === 'top' || anchorExists(id)) return special('anchor');
    return special('anchor', [issue('missing-anchor', 'error', `No element with id or name "${id}" on this page`)]);
  }
  if (/^javascript:/i.test(href)) {
    const body = href.slice(11).trim().replace(/\s+/g, '');
    if (body === '' || body === ';' || /^void\(0?\);?$/i.test(body)) {
      return special('placeholder', [issue('placeholder-js', 'error', `Placeholder link: ${href} does nothing`)]);
    }
    return special('javascript', [issue('javascript-href', 'warning', 'javascript: link (not a real URL, not crawlable)')]);
  }
  if (/^mailto:/i.test(href)) {
    const addresses = safeDecode(href.slice(7).split('?')[0]).split(',').map((s) => s.trim()).filter(Boolean);
    const valid = addresses.length > 0 && addresses.every((a) => /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(a));
    return special('mailto', valid ? [] : [issue('invalid-mailto', 'error', 'mailto: address looks invalid or empty')]);
  }
  if (/^tel:/i.test(href)) {
    const number = href.slice(4).replace(/[\s().-]/g, '');
    return special('tel', /^\+?\d{3,}$/.test(number) ? [] : [issue('invalid-tel', 'error', 'tel: number looks invalid or empty')]);
  }

  let resolved;
  try {
    resolved = new URL(href, baseUrl);
  } catch {
    return special('invalid', [issue('invalid-url', 'error', `Not a valid URL: ${href}`)]);
  }
  if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return special('other');

  const issues = [];
  const pageUrl = new URL(pageOrigin);
  const pointsToLocal = LOCAL_HOST.test(resolved.hostname) && !LOCAL_HOST.test(pageUrl.hostname);
  if (pointsToLocal) {
    issues.push(issue('local-url', 'error', 'Points to a local development URL (localhost / .local)'));
  } else if (resolved.protocol === 'http:' && pageUrl.protocol === 'https:') {
    issues.push(issue('insecure-link', 'warning', 'Insecure http:// link on an https:// page'));
  }
  return {
    type: 'http',
    kind: resolved.origin === pageOrigin ? 'internal' : 'external',
    url: stripHash(resolved.href),
    issues,
  };
}

/** Turn the service worker's CHECK_LINK reply into a status. */
export function statusFromCheck(result) {
  if (!result?.ok) return 'error';
  const code = result.status;
  if (code >= 200 && code < 300) return result.redirected ? 'redirect' : 'ok';
  if (code >= 300 && code < 400) return 'redirect';
  if (RESTRICTED_STATUSES.has(code)) return 'restricted';
  if (code >= 400) return 'broken';
  return 'error';
}

/** Fold a CHECK_LINK reply into a link object. */
export function applyCheck(link, result) {
  return {
    ...link,
    status: statusFromCheck(result),
    httpStatus: result?.status ?? null,
    finalUrl: result?.ok && result.redirected ? result.finalUrl : null,
    checkError: result?.ok ? null : result?.error || 'unknown',
  };
}

const hasIssue = (link, severity) => link.issues.some((i) => i.severity === severity);

/** One word the UI can colour and filter on: broken | warning | pending | skipped | ok. */
export function linkHealth(link) {
  if (link.status === 'broken' || link.status === 'error' || hasIssue(link, 'error')) return 'broken';
  if (link.status === 'restricted' || link.status === 'redirect' || hasIssue(link, 'warning')) return 'warning';
  if (link.status === 'unchecked' || link.status === 'checking') return 'pending';
  if (link.status === 'skipped') return 'skipped';
  return 'ok';
}

const ERROR_TEXT = {
  timeout: 'Timed out',
  network: 'Unreachable (DNS, connection or SSL error)',
  'unsupported-scheme': 'Not checkable',
};

/** Short human text for the status badge. */
export function statusText(link) {
  switch (link.status) {
    case 'unchecked':
    case 'checking': return 'Checking…';
    case 'ok': return `OK · ${link.httpStatus}`;
    case 'redirect': return `Redirects · ${link.httpStatus}`;
    case 'restricted': return `Restricted · ${link.httpStatus}`;
    case 'broken': return `Broken · ${link.httpStatus}`;
    case 'error': return ERROR_TEXT[link.checkError] || 'Request failed';
    case 'skipped': return 'Not checked (limit reached)';
    default: {
      const health = linkHealth(link);
      return health === 'broken' ? 'Problem' : health === 'warning' ? 'Warning' : 'OK';
    }
  }
}

export const LINK_SORT_OPTIONS = [
  { value: 'problems', label: 'Problems first' },
  { value: 'page', label: 'Page order' },
  { value: 'url', label: 'URL (A → Z)' },
];

export function filterLinks(links, { health = 'all', scope = 'all', query = '' } = {}) {
  const q = query.trim().toLowerCase();
  return links.filter((link) => {
    if (health !== 'all' && linkHealth(link) !== health) return false;
    if (scope !== 'all' && link.kind !== scope) return false;
    if (q) {
      const haystack = `${link.rawHref} ${link.url || ''} ${link.text}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

const HEALTH_RANK = { broken: 0, warning: 1, pending: 2, skipped: 3, ok: 4 };

export function sortLinks(links, sortKey) {
  const list = [...links];
  if (sortKey === 'url') return list.sort((a, b) => (a.url || a.rawHref || '').localeCompare(b.url || b.rawHref || ''));
  if (sortKey === 'problems') {
    return list.sort((a, b) => HEALTH_RANK[linkHealth(a)] - HEALTH_RANK[linkHealth(b)] || a.order - b.order);
  }
  return list.sort((a, b) => a.order - b.order);
}

export function summarizeLinks(links) {
  const summary = { total: links.length, internal: 0, external: 0, broken: 0, warning: 0, pending: 0, skipped: 0, ok: 0 };
  for (const link of links) {
    if (link.kind === 'internal') summary.internal += 1;
    if (link.kind === 'external') summary.external += 1;
    summary[linkHealth(link)] += 1;
  }
  return summary;
}

const CSV_COLUMNS = ['Text', 'Href', 'Resolved URL', 'Type', 'Scope', 'Health', 'Status', 'HTTP status', 'Redirects to', 'Issues', 'Occurrences'];

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`; // neutralise spreadsheet formula injection
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function linksToCsv(links) {
  const rows = links.map((l) => [
    l.text, l.rawHref ?? '', l.url ?? '', l.type, l.kind, linkHealth(l), statusText(l),
    l.httpStatus ?? '', l.finalUrl ?? '', l.issues.map((i) => i.message).join('; '), l.occurrences,
  ]);
  return [CSV_COLUMNS, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
}
