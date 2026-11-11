---
description: Build one Gym App milestone (e.g. /milestone M2) following the master prompt
argument-hint: M1.5a | M1.5b | M2 | ... | M10
---

You are building milestone **$ARGUMENTS** of the Gym App.

1. Read, in this order: `CLAUDE.md`, `docs/PROGRESS.md`, `docs/prompts/MASTER-PROMPT.md` (sections 0–5 fully, then the section for $ARGUMENTS (M1.5a and M1.5b are the two halves of the M1.5 section), then sections 6–7), and the build-spec and logic sections that the milestone's **Read** line lists.
2. Check `docs/PROGRESS.md`: if an earlier milestone that $ARGUMENTS depends on (master prompt section 5) is not done, tell me and stop.
3. Run `npm test` and `npm run typecheck`. If anything fails before you change code, report it and stop.
4. Reply with the plan described in master prompt section 3.1 step 2 (files, types, tables, constants, decisions, tests, risks). **Then wait for my OK.**
5. After my OK: tests first for domain logic, then data layer, then UI. Follow every rule in master prompt sections 3.2, 3.3 and 6.
6. Verify exactly as master prompt section 3.4 says (unit tests, typecheck, build, e2e in dark and light, look at the new screenshots).
7. Update `docs/PROGRESS.md` and the "Current status" section of `CLAUDE.md`, then give me the report from section 3.5. Do not commit until I ask.

Build only $ARGUMENTS in this session.
