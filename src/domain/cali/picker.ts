// The calisthenics picker (calisthenics spec 6): which exercises show for a focus, grouped by family, easiest first.
import { isAvailable, missingKit } from './kit';
import { CALI_ADVANCED_DIFFICULTY } from './constants';
import type { CaliFamily, CaliFocus, Exercise, KitItemId, KitState } from '@/types';

/** The six focus discs on the calisthenics Home, in order. */
export const HOME_FOCUSES = ['full', 'push', 'pull', 'legs', 'core', 'skill'] as const satisfies readonly CaliFocus[];
export type HomeFocus = (typeof HOME_FOCUSES)[number];

export const FAMILY_ORDER: readonly CaliFamily[] = [
  'push_horizontal', 'push_vertical', 'dip',
  'pull_vertical', 'pull_horizontal', 'muscle_up',
  'squat', 'hinge', 'hamstring', 'calf',
  'core_anti_extension', 'core_flexion', 'core_lateral', 'core_compression',
  'skill_handstand', 'skill_planche', 'skill_front_lever', 'skill_back_lever', 'skill_flag',
  'conditioning', 'mobility',
];

/** Plain names for the family groups. */
export const FAMILY_LABEL: Readonly<Record<CaliFamily, string>> = {
  push_horizontal: 'Push-ups',
  push_vertical: 'Handstand push-ups',
  dip: 'Dips',
  pull_vertical: 'Pull-ups',
  pull_horizontal: 'Rows',
  muscle_up: 'Muscle-ups',
  squat: 'Squats',
  hinge: 'Hip hinges',
  hamstring: 'Hamstrings',
  calf: 'Calves',
  core_anti_extension: 'Core: hold straight',
  core_flexion: 'Core: curl up',
  core_lateral: 'Core: sides',
  core_compression: 'L-sits',
  skill_handstand: 'Handstand',
  skill_planche: 'Planche',
  skill_front_lever: 'Front lever',
  skill_back_lever: 'Back lever',
  skill_flag: 'Human flag',
  conditioning: 'Conditioning',
  mobility: 'Mobility',
};

const ALL = new Set(FAMILY_ORDER);
/** Which families a focus shows (brief C1). Full shows everything. */
export const FOCUS_FAMILIES: Readonly<Record<HomeFocus, ReadonlySet<CaliFamily>>> = {
  full: ALL,
  push: new Set(['push_horizontal', 'push_vertical', 'dip', 'skill_planche', 'skill_handstand']),
  pull: new Set(['pull_vertical', 'pull_horizontal', 'muscle_up', 'skill_front_lever', 'skill_back_lever']),
  legs: new Set(['squat', 'hinge', 'hamstring', 'calf']),
  core: new Set(['core_anti_extension', 'core_flexion', 'core_lateral', 'core_compression']),
  skill: new Set(['skill_handstand', 'skill_planche', 'skill_front_lever', 'skill_back_lever', 'skill_flag', 'core_compression']),
};

export const isHomeFocus = (f: string | undefined): f is HomeFocus => (HOME_FOCUSES as readonly string[]).includes(f ?? '');

/** "Easy", "Moderate", "Hard", "Very hard" for a 1–10 difficulty (spec 6.4). */
export function difficultyWord(d: number): string {
  if (d <= 3) return 'Easy';
  if (d <= 6) return 'Moderate';
  if (d <= 8) return 'Hard';
  return 'Very hard';
}

/**
 * Advanced: difficulty 7 or more, or a step of an advanced ladder that isn't open to you (logic 3.3, 12.6; safety.ts
 * `skillVisibility`). Hidden from lists unless "Show advanced skills" is on.
 */
export function isAdvanced(ex: Pick<Exercise, 'id' | 'cali'>, advancedSkillIds: ReadonlySet<string>, shownIds?: ReadonlySet<string>): boolean {
  return advancedSkillIds.has(ex.id) || ((ex.cali?.difficulty ?? 0) >= CALI_ADVANCED_DIFFICULTY && !shownIds?.has(ex.id));
}

