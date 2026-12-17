// How calisthenics sets count for muscle volume (docs/calisthenics/LOGIC.md 7.1). Shared analytics (heat map, weekly sets,
// weekly report, W rules) stay shared: they read EntryStat.volumeSets, which recomputeStats fills from this weight.
import { CALI_CONDITIONING_SET_WEIGHT, CALI_GTG_SET_WEIGHT, CALI_MOBILITY_SET_WEIGHT } from './constants';
import type { Exercise, Session, SessionFormat, SetRow } from '@/types';

/** Formats with short rests and sub-maximal sets. Pairs (supersets) keep full rests between rounds, so they count fully. */
const CONDITIONING_FORMATS: ReadonlySet<SessionFormat> = new Set(['circuit', 'emom', 'amrap', 'tabata']);

/**
 * The weight of one counted set for muscle volume: GTG 0, mobility 0, a test set 1 (0 for a result of zero: nothing was done), a set inside a circuit / EMOM / AMRAP /
 * Tabata 0.5, anything else (every gym set) 1. Warm-ups are already 0 before this applies (calc countsAsSet).
 */
export function setWeightForVolume(
  set: Partial<Pick<SetRow, 'gtg' | 'reps' | 'seconds'>>,
  session: Pick<Session, 'caliFocus' | 'format'> | undefined,
  exercise: Pick<Exercise, 'cali'> | undefined,
): number {
  if (set.gtg) return CALI_GTG_SET_WEIGHT;
  if (exercise?.cali?.family === 'mobility') return CALI_MOBILITY_SET_WEIGHT;
  if (session?.caliFocus === 'test') return (set.reps ?? 0) > 0 || (set.seconds ?? 0) > 0 ? 1 : 0;
  if (session?.format && CONDITIONING_FORMATS.has(session.format)) return CALI_CONDITIONING_SET_WEIGHT;
  return 1;
}
