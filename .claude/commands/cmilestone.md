---
description: Build one calisthenics milestone (e.g. /cmilestone C2) following the calisthenics master prompt
argument-hint: C0 | C1 | C1a | C1b | C2 | C3 | C4 | C4a | C4b | C5 | C6 | C7 | C8 | C9 | C10
---

You are building calisthenics milestone **$ARGUMENTS** of Gym App.

1. Read, in this order: `CLAUDE.md`, `docs/PROGRESS.md`, `docs/calisthenics/CODE-MAP.md` (if it exists; C0 creates it), `docs/prompts/CALISTHENICS-MASTER-PROMPT.md` (sections 0–6 fully, then the section for $ARGUMENTS — C1a/C1b are the halves of C1, C4a/C4b the halves of C4 — then section 8, 9 and the appendices), and the sections of `docs/calisthenics/SPEC.md` and `docs/calisthenics/LOGIC.md` that the milestone's **Read** line lists. For C0, also read `docs/calisthenics/calisthenics.seed.json` and sections 3 and 6 of `docs/prompts/MASTER-PROMPT.md`.
2. Check `docs/PROGRESS.md`: if a milestone that $ARGUMENTS depends on (calisthenics master prompt section 6) isn't done, tell me and stop. C0 needs M11 done.
3. Run `npm test`, `npm run typecheck` and `npm run build`. If anything fails before you change code, report it and stop.
4. Reply with the plan described in section 3.1 step 2 of the calisthenics master prompt (files, types, tables, kv keys, constants, decisions, tests with the worked examples and CA checks they cover, risks, and anything in the brief that doesn't match the code). **Then wait for my OK.**
5. After my OK: tests first for domain logic, then data layer, then UI. Follow every rule in sections 3.2, 3.3 and 8 of the calisthenics master prompt, and sections 3 and 6 of the original master prompt.
6. Verify exactly as section 3.4 says, including the gym regression check (section 3.3 and Appendix B), and look at the new screenshots in both themes at 390 and 360 px wide.
7. Update `docs/PROGRESS.md` and the "Current status" section of `CLAUDE.md`, then give me the report from section 3.5. Don't commit until I ask.

Build only $ARGUMENTS in this session.
