// SERVICE WORKER: event-driven background script (no DOM, sleeps when idle).
// Jobs the popup/content script cannot do well:
//   1. DOWNLOAD_IMAGE  -> chrome.downloads (works for cross-origin images)
//   2. INSPECT_URL     -> fetch response headers from any origin (host_permissions
//                         bypass CORS) to learn Content-Type and file size.
//   3. CHECK_LINK      -> request a link's URL to learn its HTTP status (broken link check).
import { formatFromMime } from '../utils/format.js';

const REQUEST_TIMEOUT_MS = 8000;
const LINK_TIMEOUT_MS = 10000;

async function downloadImage({ url, filename }) {
  try {
    const id = await chrome.downloads.download({ url, filename, saveAs: false });
    return { ok: true, id };
  } catch (error) {
    return { ok: false, error: String(error?.message || error) };
  }
}

function readHeaders(response) {
  const contentType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const range = response.headers.get('content-range'); // "bytes 0-0/12345"
  const rangeTotal = range ? Number(range.split('/')[1]) : NaN;
  const length = Number(response.headers.get('content-length'));
  let size = null;
  if (response.status === 206 && Number.isFinite(rangeTotal)) size = rangeTotal;
  else if (Number.isFinite(length) && length > 0) size = length;
  return { status: response.status, mime: contentType || null, size };
}

async function request(url, init, signal) {
  const response = await fetch(url, { credentials: 'omit', signal, ...init });
  response.body?.cancel().catch(() => {}); // headers are enough; don't download the body
  return readHeaders(response);
}

async function inspectUrl({ url }) {
  if (!/^https?:/i.test(url)) return { ok: false, error: 'unsupported-scheme' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    let info = await request(url, { method: 'HEAD' }, controller.signal);
    // Some servers reject HEAD or omit length; retry with a 1-byte ranged GET.
    if (info.status >= 400 || info.size == null || !info.mime) {
      const retry = await request(url, { method: 'GET', headers: { Range: 'bytes=0-0' } }, controller.signal);
      if (retry.status < 400 || info.status >= 400) info = { ...retry, mime: retry.mime || info.mime };
    }
    return { ok: true, ...info, format: formatFromMime(info.mime) };
  } catch (error) {
    return { ok: false, error: error?.name === 'AbortError' ? 'timeout' : String(error?.message || error) };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Check whether a page URL is reachable. HEAD first (cheap); if the server answers with an
 * error, confirm with GET because many servers mishandle HEAD. Never sends cookies, so a
 * link like /logout cannot affect the user's session.
 */
async function checkLink({ url }) {
  if (!/^https?:/i.test(url)) return { ok: false, error: 'unsupported-scheme' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LINK_TIMEOUT_MS);
  const probe = async (method) => {
    const response = await fetch(url, { method, credentials: 'omit', redirect: 'follow', signal: controller.signal });
    response.body?.cancel().catch(() => {});
    return response;
  };
  try {
    let response = await probe('HEAD');
    if (response.status >= 400) response = await probe('GET');
    return { ok: true, status: response.status, redirected: response.redirected, finalUrl: response.url };
  } catch (error) {
    // fetch() rejects with TypeError for DNS failure, refused connection, bad certificate, etc.
    return { ok: false, error: error?.name === 'AbortError' ? 'timeout' : 'network' };
  } finally {
    clearTimeout(timer);
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'CHECK_LINK') {
    checkLink(message).then(sendResponse);
    return true;
  }
  if (message?.type === 'DOWNLOAD_IMAGE') {
    downloadImage(message).then(sendResponse);
    return true;
  }
  if (message?.type === 'INSPECT_URL') {
    inspectUrl(message).then(sendResponse);
    return true;
  }
  return false;
});
