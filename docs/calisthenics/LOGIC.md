# Calisthenics — logic and knowledge base

> This file is the calisthenics companion to `docs/logic.md`. It holds every formula, threshold, rule and safety principle the calisthenics feature uses. `docs/calisthenics/SPEC.md` says what the screens do; `docs/prompts/CALISTHENICS-MASTER-PROMPT.md` says how to build it. When this file and the spec disagree about a number or a rule, this file wins. When it disagrees with `docs/logic.md` about something both cover (muscle sets, pain, body weight), `docs/logic.md` wins unless a section here says "calisthenics overrides".
>
> Sections are numbered so code comments and tests can cite them, for example `// cali-logic 5.3`.

---

## 1. What calisthenics adds, in one page

Gym progress is mostly *more weight for the same reps*. Calisthenics progress is mostly *a harder version of the same movement*. The whole feature is built on that difference.

A person doing calisthenics has five ways to make an exercise harder, in roughly the order coaches use them:

1. **More reps or longer holds** on the same version (8 push-ups → 12 push-ups; a 10-second L-sit → 20 seconds).
2. **A harder version** of the movement, by changing leverage or base of support (incline push-up → push-up → archer push-up → one-arm push-up). This is the *ladder*.
3. **Slower tempo or a pause**, especially slow lowering (negatives), which builds strength before the full movement is possible.
4. **Less help**: a lighter band, less push from the feet, a lower box.
5. **Added weight**: a vest, belt or backpack once the hardest practical version gets easy.

Studies support the basic idea that bodyweight training done this way builds strength. In a four-week trial, progressive push-up training (moving through harder push-up variations) improved bench press 1RM similarly to bench press training itself, and improved push-up progression more (Kotarsky et al., 2018). Across loading studies, muscle growth was similar for light and heavy loads when sets were taken close to failure, while maximal strength favoured heavier loads (Schoenfeld et al., 2017). Push-up load depends on body angle: a standard push-up loads about 64% of body mass, knees-down about 49%, hands raised on a 61 cm box about 41%, and feet raised on a 61 cm box about 74% (Ebben and colleagues, kinetic analysis of push-up variations). Those numbers are why ladders work: each step is a measurable jump in load.

The app therefore tracks, for every movement:
- **Which step** of its ladder the person is on.
- **How close** they are to the standard for moving up.
- **What to do next session**, and why.

Everything shared with the gym side stays shared: the body map, felt and pain marks, weekly sets per muscle, the heat map, body weight, photos, records, recaps, backups. A muscle worked by pull-ups is the same muscle worked by lat pulldowns.

---

## 2. Vocabulary used in code

| Term | Meaning | Type / field |
| --- | --- | --- |
| Mode | Which side of the app the person is using: gym or calisthenics. A calisthenics session is stored with `day: 'cali'` (the existing indexed field) and a `caliFocus` saying what kind of session it was. | `Session.day`, `Session.caliFocus`, setting `trainingMode` |
| Discipline | Which side an exercise belongs to: `gym`, `cali` or `both`. Absent means `gym`. | `Exercise.discipline` |
| Family | The movement group within calisthenics (21 families, see 3.2). | `Exercise.cali.family` |
| Ladder | An ordered list of steps for one movement goal. 19 in the seed. | `Ladder` |
| Step | One rung of a ladder: an exercise plus its work range and graduation standard. | `LadderStep` |
| Alt | An exercise that counts as the same step (chin-ups for the pull-up step). | `LadderStep.alts` |
| Work range | The reps or seconds to aim for while on a step. | `LadderStep.range` |
| Standard | What must be achieved to move up: sets × value, in N sessions. | `LadderStep.standard` |
| Working step | The step the person is training now. | derived, 4.1 |
| Graduated | A step whose standard has been met. | derived, 4.2 |
| Level score | Step index plus progress within the step, for example 4.6. | derived, 4.4 |
| Kit | The equipment a person has. | `kv` key `cali.kit` |
| Prescription | Next session's target for one exercise: sets, range, target per set, rest, tempo, why. | derived, 5 |
| Plan | A person's programme: a template filled with their steps. | `plans` table |
| Block | Four weeks of a plan, the fourth being a deload with a retest. | derived, 10.6 |
| Test | A level test, stored as a session with `caliFocus: 'test'`. | 9 |
| GTG | Greasing the groove: easy practice sets through the day. | 10.9 |

---

## 3. The exercise library

### 3.1 Shape

Calisthenics exercises use the **same `Exercise` shape as the gym seed** so every existing feature (picker, logger, swap, body map, stats, charts, backup) works on them without special cases. Two additions:

```ts
discipline?: 'gym' | 'cali' | 'both';  // absent = 'gym'
cali?: {
  family: CaliFamily;           // 3.2
  difficulty: number;           // 1 (easiest) to 10 (elite), for sorting and swap distance
  needs: KitItemId[][];         // all-of groups, each an any-of list (3.4)
  wristLoad: 'low' | 'medium' | 'high';
  addLoadOk: boolean;           // can wear a vest or belt
  gtgOk: boolean;               // suitable for greasing the groove
  skill: boolean;               // a balance/skill movement, done fresh, with long rest
  tempo?: string;               // shown on the target card, e.g. "5 s down"
  coaching: string[];           // 2 to 4 plain cues, shown on the info sheet
  mistakes: string[];           // 1 to 3 common mistakes
}
```

The seed file `docs/calisthenics/calisthenics.seed.json` has:
- `exercises`: 126 new calisthenics exercises (`discipline: 'cali'`).
- `overlays`: 30 existing gym exercises (push-up, pull-up, dips, planks and so on) that get `discipline: 'both'` and a `cali` block. **They keep their gym ids**, so a person's existing push-up history counts on both sides.
- `ladders` (19), `tests` (9), `goals` (11), `templates` (11), `warmups`, `cooldown`, `kit` (14 items), `newApparatus` (7 drawings to add), `newPatterns` (12 movement patterns that need pictograms), `glossary` (39 terms), `levelNames`.

`loadType` keeps its gym meaning: `bodyweight` (weight field = **added** kg, so 0 or empty means none), `band` (band-assisted; the band is recorded on the set, 6.2), `assisted` (machine assistance in kg), `total` (for the backpack row). `bwFactor` is given only where it is known with some confidence (it stays `null` for new skill holds, so no fake "volume kg" appears for a planche).

### 3.2 Families

