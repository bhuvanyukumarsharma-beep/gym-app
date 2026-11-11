import { E1RM_MAX_REPS } from './constants';
import type { SetRow } from '@/types';

/**
 * Epley estimated one-rep max: w x (1 + (reps + RIR) / 30).
 * Returns null when it cannot be trusted: no weight, no reps, or reps (+RIR) above E1RM_MAX_REPS.
 */
export function epley(weightKg: number | null, reps: number | null, rir = 0): number | null {
  if (weightKg == null || reps == null) return null;
  if (weightKg <= 0 || reps < 1) return null;
  const effective = reps + Math.max(0, rir);
  if (effective > E1RM_MAX_REPS) return null;
  return weightKg * (1 + effective / 30);
}

/** Best trusted e1RM among working sets (warm-ups never count). */
export function bestE1rm(sets: Pick<SetRow, 'weightKg' | 'reps' | 'rir' | 'type'>[]): number | null {
  let best: number | null = null;
  for (const s of sets) {
    if (s.type === 'warmup') continue;
    const v = epley(s.weightKg, s.reps, s.rir ?? 0);
    if (v != null && (best == null || v > best)) best = v;
  }
  return best;
}

/** The heaviest working set (ties broken by more reps). */
export function topSet<T extends Pick<SetRow, 'weightKg' | 'reps' | 'type'>>(sets: T[]): T | null {
  let top: T | null = null;
  for (const s of sets) {
    if (s.type === 'warmup' || s.weightKg == null) continue;
    if (
      top == null ||
      s.weightKg > (top.weightKg ?? 0) ||
      (s.weightKg === top.weightKg && (s.reps ?? 0) > (top.reps ?? 0))
    ) {
      top = s;
    }
  }
  return top;
}
