// Types follow docs/build-spec.md, Part 6 (data model). Add fields here first, then in the Dexie schema if indexed.

export type MuscleId =
  | 'chest_upper' | 'chest_lower' | 'delt_front' | 'delt_side' | 'delt_rear' | 'rotator_cuff'
  | 'biceps' | 'triceps' | 'forearms' | 'traps_upper' | 'upper_back' | 'lats' | 'lower_back'
  | 'abs' | 'obliques' | 'hip_flexors' | 'glutes' | 'abductors' | 'adductors' | 'quads'
  | 'hamstrings' | 'calves' | 'tibialis';

export type JointId = 'neck' | 'lower_spine' | 'shoulder' | 'elbow' | 'wrist' | 'hip' | 'knee' | 'ankle';

export type Equipment =
  | 'barbell' | 'dumbbell' | 'ez_bar' | 'trap_bar' | 'cable' | 'machine' | 'plate_machine'
  | 'smith' | 'bodyweight' | 'kettlebell' | 'band' | 'landmine' | 'plate';

export type LoadType = 'total' | 'per_hand' | 'bodyweight' | 'assisted' | 'band';
export type Measure = 'reps' | 'time_s' | 'distance_m';
export type Day = 'push' | 'pull' | 'legs';
export type ExerciseDay = Day | 'core';
/** 'cali' = a calisthenics session (calisthenics spec 2.3); what kind it was is in `Session.caliFocus`. */
export type SessionDay = Day | 'other' | 'cali';
export type IsoDate = string; // '2026-11-11'
export type IsoDateTime = string; // '2026-11-11T18:40:00+05:30'

export type ApparatusId = string; // see data/apparatus.ts

export interface Exercise {
  id: string;
  name: string;
  day: ExerciseDay;
  category: 'compound' | 'isolation';
  pattern: string;
  equipment: Equipment;
  /** Equipment pictures to show. First = the main machine or station, the rest = what goes on or in it. */
  apparatus: ApparatusId[];
  primary: MuscleId[];
  secondary: MuscleId[];
  repMin: number;
  repMax: number;
  incrementKg: number | null;
  loadType: LoadType;
  bwFactor: number | null;
  measure: Measure;
  unilateral: boolean;
  jointStress: JointId[];
  iconKey: string;
  cue: string;
  source: 'seed' | 'custom';
  hidden: boolean;
  repRangeOverride?: { min: number; max: number };
  updatedAt?: IsoDateTime;
  /** Where the exercise appears: gym, calisthenics or both. Absent = gym. */
  discipline?: Discipline;
  /** Calisthenics details (family, difficulty, kit needed, cues). On calisthenics and shared exercises. */
  cali?: CaliMeta;
}

export interface MuscleRegion {
  id: MuscleId;
  label: string;
  view: 'front' | 'back' | 'both';
  group: 'chest' | 'shoulders' | 'arms' | 'back' | 'core' | 'legs';
  targetMin: number;
  targetMax: number;
}

export interface SeedFile {
  seedVersion: number;
  generatedOn: string;
  muscleRegions: MuscleRegion[];
  joints: { id: JointId; sided: boolean }[];
  exercises: Exercise[];
}

export interface ExerciseNote {
  exerciseId: string;
  machineNote?: string; // seat height, pin position… (used in a later milestone)
  formNote?: string; // your own form cues: "elbows at 45°, feel it in the chest"
  stackStepKg?: number;
  updatedAt: IsoDateTime;
}

export type ThemeChoice = 'system' | 'light' | 'dark';

