// The only place that knows which loads can actually be set up at your gym (docs/build-spec.md 5.3).
import { EZ_BAR_KG, PLATES_PER_STEP, TRAP_BAR_KG } from './constants';
import type { Exercise } from '@/types';

export interface GymProfile {
  /** The main barbell. */
  barKg: number;
  /** The lightest plate you have; plates go on in pairs. */
  smallestPlateKg: number;
  /** The dumbbells on your rack, in kg. */
  dumbbellsKg: number[];
  kettlebellsKg: number[];
  /** How far one pin move on a machine or cable stack goes, unless the exercise says otherwise. */
  defaultStackStepKg: number;
}

export const DEFAULT_GYM: GymProfile = {
  barKg: 20,
  smallestPlateKg: 1.25,
  dumbbellsKg: Array.from({ length: 20 }, (_, i) => (i + 1) * 2.5),
  kettlebellsKg: [8, 12, 16, 20, 24, 28, 32],
  defaultStackStepKg: 5,
};

/** What these functions read from an exercise. `stackStepKg` is the step you saved on its note, if any. */
export type LoadExercise = Pick<Exercise, 'equipment' | 'loadType'> & Partial<Pick<Exercise, 'incrementKg' | 'source'>> & { stackStepKg?: number | null };

const round2 = (n: number) => Math.round(n * 100) / 100;

type Kind = { kind: 'list'; list: readonly number[] } | { kind: 'grid'; base: number; step: number; floor: number };

function kindOf(ex: LoadExercise, gym: GymProfile): Kind {
  const pair = gym.smallestPlateKg * PLATES_PER_STEP;
  const roundedUp = (inc: number | null | undefined) => (inc && inc > 0 ? Math.max(pair, Math.ceil(inc / pair - 1e-9) * pair) : pair);
  const stack = ex.stackStepKg ?? (ex.source === 'custom' && ex.incrementKg ? ex.incrementKg : gym.defaultStackStepKg);

  if (ex.loadType === 'bodyweight') return { kind: 'grid', base: 0, step: pair, floor: 0 };
  if (ex.loadType === 'assisted') return { kind: 'grid', base: 0, step: stack, floor: 0 };
  if (ex.loadType === 'band') return { kind: 'grid', base: 0, step: pair, floor: 0 };
  switch (ex.equipment) {
    case 'dumbbell':
      return { kind: 'list', list: gym.dumbbellsKg };
    case 'kettlebell':
      return { kind: 'list', list: gym.kettlebellsKg };
    case 'barbell':
      return { kind: 'grid', base: gym.barKg, step: roundedUp(ex.incrementKg), floor: 0 };
    case 'ez_bar':
      return { kind: 'grid', base: EZ_BAR_KG, step: roundedUp(ex.incrementKg), floor: 0 };
    case 'trap_bar':
      return { kind: 'grid', base: TRAP_BAR_KG, step: roundedUp(ex.incrementKg), floor: 0 };
    case 'smith':
    case 'plate_machine':
    case 'landmine':
    case 'plate':
      return { kind: 'grid', base: 0, step: roundedUp(ex.incrementKg), floor: 0 };
    default:
      return { kind: 'grid', base: 0, step: stack, floor: 0 };
  }
}

/** The size of one step up for this exercise, or null for a dumbbell or kettlebell (their steps come from the rack). */
export function stepKg(ex: LoadExercise, gym: GymProfile): number | null {
  const k = kindOf(ex, gym);
  return k.kind === 'grid' ? k.step : null;
}

/** Below the bar you are not using the bar, so the grid starts at zero. */
const gridBase = (k: Extract<Kind, { kind: 'grid' }>, kg: number) => (k.base > 0 && kg >= k.base ? k.base : 0);

/** Rounds a weight to one you can set up: down (never heavier than asked) or to the nearest. */
export function roundToAchievable(kg: number, ex: LoadExercise, gym: GymProfile, mode: 'down' | 'nearest'): number {
  const k = kindOf(ex, gym);
  if (kg <= 0) return 0;
  if (k.kind === 'list') {
    const list = [...k.list].filter((v) => v > 0).sort((a, b) => a - b);
    if (list.length === 0) return kg;
    if (mode === 'down') return [...list].reverse().find((v) => v <= kg + 1e-9) ?? list[0];
    return list.reduce((best, v) => (Math.abs(v - kg) < Math.abs(best - kg) ? v : best), list[0]);
  }
  const base = gridBase(k, kg);
  const units = (kg - base) / k.step;
  const n = mode === 'down' ? Math.floor(units + 1e-9) : Math.round(units);
  return round2(Math.max(0, base + n * k.step));
}

/**
 * The next weight up or down, `steps` times. Always a weight you can set up. Dumbbells and kettlebells move along their list;
 * at the end of the list the weight stays where it is. `up` means more kilograms (for assisted machines that is more help).
 */
export function nextLoad(current: number, ex: LoadExercise, gym: GymProfile, direction: 'up' | 'down', steps = 1, opts: { fine?: boolean } = {}): number {
  const k = kindOf(ex, gym);
  if (k.kind === 'list') {
    const list = [...k.list].filter((v) => v > 0).sort((a, b) => a - b);
    let at = current;
    for (let i = 0; i < steps; i++) {
      const found = direction === 'up' ? list.find((v) => v > at + 1e-9) : [...list].reverse().find((v) => v < at - 1e-9);
      if (found === undefined) break;
      at = found;
    }
    // Typed in something off the rack with nowhere to go: land on the nearest dumbbell you have.
    if (list.length > 0 && !list.some((v) => Math.abs(v - at) < 1e-9)) return direction === 'up' ? list[list.length - 1] : list[0];
    return at;
  }
  const step = opts.fine ? Math.min(k.step, gym.smallestPlateKg * PLATES_PER_STEP) : k.step;
  const fineKind = { ...k, step };
  const base = gridBase(fineKind, current);
  const floorUnits = Math.floor((current - base) / step + 1e-9);
  const onGrid = Math.abs(base + floorUnits * step - current) < 1e-9;
  let units = floorUnits;
  if (direction === 'up') units = floorUnits + steps;
  else units = onGrid ? floorUnits - steps : floorUnits - (steps - 1);
  let kg = round2(base + units * step);
  // Coming up from below the bar, land on the bare bar rather than stepping over it.
  if (k.base > 0 && current < k.base && kg > k.base) kg = k.base;
  return Math.max(base > 0 && current >= base ? base : 0, kg);
}

/** Clean up a gym profile read from storage or typed in: sane numbers, sorted, no duplicates. Missing parts fall back to the defaults. */
export function normaliseGym(raw: Partial<GymProfile> | null | undefined): GymProfile {
  const pos = (n: unknown, fallback: number) => (typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= 500 ? round2(n) : fallback);
  const list = (v: unknown, fallback: number[]) => {
    if (!Array.isArray(v)) return fallback;
    const clean = [...new Set(v.filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= 500).map(round2))].sort((a, b) => a - b);
    return clean.length > 0 ? clean : fallback;
  };
  return {
    barKg: pos(raw?.barKg, DEFAULT_GYM.barKg),
    smallestPlateKg: pos(raw?.smallestPlateKg, DEFAULT_GYM.smallestPlateKg),
    dumbbellsKg: list(raw?.dumbbellsKg, DEFAULT_GYM.dumbbellsKg),
    kettlebellsKg: list(raw?.kettlebellsKg, DEFAULT_GYM.kettlebellsKg),
    defaultStackStepKg: pos(raw?.defaultStackStepKg, DEFAULT_GYM.defaultStackStepKg),
  };
}
