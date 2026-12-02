// CONTENT SCRIPT for the Design Inspector. Injected by the popup only when the Design
// tab is opened, so Images/Links never pay for this code. Same listener pattern as
// scanner.js: each injection replaces the previous listener.
import { walkRendered } from './design/traverse.js';
import { createCollector } from './design/collect.js';
import { outlineElements } from './design/outline.js';

const REGISTRY_KEY = '__webInspectorDesignElements';

async function scanDesign() {
  const startedAt = performance.now();
  const collector = createCollector();
  const walk = await walkRendered({ onElement: collector.onElement });
  // Elements behind "Show on page" stay here; the popup refers to them by index.
  globalThis[REGISTRY_KEY] = collector.registry;

  return {
    snapshot: {
      meta: {
        url: location.href,
        title: document.title,
        scannedAt: Date.now(),
        durationMs: Math.round(performance.now() - startedAt),
        viewport: { width: window.innerWidth, height: window.innerHeight },
        rootFontSize: parseFloat(getComputedStyle(document.documentElement).fontSize) || 16,
        iframes: document.querySelectorAll('iframe').length, // separate documents, not scanned
        ...walk,
      },
      ...collector.snapshot(),
    },
  };
}

function highlight(indexes) {
  const registry = globalThis[REGISTRY_KEY] || [];
  return outlineElements(indexes.map((i) => registry[i]));
}

function onMessage(message, _sender, sendResponse) {
  let work;
  if (message?.type === 'SCAN_DESIGN') work = scanDesign();
  else if (message?.type === 'HIGHLIGHT_DESIGN') work = Promise.resolve(highlight(message.indexes || []));
  else return false;

  work
    .then((result) => sendResponse({ ok: true, ...result }))
    .catch((error) => sendResponse({ ok: false, error: String(error?.message || error) }));
  return true; // async response
}

try {
  globalThis.__webInspectorDesignCleanup?.();
} catch {
  // previous copy belonged to a reloaded extension context
}
chrome.runtime.onMessage.addListener(onMessage);
globalThis.__webInspectorDesignCleanup = () => chrome.runtime.onMessage.removeListener(onMessage);
