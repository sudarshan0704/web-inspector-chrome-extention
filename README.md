# Web Inspector

A Chrome extension (Manifest V3) with three tools for the current page:

- **Images tab**: every image with thumbnail, URL, format, dimensions, file size, load time and status.
- **Links tab**: finds broken, placeholder (`#`) and dead links, internal and external.
- **Design tab**: extracts the site's colors, fonts, text hierarchy and spacing, runs basic design checks, and downloads a `Design.md`.

Built with React + Vite, plain JavaScript, no backend.

## Features

| Feature | Where it lives |
|---|---|
| Total image count + summary (total size, large, failed) | `Summary.jsx` |
| Thumbnails, original URL, alt text | `ImageCard.jsx`, `scanner.js` |
| Format detection (PNG, JPG, WebP, SVG, AVIF, GIF) | `utils/format.js` (Content-Type first, URL hints second) |
| Dimensions (`naturalWidth × naturalHeight`) | `scanner.js` |
| File size (Resource Timing, data URIs, `Content-Length`) | `scanner.js`, `service-worker.js` |
| Highlight images > 500 KB | `LARGE_IMAGE_BYTES` in `utils/format.js` |
| Failed image detection (+ HTTP status when known) | `scanner.js`, `service-worker.js` |
| Approximate load duration | Resource Timing `duration` |
| Download individual images | `service-worker.js` (`chrome.downloads`) |
| Filter by format, search, only-large, only-failed | `Toolbar.jsx`, `utils/filters.js` |
| Sort by size / load time | `utils/filters.js` |
| Lazy-load detection (`loading="lazy"`, `data-src`) | `scanner.js` |
| CSS background images | `scanner.js` |

## Links tab (broken link checker)

| Check | How it is detected |
|---|---|
| Placeholder links: `href="#"`, `#!`, `javascript:void(0)` | Classified in the content script, no network needed |
| Empty href, `<a>` without href | Same |
| Broken in-page anchors (`#pricing` with no matching id/name) | Looks up the id in the DOM |
| Invalid `mailto:` / `tel:` | Pattern check |
| Dev URLs left in production (`http://localhost…`, `*.local`) | Hostname check |
| Insecure `http://` link on an `https://` page | Protocol check |
| **404 / 410 / 5xx / unreachable** (internal and external) | Service worker requests each URL (HEAD, then GET) |
| Redirects (shows the final URL) | `response.redirected` |
| Restricted (401/403/429: server refused our check, may be fine) | Reported as a warning, not broken |
| Links with no text / no accessible label | Reads text, aria-label, title, img alt |
| `target="_blank"` without `rel="noopener"` | Info badge |

Extras: **Show on page** scrolls to and outlines the link in the website, filters by health and
internal/external, search, sort (problems first), and **Export CSV**.

## Design tab

| Section | What you get |
|---|---|
| **Design checks** | Findings sorted by severity (warnings first), grouped by Color, Typography, Hierarchy, Spacing |
| **Typography and hierarchy** | Font families with share of text and a copyable stack; display, h1–h6, body, small and button/label roles with size, weight, line-height and font; all sizes, weights and line heights |
| **Colors** | Text, background and border colors with HEX, RGB, usage count and copy; near-identical shades; likely brand colors (inferred) |
| **Spacing** | Every margin, padding and gap value with usage; Common / Custom / Possibly inconsistent; inferred 4px or 8px grid; container widths; "Show" an example on the page |
| **Download Design.md** | The above as Markdown, plus suggested CSS custom properties (marked as inferred) |

Everything is computed from the rendered page's computed styles, locally. See [Limitations](docs/LIMITATIONS.md).

## Quick start

Requires Node.js 18+.

```bash
npm install
npm run build          # creates dist/
```

Load it in Chrome:

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select the `dist/` folder.
4. Open any website (`https://…`), click the Web Inspector icon (pin it from the puzzle-piece menu).

While developing, run `npm run watch` and click the reload icon on the extension card after each rebuild.

## Scripts

| Command | What it does |
|---|---|
| `npm run build` | Clean, build popup + content script + service worker into `dist/` |
| `npm run watch` | Build once, then rebuild each part on change |
| `npm test` | Unit tests for the pure utilities (Node's built-in test runner) |
| `npm run zip` | Build and create `image-inspector-<version>.zip` for the Chrome Web Store |

## Documentation

- [Architecture](docs/ARCHITECTURE.md): components, message protocol, data flow, file-by-file reference
- [Development guide](docs/DEVELOPMENT.md): setup, config explained, debugging, manual test plan
- [Limitations](docs/LIMITATIONS.md): what can and can't be measured accurately, and why
- [Changelog](CHANGELOG.md): what changed in each version
- [Publishing](docs/PUBLISHING.md): production build, store assets, permissions justification

## Project layout

```
manifest.json         -> public/manifest.json (copied to dist/ as-is)
popup.html            HTML entry for the popup
vite.config.js        builds the React popup
vite.scripts.config.js builds content script + service worker as single-file IIFEs
src/popup/            React UI: App (tabs), ImagesPanel, LinksPanel, hooks, components, chromeApi.js
src/content/          scanner.js (images + links), design.js + design/ (Design Inspector), run inside the page
src/background/       service-worker.js: downloads, header inspection, link checks
src/utils/            pure helpers: format.js, filters.js, links.js, pool.js, design/ (color, typography, palette, spacing, markdown)
scripts/              zip packager
tests/                unit tests
docs/                 documentation
```