export interface Settings {
  theme: ThemeChoice;
  rirEnabled: boolean;
  keepAwake: boolean;
  lastBackupAt?: IsoDateTime;
  /** The Monday the weekly rules last ran for (M5b stores it; the weekly rules themselves arrive in M6). */
  lastWeeklyRunAt?: IsoDate;
  /** Workouts started up to and including this day are marked as deload (you accepted a G2 suggestion). */
  deloadUntil?: IsoDate;
  /** Rest timer length in seconds (60 to 300, default 120). The logger tells you when it is over. */
  restSeconds?: number;
  /** Your own weekly set targets per muscle, laid over the defaults. */
  targetOverrides?: Partial<Record<MuscleId, { min: number; max: number }>>;
  /** Count weekly sets by where you felt each exercise, for exercises with 3 or more edited felt maps (logic 8). */
  countVolumeByFelt?: boolean;
  /** When you hid the install card. It does not come back. */
  installDismissedAt?: IsoDateTime;
  /** Home asks for new progress photos when the last set is this many weeks old (2, 3 or 4; default 4). */
  photoIntervalWeeks?: number;
  /** Coach (M11): ask for a review once, automatically, after you finish a workout. Off by default; needs the Coach on. */
  coachAfterWorkout?: boolean;
  /** Gym, Calisthenics or Both (calisthenics spec 2.1). Unset on a fresh install until the welcome flow. */
  trainingMode?: TrainingMode;
  /** With Both: the side Home showed last. */
  homeMode?: 'gym' | 'cali';
  /** Calisthenics settings (calisthenics spec 17.3). Read through getSettings, which fills in missing fields. */
  cali?: CaliSettings;
}

export interface CaliSettings {
  showAdvanced: boolean;
  holdCount: 'up' | 'down';
  /** Count-in before a hold starts: 0, 3 or 5 seconds. */
  countInS: number;
  sounds: boolean;
  vibration: boolean;
  pairRest: 'half' | 'full';
  retest: 'block' | '6w' | 'off';
}

/** A finding from the rule engine, kept so it can be shown, dismissed and snoozed. Derived: never exported in a backup. */
export interface Suggestion {
  /** `${ruleId}:${targetId}`: one row per rule and target, replaced when the rule runs again. */
  id: string;
  ruleId: string;
  targetId: string;
  /** Set for exercise rules, so the Exercises list and the logger can find them. */
  exerciseId?: string;
  priority: number;
  message: string;
  why: { label: string; value: string; date?: IsoDate }[];
  explain?: string;
  fingerprint: string;
  createdAt: IsoDateTime;
  /** Hidden until this day (a dismissal). Cleared when the fingerprint changes. */
  dismissedUntil?: IsoDate;
  /** P and S3 rules: next session's plan. */
  target?: { weightKg: number | null; repsMin: number; repsMax: number; sets: number; reason: string; aim: number[] };
  link?: { type: 'exercise' | 'muscle' | 'session' | 'ladder' | 'test' | 'plan'; id: string };
  /** A button on the card: a deload week, the next block, or a plan with fewer days (`days`). */
  action?: 'deload' | 'start_block' | 'change_plan';
  days?: number;
  /** Pain on a movement (C5): the kinder exercise, which the logger can switch to for today. */
  swapTo?: string;
  /** Cards about the same thing (one sore spot): Home shows one of them, the `lead` one if there is one. */
  group?: string;
  lead?: boolean;
}

export interface Session {
  id: string;
  day: SessionDay;
  startedAt: IsoDateTime;
  endedAt: IsoDateTime | null;
  status: 'active' | 'finished';
  isDeload: boolean;
  notes?: string;
  // ---- calisthenics (calisthenics spec 18.2); none of these is indexed ----
  caliFocus?: CaliFocus;
  /** Absent = 'straight'. */
  format?: SessionFormat;
  planId?: string;
  /** The plan session this was: 'A', 'UB', … */
  planSessionKey?: string;
  blockNumber?: number;
  /** 1–4. */
  blockWeek?: number;
  /** How big a circuit, EMOM, AMRAP or Tabata is today. Absent on ordinary workouts. */
  formatPlan?: FormatPlan;
  /** Exercise ids ticked in the warm-up card. */
  warmupDone?: string[];
  cooldownDone?: string[];
  amrapRounds?: number;
  amrapExtraReps?: number;
}