| Area | Families |
| --- | --- |
| Push | `push_horizontal` (push-ups), `push_vertical` (pike to handstand push-ups), `dip` |
| Pull | `pull_vertical` (hangs to one-arm pull-ups), `pull_horizontal` (rows, rear-delt work), `muscle_up` |
| Legs | `squat`, `hinge`, `hamstring`, `calf` |
| Core | `core_anti_extension`, `core_flexion`, `core_lateral`, `core_compression` |
| Skills | `skill_handstand`, `skill_planche`, `skill_front_lever`, `skill_back_lever`, `skill_flag` |
| Other | `conditioning`, `mobility` |

Area of a family is used for balance, tests and the strength profile. `muscle_up` counts as pull; `core_compression` (L-sit) counts as core in volume and as a skill in the skill tree because its ladder is a skill ladder.

### 3.3 Difficulty

`difficulty` is a 1–10 rating used for three things only: sorting within a family in the picker, the swap distance (3.6) and the "Show advanced skills" filter (difficulty ≥ 7 or `skill: true` on an advanced ladder). It is **not** a measure of load and is never charted.

### 3.4 Kit and availability

The kit is a set of `KitItemId`s the person has (seed `kit`, 14 items). `floor` is always present. `wall` is on by default and can be turned off.

An exercise is **available** when every group in `needs` has at least one item in the kit. Example: the feet-elevated row needs `[["low_bar", "rings"], ["raised_surface"]]` = (low bar **or** rings) **and** a raised surface.

```ts
function isAvailable(ex: Exercise, kit: Set<KitItemId>): boolean {
  const needs = ex.cali?.needs ?? [];
  return needs.every(group => group.some(item => item === 'floor' || kit.has(item)));
}
```

Gym-only exercises are never "available" in calisthenics mode unless the person turns off the kit filter. Overlaid exercises (`both`) follow their `cali.needs`.

### 3.5 Patterns and pictograms

The 12 new movement patterns (`support_hold, muscle_up, planche, front_lever, back_lever, handstand, l_sit, human_flag, conditioning, plyo, mobility, scapular`) each need a pictogram in the M9 style. Skill variations that look different (tuck vs straddle planche) have `iconKey: 'cali.<pose>'` — 32 poses — and need their own pictogram because the pattern pictogram can't show the difference. Everything else uses `bodyweight.<pattern>` as before.

### 3.6 Swap ("Machine taken? Swap" becomes "Swap" in calisthenics)

For a calisthenics entry, alternatives are chosen by:
1. Same `family`.
2. Available with the kit.
3. Difficulty within ±1 of the current exercise (widen to ±2 if fewer than 3 results).
4. Not loading a joint with a recent pain mark (same rule as the gym swap: severity ≥ 2 in the last 14 days).
5. Ordered by: same ladder first (its alts, then the neighbouring steps), then by smallest difficulty difference, then by the person's own history (most logged first), then library order.

Return at most `SWAP_RESULTS = 3`. Swapping never changes ladders or the library; it is for today only, as on the gym side.

---

## 4. Ladders, steps and position

### 4.1 Working step

The working step of a ladder is the step the person is training now:

1. If the person set it manually ("Set my step" on the ladder screen) **after** their last logged session on this ladder, use that.
2. Otherwise, the **hardest** step (by index) on which they logged at least `CALI_MIN_SETS_FOR_STEP = 2` working sets in the last `CALI_CURRENT_STEP_WINDOW_DAYS = 28` days. Alts count as their step.
3. Otherwise, the hardest step ever logged with at least 2 working sets.
4. Otherwise, the placement step from their latest level test (9.5).
5. Otherwise, step 0, shown as "Not started".

Working sets are sets with `type` `working` or `failure`. Warm-ups, GTG sets (10.9) and test sets (9.3) never set the working step, but a test result can (rule 4).

### 4.2 Graduation (meeting the standard)

A step is **graduated** when, among the last `CALI_GRAD_WINDOW_SESSIONS = 3` sessions in which the step (or an alt) was logged with working sets, at least `standard.sessions` (seed default 2) sessions **qualify**.

A session qualifies when it contains at least `standard.sets` clean working sets each with value ≥ `standard.value`:
- value = `reps` for reps steps, `seconds` for hold steps;
- a set is **clean** unless `SetRow.formBroke` is true;
- if the step's exercise is `unilateral` (`standard.perSide`), both the left and right sides must each have the required sets. A set logged without a side on a unilateral exercise counts for both sides (matching the gym rule).
- Sets with **added weight** count (they are harder). Sets with a **band** count only if the step itself is a band step (`loadType: 'band'`); a band-assisted pull-up never graduates the pull-up step.

Graduation is permanent once reached: the step stays marked "done" with the date of the second qualifying session, even if performance later drops. A later drop is handled by the step-down rule (5.3 R5), not by un-graduating.

### 4.3 Session score

The **session score** of a step in one session is the value the person achieved across the required number of sets: sort the clean working set values (per side for unilateral, then take the lower of the two sides) in descending order and take the `standard.sets`-th value. Missing sets count as 0.

Examples, standard 3 sets:
- 10, 9, 8 → score 8.
- 12, 11 (only two sets) → score 0, because the third set is missing.
- Left 8, 8, 7 and right 9, 8, 6 → left score 7, right score 6 → score 6.

### 4.4 Progress within a step and level score

```
progress = clamp((bestScore - range.min) / (standard.value - range.min), 0, 1)
```

`bestScore` is the best session score on the working step in the last 3 sessions. If `standard.value === range.min`, progress is 1 when bestScore ≥ that value, else 0.

**Level score** = working step index + progress. Displayed as "Step 5 of 9" and a progress bar ("60% of the way to the next step"). Level score is what the ladder chart plots over time (one point per session where the ladder was trained). It never goes down because of a missed session; it drops only if the working step changes to an easier step.

### 4.5 Stage and ladder level

Each step has a `stage`: `foundation`, `beginner`, `intermediate`, `advanced`, `elite`. These map to levels 1–5 for the strength profile when no test exists (9.6). They also drive the colour of the step marker on the skill tree.

### 4.6 Availability of a step

A step is **available** when its exercise or at least one alt is available with the kit (3.4) and its prerequisites are met (4.8). A step that isn't available is shown with the reason ("Needs rings", "Needs: 10 strict pull-ups"). If the next step isn't available, the person stays on the current one and the `afterTop` rule (5.4) applies as if they were on the last step.

### 4.7 Moving between steps by hand

"Too easy" and "Too hard" on the logger switch **today's** entry to the next or previous available step of the same ladder (the swap mechanism: no sets yet → replace in place; sets logged → insert after). Logging two working sets on the new step makes it the working step (4.1 rule 2). "Set my step" on the ladder screen sets it explicitly (stored in `kv` key `cali.stepOverrides`, `{ [ladderId]: { exerciseId, setAt } }`).

