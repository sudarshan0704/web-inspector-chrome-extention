# Architecture

## Chrome extension vs. a React website

| | React / Next.js site | This extension |
|---|---|---|
| Entry | `index.html` from a server | `manifest.json` read by Chrome |
| Execution contexts | One page | Popup page, content script (in the inspected page), service worker (background) |
| Sharing state | Same JS scope | Isolated contexts; message passing only |
| Dev loop | Dev server + HMR | `vite build --watch`, then reload the extension |
| Permissions | Browser sandbox | Declared in the manifest |
| Deploy | Host | ZIP uploaded to the Chrome Web Store |

## The three runtime contexts

| Context | File | Can do | Cannot do | Lifetime |
|---|---|---|---|---|
| **Popup** (React) | `src/popup/*` | Render UI, call `chrome.tabs/scripting/runtime` | Read the page DOM | Destroyed when popup closes |
| **Content script** | `src/content/scanner.js` | Read DOM, computed styles, `performance` entries | Use most `chrome.*` APIs | Lives in the page until navigation |
| **Service worker** | `src/background/service-worker.js` | `chrome.downloads`, cross-origin `fetch` (via host permissions) | Touch the DOM | Event-driven; sleeps when idle |

## Data flow

```
 click icon
     │
     ▼
 ┌────────────────────────┐  1. chrome.scripting.executeScript      ┌───────────────────────┐
 │ Popup (React)          │ ───────────────────────────────────────►│ Content script        │
 │ useImageScan()         │  2. tabs.sendMessage {SCAN_IMAGES}      │ scanner.js            │
 │                        │ ───────────────────────────────────────►│ <img>, CSS bg, lazy,  │
 │                        │◄─────────────────────────────────────── │ Resource Timing       │
 │                        │  3. { ok, images[], page }              └───────────────────────┘
 │                        │
 │   (phase 2, per image, 6 at a time)
 │                        │  4. runtime.sendMessage {INSPECT_URL}   ┌───────────────────────┐
 │                        │ ───────────────────────────────────────►│ Service worker        │
 │                        │◄─────────────────────────────────────── │ HEAD / Range GET →    │
 │                        │  5. { mime, size, status }              │ Content-Type, size    │
 │                        │                                         │                       │
 │ Download button        │  6. runtime.sendMessage {DOWNLOAD_IMAGE}│ chrome.downloads      │
 │                        │ ───────────────────────────────────────►│ .download()           │
 └────────────────────────┘◄─────────────────────────────────────── └───────────────────────┘
                              7. { ok } or { ok:false, error }
```

**Why two phases?** Phase 1 (content script) is fast and shows results immediately. Phase 2 uses
real response headers to correct formats (extensions lie) and fill in sizes Resource Timing hides
for cross-origin images. The list updates in place as answers arrive.

## Message protocol

