# Production and publishing

## 1. Production build

```bash
npm test
npm run zip        # clean build + web-inspector-<version>.zip
```

The ZIP contains the **contents** of `dist/` (so `manifest.json` is at the ZIP root).
`npm run zip` uses `tar -a`, available on Windows 10+ and macOS. On Linux, zip the folder contents manually
(`cd dist && zip -r ../web-inspector-1.1.0.zip .`).

Before every release bump `version` in `public/manifest.json` (and `package.json`). The store rejects an
upload whose version is not higher than the published one.

## 2. Icons and screenshots

- The icons (16/48/128 px) are plain PNG files in `public/icons/`, copied to `dist/` by the build.
  To change them, replace those three files.
- Store listing needs: a **128×128** icon, at least one **screenshot (1280×800 or 640×400)**, and
  optionally a 440×280 small promo tile.
- Take screenshots of the popup on a recognisable site; show highlighted large/failed images.

## 3. Permission justifications (the store asks for these)

| Permission | Justification text |
|---|---|
| `scripting` | Injects the image scanner into the page the user is inspecting, only when the user opens the popup. |
| `downloads` | Lets the user save an individual image they selected. |
| Host permissions `http://*/*`, `https://*/*` | Needed to read image response headers (Content-Type, size) and check the HTTP status of links on any site the user inspects, and to inject the scanner. Requests are sent without cookies and only when the user opens the extension. No page content is collected or transmitted. |

**Review impact.** Broad host permissions can trigger an in-depth review. A narrower alternative:
remove `host_permissions`, add `"activeTab"` (grants access to the current tab on click), and make the
service worker header lookups optional or move them to `optional_host_permissions` requested at runtime.
The trade-off is less accurate file sizes for cross-origin images.

## 4. Chrome Web Store steps

1. Register a developer account at the Chrome Web Store Developer Dashboard (one-time registration fee).
2. **New item** → upload the ZIP.
3. Fill in: description, category (Developer Tools), language, icon, screenshots.
4. **Privacy** tab: declare single purpose ("Inspect images on the current page"), justify permissions
   (above), state that no user data is collected, and add a privacy policy URL if requested.
5. Submit for review (typically hours to days). Later updates: upload a new ZIP with a higher version.

## 5. Release checklist

- [ ] `npm test` passes
- [ ] Manual test plan in [DEVELOPMENT.md](DEVELOPMENT.md) completed
- [ ] Version bumped
- [ ] Real icons and screenshots in place
- [ ] `npm run zip` and the ZIP loads via **Load unpacked** after extraction
