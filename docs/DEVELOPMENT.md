# Development guide

## Setup

```bash
npm install
npm run build
```

Then load `dist/` at `chrome://extensions` (Developer mode → Load unpacked).

> **Windows Application Control note.** If `vite build` fails with *"An Application Control
> policy has blocked this file ... rollup.win32-x64-msvc.node"*, the machine blocks native Node
> add-ons. `package.json` therefore uses an `overrides` entry that swaps Rollup for its WebAssembly
> build (`@rollup/wasm-node`). On an unrestricted machine you may delete the `overrides` block and
> reinstall for faster builds.

## manifest.json explained

| Key | Meaning |
|---|---|
| `manifest_version: 3` | Current extension platform (service workers, no remote code). |
| `name`, `version`, `description` | Shown in `chrome://extensions` and the Web Store. `version` must increase on every upload. |
| `icons` | 16/48/128 px; used in the extensions page, store, and toolbar. |
| `action.default_popup` | HTML opened when the toolbar icon is clicked. |
| `background.service_worker` | Path (inside `dist/`) of the background script. |
| `permissions: ["scripting"]` | Allows `chrome.scripting.executeScript` to inject the scanner. |
| `permissions: ["downloads"]` | Allows `chrome.downloads.download`. |
| `host_permissions: http(s)://*/*` | Lets the extension inject into web pages and `fetch` image headers cross-origin. See [Publishing](PUBLISHING.md) for the review impact. |

There is intentionally no `content_scripts` key; see [Architecture](ARCHITECTURE.md).

## Build output

```
dist/
├── manifest.json                  copied from public/
├── popup.html                     processed by Vite (relative asset paths)
├── assets/popup.js, popup.css     React bundle
├── content/scanner.js             IIFE, injected into pages
├── background/service-worker.js   IIFE, the service worker
└── icons/icon{16,48,128}.png
```

## Daily workflow

1. `npm run watch`
2. Edit code.
3. On `chrome://extensions`, click the reload (↻) icon on Web Inspector.
4. Reopen the popup. (Reloading the extension does not re-inject old content scripts into already-open tabs; refresh the page being inspected if behaviour seems stale.)

## Debugging

| What | How |
|---|---|
| Popup | Right-click the popup → **Inspect**. Console/Network/React behave as on any page. The popup closes on blur, so keep DevTools focused. |
| Content script | Open DevTools on the **inspected page**, Console, switch the context dropdown from `top` to *Web Inspector*. |
| Service worker | `chrome://extensions` → Web Inspector → **Inspect views: service worker**. |
| Manifest/load errors | `chrome://extensions` → **Errors** button on the card. |

Common mistakes:
- **"Receiving end does not exist"**: the content script was not injected (restricted page) or the page predates an extension reload. Refresh the page.
- **Blank popup**: asset paths are absolute. Check `base: './'` in `vite.config.js` and that `dist/popup.html` uses `./assets/...`.
- **Service worker "inactive"**: normal. It wakes on demand.
- **Changes not showing**: you rebuilt but did not click reload on the extension card.
- **`sendResponse` never fires**: the listener forgot to `return true`.

## Tests

`npm test` runs unit tests for `src/utils/*` (format detection, formatting, filtering, sorting).
The scanner and worker depend on Chrome APIs and are verified with the manual plan below.

## Manual test plan

Run each on the live site, then compare with DevTools → Network → Img.

| # | Scenario | Expected |
|---|---|---|
| 1 | Open a news/e-commerce site, click icon | Count matches Network "Img" roughly; thumbnails render |
| 2 | A site serving WebP/AVIF (e.g. any modern CDN site) | Format badges reflect `Content-Type`, not just extension |
| 3 | A page with a large hero image | Card is highlighted amber with "> 500 KB"; "Over 500 KB" stat increments |
| 4 | Add `<img src="/nope.png">` via DevTools, rescan | Card shows red "Failed" (+ `HTTP 404` after refinement) |
| 5 | Page using `loading="lazy"`; scan without scrolling, scroll, rescan | Count grows; unscrolled images show "Lazy (not loaded)" |
| 6 | Page with CSS `background-image` hero | Row with "CSS bg" badge and dimensions |
| 7 | Sort by "Size: large → small" | Largest first; unknown sizes last |
| 8 | Filter chip WEBP | Only WebP rows |
| 9 | Click Download | File saved to the Downloads folder; "Saved ✓" |
| 10 | Download a cross-origin image | Works (downloads API is not CORS-bound) |
| 11 | Open `chrome://extensions` and click icon | Friendly "not allowed on this page" message |
| 12 | Open a `data:` URI image / inline base64 | Size computed from payload; URL truncated in the list |
| 14 | Add `<a href="#">x</a>` and `<a href="javascript:void(0)">y</a>` via DevTools, open Links, Rescan | Both rows red "Problem" with "Placeholder link" badges (instant, no network) |
| 15 | Add `<a href="#nope">` | Red "No element with id or name "nope" on this page" |
| 16 | Link to a 404 page on the same site and one on another site | Red "Broken · 404"; badge shows Internal / External |
| 17 | Link to `https://this-domain-does-not-exist-12345.com` | Red "Unreachable (DNS, connection or SSL error)" |
| 18 | Link to `http://localhost:3000` on an https site | Red "Points to a local development URL" |
| 19 | Link that redirects (`http://github.com`) | Amber "Redirects" with the final URL |
| 20 | Click **Show on page** | Page scrolls to the link and outlines it in red for about 2.5 s |
| 21 | Filter Broken + External, then **Export CSV** | CSV contains every link (not just the filtered ones), problems first |
| 22 | Open the **Design** tab on a normal site | Four tiles, a **Download Design.md** button, then Design checks / Typography / Colors / Spacing sections (checks open by default) |
| 23 | Compare Typography with DevTools → Computed on an `<h1>` and a paragraph | Size, weight, line-height and font match the hierarchy rows |
| 24 | Click a color swatch's **Copy** | Clipboard holds the HEX value (button shows "Copied ✓") |
| 25 | Find a contrast finding and click **Show on page** | The page scrolls to and outlines a low-contrast text element for about 2.5 s |
| 26 | Spacing → filter **Possibly inconsistent**, click **Show** on a row | An example element is outlined |
| 27 | Click **Download Design.md** and open the file | All 6 sections present; tokens section is labelled "(inferred)" |
| 28 | Try a very large page (long Wikipedia article) | Still responsive; panel mentions sampling if over 8,000 elements |
| 29 | `file://` page | Works only if "Allow access to file URLs" is enabled for the extension |
