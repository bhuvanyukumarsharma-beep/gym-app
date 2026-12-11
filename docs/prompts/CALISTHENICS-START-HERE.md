# Calisthenics — start here

This is your guide to adding calisthenics to Gym App with Claude Code. You don't need to read the big files yourself; Claude Code does. You need this page.

---

## 1. What's in this kit

| File | What it is | Who reads it |
| --- | --- | --- |
| `docs/prompts/CALISTHENICS-START-HERE.md` | This page: the steps and the messages to send | You |
| `docs/prompts/CALISTHENICS-MASTER-PROMPT.md` | How Claude Code should work, and a detailed brief for each of the 11 calisthenics milestones (C0–C10) | Claude Code |
| `docs/calisthenics/SPEC.md` | Every screen, what it does, the data it stores, the words it uses, and 35 acceptance checks | Claude Code (and you, if you want detail) |
| `docs/calisthenics/LOGIC.md` | The rules: ladders, when to move up, targets, tests, plans, suggestions, safety, all numbers | Claude Code |
| `docs/calisthenics/calisthenics.seed.json` | The data: 126 new exercises, 30 existing ones tagged for calisthenics, 19 ladders, 9 level tests, 11 goals, 11 plan templates, warm-ups, equipment list, glossary | Claude Code (copied into the app in C0) |
| `.claude/commands/cmilestone.md` | The `/cmilestone C1` command | Claude Code |
| `.claude/commands/cchange.md` | The `/cchange …` command for small calisthenics changes | Claude Code |

Your existing files (`CLAUDE.md`, `docs/PROGRESS.md`, `docs/prompts/MASTER-PROMPT.md`, the other commands) stay as they are. Claude Code updates `CLAUDE.md` and `PROGRESS.md` during C0.

---

## 2. One-time setup

1. **Make sure the app is in a good state.** In VS Code, open the `gym-app` folder itself (File → Open Folder). In the terminal:
   ```
   git status
   npm test
   npm run typecheck
   npm run build
   ```
   `git status` should say "nothing to commit". If it doesn't, commit or ask Claude Code what the changes are first.
2. **Back up your data.** On your phone, open the app → Settings → Save a backup. Keep the file in Drive.
3. **Add the kit.** Unzip `calisthenics-kit.zip` into a new empty folder, then copy its `docs` and `.claude` folders into `gym-app`. When Windows asks, choose **merge / replace**; no existing file has the same name, so nothing of yours is overwritten.
4. **Commit the kit** so you have a clean starting point:
   ```
   git add docs .claude
   git commit -m "docs: calisthenics brief, spec, logic and seed"
   ```

---

## 3. The rhythm for every milestone

Same as before:

1. Open a **fresh** Claude Code session in `gym-app`.
2. Type `/cmilestone C0` (then C1, C2 … in order).
3. Claude Code reads the files and replies with a **plan**. Read the "decisions" and "risks". Reply **OK**, or say in plain words what to change.
4. It builds, tests, and checks screenshots. Allow the commands it asks to run.
5. Read its report. Check the line **"Gym side unchanged"** — it should say yes (or explain a small expected difference).
6. Try it on your phone: `npm run dev`, open the Network address on the same Wi-Fi.
7. Ask for fixes in the same session.
8. When happy: "Commit this with your suggested message."
9. Close the session. Next milestone in a new one.

**Order:** C0 → C1 → C2 → C3 → C4 → C5 → C6 → C7 → C8 → C9 → C10.
C8 (drawings) can be done any time after C1 if you want the pictures earlier. If Claude Code suggests splitting C1 or C4 into two (C1a/C1b, C4a/C4b), say yes and do them as two sessions.

---

## 4. Messages to send

### First session (C0)

```
/cmilestone C0
```

If you'd rather type it out:

```
We're adding calisthenics to Gym App. Read CLAUDE.md, docs/PROGRESS.md, docs/prompts/CALISTHENICS-MASTER-PROMPT.md (all of it), docs/calisthenics/SPEC.md sections 2, 18 and 19, docs/calisthenics/LOGIC.md sections 2, 3, 7.1 and 13, and docs/calisthenics/calisthenics.seed.json. Then do milestone C0: survey the code and write docs/calisthenics/CODE-MAP.md, capture the gym baseline, and give me the plan for the foundations. Wait for my OK before changing code. Don't commit.
```

C0 changes nothing you can see. That's on purpose: it lays the data foundations and proves the gym side is untouched.

### Later milestones

```
/cmilestone C1
```

…and so on up to `C10`. If a milestone was split: `/cmilestone C1a`, then in a new session `/cmilestone C1b`.

### If you want to review a plan with me first