export interface Entry {
  id: string;
  sessionId: string;
  exerciseId: string;
  order: number;
  date: IsoDate; // copy of the session date, for fast queries
  /** Set when this exercise replaced another one for today only ("Machine taken? Swap"). */
  swappedFromId?: string;
  /** When you tapped "Done · next exercise". Cleared if you log another set. Not indexed, so no migration. */
  doneAt?: IsoDateTime;
  // ---- calisthenics (calisthenics spec 18.2) ----
  /** The plan slot, for example 'A1'. */
  slotKey?: string;
  /** Pair letter, for example 'A'. */
  group?: string;
  /** What the plan asked for: sets before a deload or a break, rest, and whether the step is held (no moving up or down). Plan workouts only. */
  slot?: { sets: number; restS: number; hold?: boolean };
  ladderId?: string;
  testId?: string;
  /** What was asked for, frozen when the workout finishes (calisthenics spec 18.3). */
  prescription?: PrescriptionSnapshot;
  /** On the "finish with" part of a transition: the id of the main entry. */
  transitionOf?: string;
}

export interface SetRow {
  id: string;
  entryId: string;
  order: number;
  type: 'warmup' | 'working' | 'drop' | 'failure';
  typeSource: 'auto' | 'manual';
  weightKg: number | null;
  reps: number | null;
  seconds?: number;
  metres?: number;
  side?: 'l' | 'r';
  rir?: number;
  note?: string;
  completedAt: IsoDateTime;
  // ---- calisthenics (calisthenics logic 6.1) ----
  /** "Form broke down". Absent = clean. */
  formBroke?: boolean;
  /** Band id from the kit, for band-assisted sets. */
  band?: string;
  /** A greasing-the-groove practice set. */
  gtg?: boolean;
}

export type FeltLevel = 1 | 2;
/** Felt marks for one exercise today. No side: left and right change together. */
export type FeltMap = Partial<Record<MuscleId, FeltLevel>>;

/** "default" = you tapped Looks right; "edited" = you changed something. Only edited marks count as evidence (logic.md 8). */
export interface FeltMark {
  entryId: string;
  muscleId: MuscleId;
  level: FeltLevel;
  source: 'default' | 'edited';
}

export type PainSide = 'l' | 'r' | 'both';
export type PainType = 'strain' | 'joint' | 'tingling';

export interface PainMark {
  id: string;
  sessionId: string;
  /** Null when the mark was made outside an exercise, or its exercise was removed from the workout. */
  entryId: string | null;
  kind: 'muscle' | 'joint';
  locationId: MuscleId | JointId;
  /** Null for neck and lower_spine. */
  side: PainSide | null;
  severity: 1 | 2 | 3;
  type?: PainType;
  setOrder?: number;
  note?: string;
  createdAt: IsoDateTime;
}

export type PrFlag = 'weight' | 'reps' | 'e1rm' | 'volume';

/**
 * Numbers worked out once per exercise per finished workout, so charts and PR badges stay fast.
 * Rebuildable from the raw log (never exported). Spec: docs/build-spec.md 6.1 and 6.3.
 */
