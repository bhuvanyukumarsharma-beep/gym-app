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

export interface KV {
  key: string;
  value: unknown;
}
