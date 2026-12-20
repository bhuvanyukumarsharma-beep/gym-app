// One row per exercise for the Progress list and the muscle page, from the stored statistics. Pure.
import { trend, trendPoints, type Trend } from './calc';
import { sparkValues } from './chart';
import type { EntryStat, IsoDate } from '@/types';

export interface LiftSummary {
  exerciseId: string;
  lastDate: IsoDate;
  sessions: number;
  bestE1rm: number | null;
  latestE1rm: number | null;
  topLoadKg: number | null;
  trend: Trend | null;
  /** Session values (e1RM, or best reps) of the last 8 workouts, oldest first. For the sparkline. */
  spark: number[];
  /** The newest workout's stats: last top set. */
  lastStat: EntryStat;
}

/** Every exercise in `all`, newest workout first. */
export function liftSummariesOf(all: readonly EntryStat[], today: IsoDate): LiftSummary[] {
  const byExercise = new Map<string, EntryStat[]>();
  for (const s of all) {
    const list = byExercise.get(s.exerciseId);
    if (list) list.push(s);
    else byExercise.set(s.exerciseId, [s]);
  }
  const rows: LiftSummary[] = [];
  for (const [exerciseId, list] of byExercise) {
    const stats = list.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
    const e1rms = stats.map((s) => s.bestE1rm).filter((v): v is number => v != null);
    const loads = stats.map((s) => s.topLoadKg).filter((v): v is number => v != null);
    rows.push({
      exerciseId,
      lastDate: stats[stats.length - 1].date,
      sessions: stats.length,
      bestE1rm: e1rms.length ? Math.max(...e1rms) : null,
      latestE1rm: stats[stats.length - 1].bestE1rm,
      topLoadKg: loads.length ? Math.max(...loads) : null,
      trend: trend(trendPoints(stats), today),
      spark: sparkValues(stats),
      lastStat: stats[stats.length - 1],
    });
  }
  return rows.sort((x, y) => (x.lastDate < y.lastDate ? 1 : x.lastDate > y.lastDate ? -1 : 0));
}
