---
description: Make a small change or fix to the Gym App safely
argument-hint: what you want changed, in plain words
---

I want this change: **$ARGUMENTS**

1. Read `CLAUDE.md` and the parts of `docs/prompts/MASTER-PROMPT.md` sections 2, 3.2, 3.3 and 6 that apply. Find the files involved.
2. Reply with: what you understood, the files you will touch, any behaviour that will change for me, and any risk to stored data. If it is a bug, describe how you will reproduce it with a failing test. **Wait for my OK** unless the change only touches text or styling in one component.
3. Make the change. For a bug: failing test first, then the fix. For domain logic: tests first.
4. Run `npm test`, `npm run typecheck`, `npm run build`. If the change is visible, also run the preview and `npm run e2e` (and `SCHEME=light npm run e2e`), and look at the relevant screenshots in both themes.
5. Add a line to the decisions log in `docs/PROGRESS.md` if you made a choice I should know about.
6. Tell me what changed, what passed, and a suggested commit message. Do not commit until I ask.