export interface EntryStat {
  entryId: string;
  exerciseId: string;
  date: IsoDate;
  /** Counted sets (working and failure; drop sets only if DROP_COUNTS_AS_SET). A left/right pair counts once. */
  workingSets: number;
  /** Every set you logged, warm-ups included; a left/right pair is one. Lets History and Home total a workout without reading its sets (stats version 2). */
  totalSets?: number;
  /** Heaviest effective load among working and failure sets. Never from a drop set. */
  topLoadKg: number | null;
  /** Best estimated 1RM among working and failure sets. Null for time, distance and band exercises. */
  bestE1rm: number | null;
  volumeKg: number;
  /** Best reps (or seconds, or metres) among working and failure sets. */
  bestReps: number | null;
  repsBySet: number[];
  /** Best reps at each load, keyed by the load in kg. Needed for the "most reps at this load" record. Our addition to the spec. */
  bestRepsByLoad: Record<string, number>;
  prFlags: PrFlag[];
  /**
   * Sets as they count for muscle volume, when that differs from workingSets: GTG sets 0, sets in a circuit, EMOM or AMRAP 0.5,
   * mobility 0 (calisthenics logic 7.1). Absent = the same as workingSets, which is every gym workout.
   */
  volumeSets?: number;
  /** Calisthenics numbers and record flags, on exercises with calisthenics details (calisthenics logic 8). Stats version 3. */
  cali?: CaliStat;
}

/** Calisthenics record kinds (calisthenics logic 8). The new-step record is `CaliStat.newStep`. */
export type CaliRecordFlag = 'reps' | 'hold' | 'added';
export interface CaliStat {
  /** Most clean reps in one working set, keyed by added kg and band ("0|", "10|", "0|red"). */
  repsBest: Record<string, number>;
  /** Longest clean hold, seconds. */
  holdBestS: number | null;
  /** Heaviest added weight for at least the bottom of the step's range in clean reps. */
  addedTop: { kg: number; reps: number } | null;
  flags: CaliRecordFlag[];
  /** The reps of the "Most reps" record, when there is one. */
  repsRecord?: number;
  /** This workout completed a ladder step's standard for the first time (the step's exercise id). */
  newStep?: { ladderId: string; stepExerciseId: string };
}

/** One row per day. Weight is saved after a workout (M1.5b); the measurements arrive in M4. */
export interface BodyLog {
  id: string;
  date: IsoDate;
  weightKg?: number;
  waistCm?: number;
  chestCm?: number;
  armCm?: number;
  thighCm?: number;
  bodyFatPct?: number;
}

/** A progress photo (spec 7.5). Kept only on this phone, in its own table, and never part of the JSON backup. */
export interface ProgressPhoto {
  id: string;
  date: IsoDate;
  pose: 'front' | 'side' | 'back';
  /** A JPEG, long edge at most 1280 px. */
  blob: Blob;
  bodyweightKg?: number;
  note?: string;
}

export interface KV {
  key: string;
  value: unknown;
}

// ---------------------------------------------------------------------------------------------------------------
// Calisthenics (docs/calisthenics/SPEC.md 18). Ladders, tests, goals and templates are seed data, read at runtime
// (src/data/caliSeed.ts); only plans and your own choices (kit, overrides) are stored.

export type TrainingMode = 'gym' | 'cali' | 'both';
export type Discipline = 'gym' | 'cali' | 'both';
export type CaliFocus =
  | 'full' | 'upper' | 'lower' | 'push' | 'pull' | 'legs' | 'core' | 'skill'
  | 'conditioning' | 'test' | 'gtg' | 'custom';
export type CaliFamily =
  | 'push_horizontal' | 'push_vertical' | 'dip'
  | 'pull_vertical' | 'pull_horizontal' | 'muscle_up'
  | 'squat' | 'hinge' | 'hamstring' | 'calf'
  | 'core_anti_extension' | 'core_flexion' | 'core_lateral' | 'core_compression'
  | 'skill_handstand' | 'skill_planche' | 'skill_front_lever' | 'skill_back_lever' | 'skill_flag'
  | 'conditioning' | 'mobility';
export type CaliArea = 'push' | 'pull' | 'legs' | 'core' | 'skill';
export type KitItemId =
  | 'floor' | 'wall' | 'raised_surface' | 'pullup_bar' | 'dip_bars' | 'low_bar' | 'rings'
  | 'parallettes' | 'bands' | 'added_weight' | 'ab_wheel' | 'foot_anchor' | 'slider' | 'vertical_pole';