| Message | Sender → receiver | Payload | Response |
|---|---|---|---|
| `SCAN_IMAGES` | popup → content script (`tabs.sendMessage`) | none | `{ ok, images, page }` or `{ ok:false, error }` |
| `INSPECT_URL` | popup → service worker (`runtime.sendMessage`) | `{ url }` | `{ ok, status, mime, size, format }` or `{ ok:false, error }` |
| `DOWNLOAD_IMAGE` | popup → service worker | `{ url, filename }` | `{ ok, id }` or `{ ok:false, error }` |
| `SCAN_LINKS` | popup → content script | none | `{ ok, links, page }` |
| `HIGHLIGHT_LINK` | popup → content script | `{ indexes }` (positions of the link's elements) | `{ ok, found, visible }` |
| `SCAN_DESIGN` | popup → `content/design.js` | none | `{ ok, snapshot }` |
| `HIGHLIGHT_DESIGN` | popup → `content/design.js` | `{ indexes }` | `{ ok, found, visible }` |
| `CHECK_LINK` | popup → service worker | `{ url }` | `{ ok, status, redirected, finalUrl }` or `{ ok:false, error: 'timeout' \| 'network' }` |

Async listeners must `return true` so Chrome keeps the channel open for `sendResponse`.

## Image object shape

```js
{
  id, order,                      // stable key / page order
  url, kind,                      // kind: 'img' | 'background'
  alt, hasAlt,
  width, height,                  // natural (intrinsic) size, or null
  renderedWidth, renderedHeight,  // size on screen (img only)
  format,                         // 'png'|'jpg'|'webp'|'svg'|'avif'|'gif'|'unknown'
  mime,                           // Content-Type when known
  size, sizeSource,               // bytes; 'timing'|'transfer'|'network'|'data-uri'|null
  duration,                       // ms, Resource Timing (not render time) or null
  cached,                         // transferSize === 0 with a body
  status,                         // 'loaded'|'failed'|'loading'|'lazy'
  httpStatus,                     // from INSPECT_URL, or null
  occurrences,                    // how many times the URL appears
}
```

## Link checker flow

```
Links tab opens (first time only)
  → popup: SCAN_LINKS → content script (links.js)
      classifies every <a>/<area> locally: placeholder #, empty, missing anchor,
      mailto/tel, localhost, insecure, no text   → { links[] }
  → popup shows rows immediately; http(s) rows say "Checking…"
  → popup: CHECK_LINK × N (8 at a time) → service worker
      HEAD (GET if HEAD says >= 400), no cookies, 10 s timeout → { status, redirected, finalUrl }
  → statusFromCheck(): ok | redirect | restricted | broken | error → row updates in place
  → "Show on page": popup: HIGHLIGHT_LINK { indexes } → content script outlines the elements
```

Why split like this: *what a link is* (placeholder, anchor, mailto) is knowable from the DOM alone, so the
content script decides it instantly. *Whether the destination exists* needs a network request that ignores
CORS, so the service worker does it. DOM nodes never leave the page: the content script keeps them in
`globalThis.__webInspectorLinkElements` and the popup refers to them by index.

### Link object

```js
{
  id, order, rawHref,            // rawHref is null for <a> without href
  url,                           // absolute, hash removed (http/https only), else null
  type,                          // http | anchor | placeholder | empty | no-href | javascript | mailto | tel | invalid | other
  kind,                          // internal | external | special
  text, occurrences, elementIndexes,
  issues: [{ code, severity, message }],   // severity: error | warning | info
  status,                        // static | unchecked | checking | ok | redirect | restricted | broken | error | skipped
  httpStatus, finalUrl, checkError
}
```

`linkHealth(link)` collapses this to `broken | warning | pending | skipped | ok` for colours and filters.
Broken = HTTP 4xx/5xx (except restricted codes), unreachable, or any issue with severity *error*.

## Design Inspector flow

```
Design tab opens (first time only)
  → popup injects content/design.js (separate file; only loaded for this tab)
  → SCAN_DESIGN → design.js
      traverse.js : TreeWalker over the DOM (+ open shadow roots), skips hidden/zero-size
                    elements, yields to the browser every ~8 ms, samples above 8,000 elements
      collect.js  : one getComputedStyle per element → counters for colors, fonts, spacing,
                    contrast (text color vs effective background)
      ← snapshot { meta, text, colors, spacing, headings, contrast, contrastStats }
  → popup: analyzeDesign(snapshot)  (pure, utils/design/*)
      typography.js → families, hierarchy, heading/size/weight checks
      palette.js    → color lists, near-duplicates, brand guess, contrast finding
      spacing.js    → base unit, Common/Custom/Possibly inconsistent
  → UI sections render from the report; "Show on page" → HIGHLIGHT_DESIGN { indexes }
  → Download Design.md: markdown.js builds the file, downloadFile.js saves it
```

Key rules:
- **Counts, not records.** The content script sends aggregated counters, so the message stays small on huge pages.
- **Text is counted once per element that owns text**, so inherited font styles don't count every ancestor.
- **Semantic roles come from tags** (`h1`–`h6`, `p`, `button`…). A big `<div>` is "Display text", never an H1.
- **Spacing reads computed longhand values** (already resolved from shorthand, `rem`, `%`, `calc()`), ignores `0`, values over 200px, vertical spacing on inline boxes and `margin: 0 auto` centring, and counts each element once per property type.
- **Spacing classification:** *Common* = used at least max(5, 2% of all usage) times; *Possibly inconsistent* = rarer than that and within 1px of a common value (or of a multiple of the detected 4/8px base); everything else is *Custom* and is **not** flagged.
- **Contrast** uses WCAG AA (4.5, or 3 for large text) against the nearest opaque ancestor background, blending translucent layers. Text over images or gradients is skipped, not failed.
- **Inferred vs detected:** brand colors and CSS tokens are guesses, and are labelled as such in the UI and in Design.md.

## File-by-file reference

| File | Responsibility | Talks to |
|---|---|---|
| `public/manifest.json` | Declares popup, service worker, permissions, icons. Copied to `dist/` verbatim. | Chrome |
| `popup.html` | HTML shell with `#root`; Vite injects the bundle. | `src/popup/main.jsx` |
| `src/popup/main.jsx` | Mounts React. | `App.jsx` |
| `src/popup/App.jsx` | Owns filter/sort state; composes components; derives visible list with `useMemo`. | hook, components, `utils/filters.js` |
| `src/popup/useImageScan.js` | Runs the two-phase scan, handles cancellation (`runId`) and concurrency. | `chromeApi.js` |
| `src/popup/chromeApi.js` | The **only** popup file using `chrome.*`. | content script, service worker |
| `src/popup/ImagesPanel.jsx` | The Images tab (what `App` used to hold). | `useImageScan`, image components |
| `src/popup/LinksPanel.jsx` | The Links tab: filters, sort, CSV export. | `useLinkScan`, link components |
| `src/popup/useLinkScan.js` | Two-phase link scan (classify, then check; concurrency 8, cap 300). | `chromeApi.js` |
| `src/popup/downloadFile.js` | Saves text (CSV) from the popup via Blob + `<a download>`. | `LinksPanel` |
| `src/popup/components/*` | Presentational pieces: `Header`, `Summary`, `Toolbar`, `ImageList`, `ImageCard`. | `App.jsx` (props), `chromeApi.downloadImage` |
| `src/popup/popup.css` | Styles, light/dark via `prefers-color-scheme`. | – |
| `src/content/scanner.js` | Finds images, reads timing, answers `SCAN_IMAGES`. Guarded against double-registration. | popup |
| `src/content/links.js` | Finds links, calls the pure classifier, merges duplicates, highlights elements. | `scanner.js` |
| `src/background/service-worker.js` | `DOWNLOAD_IMAGE`, `INSPECT_URL`, `CHECK_LINK`. | popup |
| `src/utils/format.js` | Format detection, byte/duration formatting, data-URI parsing, filenames. Pure. | all contexts |
| `src/utils/links.js` | Link classification, status mapping, health, filter/sort, summary, CSV. Pure and unit tested. | content script, popup |
| `src/content/design.js` | Design entry: injects only for the Design tab; handles `SCAN_DESIGN` / `HIGHLIGHT_DESIGN`. | popup |
| `src/content/design/traverse.js`, `collect.js`, `outline.js` | DOM walk and sampling; style aggregation and contrast; element outlining. | `design.js` |
| `src/utils/design/color.js` | Color parsing, HEX/RGB, WCAG contrast, ΔE similarity. | content, popup |
| `src/utils/design/sampling.js` | Which elements to inspect on very large pages. | `traverse.js` |
| `src/utils/design/typography.js`, `palette.js`, `spacing.js`, `analyze.js` | Analysis and findings; orchestrator. | popup |
| `src/utils/design/markdown.js` | Builds Design.md and the suggested CSS tokens. | `DesignPanel` |
| `src/popup/DesignPanel.jsx`, `useDesignScan.js`, `components/design/*` | The Design tab UI. | `App.jsx` |
| `src/utils/pool.js` | `runPool`: concurrency limiter shared by both scans. | hooks |
| `src/utils/filters.js` | Filtering, sorting, counting, summary. Pure. | popup |
| `vite.config.js` | Builds the popup (relative `base`, stable filenames). | – |
| `vite.scripts.config.js` | Builds content script + worker as IIFE (`--mode content|worker`). | – |
| `scripts/zip.mjs` | Packages `dist/` for the store. | – |

## Key design decisions

- **Programmatic injection instead of `content_scripts` in the manifest.** The script runs only
  when the user opens the popup, not on every page load. Nothing runs on pages the user never inspects.
- **IIFE builds for content script and worker.** Injected content scripts are classic scripts with
  no `import` support, so Vite bundles everything into one file.
- **Service worker does the header lookups.** Extension pages and workers with `host_permissions`
  can read cross-origin headers that a page-context `fetch` could not (CORS).
- **Re-injection replaces the listener.** The popup injects `scanner.js` on every request. The script removes the
  listener left by the previous injection (`__webInspectorCleanup`) before adding its own, so the newest code
  always answers and listeners never pile up.
- **Link checks start only when the Links tab is opened**, so no network requests happen unless the user asks.
- **No hardcoded data.** Everything shown comes from the live page.
- **`chromeApi.js` boundary.** Keeps components testable and the Chrome surface in one place.
