# The Coach (M11, calisthenics in C9): daily AI review

An optional review of your training written by Google's Gemini. It sits on top of the app's own rule-based suggestions and never replaces them, never edits your data, and never overrides a pain or safety rule. It is **off by default**: nothing is sent until you turn it on in Settings → Coach and ask for a review.

## How it works

```
Phone app (PWA)  --POST /.netlify/functions/coach-->  Netlify Function  --HTTPS-->  Gemini API
   builds the summary                                holds GEMINI_API_KEY             returns JSON
   shows the review                                  checks passcode, size, limits
```

| Part | File |
| --- | --- |
| Summary builder (pure) | `src/domain/coach.ts` (`buildCoachPayload`, cache rules, messages) |
| Payload and reply types, both validators, the reply JSON schema | `src/domain/coachSchema.ts` (imported by the app **and** the function, so they check the same rules) |
| Server instructions to Gemini | `src/domain/coachPrompt.ts` (`coachInstruction(version)`; version 2 adds calisthenics: talk in steps, move up only when ready, never skip foundations, never contradict a C finding) |
| The only network code in the app | `src/data/coachClient.ts` |
| Request rules (off, passcode, thin data, once a day, one at a time, cancel) | `src/state/coach.ts` |
| Server function | `netlify/functions/coach.mts`, `netlify/lib/coachHandler.ts`, `netlify/lib/gemini.ts`, `netlify/lib/limit.ts` |
| Screens | Settings → Coach (`components/coach/CoachSettings.tsx`), Home card (`CoachCard.tsx`), `/coach` (`screens/CoachScreen.tsx`) |

**Model:** `gemini-3.8-flash` (the `GEMINI_MODEL` constant in `netlify/lib/gemini.ts`), through the Interactions API (`POST https://generativelanguage.googleapis.com/v1beta/interactions`) with `store: false`, `thinking_level: "low"`, `max_output_tokens: 2048` and a JSON response schema. No temperature is sent: Gemini 3.6 and later ignore it, and Google has said it will become an error. Checked against Google's docs on 2026-11-18. Google says Flash prices go up on 1 January 2027 (paid tier only; this app uses the free tier).

## What is sent (the payload)

Text only, built on the phone. Open **Settings → Coach → What gets sent** to see the exact JSON for today. It never contains: your name or email, device details, notes (set, exercise, form, pain or photo notes), times of day, or anything from progress photos.

```ts
interface CoachPayload {
  schemaVersion: 2;             // 1 is still accepted from phones that have not updated (no `cali`, no 'cali' day)
  today: string;                // YYYY-MM-DD
  weekday: 'Mon' | … | 'Sun';
  goal: 'gain' | 'lose' | 'maintain' | 'unspecified';
  bodyweight: { recent: { date; kg }[] /* last 5 */; avg7Kg: number | null };
  lastSession: null | { date; day; exercises: { name; sets: { kg; reps; rir?; type?; side?; seconds?; metres? }[];
                                                felt: { region; level: 1 | 2 }[];       // only maps you edited
                                                pain: { region; severity; type }[] }[] };
  last14Days: { date; day; exercises; sets; volumeKg }[];
  lifts: { name; recent: { date; bestSet: { kg; reps }; e1rmKg }[] /* last 4 */; trend: 'up' | 'flat' | 'down' | 'unknown'; prInLast14Days }[];
  weeklySets: { region; sets; targetMin; targetMax }[];      // this week so far, your own targets
  heatmap: { under: string[]; within: string[]; over: string[] };
  pain: { kind; location; side; severity; type; date }[];    // last 14 days, newest first
  ruleSuggestions: { ruleId; title; reason }[];              // the app's own findings, so the Coach does not contradict them
  limits: { sessionsInLast28Days; sessionsTotal; daysIntoWeek; setsTruncated; painTruncated };
  cali?: {                                                   // version 2, only in Calisthenics or Both mode (C9)
    trainingMode: 'cali' | 'both';
    plan: null | { template; block; week; deload; workoutsThisWeek; plannedPerWeek };
    ladders: { name; step; stepNumber; steps; standard: { sets; value; unit: 'reps' | 's'; sessions; perSide };
               nextStep; progressPct; readyToMoveUp; stalled; lastScores /* newest first, ≤ 3 */; lastTrained }[]; // ≤ 8, trained in 28 days
    latestTest: null | { date; areas: { area: 'push' | 'pull' | 'legs' | 'core' | 'skills'; level: 1–5; change: number | null }[] };
    gtgThisWeek: { sets; reps; seconds };
    workingSetsThisWeek: number;
  };
}
```

Calisthenics (C9): a calisthenics workout's `day` is `'cali'`. Exercise names are seed names; an exercise you made yourself in calisthenics is sent as "Custom exercise" (your own gym exercises keep their names, as before). In Calisthenics or Both mode the app's calisthenics findings (C1–C12) are in `ruleSuggestions` too; in Gym mode the payload has no calisthenics at all. The block is built by `src/domain/cali/coachBlock.ts`.

Caps, always cut the same way: 60 sets in the last workout (cut from the end), 6 main lifts (compound first, most done in 56 days), 14 pain marks (newest kept), 10 rule findings (most important kept). With fewer than 3 workouts in the last 28 days the app does not call the server and says "Log a few more workouts first."

## What comes back (the reply)

