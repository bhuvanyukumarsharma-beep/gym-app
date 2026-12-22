# Putting Gym App online

The app is a folder of static files (`dist/`) plus, since M11, one small server function for the optional Coach (`netlify/functions/coach.mts`). Any host that serves files over **https** runs the app. A phone only installs the app, and keeps its data safely, over https. The Coach needs Netlify, because only Netlify runs the function.

## 1. Build and check

```bash
npm install
npm test && npm run typecheck
npm run build          # creates dist/
npm run check:build    # fails if developer-only sample-data code ended up in dist/
npm run check:secrets  # fails if the repo or dist/ contains an API key or your passcode
```

Try the build on your computer first: `npm run preview -- --port 4173`, then open http://localhost:4173. (The Coach says there is no server there; that is expected.)

## 2. Netlify with the CLI (needed for the Coach)

**Dragging `dist` onto Netlify Drop does not deploy functions.** Use the Netlify CLI against the **same, existing site**, so the address (and therefore the data on your phone) stays the same. Windows PowerShell, in the project folder:

### 2.1 Once
```powershell
npm install -g netlify-cli     # needs Node.js 18.14 or newer
netlify login                  # opens the browser
netlify link --name <your-site-name>
```
- Find the site name (or the **Project ID**, for `netlify link --id <id>`) in the Netlify website: your site → Site configuration → General.
- **Do not run `netlify init`** and do not pick "create a new site": a new site has a new address, and a new address starts with an empty database.
- `netlify link` writes `.netlify/state.json`. It is git-ignored.
- `netlify.toml` in the repo already sets the build command (`npm run build`), the publish folder (`dist`) and the functions folder (`netlify/functions`).

### 2.2 The two secrets (in the website, never in a file)
1. Create a Gemini API key in Google AI Studio: **aistudio.google.com/apikey**. Use the **free tier**: do not add a billing account to that Google project. Google's pricing page says free-tier content may be used to improve its products (paid-tier content is not); the app tells you this before you turn the Coach on.
2. In Netlify: your site → **Site configuration → Environment variables → Add a variable**:
   - `GEMINI_API_KEY` = the key. Tick **Contains secret values**.
   - `COACH_PASSCODE` = a passcode you use nowhere else. Tick **Contains secret values**.
   On the free plan a variable applies to every part of the site; that is fine.
3. Never paste the key into Claude Code, a chat or a file.

### 2.3 Deploy
Save a backup on the phone first (Settings → Save a backup), just in case.
```powershell
netlify deploy           # a draft at a preview address: open it and tap Settings → Coach → Test connection
netlify deploy --prod    # the same build, to your real address
```
The CLI builds before it deploys (`npm run build` from `netlify.toml`); `--no-build` skips that. Variables only reach the function after a deploy, so deploy again after changing one.

Each production deploy uses 15 of the free plan's 300 monthly credits, so about 20 production deploys a month.

### 2.4 After the deploy
1. Open the usual address on the phone. Your workouts are still there (same address, same database). Installed copies show **New version ready** on Home; tap it.
2. Settings → Coach → turn on **Daily AI review** (read the explanation), type the passcode, **Save passcode**, **Test connection** → "Connected".
3. Home → **Get today's review**.

### 2.5 Local testing of the function
```powershell
Copy-Item .env.example .env   # fill in values; .env is git-ignored
netlify dev                    # app and function together, usually on http://localhost:8888
```
Tests never call Gemini and never need a key; the walkthrough replaces the function with a stub.

## 3. Other hosts (no Coach)

### Netlify Drop
app.netlify.com/drop: drag the `dist` folder onto the page. No functions: the Coach answers "There is no Coach server at this address".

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

## 4. Install it on the phone
- **Android (Chrome):** open the address, menu → **Install app** (or **Add to Home screen**).
- **iPhone (Safari):** **Share → Add to Home Screen**.
- Open Settings in the app and tap **Protect my data** so the phone does not clear it automatically.

