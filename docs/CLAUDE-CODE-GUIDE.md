# Working on the Gym App with Claude Code in VS Code

This guide gets you from the zip file to a running app, and then shows how to ask Claude Code for changes later without breaking what already works.

## 1. What you have

A working app (milestones M0 and M1 plus swap, equipment pictures, dark mode, how-to link and form notes), 53 tests, and two instruction files Claude Code reads: `CLAUDE.md` (rules) and `docs/build-spec.md` (what to build next). The remaining features are planned in the spec and are built one milestone at a time.

## 2. One-time setup

1. Install **Node.js 22 or newer** from nodejs.org (the LTS button is fine). Check with `node -v` in a terminal.
2. Install **git** if you do not have it (`git --version`).
3. Unzip `gym-app.zip` somewhere permanent, for example `Documents/gym-app`.
4. Check `docs/` holds `build-spec.md`, `logic.md`, `PROGRESS.md` and `prompts/` (with `MASTER-PROMPT.md` and `START-HERE.md`). Build the remaining features by following `docs/prompts/START-HERE.md`.
5. In VS Code choose **File → Open Folder** and pick the `gym-app` folder.
6. Open the integrated terminal (**Terminal → New Terminal**) and run:

```bash
npm install
npm test
npm run dev
```

`npm test` should end with "53 passed". `npm run dev` prints two addresses. Open the **Local** one in your computer's browser. To try it on your phone, connect the phone to the same Wi-Fi and open the **Network** one.

7. Save your starting point in git:

```bash
git init
git add -A
git commit -m "Gym App foundation"
```

## 3. Start Claude Code on the project

Use the Claude Code panel or the terminal in VS Code, whichever you have set up, with the project folder open. Claude Code reads `CLAUDE.md` automatically when it starts in this folder, so you do not need to explain the project again.

First message, to check it understood:

```text
Read CLAUDE.md and docs/build-spec.md Part 7. Tell me in five lines what is already built and what milestone comes next. Do not change any files.
```

## 4. Building the next milestones

> **Use `docs/prompts/START-HERE.md`.** It has a ready kickoff message for every milestone (M1.5 to M10), and the detailed brief Claude Code follows is in `docs/prompts/MASTER-PROMPT.md`. Or simply type `/milestone M2` in Claude Code. The template below is the long-hand version, kept for reference.

**Calisthenics (C0–C10, done in 1.1.0).** The brief is `docs/prompts/CALISTHENICS-MASTER-PROMPT.md`, the spec, logic, code map and user guide are in `docs/calisthenics/`, and `/cmilestone C<n>` runs one milestone. For changes after 1.1.0, use `/change` as below; the calisthenics rules in `CLAUDE.md` still apply (the gym side does not change unless you say so, no new network requests, seed data is read-only). Before publishing a change that touches calisthenics screens, run `node scripts/cali-shots.mjs` and look at the screenshots at 360 px.

Work on **one milestone per session**, and start a fresh session for the next one. The milestone list is at the end of `docs/build-spec.md`. Use this template, changing only the parts in angle brackets:

```text
Read CLAUDE.md, then docs/build-spec.md sections <list>, and docs/logic.md sections <list>.

Task: implement milestone <M#> — <name>.
In scope: <copy the "Covers" cell from the milestone table>.
Out of scope for now: <later milestones>. Leave clean extension points, not stubs that pretend to work.

Acceptance checks (all must pass):
<paste the acceptance checks at the end of that Part>

Work in this order:
1. Reply with a short plan and the files you will create or change. Wait for my OK.
2. Write the tests for any domain logic first.
3. Implement.
4. Run npm test, npm run typecheck and npm run build, and fix failures.
5. Summarise what changed, what passed, and anything you could not do.
```

**Ready to paste for the next step (M2):**

```text
Read CLAUDE.md, then docs/build-spec.md Part 4 and Part 6.3, and docs/logic.md "Core calculations".

Task: implement milestone M2 — Calculations.
In scope: a full src/domain/calc.ts with e1RM, load types (total, per_hand, bodyweight, assisted, band), volume load, effective sets per muscle (1 for primary, 0.5 for secondary), the four personal-record types and the trend rate. Compute an EntryStat when a workout is finished and again after a set is edited, and store it in the entryStats table. Move the existing e1RM code into it.
Out of scope for now: charts, suggestions, body map. Leave clean extension points.

Acceptance checks:
- The Part 4 e1RM example gives 80.0, 79.2 and 83.3.
- Warm-up sets never count in any calculation. Drop sets count as volume but never as a top set or a PR.
- Export, wipe and import gives identical EntryStat values (statistics are rebuilt from sets).

Work in this order: plan first and wait for my OK, tests first, implement, then npm test, npm run typecheck and npm run build.
```

**Ready to paste for the photos, PR wall and recap (M8):**

```text
Read CLAUDE.md, then docs/build-spec.md Part 7.5, 7.6 and Part 6.2.
Task: implement milestone M8 — Photos, records and recap, exactly as Part 7.5 and 7.6 describe. Add a Dexie version 2 with the progressPhotos table and an upgrade function that leaves existing data untouched. Reuse bestE1rm and findNewBests so the PR wall and the summary badge always agree.
Reply with a plan and wait for my OK before writing code.
```

