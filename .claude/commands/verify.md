---
description: Run every Gym App check and report the results
---

Run, in order, and report each result in one line:

1. `npm test`
2. `npm run typecheck`
3. `npm run build`, then `npm run check:build` and `npm run check:secrets`
4. Start `npm run preview -- --port 4173` in the background, then `npm run e2e` and `SCHEME=light npm run e2e`. Stop the preview afterwards.
5. Open the newest screenshots from the walkthrough folder and tell me anything that looks broken (overlaps, cut-off text, unreadable contrast, empty areas without an empty-state message), in light and dark.

Do not change any code. If something fails, explain the likely cause and the file to look at, and ask whether I want it fixed.
