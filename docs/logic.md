# Gym App — Logic & Knowledge Base

> Section numbers (1–12) are the ones other docs refer to, e.g. "logic.md section 7".

2026-11-11 · Bhuvanyu Kumar Sharma

## 1. Overview

This doc is the rulebook the app runs on: it defines the body map, how every exercise is described, and the exact rules that turn your logged sets into progress charts and suggestions. The exercise list itself lives in a companion **Exercise Database** sheet ([open it](https://claude.ai/artifact/PWesx8FYXqEMX1emtZPutP)); this doc explains how the app uses each of its columns.

The app is built for one person (you), on a phone, in kg, around a Push / Pull / Legs split with Core addable to any day. Nothing is planned in advance: what you log on the day is the record.

**Decisions taken for version 1** (change any of them by editing this list):

- **Felt muscles** have three levels: not felt, light, strong. They start as a copy of the exercise's expected muscles, so you only tap when your experience differs.

- **Pain** is a separate layer from "felt". It has a severity (mild, moderate, sharp), and a side (left, right, both). It can be placed on a muscle or on a joint.

- **Next-day soreness** is not logged in version 1. It can be added later using the same body map.

- **Machines**: each exercise can carry an optional note for the machine and its settings, such as "Leg press 2, seat 4". Progress is still tracked by exercise name.

- **Warm-up sets** are logged but excluded from every progress calculation.

- **Suggestions** come from fixed, explainable rules (section 10), not AI. Every suggestion names the numbers it is based on.

## 2. Muscle map

The dummy body has 23 tappable muscle regions split across a front and a back view, plus 8 joints (14 tappable points, counting left and right) used only for marking pain. Every exercise in the database names its muscles using these IDs, so this table is the single vocabulary the whole app shares. Region names follow the muscle groups used by [ExRx.net's muscle directory](https://exrx.net/Lists/Directory).

| ID           | Label on the map  | Muscles it covers                                       | View           | Group     |
|--------------|-------------------|---------------------------------------------------------|----------------|-----------|
| chest_upper  | Upper chest       | Clavicular head of pectoralis major                     | Front          | Chest     |
| chest_lower  | Mid & lower chest | Sternal and costal pectoralis major                     | Front          | Chest     |
| delt_front   | Front delts       | Anterior deltoid                                        | Front          | Shoulders |
| delt_side    | Side delts        | Lateral deltoid                                         | Front and back | Shoulders |
| delt_rear    | Rear delts        | Posterior deltoid                                       | Back           | Shoulders |
| rotator_cuff | Rotator cuff      | Infraspinatus, teres minor (back of the shoulder blade) | Back           | Shoulders |
| biceps       | Biceps            | Biceps brachii, brachialis                              | Front          | Arms      |
| triceps      | Triceps           | Triceps brachii (all three heads)                       | Back           | Arms      |
| forearms     | Forearms          | Wrist flexors and extensors, brachioradialis            | Front and back | Arms      |
| traps_upper  | Upper traps       | Upper trapezius (neck to shoulder)                      | Front and back | Back      |
| upper_back   | Mid back          | Middle and lower trapezius, rhomboids                   | Back           | Back      |
| lats         | Lats              | Latissimus dorsi, teres major                           | Back           | Back      |
| lower_back   | Lower back        | Erector spinae, quadratus lumborum                      | Back           | Back      |
| abs          | Abs               | Rectus abdominis                                        | Front          | Core      |
| obliques     | Obliques          | External and internal obliques                          | Front          | Core      |
| hip_flexors  | Hip flexors       | Iliopsoas, top of rectus femoris                        | Front          | Core      |
| glutes       | Glutes            | Gluteus maximus                                         | Back           | Legs      |
| abductors    | Outer hip         | Gluteus medius and minimus, TFL                         | Back           | Legs      |
| adductors    | Inner thigh       | Adductor group                                          | Front          | Legs      |
| quads        | Quads             | Quadriceps                                              | Front          | Legs      |
| hamstrings   | Hamstrings        | Biceps femoris, semitendinosus, semimembranosus         | Back           | Legs      |
| calves       | Calves            | Gastrocnemius, soleus                                   | Back           | Legs      |
| tibialis     | Shins             | Tibialis anterior                                       | Front          | Legs      |

**Joint points (pain only):** neck, shoulder, elbow, wrist, lower spine (lumbar), hip, knee, ankle. Neck and lower spine are single points; the other six have a left and a right point, with IDs such as `joint_knee_l` and `joint_knee_r`.

**Sides:** muscle regions are mirrored, so tapping either side marks both, because felt muscles are almost always symmetric. Pain marks keep their side (left, right or both), because "left shoulder hurts" is the useful fact.

**Groups** roll the 23 regions up into 6 headings (Chest, Shoulders, Arms, Back, Core, Legs) for summary charts. Weekly volume targets are always counted per region, not per group.

## 3. Dummy body: expected, felt and pain

The body map shows three layers on the same figure. **Expected** comes from the database and is shown as outlines. **Felt** is your input and is shown as fill. **Pain** is a separate red marker. Because felt is pre-filled from expected, a normal exercise needs one tap ("Looks right") and no other input.

| Layer    | Comes from             | States                       | How it looks                                                |
|----------|------------------------|------------------------------|-------------------------------------------------------------|
| Expected | Exercise database      | Primary, secondary           | Primary: solid blue outline. Secondary: dashed blue outline |
| Felt     | Your taps              | Not felt, light, strong      | Light: pale amber fill. Strong: full amber fill             |
| Pain     | Your taps in Pain mode | Mild, moderate, sharp + side | Red marker with the severity number (1 to 3)                |

*(Figure in the online doc: body map, 23 muscle regions front and back, bench press example. Not needed to build.)*

In this example the chest was the expected primary muscle and was felt strongly. The front delts, expected only as secondary, were also felt strongly, and the triceps lightly. A moderate pain mark sits on the left shoulder joint. The figure is a schematic for the build; the final art can be redrawn as long as each region keeps its ID.

**When the map appears.** After the last set of each exercise, the map slides up with felt already filled in: primary muscles set to *strong*, secondary set to *light*. Tap **Looks right** to save, or edit and save. You can also open the map at any time from the exercise card, or from the end-of-session summary.

**Tap logic**

1.  A switch above the figure chooses **Felt** or **Pain** mode. A **Front / Back** button (or a sideways swipe) flips the figure.

2.  In Felt mode, each tap on a muscle cycles it: not felt → light → strong → not felt. The left and right sides change together.

3.  In Pain mode, the joint points appear on top of the muscles. Tapping a muscle or a joint opens a small sheet: severity (mild, moderate, sharp), side (left, right, both), an optional type (muscle pull, joint pain, tingling or numbness) and an optional note. A long-press in Felt mode is a shortcut to the same sheet.

4.  Small regions (side delts, rotator cuff, forearms, shins) are hard to hit on a phone, so the map supports pinch-zoom. A **List** button shows all 23 regions as rows with a three-way toggle, as a fallback.

5.  Colour is never the only signal: strong felt also shows a heavier outline, and pain markers carry their number.

**What gets saved for each exercise in a session**

- `felt`: a list of {muscle ID, level 1 or 2, source}. Source is `default` if you tapped Looks right, or `edited` if you changed anything. Only edited entries count as evidence in the mismatch rules (section 8), because an untouched default tells the app nothing new.

- `pain`: a list of {location ID (a muscle or a joint), side, severity 1 to 3, type, set number if known, note}.

**Exercise detail view.** Tapping an exercise's icon opens its page: the expected map, your *personal* map (the average of your last 5 edited felt entries for that exercise), your pain history on it, the last session's sets, and the current suggestion.

## 4. Exercise library

The library holds 188 exercises in the [Gym App — Exercise Database](https://claude.ai/artifact/PWesx8FYXqEMX1emtZPutP) sheet: 61 Push, 59 Pull, 50 Legs and 18 Core. Every row carries the same 17 fields. The sheet's **Key** tab explains each column, and its **Muscles** tab counts how many exercises train each region. Every one of the 23 regions has at least one exercise where it is the primary muscle.

**What you see when you tap a day.** The day's exercises appear in sub-groups so the list stays short to scan. Inside each sub-group, the exercises you have logged most in the last 8 weeks come first, followed by the rest in database order. After a few weeks, the top of each list is effectively your routine, without you ever writing one.

| Day  | Sub-groups (number of exercises)                                                           |
|------|--------------------------------------------------------------------------------------------|
| Push | Chest (25) · Shoulders (20) · Triceps (16)                                                 |
| Pull | Back & traps (29) · Deadlifts (4) · Rear delts & rotator cuff (7) · Biceps & forearms (19) |
| Legs | Quads (18) · Hamstrings & hinges (13) · Glutes & hips (13) · Calves & shins (6)            |
| Core | Core (18), which can be added to any day                                                   |

The sub-group is worked out from the data, not stored. Hinge-pattern exercises go to Deadlifts or Hamstrings & hinges. Everything else goes by the group of its first primary muscle. A search box above the list finds any exercise by name, whatever day you picked.

**Icons.** Each exercise's icon is built from two small drawings rather than drawn one by one. A pictogram for its movement pattern (43 patterns, such as press_incline, row, hinge) is combined with a corner badge for its equipment (13 types, such as barbell, cable, machine). That gives 113 distinct icons from 56 drawings. The sheet's *Icon key* column (for example `dumbbell.press_incline`) tells the app which pair to draw. Tapping an icon opens the exercise detail view (section 3).

**Your own exercises.** You can add an exercise with the same fields. Its name, day, equipment and at least one primary muscle are required, and you pick the muscles by tapping the body map. The rep range and weight step then default from its equipment and category (section 7). A new exercise gets a permanent ID, so renaming it later keeps its history.

**Machines.** The database names the exercise, not the machine. Your gym's specific machine and its settings, such as "Leg press 2, seat 4, feet high", are saved as a note on the exercise and shown the next time you pick it.

## 5. Logging logic

A set is logged with one tap when it matches last time, and with two or three taps (a stepper) when it does not. Every screen pre-fills from your history, so you never type a weight from scratch.

**Session flow**

1.  Tap **Start workout** and pick a day: Push, Pull, Legs, or Other. The start time is recorded.

2.  Tick the exercises you'll do (section 4). You can add more at any point in the session.

3.  For each exercise, the set rows are pre-filled from your last session of that exercise. Tap **✓** on a row to accept it, or use −/+ to change the weight (by its weight step) or the reps (by 1).

4.  After the last set, the body map slides up (section 3). Tap **Looks right** or edit it.

5.  Tap **Finish**. The app records the end time, asks for today's body weight (optional), and shows the session summary: PRs, any suggestions for next time, and any pain you marked.

**What each set holds**

| Field                   | Required                             | Notes                                                                                                                                                                            |
|-------------------------|--------------------------------------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Weight (kg)             | Yes, unless band or plain bodyweight | Stored as you entered it; the load type says how to read it                                                                                                                      |
| Reps, seconds or metres | Yes                                  | Set by the exercise's *measure*. One-side exercises log reps per side                                                                                                            |
| Set type                | Auto                                 | Working by default. A set below 60% of the session's top weight for that exercise is marked as a warm-up, and you can change it. Drop sets and sets to failure can be marked too |
| Reps in reserve (RIR)   | Optional                             | 0 to 4+. Used to make the progression rules more accurate (section 7)                                                                                                            |
| Note                    | Optional                             | Free text, such as "grip slipped"                                                                                                                                                |

Warm-up sets are saved but left out of every calculation. Drop sets count as volume but never as a top set or a PR.

**Load types** (from the database's *Load type* column)

| Load type  | You enter                                        | The load used in calculations                                                                      |
|------------|--------------------------------------------------|----------------------------------------------------------------------------------------------------|
| total      | The bar plus plates, or the machine's pin weight | As entered                                                                                         |
| per_hand   | The weight of one dumbbell or kettlebell         | Per hand for progression and e1RM. For tonnage, per hand × 2 when both hands work at once          |
| bodyweight | Added weight (0 if none)                         | Bodyweight factor × latest body weight + added weight. With no factor, progress is tracked by reps |
| assisted   | The assist weight on the machine                 | Bodyweight factor × body weight − assist. Lower assist counts as progress                          |
| band       | Nothing (optional band colour)                   | Reps only                                                                                          |

On plate-loaded machines (leg press, hack squat, T-bar), you log the plates you added, because the sled's own weight is unknown. These numbers can be compared on the same machine only, so switching machines starts a fresh progress line.

**Gym equipment profile** (set once in Settings): your gym's dumbbell steps (for example 2.5 kg up to 50 kg), its smallest plate (1.25 kg gives a 2.5 kg jump on a bar), the bar's weight (20 kg by default), and each machine's stack step (5 kg by default). Every suggested weight is rounded to a load you can actually set up.

## 6. Core calculations

Five numbers drive every chart and rule: estimated 1-rep max (e1RM), volume load, effective sets per muscle, personal records, and trend. All of them use working sets only.

**Estimated 1-rep max (e1RM)** uses the Epley formula ([review of 1RM equations](https://arxiv.org/pdf/2603.17495)). If you logged reps in reserve, the app adds them to the reps, because the formula assumes a set taken to failure:

``` latex
\text{e1RM} = w \left(1 + \frac{r + \text{RIR}}{30}\right)
```

- w is the load from section 5, r is reps, and RIR is 0 when it is not logged. For example, 80 kg × 8 reps gives 80 × (1 + 8/30) = 101.3 kg.

- e1RM is only worked out when r + RIR is between 1 and 10. Prediction accuracy drops above about 10 reps. A single rep at RIR 0 is simply w.

- Equations tend to under-read the deadlift, so the app compares e1RM only with itself, exercise by exercise, and never across exercises.

- An exercise's **session e1RM** is the highest e1RM among that session's working sets. Exercises measured in time, distance or band reps have no e1RM. Their progress is tracked by best reps, seconds or metres.

**Volume load** for one exercise in one session is the sum of load × reps over its working sets (with the per-hand rule from section 5). It is shown per exercise, never added across exercises.

**Effective sets per muscle** use the *fractional* method, which best predicted muscle and strength gains in a 67-study meta-analysis ([Pelland et al.](https://sponet.de/sponet/Record/4097139?lng=en)). Each working set counts as **1 set** for every primary muscle and **0.5 set** for every secondary muscle. For example, 4 sets of barbell rows give lats and mid back 4 sets each, and give biceps, rear delts, lower back and forearms 2 sets each. Weekly totals per region feed section 9.

**Personal records** (shown in the session summary and on the exercise page)

| PR type   | Rule                                             |
|-----------|--------------------------------------------------|
| Weight PR | Heaviest working-set load ever for this exercise |
| Rep PR    | Most reps ever at this exact load                |
| e1RM PR   | Highest session e1RM ever                        |
| Volume PR | Highest session volume load for this exercise    |

**Trend.** An exercise's progress line is its session e1RM over time. Its *rate* is the slope of a straight line fitted to the last 6 sessions, given as % per week. An exercise counts as *improving* above +0.25% a week, *flat* between −0.25% and +0.25%, and *dropping* below −0.25%. These thresholds are starting values and can be tuned once real data exists.

## 7. Progression logic: how each exercise improves

The default method is **double progression**: keep the same weight until every working set reaches the top of the rep range, then add one weight step and build the reps back up. It is a simple form of two standard rules. The [ACSM position stand](https://pubmed.ncbi.nlm.nih.gov/19204579/) advises raising load by 2–10% once you can do 1–2 reps over the target. The NSCA's [2-for-2 rule](https://open-exam-prep.com/exams/cscs/program-design/resistance-training-program-design) advises raising it once you beat the target by 2+ reps on the last set in two sessions in a row.

**Rep ranges** (each exercise's range is in the database)

| Exercise type       | Default range    | Examples                                                         |
|---------------------|------------------|------------------------------------------------------------------|
| Heavy barbell lifts | 4–8, 5–8 or 6–10 | Squat, deadlift, bench press, overhead press, barbell row        |
| Other compounds     | 8–12             | Dumbbell presses, machine presses, pulldowns, cable rows, lunges |
| Isolation           | 10–15            | Curls, pushdowns, flies, leg extensions, leg curls               |
| Small muscles       | 12–20            | Lateral raises, rear delts, face pulls, calves, forearms         |

The ranges mix heavy and light work on purpose. A meta-analysis found muscle growth was similar across light and heavy loads when sets were taken close to failure, while 1RM strength gained more from heavy loads ([Schoenfeld et al., 2017](https://www.pubmed.gov/28834797/)). ACSM's hypertrophy guidance emphasises the 6–12 RM zone.

**Effort.** Working sets should end with 1–3 reps in reserve on compound lifts and 0–2 on isolation lifts. This follows the [RIR-based effort scale](https://core.ac.uk/download/85256189.pdf), which suggests 0–2 RIR for most hypertrophy work, keeps main lifts around 2–4 RIR, and saves failure for the last set of isolation exercises. RIR is optional in the app. When it is logged, the rules below use it; when it is not, they use reps alone.

**The decision after each session** (per exercise, using its working sets; shown as next time's target)

| \#  | What happened                                                | Next time                                                                                                   |
|-----|--------------------------------------------------------------|-------------------------------------------------------------------------------------------------------------|
| 1   | Every set reached the top of the range                       | Add one weight step. If the last set was at RIR 0, wait until this happens twice in a row                   |
| 2   | Every set in range, but not all at the top                   | Same weight; add 1 rep to the sets below the top                                                            |
| 3   | First set fell below the range right after a weight increase | Go back to the previous weight. If a smaller step exists, use it next time (the step was too big)           |
| 4   | Below the range with no recent increase                      | Same weight once more. If it happens twice in a row, drop the load so e1RM predicts the middle of the range |
| 5   | First set beat the top of the range by 3+ reps               | The weight is too light. Jump two weight steps (at least +5%) and aim for the middle of the range           |
| 6   | Fewer than 2 sessions of this exercise                       | Calibrating: no suggestion yet. The goal is a load that leaves 1–3 reps in reserve                          |
| 7   | More than 14 days since you last did it                      | Restart at 90% of your last working weight                                                                  |

**Predicting a load from e1RM** (used in row 4, where reps are low enough for e1RM to be reliable) turns the section 6 formula around. The result is rounded down to a load your gym profile can make:

``` latex
w_{\text{target}} = \frac{\text{e1RM}}{1 + \frac{r_{\text{target}} + \text{RIR}_{\text{target}}}{30}}
```

**Weight steps**

- The step comes from the database (2.5 kg for barbells, 2 kg for dumbbells, 5 kg for most machines). It is then replaced by the real next load in your gym profile.

- **Too-big jumps.** If the next load is more than 10% heavier, which is common with light dumbbells (6 kg to 8 kg is +33%), the app first asks for 2 reps above the top of the range on every set. That keeps the jump inside ACSM's 2–10% guidance as closely as the equipment allows.

- **Lower-body barbell lifts** start with 5 kg steps and switch to 2.5 kg after the first failed jump (row 3).

- **Bodyweight exercises** progress by reps. Once every set reaches the top, the app suggests adding 2.5 kg on a belt, or moving to the harder variation. Push-up variations are ranked by their bodyweight factor: hands elevated 0.55, regular 0.64, feet elevated 0.70 ([Ebben et al.](https://ojs.ub.uni-konstanz.de/cpa/article/view/4457/4146)).

- **Assisted machines** progress by lowering the assist by one step. **Timed holds** progress by +10 seconds or a harder variation.

**Plateaus.** An exercise is *stalled* when its trend has been flat or dropping for 4 sessions in a row. The app offers these fixes in order and moves to the next one if the stall continues for another 3 sessions:

1.  Add one set, if the primary muscle's weekly sets are below its target range (section 9).

2.  Switch rep range for 4–6 weeks, for example from 6–10 to 10–15.

3.  Swap to a variation with the same movement pattern and primary muscle, but different equipment, from the database.

**Deloads.** A lighter week is suggested when any of these is true: 6 weeks of training have passed since the last lighter week; 3 or more exercises dropped in the same week; or pain was marked in 2 or more sessions that week. A deload week keeps the same exercises and days, halves the working sets, and either drops the load about 10% or adds 2–3 reps in reserve. This matches what competitive strength and physique athletes report: deloads of about 6 days, every 5.6 weeks on average, cutting volume, load and effort while keeping frequency and exercises the same ([Rogerson et al., 2024](https://doaj.org/article/7d15e260e0ac4cff9e8c685dd7335389)).

## 8. Felt and pain logic

Felt marks answer "is this exercise hitting what it should?" and pain marks answer "is something being hurt?". The two are handled separately, and pain always takes priority.

**Felt rules** (using only *edited* felt entries, over the last 3 sessions of that exercise)

| Rule              | Trigger                                                                                                            | What the app says                                                                                                                                |
|-------------------|--------------------------------------------------------------------------------------------------------------------|--------------------------------------------------------------------------------------------------------------------------------------------------|
| Target missed     | A primary muscle was marked not felt or light in 2 of 3 sessions, while another muscle was marked strong in 2 of 3 | "On bench press you mostly feel front delts, not chest." It then shows the form cue and up to 3 alternatives that target the same primary muscle |
| Unexpected muscle | A muscle that is neither primary nor secondary was marked strong in 2 of 3                                         | An information note on the exercise page only                                                                                                    |
| Target confirmed  | Every primary muscle was marked strong in 2 of 3                                                                   | Nothing; the exercise page shows a tick                                                                                                          |

An optional setting, **Count volume by what I feel**, uses your personal felt map instead of the database for weekly set counts. Strong counts as 1 set, light as 0.5. It is off by default until you have edited at least 3 entries for that exercise.

**Pain: during the session**

| Severity                             | What the app does                                                                                              |
|--------------------------------------|----------------------------------------------------------------------------------------------------------------|
| 1 Mild                               | Saves it and you carry on. It is mentioned in the session summary                                              |
| 2 Moderate                           | Suggests finishing the exercise lighter or switching to a swap that does not stress that joint                 |
| 3 Sharp, or any tingling or numbness | Suggests stopping this exercise for today, and flags other exercises in the session that stress the same joint |

**Pain: across sessions**

- **Same spot, same exercise, 2 sessions in a row:** next time's target drops the load 10–20%, shows the form cue, and offers swaps.

- **Same spot, 3 or more sessions within 14 days, any exercise:** the spot is marked *recurring* on the body map. The app suggests pausing exercises that stress that joint and seeing a physiotherapist or doctor.

- **Red flags**, shown at once with advice to get it checked: sharp pain that limits movement or range of motion, pain with swelling or bruising, pain that gets worse as you keep exercising, and pain in a previously injured area. These follow [Cleveland Clinic's guidance on "bad" exercise pain](https://health.clevelandclinic.org/is-your-exercise-causing-good-or-bad-pain-how-to-tell). The app never diagnoses; it only points out patterns.

- **Not pain:** ordinary next-day soreness (DOMS) is a dull ache of about 2–3 out of 10 that fades within a few days. The Pain sheet says so, so soreness does not get logged as an injury.

**Swap algorithm** (used by pain, felt and plateau rules)

1.  Start from the exercises that share the original's first primary muscle or its movement pattern.

2.  For a pain swap, remove every exercise whose *Joints stressed* includes the painful joint.

3.  Rank what is left: overlap of primary muscles first, then the same day, then exercises you have done before, then machines and cables (more stable) ahead of free weights.

4.  Show the top 3, each with its icon and form cue.

For example, bench press with shoulder pain gives the dumbbell squeeze press and push-up variations first, then the barbell floor press. They all train the mid and lower chest, and the database flags none of them for the shoulder.

## 9. Weekly analysis

Once a week, the app totals each muscle region's effective sets (section 6), compares them with a target range, and paints the result on the body map as a heatmap. That is how it tells you what to add.

**Volume targets.** Most main muscles start at 10–20 effective sets a week. Smaller or indirectly trained regions have lower ranges, and all of them are listed in the database's **Muscles** tab, where you can edit them. A 67-study meta-analysis found that more weekly sets meant more growth and more strength, with diminishing returns, and that strength levels off sooner than size ([Pelland et al.](https://sponet.de/sponet/Record/4097139?lng=en)).

| Weekly sets vs target | Heatmap colour | What the app does                                                                                                              |
|-----------------------|----------------|--------------------------------------------------------------------------------------------------------------------------------|
| 0                     | Grey           | Flags the region if it has had 0 sets for 10 days                                                                              |
| Below the range       | Pale           | Suggests 2–4 more sets on that region's next day, from your own most-used exercises                                            |
| In the range          | Medium         | Nothing                                                                                                                        |
| Above the range       | Dark           | Checks that region's exercises: if they are still improving, nothing happens; if they have stalled, it suggests dropping a set |

**Frequency.** The app also counts how many days each region got at least 2 effective sets. A [frequency meta-analysis](https://link.springer.com/10.1007/s40279-016-0543-8) found training a muscle twice a week grew it more than once a week at equal volume. The later Pelland analysis found that frequency mattered little for size once volume was counted, but still helped strength. With one PPL round a week, each muscle gets one day, so the app shows the count and suggests running PPL twice when a region's sets stay below target for 3 weeks. It does not push frequency on its own.

**Balance rules** (app defaults based on common coaching practice, not on a specific study; editable)

| Check               | Trigger, held for 2 weeks                                                                          | Suggestion                                        |
|---------------------|----------------------------------------------------------------------------------------------------|---------------------------------------------------|
| Push vs pull        | Pull sets (lats, mid back, rear delts, biceps) below 0.8 × push sets (chest, front delts, triceps) | Add a row or a face pull on Pull day              |
| Front vs rear delts | Rear delt sets below one-third of front delt sets                                                  | Add rear delt flies or face pulls                 |
| Quads vs hamstrings | Hamstring sets below 0.6 × quad sets                                                               | Add a leg curl or a Romanian deadlift on Legs day |
| Day balance         | One of Push, Pull or Legs done twice as often as another over 4 weeks                              | Points out the skipped day                        |

**Heatmap modes.** The body map in the weekly view has three switches: **Volume** (the table above), **Felt** (how often each region was marked felt in the last 4 weeks), and **Pain** (every pain mark in the last 4 weeks, with recurring spots outlined).

**Weekly report** (every Monday): sessions by day type, effective sets per region against target, the 3 fastest-improving exercises, stalled exercises, new PRs, any pain marks, and the body weight trend.

## 10. Suggestion engine

Every suggestion comes from one rule in this catalogue, carries the numbers that triggered it, and has a priority. Safety rules always come first. The app never shows more than 3 suggestions on the home screen or more than 1 on an exercise row, so the advice stays readable at the gym.

| ID  | Trigger (section)                                         | Priority      | Example message                                                                                                     | Shown                     |
|-----|-----------------------------------------------------------|---------------|---------------------------------------------------------------------------------------------------------------------|---------------------------|
| S1  | Sharp pain, tingling or a red flag (8)                    | 1 Safety      | "Sharp pain, left shoulder, bench press. Stop this exercise today. If it lasts or limits movement, get it checked." | At once                   |
| S2  | Same spot hurt 3+ times in 14 days (8)                    | 1 Safety      | "Right knee pain in 3 sessions this fortnight. Pause knee-heavy exercises and see a physio."                        | Home, body map            |
| S3  | Pain on the same exercise 2 sessions in a row (8)         | 1 Safety      | "Elbow pain on skull crushers twice. Try 22.5 kg instead of 27.5 kg, or swap to rope pushdowns."                    | That exercise             |
| P1  | Every set hit the top of the range (7, row 1)             | 2 Next target | "Incline DB press: 3 × 12 at 22 kg last time. Go to 24 kg."                                                         | That exercise             |
| P2  | In range, not all at the top (7, row 2)                   | 2 Next target | "Same 60 kg. Aim for 10, 10, 9 (last: 10, 9, 8)."                                                                   | That exercise             |
| P3  | Below range after a jump, or twice in a row (7, rows 3–4) | 2 Next target | "62.5 kg was a big jump (6, 5, 5). Back to 60 kg."                                                                  | That exercise             |
| P4  | Weight too light (7, row 5)                               | 2 Next target | "15 reps at 60 kg on a 6–10 range. Jump two steps to 65 kg."                                                        | That exercise             |
| P5  | More than 14 days since last time (7, row 7)              | 2 Next target | "First squat in 3 weeks. Restart at 90 kg (90% of 100 kg)."                                                         | That exercise             |
| G1  | Stalled for 4 sessions (7)                                | 3 Plateau     | "Bench e1RM flat for 4 sessions. Step 1: add a 4th set."                                                            | Home, exercise page       |
| G2  | Deload conditions met (7)                                 | 3 Plateau     | "6 weeks since a light week, and 3 lifts dropped. Take a deload week."                                              | Home                      |
| W1  | A region below its weekly target (9)                      | 4 Weekly      | "Hamstrings: 4 sets this week (target 10–20). Add 3 sets of lying leg curls on Legs day."                           | Weekly report, day picker |
| W2  | A region at 0 sets for 10 days (9)                        | 4 Weekly      | "Calves not trained in 12 days."                                                                                    | Weekly report             |
| W3  | A balance rule broken for 2 weeks (9)                     | 4 Weekly      | "Pull 8 sets vs push 16. Add a row or face pulls."                                                                  | Weekly report             |
| W4  | Region below target for 3 weeks with one day a week (9)   | 4 Weekly      | "Chest below target 3 weeks running. Consider PPL twice a week."                                                    | Weekly report             |
| F1  | Target missed on felt marks (8)                           | 4 Weekly      | "Lat pulldown: you feel biceps more than lats. Cue: drive elbows down to the ribs."                                 | Exercise page             |
| B1  | Body weight rate off your goal (11)                       | 4 Weekly      | "Down 0.9 kg a week; your goal is a slow bulk."                                                                     | Weekly report             |
| I1  | A new PR (6)                                              | 5 Info        | "New e1RM PR on deadlift: 152 kg."                                                                                  | Session summary           |

**Display rules**

- Order by priority, then newest first.

- Each suggestion has a **Why?** link that shows the sets, dates and rule behind it.

- Dismissing a suggestion snoozes it for 14 days, unless its numbers get worse (for example, a third pain mark).

- Following a P-rule suggestion is optional. If you log something else, the rules simply run again on what you actually did.

The numbers in the example messages are made up to show the format; real messages use your logged data.

## 11. Body weight and measurements

Body weight is judged by its 7-day average, never by a single day, and compared with a weekly rate that depends on your goal. The off-season bodybuilding review that gives the gain rate also suggests averaging daily or frequent weigh-ins to smooth out day-to-day swings ([Iraki et al., 2019](https://www.mdpi.com/2075-4663/7/7/154)).

**Weighing.** Weigh in the morning, after the toilet and before eating. The app offers an optional morning reminder, and also asks at the end of each session. Daily weigh-ins work best, but any 3 or more a week are enough for the average.

**Calculations**

- 7-day average = mean of the weigh-ins in the last 7 days.

- Weekly rate = (this week's average − last week's average) ÷ last week's average, as % of body weight per week.

- Bodyweight exercises (section 5) use the latest 7-day average.

- **Relative strength** = session e1RM ÷ 7-day average body weight, charted for your main lifts. It shows whether strength is keeping pace when weight changes.

**Goal ranges** (rule B1 fires when the 2-week average rate falls outside the range)

| Goal                    | Target rate                                                       | Source                                                                                          |
|-------------------------|-------------------------------------------------------------------|-------------------------------------------------------------------------------------------------|
| Gain muscle (lean bulk) | +0.25% to +0.5% of body weight a week; slower if you are advanced | [Iraki et al., 2019](https://www.mdpi.com/2075-4663/7/7/154)                                    |
| Lose fat (cut)          | −0.5% to −1% of body weight a week                                | [Helms et al., 2014](https://jissn.biomedcentral.com/articles/10.1186/1550-2783-11-20/tables/1) |
| Maintain                | Within ±0.25% a week                                              | App default                                                                                     |

At 75 kg, for example, a lean bulk is +0.19 to +0.38 kg a week and a cut is −0.38 to −0.75 kg a week.

**Optional measurements** (cm, every 1–2 weeks, same spot each time): waist at the navel, chest, relaxed arm, mid-thigh. A rising weight with a steady waist suggests the gain is mostly muscle; a rising waist suggests fat. Body fat % from a scale or device can be logged too, but only its trend is shown, so readings from one device are only compared with each other.

**Profile fields** used here: height, age and sex (optional), and your goal (gain, lose, maintain). Changing the goal changes the range from that day on.

## 12. Sources

Pages opened while writing this doc. Exercise-to-muscle mappings follow standard anatomy and ExRx's muscle groupings; rules marked "app default" are design choices to be tuned with real data.

- [ACSM position stand: Progression models in resistance training for healthy adults (2009)](https://pubmed.ncbi.nlm.nih.gov/19204579/) — rep zones and the 2–10% load increase

- [NSCA 2-for-2 rule and load increments (CSCS study notes)](https://open-exam-prep.com/exams/cscs/program-design/resistance-training-program-design)

- [Pelland et al., The resistance training dose response (Sports Medicine)](https://sponet.de/sponet/Record/4097139?lng=en) — fractional set counting, volume and frequency

- [Schoenfeld, Ogborn & Krieger, Effects of resistance training frequency on hypertrophy (2016)](https://link.springer.com/10.1007/s40279-016-0543-8)

- [Schoenfeld et al., Low- vs high-load resistance training (2017)](https://www.pubmed.gov/28834797/)

- [Helms et al., Application of the RIR-based RPE scale (2016)](https://core.ac.uk/download/85256189.pdf)

- [Review of 1RM prediction equations, including Epley (2026)](https://arxiv.org/pdf/2603.17495)

- [Rodríguez-Ridao et al., Bench angle and pectoralis activity (2020)](https://ideas.repec.org/a/gam/jijerp/v17y2020i19p7339-d424858.html) — 30° incline for the upper chest, used for the incline cues

- [Ebben et al., Kinetic analysis of push-up variations](https://ojs.ub.uni-konstanz.de/cpa/article/view/4457/4146) — bodyweight factors

- [Rogerson et al., Deloading practices in strength and physique sports (2024)](https://doaj.org/article/7d15e260e0ac4cff9e8c685dd7335389)

- [Iraki et al., Nutrition recommendations for bodybuilders in the off-season (2019)](https://www.mdpi.com/2075-4663/7/7/154)

- [Helms et al., Recommendations for natural bodybuilding contest preparation (2014)](https://jissn.biomedcentral.com/articles/10.1186/1550-2783-11-20/tables/1)

- [Cleveland Clinic, Good pain vs bad pain during exercise](https://health.clevelandclinic.org/is-your-exercise-causing-good-or-bad-pain-how-to-tell)

- [ExRx.net muscle directory](https://exrx.net/Lists/Directory)
