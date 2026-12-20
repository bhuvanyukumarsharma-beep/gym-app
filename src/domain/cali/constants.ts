// Every calisthenics threshold (docs/calisthenics/LOGIC.md 13), re-exported from domain/constants.ts.
// The existing PAIN_AVOID_DAYS (14) and SWAP_RESULTS (3) are shared with the gym side and stay in constants.ts.

/** A step becomes the working step once it has this many working sets in the window below (logic 4.1). */
export const CALI_MIN_SETS_FOR_STEP = 2;
export const CALI_CURRENT_STEP_WINDOW_DAYS = 28;
/** Graduation looks at the last this-many sessions of a step (logic 4.2)... */
export const CALI_GRAD_WINDOW_SESSIONS = 3;
/** ...and needs this many to qualify, unless the seed step says otherwise. */
export const CALI_GRAD_SESSIONS_DEFAULT = 2;
/** A transition (old step finishing a new one) lasts at most this many sessions (logic 5.3 R3). */
export const CALI_TRANSITION_MAX_SESSIONS = 4;
/** Below the range this many sessions running: step down (logic 5.3 R5). */
export const CALI_BELOW_RANGE_SESSIONS = 2;
/** Form broke on at least this share of sets: hold the target (logic 5.3 R6). */
export const CALI_FORM_BROKE_SHARE = 0.5;
/** Progress steps (logic 5.4.1): one rep, or for holds 10 % of the time, between 2 and 5 seconds. */
export const CALI_REP_STEP = 1;
export const CALI_HOLD_STEP_S = 2;
export const CALI_HOLD_STEP_PCT = 0.1;
export const CALI_HOLD_STEP_MAX_S = 5;
/** Past the top step (logic 5.4.2): the range grows by these factors. */
export const CALI_AFTER_TOP_REPS_FACTOR = 1.5;
export const CALI_AFTER_TOP_HOLD_FACTOR = 2;
/** First added load: this share of body weight, rounded to what you have (logic 5.5). */
export const CALI_ADDED_LOAD_START_PCT = 0.05;
/** Sets for an exercise in a free workout (logic 5.7). */
export const CALI_FREE_SETS = 3;
/** Deload week: sets × this, rounded (logic 5.2). */
export const CALI_DELOAD_SET_FACTOR = 0.6;
/** Hold timer count-in, seconds (logic 6.3). */
export const CALI_HOLD_COUNTDOWN_S = 3;
/** How sets count for muscle volume (logic 7.1). */
export const CALI_GTG_SET_WEIGHT = 0;
export const CALI_CONDITIONING_SET_WEIGHT = 0.5;
export const CALI_MOBILITY_SET_WEIGHT = 0;
/** Rest between level test sets, seconds (logic 9.3). */
export const CALI_TEST_REST_S = 180;
/** A retest is due this many days after the last test (logic 9.7). */
export const CALI_RETEST_DAYS = 28;
/** With the retest setting '6w': a retest is due this many days after the last test (spec 13, settings). */
export const CALI_RETEST_6W_DAYS = 42;
/** The level test's highest-step standard (seed protocol): 5 clean reps each leg, 20 for two-leg squats, 10 s holds. */
export const CALI_TEST_STEP_REPS_ONE_SIDE = 5;
export const CALI_TEST_STEP_REPS_BOTH = 20;
export const CALI_TEST_STEP_HOLD_S = 10;
/** The rows test joins when you do fewer than this many pull-ups (logic 9.2). */
export const CALI_ROW_TEST_BELOW_PULL_UPS = 5;
/** Rows and hangs alone can't lift the pull level above this (logic 9.6). */
export const CALI_PULL_LEVEL_CAP_WITHOUT_PULL_UPS = 2;
/** Training level from the mean area level (logic 9.6): below 2.5 beginner, below 4 intermediate, else advanced. */
export const CALI_TRAINING_LEVEL_INTERMEDIATE = 2.5;
export const CALI_TRAINING_LEVEL_ADVANCED = 4;
/** Session estimates (logic 10.4). */
export const CALI_SECONDS_PER_REP = 3;
export const CALI_SETUP_S_PER_SLOT = 30;
export const CALI_WARMUP_MIN = 6;
export const CALI_SESSION_MINUTES = [20, 30, 45, 60, 75] as const;
/** Blocks (logic 10.6): four weeks, the fourth a deload with a retest. */
export const CALI_BLOCK_WEEKS = 4;
export const CALI_DELOAD_WEEK = 4;
/** Coming back (logic 10.7). */
export const CALI_WELCOME_BACK_DAYS = 10;
export const CALI_LONG_BREAK_DAYS = 28;
/** Greasing the groove (logic 10.9). */
export const CALI_GTG_FRACTION = 0.5;
export const CALI_GTG_DEFAULT_SETS = 5;
export const CALI_GTG_MIN_GAP_MIN = 60;
/** Sets a day you can choose (logic 10.9). */
export const CALI_GTG_MIN_SETS = 3;
export const CALI_GTG_MAX_SETS = 10;
/** Rules (logic 11). */
export const CALI_STALL_SESSIONS = 4;
export const CALI_STALL_MIN_DAYS = 14;
export const CALI_SKILL_MIN_PER_WEEK = 2;
export const CALI_SKILL_WEEKS = 2;
export const CALI_VOLUME_JUMP_PCT = 0.3;
export const CALI_VOLUME_JUMP_MIN_SETS = 20;
/** The volume warning compares with this many full weeks, and stays quiet until you have them (decision C7). */
export const CALI_VOLUME_HISTORY_WEEKS = 4;
export const CALI_MISSED_PLAN_SESSIONS = 2;

