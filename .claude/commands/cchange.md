---
description: Make a small change or fix to the calisthenics part of Gym App safely
argument-hint: what you want changed, in plain words
---

I want this calisthenics change: **$ARGUMENTS**

1. Read `CLAUDE.md`, `docs/calisthenics/CODE-MAP.md`, and the parts of `docs/prompts/CALISTHENICS-MASTER-PROMPT.md` sections 3.2, 3.3 and 8, `docs/calisthenics/SPEC.md` and `docs/calisthenics/LOGIC.md` that apply. Find the files involved.
2. Reply with: what you understood, the files you'll touch, any behaviour that changes for me or for other people using the app, any change to the gym side, and any risk to stored data. If it's a bug, describe how you'll reproduce it with a failing test. If the change touches a ladder, test level, template or other seed data, say so and run `npm run check:cali-seed` afterwards. **Wait for my OK** unless the change only touches text or styling in one component.
3. Make the change. For a bug: failing test first, then the fix. For domain logic: tests first.
4. Run `npm test`, `npm run typecheck`, `npm run build`, `npm run check:cali-seed`. If the change is visible, also run the preview and `npm run e2e` (and `SCHEME=light npm run e2e`), and look at the relevant screenshots in both themes.
5. Add a line to the decisions log in `docs/PROGRESS.md` if you made a choice I should know about.
6. Tell me what changed, what passed, whether the gym side is unchanged, and a suggested commit message. Don't commit until I ask.
