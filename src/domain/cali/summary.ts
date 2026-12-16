// Calisthenics numbers for the summary (spec 10) and the History filter (spec 11).
import type { Exercise, SessionDay, SetRow } from '@/types';

type SetLike = Pick<SetRow, 'type' | 'seconds' | 'reps' | 'weightKg' | 'side'>;

export interface CaliTotals {
  /** Seconds held over all working sets of hold exercises. */
  holdSeconds: number;
  /** Added kg × reps over sets that carried added weight; null when none did (bodyweight volume is not shown). */
  addedVolumeKg: number | null;
}

export function caliTotals(entries: readonly { exerciseId: string; sets: readonly SetLike[] }[], byId: ReadonlyMap<string, Pick<Exercise, 'measure'>>): CaliTotals {
  let holdSeconds = 0;
  let added = 0;
  let anyAdded = false;
  for (const e of entries) {
    const ex = byId.get(e.exerciseId);
    for (const s of e.sets) {
      if (s.type === 'warmup') continue;
      if (ex?.measure === 'time_s') holdSeconds += s.seconds ?? 0;
      if (s.weightKg && s.weightKg > 0) {
        anyAdded = true;
        added += s.weightKg * (ex?.measure === 'reps' ? s.reps ?? 0 : 1);
      }
    }
  }
  return { holdSeconds, addedVolumeKg: anyAdded ? Math.round(added * 10) / 10 : null };
}

export type HistoryKind = 'all' | 'gym' | 'cali';

/** The All · Gym · Calisthenics chips show only when you have both kinds of workout. */
export function showHistoryChips(days: readonly SessionDay[]): boolean {
  return days.some((d) => d === 'cali') && days.some((d) => d !== 'cali');
}

export function matchesHistoryKind(day: SessionDay, kind: HistoryKind): boolean {
  return kind === 'all' || (kind === 'cali') === (day === 'cali');
}
