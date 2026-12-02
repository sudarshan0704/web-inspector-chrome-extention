// DOM traversal for the Design Inspector (runs in the page).
// Responsibilities: find every element worth inspecting, skip the ones that are not
// really rendered, never block the page for long, and call `onElement` once per element.
import { selectSample, MAX_ELEMENTS } from '../../utils/design/sampling.js';

// Elements that never render visible styling.
const SKIP_TAGS = new Set([
  'SCRIPT', 'STYLE', 'LINK', 'META', 'HEAD', 'TITLE', 'BASE', 'NOSCRIPT', 'TEMPLATE', 'BR', 'WBR', 'COLGROUP', 'COL',
]);

// Elements that carry design decisions: always kept when we have to sample.
const PRIORITY_TAGS = new Set([
  'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'A', 'LABEL',
  'NAV', 'HEADER', 'FOOTER', 'MAIN', 'SECTION', 'ARTICLE', 'ASIDE', 'FORM', 'SMALL',
]);

const TIME_SLICE_MS = 8;

const isPriority = (el) => PRIORITY_TAGS.has(el.tagName) || el.getAttribute('role') === 'button';

/** Resolve after the browser has had a chance to paint and handle input. */
const yieldToBrowser = () => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * Collect candidate elements under `root`, descending into OPEN shadow roots.
 * Closed shadow roots are invisible to page scripts, so they cannot be inspected.
 * Children of <svg> are skipped: their styling (fill/stroke) is not CSS box design.
 */
function collectCandidates(root, out, counters) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (SKIP_TAGS.has(node.tagName)) continue;
    if (node.namespaceURI === 'http://www.w3.org/2000/svg' && node.tagName.toLowerCase() !== 'svg') continue;
    out.push(node);
    if (node.shadowRoot) {
      counters.shadowRoots += 1;
      collectCandidates(node.shadowRoot, out, counters);
    }
  }
}

/** A box the user can actually see: real size, not hidden, not clipped to nothing. */
function isMeaningfullyRendered(style, rect) {
  if (style.visibility === 'hidden' || style.visibility === 'collapse') return false;
  if (Number(style.opacity) === 0) return false;
  if (rect.width === 0 || rect.height === 0) return false;
  // "screen-reader only" pattern: 1px box with clipped overflow
  if (rect.width <= 1 && rect.height <= 1 && style.overflow !== 'visible') return false;
  return true;
}

/**
 * Visit every meaningfully rendered element once.
 * @param {{ onElement: (el: Element, style: CSSStyleDeclaration, rect: DOMRect) => void }} options
 * @returns stats about the walk
 */
export async function walkRendered({ onElement }) {
  const counters = { shadowRoots: 0 };
  const all = [];
  if (document.body) collectCandidates(document.body, all, counters);

  const priority = [];
  const others = [];
  for (const el of all) (isPriority(el) ? priority : others).push(el);
  const { picked, sampled } = selectSample(priority, others, MAX_ELEMENTS);

  let inspected = 0;
  let hidden = 0;
  let sliceStart = performance.now();

  for (const el of picked) {
    const style = getComputedStyle(el);
    // display:contents has no box of its own; its children are visited separately.
    if (style.display === 'none' || style.display === 'contents') {
      hidden += style.display === 'none' ? 1 : 0;
    } else {
      const rect = el.getBoundingClientRect();
      if (isMeaningfullyRendered(style, rect)) {
        onElement(el, style, rect);
        inspected += 1;
      } else {
        hidden += 1;
      }
    }
    // Time-slice: give the page back to the browser every few milliseconds.
    if (performance.now() - sliceStart > TIME_SLICE_MS) {
      await yieldToBrowser();
      sliceStart = performance.now();
    }
  }

  return {
    elementsTotal: all.length,
    elementsInspected: inspected,
    elementsHidden: hidden,
    sampled,
    sampleSize: picked.length,
    shadowRoots: counters.shadowRoots,
  };
}
