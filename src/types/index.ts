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
export type SessionDay = Day | 'other';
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
  link?: { type: 'exercise' | 'muscle' | 'session'; id: string };
  /** A button on the card, for example starting a deload week. */
  action?: 'deload';
}

export interface Session {
  id: string;
  day: SessionDay;
  startedAt: IsoDateTime;
  endedAt: IsoDateTime | null;
  status: 'active' | 'finished';
  isDeload: boolean;
  notes?: string;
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
