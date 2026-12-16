// Every threshold and label lives here. Domain code imports from this file; nothing else hard-codes numbers.
import type { Day, Equipment, SessionDay, ExerciseDay, MuscleId } from '@/types';

// Calisthenics thresholds live in their own file; they are part of this one.
export * from './cali/constants';

/** Epley estimate is only trusted up to this many reps (reps + reps-in-reserve). Source: docs/logic.md section 3. */
export const E1RM_MAX_REPS = 10;
/** Does a drop set count as a set for effective sets and the set totals? Drop sets always add volume (docs/logic.md 6). */
export const DROP_COUNTS_AS_SET = false;
/** The trend line is fitted to this many of the latest sessions of an exercise. */
export const TREND_SESSIONS = 6;
/** A trend needs at least this many sessions. */
export const TREND_MIN_POINTS = 3;
/** Above +this % a week an exercise is improving, below minus this it is dropping, in between it is flat. */
export const IMPROVING_PCT_PER_WEEK = 0.25;
/** Bump this when the way stats are calculated changes: the app then rebuilds every stat once on opening. */
export const STATS_VERSION = 3;
/** Body weight is the average of the weigh-ins in the 7 days ending on the date. */
export const BODYWEIGHT_WINDOW_DAYS = 7;
/** How many alternatives the "Machine taken? Swap" sheet shows. */
export const SWAP_RESULTS = 3;

/** Swaps keep away from joints with a pain mark this many days old or newer... */
export const PAIN_AVOID_DAYS = 14;
/** ...of at least this severity (2 = moderate). */
export const PAIN_AVOID_MIN_SEVERITY = 2;
/** "Your usual" list looks at this many past sessions of the same day type. */
export const USUAL_LOOKBACK_SESSIONS = 4;
/** "Your usual" stays hidden until you have this many finished sessions of the day type. */
export const USUAL_MIN_SESSIONS = 2;
/** An exercise needs to be in at least this many of the lookback sessions to count as usual. */
export const USUAL_MIN_APPEARANCES = 2;
/** An open workout whose last set is older than this is offered to be finished (spec 2.8). */
export const STALE_SESSION_HOURS = 6;
/** The picker sorts each muscle group by how many sessions in this many days included the exercise. */
export const PICKER_RECENT_DAYS = 56;
/** Muscle groups with more rows than this start collapsed (the first group and the most-used one stay open). */
export const PICKER_COLLAPSE_OVER = 8;

/** On Finish, an automatic set lighter than this share of its exercise's heaviest set becomes a warm-up (docs/logic.md 5). */
export const WARMUP_PCT = 0.6;
/** Keypad limits (build-spec 2.4). Time and distance limits are our own choice. */
export const MAX_WEIGHT_KG = 500;
export const MAX_REPS = 100;
export const MAX_SECONDS = 3600;
export const MAX_METRES = 10_000;
/** Holding a number or a logged set this long (ms) opens the keypad or the set note. */
export const LONG_PRESS_MS = 500;
/** Where the body weight prompt starts when no weight has been saved yet. */
export const DEFAULT_BODY_WEIGHT_KG = 70;
export const BODY_WEIGHT_STEP_KG = 0.1;

export const DAYS: Day[] = ['push', 'pull', 'legs'];

export const DAY_LABEL: Record<SessionDay | ExerciseDay, string> = {
  push: 'Push',
  pull: 'Pull',
  legs: 'Legs',
  core: 'Core',
  other: 'Other',
  cali: 'Calisthenics',
};

export const DAY_BLURB: Record<Day, string> = {
  push: 'Chest, shoulders, triceps',
  pull: 'Back, biceps, rear delts',
  legs: 'Quads, hamstrings, glutes, calves',
};