/** With a strength goal (rangeBias 'low'), targets stop at this share of the way up the range: move up a step instead (logic 5.4.1). */
export const CALI_RANGE_BIAS_LOW_SHARE = 0.6;
/** Past the top step, holds grow by this many seconds a session (logic 5.4.2). */
export const CALI_AFTER_TOP_HOLD_STEP_S = 5;
/** Added load starts at a strength rep count, at least this many reps (logic 5.5: the bottom of 5–8). */
export const CALI_ADDED_LOAD_START_REPS = 5;
/** Form broke down: slow the lowering (logic 5.3 R6). */
export const CALI_FORM_TEMPO = 'slow down: 3 s down';
/** Rest by role when there is no plan slot (logic 5.2): skills 120 s, strength 120 s (straight sets), accessory and core 60 s. */
export const CALI_REST_BY_ROLE = { skill: 120, strength: 120, accessory: 60, core: 60 } as const;
/** The calisthenics Home ladders strip: at most this many chips (spec 4.4). */
export const CALI_LADDER_STRIP_MAX = 4;

/** Difficulty from which an exercise counts as advanced and is hidden unless "Show advanced skills" is on (logic 3.3). */
export const CALI_ADVANCED_DIFFICULTY = 7;

/** LOGIC 12.1, word for word: shown once on first use of calisthenics and in Calisthenics settings. Never reword it. */
export const CALI_SAFETY_TEXT =
  'This app suggests exercises and targets from the numbers you log. It is not medical advice. If you have a heart, lung or joint condition, are pregnant, are recovering from an injury or surgery, or feel chest pain, dizziness or faintness when active, check with a doctor before starting. Stop any exercise that causes sharp pain, tingling or numbness.';

/** Difficulty given to your own calisthenics exercise: Moderate, so it shows even with advanced skills hidden. */
export const CUSTOM_CALI_DIFFICULTY = 5;

