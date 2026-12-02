// The ONLY popup file that touches chrome.* APIs. Components and hooks call these
// helpers, which keeps UI code free of Chrome specifics.

const SCANNABLE_URL = /^(https?|file):/i;

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || tab.id == null) throw new Error('No active tab found.');
  if (!tab.url || !SCANNABLE_URL.test(tab.url)) {
    throw new Error('Chrome does not allow extensions to run on this page (chrome://, Web Store, new tab). Open a normal website and try again.');
  }
  return tab;
}

/** Inject the content script into the active tab, send it a message, return its reply. */
async function sendToPage(message, file = 'content/scanner.js') {
  const tab = await getActiveTab();
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: [file] });
  } catch (error) {
    throw new Error(`Could not access this page: ${error.message}`);
  }
  const response = await chrome.tabs.sendMessage(tab.id, message);
  if (!response?.ok) throw new Error(response?.error || 'The page did not answer the request.');
  return response;
}

export async function scanActiveTab() {
  const { images, page } = await sendToPage({ type: 'SCAN_IMAGES' });
  return { images, page };
}

export async function scanActiveTabLinks() {
  const { links, page } = await sendToPage({ type: 'SCAN_LINKS' });
  return { links, page };
}

/** Design Inspector: injects its own script (content/design.js) and returns the snapshot. */
export async function scanActiveTabDesign() {
  const { snapshot } = await sendToPage({ type: 'SCAN_DESIGN' }, 'content/design.js');
  return snapshot;
}

/** Design Inspector: outline sample elements (indexes from the snapshot). Resolves { found, visible }. */
export async function highlightDesign(indexes) {
  const { found, visible } = await sendToPage({ type: 'HIGHLIGHT_DESIGN', indexes }, 'content/design.js');
  return { found, visible };
}

/** Scroll to and outline a link's elements in the page. Resolves { found, visible }. */
export async function highlightLinkOnPage(indexes) {
  const { found, visible } = await sendToPage({ type: 'HIGHLIGHT_LINK', indexes });
  return { found, visible };
}

/** Ask the service worker for Content-Type / size / HTTP status of an image URL. */
export function inspectUrl(url) {
  return chrome.runtime.sendMessage({ type: 'INSPECT_URL', url });
}

/** Ask the service worker to request a link and report its HTTP status. */
export function checkLink(url) {
  return chrome.runtime.sendMessage({ type: 'CHECK_LINK', url });
}

/** Ask the service worker to download an image. Resolves { ok, id } or { ok:false, error }. */
export function downloadImage(url, filename) {
  return chrome.runtime.sendMessage({ type: 'DOWNLOAD_IMAGE', url, filename });
}