export type SessionFormat = 'straight' | 'pairs' | 'circuit' | 'emom' | 'amrap' | 'tabata';
/** The size of a timed workout: a circuit's rounds and the rest between them, or an EMOM's or AMRAP's minutes. Tabata has none. */
export interface FormatPlan {
  rounds?: number;
  minutes?: number;
  restBetweenRoundsS?: number;
}
export type TrainingLevel = 'beginner' | 'intermediate' | 'advanced';

export interface KitState {
  /** 'floor' is always treated as present. */
  items: KitItemId[];
  /** Ordered from most help to least help. */
  bands: { id: string; label: string }[];
  addedWeightsKg: number[];
}

export interface TestResult {
  testId: string;
  date: IsoDate;
  sessionId: string;
  /** Reps or seconds; for highest_step tests, the reps done on the reached step. */
  value: number;
  /** highest_step tests only. */
  stepExerciseId?: string;
}

export interface CaliMeta {
  family: CaliFamily;
  /** 1 (easiest) to 10 (elite): sorting, swap distance and the advanced filter only. */
  difficulty: number;
  /** All-of groups, each an any-of list. */
  needs: KitItemId[][];
  wristLoad: 'low' | 'medium' | 'high';
  addLoadOk: boolean;
  gtgOk: boolean;
  skill: boolean;
  tempo?: string;
  coaching: string[];
  mistakes: string[];
}

export type StepStage = 'foundation' | 'beginner' | 'intermediate' | 'advanced' | 'elite';
export interface LadderStep {
  exerciseId: string;
  stage: StepStage;
  range: { min: number; max: number; unit: 'reps' | 's' };
  standard: { sets: number; value: number; sessions: number; perSide?: boolean };
  alts?: string[];
  note?: string;
}
export interface Prerequisite {
  label: string;
  fromStep?: string;
  anyOf: ({ test: string; min: number } | { step: string })[];
}
export type PlacementRule =
  | { test: string; min: number; step: string }
  | { test: string; max: number; step: string }
  | { test: string; step: '@result' }
  | { test: string; stepAtLeast: string; step: string }
  | { test: string; step: string };
export interface Ladder {
  id: string;
  name: string;
  area: CaliArea;
  family: CaliFamily;
  kind: 'strength' | 'skill';
  goal: string;
  advanced: boolean;
  afterTop: 'add_load' | 'more_reps' | 'more_time' | 'none';
  prerequisites: Prerequisite[];
  placement: PlacementRule[];
  note?: string;
  steps: LadderStep[];
}
export interface LevelTest {
  id: string;
  name: string;
  area: CaliArea;
  exerciseId: string | null;
  kind: 'max_reps' | 'max_hold' | 'highest_step';
  unit: 'reps' | 's' | 'step';
  needs: KitItemId[][];
  optional: boolean;
  showIf?: string;
  protocol: string[];
  levels?: number[];
  ladderId?: string;
  stepLevels?: Record<string, number>;
}
export interface Goal {
  id: string;
  label: string;
  blurb: string;
  skillLadder: string | null;
  emphasis: string[];
  gtgExercise?: string;
  rangeBias: 'low' | 'mid' | 'high';
  templates: Record<'2' | '3' | '4' | '5' | '6', string>;
}
/** One place in a plan session (calisthenics logic 10.2). */
export interface TemplateSlot {
  key: string;
  role: 'skill' | 'strength' | 'accessory' | 'core' | 'conditioning' | 'mobility';
  /** First usable ladder wins. */
  choose?: string[];
  exercise?: string;
  goalSkill?: boolean;
  /** A step relative to the working step of a ladder ('@goalSkill' = the goal's skill ladder). */
  support?: { ladder: string; offset: number };
  fallback?: string[];
  sets: Record<TrainingLevel, number>;
  pair?: string;
  restS: number;
  optional?: boolean;
  note?: string;
}
export interface TemplateSession {
  key: string;
  name: string;
  focus: CaliFocus;
  slots: TemplateSlot[];
  format?: { type: SessionFormat; rounds?: Record<TrainingLevel, number>; minutes?: Record<TrainingLevel, number>; restBetweenRoundsS?: number };
}
export interface PlanTemplate {
  id: string;
  name: string;
  blurb: string;
  days: number[];
  levels: TrainingLevel[];
  rotation: string[];
  sessions: TemplateSession[];
  extends?: string;
  addon?: boolean;
  forMode?: 'both';
  requiresNo?: KitItemId[];
}
export interface WarmupItem {
  exerciseId: string;
  amount: number;
  unit: 'reps' | 's';
  perSide?: boolean;
  ifKit?: KitItemId;
}
export interface WarmupBlock {
  id: string;
  name: string;
  /** Always included. */
  always?: boolean;
  /** When to include it: 'anyWristLoad:medium', 'anyFamily:dip,push_vertical,…' or 'anyArea:legs'. */
  when?: string;
  items: WarmupItem[];
}
export interface KitItem {
  id: KitItemId;
  label: string;
  hint: string;
  /** The equipment drawing to show. */
  apparatus: string;
  always: boolean;
  defaultOn?: boolean;
}
export interface CaliSeed {
  caliSeedVersion: number;
  generatedOn: string;
  newPatterns: string[];
  newApparatus: { id: string; name: string; where: string; setup: string }[];
  kit: KitItem[];
  levelNames: string[];
  exercises: Exercise[];
  overlays: { id: string; discipline: Discipline; cali: CaliMeta }[];
  ladders: Ladder[];
  tests: LevelTest[];
  goals: Goal[];
  templates: PlanTemplate[];
  warmups: WarmupBlock[];
  cooldown: WarmupItem[];
  glossary: { term: string; plain: string }[];
}

