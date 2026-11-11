# Start here: building the rest of the Gym App with Claude Code

## What these files are

| File | Job |
| --- | --- |
| `CLAUDE.md` | House rules. Claude Code reads it automatically every session. |
| `docs/prompts/MASTER-PROMPT.md` | The full brief: how to work, and a detailed spec for every remaining milestone (M1.5 to M10). |
| `docs/PROGRESS.md` | Checklist and decisions log. Claude Code ticks it off and adds to it after each milestone. |
| `docs/build-spec.md` | Screens, data model, acceptance checks (Parts 1–7). |
| `docs/logic.md` | Formulas and rules (sections 1–12). |
| `.claude/commands/*.md` | Shortcuts: `/milestone`, `/change`, `/verify`, `/status`. |

## The rhythm

One milestone per Claude Code session:

1. Start a **new** Claude Code session in the project folder.
2. Send the kickoff message for the milestone (below), or type `/milestone M2`.
3. Claude Code replies with a plan and waits. Read it. Reply **OK**, or say what to change.
4. It builds, tests, checks screenshots in light and dark, updates `docs/PROGRESS.md`, and reports.
5. Try it on your phone (`npm run dev`, open the Network address).
6. If you're happy: "Commit this with your suggested message." If not: describe what's wrong in plain words.
7. Close the session. Next milestone, new session.

Order: **M1.5a → M1.5b → M2 → M3 → M4 → M5 → M6 → M7 → M8 → M9 → M10.** M9 (movement pictures) can be done any time after M1.5b if you want it sooner.

## Very first session (do this once)

Open the **`gym-app` folder itself** in VS Code (File → Open Folder → `gym-app`), not the folder above it, so Claude Code finds `CLAUDE.md`. Run `npm install` in the terminal once. Then send:

```text
Read CLAUDE.md, docs/PROGRESS.md and docs/prompts/MASTER-PROMPT.md sections 0 to 5. Then run npm test and npm run typecheck. Tell me in under 10 lines what is already built, what milestone comes next, and anything in the brief you think is unclear, wrong or risky. Do not change any files.
```

## Kickoff message for each milestone

Copy the one you need. Each is the same as typing `/milestone <id>`.

```text
Build milestone M1.5a — Choosing and starting (the first half of the M1.5 section: day choice on Home, exercise picker, your own exercises).
Follow docs/prompts/MASTER-PROMPT.md: read the files in section 1, then sections 2–5, the M1.5 section, and sections 6–7. Reply with your plan (section 3.1 step 2) and wait for my OK before writing code. Build only M1.5a in this session.
```

```text
Build milestone M1.5b — Logging and finishing (the second half of the M1.5 section: session screen, set logger, finishing, history).
Follow docs/prompts/MASTER-PROMPT.md: read the files in section 1, then sections 2–5, the M1.5 section, and sections 6–7. Reply with your plan and wait for my OK before writing code. Build only M1.5b in this session.
```

```text
Build milestone M2 — Calculations and entry statistics.
Follow docs/prompts/MASTER-PROMPT.md: read the files in section 1, then sections 2–4, the M2 section, and sections 6–7. Reply with your plan and wait for my OK before writing code. Build only M2 in this session.
```

```text
Build milestone M3 — Body map: felt and pain.
This is the feature I care about most: it must be easy to tap with a thumb, clear in light and dark, and precise on small muscles. Follow docs/prompts/MASTER-PROMPT.md: section 1 files, sections 2–4, the M3 section, sections 6–7. Plan first and wait for my OK. Build only M3.
```

```text
Build milestone M4 — Progress views and charts.
Follow docs/prompts/MASTER-PROMPT.md: section 1 files, sections 2–4, the M4 section, sections 6–7. Plan first and wait for my OK. You may install recharts. Build only M4.
```

```text
Build milestone M5 — Suggestion engine and targets.
Follow docs/prompts/MASTER-PROMPT.md: section 1 files, sections 2–4, the M5 section, sections 6–7. Plan first and wait for my OK. Every rule needs a positive and a negative test. Build only M5.
```

```text
Build milestone M6 — Weekly analysis, heat maps and body weight goal.
Follow docs/prompts/MASTER-PROMPT.md: section 1 files, sections 2–4, the M6 section, sections 6–7. Plan first, including the hand-calculated expected values for the fixture month, and wait for my OK. Build only M6.
```

```text
Build milestone M7 — Settings, safety and data tools.
Follow docs/prompts/MASTER-PROMPT.md: section 1 files, sections 2–4, the M7 section, sections 6–7. Plan first and wait for my OK. Build only M7.
```

```text
Build milestone M8 — Progress photos, PR wall and monthly recap.
Follow docs/prompts/MASTER-PROMPT.md: section 1 files, sections 2–4, the M8 section, sections 6–7. This adds Dexie version 2: include the migration test in your plan. Ask me before adding fflate. Plan first and wait for my OK. Build only M8.
```

```text
Build milestone M9 — Movement pictograms ("How it moves").
Follow docs/prompts/MASTER-PROMPT.md: section 1 files, sections 2–4, the M9 section, sections 6–7. Plan first and wait for my OK. Render the contact sheet in light and dark and show me the screenshots before you finish.
```

```text
Build milestone M10 — Polish, performance and release.
Follow docs/prompts/MASTER-PROMPT.md: section 1 files, sections 2–4, the M10 section, sections 6–7. Start with a full walkthrough and a list of every problem you find, ordered by how much it would annoy me in the gym. Wait for my OK on the list, then fix them.
```

## Small changes between milestones

Type `/change` followed by what you want, for example:

- `/change the rest timer should vibrate at 2 minutes`
- `/change show 5 swap options instead of 3`
- `/change the leg press drawing is hard to recognise, redraw it`
- `/change after a swap the new exercise appears first instead of after the old one`

## If a session goes wrong

- It starts a different milestone or skips the plan → "Stop. Re-read docs/prompts/MASTER-PROMPT.md section 3.1 and give me the plan first."
- It breaks something that worked → "Run /verify. Find what broke since the last commit (git diff) and fix it without changing behaviour I didn't ask for."
- You don't like the result → `git restore .` throws away uncommitted changes (or ask Claude Code to undo its last change).
- It seems to forget rules → start a fresh session; the files carry everything.
