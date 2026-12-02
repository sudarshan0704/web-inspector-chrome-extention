# Limitations and accuracy notes

Web Inspector reports what the browser exposes. Treat sizes and timings as approximate.

| Topic | Behaviour | Why |
|---|---|---|
| **Dimensions** | `naturalWidth/Height` are intrinsic pixels, not displayed size. SVGs without intrinsic size may show `—`. | Browser definition. |
| **File size** | Order of preference: Resource Timing `encodedBodySize` → `transferSize` (includes headers) → `Content-Length` / `Content-Range` from the service worker → data-URI payload length. May still be `—`. | Cross-origin responses hide sizes unless the server sends `Timing-Allow-Origin`; some servers omit `Content-Length` (chunked). |
| **Compressed vs. decoded** | Size is the encoded (on-the-wire) file size, not memory/decoded size. | Matches what costs bandwidth. |
| **Cached images** | Resource Timing reports `transferSize: 0`; we show size from `encodedBodySize` when available and tag "Cached". | Cache hits transfer nothing. |
| **Load duration** | Resource Timing `duration` (request start → response end). Not paint/render time; may be tiny for cached assets. | Different measurement. |
| **Timing buffer** | Browsers keep only ~250 resource entries by default. On very busy pages earlier images may have no timing data. | Cannot be enlarged retroactively from a late-injected script. |
| **Format detection** | `Content-Type` (via service worker) beats URL guesses. Without a response, only extension / `?format=` hints / data-URI MIME are used; otherwise `unknown`. Magic-byte sniffing is not implemented. | Extensions are unreliable. |
| **Failed images** | `<img>` that finished with `naturalWidth === 0` (non-SVG) is "failed". HTTP status shown after refinement. Hotlink-protected servers may reject our header request even though the page's own request worked; we never flip a loaded image to failed because of that. | The browser does not expose status codes to page scripts. |
| **Lazy-loaded images** | Native `loading="lazy"` images off-screen and `data-src`/`data-lazy-src`/`data-original` placeholders are listed with status "Lazy". Scroll the page and rescan to load more. JS-driven loaders with other attribute names are missed. | Not downloaded until needed. |
| **CSS backgrounds** | Read from computed styles of up to 6,000 elements and probed by loading off-DOM. `::before/::after`, `image-set()` variants and `mask-image` are not scanned. | Cost/complexity trade-off. |
| **`<picture>` / `srcset`** | We list the source the browser selected (`currentSrc`). Alternatives not chosen are not listed. | They are never requested. |
| **Other image sources** | `<canvas>`, `<video poster>`, `<svg><image>`, `<input type=image>` are not scanned. | Out of scope for v1. |
| **Iframes** | Only the top frame is scanned. | Cross-origin frames need separate injection. |
| **Restricted pages** | `chrome://`, Chrome Web Store, other extensions' pages, PDF viewer cannot be inspected. | Chrome policy. |
| **Downloads** | Uses `chrome.downloads` with the original URL; not CORS-bound. `blob:` URLs from the page may fail; the error is shown on the card. Servers requiring cookies/referrer may return an error file. | URL is fetched by the browser, not by the page. |
| **Refinement cap** | At most 200 images per scan are looked up via the service worker, 6 at a time, 8 s timeout each. | Be gentle with servers. |
| **Link checker: restricted (401/403/429/999)** | Shown as a *warning*, not broken. Sites such as LinkedIn, Cloudflare-protected pages and login-only pages refuse automated requests that work in a browser. | We cannot tell a refusal from a real block. |
| **Link checker: no cookies** | Checks are sent without credentials, so pages behind a login report 401/403 or redirect to the login page. | Deliberate: a GET to a link such as `/logout` must never affect the user's session. |
| **Link checker: soft 404s** | A server that returns **200** with a "page not found" page looks OK. | Only the status code is inspected, not the content. |
| **Link checker: SPA routing** | `<a href="/x">` handled by a client-side router may be valid even if the server returns 404 for `/x` (or the reverse). We report what the server returns. | Server vs. client routing. |
| **Link checker: redirects** | Followed automatically and the final URL is shown. A redirect to a login or error page can still look OK. | Only the final status is reported. |
| **Link checker: cap** | At most 300 unique http(s) links per scan, 8 at a time, 10 s timeout each. Extras show "Not checked". | Be gentle with servers and avoid rate limits. |
| **Link checker: anchors** | `#id` is valid if an element with that id or name exists *at scan time*. Elements added later by JavaScript are missed; rescan after interacting. | DOM snapshot. |
| **Link checker: scope** | Top frame only; `<a>` and `<area>` only. Clickable `<div onclick>` / framework buttons and links inside shadow DOM are not found. | Out of scope. |
| **Link checker: unreachable** | DNS failure, refused connection and bad SSL certificate all show as "Unreachable". | `fetch` does not say which. |
| **Design: what is scanned** | Rendered elements in the top document and open shadow roots. Closed shadow DOM, cross-origin iframes, `::before`/`::after`, and hover/focus states are not scanned. | Not reachable from a content script, or not rendered at scan time. |
| **Design: large pages** | Above 8,000 elements, headings, buttons, inputs, links and landmarks are always included and the rest is sampled evenly. The panel says when this happened. | Keeps the page responsive. |
| **Design: dynamic content** | A snapshot at scan time. Content loaded later (scroll, clicks, SPAs) appears after Rescan. | No live observer. |
| **Design: font families** | We report the first family of the declared `font-family` stack, not necessarily the font that actually rendered (a missing web font falls back silently). | `getComputedStyle` returns the declared stack. |
| **Design: colors** | Only solid CSS colors. Gradients and images are not parsed. Brand colors are a guess (saturated, frequent, visually distinct). | Heuristic. |
| **Design: contrast** | WCAG AA text contrast against the nearest opaque ancestor background. Text over images or gradients is skipped; element `opacity` and overlapping layers are ignored. | A reliable pixel-level check would need rendering. |
| **Design: spacing** | Computed longhand values, counted per element and property. Horizontal margins that look like `margin: 0 auto` centring are skipped, so a few fixed margins can be missed. Values over 200px are ignored. "Possibly inconsistent" is a hint, not an error. | Cannot know the author's intent. |
| **Design: tokens** | Suggested CSS variables come from observed values and are NOT the site's real variables. | The site's own custom property names cannot be read from computed styles. |
| **Design: no responsive analysis** | Styles are read at the current window size only. | A content script cannot resize the viewport. |
| **Privacy** | No data leaves the browser except requests to the image URLs themselves (headers/downloads). Nothing is stored or sent to any third party. | No backend. |