Paste Claude Code's plan into this chat and ask "is this plan right?". I'll check it against the brief.

---

## 5. What to try on your phone after each milestone

| Milestone | Try this |
| --- | --- |
| C0 | Nothing new should appear. Open every gym screen; it should look exactly as before. |
| C1 | Settings → Training mode → Both. Tick your equipment. On Home, switch to Calisthenics, tap **Pull**, add negative pull-ups and a hollow hold. Log sets, use the hold timer, tick "Form broke down" once, try **Too hard**, finish, check History. Switch back to Gym: nothing changed. |
| C2 | Open a ladder from the Home strip. Look at the steps and the chart. Use **Set my step**. Start a workout: the target card should say what to aim for and why. Open the skill tree. |
| C3 | Take the level test (about 15–20 minutes, needs your bar). Look at the radar and your starting steps. |
| C4 | Make a plan (goal, days, minutes). Tap **Start** on Next up, do a pair (A1/A2), finish, and see Next up move on. Try editing the plan. On a spare phone or a private browser window, open the app fresh to see the welcome flow. |
| C5 | Start a session and use the warm-up card. Try an EMOM or circuit with the timer. Turn on greasing the groove and log a few sets from Home. |
| C6 | Progress → Ladders and Tests tabs, an exercise's detail page, the PR wall filter, the weekly report. |
| C7 | Mark a wrist pain after a push-up exercise and see the safer suggestion. Check the planche ladder is locked until you meet its foundations. |
| C8 | Info sheets show proper drawings of rings, parallettes and the skill positions. Search the glossary for "EMOM". |
| C9 | Your Coach review mentions your ladders. On a fresh profile, the Coach says it's private. |
| C10 | Everything, both themes, offline (turn on airplane mode after the app has loaded once). |

---

## 6. Small changes later

```
/cchange make the hold timer count-in 5 seconds instead of 3
/cchange add a "Pseudo planche lean" step between planche lean and frog stand
/cchange show the step badge bigger on the session cards
/cchange the push-up test levels feel too hard; make level 3 start at 12
```

For anything that changes the ladders or the rules, Claude Code will check the seed and the tests.

---

## 7. If something goes wrong

- **Tests fail before a milestone starts:** don't continue. Type `/verify` and ask Claude Code to fix it first.
- **A session went badly and nothing is committed:** `git restore .` throws away its changes. Then start a new session.
- **Something on the gym side changed and you didn't want it to:** tell Claude Code in the same session: "The gym Home changed: <what you see>. The gym side must not change. Fix it."
- **Claude Code seems to forget the rules:** start a fresh session; the files remember everything.
- **The phone shows the old version:** close all tabs of the app and reopen; the app shows "New version ready" when it updates.

---

## 8. Sharing the app with other people (after C10)

1. Deploy as before (`docs/DEPLOY.md`): `npm run build` then `netlify deploy --build --prod` to your **existing** site, so your own data stays.
2. Send people the link. They open it, tap **Install** (Android) or **Share → Add to Home Screen** (iPhone), and go through the welcome flow.
3. Their data stays on their phone. You can't see it, and they can't see yours.
4. The AI review stays yours: it needs your passcode. Don't share the passcode.
5. Tell them to save a backup from Settings now and then; there's no account to recover data from.

---

## 9. What the calisthenics side will do when finished

- A **Gym / Calisthenics / Both** choice, with the gym side unchanged.
- **156 bodyweight exercises** with equipment and movement drawings, coaching cues and common mistakes.
- **19 ladders** (push-ups, dips, handstand push-ups, pull-ups, rows, squats to pistols, glute bridges, hamstring curls, calves, planks to rollouts, leg raises, side planks, handstand, L-sit, muscle-up, front lever, back lever, planche, human flag), each showing your step and what it takes to move up.
- **Targets with reasons** every session, including mixing an old and new step while you transition, stepping down when needed, and added weight once bodyweight gets easy.
- A **15–20 minute level test** with a strength profile and starting steps.
- **Plans** for 11 goals (first pull-up, 30 push-ups, handstand, muscle-up, front lever, planche, pistol, L-sit, muscle, general strength, fitness), 2–6 days a week, 20–75 minutes, built around your equipment, in 4-week blocks with a lighter week and a retest. Or build your own.
- **Pairs, circuits, EMOM, AMRAP, Tabata, greasing the groove**, a hold timer and warm-ups that include wrists when needed.
- **Progress**: skill tree, ladder charts, records like "New step: pull-ups", test history, all inside the existing progress screens, body map and weekly report.
- **Safety**: foundations before advanced skills, pain shifts the plan, plain safety notes.
- **For other people**: a welcome flow, plain words with a glossary, no account, no internet needed.