/** Plans (logic 10.3, 10.4): the most sets a goal may push a slot to, the fewest trimming leaves, and the time to spare before sets are added. */
export const CALI_MAX_SLOT_SETS = 5;
export const CALI_TRIM_MIN_SETS = 2;
export const CALI_TOP_UP_SPARE_MIN = 10;
/** Skill slots rest at least this long (logic 10.3). */
export const CALI_SKILL_REST_MIN_S = 120;
/** First session back: one set fewer, but not under this (logic 10.7). */
export const CALI_WELCOME_BACK_MIN_SETS = 2;
/** Plan wizard defaults (spec 3.2) and the days you can choose. */
export const CALI_PLAN_DAYS = [2, 3, 4, 5, 6] as const;
export const CALI_DEFAULT_DAYS = 3;
export const CALI_DEFAULT_MINUTES = 45;
/** A block made or started up to this weekday (3 = Wednesday) begins this Monday, later in the week next Monday (decision C4a). */
export const CALI_BLOCK_THIS_WEEK_UNTIL = 3;
/** Without any of these the no-bar plan is used (logic 10.1). */
export const CALI_PULL_KIT = ['pullup_bar', 'rings', 'low_bar'] as const;
/** The six-day plan puts these goal skills on Push and the others on Pull (decision C4a, from the seed slot notes). */
export const CALI_PUSH_SKILL_LADDERS: readonly string[] = ['handstand_ladder', 'planche_ladder', 'l_sit_ladder'];
/** The guided warm-up (spec 7.2): seconds to get into a hold, and to change sides. */
export const CALI_WARMUP_LEAD_S = 5;
/** Interval timer (logic 10.10): time to get ready before the first phase, and the last seconds that beep. */
export const CALI_TIMER_LEAD_S = 10;
export const CALI_TIMER_COUNT_S = 3;
/** Tabata (logic 10.10): 20 s on, 10 s off, 8 times, with a minute between exercises. */
export const CALI_TABATA_WORK_S = 20;
export const CALI_TABATA_REST_S = 10;
export const CALI_TABATA_INTERVALS = 8;
export const CALI_TABATA_BETWEEN_S = 60;
/** An EMOM set takes at most this long, so every minute has rest in it. */
export const CALI_EMOM_MAX_WORK_S = 40;
/** EMOM and Tabata sets: this share of your best recent set (the plan's note: "About half your best set."). */
export const CALI_EMOM_SHARE = 0.5;
/** AMRAP reps a round, from the plan's notes: pulls 5 (3 when half your best is under 5), pushes and core 10, legs 15. */
export const CALI_AMRAP_REPS = { pull: 5, pullHard: 3, push: 10, core: 10, legs: 15 } as const;
/** A free timed workout starts from these (spec 5). */
export const CALI_FORMAT_ROUNDS = 3;
export const CALI_FORMAT_MINUTES = 10;
export const CALI_ROUND_REST_S = 90;
export const CALI_CIRCUIT_REST_S = 15;
export const CALI_FORMAT_MAX_ROUNDS = 10;
export const CALI_FORMAT_MAX_MINUTES = 30;
/** Trimming never cuts an EMOM or AMRAP under this many minutes. */
export const CALI_FORMAT_MIN_MINUTES = 4;
/** The easy first set (logic 10.8): this share of the target. */
export const CALI_RAMP_SHARE = 0.5;
/** The plan editor: the most sets for one exercise, and rest in these steps (spec 14.4). */
export const CALI_EDIT_MAX_SETS = 10;
export const CALI_EDIT_REST_STEP_S = 15;
export const CALI_EDIT_REST_MAX_S = 300;
/** Pair letters you can choose (spec 14.4). */
export const CALI_PAIR_LETTERS = ['A', 'B', 'C', 'D', 'E'] as const;
/** Progress (spec 16): an exercise's trend follows its added weight once at least this many of its last workouts used some. */
export const CALI_ADDED_TREND_SESSIONS = 3;
export const CALI_ADDED_TREND_MIN = 2;
/** Points on the small line of an exercise row or a ladder card. */
export const CALI_SPARK_POINTS = 8;