export const EQUIPMENT_LABEL: Record<Equipment, string> = {
  barbell: 'Barbell',
  dumbbell: 'Dumbbell',
  ez_bar: 'EZ-bar',
  trap_bar: 'Trap bar',
  cable: 'Cable',
  machine: 'Machine',
  plate_machine: 'Plate-loaded',
  smith: 'Smith machine',
  bodyweight: 'Bodyweight',
  kettlebell: 'Kettlebell',
  band: 'Band',
  landmine: 'Landmine',
  plate: 'Plate',
};

export const GROUP_LABEL: Record<string, string> = {
  chest: 'Chest',
  shoulders: 'Shoulders',
  arms: 'Arms',
  back: 'Back',
  core: 'Core',
  legs: 'Legs',
};

/** Where the "How to do it" button sends you. Nothing is stored by the app. */
export const HOWTO_SEARCH_URL = 'https://www.youtube.com/results?search_query=';

// ---------- M4b: heat maps, balance, body weight ----------
/** Felt and Pain heat maps look at this many days (4 weeks). */
export const HEAT_WINDOW_DAYS = 28;
/** Felt heat: below this share of the sessions that trained a muscle is level 1, up to FELT_HIGH_PCT is level 2, above it is level 3. */
export const FELT_LOW_PCT = 25;
export const FELT_HIGH_PCT = 60;
/** Pain heat: this many marks in 4 weeks is level 3 (recurring). */
export const PAIN_RECURRING_MARKS = 3;
/** The Balance tab shows this many weeks. */
export const BALANCE_WEEKS = 8;
/** Logic 9: push sets come from these regions, pull sets from the others. */
export const PUSH_MUSCLES: readonly MuscleId[] = ['chest_upper', 'chest_lower', 'delt_front', 'triceps'];
export const PULL_MUSCLES: readonly MuscleId[] = ['lats', 'upper_back', 'delt_rear', 'biceps'];
/** The Body weight tab compares the 7-day average with the one this many days earlier. */
export const WEIGHT_COMPARE_DAYS = 7;
/** How many lifts the relative strength list shows. */
export const RELATIVE_STRENGTH_LIFTS = 4;
/** Measurements the Body weight tab keeps (cm), in the order shown. */
export const MEASUREMENTS = [
  { key: 'waistCm', label: 'Waist' },
  { key: 'chestCm', label: 'Chest' },
  { key: 'armCm', label: 'Arm' },
  { key: 'thighCm', label: 'Thigh' },
] as const;
export const MEASUREMENT_MIN_CM = 10;
export const MEASUREMENT_MAX_CM = 300;

// ---------- M5: loads, targets and suggestions (spec 5.4) ----------
/** A weight jump bigger than this share of the current weight first needs extra reps (ACSM 2 to 10%). */
export const MAX_JUMP_PCT = 0.1;
/** P4: the first set beat the top of the range by this many reps... */
export const TOO_LIGHT_EXTRA_REPS = 3;
/** ...so jump this many weight steps, but by at least TOO_LIGHT_MIN_PCT. */
export const TOO_LIGHT_STEPS = 2;
export const TOO_LIGHT_MIN_PCT = 0.05;
/** P1 with a jump bigger than MAX_JUMP_PCT: every set needs this many reps above the top of the range first. */
export const BIG_JUMP_EXTRA_REPS = 2;
/** P5: more than this many days since the exercise, restart at this share of the last working weight. */
export const BREAK_DAYS = 14;
export const RESTART_PCT = 0.9;
/** Reps in reserve to aim for when predicting a load from e1RM (logic 7): compound 2, isolation 1. */
export const TARGET_RIR_COMPOUND = 2;
export const TARGET_RIR_ISOLATION = 1;
/** Timed holds add this many seconds when you repeat them (logic 7). */
export const HOLD_STEP_SECONDS = 10;
/** Bars that are not the gym's main barbell. */
export const EZ_BAR_KG = 10;
export const TRAP_BAR_KG = 25;
/** Plate-based steps are this many smallest plates (a plate on each side). */
export const PLATES_PER_STEP = 2;