## 5. Asking for modifications later

Small changes need no milestone. Say what you want, where, and how you will know it worked. Examples that fit this code:

| You want | Say this | Where it lives |
| --- | --- | --- |
| 5 swap options instead of 3 | "Change the swap sheet to offer 5 alternatives. The number is SWAP_RESULTS in src/domain/constants.ts; update the swap tests." | `constants.ts`, `domain/swap.ts` |
| A missing exercise | "Add 'Cross-Body Hammer Curl' to the library: Pull, primary biceps, secondary forearms, equipment dumbbell, apparatus dumbbells. Bump seedVersion, update docs/exercises.seed.json, run the catalogue test." | `src/data/seed/exercises.json` |
| A machine picture that looks wrong | "The 45-degree leg press drawing (leg_press_45) is hard to recognise. Redraw it in drawings.tsx following the style rules in CLAUDE.md, then run the contact sheet in light and dark and show me the screenshot." | `components/equipment/drawings.tsx` |
| A new machine | "Add the apparatus 'tib_bar' (tibialis raise bar) to apparatus.ts with name, where to find it and a setup note, draw it, and use it on Tibialis Raise." | `data/apparatus.ts` and `drawings.tsx` |
| A different look | "Make the Pull colour a deeper blue in both themes and check contrast on buttons." | `src/index.css` tokens |
| A new setting | "Add a setting for default rest timer length (60 to 180 seconds). Store it in Settings, add it to Settings, use it in the Logger." | `types`, `repo.ts`, `SettingsScreen.tsx` |
| A different threshold | "Change the new-best rule so it needs 2.5 kg over the old best." | `domain/constants.ts` |
| Something is broken | "When I swap an exercise after logging 2 sets, the new exercise appears first. Reproduce it with a failing test in tests/data.test.ts, then fix it." | wherever the test points |

Habits that make changes safe:

- **Ask for a plan first.** "Reply with a plan and wait" costs one message and prevents wrong guesses.
- **Ask for a failing test before a bug fix.** Then the bug cannot come back unnoticed.
- **One change per session.** Short sessions stay accurate.
- **Name the file or the doc section** when you know it. Claude Code finds things faster and changes less.
- **Say "both light and dark"** for anything visual.

## 6. Keep a safe history with git

After every finished task:

```bash
npm test && npm run typecheck && npm run build
git add -A
git commit -m "Short description of the change"
```

To undo a change you do not like before committing, ask Claude Code, or run `git restore .` (this throws away uncommitted edits). To go back after committing, `git log --oneline` shows the history and `git revert <id>` undoes one commit safely.

## 7. Put it online so the phone can install it

Full steps are in **`docs/DEPLOY.md`**. In short:

1. `npm run build` creates the `dist` folder (then `npm run check:build` and `npm run check:secrets`).
2. **With the Coach (M11), deploy with the Netlify CLI**, because dragging `dist` onto Netlify Drop does not deploy the Coach's server function. Once: `npm install -g netlify-cli`, `netlify login`, `netlify link --name <your-site-name>` (link the existing site; never `netlify init`, which makes a new address with an empty database). Set `GEMINI_API_KEY` and `COACH_PASSCODE` in the Netlify website (Site configuration → Environment variables, "Contains secret values"), never in a file or a chat. Then `netlify deploy` (a draft to test) and `netlify deploy --prod`. Free tier only: no billing account on the Google project; Google may use free-tier content to improve its products. Details: `docs/DEPLOY.md` section 2 and `docs/COACH.md`.
3. Without the Coach, any free https host works: Netlify Drop (drag the folder), Cloudflare Pages (direct upload) or GitHub Pages. GitHub Pages serves from a sub-folder, so build with `BASE_PATH=/your-repo-name/` (PowerShell: `$env:BASE_PATH='/your-repo-name/'; npm run build`; Git Bash: put `MSYS_NO_PATHCONV=1` in front).
4. Open the https address on the phone: Chrome **Install app**, or iPhone Safari **Share → Add to Home Screen**.
5. Settings → **Protect my data**. For the Coach: Settings → Coach → turn it on, type the passcode, **Test connection**.

**Your data belongs to one address.** `localhost`, the Wi-Fi address and the https address each have an empty database of their own. Save a backup on the old address, restore it on the new one. Keep a backup file in Drive or email.

To update: `netlify deploy --prod` (or build and upload `dist` again on a host without the Coach). Your data is not touched; the app shows "New version ready" on Home.

## 8. If something goes wrong

| Problem | Try |
| --- | --- |
| `npm install` fails | Check `node -v` is 22 or higher; delete `node_modules` and run it again |
| Phone cannot open the Network address | Same Wi-Fi? Allow Node through the computer's firewall when asked |
| Text or buttons look wrong after a styling change | Rule in CLAUDE.md: global styles go inside `@layer base`. Ask Claude Code to check `src/index.css` |
| `npm run e2e` cannot find Chrome | Install Google Chrome, or set `CHROME_PATH` to its location |
| The app shows old content after an update | Close all tabs of the app and reopen; the service worker updates on the next open |
| Claude Code seems to forget the rules | Start a fresh session in this folder and begin with "Read CLAUDE.md" |
