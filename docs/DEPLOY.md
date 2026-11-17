# Putting Gym App online

The app is a folder of static files (`dist/`). Any host that serves files over **https** works. A phone only installs the app, and keeps its data safely, over https.

## 1. Build

```bash
npm install
npm test && npm run typecheck
npm run build        # creates dist/
npm run check:build  # fails if developer-only sample-data code ended up in dist/
```

Try the build on your computer first: `npm run preview -- --port 4173`, then open http://localhost:4173.

## 2. Pick a host

All three below are free and need no server.

### Netlify Drop (quickest)
Go to app.netlify.com/drop and drag the `dist` folder onto the page. You get an https address at once. To update: drag the new `dist` onto the same site's Deploys page.

### Cloudflare Pages
Create a Pages project, choose "Direct upload" and upload `dist`. The address is `https://<name>.pages.dev`.

### GitHub Pages (app lives in a sub-folder)
The address is `https://<you>.github.io/<repo>/`, so build with that folder as the base path:

```bash
# macOS / Linux. In Git Bash on Windows put MSYS_NO_PATHCONV=1 in front, or it rewrites the path.
BASE_PATH=/<repo>/ npm run build
```
```powershell
# PowerShell
$env:BASE_PATH='/<repo>/'; npm run build
```

Publish the contents of `dist` to the `gh-pages` branch (or with a Pages workflow). Keep the leading and trailing slash in `BASE_PATH`, and open the app at the address **with** the trailing slash.

The build writes the file addresses, the service worker, the install manifest (`start_url`, `scope`) and the router base from `BASE_PATH`. The browser walkthrough passes against a `/gym-app/` build.

## 3. Install it on the phone
- **Android (Chrome):** open the address, menu → **Install app** (or **Add to Home screen**).
- **iPhone (Safari):** **Share → Add to Home Screen**.
- Open Settings in the app and tap **Protect my data** so the phone does not clear it automatically.

## 4. Your data belongs to one address
`localhost`, the Wi-Fi address and the https address each have their own empty database. Before switching address: **Settings → Save a backup** on the old one, then **Restore from a backup** on the new one. Keep a backup file in Drive or email every few weeks; it is the only copy if the phone is lost. Photos are never in the backup file; **Settings → Photos** saves them as a separate zip.

## 5. Updating
Run `npm run build` and upload `dist` again. Data is not touched. Installed copies show **New version ready** on Home on the next open; tap it to update. Schema changes always use a new database version with an upgrade, so older data opens in newer builds.

## 6. Checks before you publish
| Check | Command |
| --- | --- |
| Unit tests, types, build | `npm test`, `npm run typecheck`, `npm run build` |
| No sample-data code in the build | `npm run check:build` |
| Walkthrough, dark and light | `npm run e2e` and `SCHEME=light npm run e2e` (preview running, Chrome installed) |
| Colour contrast of every token pair | `node scripts/check-contrast.mjs` |
| Accessibility scan (names, tap targets, headings, focus) | `node scripts/a11y.mjs` (`VW=360 VH=740` for a small phone) |
| Works offline | `node scripts/offline.mjs` |
| Speed with 750 workouts | `node scripts/perf-big.mjs` (dev server on 5173 and preview on 4173) |
| Lighthouse | `npx lighthouse@12 http://localhost:4173/ --only-categories=performance,accessibility,best-practices,seo` |

## 7. If something goes wrong
- **Old content after an update:** close every tab of the app and reopen; the new service worker takes over on the next open.
- **Blank page on GitHub Pages:** `BASE_PATH` is missing or has no trailing slash.
- **Data gone after switching address:** it is still on the old address. Open that one and save a backup.
