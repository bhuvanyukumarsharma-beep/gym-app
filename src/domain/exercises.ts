// Your own exercises (docs/build-spec.md 1.3): id, defaults, validation. Pure; the repo stores the result.
import type { ApparatusId, Discipline, Equipment, Exercise, ExerciseDay, IsoDateTime, JointId, LoadType, Measure, MuscleId } from '@/types';
import { buildCaliMeta, caliFormFrom, familyDay, isCaliForm, type CaliForm } from './cali/custom';

/**
 * Does the exercise belong on the gym side (gym or both)? Calisthenics-only exercises stay out of the gym picker, swap and
 * suggestions (calisthenics spec 2.2). Exercises without `discipline` are gym exercises.
 */
export const isGymExercise = (e: Pick<Exercise, 'discipline'>): boolean => (e.discipline ?? 'gym') !== 'cali';

/** What the "Add exercise" screen edits. `day` and `equipment` are empty until you choose them. */
export interface ExerciseForm {
  name: string;
  day?: ExerciseDay;
  equipment?: Equipment;
  category: Exercise['category'];
  measure: Measure;
  unilateral: boolean;
  /** First = the main machine or station, the rest are extras (bench, barbell...). */
  apparatus: ApparatusId[];
  primary: MuscleId[];
  secondary: MuscleId[];
  repMin: number;
  repMax: number;
  incrementKg: number | null;
  jointStress: JointId[];
  cue: string;
  /** How it moves: one of the movement patterns, or "other" (a generic figure). */
  pattern?: string;
  /** Set only for an exercise made from calisthenics mode (spec 6.5). Gym forms leave both out. */
  discipline?: Discipline;
  caliForm?: CaliForm;
}

export type FormErrors = Partial<Record<'name' | 'day' | 'equipment' | 'apparatus' | 'primary' | 'secondary' | 'reps' | 'family', string>>;

/** The picture to start with for each kind of equipment. A plain "machine" has none: you pick the machine. */
const DEFAULT_APPARATUS: Record<Equipment, ApparatusId | null> = {
  barbell: 'barbell', dumbbell: 'dumbbells', ez_bar: 'ez_bar', trap_bar: 'trap_bar', cable: 'cable_station',
  machine: null, plate_machine: 'plate_loaded_machine', smith: 'smith', bodyweight: 'floor_mat',
  kettlebell: 'kettlebell', band: 'band', landmine: 'landmine', plate: 'plates',
};

/** Smallest sensible jump in kg (spec 1.3). Null = no weight to add. */
const DEFAULT_STEP: Record<Equipment, number | null> = {
  barbell: 2.5, ez_bar: 2.5, trap_bar: 2.5, dumbbell: 2, cable: 2.5, machine: 5, plate_machine: 5,
  smith: 2.5, bodyweight: null, kettlebell: 4, band: null, landmine: 2.5, plate: 2.5,
};

const REP_RANGE = { compound: [8, 12], isolation: [10, 15] } as const;

export function defaultsForEquipment(equipment: Equipment, category: Exercise['category'] = 'isolation') {
  const [repMin, repMax] = REP_RANGE[category];
  return { apparatus: DEFAULT_APPARATUS[equipment], incrementKg: DEFAULT_STEP[equipment], repMin, repMax };
}

const loadTypeFor = (e: Equipment): LoadType => (e === 'dumbbell' ? 'per_hand' : e === 'bodyweight' ? 'bodyweight' : e === 'band' ? 'band' : 'total');

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

/** `custom_` + the name in snake_case + 4 random characters. It never changes, even if you rename the exercise. */
export function customExerciseId(name: string, rand: () => number = Math.random): string {
  const snake = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const tail = Array.from({ length: 4 }, () => ALPHABET[Math.min(ALPHABET.length - 1, Math.floor(rand() * ALPHABET.length))]).join('');
  return `custom_${snake || 'exercise'}_${tail}`;
}

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

/** Messages say exactly what is missing. Empty object = good to save. `existingNames` excludes the exercise being edited. */
export function validateCustomExercise(f: ExerciseForm, existingNames: readonly string[]): FormErrors {
  const errors: FormErrors = {};
  const name = f.name.trim();
  if (!name) errors.name = 'Give the exercise a name.';
  else {
    const clash = existingNames.find((n) => norm(n) === norm(name));
    if (clash) errors.name = `You already have an exercise called "${clash}".`;
  }
  const cali = isCaliForm(f);
  if (cali && !f.caliForm?.family) errors.family = 'Choose a family.';
  if (!cali && !f.day) errors.day = 'Choose a day.';
  if (!f.equipment) errors.equipment = 'Choose the equipment.';
  else if (f.equipment === 'machine' && f.apparatus.length === 0) errors.apparatus = 'Choose the machine you use.';
  if (f.primary.length === 0) errors.primary = 'Choose at least one main muscle.';
  else if (f.secondary.some((m) => f.primary.includes(m))) errors.secondary = 'A muscle cannot be both main and secondary.';
  if (!(f.repMin >= 1 && f.repMax >= f.repMin)) errors.reps = 'The lowest reps must be at least 1 and not more than the highest.';
  return errors;
}

/**
 * The full exercise row. Call only after validateCustomExercise returned no errors. `prev` is the stored row when editing,
 * so calisthenics fields the form does not edit are kept.
 */
export function buildCustomExercise(f: ExerciseForm, id: string, now: IsoDateTime, prev?: Exercise): Exercise {
  const equipment = f.equipment as Equipment;
  const fallback = DEFAULT_APPARATUS[equipment];
  const cali = isCaliForm(f) && f.caliForm?.family ? f.caliForm : null;
  return {
    id,
    name: f.name.trim().replace(/\s+/g, ' '),
    day: cali ? familyDay(cali.family!) : (f.day as ExerciseDay),
    category: f.category,
    pattern: f.pattern && f.pattern !== '' ? f.pattern : 'other',
    equipment,
    apparatus: f.apparatus.length > 0 ? f.apparatus : fallback ? [fallback] : [],
    primary: f.primary,
    secondary: f.secondary,
    repMin: f.repMin,
    repMax: f.repMax,
    incrementKg: f.incrementKg,
    loadType: loadTypeFor(equipment),
    bwFactor: null,
    measure: f.measure,
    unilateral: f.unilateral,
    jointStress: f.jointStress,
    iconKey: `${equipment}.${f.pattern && f.pattern !== '' ? f.pattern : 'other'}`,
    cue: f.cue.trim(),
    source: 'custom',
    hidden: false,
    updatedAt: now,
    ...(cali ? { discipline: f.discipline, cali: buildCaliMeta(cali, prev?.cali) } : {}),
  };
}

/** The form you get when editing an existing exercise. */
export function formFromExercise(e: Exercise): ExerciseForm {
  return {
    name: e.name, day: e.day, equipment: e.equipment, category: e.category, measure: e.measure, unilateral: e.unilateral,
    apparatus: [...e.apparatus], primary: [...e.primary], secondary: [...e.secondary], repMin: e.repMin, repMax: e.repMax,
    incrementKg: e.incrementKg, jointStress: [...e.jointStress], cue: e.cue, pattern: e.pattern,
    ...caliFormFrom(e.discipline, e.cali),
  };
}