## 5. Your data belongs to one address
`localhost`, the Wi-Fi address and the https address each have their own empty database. Before switching address: **Settings → Save a backup** on the old one, then **Restore from a backup** on the new one. Keep a backup file in Drive or email every few weeks; it is the only copy if the phone is lost. Photos are never in the backup file; **Settings → Photos** saves them as a separate zip. The Coach passcode is never in the backup either: type it again on a new phone.

## 6. Updating
`netlify deploy --prod` (or, without the Coach, build and upload `dist` again). Data is not touched.

**Releasing 1.1.0 (calisthenics, C10).** The database is still version 3 (since C0), so nothing on the phone changes shape.
1. On the phone: Settings → **Save a backup** and keep the file somewhere safe.
2. On the computer, in the `gym-app` folder: `npm test`, `npm run build`, `npm run check:build`, `npm run check:secrets`.
3. `netlify deploy --prod` (publishes the app and the Coach function together).
4. On the phone: open the app, close it, open it again. Home shows **New version ready**: tap **Reload**. Settings → About says **Gym App version 1.1.0**. Your workouts, plans and equipment are all there.
5. Settings → Coach → **Test connection** → "Connected".

**After calisthenics C9 (the Coach learned calisthenics): the function changed, so deploy the app and the function together, to the same site.**
```powershell
netlify deploy --prod    # builds first (netlify.toml), then publishes the app and the new function
```
Until you do, a phone with the new app gets "The server did not accept the data. Update the app and try again." from the old function (it only knows payload version 1). The new function still answers phones that have not updated yet, in their version. After the deploy: Settings → Coach → Test connection → "Connected", then Get today's review. Your passcode and key do not change. Installed copies show **New version ready** on Home on the next open; tap it to update. Schema changes always use a new database version with an upgrade, so older data opens in newer builds.

## 7. Checks before you publish
| Check | Command |
| --- | --- |
| Unit tests, types, build | `npm test`, `npm run typecheck`, `npm run build` |
| No sample-data code in the build | `npm run check:build` |
| No key or passcode in the repo or `dist/` | `npm run check:secrets` |
| Walkthrough, dark and light | `npm run e2e` and `SCHEME=light npm run e2e` (preview running, Chrome installed) |
| Colour contrast of every token pair | `node scripts/check-contrast.mjs` |
| Accessibility scan (names, tap targets, headings, focus) | `node scripts/a11y.mjs` (`VW=360 VH=740` for a small phone) |
| Works offline (gym, then a calisthenics phone: every screen and a whole workout) | `node scripts/offline.mjs` |
| Speed with 750 workouts | `node scripts/perf-big.mjs` (dev server on 5173 and preview on 4173) |
| Speed with 750 gym and 250 calisthenics workouts (Progress, calisthenics Home, picker, ladder, skill tree, plan) | `node scripts/perf-cali.mjs` |
| Speed of the calisthenics logic (prescription, all ladders, a whole plan; each under 50 ms) | `npx tsx scripts/perf-cali-domain.ts` |
| Calisthenics screen pass: no cut-off names or targets, no sideways scrolling, both themes, 390 and 360 px | `node scripts/cali-shots.mjs [previewUrl] [outDir]` |
| Lighthouse | `npx lighthouse@12 http://localhost:4173/ --only-categories=performance,accessibility,best-practices,seo` |

## 8. If something goes wrong
- **Old content after an update:** close every tab of the app and reopen; the new service worker takes over on the next open.
- **Blank page on GitHub Pages:** `BASE_PATH` is missing or has no trailing slash.
- **Data gone after switching address:** it is still on the old address. Open that one and save a backup.
- **Coach says "Server not set up":** `GEMINI_API_KEY` or `COACH_PASSCODE` is missing in Netlify, or the key was refused by Google. Set it, then deploy again.
- **Coach says "Wrong passcode":** the passcode on the phone differs from `COACH_PASSCODE`. Type it again in Settings → Coach.
- **Coach says "Google's free limit is used up":** wait until 1:30 pm India time (12:30 pm while the US is on summer time).
- **A key was committed or shared by mistake:** rotate it (docs/COACH.md), then remove it from the repo.