/** G1: stalled after this many flat or dropping sessions; the next fix after this many more. */
export const STALL_SESSIONS = 4;
export const STALL_NEXT_STEP_SESSIONS = 3;
/** G2: a deload is due after this many weeks, when this many exercises dropped in a week, or pain in this many sessions. */
export const DELOAD_WEEKS = 6;
export const DELOAD_DROPPING_EXERCISES = 3;
export const DELOAD_PAIN_SESSIONS = 2;
/** S2 and S3. */
export const PAIN_REPEAT_SESSIONS = 2;
export const PAIN_RECURRING_COUNT = 3;
export const PAIN_RECURRING_DAYS = 14;
export const PAIN_LOAD_CUT = 0.15;
/** F1: look at the last FELT_WINDOW edited felt maps; FELT_MIN_HITS of them decide. */
export const FELT_WINDOW = 3;
export const FELT_MIN_HITS = 2;
/** W-rules and B1 (implemented in M6). */
export const NEGLECT_DAYS = 10;
export const PULL_PUSH_MIN = 0.8;
export const REAR_FRONT_MIN = 0.33;
export const HAM_QUAD_MIN = 0.6;
export const BALANCE_HOLD_WEEKS = 2;
export const FREQUENCY_WEEKS = 3;
export const BW_RATE_WINDOW_WEEKS = 2;
/** Display rules. */
export const SNOOZE_DAYS = 14;
export const MAX_HOME = 3;
export const MAX_PER_EXERCISE = 1;
/** G2: an exercise counts as dropped when its latest e1RM is this much below the one before. */
export const DELOAD_DROP_PCT = 0.03;
/** S1 is hidden for this many days when you dismiss it; the others use SNOOZE_DAYS. */
export const S1_SNOOZE_DAYS = 1;
/** I1 shows a record for this many days. */
export const RECENT_PR_DAYS = 7;
/** Body weight rates need at least this many weigh-ins in each 7-day window (logic 11: any 3 or more a week is enough). */
export const MIN_WEIGHINS_PER_WEEK = 3;
/** W1 suggests this many extra sets at least and at most. */
export const W1_MIN_ADD = 2;
export const W1_MAX_ADD = 4;
/** W1 reports at most this many regions, the furthest below target first. */
export const W1_MAX_FINDINGS = 3;
/** W3: the day balance check looks at this many weeks, and fires when one day is done this many times as often as another. */
export const DAY_BALANCE_WEEKS = 4;
export const DAY_BALANCE_RATIO = 2;
/** Regions with a target minimum below this are not nagged about by W1, W2 and W4 (tibialis, hip flexors...). */
export const WEEKLY_MIN_TARGET = 4;

/** The Feed shows this many of the most recent weeks first; older weeks load on a tap, so a five-year history stays quick. */
export const FEED_WEEKS_SHOWN = 26;

/** History lists this many of the newest workouts first; older ones load on a tap, so years of history open quickly. */
export const HISTORY_PAGE = 100;

// ---------- M11: AI coach ----------
/** The app's own server function. The only network address the Coach ever talks to. */
export const COACH_ENDPOINT = '/.netlify/functions/coach';
/** Fewer workouts than this in the last 28 days: no request, a "log a few more" message instead. */
export const COACH_MIN_SESSIONS_28D = 3;
/** "Refresh" can ask again this many times a day after the first review. */
export const COACH_REFRESHES_PER_DAY = 1;
/** The app gives up on a review after this long. */
export const COACH_TIMEOUT_MS = 25_000;
/** Earlier reviews kept to read back. */
export const COACH_HISTORY_DAYS = 14;
/** What is sent: at most this many sets of the last workout, main lifts, pain marks and rule findings. */
export const COACH_MAX_SETS = 60;
export const COACH_MAX_LIFTS = 6;
export const COACH_LIFT_SESSIONS = 4;
export const COACH_MAX_PAIN = 14;
export const COACH_MAX_RULES = 10;
/** Pain marks and the session list look back this many days; main lifts are the ones done most in the last 56. */
export const COACH_RECENT_DAYS = 14;
export const COACH_LIFT_WINDOW_DAYS = 56;