### 4.8 Prerequisites

Some ladders or steps have prerequisites in the seed: a list of `{ label, anyOf: [{ test, min } | { step }], fromStep? }`. A prerequisite is met when any alternative is true:
- `{ test, min }`: the latest result of that test is ≥ min;
- `{ step }`: that step (on whichever ladder it appears) is graduated.

`fromStep` means the prerequisite applies only to that step and harder ones (the handstand push-up ladder lets people do pike push-ups freely but asks for a 30-second wall handstand before upside-down pressing).

Prerequisites are **soft gates**. The app explains them and hides advanced ladders by default (setting "Show advanced skills", off). A person can override per ladder with "I understand, show it anyway", which is stored in `kv` (`cali.prereqOverrides`) and logged in the feed. Overriding never hides the safety notes.

---

## 5. Prescription: what to do next session

`prescribe(input): Prescription` is the calisthenics version of `computeTarget` (logic 7). It is pure and returns:

```ts
interface Prescription {
  exerciseId: string;            // may differ from the slot's current exercise (moving up or down)
  sets: number;
  unit: 'reps' | 's';
  range: { min: number; max: number };
  targets: number[];             // one value per set; per side for unilateral
  addedKg?: number;              // added-load mode (5.5)
  band?: string;                 // band mode (5.6)
  tempo?: string;
  restS: number;
  mixed?: { exerciseId: string; sets: number; targets: number[] }; // transition (5.3 R3)
  ruleId: CaliRuleId;            // which row decided
  why: string[];                 // plain sentences for the Why? sheet
  caution?: string;              // pain or form note
}
```

### 5.1 Inputs

- The step (exercise, range, standard) and the ladder.
- The person's last sessions on that step (and its alts), with sets and `formBroke` flags.
- The slot: sets by level, role, rest (10.3) — or defaults when training without a plan (5.7).
- Goal `rangeBias`: `low` (strength: aim at the lower-middle of the range with an extra set if intermediate+), `mid`, `high` (muscle: aim at the upper half).
- Block week and deload flag (10.6).
- Recent pain marks (logic 8, M3).
- Kit (for "next step available?").

### 5.2 Sets and rest

- Sets come from the slot for the person's level (`beginner`, `intermediate`, `advanced`, derived in 9.6). Free workouts use `CALI_FREE_SETS = 3`.
- Deload week: `max(1, round(sets × CALI_DELOAD_SET_FACTOR))` with `CALI_DELOAD_SET_FACTOR = 0.6`.
- Rest: the slot's `restS`. Defaults by role: skill 120 s, strength 90 s (pairs) or 120 s (straight sets), accessory 60 s, core 60 s, conditioning by format.

### 5.3 Decision table (first matching row wins)