export interface CaliPickerRow {
  exercise: Exercise;
  available: boolean;
  missing: KitItemId[][];
  /** A gym-only exercise (search results only): tagged "Gym". */
  gymOnly: boolean;
}
export interface CaliPickerGroup {
  /** A family, or 'gym' for gym-only search results. */
  id: CaliFamily | 'gym';
  label: string;
  rows: CaliPickerRow[];
}

export interface CaliPickerInput {
  exercises: readonly Exercise[];
  focus: HomeFocus;
  scope: 'focus' | 'all';
  kit: Pick<KitState, 'items'>;
  /** "Only what I have": hide what you can't do (lists only; search still shows it, greyed). */
  onlyKit: boolean;
  showAdvanced: boolean;
  advancedSkillIds: ReadonlySet<string>;
  /** Steps of advanced ladders that are open to you: listed even when very hard. */
  shownIds?: ReadonlySet<string>;
  query: string;
  /** Extra words a search may match (muscle names and so on), per exercise. */
  searchText?: (ex: Exercise) => string;
  /** The exercise's step on its ladder (C2): a group lists ladder steps in ladder order, then the rest by difficulty. */
  stepRank?: (ex: Exercise) => number | null;
}

const byDifficulty = (a: CaliPickerRow, b: CaliPickerRow) =>
  (a.exercise.cali?.difficulty ?? 99) - (b.exercise.cali?.difficulty ?? 99) || a.exercise.name.localeCompare(b.exercise.name);

/** Ladder steps first, in ladder order; then the others by difficulty (spec 6.1). */
const byStep = (rank: (ex: Exercise) => number | null) => (a: CaliPickerRow, b: CaliPickerRow) => {
  const ra = rank(a.exercise);
  const rb = rank(b.exercise);
  if (ra != null && rb != null && ra !== rb) return ra - rb;
  if (ra != null && rb == null) return -1;
  if (ra == null && rb != null) return 1;
  return byDifficulty(a, b);
};

/**
 * The picker's groups. Lists: visible calisthenics and shared exercises in the focus (or all of them), by family, easiest
 * first. A search looks through the whole library (gym too, and hidden ones), whatever the scope and kit filter.
 */
export function caliPickerGroups(input: CaliPickerInput): CaliPickerGroup[] {
  const q = input.query.trim().toLowerCase();
  const families = input.scope === 'all' ? ALL : FOCUS_FAMILIES[input.focus];
  const rows: CaliPickerRow[] = [];
  for (const exercise of input.exercises) {
    const gymOnly = !exercise.cali;
    if (q) {
      const text = `${exercise.name} ${input.searchText?.(exercise) ?? ''}`.toLowerCase();
      if (!text.includes(q)) continue;
    } else {
      if (gymOnly || exercise.hidden || !families.has(exercise.cali!.family)) continue;
      if (!input.showAdvanced && isAdvanced(exercise, input.advancedSkillIds, input.shownIds)) continue;
    }
    const available = isAvailable(exercise, input.kit);
    if (!q && input.onlyKit && !available) continue;
    rows.push({ exercise, available, missing: missingKit(exercise, input.kit), gymOnly });
  }
  const groups = new Map<CaliFamily | 'gym', CaliPickerRow[]>();
  for (const r of rows) {
    const id = r.gymOnly ? 'gym' : r.exercise.cali!.family;
    groups.set(id, [...(groups.get(id) ?? []), r]);
  }
  const order = (id: CaliFamily | 'gym') => (id === 'gym' ? FAMILY_ORDER.length : FAMILY_ORDER.indexOf(id));
  return [...groups.entries()]
    .sort((a, b) => order(a[0]) - order(b[0]))
    .map(([id, list]) => ({ id, label: id === 'gym' ? 'Gym exercises' : FAMILY_LABEL[id], rows: list.sort(input.stepRank ? byStep(input.stepRank) : byDifficulty) }));
}
