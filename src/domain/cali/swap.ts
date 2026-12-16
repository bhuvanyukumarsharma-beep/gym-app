// The calisthenics swap (calisthenics logic 3.6): same family, something you can do with your kit, close in difficulty.
import { SWAP_RESULTS } from '../constants';
import { isAvailable } from './kit';
import { ladderStepOf } from './stepSwitch';
import type { Exercise, JointId, KitState, Ladder } from '@/types';

export interface CaliSwapContext {
  kit: Pick<KitState, 'items'>;
  ladders: readonly Ladder[];
  /** Exercises already in today's workout; never offered. */
  inSessionIds: ReadonlySet<string>;
  /** Joints with a recent pain mark (severity 2+ in the last 14 days, the gym rule). */
  avoidJoints?: readonly JointId[];
  /** How many times you have logged each exercise: the ones you know rank higher. */
  logCounts?: ReadonlyMap<string, number>;
  limit?: number;
}

export interface CaliSwapOption {
  exercise: Exercise;
  /** 0 = an alternative of the same step, 1+ = steps away on the same ladder, null = not on that ladder. */
  ladderDistance: number | null;
  difficultyGap: number;
}

/**
 * Up to 3 swaps for a calisthenics exercise: same family, available with your kit, difficulty within ±1 (±2 when that gives
 * fewer than 3), nothing that loads a painful joint. Order: same ladder (its alternatives, then the nearest steps), then the
 * smallest difficulty gap, then what you have logged most, then library order. Today only; never a gym-only exercise.
 */
export function suggestCaliSwaps(current: Exercise, all: readonly Exercise[], ctx: CaliSwapContext): CaliSwapOption[] {
  const cur = current.cali;
  if (!cur) return [];
  const place = ladderStepOf(current.id, ctx.ladders);
  const ladderDistance = (id: string): number | null => {
    if (!place) return null;
    const steps = place.ladder.steps;
    if (steps[place.index].alts?.includes(id) || (steps[place.index].exerciseId === id)) return 0;
    const i = steps.findIndex((s) => s.exerciseId === id || s.alts?.includes(id));
    return i < 0 ? null : Math.abs(i - place.index);
  };
  const order = new Map(all.map((e, i) => [e.id, i]));

  const pool: CaliSwapOption[] = [];
  for (const e of all) {
    if (e.id === current.id || e.hidden || !e.cali || e.cali.family !== cur.family) continue;
    if (ctx.inSessionIds.has(e.id) || !isAvailable(e, ctx.kit)) continue;
    if (ctx.avoidJoints?.some((j) => e.jointStress.includes(j))) continue;
    pool.push({ exercise: e, ladderDistance: ladderDistance(e.id), difficultyGap: Math.abs(e.cali.difficulty - cur.difficulty) });
  }
  const limit = ctx.limit ?? SWAP_RESULTS;
  let chosen = pool.filter((o) => o.difficultyGap <= 1);
  if (chosen.length < limit) chosen = pool.filter((o) => o.difficultyGap <= 2);

  const logged = (id: string) => ctx.logCounts?.get(id) ?? 0;
  return chosen
    .sort(
      (a, b) =>
        (a.ladderDistance ?? Infinity) - (b.ladderDistance ?? Infinity) ||
        a.difficultyGap - b.difficultyGap ||
        logged(b.exercise.id) - logged(a.exercise.id) ||
        (order.get(a.exercise.id) ?? 0) - (order.get(b.exercise.id) ?? 0),
    )
    .slice(0, limit);
}
