import { SWAP_RESULTS } from './constants';
import { isGymExercise } from './exercises';
import type { Exercise, JointId, MuscleId } from '@/types';

export interface SwapContext {
  /** Exercises already in today's workout; never suggested again. */
  inSessionIds: ReadonlySet<string>;
  /** Exercises you have logged before; they rank a little higher because you know them. */
  doneBeforeIds: ReadonlySet<string>;
  /** Pain swaps: drop anything that stresses one of these joints. */
  avoidJoints?: readonly JointId[];
  limit?: number;
}

export interface SwapOption {
  exercise: Exercise;
  sharedPrimary: MuscleId[];
  samePattern: boolean;
  doneBefore: boolean;
  score: number;
}

/**
 * "Machine taken? Swap": same muscle, different equipment.
 * - Must share a primary muscle with the current exercise.
 * - Must not use the same main machine (that is the one you cannot get).
 * - The top results are spread over different equipment types when possible.
 * - Calisthenics-only exercises are never offered (the calisthenics swap is separate, calisthenics logic 3.6).
 */
export function suggestSwaps(current: Exercise, all: readonly Exercise[], ctx: SwapContext): SwapOption[] {
  const limit = ctx.limit ?? SWAP_RESULTS;
  const takenMachine = current.apparatus[0];

  const options: SwapOption[] = [];
  for (const e of all) {
    if (e.id === current.id || e.hidden || ctx.inSessionIds.has(e.id) || !isGymExercise(e)) continue;
    if (e.apparatus[0] === takenMachine) continue;
    if (ctx.avoidJoints?.some((j) => e.jointStress.includes(j))) continue;
    const sharedPrimary = e.primary.filter((m) => current.primary.includes(m));
    if (sharedPrimary.length === 0) continue;

    const samePattern = e.pattern === current.pattern;
    const doneBefore = ctx.doneBeforeIds.has(e.id);
    const score =
      (sharedPrimary.length / current.primary.length) * 4 +
      (e.primary[0] === current.primary[0] ? 2 : 0) +
      (samePattern ? 2 : 0) +
      (e.day === current.day ? 1 : 0) +
      (doneBefore ? 1 : 0) +
      (e.category === current.category ? 0.5 : 0) +
      (e.equipment !== current.equipment ? 1 : 0);
    options.push({ exercise: e, sharedPrimary, samePattern, doneBefore, score });
  }

  options.sort((a, b) => b.score - a.score || a.exercise.name.localeCompare(b.exercise.name));

  // Spread the picks over different equipment first, then fill the rest by score.
  const picked: SwapOption[] = [];
  const seenEquipment = new Set<string>();
  for (const o of options) {
    if (picked.length >= limit) break;
    if (seenEquipment.has(o.exercise.equipment)) continue;
    seenEquipment.add(o.exercise.equipment);
    picked.push(o);
  }
  for (const o of options) {
    if (picked.length >= limit) break;
    if (!picked.includes(o)) picked.push(o);
  }
  return picked.sort((a, b) => b.score - a.score || a.exercise.name.localeCompare(b.exercise.name));
}
