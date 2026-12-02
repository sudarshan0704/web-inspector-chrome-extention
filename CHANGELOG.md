# Changelog

## 1.2.0

### Added
- **Design tab** (Design Inspector).
  - **Colors:** every text, background and border color with HEX, RGB and usage count (click to copy), near-identical shades grouped, likely brand colors (inferred).
  - **Font families** with share of text, plus sizes, weights and line heights.
  - **Text hierarchy** (display, h1–h6, body, small, buttons/labels) from semantic tags and computed styles, with a size bar per role.
  - **Spacing:** margin, padding and gap values with usage counts, an inferred 4px/8px grid, and each value classified as Common, Custom or Possibly inconsistent (rare and 1px from a common value).
  - **Design checks:** too many families/sizes/weights, small or tight body text, H1 smaller than H2 (or any level smaller than the next), skipped heading levels, large non-heading text, WCAG AA contrast failures, near-duplicate colors, off-by-one spacing. "Show on page" for contrast and spacing findings.
  - **Download Design.md:** overview, typography, colors, spacing, checks and suggested CSS tokens (clearly marked as inferred).
- Separate injected script `content/design.js` (fourth Vite target, `--mode design`). It loads only when the Design tab opens.
- New messages: `SCAN_DESIGN`, `HIGHLIGHT_DESIGN`.
- 13 new unit tests (color math, typography, palette, spacing, Design.md).

### Changed
- `App.jsx` mounts the Links and Design tabs lazily, on first open.
- Manifest and package version 1.2.0. No new permissions.

## 1.1.0

### Added
- **Links tab** (broken link checker).
  - Detects placeholder links (`#`, `#!`, `javascript:void(0)`), empty or missing `href`, in-page anchors with no matching element, invalid `mailto:`/`tel:`, leftover `localhost` URLs, insecure `http://` links on https pages, links with no text, and `target="_blank"` without `rel="noopener"`.
  - Requests every internal and external http(s) link through the service worker and reports 404/410/5xx, unreachable hosts, timeouts, redirects (with final URL) and restricted responses (401/403/429, shown as warnings).
  - Filters (health, internal/external), search, sort (problems first), **Show on page** highlighting, **Export CSV**.
- Tabs UI: Images | Links. The Links tab only starts checking when first opened.
- New messages: `SCAN_LINKS`, `HIGHLIGHT_LINK`, `CHECK_LINK`.
- 9 new unit tests for link logic.

### Changed
- **Renamed to Web Inspector** (manifest name, popup title, package and ZIP names, docs).
- **New icon** (magnifying glass over a globe). The icon generator script was removed; the PNGs in `public/icons/` are now ordinary tracked files.
- `App.jsx` now only hosts tabs; the former Images UI moved to `ImagesPanel.jsx`.
- `Header` takes `title`, `note` and `busy` props so both panels can reuse it.
- Content script now replaces its previous message listener on every injection instead of skipping re-registration, so a rebuilt script always takes effect.
- `runPool` moved to `src/utils/pool.js` (shared by both scans).

## 1.0.0

- Images tab: scan `<img>` and CSS backgrounds; format, dimensions, size, load time, failed and lazy detection; filter, sort, download.
