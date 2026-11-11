# Gym App — rules for Claude Code

A personal, phone-first gym progress tracker (Push / Pull / Legs, kg, one user, mostly unplanned logging). It is a PWA that stores everything on the phone in IndexedDB.

## Where things are written down
- `docs/prompts/MASTER-PROMPT.md` — **how to work and the detailed brief for every remaining milestone (M1.5–M10).** Read sections 0–5 every session. Where it reconciles the spec with the built code (section 4), it wins.
- `docs/PROGRESS.md` — milestone checklist, decisions log, known issues. Update it at the end of every session.
- `docs/prompts/START-HERE.md` — the user's guide to sessions; slash commands live in `.claude/commands/` (`/milestone`, `/change`, `/verify`, `/status`).
- `docs/build-spec.md` — screens, data model, build order, milestones M0–M8. Part 7 covers swap, equipment pictures, dark mode, how-to link, photos, PR wall and recap.
- `docs/logic.md` — formulas, thresholds and rules, sections 1–12 (e1RM, progression, felt and pain, weekly analysis, suggestions, body weight).
- `docs/exercises.seed.json` — the same data as `src/data/seed/exercises.json`. The one in `src/` is the one the app reads.
- If the two specs disagree, `logic.md` wins on numbers and `build-spec.md` wins on UI and data structure.

## Current status
- Done: M0 skeleton and M1 logging core (first pass): day discs, exercise picker, session, set logger (draft row + Log set), rest timer, history, summary with set edit, swap, 53 equipment drawings, dark mode, how-to link, form notes, backup export/import, basic lifts list. 53 tests.
- Done (M1.5a): Home day choice (last-done line, Suggested next, Same as last time, Other), stale workout dialog, Your usual (2 of last 4, median order) with Select/Clear usual, picker sort and collapsed groups, row "Last: …" line, search across all days, custom exercises (form, machine picker, validation, edit, delete), hide/unhide, Settings → Exercises. 120 tests.
- Next: **M1.5b — Logging and finishing** (see MASTER-PROMPT.md). Then M2 → M10 in order.
- Update this section and `docs/PROGRESS.md` at the end of every milestone.

## Rules
- Stack: React 19 + TypeScript + Vite + Tailwind CSS v4 + React Router + Dexie + Zustand + vite-plugin-pwa. Recharts arrives in M4. Ask before adding any other library.
- Layers: `screens/` → `data/hooks.ts` and `state/` → `data/repo.ts` → Dexie. Any layer may import the pure `domain/`; `domain/` imports only `types/`.
  - `src/domain/` is pure TypeScript: no React, no Dexie, no `Date.now()` (pass the time in). Every function there has unit tests in `tests/`.
  - `src/data/repo.ts` is the only place that talks to Dexie. Screens use `src/data/hooks.ts`.
- Every threshold lives in `src/domain/constants.ts`.
- All weights are kg numbers. Format numbers only in components or `domain/format.ts`.
- Mobile first: design for 390 × 844, tap targets at least 48 px, main controls in the lower half of the screen.
- Never delete user data without a confirmation dialog. Schema changes use a new Dexie version with an upgrade function; never edit version 1.
- `crypto.randomUUID` is not available over plain http on a phone. Use `newId()` from `src/domain/time.ts`.
- Only ticked sets are stored. A workout with no sets is discarded on Finish.

## Equipment pictures (read before adding or changing exercises)
- Every exercise has `apparatus: string[]` — the first item is the main machine or station, the rest are extras (barbell, dumbbells, bench).
- Each apparatus id needs three things: an entry in `src/data/apparatus.ts`, a drawing in `src/components/equipment/drawings.tsx`, and use by at least one exercise. `tests/catalogue.test.ts` fails if any is missing.
- Drawings are schematic SVG on a 120 × 90 canvas and use the classes `.f .t .pad .wt .bnd .gnd` from `src/index.css`. Never put hex colours inside a drawing.
- Show equipment with `<ExerciseThumb>` or `<EquipmentGraphic>`. Run `npx tsx scripts/contact-sheet.tsx light` to see every drawing on one page.

## Styling rules (learned the hard way)
- Colours come from the CSS variables and Tailwind names in `src/index.css`. Dark mode is `data-theme="dark"` on `<html>`. Never hard-code colours in components.
- Any global element style (`button`, `body`, `a`) must sit inside `@layer base`. An unlayered global rule beats Tailwind v4 utilities and silently breaks text colours and spacing. Custom utilities use `@utility`.
- Day colours come from `[data-day="push|pull|legs|core"]` scopes (`--day`, `--on-day`). Put `data-day` on a wrapper; do not pass colours as props.
- Test every visual change in both light and dark.

## Doing a task
Milestones follow MASTER-PROMPT.md section 3. Small changes follow `.claude/commands/change.md`. In both:
1. Reply with a short plan and the files you will create or change. Wait for the OK.
2. Write tests first for any domain logic.
3. Implement.
4. Run `npm test`, `npm run typecheck` and `npm run build`. For anything visible, also run `npm run build && npm run preview -- --port 4173` and then `npm run e2e` (needs Chrome installed).
5. Finish by listing what changed, what passed and anything left undone. Update "Current status" above.
6. Do not commit until the user says so.