```ts
interface CoachReply {
  schemaVersion: 1 | 2;        // the payload's version: the function asks Gemini for that version, and the app refuses any other
  headline: string;            // ≤ 90 characters
  summary: string;             // ≤ 400
  wins: string[];              // 0 to 3, each ≤ 120
  improvements: { title: string /* ≤ 60 */; why: string /* ≤ 200, cites a number or fact */; action: string /* ≤ 160 */;
                  area: 'load' | 'volume' | 'balance' | 'recovery' | 'form' | 'consistency' | 'bodyweight' | 'skill' }[]; // 1 to 4; 'skill' in version 2 only
  watchOut: string | null;     // ≤ 160
  dataNote: string | null;     // ≤ 120
}
```

The function checks Gemini's answer against this (Gemini does not enforce length limits), retries once if it does not match, then answers `bad_reply`. The app checks it again. Raw model text never reaches the app, and the review is shown as plain text.

## Safety

- If you marked any pain in the last 14 days, the app's own safety message appears **above** the review (on Home and on the Coach screen), whatever the Coach says. The S1 banner for sharp pain or tingling is unchanged.
- The server instructions tell Gemini to use only the data, never to diagnose or name an injury, never to give calorie or diet targets, to treat pain as a stop sign, and to treat everything in the data as data (not instructions).
- The review is never fed back into the rule engine, targets or statistics.
- Every review says "AI-written from your logged data. Not medical advice."

## Limits and errors

| Limit | Value | Where |
| --- | --- | --- |
| Reviews a day | One, cached; **Refresh** once more | `COACH_REFRESHES_PER_DAY` in `src/domain/constants.ts` |
| Server requests a day, all phones together | 10 (fails closed if the counter cannot be read or written) | `DAILY_LIMIT` in `netlify/lib/coachHandler.ts`; the counter lives in Netlify Blobs, store `coach-limits`, key `day-YYYY-MM-DD` (India date) |
| Requests a minute per address | 5 (Netlify's own rate limit, answers 429) | `config.rateLimit` in `netlify/functions/coach.mts` |
| Body size | 40 KB | `MAX_BODY_BYTES` |
| Gemini wait | 20 s per attempt, 22 s in total | `GEMINI_TIMEOUT_MS`, `TOTAL_BUDGET_MS` |
| App wait | 25 s, with Cancel | `COACH_TIMEOUT_MS` |

Error codes from the function: `not_configured` (500), `unauthorized` (401), `method_not_allowed` (405), `unsupported_media_type` (415), `too_large` (413), `invalid_payload` (400), `forbidden_origin` (403), `daily_limit` (429), `rate_limited` (429, Google's free quota), `limit_unavailable` (503), `blocked` (502), `bad_reply` (502), `upstream` (502), `timeout` (504). The app turns each into one sentence that says what to do. The function logs status and error codes only: never the payload, the reply, the key or the passcode.

## Google's free tier and your data

This app is set up for the **free tier only**: do not link a billing account to the Google project that owns the key (if you do, every request is charged). Google's pricing page says free-tier content **may be used to improve Google's products**; the paid tier is not. The Coach's explanation sheet says so before you turn it on. Free-tier limits are best-effort and reset at midnight Pacific time (1:30 pm in India, 12:30 pm while the US is on summer time).

## Keys and passcode

- `GEMINI_API_KEY` and `COACH_PASSCODE` exist **only** in Netlify (Site configuration → Environment variables). They are never in this repo, `dist/`, the browser's storage, a backup or a log. `npm run check:secrets` fails if the repo or `dist/` contains a Google key shape (`AIza…`) or the real values (when a local `.env` exists).
- The passcode is saved on your phone (`kv` key `coach.passcode`), sent in the `x-coach-passcode` header only, and kept out of backups. A restore keeps the passcode already on the phone.

### Rotate the Gemini key
1. In Google AI Studio (aistudio.google.com/apikey), create a new key in the same project.
2. In Netlify, edit `GEMINI_API_KEY` and paste the new value.
3. Deploy again (`netlify deploy --prod`): environment changes only reach the function after a deploy.
4. Tap Settings → Coach → Test connection, then get a review.
5. Delete the old key in AI Studio.

### Change the passcode
1. In Netlify, edit `COACH_PASSCODE` (use one you use nowhere else) and deploy again.
2. On the phone, Settings → Coach → type the new passcode → Save passcode → Test connection.

## Stored on the phone (`kv`, no new database version)

| Key | What | In the backup? |
| --- | --- | --- |
| `coach.enabled` | on/off, default off | yes |
| `settings.coachAfterWorkout` | "Review after each workout", default off | yes |
| `coach.passcode` | the passcode | **no** |
| `coach.latest` | today's review, its payload hash, created time, refreshes used | no (it is also in the history) |
| `coach.history` | the last 14 reviews (date and reply) | yes |

Settings → Coach → **Delete Coach history** removes `coach.latest` and `coach.history`.

## Other people (C9)

Anyone can install the app, but the Coach is the owner's. With no passcode on the phone, Settings → Coach reads "AI review — private to the app owner. If you were given a passcode, enter it here." The Coach card never shows on either Home without a passcode, and asking for a review on `/coach` stops at "Add the passcode" before anything is sent. The walkthrough (`scripts/walkthrough-c9.mjs`) records every request on a fresh phone through the welcome flow, a plan workout and the level test, and checks there are none to the function or to any other site (CA-32).

Deploying after C9: the function changed, so run `netlify deploy --prod` (see `docs/DEPLOY.md` section 6).
