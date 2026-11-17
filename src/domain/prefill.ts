import type { Target } from './rules/types';
import type { Equipment, Exercise, SetRow } from '@/types';

export interface Draft {
  weightKg: number;
  reps: number;
}

/** Where to start the very first time you do an exercise. Only a prefill: you can always edit it. */
const START_KG: Record<Equipment, number> = {
  barbell: 20,
  ez_bar: 10,
  trap_bar: 25,
  dumbbell: 10,
  kettlebell: 12,
  smith: 20,
  landmine: 10,
  plate: 10,
  cable: 20,
  machine: 20,
  plate_machine: 20,
  band: 0,
  bodyweight: 0,
};

export function startWeightKg(ex: Pick<Exercise, 'equipment' | 'loadType'>): number {
  if (ex.loadType === 'bodyweight' || ex.loadType === 'band') return 0;
  return START_KG[ex.equipment];
}

export function startReps(ex: Pick<Exercise, 'measure' | 'repMin' | 'repMax'>): number {
  if (ex.measure === 'time_s') return Math.max(10, ex.repMin);
  if (ex.measure === 'distance_m') return Math.max(10, ex.repMin);
  return ex.repMin;
}

/**
 * The numbers shown in the "next set" box, so repeating a set is a single tap.
 * 1) the last set you logged in this exercise today,
 * 2) otherwise today's target for this exercise (weight from the target, reps from its per-set aim),
 * 3) otherwise the same set number from last time (or its last set),
 * 4) otherwise a sensible starting point.
 */
export function draftFor(
  ex: Pick<Exercise, 'equipment' | 'loadType' | 'measure' | 'repMin' | 'repMax'>,
  loggedToday: readonly SetRow[],
  lastTime: readonly SetRow[] | undefined,
  target?: Pick<Target, 'weightKg' | 'aim'> | null,
): Draft {
  const valueOf = (s: SetRow): number | null => (ex.measure === 'time_s' ? s.seconds ?? null : ex.measure === 'distance_m' ? s.metres ?? null : s.reps);
  const working = loggedToday.filter((s) => s.type !== 'warmup');
  const lastToday = working[working.length - 1];
  if (lastToday) {
    return { weightKg: lastToday.weightKg ?? 0, reps: valueOf(lastToday) ?? startReps(ex) };
  }
  if (target && target.aim.length > 0) {
    const reps = target.aim[Math.min(working.length, target.aim.length - 1)];
    return { weightKg: target.weightKg ?? 0, reps };
  }
  const prior = (lastTime ?? []).filter((s) => s.type !== 'warmup');
  if (prior.length > 0) {
    const s = prior[Math.min(working.length, prior.length - 1)];
    return { weightKg: s.weightKg ?? 0, reps: valueOf(s) ?? startReps(ex) };
  }
  return { weightKg: startWeightKg(ex), reps: startReps(ex) };
}