/** What a plan or free session asked for one exercise, kept on the entry so History shows it (calisthenics spec 18.3). */
export interface PrescriptionSnapshot {
  ruleId: string;
  /** The exercise the target is for. Differs from the entry's own when the rule moves you up or steps you down (C1, C4). Missing on entries saved before C2a. */
  exerciseId?: string;
  sets: number;
  unit: 'reps' | 's';
  range: { min: number; max: number };
  targets: number[];
  addedKg?: number;
  band?: string;
  tempo?: string;
  restS: number;
  why: string[];
}

/** A person's programme (calisthenics spec 18.4). Stored in the `plans` table; only one is active at a time. */
export interface Plan {
  id: string;
  name: string;
  goalId: string;
  templateId: string;
  daysPerWeek: number;
  minutes: number;
  /** Your training level when the plan was made or last updated (it decides the sets). Missing = beginner. */
  level?: TrainingLevel;
  /** 1 = Monday … 7 = Sunday. */
  preferredDays: number[];
  status: 'active' | 'archived';
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
  /** Starts at 1. */
  blockNumber: number;
  /** A Monday. */
  blockStartedOn: IsoDate;
  customSessions?: TemplateSession[];
  customRotation?: string[];
  /** Adds the skill_addon rotation. */
  skillPractice: boolean;
  archivedAt?: IsoDateTime;
}

/** kv `cali.stepOverrides`: "Set my step", per ladder. */
export type StepOverrides = Record<string, { exerciseId: string; setAt: IsoDateTime }>;
/** kv `cali.prereqOverrides`: per ladder, when you chose to unlock it anyway. */
export type PrereqOverrides = Record<string, IsoDateTime>;
/** kv `cali.ladderEdits`: your own steps inserted into a ladder, and steps you hid. */
export type LadderEdits = Record<
  string,
  { insert: { exerciseId: string; afterStep: string; range: LadderStep['range']; standard: LadderStep['standard'] }[]; hide: string[] }
>;
/** kv `cali.gtg`. */
export type GtgSetup = { exerciseId: string; setSize: number; dailySets: number; on: boolean } | null;
