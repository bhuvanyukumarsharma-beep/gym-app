# Gym App — Build Specification v1

Nov 11, 2026 · @Bhuvanyu Kumar Sharma

## How to use this spec

This spec turns the six-part plan into detail you can build from. Parts 1–6 below map one-to-one to the plan's sections, followed by answers to its open questions and a build order with ready-to-adapt prompts for Claude Code. Each Part ends with **acceptance checks**: short statements that must be true before that part is done, which Claude Code can turn into tests.

**Three documents work together**

| Document | What it owns | If they disagree |
| --- | --- | --- |
| This spec | Screens, behaviour, data model, build order | Wins on UI and data structure |
| [Gym App — Logic & Knowledge Base](https://claude.ai/artifact/Qc8dEG5Sb1wL9eSNfTgwcg) | Formulas, thresholds, progression and suggestion rules, sources | Wins on every number and rule |
| [Gym App — Exercise Database](https://claude.ai/artifact/PWesx8FYXqEMX1emtZPutP) | The 188 exercises, 23 muscle regions, weekly targets | Wins on exercise data |

**In scope for version 1:** one user (you), an installable phone web app that works offline, kg only, Push / Pull / Legs / Other days, set logging, the body map with felt and pain marks, progress charts, rule-based suggestions, a weekly analysis, body weight tracking, and backup export and import.

**Out of scope for version 1** (kept in mind so the data model doesn't block them later): login and cloud sync, planned programs, AI-generated advice, next-day soreness logging, a rest timer, nutrition, wearables, and sharing.

**Conventions used throughout**

- IDs for muscles, joints and exercises are the snake\_case IDs from the database (for example `chest_upper`, `barbell_bench_press`). They never change.
- Every weight is stored in kg as a number. Dates are stored as ISO 8601 strings in device local time (India Standard Time for you).
- **Must** marks something version 1 cannot ship without. **Should** means it is wanted but can slip to 1.1.

**Words with a fixed meaning**

| Term | Meaning |
| --- | --- |
| Session | One gym visit, from Start to Finish |
| Entry | One exercise inside a session |
| Set | One row of weight and reps inside an entry |
| Working set | Any set that is not a warm-up; only these count in calculations |
| Top set | The working set with the highest load in an entry |
| e1RM | Estimated 1-rep max (Logic doc, section 6) |
| Effective sets | Weekly set count per muscle: 1 per set as primary, 0.5 as secondary |
| Target | What the suggestion engine proposes for the next session of an exercise |

## Tech stack and architecture

Build version 1 as a **progressive web app (PWA)**: a website that installs to your phone's home screen, opens full-screen like an app, and works offline. It runs on Android and iPhone without an app store, and it is quick to change, which suits an app that is still finding its shape. All data stays on the phone in the browser's database, backed up by an export file.

**Recommended stack** (Claude Code should use the current stable version of each)

| Layer | Choice | Why |
| --- | --- | --- |
| Language | TypeScript | The data model has many linked types; the compiler catches mistakes |
| UI framework | React, built with Vite | Widely used, fast to develop, well known to Claude Code |
| Styling | Tailwind CSS | Quick, consistent mobile layouts |
| Navigation | React Router | One URL per screen, so the back button works |
| Local database | IndexedDB through Dexie.js | Works offline, supports indexes, and has live queries that refresh the UI |
| In-progress session state | Zustand | Small store for the session being logged right now |
| Charts | Recharts | Line and bar charts with little code |
| Body map | Own SVG React component | Needs exactly 23 regions and custom layers (Part 3) |
| Offline and install | vite-plugin-pwa | Generates the service worker and manifest |
| Tests | Vitest for logic, Playwright for flows on a phone-sized screen | The rule engine must be tested with fixed example histories |
| Hosting | Any free static host (Netlify, Vercel or GitHub Pages) | There is no server in version 1 |

**Keeping your data safe**

- **Install to the home screen.** Safari deletes IndexedDB and other script-written storage for websites that go unused for seven days, but [this rule does not apply to PWAs added to the home screen](https://web.dev/articles/storage-for-the-web). On first launch in a normal browser tab, the app shows a one-time banner asking you to install it.
- **Ask for persistent storage** on first launch, so the browser does not clear the data when space runs low.
- **Backups.** Settings has **Export backup**, which saves one JSON file, and **Import backup**, which replaces all data after a confirmation. After 7 days without a backup, the home screen shows a reminder.

**Architecture: four layers, with logic kept separate from screens**

1. **Screens** (React): only display data and send user actions.
2. **Hooks and stores**: connect screens to data (Dexie live queries and the Zustand session store).
3. **Domain logic** (plain TypeScript, no React, no database): e1RM, effective sets, PRs, trends, progression decisions, suggestion rules, weekly analysis. Each is a pure function from data to result, so it can be tested on its own and reused if a native app is built later.
4. **Data layer**: Dexie tables, repository functions (for example `getLastEntriesForExercise`), the seed import, and backup export and import.

**Folder layout**

```
gym-app/
  docs/                 this spec, the Logic doc and the seed file, exported as Markdown and JSON
  public/               icons, manifest, body map SVG
  src/
    app/                routes, layout, bottom navigation
    screens/            Home, DayPicker, ExercisePicker, Session, SetLogger,
                        SessionSummary, History, Progress, ExerciseDetail,
                        MuscleDetail, BodyWeight, Weekly, Settings
    components/         BodyMap, Stepper, SetRow, ExerciseCard, ExerciseIcon,
                        SuggestionCard, PainSheet, Chart wrappers
    domain/             calc.ts, progression.ts, suggestions/, weekly.ts,
                        bodyweight.ts, swaps.ts, constants.ts  (pure, tested)
    data/               db.ts (Dexie schema), repos/, seed/exercises.json,
                        backup.ts
    state/              sessionStore.ts
    types/              shared TypeScript types (Part 6)
  tests/                unit tests for domain/, Playwright flows
  CLAUDE.md             rules for Claude Code (Build plan section)
```

**Later path to a native app:** if you ever want a store app, React Native with Expo can reuse `domain/` and `types/` unchanged. Only the screens and the data layer would be rewritten.

## Screens and navigation

The app has four bottom tabs (Home, History, Progress, Settings). The whole logging flow runs straight down from Home, so nothing about a workout is more than one tap from the next step.

&#91;embedded content: screen map · 4 bottom tabs, 18 screens and sheets\]

Dashed boxes are sheets or forms that slide over the screen they belong to, so you never lose your place in a session. Progress's five sub-tabs are Exercises, Muscles, Balance, Body weight and Feed (Part 4).

**Home screen, top to bottom** (not covered elsewhere):

1. A **Start workout** button, replaced by the resume banner when a session is open.
2. Up to 3 suggestion cards (Part 5), with safety findings first.
3. **This week:** a small front-and-back volume heatmap, with sessions done so far. Tapping it opens the weekly report.
4. **Last session:** date, day type, exercises, and any PRs.
5. A **+ Weigh-in** button, showing your current 7-day average.
6. A backup reminder after 7 days without one.

## Part 1 — Day types and the exercise picker

A day type is a **pick-list, not a routine**. Tapping Push shows every push exercise, with the ones you actually do floating to the top. You tick today's exercises and start. Nothing is planned in advance, and nothing stops you adding a pull exercise on a push day.

### 1.1 Day picker screen

Reached from **Start workout** on Home.

- **Four large buttons:** Push, Pull, Legs, Other. Each one shows when you last did that day, such as "Last: Tue 4 Nov · 6 exercises", or "Not done yet".
- **Suggested next:** a small badge on the day after your last finished Push, Pull or Legs day, in the order Push → Pull → Legs → Push. It is only a hint, and Other days don't move the rotation.
- **Same as last time:** under each day button, a link that skips the picker. It starts a session with the exact exercises of your last session of that day type, in the same order.
- **Resume banner:** if a session is still open (Part 2.8), the picker is replaced by "Resume Push from 6:40 pm?" with **Resume** and **Discard** buttons.

### 1.2 Exercise picker screen

Layout from top to bottom:

1. Header: "Push · pick exercises", with the number selected so far.
2. Search box. It matches any part of the name, ignoring case, and searches **all** days. Results show a small day tag.
3. Equipment filter chips: All, Barbell, Dumbbell, Machine, Cable, Bodyweight, Other. Machine covers `machine`, `plate_machine` and `smith`; Other covers kettlebell, band, landmine, plate, EZ-bar and trap bar.
4. **Your usual** section, explained below.
5. The day's sub-groups as collapsible sections, for example Chest (25), Shoulders (20) and Triceps (16) on Push. The sub-group rules are in the Logic doc, section 4.
6. A sticky bottom button: **Start with 4 exercises**. With nothing ticked it reads **Start empty**, and exercises can be added during the session.

**Each exercise row** shows its icon (40 px), the name, a sub-line with your last top set and when ("Last: 60 kg × 10 · 5 days ago", or "Not done yet"), a note symbol if a machine note exists, and a tick box.

- Tapping the row ticks or unticks it. The order you tick in becomes the starting order in the session.
- Tapping the icon opens an **info sheet** without leaving the picker. It shows the expected body map, the form cue, your last 3 sessions of the exercise, and its current target.

**Sorting inside each sub-group:**

1. Number of sessions in the last 56 days that included the exercise, highest first.
2. Then the date last done, most recent first.
3. Then database order.

**Your usual** lists exercises that appear in at least 2 of your last 4 sessions of this day type, in the median position you usually do them. A **Select usual** button ticks all of them at once. An exercise logged on a different day type at least twice (for example face pulls on Push) appears in that day's Your usual as well, so the list adapts to how you really train. The section is hidden until you have 2 sessions of that day type.

**Other day** shows every sub-group from all four days, all collapsed, plus a **Your usual (any day)** section built from your last 4 Other sessions.

### 1.3 Your own exercises

An **Add exercise** link sits at the bottom of the picker and of search results with no match (the name you typed is pre-filled).

| Field | Required | Default |
| --- | --- | --- |
| Name | Yes, must be unique | What you typed in search |
| Day | Yes | The day you are picking for |
| Equipment | Yes | None |
| Primary and secondary muscles | At least 1 primary | None. Chosen on the body map: tap once for primary, twice for secondary, three times to clear |
| Movement pattern | No | `other` (draws a generic pictogram) |
| Measure | Yes | Reps |
| One side at a time | No | Off |
| Rep range | No | Isolation 10–15, compound 8–12 |
| Weight step (kg) | No | Barbell or EZ-bar 2.5, dumbbell 2, cable 2.5, machine 5, plate-loaded 5, bodyweight none |
| Joints stressed | No | None |
| Form cue | No | Empty |

- The ID is `custom_` + the name in snake\_case + 4 random characters. It never changes, even if you rename the exercise.
- Editing an exercise's muscles changes every calculation from then on, past weeks included. Calculations always read the exercise's current definition, which keeps the logic simple.
- **Hide from lists** works on any exercise, from the database or your own. Hidden exercises keep their history, still appear in search, and can be unhidden in Settings. Nothing can be deleted while it has logged sets.

### 1.4 Edge cases

- **Fresh install:** there is no history, so Your usual is hidden and sub-groups use database order.
- **Same exercise twice:** the picker allows each exercise once. During a session, adding one that is already there asks "Add a second entry?". This allows a later back-off block, for example.
- **Very long lists:** sub-groups start collapsed except the first one, and the one holding your most-used exercise.

### Acceptance checks

- **Must:** tapping Push lists all 61 Push exercises, grouped into Chest, Shoulders and Triceps.
- **Must:** after 4 Push sessions, exercises done in 2 or more of them appear under Your usual, in their usual order.
- **Must:** searching "curl" from Push finds every curl, from every day.
- **Must:** Same as last time starts a session with the previous session's exercises in the same order, without opening the picker.
- **Must:** a custom exercise can't be saved without a name, a day, equipment and one primary muscle.
- **Should:** the info sheet opens in under 300 ms and shows the expected body map.

## Part 2 — Logging flow

The aim is **one tap for a set you repeat, and at most three for a set you change**. To make that possible, every set row arrives pre-filled from your history and the current target, and every tap is saved immediately. There is no Save button anywhere in a session.

### 2.1 Session screen

Opens when you start a session, and shows the session as a list.

- **Header:** the day type, a running clock since start, and a **Finish** button.
- **Exercise cards**, in order. Each card shows the icon, the name, progress ("2 / 3 sets"), the target line ("Target 62.5 kg × 8–10"), and a status: not started, in progress, or done ✓. Tapping a card opens its set logger.
- **Reorder** by dragging a card's handle. **Remove** by swiping a card left. A card with ticked sets asks for confirmation first.
- **+ Add exercise** at the bottom opens the picker (Part 1) in add mode, and new cards go to the end.

### 2.2 Set logger screen (one exercise)

From top to bottom:

1. The icon, the name, and the one-line form cue.
2. The machine note, such as "Leg press 2 · seat 4". Tap it to edit, or tap **Add machine note** if there is none yet.
3. The **target card** from the suggestion engine, for example "Target: 62.5 kg × 8–10. Last time you hit 10, 10, 10 at 60 kg." A **Why?** link opens the reasoning (Part 5).
4. A **Last time** line: "Tue 4 Nov: 60 × 10, 10, 10".
5. The **set rows**. Each row has a type chip, a weight stepper, a reps stepper and a ✓ button.
6. **+ Add set**, which copies the last row.
7. **Mark pain** (always available) and **Next exercise →**.

### 2.3 Pre-fill rules

The source is your most recent finished entry for this exercise, whatever day type it was logged on.

| Situation | Rows created | Weight in each row | Reps in each row |
| --- | --- | --- | --- |
| Normal | Same rows as last time, warm-ups included | Target weight on working rows if a target exists, otherwise last time's weight per row | Depends on the target: after a weight increase (P1), the bottom of the rep range; for "add reps" (P2), last reps + 1 on rows below the top; otherwise last time's reps |
| First time | 3 working rows | Empty ("– kg"). Entering row 1 copies it into the rows below | Bottom of the rep range |
| Bodyweight exercise | As above | Labelled **+kg**: added weight, default 0 | As above |
| Assisted machine | As above | Labelled **assist kg** | As above |
| Time or distance | As above | As above | Seconds (±5 s) or metres (±5 m) instead of reps |
| One side at a time | As above | As above | Labelled "per side". **L/R differ** splits the row into separate left and right reps |

### 2.4 Controls

- **Weight stepper:** − and + move to the next load you can actually make, from the gym profile. Barbells move by 2 × the smallest plate, dumbbells by your gym's dumbbell list, and machines by their stack step. Long-press the number for a keypad (decimals allowed). Weight ranges from 0 to 500 kg.
- **Reps stepper:** ±1. Long-press for a keypad. Reps range from 0 to 100.
- **✓ button:** marks the set done, records the time, and gives a short vibration. Tapping it again unlocks the row for editing. Rows that are never ticked are not saved.
- **Type chip:** tapping it cycles Working → Warm-up → Drop → Failure. Automatically, when an entry is completed, any set below 60% of that entry's heaviest set becomes a warm-up, unless you set its type by hand.
- **Reps in reserve (optional):** when switched on in Settings, ticking a set shows the chips RIR 0 · 1 · 2 · 3 · 4+ under the row. Tapping one is optional, and they disappear once you start the next set.
- **Set note:** long-press a row.

### 2.5 Body map after the last set

When the last row of an entry is ticked, the body map slides up as a bottom sheet (Part 3), already showing the expected muscles. **Looks right** saves the default felt marks; **Edit** lets you change them; **Skip** saves nothing. You can reopen the map from the set logger at any time.

### 2.6 Finishing a session

1. Tap **Finish**. If any rows are unticked, a dialog says "3 sets not ticked. Discard them?". Entries with no ticked sets are removed.
2. **Body weight prompt:** pre-filled with your latest 7-day average, ±0.1 kg steps, with a Skip option.
3. **Summary screen:** duration, exercises, working sets, new PRs, the target for next time on each exercise, and any pain marks. A **Done** button returns to Home.

### 2.7 History and editing

- **History** lists sessions newest first: date, day type, number of exercises, duration, and a PR badge if any.
- Opening a session shows it read-only, with an **Edit** button. In edit mode you can change, add or delete sets, change set types, and edit felt and pain marks.
- Saving an edit recalculates the derived numbers for every affected exercise, then reruns the suggestion rules (Part 5). **Delete session** asks for confirmation.

### 2.8 Interruptions

- The session stays open (status `active`) until Finish, even if the app is closed or the phone restarts. Reopening shows the resume banner.
- If an active session's last tap was more than 6 hours ago, opening the app asks: "Finish yesterday's Push at 8:10 pm (the last set)?" **Yes** sets the end time to the last ticked set; **No** keeps it open.
- **Should:** keep the screen awake during a session using the browser's Wake Lock API, with a toggle in Settings.

### 2.9 Speed and handling

- Repeating a pre-filled set takes 1 tap (✓). Changing the weight by one step and ticking takes 2 taps.
- Every tap target is at least 48 × 48 px, and the main controls sit in the lower 60% of the screen so the app works one-handed.
- Screen changes take under 200 ms, and every write reaches the database before the next screen shows.
- Portrait orientation only.

### Acceptance checks

- **Must:** with a history of 60 × 10, 10, 10 on an 8–12 exercise and no target, the logger pre-fills 60 × 10, 10, 10, and ticking all three takes exactly 3 taps.
- **Must:** with a P1 target of 62.5 kg on a 6–10 range, the rows pre-fill 62.5 × 6.
- **Must:** killing the app mid-session and reopening it shows the resume banner with every ticked set intact.
- **Must:** unticked rows are not saved when you finish.
- **Must:** editing a past session updates that exercise's charts and next target.
- **Should:** a set ticked at 40 kg when the entry's top set is 80 kg becomes a warm-up automatically.

## Part 3 — The body map component

The body map is a single reusable React component, `BodyMap`, drawn from one SVG with 23 muscle regions per side and 14 joint points. The same component does five jobs: showing an exercise's expected muscles, recording felt muscles, recording pain, painting the weekly heatmap, and acting as a menu to open a muscle's page. Only its `mode` changes.

### 3.1 The drawing

- There are two views, **front** and **back**, each in its own SVG `viewBox` about 200 × 440 units.
- **Every region is drawn twice, left and right**, as separate shapes. Each shape is a path tagged with its ID and side: `<path data-region="chest_upper" data-side="l" …/>`. Felt marks treat the two sides as one; pain marks keep them apart.
- **Joint points** are small circles such as `<circle data-joint="knee" data-side="l"/>`. There are 14: neck, lower spine, and left and right shoulder, elbow, wrist, hip, knee and ankle. They are visible only in Pain mode.
- The schematic in the Logic doc (section 3) shows where each region sits. Final art can look different, as long as every region keeps its ID.

**Where the shapes come from.** The fastest start is [react-body-highlighter](https://github.com/giavinh79/react-body-highlighter). It is MIT-licensed, has front and back views and click handlers, and covers 17 muscle areas plus head and neck. Copy its polygons into our own component (keeping its licence notice in `public/licenses/`), then split or add shapes to reach our 23 regions:

| Our region | Starting shape | Work needed |
| --- | --- | --- |
| chest\_upper, chest\_lower | chest | Split the chest shape: the top third becomes the upper chest |
| delt\_front | front-deltoids | Use as is |
| delt\_side | front-deltoids, back-deltoids | Draw the outer edge of the shoulder as its own shape on both views |
| delt\_rear | back-deltoids | Use as is |
| rotator\_cuff | none | Draw a new shape on the back of each shoulder blade |
| traps\_upper, upper\_back, lats | trapezius, upper-back | Check how the library divides the back, then split it so that the upper traps, the area between the shoulder blades, and the lats are separate shapes |
| biceps, triceps, forearms, abs, obliques, lower\_back, glutes, abductors, adductors, quads, hamstrings, calves | Same-named shapes | Use as is, then rename the IDs |
| hip\_flexors, tibialis | none | Draw new shapes at the front of the hip and on the shin |

An alternative is to draw all the shapes from scratch in Figma or Inkscape, using the same IDs.

### 3.2 Component interface

```ts
type MuscleId = 'chest_upper' | 'chest_lower' | /* … all 23 */ 'tibialis';
type JointId = 'neck' | 'lower_spine' | 'shoulder' | 'elbow' | 'wrist' | 'hip' | 'knee' | 'ankle';
type Side = 'l' | 'r';

interface BodyMapProps {
  view: 'front' | 'back';
  mode: 'display' | 'felt' | 'pain' | 'heatmap' | 'select';
  expected?: { primary: MuscleId[]; secondary: MuscleId[] };
  felt?: Partial<Record<MuscleId, 1 | 2>>;            // 1 light, 2 strong
  pain?: PainMark[];                                   // see Part 6
  heat?: Partial<Record<MuscleId, 0 | 1 | 2 | 3>>;      // heatmap level
  selection?: Partial<Record<MuscleId, 'primary' | 'secondary'>>;
  onMuscleTap?: (id: MuscleId, side: Side) => void;
  onJointTap?: (id: JointId, side: Side | null) => void;
}
```

A wrapper, `BodyMapSheet`, adds the controls around it: a Front / Back toggle, a Felt / Pain switch, a List button, zoom, and the **Looks right**, **Save** and **Skip** buttons.

### 3.3 Drawing order and look

Layers are drawn bottom to top:

1. Base: every region in a neutral fill.
2. Heat fill (heatmap mode only).
3. Felt fill: light is a pale amber, strong a full amber.
4. Expected outline: primary is a solid 2 px blue line, secondary a dashed one.
5. Selection outline (select mode, used on the custom-exercise form).
6. Joint points (pain mode only).
7. Pain markers: a red circle holding the severity number.

Colour is never the only signal. Strong felt also gets a thicker edge, and pain markers carry a number. All colours come from theme tokens, so the map works in light and dark mode.

### 3.4 What a tap does, by mode

| Mode | Tap a muscle | Tap a joint | Other gestures |
| --- | --- | --- | --- |
| felt | Cycles not felt → light → strong → not felt, on both sides; marks the entry as edited | Joints hidden | Long-press a muscle opens the pain sheet |
| pain | Opens the pain sheet for that muscle and side | Opens the pain sheet for that joint | Tapping an existing marker opens it to edit or delete |
| display | Opens the muscle page | None | None |
| heatmap | Shows a label with sets vs target, then a second tap opens the muscle page | None | None |
| select | Cycles primary → secondary → none | None | None |

**Making small regions tappable:**

- Each shape gets an invisible 10 px stroke that enlarges its hit area.
- Small regions are drawn last, so they win where hit areas overlap.
- Pinch or double-tap zooms to 2×, dragging pans, and a reset button returns to the full view.
- **List** replaces the figure with all 23 regions grouped by Chest, Shoulders, Arms, Back, Core and Legs. Each row has a three-way control (None, Light, Strong). In pain mode, the list shows muscles and joints, each with **Add pain**.

### 3.5 The pain sheet

| Field | Required | Options |
| --- | --- | --- |
| Severity | Yes | 1 Mild · 2 Moderate · 3 Sharp |
| Side | Yes | Left, Right or Both. Defaults to the side tapped; neck and lower spine have no side |
| Type | No | Muscle pull or strain · Joint pain · Tingling or numbness |
| Set number | Auto | The set in progress, editable |
| Note | No | Free text |

A line at the bottom reads: "Normal next-day soreness is a dull ache that fades in a few days, so don't log it here." Saving a severity-3 mark, or any tingling or numbness, shows the safety message straight away (rule S1, Part 5).

### 3.6 Heatmap levels

| Heatmap | Level 0 | Level 1 | Level 2 | Level 3 |
| --- | --- | --- | --- | --- |
| Volume (this week) | 0 sets, grey | Below target, pale | In target, medium | Above target, dark |
| Felt (last 4 weeks) | Never felt | Felt in under 25% of sessions that trained it | 25–60% | Over 60% |
| Pain (last 4 weeks) | No marks | 1 mark | 2 marks | 3 or more, outlined as recurring |

### 3.7 Muscle page (navigation)

Reached by tapping a muscle in display or heatmap mode. It shows:

- The region's label, its group, and a bar of this week's effective sets against its target range.
- **Exercises that train it:** primary-muscle exercises first, then secondary. Within each list, your own logged exercises come first with a trend arrow (up, flat or down; Logic doc section 6) and the date last done, then the rest of the database.
- Pain history for this region, and how consistently you feel it on the exercises meant to target it.

### 3.8 Accessibility

Every shape is focusable, with `role="button"` and a label such as "Upper chest, felt strong". The List view gives the same functions without needing precise taps.

### Acceptance checks

- **Must:** all 23 regions are tappable on a 360 px wide screen, using zoom if needed, and every one is reachable through the List view.
- **Must:** in felt mode, tapping the left upper chest twice sets both sides to strong.
- **Must:** a pain mark on the right knee saves `locationId: knee`, `side: r`, with its severity.
- **Must:** for bench press, display mode outlines mid and lower chest solid, and upper chest, front delts and triceps dashed.
- **Must:** in heatmap mode, a region with 0 sets this week is grey.
- **Should:** the map renders in under 100 ms on a mid-range phone.

## Part 4 — Progress views

The Progress tab answers three questions: *am I getting stronger on each exercise*, *what have I changed*, and *is my training balanced*. A separate Body weight view tracks the scale. All numbers come from the domain functions in the Logic doc (section 6). Charts read from per-entry statistics stored at the end of each session (Part 6, `EntryStat`), so they stay fast as history grows.

The Progress screen has five tabs: **Exercises · Muscles · Balance · Body weight · Feed**.

### 4.1 Exercises list

- Lists every exercise you have logged, most recently done first, with filter chips for Push, Pull, Legs, Core and All.
- Each row shows the icon, the name, a sparkline of session e1RM over the last 8 sessions, a trend badge ("Improving +1.2%/wk", "Flat" or "Dropping"), and the last top set.
- Stalled exercises (rule G1) show an amber dot. Tapping a row opens the exercise detail.

### 4.2 Exercise detail

From top to bottom:

1. **Header:** the icon, name, day and form cue, then the target card for the next session.
2. **Main chart.** The x-axis is the date and the y-axis is kg. A line shows session e1RM and dots show the top-set load. Sessions with a PR get a star marker, and deload weeks are shaded. A toggle switches the view to **Volume** (one bar per session of volume load). Range chips: 4 weeks, 12 weeks (default), 6 months, 1 year, All. Tapping a point shows that session's date and sets.
3. For exercises with no e1RM (time, distance, band, or bodyweight without a factor), the chart shows the best reps, seconds or metres per session instead.
4. **Records:** the four PR types (weight, reps at a load, e1RM, volume), each with its value and date. Below them, a **rep records** table lists your best reps at every load you have used.
5. **Recent sessions:** the last 10 entries, such as "Tue 4 Nov · 60 × 10, 10, 9", with RIR if logged.
6. **How it feels:** the expected body map beside your personal map (the average of your last 5 edited felt entries), with the felt-rule message if one is active.
7. **Pain history** on this exercise, and the machine note.

With fewer than 2 sessions, the chart area reads "Log this exercise twice to see your progress line."

### 4.3 Muscles tab

Shows the body map in heatmap mode with a Volume / Felt / Pain switch (Part 3.6), and a week selector (this week, last week, 4-week average). Below it, a list of the 23 regions with effective sets against the target range. Tapping a region opens its muscle page.

### 4.4 Balance tab

| Chart | What it shows | How it is drawn |
| --- | --- | --- |
| Sessions per week | Push, Pull, Legs and Other sessions over the last 8 weeks | Stacked bars, one per week |
| Sets per muscle | Effective sets per region this week | Horizontal bars, with the target range shaded behind each bar, grouped by Chest, Shoulders, Arms, Back, Core and Legs |
| Push vs pull | Weekly push sets and pull sets over 8 weeks (definitions in the Logic doc, section 9) | Two lines, with the current ratio printed above |

Any active balance suggestions (rule W3) are listed under the charts.

### 4.5 Body weight tab

- **Chart:** each weigh-in as a dot, the 7-day average as a line, and your goal's target band drawn forward from the day the goal was set. Ranges: 4 weeks, 12 weeks, 1 year.
- **Numbers:** the current 7-day average; the change from last week in kg and %; and the rate against the goal, for example "+0.3% a week, goal +0.25% to +0.5% ✓".
- **Relative strength:** e1RM divided by body weight for up to 4 lifts you choose. The defaults are your four most-logged compound lifts.
- **Measurements:** waist, chest, arm and thigh, each with its last value and a sparkline.
- A **+ Weigh-in** button opens a quick entry with a 0.1 kg stepper, pre-filled with the last value.

### 4.6 Changes feed

The feed is the "what have I changed" answer: a timeline grouped by week, newest first. It is built on demand from history by one domain function, `buildFeed(history)`, and is not stored.

| Event | Rule | Example |
| --- | --- | --- |
| New exercise | First working set ever for an exercise | "Added incline dumbbell press" |
| Weight up | Top working load is above the previous entry's | "Bench press +2.5 kg (60 → 62.5)" |
| Weight down | Top load at least 5% below the previous entry's, outside a deload | "Squat −10 kg (90 → 80)" |
| Dropped | Done 3+ times in the 56 days before, then not for 21 days (shown once, on day 21) | "Dropped dips: last done 3 weeks ago" |
| Back again | Done again after a gap of 21+ days | "Back to dips after 5 weeks" |
| PR | Any of the four PR types | "e1RM PR on deadlift: 152 kg" |
| Rep range changed | You changed it, or plateau step 2 changed it | "Bench press now 10–15 reps" |
| Deload | A deload week started or ended | "Deload week started" |
| Pain | First mark at a location, or a spot becoming recurring | "Recurring: right knee" |
| Body weight | 7-day average moved 1 kg or more from 4 weeks before | "Body weight +1.2 kg in 4 weeks" |

Filter chips: All · Changes · Records · Health. Tapping an event opens the related exercise, muscle or day.

### 4.7 Speed

With 5 years of data (about 750 sessions), every chart must render in under 500 ms. Stored entry statistics (Part 6) make this possible without re-reading every set.

### Acceptance checks

- **Must:** after sessions of 60 × 10, 62.5 × 8 and 62.5 × 10 on bench press, the chart shows e1RMs of 80.0, 79.2 and 83.3 kg, and the feed shows "Bench press +2.5 kg".
- **Must:** an exercise not logged for 21 days, after being logged 3 times in the 56 days before, appears once in the feed as dropped.
- **Must:** the body weight tab's 7-day average equals the mean of that week's weigh-ins.
- **Must:** the Sets per muscle chart counts secondary muscles as 0.5 set.
- **Should:** every chart has an empty state rather than a blank area.

## Part 5 — Improvement suggestions

Suggestions come from a small rule engine: **17 independent rules**, each a pure function that reads your history and returns zero or more findings. Every finding carries its message, its priority and the exact numbers behind it. The thresholds and wording are in the Logic doc (sections 7–10). This Part covers how to build the engine so those rules are easy to add, test and tune.

### 5.1 When rules run

| Moment | Rules evaluated |
| --- | --- |
| A pain mark is saved | S1 (at once) |
| Session finished | S2, S3, P1–P5 and F1 for the exercises in that session; G1; I1 |
| A past session is edited | The same as finishing, for the affected exercises |
| App opened | G2 and P5 (date-based); weekly rules W1–W4 and B1 if a new week (Monday) has started since the last run |
| Set logger opened | Nothing new: it reads the stored target for that exercise |

### 5.2 Engine design

```ts
type RuleId = 'S1'|'S2'|'S3'|'P1'|'P2'|'P3'|'P4'|'P5'|'G1'|'G2'|'W1'|'W2'|'W3'|'W4'|'F1'|'B1'|'I1';

interface Rule {
  id: RuleId;
  priority: 1 | 2 | 3 | 4 | 5;          // 1 safety … 5 info
  scope: 'exercise' | 'muscle' | 'global';
  evaluate(ctx: RuleContext): Finding[];   // pure: no database, no clock
}

interface RuleContext {
  today: string;                          // ISO date, passed in for testability
  exercises: Map<ExerciseId, Exercise>;
  history: HistoryIndex;                  // entries, sets, felt, pain, body weight
  gym: GymProfile;
  settings: Settings;
}

interface Finding {
  ruleId: RuleId;
  targetId: string;                       // exercise, muscle, joint or 'global'
  priority: number;
  message: string;                        // built from a template
  why: { label: string; value: string; date?: string }[];
  target?: Target;                        // only P-rules: next session's plan
  fingerprint: string;                    // ruleId + targetId + key numbers
}

interface Target { weightKg: number | null; repsMin: number; repsMax: number; sets: number; reason: RuleId; }
```

- `runRules(ctx, ruleIds)` calls each rule and merges the findings, then writes them to the `Suggestion` table (Part 6), replacing any earlier finding with the same rule and target.
- **Dismissing** snoozes a finding's fingerprint for 14 days. If the numbers get worse (a third pain mark, a longer stall), the fingerprint changes and the finding shows again.
- A P-rule finding also sets the exercise's next **Target**, which pre-fills the set logger (Part 2.3).

### 5.3 How the next target is chosen

`computeTarget(exercise, lastEntries, gym)` follows the decision table in the Logic doc (section 7) from top to bottom and stops at the first match:

1. Fewer than 2 entries → no target (calibrating).
2. Last entry more than 14 days ago → P5: 90% of the last working weight, rounded down to an achievable load.
3. First set beat the top of the range by 3 or more reps → P4: two weight steps up (at least +5%). If a single step is already more than 10%, use one step.
4. First set below the range right after a weight increase → P3: back to the previous weight, and record that the step was too big.
5. Below the range twice in a row with no increase → P3: the load that e1RM predicts for the middle of the range.
6. Every working set at or above the top of the range → P1: the next achievable load. If that is more than 10% heavier, first require 2 reps above the top. If the last set was at RIR 0, require this twice in a row.
7. Otherwise → P2: same weight, +1 rep on the sets below the top.

`nextLoad(current, exercise, gym, direction)` is the only function that knows about plates, dumbbell lists and machine stacks. Every rule that moves a weight goes through it, so no suggestion can ever name a load you cannot set up.

### 5.4 Tunable numbers (`domain/constants.ts`)

All thresholds live in one file, named clearly, so they can be tuned after a few months of real data without touching rule code.

| Constant | Value | Used by |
| --- | --- | --- |
| E1RM\_MAX\_REPS | 10 | All e1RM maths |
| WARMUP\_PCT | 0.60 | Auto warm-up marking |
| MAX\_JUMP\_PCT | 0.10 | P1 |
| TOO\_LIGHT\_EXTRA\_REPS / TOO\_LIGHT\_STEPS | 3 / 2 | P4 |
| BREAK\_DAYS / RESTART\_PCT | 14 / 0.90 | P5 |
| TREND\_SESSIONS / IMPROVING\_PCT\_PER\_WEEK | 6 / 0.25 | Trend badge, G1 |
| STALL\_SESSIONS / STALL\_NEXT\_STEP\_SESSIONS | 4 / 3 | G1 |
| DELOAD\_WEEKS / DELOAD\_DROPPING\_EXERCISES / DELOAD\_PAIN\_SESSIONS | 6 / 3 / 2 | G2 |
| PAIN\_REPEAT\_SESSIONS / PAIN\_RECURRING\_COUNT / PAIN\_RECURRING\_DAYS / PAIN\_LOAD\_CUT | 2 / 3 / 14 / 0.15 | S2, S3 |
| FELT\_WINDOW / FELT\_MIN\_HITS | 3 / 2 | F1 |
| NEGLECT\_DAYS | 10 | W2 |
| PULL\_PUSH\_MIN / REAR\_FRONT\_MIN / HAM\_QUAD\_MIN / BALANCE\_WEEKS | 0.8 / 0.33 / 0.6 / 2 | W3 |
| FREQUENCY\_WEEKS | 3 | W4 |
| BW\_RATE\_WINDOW\_WEEKS | 2 | B1 |
| SNOOZE\_DAYS / MAX\_HOME / MAX\_PER\_EXERCISE | 14 / 3 / 1 | Display |

### 5.5 The 17 rules at a glance

| ID | Scope | Input it reads | Where it shows |
| --- | --- | --- | --- |
| S1 Sharp pain or red flag | Joint or muscle | The pain mark just saved | Banner on the current screen |
| S2 Recurring pain | Joint or muscle | Pain marks, last 14 days | Home, body map |
| S3 Repeated pain on one exercise | Exercise | Last 2 entries' pain marks | Set logger, summary |
| P1–P5 Next target | Exercise | Last entries, gym profile | Set logger target card, summary |
| G1 Stalled | Exercise | Session e1RM trend | Home, exercise detail |
| G2 Deload due | Global | Weeks since the last deload, drops, pain | Home |
| W1 Under target | Muscle | Effective sets this week | Weekly report, day picker hint |
| W2 Neglected | Muscle | Days since the last set | Weekly report |
| W3 Imbalance | Global | 2 weeks of set ratios | Weekly report, Balance tab |
| W4 Low frequency | Muscle | 3 weeks of targets and days | Weekly report |
| F1 Felt mismatch | Exercise | Last 3 edited felt entries | Exercise detail |
| B1 Body weight rate | Global | 2 weeks of 7-day averages | Weekly report, Body weight tab |
| I1 New PR | Exercise | Entry statistics | Session summary, feed |

### 5.6 Messages

- Each rule has one message template with named slots, for example `"{exercise}: {sets} at {weight} kg last time. Go to {next} kg."`. Templates live beside each rule.
- Weights print with at most one decimal and no trailing zero (62.5 kg, 60 kg).
- The **Why?** panel lists the `why` items: the sessions, sets and dates the rule used, plus the rule's one-line explanation from the Logic doc.
- Safety messages always end with the advice to get persistent or sharp pain checked by a professional, and never name a diagnosis.

### 5.7 Testing the rules

- Each rule gets at least one test where it fires and one where it must not, built from small fixed example histories in `tests/fixtures/`.
- `computeTarget` gets one test per row of the decision table, plus a property test that every returned weight is achievable with the gym profile.
- Messages are checked with snapshot tests, so a wording change is a deliberate edit.

### Acceptance checks

- **Must:** with bench press at 60 × 10, 10, 10 on a 6–10 range and a 1.25 kg smallest plate, the target is 62.5 kg for 3 × 6–10 (P1).
- **Must:** with dumbbell lateral raises at 6 kg × 20, 20, 20 on a 12–20 range, and a dumbbell list of 6 then 8 kg (+33%), the target stays at 6 kg and asks for 22 reps.
- **Must:** a severity-3 pain mark shows the S1 banner before the user leaves the screen.
- **Must:** a dismissed finding does not reappear for 14 days unless its fingerprint changes.
- **Must:** no more than 3 suggestions show on Home, ordered by priority.
- **Must:** every rule has a passing positive and negative test.

## Part 6 — Data model

The data falls into five groups: **reference data** seeded from the Exercise Database, **your setup**, the **training log**, **body logs**, and **derived data** that can always be rebuilt from the rest. Everything lives in IndexedDB through Dexie. The TypeScript below is the contract every other Part relies on.

### 6.1 Types

```ts
// ---------- shared ----------
type MuscleId = 'chest_upper' | 'chest_lower' | 'delt_front' | 'delt_side' | 'delt_rear' | 'rotator_cuff'
  | 'biceps' | 'triceps' | 'forearms' | 'traps_upper' | 'upper_back' | 'lats' | 'lower_back'
  | 'abs' | 'obliques' | 'hip_flexors' | 'glutes' | 'abductors' | 'adductors' | 'quads'
  | 'hamstrings' | 'calves' | 'tibialis';
type JointId = 'neck' | 'lower_spine' | 'shoulder' | 'elbow' | 'wrist' | 'hip' | 'knee' | 'ankle';
type Equipment = 'barbell' | 'dumbbell' | 'ez_bar' | 'trap_bar' | 'cable' | 'machine' | 'plate_machine'
  | 'smith' | 'bodyweight' | 'kettlebell' | 'band' | 'landmine' | 'plate';
type LoadType = 'total' | 'per_hand' | 'bodyweight' | 'assisted' | 'band';
type Measure = 'reps' | 'time_s' | 'distance_m';
type IsoDate = string;      // '2026-11-11'
type IsoDateTime = string;  // '2026-11-11T18:40:00+05:30'

// ---------- reference data ----------
interface Exercise {
  id: string;                      // 'barbell_bench_press', or 'custom_…' for yours
  name: string;
  day: 'push' | 'pull' | 'legs' | 'core';
  category: 'compound' | 'isolation';
  pattern: string;                 // one of the 43 patterns, or 'other'
  equipment: Equipment;
  primary: MuscleId[];             // at least 1
  secondary: MuscleId[];
  repMin: number; repMax: number;  // seconds or metres when measure is not 'reps'
  incrementKg: number | null;
  loadType: LoadType;
  bwFactor: number | null;
  measure: Measure;
  unilateral: boolean;
  jointStress: JointId[];
  iconKey: string;                 // `${equipment}.${pattern}`
  cue: string;
  source: 'seed' | 'custom';
  hidden: boolean;
  repRangeOverride?: { min: number; max: number };  // set by you or by plateau step 2
  updatedAt: IsoDateTime;
}

interface MuscleRegion {          // constant in code, 23 entries
  id: MuscleId; label: string; view: 'front' | 'back' | 'both';
  group: 'chest' | 'shoulders' | 'arms' | 'back' | 'core' | 'legs';
  targetMin: number; targetMax: number;   // weekly effective sets (Database, Muscles tab)
}

// ---------- your setup (stored as single records) ----------
interface Profile { heightCm?: number; birthYear?: number; sex?: 'male' | 'female' | 'other';
  goal: 'gain' | 'lose' | 'maintain'; goalSetOn: IsoDate; }
interface GymProfile { barKg: number; smallestPlateKg: number; dumbbellsKg: number[];
  kettlebellsKg: number[]; defaultStackStepKg: number; }
interface ExerciseNote { exerciseId: string; machineNote: string; stackStepKg?: number; updatedAt: IsoDateTime; }
interface Settings { rirEnabled: boolean; keepAwake: boolean; countVolumeByFelt: boolean;
  targetOverrides: Partial<Record<MuscleId, { min: number; max: number }>>;
  lastBackupAt?: IsoDateTime; lastWeeklyRunAt?: IsoDate; }

// ---------- training log ----------
interface Session { id: string; day: 'push' | 'pull' | 'legs' | 'other';
  startedAt: IsoDateTime; endedAt: IsoDateTime | null; status: 'active' | 'finished';
  isDeload: boolean; notes?: string; }
interface Entry { id: string; sessionId: string; exerciseId: string; order: number;
  date: IsoDate; }               // copy of the session date, for fast queries
interface SetRow { id: string; entryId: string; order: number;
  type: 'warmup' | 'working' | 'drop' | 'failure'; typeSource: 'auto' | 'manual';
  weightKg: number | null; reps: number | null; seconds?: number; metres?: number;
  side?: 'l' | 'r'; rir?: number; note?: string; completedAt: IsoDateTime; }
interface FeltMark { entryId: string; muscleId: MuscleId; level: 1 | 2; source: 'default' | 'edited'; }
interface PainMark { id: string; sessionId: string; entryId: string | null;
  kind: 'muscle' | 'joint'; locationId: MuscleId | JointId; side: 'l' | 'r' | 'both' | null;
  severity: 1 | 2 | 3; type?: 'strain' | 'joint' | 'tingling'; setOrder?: number;
  note?: string; createdAt: IsoDateTime; }

// ---------- body ----------
interface BodyLog { id: string; date: IsoDate; weightKg?: number; waistCm?: number;
  chestCm?: number; armCm?: number; thighCm?: number; bodyFatPct?: number; }

// ---------- derived (rebuildable, never exported) ----------
interface EntryStat { entryId: string; exerciseId: string; date: IsoDate; workingSets: number;
  topLoadKg: number | null; bestE1rm: number | null; volumeKg: number; bestReps: number | null;
  repsBySet: number[]; prFlags: ('weight' | 'reps' | 'e1rm' | 'volume')[]; }
interface Suggestion { id: string; ruleId: RuleId; targetId: string; priority: number; message: string;
  why: { label: string; value: string; date?: string }[]; target?: Target;
  fingerprint: string; createdAt: IsoDateTime; snoozedUntil?: IsoDate; }
```

**Only ticked sets are stored.** Pre-filled, unticked rows live in the in-memory session store (Zustand) and are rebuilt from the pre-fill rules if the app restarts.

### 6.2 Database tables and indexes (Dexie)

```ts
db.version(1).stores({
  exercises:     'id, day, equipment, hidden',
  exerciseNotes: 'exerciseId',
  sessions:      'id, startedAt, status, day',
  entries:       'id, sessionId, exerciseId, date, [exerciseId+date]',
  sets:          'id, entryId',
  felt:          '[entryId+muscleId], entryId',
  pain:          'id, sessionId, entryId, locationId, createdAt',
  bodyLogs:      'id, date',
  entryStats:    'entryId, exerciseId, date, [exerciseId+date]',
  suggestions:   'id, ruleId, targetId, priority, fingerprint',
  kv:            'key'          // 'profile', 'gym', 'settings'
});
```

- IDs are made with `crypto.randomUUID()`, except exercise IDs.
- **Deleting a session** also deletes its entries, sets, felt marks, pain marks and entry statistics, in one transaction.
- An exercise with logged sets cannot be deleted, only hidden.
- Every schema change after version 1 adds `db.version(n)` with an upgrade function. Old data is never dropped.

### 6.3 Derived data

- When a session finishes, an `EntryStat` is computed for each entry, using the formulas in the Logic doc (section 6). PR flags compare against every earlier entry of the same exercise.
- When a past session is edited, the statistics for each affected exercise are recomputed from that date onward, because later PR flags may change.
- **Settings → Rebuild statistics** recomputes everything from the raw log. This also runs automatically after a backup import.

### 6.4 Seed file

The exercise list ships inside the app as `src/data/seed/exercises.json`, built from the Exercise Database sheet. A ready file in this exact format is provided alongside this spec. Column mapping from the sheet:

| Sheet column | Field | Conversion |
| --- | --- | --- |
| ID | id | As is |
| Exercise | name | As is |
| Day | day | Lowercase |
| Category | category | Lowercase |
| Movement pattern, Equipment, Load type, Icon key, Form cue | pattern, equipment, loadType, iconKey, cue | As is |
| Primary muscles, Secondary muscles, Joints stressed | primary, secondary, jointStress | Split on commas; the lower\_back joint becomes `lower_spine` |
| Rep range | repMin, repMax | "6–10" becomes 6 and 10; units such as "s", "m", "steps" or "rolls" are dropped |
| Weight step (kg) | incrementKg | Number, or null if blank |
| Bodyweight factor | bwFactor | Number, or null if blank |
| Measure | measure | As is |
| One side at a time | unilateral | "Yes" becomes true |

The seed carries a `seedVersion` number. When a new app version ships a newer seed, new exercises are added and existing seed exercises are updated, but `hidden` and `repRangeOverride` are kept, and custom exercises are never touched.

### 6.5 Backup format

```json
{
  "app": "gym-app",
  "schemaVersion": 1,
  "exportedAt": "2026-11-11T21:00:00+05:30",
  "data": {
    "customExercises": [], "exerciseOverrides": [], "exerciseNotes": [],
    "sessions": [], "entries": [], "sets": [], "felt": [], "pain": [],
    "bodyLogs": [], "profile": {}, "gym": {}, "settings": {}
  }
}
```

- Derived tables are not exported; they are rebuilt on import.
- Import checks `app` and `schemaVersion`, shows counts ("412 sessions, 9,870 sets"), and replaces everything only after confirmation.
- **Should:** a second export, `sets.csv`, with one row per set (date, day, exercise, set number, type, weight, reps, RIR) for spreadsheets.

### Acceptance checks

- **Must:** a fresh install loads all 188 seed exercises, and each has at least one primary muscle that is a valid `MuscleId`.
- **Must:** exporting, clearing all data and importing gives identical sessions, sets, felt and pain records, and identical charts.
- **Must:** deleting a session leaves no orphaned entries, sets, marks or statistics.
- **Must:** editing a set's weight changes that entry's `EntryStat` and any later PR flags.

## Part 7 — Added features

Six features were added after v1: swap, equipment pictures, dark mode, a how-to link with form notes, progress photos, and a PR wall with a monthly recap. The first four are already built in the Milestone 1 code; the last two are specified here and come in Milestone 8.

| Feature | Status | Where it appears | Data it adds |
| --- | --- | --- | --- |
| Machine taken? Swap | Built | Session cards, Logger | `Entry.swappedFromId` |
| Equipment pictures | Built | Every exercise list, Logger, Swap sheet, Info sheet, Summary | `Exercise.apparatus`, apparatus catalogue (53 items) |
| Dark mode | Built | Whole app, Settings | `Settings.theme` |
| How-to link and form notes | Built | Logger, Info sheet | `ExerciseNote.formNote` |
| Progress photos | Specified | Progress tab, Home reminder | `progressPhotos` table |
| PR wall and monthly recap | Specified | Progress tab, Home card | None (derived) |

### 7.1 Machine taken? Swap

A **Machine taken? Swap** button sits on every exercise card in the session and on the Logger. It opens a sheet with up to 3 alternatives, each with its equipment picture; one tap replaces the exercise for today only.

- **What counts as an alternative:** the same primary muscle, a different main apparatus, not already in today's session. Once the body map exists (Milestone 3), exercises that load a joint marked as painful are left out; the ranking function already accepts that list. The top 3 are spread across different equipment (a cable, a machine and a dumbbell option, not three cables).
- **No sets logged yet:** the exercise is replaced in place and `swappedFromId` records the original. Swapping again keeps the first original.
- **Sets already logged:** those sets stay with the original exercise, and the new exercise is inserted right after it.
- **Today only:** the exercise library is never changed by a swap.
- **Fewer than 3 alternatives:** 8 exercises have fewer (Tibialis Raise has none). The sheet shows what exists; with none, it points you to the exercise list.

### 7.2 Equipment pictures

Every exercise shows a picture of the machine or station it uses, whether you picked it or the app suggested it. This is for someone who does not know gym equipment by sight.

- **Catalogue:** `src/data/apparatus.ts` holds 53 items, each with an id, name, common alternative name, where to find it in the gym, and how to set it up. Each exercise lists `apparatus[0]` as its main station and any extras after it (barbell, dumbbells, bench).
- **Drawings:** schematic SVG line art in `src/components/equipment/drawings.tsx`, one per catalogue item, all on a 120 × 90 canvas. Colours come from CSS classes, so they follow the day colour and the light or dark theme.
- **Thumbnails:** `ExerciseThumb` shows the main drawing with up to two small corner badges for the extras, so Barbell Bench Press and Dumbbell Bench Press look different.
- **Limit:** these are drawings, not photos. Replacing them with photos later only needs the drawing component swapped.
- **Adding a machine:** add an entry to `apparatus.ts`, add its drawing, add the id to the exercise's `apparatus` list. The catalogue test fails until all three exist.

### 7.3 Dark mode

The app follows the phone's light or dark setting and changes live when the phone does. **Settings → Appearance** offers Phone setting, Light and Dark; the choice is stored in `Settings.theme`.

- **How it works:** a `data-theme` attribute on the page root switches a set of colour variables. A small script in `index.html` sets it before the first paint, using a copy of the choice in `localStorage`, so there is no white flash on open.
- **Look:** light is chalk white, dark is rubber-floor charcoal. The day colours (push red, pull blue, legs yellow) keep their hue in both themes and are adjusted for contrast.
- **Rule for future code:** use the colour variables and Tailwind colour names from `index.css`, never fixed hex values. Global base styles must sit inside `@layer base`; an unlayered global rule overrides Tailwind classes and caused invisible button text during the build.

### 7.4 How-to link and form notes

- **How-to link:** on the Logger and the Info sheet, **How to do it** opens a YouTube search for "\<exercise name> proper form" in the browser. No video is stored in the app, and it needs a connection.
- **Form notes:** a free-text box per exercise for your own cues ("elbows tucked", "seat at 4"). It is saved in `ExerciseNote.formNote`, shown on the Logger and Info sheet, and included in the backup file.

### 7.5 Progress photos (Milestone 8)

Front and side photos every 2 to 4 weeks, so changes the scale does not show can be seen. Photos stay on the phone and are never uploaded.

- **Capture:** **Progress → Photos → Add photos** asks for a front shot, then a side shot (a back shot is optional). It uses the phone camera through a file input with the `capture` attribute, so it works in the installed app. The date defaults to today and can be edited. Body weight can be attached, pre-filled from the latest body log.
- **Reminder:** a card on Home appears when the last photo set is older than the interval in Settings (default 4 weeks, choices 2, 3, 4). It is a card inside the app, not a push notification.
- **Compare:** pick any two dates and one pose; the two photos show side by side with their dates and the body weight difference. A slider overlay is a later option.
- **Storage:** photos are resized when saved (long edge 1280 px, JPEG quality 0.8, about 150 to 300 KB each) and kept as blobs in a new `progressPhotos` table: `{ id, date, pose: 'front' | 'side' | 'back', blob, bodyweightKg?, note? }`. This needs a Dexie version 2 with that one table added; existing data is untouched.
- **Backup:** the JSON backup leaves photos out because of their size. Settings gets a separate **Save photos** export (a zip) and a matching restore. Delete-all also deletes photos, and the confirmation says so.
- **Privacy:** photos open only inside the app, are excluded from any share action, and are not part of the PR wall or recap images.

### 7.6 PR wall and monthly recap (Milestone 8)

Neither adds a table; both are calculated from sessions and `EntryStat`, so they rebuild after a backup restore.

- **PR wall (Progress → Records):** one card per exercise you have trained, showing three records with their dates: heaviest set (kg), best estimated 1RM, and most reps in one set at the current top weight. Cards are sorted by most recent record, with a **New** badge for 14 days. The estimated-1RM rule is the one in Part 4, so warm-ups never count and sets above 10 reps are ignored for it.
- **Summary badge:** the workout summary already flags a new best estimated 1RM; the PR wall reuses the same function so the two never disagree.
- **Monthly recap:** a card on Home from the 1st to the 7th covers the month just ended, and every past month stays under **Progress → Recaps**. It shows workouts, sets and volume against the month before, workouts per day type, number of new records, the lift with the biggest estimated-1RM gain, the most-trained muscle, and the longest gap between workouts.
- **Sharing:** the recap can be saved as an image later. A month with fewer than 4 workouts shows the numbers without any comparison wording.

## Open questions answered

The plan ended with three open questions. These are the decisions for version 1, each with the reason and what would change it. Edit this section if you want something different, and the Parts above will be updated to match.

| Question | Decision for v1 | Why |
| --- | --- | --- |
| 1. Should "felt" have three levels or yes / no? | **Three levels:** not felt, light, strong | The mismatch rule (F1) needs to tell "the chest was the main mover" from "the chest helped a bit", which yes / no cannot. It costs nothing extra, because the map arrives pre-filled and usually needs one tap |
| 2. Log next-day soreness on the body map? | **Not in v1** | It adds a check-in on days you are not at the gym. Soreness also fades within a few days and tracks how new an exercise is more than how well it worked. Real problems are already caught by pain marks |
| 3. Track specific machines, or only the exercise name? | **Exercise name, plus an optional machine note per exercise** | Progress stays on one line per exercise. The note ("Leg press 2 · seat 4") shows every time you pick it, and can carry that machine's stack step |

**Soreness, ready for version 2.** The data model has room for it without changes elsewhere:

- The morning after a session, an optional prompt asks "How sore from yesterday's Push?" and opens the body map in a soreness mode with levels 0–3.
- Each answer is stored as `SorenessMark { date, sessionId, muscleId, level }`.
- One new rule would use it: when a region is still at level 3 on the day you train it again, suggest a lighter session for that region.

**Machines, ready for version 2.** If you train at more than one gym, or a gym has several leg presses:

- Add a `Machine { id, name, location, settings, stackStepKg }` record, and an optional `machineId` on each entry.
- Charts for plate-loaded exercises then split into one progress line per machine, because their sled weights differ.

## Build milestones and the Claude Code prompt plan

Build in **9 milestones, one per Claude Code session**, each ending with something you can open on your phone. The order puts logging first, because every later feature needs real data to show. Domain logic is test-first, because a wrong progression rule is easy to miss by eye.

**Status:** M0 and M1 are already built in the code package, along with swap, equipment pictures, dark mode, the how-to link, form notes and the backup file (Part 7.1 to 7.4). The next session starts at M2.

### Before the first prompt

1. Create an empty folder (ideally a GitHub repository) called `gym-app`.
2. Export this spec and the Logic doc as Markdown, and save them as `docs/build-spec.md` and `docs/logic.md`. Save the seed file as `docs/exercises.seed.json`.
3. Add a `CLAUDE.md` file at the root with the rules below. Claude Code reads it at the start of every session.

```markdown
# Gym App — rules for Claude Code
- Specs: docs/build-spec.md (screens, data model, build order) and docs/logic.md (formulas, thresholds, rules).
  If they disagree, logic.md wins on numbers and build-spec.md wins on UI and data structure.
- Stack: React + TypeScript + Vite + Tailwind + React Router + Dexie + Zustand + Recharts + vite-plugin-pwa.
  Ask before adding any other library.
- src/domain/ is pure TypeScript: no React, no Dexie, no Date.now() (pass `today` in). Every function there has unit tests.
- Every threshold lives in src/domain/constants.ts, named as in build-spec Part 5.4.
- All weights are kg numbers. Format numbers only in components, never in domain/.
- Mobile first: design for a 360 x 740 screen, tap targets at least 48 px, main controls in the lower part of the screen.
- Never delete user data without a confirmation dialog. Schema changes use a new Dexie version with an upgrade function.
- Finish every task by running `npm test` and `npm run build`, then list what changed, what passed, and anything left undone.
```

### Milestones

| # | Milestone | Covers | Done when |
| --- | --- | --- | --- |
| M0 | Skeleton | Tech stack; Dexie schema (Part 6.2); seed import (6.4); bottom navigation with empty screens; PWA install | It installs to the phone, opens offline, and shows 188 exercises in a debug list |
| M1 | Logging core | Parts 1 and 2: day picker, exercise picker, session screen, set logger, finish, history, edit. Targets are simply "last time" for now | All Part 1 and Part 2 checks pass, except those that need targets |
| M2 | Calculations | e1RM, load types, volume, effective sets, PRs, trend; `EntryStat` on finish (Logic doc section 6, Part 6.3) | Unit tests pass, including the Part 4 e1RM example (80.0, 79.2, 83.3) |
| M3 | Body map | Part 3: drawing with 23 regions and 14 joints, `BodyMap`, `BodyMapSheet`, pain sheet, list view; saving felt and pain marks | All Part 3 checks pass on a real phone |
| M4 | Progress views | Part 4: Exercises, Muscles, Balance and Body weight tabs, exercise detail, changes feed | All Part 4 checks pass |
| M5 | Suggestions | Part 5: engine, `computeTarget`, `nextLoad`, constants, all 17 rules, target cards, Home cards, Why? panel | Every rule has passing positive and negative tests, and all Part 5 checks pass |
| M6 | Weekly analysis | Heatmaps, balance rules, weekly report, body weight goal rule (Logic doc sections 9 and 11) | A fixture month of training produces the expected weekly report |
| M7 | Settings and safety | Profile and goal, gym profile, backup export and import, persistent storage, install banner, rebuild statistics, Wake Lock | Export, wipe and import give identical charts |
| M8 | Photos, records and recap | Part 7.5 and 7.6: progress photos with compare and reminder, Dexie version 2, photo backup, PR wall, monthly recap | Two photos from different dates compare side by side; the PR wall and recap match the summary badge and survive export, wipe and import |

### The prompt template

Use this for every milestone, changing only the parts in angle brackets:

```text
Read CLAUDE.md, then docs/build-spec.md sections <list>, and docs/logic.md sections <list>.

Task: implement milestone <M#> — <name>.
In scope: <copy the "Covers" cell>.
Out of scope for now: <later milestones' features>. Leave clean extension points, not stubs that pretend to work.

Acceptance checks (all must pass):
<paste that Part's acceptance checks>

Work in this order:
1. Reply with a short plan and the files you will create or change. Wait for my OK.
2. Write the tests for any domain logic first.
3. Implement.
4. Run npm test and npm run build, and fix failures.
5. Summarise what changed, what passed, and anything you could not do.
```

### The task line for each milestone

- **M0:** "Set up the project with the stack in CLAUDE.md, the Dexie schema from Part 6.2, a seed import of docs/exercises.seed.json, React Router routes for every screen in the Screens and navigation section with placeholder content, a bottom navigation bar, and PWA install support."
- **M1:** "Build Parts 1 and 2. Pre-fill from the last entry only (no targets yet). Save each ticked set immediately. Support resume after the app is closed, and editing past sessions."
- **M2:** "Build src/domain/calc.ts with the formulas from Logic doc section 6, and compute EntryStat on finish and after edits, with full unit tests."
- **M3:** "Build the body map from Part 3. Start from the react-body-highlighter polygons (MIT, keep its licence file), split and add shapes to reach our 23 regions and 14 joints, then wire felt and pain capture into the set logger."
- **M4:** "Build the Progress screen and exercise detail from Part 4 with Recharts, reading from EntryStat. Build buildFeed() in domain/ with tests."
- **M5:** "Build the suggestion engine from Part 5: the Rule interface, computeTarget, nextLoad, constants.ts, and all 17 rules with fixture tests. Then show targets in the set logger and findings on Home."
- **M6:** "Build the weekly analysis from Logic doc sections 9 and 11: effective sets per region, heatmap levels, balance rules, the weekly report, and body weight rate checks."
- **M7:** "Build Settings: profile and goal, gym profile, backup export and import (Part 6.5), persistent storage request, install banner, Rebuild statistics, and the keep-awake toggle."

### Working tips

- Run one milestone per Claude Code session, and commit to git when it passes, so any step can be undone.
- Test on your phone during development with `npm run dev -- --host`, opening the shown network address while the phone is on the same Wi-Fi. Deploy to a static host once M0 works, so the installed app updates as you go.
- After M1, log your real workouts. By M4 and M5 you will have real data to check the charts and rules against.
- When a rule feels wrong at the gym, change its number in `constants.ts` and the matching line in the Logic doc together, so the two never drift apart.