| Row | Condition | Prescription | Rule id |
| --- | --- | --- | --- |
| R0 | A pain mark of severity ≥ 2 in the last 14 days on a joint in this exercise's `jointStress`, or on its primary muscle | Keep the step but cap targets at last session's values (no increase); `caution` text; and raise finding C5 (an easier step or a joint-friendlier swap) | `C5` |
| R1 | Deload week | Deload sets; targets = `range.min` (reps) or `range.min` seconds; why: "Deload week: fewer sets, no pushing to the limit." | `DELOAD` |
| R2 | No session on this step yet | Targets = `range.min` for every set; why: "First time on this step: find your level. Stop each set 1 to 2 reps before your form breaks." | `CALIBRATE` |
| R3 | Transition: the previous step is graduated, this step is not, this step has been logged in at most `CALI_TRANSITION_MAX_SESSIONS = 4` sessions, and in the last session the lowest clean working set on this step was below `range.min` | `mixed`: the first `ceil(sets / 2)` sets on this step (targets = `range.min`, "as many clean reps as you can, up to"), the remaining sets on the previous step at its `range.max`; why: "Mix the new step with the old one until you can do the new one for the bottom of its range." | `TRANSITION` |
| R4 | The step is graduated (4.2) and the next step is available | Move up: next step at its `range.min`; why: "You hit 3 × 8 clean in your last 2 sessions. Next: archer push-ups." Raises finding C1 | `C1` |
| R4b | Graduated, but this is the top step or the next step isn't available | Apply `afterTop` (5.4) | `AFTER_TOP` |
| R5 | Score < `range.min` in each of the last `CALI_BELOW_RANGE_SESSIONS = 2` sessions, and the person is not inside a transition window (R3's conditions on the previous step and session count are not met) | Step down: previous available step at `range.max - 2` (at least its `range.min`), or for band ladders the next stronger band; why names the numbers. Raises finding C4 | `C4` |
| R6 | In each of the last 2 sessions, at least `CALI_FORM_BROKE_SHARE = 0.5` of working sets were marked "Form broke down" | Stay on the step; targets = last session's clean values (no increase); tempo "slow down: 3 s down"; why: "Form broke down on half your sets. Same targets, slower and cleaner." | `FORM` |
| R7 | Otherwise (normal progress) | Double progression (5.4.1); if the last 4 sessions show no score increase over at least 14 days, also raise C3 (stalled) | `C2` |

### 5.4 Progress rules

#### 5.4.1 Double progression within the range

Start from the last session's per-set clean values on this step (per side for unilateral; use the lower side).

- **Reps:** raise the lowest set by `CALI_REP_STEP = 1` (if several sets tie for lowest, raise the first of them). Cap every set at `range.max`. If all sets were already at `range.max`, targets stay at `range.max` and the person is near graduation (the standard may require fewer than all sets at max, so R4 will usually fire first).
- **Holds:** add `max(CALI_HOLD_STEP_S, round(last × CALI_HOLD_STEP_PCT))` seconds to every set, at most `CALI_HOLD_STEP_MAX_S = 5`, capped at `range.max`. `CALI_HOLD_STEP_S = 2`, `CALI_HOLD_STEP_PCT = 0.1`.
- **Range bias:** with `rangeBias: 'low'`, targets above `range.min + ⌈(range.max − range.min) × 0.6⌉` are capped there and the person is encouraged to move up a step instead of chasing very high reps (strength goals). With `'high'`, the first session after a step change starts at the middle of the range, not the bottom.
- **Sets missing last time** (fewer sets than prescribed): the missing sets get the lowest logged value.

#### 5.4.2 After the top step (`afterTop`)

| `afterTop` | What happens once the top available step is graduated |
| --- | --- |
| `add_load` | If the kit has `added_weight` and the exercise has `addLoadOk`, switch to added-load mode (5.5). Otherwise `more_reps`. |
| `more_reps` | Extend the target beyond `range.max` by 1 rep per session up to `round(range.max × 1.5)`. After that, keep targets and suggest added weight (if the kit allows) or a GTG block. |
| `more_time` | Extend holds by 5 s per session up to `range.max × 2`. |
| `none` | Keep targets; nothing to suggest. |

### 5.5 Added-load mode

When a person logs added weight on an exercise with `addLoadOk` (or the plan switches to it under `add_load`), prescriptions for that exercise use the **gym** target logic: `computeTarget` (logic 7, M5) with the exercise's `loadType: 'bodyweight'` and the set's `weightKg` = added kg. Load steps come from `nextLoad` with the person's gym profile; if the person has no gym profile, use 2.5 kg steps. The starting added load is `CALI_ADDED_LOAD_START_PCT = 0.05` of the 7-day body weight average, rounded down to an achievable step, with reps at the bottom of a strength range (5–8). This keeps one source of truth for load progression.

### 5.6 Band mode

The kit stores the person's bands in order from **most help** to **least help** (`cali.kit.bands: { id, label, colourToken }[]`). On a band step, the band is part of the target:
- Graduating with band *b* → next session uses the next lighter band at `range.min`.
- Graduating with the lightest band → the step is graduated; the ladder moves on (to negatives or the full movement, whichever is the next step).
- Below range twice → next stronger band.
A person without bands never sees band steps; the alt (negatives) is used.

### 5.7 Free workouts (no plan)

When the person trains without a plan, prescriptions still apply to every ladder exercise they add: sets `CALI_FREE_SETS = 3`, rest by role, no deload, `rangeBias: 'mid'`. The target card is identical; only "Week 2 of 4" is missing.

### 5.8 RIR and effort guidance

- Strength work: stop each set with about 1–2 clean reps left (RIR 1–2). The last set may go closer (RIR 0–1) on reps exercises. Never "to failure" on skill holds, negatives, or anything marked `skill`.
- Holds: stop when the shape breaks. Only the clean seconds count.
- If RIR logging is on (gym setting), the logger shows the RIR chips on calisthenics sets too. RIR is advice only here; prescription uses reps and the form flag, not RIR.

---

## 6. Logging details

### 6.1 New set fields

```ts
interface SetRow {
  // existing fields unchanged
  formBroke?: boolean;       // "Form broke down" toggle; absent = clean
  band?: string;             // band id from the kit, for band-assisted sets
  gtg?: boolean;             // greasing-the-groove set (10.9)
}
```

`weightKg` keeps its meaning: for `loadType: 'bodyweight'` it is **added** kg (empty = none). `seconds` holds hold times. `side` is used for unilateral exercises.

### 6.2 Units shown

- Reps exercises: "8 reps", per side "8 each side".
- Holds: "20 s", per side "20 s each side". Over 60 s: "1 min 15 s".
- Added load: "+10 kg". Band: the band's label ("Red band").

### 6.3 Hold timer

- Count-in `CALI_HOLD_COUNTDOWN_S = 3` seconds with short beeps, then a count-up with the target marked ("Target 20 s"); a different beep at the target; tap **Stop** to save the seconds into the draft (the person can still edit before **Log set**).
- Optional count-down mode (setting) that stops at the target.
- Beeps use Web Audio (generated tones, no files), respect a **Sounds** setting (on by default) and the phone's silent mode as far as the browser allows. Vibration via `navigator.vibrate` where supported.
- The screen stays awake while the timer runs (existing wake lock).

### 6.4 One-tap repeats

As on the gym side, the draft pre-fills from the prescription (target for that set number) or, without one, from the last set logged today or the same set last time. Logging three prescribed sets takes three taps.

---

## 7. Volume and the shared body map

### 7.1 What counts as a set for muscle volume

`effectiveSetsByMuscle` (logic 6) counts calisthenics sets the same way as gym sets (1 per primary muscle, 0.5 per secondary), with these calisthenics overrides:

| Set kind | Counts as |
| --- | --- |
| Working or failure set, reps or hold | 1 (unchanged) |
| Warm-up set | 0 (unchanged) |
| GTG set (`gtg: true`) | `CALI_GTG_SET_WEIGHT = 0` — practice, far from failure |
| Set inside a circuit, EMOM or AMRAP session (`Session.format` not straight) | `CALI_CONDITIONING_SET_WEIGHT = 0.5` — short rests and sub-maximal effort |
| Test set (session `caliFocus: 'test'`) | 1 — a max effort set is real work |
| Mobility exercise (`family: 'mobility'`) | 0 |

### 7.2 Balance

Push and pull weekly sets keep the logic 9 definitions (push = chest + front delts + triceps; pull = lats + upper back + rear delts + biceps). Because gym and calisthenics sessions are both counted, rule W3 already catches a push-heavy calisthenics routine. Do **not** add a separate calisthenics balance rule.

### 7.3 Felt and pain

The felt sheet, pain marks, safety message (S1) and pain heat map work unchanged on calisthenics entries. Expected muscles come from the exercise's `primary` and `secondary`. The serratus anterior (worked by scapular push-ups and planche work) is not one of the 23 regions; those exercises tag the front delts instead. Say so in the info sheet copy only if asked; it's a known simplification.

---

## 8. Records

Calisthenics records are computed from the same stored stats as gym records (M2's `EntryStat` plus small additions), so the summary badges, PR wall and recaps never disagree.

| Record | Definition | Badge text |
| --- | --- | --- |
| New step | First graduation of a ladder step (4.2). One per step, ever. | "New step: archer push-ups" |
| Rep best | Most clean reps in one working set of this exercise with the same added load (or none) and the same band. | "Most reps: 14" |
| Hold best | Longest clean hold in one working set. | "Longest hold: 32 s" |
| Added-load best | Heaviest added kg for at least `range.min` clean reps. | "Heaviest: +10 kg × 5" |
| Test best | Best result on a level test. | "Test best: 18 push-ups" |

The **first-ever entry of an exercise gets no record flags**, matching M2. The first time a person reaches a new step, the summary says "Started a new step: pull-ups" (not a record) and the graduation later says "New step".

---

## 9. Level tests

### 9.1 Purpose

Tests do three jobs: place a new person on the right step of each ladder, give a simple strength profile (push, pull, legs, core, skills from 1 to 5), and show progress every block.

### 9.2 The tests

From the seed `tests` (protocol text is in the seed and shown before each test):

| Test | Measures | Needs | Required | Levels 1–5 (lower bounds) |
| --- | --- | --- | --- | --- |
| `t_push_up` | Max strict push-ups | — | Yes | 0, 5, 15, 30, 50 |
| `t_pull_up` | Max strict pull-ups | Pull-up bar or rings | If kit has them | 0, 1, 5, 10, 15 |
| `t_row` | Max inverted rows | Low bar or rings | Only when pull-ups < 5 or no bar | 0, 5, 10, 15, 20 |
| `t_dip` | Max dips | Dip bars | Optional | 0, 1, 6, 12, 20 |
| `t_dead_hang` | Hang time (s) | Pull-up bar or rings | If kit has them | 0, 15, 30, 60, 90 |
| `t_hollow` | Hollow hold (s) | — | Yes | 0, 10, 30, 45, 60 |
| `t_squat_step` | Hardest squat step for 5 clean reps each side (20 for two-leg) | — | Yes | by step (seed `stepLevels`) |
| `t_wall_handstand` | Chest-to-wall hold (s) | Wall | For handstand goals | 0, 10, 20, 40, 60 |
| `t_l_sit` | Hardest L-sit step for 10 s | — | For L-sit goal | by step |

These cut-offs are **app levels for placing people on ladders**, not population norms. Say so in the UI ("Levels are a guide for choosing your starting steps").

### 9.3 Running a test session

- A test is a session with `day: 'cali'` and `caliFocus: 'test'`. Each test is an entry with `Entry.testId` set and one working set with the result (reps, seconds, or for `highest_step` tests the reached step's exercise id with its reps).
- Order: dead hang, pull-ups (or rows), push-ups, dips, squat step, hollow hold, then optional skill tests. Rest `CALI_TEST_REST_S = 180` between tests (timer shown, skippable).
- Warm-up: the general and relevant warm-up blocks (10.8) before the first test.
- A person can skip any test; skipped tests keep their previous result for placement.
- Test sessions do not count towards plan rotation (10.5) but do count as training for the weekly heat map (7.1).

### 9.4 Scoring

`levelFor(test, value)`: the highest level whose lower bound ≤ value (1–5). For `highest_step`, the step's level from `stepLevels`.

### 9.5 Placement

`placeOnLadder(ladder, latestResults)`: walk the ladder's `placement` list top to bottom and return the first match:
- `{ test, min }`: latest result ≥ min.
- `{ test, max }`: latest result ≤ max.
- `{ test, step: '@result' }`: the step reached in a `highest_step` test on this ladder.
- `{ test, stepAtLeast, step }`: the `highest_step` test reached at least that step.
- `{ test, step }` alone: the test was taken at all (a catch-all at the end of a list).
If nothing matches, step 0. If the placed step isn't available with the kit, use the nearest easier available step.

Placement writes nothing; it is used by 4.1 rule 4 until the person logs real sessions on that ladder.

### 9.6 Strength profile and training level

Area levels:
- **Push** = max(level(push-ups), level(dips)).
- **Pull** = level(pull-ups) if the person did at least 1 pull-up; otherwise max(1, min(2, level(rows)), min(2, level(dead hang))). Rows and hangs alone can't make someone more than "Building" at pulling.
- **Legs** = level(squat step).
- **Core** = level(hollow hold).
- **Skills** = max of the optional skill tests taken, or none.

If an area has no test result, use the stage level (4.5) of the working step of the area's main ladder (push: push-up ladder; pull: pull-up ladder; legs: squat ladder; core: plank ladder) and mark it "from your training".

**Training level** (`beginner | intermediate | advanced`, used for sets in templates): mean of push, pull, legs, core levels: < 2.5 beginner, < 4 intermediate, else advanced.

### 9.7 Retest

A retest is due at the end of every block (week 4) or `CALI_RETEST_DAYS = 28` days after the last test, whichever comes first (rule C7). Results show change since last time ("Push-ups 12 → 17").

---

## 10. Programming

### 10.1 Goals and templates

The seed has 11 goals and 11 templates. A goal picks a template by days per week (`goal.templates["3"]`), sets `rangeBias`, may add a skill ladder (`skillLadder`) and emphasis ladders, and may suggest a GTG exercise. People can also pick any template directly in the plan wizard ("Choose a plan myself").

Templates are lists of **sessions** (A, B, Upper A…), a **rotation** (the order), and in each session a list of **slots**.

### 10.2 Slots

```ts
interface TemplateSlot {
  key: string;                       // "A1", "B2", "S"
  role: 'skill' | 'strength' | 'accessory' | 'core' | 'conditioning' | 'mobility';
  choose?: LadderId[];               // first usable ladder wins
  exercise?: string;                 // fixed exercise
  goalSkill?: boolean;               // filled from the goal's skill ladder
  support?: { ladder: LadderId | '@goalSkill'; offset: number }; // a step relative to the working step
  fallback?: string[];               // exercises to use if no ladder is usable
  sets: { beginner: number; intermediate: number; advanced: number };
  pair?: string;                     // slots with the same pair letter alternate
  restS: number;
  optional?: boolean;                // dropped first when time is short
  note?: string;
}
```

Filling a slot (`resolveSlot`) when a plan is created **and again at every session start** (so the plan follows the person up the ladders):
1. `goalSkill`: use the goal's skill ladder working step. If the goal has none, drop the slot (except in `ul4_plus_skill`, which uses the handstand ladder).
2. `support`: the working step of that ladder plus `offset` (−1 = one step easier); if that would be below step 0, drop the slot.
3. `choose`: the first ladder in the list that has an available working step. Prefer emphasis ladders of the goal if two are listed.
4. `exercise`: the fixed exercise, if available.
5. `fallback`: the first available fallback exercise.
6. Otherwise the slot is dropped, and the plan screen says why ("No dip bars: using handstand push-ups instead" or "No pull-up bar: pulling is limited to rows and back raises").

### 10.3 Sets and goal adjustments

- Base sets from the slot for the person's training level (9.6).
- `rangeBias: 'high'` (muscle): +1 set on `strength` slots for intermediate and advanced.
- Emphasis ladders: +1 set on their slots (max 5).
- Skill slots: sets are short holds or attempts; rest ≥ 120 s.

### 10.4 Session length and trimming

Estimate each slot:

```
setWork = unit === 'reps' ? target × CALI_SECONDS_PER_REP : target           // CALI_SECONDS_PER_REP = 3
setWork × 2 if perSide
slotTime = sets × (setWork + restS) + CALI_SETUP_S_PER_SLOT                  // 30 s
pairs: for slots sharing a pair letter, per round time = Σ setWork + the larger restS
session = CALI_WARMUP_MIN × 60 + Σ slot or pair times                        // 6 min warm-up
```

If the estimate is over the person's chosen minutes (20, 30, 45, 60, 75):
1. Drop `optional` slots, last first.
2. Reduce `accessory` and `core` slots by one set each, down to 2.
3. Reduce `strength` slots by one set each, down to 2.
4. Drop the skill slot if it isn't the goal's skill.
5. If still over, keep it and say "About 52 minutes".

If under by more than 10 minutes and the training level is intermediate or advanced, add one set to each `strength` slot (once).

### 10.5 Rotation and "Next up"

The plan doesn't tie sessions to calendar days. **Next up** = the session after the last finished plan session in the rotation (A → B → A …). A person who misses a day simply does the next session when they come back. Preferred days (chosen in the wizard) are used only for the week view and for rule C11.

### 10.6 Blocks and deloads

- A plan runs in blocks of `CALI_BLOCK_WEEKS = 4`. Week numbers count from the plan's `blockStartedOn`, Monday-based.
- Week `CALI_DELOAD_WEEK = 4` is a deload: sets × 0.6 (5.2), targets at range bottom, no moving up (R4 still shows the C1 finding but the prescription waits until the next block).
- At the end of week 4, rule C7 suggests a retest, and C8 offers "Start block 2" (which sets `blockStartedOn` to the next Monday). A person can also start a new block early from the plan screen.
- The gym side's G2 deload rule stays for gym sessions. A deload week on the plan marks calisthenics sessions `isDeload: true` so charts shade them (M4).

### 10.7 Coming back after a break

- Gap since the last calisthenics session ≥ `CALI_WELCOME_BACK_DAYS = 10`: the first session back uses last values without increases and one set fewer per slot (min 2). Rule C12 explains it.
- Gap ≥ `CALI_LONG_BREAK_DAYS = 28`: also suggest a retest, and prescriptions start one step easier on skill ladders.

### 10.8 Warm-up and cool-down

`buildWarmup(exercises, kit)` returns blocks from the seed `warmups`:
- **General** always.
- **Wrists** if any exercise has `wristLoad` medium or high.
- **Shoulders** if any exercise is in a pulling, dipping, handstand or lever family; items with `ifKit` are skipped when the kit lacks them.
- **Legs** if any exercise's area is legs.

Plus a **ramp set**: before the first working set of each strength slot, one easy set of the previous step (or the same step) at half the target, logged automatically as a warm-up set only if the person taps it.

Warm-up items are **ticked, not logged** (stored as `Session.warmupDone: string[]`), so they don't clutter history or volume. A **cool-down** card with the seed `cooldown` stretches is offered at the end; also ticked only.

### 10.9 Greasing the groove (GTG)

- Turned on per exercise (`gtgOk` exercises only), often suggested by a goal (`first_pull_up` suggests negatives; `push_ups_30` suggests push-ups).
- Set size = `max(1, round(best recent clean set × CALI_GTG_FRACTION))` with `CALI_GTG_FRACTION = 0.5`.
- A daily target of sets (default 5, range 3–10). The Home card shows "GTG: 2 of 5 sets today (3 pull-ups each)".
- Each GTG set is logged with one tap into a per-day GTG session (`caliFocus: 'gtg'`, auto-finished at the end of the day) with `gtg: true` on the set.
- The app warns, without blocking, if two GTG sets are less than `CALI_GTG_MIN_GAP_MIN = 60` minutes apart or if a set is logged with "Form broke down" ("GTG sets should feel easy. Make them smaller.").
- GTG sets don't count for muscle volume (7.1) or graduation (4.2), but they appear in the exercise's history and charts as a separate series ("practice").
- Browsers can't reliably schedule reminders for a web app that is closed, so there are **no GTG reminders**. Say so on the GTG settings screen.

### 10.10 Workout formats

| Format | Behaviour | Stored as |
| --- | --- | --- |
| Straight sets | Default: all sets of one slot, then the next | `Session.format: 'straight'` |
| Pairs | Slots with the same pair letter alternate: A1 set 1, rest (half the slot rest), A2 set 1, rest, A1 set 2 … | `Entry.group: 'A'` |
| Circuit | All slots once = a round; rest between rounds (`restBetweenRoundsS`); N rounds | `format: 'circuit'`, `Entry.group` = round index on sets |
| EMOM | Each minute starts the next slot's set; work to the target, rest for the remainder | `format: 'emom'` |
| AMRAP | Rounds of all slots as many times as possible in T minutes; log rounds + extra reps | `format: 'amrap'`, `Session.amrapRounds` |
| Tabata | 20 s work / 10 s rest × 8 per exercise; log reps per interval if wanted | `format: 'tabata'` |

The interval timer is driven by a pure `intervalSchedule(format, params)` that returns a list of phases (`{ kind: 'work' | 'rest' | 'countdown', label, seconds, slotKey? }`); the UI plays it.

---

## 11. Suggestion rules for calisthenics

Rules live beside the gym rules (`src/domain/rules/`) with ids `C1`–`C12` and use the same engine, fingerprints, snoozing (`SNOOZE_DAYS = 14`), message templates and Home limit (`MAX_HOME = 3`, shared across gym and calisthenics findings). Safety findings (S1, C5) always come first.

| Id | Name | Fires when | Message template | Priority | Runs |
| --- | --- | --- | --- | --- | --- |
| C1 | Ready to move up | A working step is graduated and the next step is available (4.2, 4.6) | "{exercise}: {sets} × {value} clean in your last {n} sessions. Next time, try {nextExercise}." | High | Session finished |
| C2 | Next targets | Normal progress (R7). Shown on the target card only, never on Home | "Last time {values}. Aim for {targets}." | — | Logger |
| C3 | Stalled | No session-score increase on the working step in the last `CALI_STALL_SESSIONS = 4` sessions spanning ≥ `CALI_STALL_MIN_DAYS = 14` days | "{exercise} has stayed at {score} for {weeks} weeks. Try one of: add a slow negative set at the end, grease the groove on it, or switch to {alt} for two weeks." | Medium | Session finished |
| C4 | Step down | R5 fired | "{exercise}: below {min} for two sessions ({scores}). Drop to {prevExercise} for now and build back up." | High | Session finished |
| C5 | Pain on this movement | Pain mark severity ≥ 2 in 14 days on a joint in the exercise's `jointStress` or its primary muscle, and the exercise was logged after the mark | "You marked {location} pain after {exercise}. Try {friendlierExercise} instead for now. If it lasts or limits movement, get it checked by a physio or doctor." | Safety | Pain saved; session finished |
| C6 | Missing foundations | The person's goal ladder has unmet prerequisites (4.8) | "Planche needs a base first: {unmet labels}. Your plan adds {support ladders} until then." | Medium | Plan created; weekly |
| C7 | Retest due | Block week 4 finished or 28 days since the last test | "Time to retest. It takes about 20 minutes and updates your steps." | Low | App opened |
| C8 | Block finished | The fourth week of the block has passed | "Block {n} done. Start block {n+1}?" with a **Start** action | Low | App opened |
| C9 | Skill practice too rare | Goal has a skill ladder and it was trained fewer than `CALI_SKILL_MIN_PER_WEEK = 2` times a week for `CALI_SKILL_WEEKS = 2` weeks | "Handstands improve with short, frequent practice. Add a 10-minute skill session on a rest day." | Low | Weekly |
| C10 | Big jump in volume | This week's calisthenics working sets > previous 4-week average × (1 + `CALI_VOLUME_JUMP_PCT = 0.3`) and ≥ `CALI_VOLUME_JUMP_MIN_SETS = 20` | "You did {this} sets this week, up from about {avg}. Tendons adapt slower than muscles; keep next week closer to {avg}." | Medium | Session finished |
| C11 | Missed plan sessions | Fewer than (planned days − `CALI_MISSED_PLAN_SESSIONS = 2`) plan sessions in the last 7 days, two weeks running | "You've done {done} of {planned} planned sessions for two weeks. Want a {smaller}-day plan instead?" with **Change plan** | Low | Weekly |
| C12 | Welcome back | First calisthenics session after a gap ≥ 10 days | "Welcome back. Today's targets match last time with one set fewer, to ease back in." | Info | Session started |

Message rules from `MASTER-PROMPT` section 6.3 apply: name the exercise and the numbers, no exclamation marks, safety copy ends with the physio/doctor line, never a diagnosis.

**Friendlier exercise** for C5: the first exercise in the same family with difficulty ≤ the current one that doesn't stress the painful joint, preferring the previous step of the ladder, then alts, then the swap list (3.6). For wrist pain, prefer incline versions and versions on parallettes; don't suggest fist push-ups, which move the load to the knuckles.

---

## 12. Safety

### 12.1 What the app says to everyone, once

On first use of calisthenics (and in Settings → About):

> This app suggests exercises and targets from the numbers you log. It is not medical advice. If you have a heart, lung or joint condition, are pregnant, are recovering from an injury or surgery, or feel chest pain, dizziness or faintness when active, check with a doctor before starting. Stop any exercise that causes sharp pain, tingling or numbness.

### 12.2 Pain

- Pain marks work exactly as on the gym side (logic 8): severity 3 or tingling shows S1 immediately.
- C5 offers a friendlier exercise. The swap list avoids joints with recent pain (3.6).
- The app never says "push through it".

### 12.3 Wrists

Planche, handstand, push-up and L-sit work load the wrists, often in full extension. The app:
- Adds the wrist warm-up block automatically when needed (10.8).
- Suggests parallettes on the info sheet of every `wristLoad: 'high'` exercise ("Parallettes keep the wrist straighter").
- Raises C5 with a wrist-friendly alternative after a wrist pain mark.

### 12.4 Elbows, shoulders and tendons

Straight-arm skills (planche, levers, human flag) put high load on the elbow and the biceps tendon. Coaching consensus is that tendons and ligaments adapt more slowly than muscle, so the app:
- Keeps advanced skill ladders behind prerequisites (4.8) and the "Show advanced skills" setting.
- Uses 4 sets of short holds (not long holds) on lever and planche steps.
- Raises C10 on sudden volume jumps.
- Shows the ladder `note` on the back lever and planche ladders.

### 12.5 Falling, equipment and space

- Handstand steps: the info sheet's first coaching line teaches the bail (turn a hand, step out) before freestanding work.
- Equipment hints in the kit list warn about wheeled chairs, unfixed poles and doorway bars ("Check the bar is rated for your weight and fixed in the frame").
- No exercise in the seed uses chairs as dip bars, towels in doors, or tables as row bars. Don't add them.

### 12.6 Advanced skills visibility

With "Show advanced skills" off (default):
- Ladders with `advanced: true` (muscle-up, front lever, back lever, planche, human flag) appear in the skill tree as locked cards with their prerequisites, and their steps don't appear in the picker except in search.
- Goals that need them still appear in the wizard; choosing one shows C6 and the foundation plan.
Turning the setting on shows everything, with the notes.

---

## 13. Constants

All in `src/domain/constants.ts` (or `src/domain/cali/constants.ts` re-exported), with these names and values.

| Constant | Value | Section |
| --- | --- | --- |
| `CALI_MIN_SETS_FOR_STEP` | 2 | 4.1 |
| `CALI_CURRENT_STEP_WINDOW_DAYS` | 28 | 4.1 |
| `CALI_GRAD_WINDOW_SESSIONS` | 3 | 4.2 |
| `CALI_GRAD_SESSIONS_DEFAULT` | 2 | 4.2 (seed may override per step) |
| `CALI_TRANSITION_MAX_SESSIONS` | 4 | 5.3 R3 |
| `CALI_BELOW_RANGE_SESSIONS` | 2 | 5.3 R5 |
| `CALI_FORM_BROKE_SHARE` | 0.5 | 5.3 R6 |
| `CALI_REP_STEP` | 1 | 5.4.1 |
| `CALI_HOLD_STEP_S` | 2 | 5.4.1 |
| `CALI_HOLD_STEP_PCT` | 0.1 | 5.4.1 |
| `CALI_HOLD_STEP_MAX_S` | 5 | 5.4.1 |
| `CALI_AFTER_TOP_REPS_FACTOR` | 1.5 | 5.4.2 |
| `CALI_AFTER_TOP_HOLD_FACTOR` | 2 | 5.4.2 |
| `CALI_ADDED_LOAD_START_PCT` | 0.05 | 5.5 |
| `CALI_FREE_SETS` | 3 | 5.7 |
| `CALI_DELOAD_SET_FACTOR` | 0.6 | 5.2 |
| `CALI_HOLD_COUNTDOWN_S` | 3 | 6.3 |
| `CALI_GTG_SET_WEIGHT` | 0 | 7.1 |
| `CALI_CONDITIONING_SET_WEIGHT` | 0.5 | 7.1 |
| `CALI_TEST_REST_S` | 180 | 9.3 |
| `CALI_RETEST_DAYS` | 28 | 9.7 |
| `CALI_SECONDS_PER_REP` | 3 | 10.4 |
| `CALI_SETUP_S_PER_SLOT` | 30 | 10.4 |
| `CALI_WARMUP_MIN` | 6 | 10.4 |
| `CALI_SESSION_MINUTES` | [20, 30, 45, 60, 75] | 10.4 |
| `CALI_BLOCK_WEEKS` | 4 | 10.6 |
| `CALI_DELOAD_WEEK` | 4 | 10.6 |
| `CALI_WELCOME_BACK_DAYS` | 10 | 10.7 |
| `CALI_LONG_BREAK_DAYS` | 28 | 10.7 |
| `CALI_GTG_FRACTION` | 0.5 | 10.9 |
| `CALI_GTG_DEFAULT_SETS` | 5 | 10.9 |
| `CALI_GTG_MIN_GAP_MIN` | 60 | 10.9 |
| `CALI_STALL_SESSIONS` | 4 | 11 C3 |
| `CALI_STALL_MIN_DAYS` | 14 | 11 C3 |
| `CALI_SKILL_MIN_PER_WEEK` | 2 | 11 C9 |
| `CALI_SKILL_WEEKS` | 2 | 11 C9 |
| `CALI_VOLUME_JUMP_PCT` | 0.3 | 11 C10 |
| `CALI_VOLUME_JUMP_MIN_SETS` | 20 | 11 C10 |
| `CALI_MISSED_PLAN_SESSIONS` | 2 | 11 C11 |
| `PAIN_WINDOW_DAYS` (existing) | 14 | 3.6, 5.3, 11 |
| `SWAP_RESULTS` (existing) | 3 | 3.6 |

---

## 14. Worked examples (use them as tests)

### 14.1 Moving up the push-up ladder

Step `push_up`: range 5–15, standard 3 × 15 in 2 sessions.
- Session 1: 15, 15, 14 → score 14, not qualifying.
- Session 2: 15, 15, 15 → qualifies.
- Session 3: 15, 15, 15 → qualifies. Two of the last three qualify → **graduated** on session 3's date.
- Prescription for session 4: R4 → `diamond_push_up`, 3 sets, targets 5, 5, 5. Finding C1: "Push-up: 3 × 15 clean in your last 2 sessions. Next time, try close-grip (diamond) push-ups."

### 14.2 Transition

Session 4 on `diamond_push_up` (first time on the step): 4, 3, 3. The lowest clean set (3) is below range min 5, and the previous step is graduated → session 5 prescription R3, `mixed`: 2 sets of diamond push-ups (targets 5, 5) and 1 set of push-ups (target 15).

Session 5: diamond 5, 5 and push-ups 15. The lowest clean diamond set is 5, not below the range, so R3 no longer applies; R5 is skipped inside the transition window; R7 applies. Last per-set values on this step are 5, 5 and the missing third set takes the lowest logged value (5) → 5, 5, 5 → raise the first lowest set → session 6 targets **6, 5, 5**.

### 14.3 Double progression on a hold

Step `tuck_l_sit`: range 10–30 s, standard 3 × 20.
- Last session: 14, 12, 11 s. Next targets: +2 s each (10% rounds to 1, so the 2 s minimum applies) → 16, 14, 13.

### 14.4 Step down

Step `pull_up`: range 3–10. Sessions: 2, 2, 1 (score 1) and 3, 2, 1 (score 1). Both below 3 → R5: previous available step `negative_pull_up` at `range.max − 2` = 4 → targets 4, 4, 4; finding C4.

### 14.5 Unilateral graduation

Step `archer_push_up`: standard 3 × 8 per side. Session: left 8, 8, 8; right 8, 8, 7 → right score 7 → not qualifying.

### 14.6 Session estimate

`fb3_same` for a beginner (no skill goal): pairs A, B, C at 3 sets, core triplet D at 2 sets, with ladder targets around 8 reps (24 s) and holds around 20 s, rest 90 s / 60 s. Each pair round ≈ 24 + 24 + 90 = 138 s × 3 = 6.9 min + 1 min setup → about 8 min per pair × 3 = 24 min; triplet ≈ (24 + 20 + 24 + 60) × 2 + 1.5 min ≈ 5.8 min; warm-up 6 min → about 36 minutes. A 30-minute limit drops D3 (optional) → about 34.5 minutes; D1 and D2 are already at 2 sets; the strength slots drop to 2 sets → about 27 minutes.

### 14.7 Placement

Test: push-ups 9, pull-ups 0, dead hang 35 s, hollow 20 s, squat step `bw_split_squat`. Placement: push-up ladder → `push_up` (9 ≥ 8). Pull-up ladder → `negative_pull_up` (no pull-ups, but hang 35 s ≥ 30). Row ladder → no row result and fewer than 1 pull-up, so no rule matches → step 0, `incline_row`. Squat ladder → `bw_split_squat` (the step reached in the test). Plank ladder → `hollow_hold` (hollow 20 s ≥ 15). Profile: push 2 (9 push-ups), pull max(1, min(2, level of a 35 s hang = 3)) = 2 (rows not tested, so ignored), legs 2, core 2 (20 s) → mean 2 → training level **beginner**.

---

## 15. Sources

- Kotarsky CJ, Christensen BK, Miller JS, Hackney KJ. Effect of progressive calisthenic push-up training on muscle strength and thickness. *J Strength Cond Res* 2018;32(3):651–659. https://pubmed.ncbi.nlm.nih.gov/29466268/
- Schoenfeld BJ, Grgic J, Ogborn D, Krieger JW. Strength and hypertrophy adaptations between low- vs. high-load resistance training: a systematic review and meta-analysis. *J Strength Cond Res* 2017;31(12):3508–3523. https://pubmed.ncbi.nlm.nih.gov/28834797/
- Ebben WP and colleagues (Wurm B, VanderZanden T, Spadavecchia M, Durocher J, Bickham C, Petushek E). Kinetic analysis of several variations of push-ups. ISBS conference proceedings. https://ojs.ub.uni-konstanz.de/cpa/article/view/4457
- Ladder orders, templates and coaching cues follow widely taught bodyweight progressions (the r/bodyweightfitness Recommended Routine structure of paired exercises and a core triplet, and gymnastics strength progressions for levers, planche and handstand). They are written in the app's own words. Treat thresholds and test levels as app conventions, not research findings.
