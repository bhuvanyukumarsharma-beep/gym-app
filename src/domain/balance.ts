import { BALANCE_WEEKS, PULL_MUSCLES, PUSH_MUSCLES } from './constants';
import { addDays, weekStartMonday } from './chart';
import { volumeSetsOf } from './calc';
import type { EntryStat, Exercise, IsoDate, MuscleId, SessionDay } from '@/types';

/** The Mondays of the last `weeks` weeks, oldest first, the newest being this week. */
export function lastWeekStarts(today: IsoDate, weeks = BALANCE_WEEKS): IsoDate[] {
  const monday = weekStartMonday(today);
  return Array.from({ length: weeks }, (_, i) => addDays(monday, -7 * (weeks - 1 - i)));
}

export interface WeekSessions {
  weekStart: IsoDate;
  push: number;
  pull: number;
  legs: number;
  other: number;
  /** Calisthenics workouts (counted here; the Balance chart shows them from C1). */
  cali: number;
}

/** Workouts per week and day type for the last 8 weeks. Pass only finished workouts that have sets. */
export function sessionsPerWeek(sessions: readonly { date: IsoDate; day: SessionDay }[], today: IsoDate, weeks = BALANCE_WEEKS): WeekSessions[] {
  const starts = lastWeekStarts(today, weeks);
  const out = new Map<IsoDate, WeekSessions>(starts.map((w) => [w, { weekStart: w, push: 0, pull: 0, legs: 0, other: 0, cali: 0 }]));
  for (const s of sessions) {
    const row = out.get(weekStartMonday(s.date));
    if (row) row[s.day] += 1;
  }
  return starts.map((w) => out.get(w) as WeekSessions);
}

type ExMuscles = Pick<Exercise, 'primary' | 'secondary'>;

/**
 * How much of an exercise's sets go to a muscle group: 1 if any region of the group is a primary muscle,
 * 0.5 if only a secondary one, else 0. A set that hits two chest regions still counts once for push.
 */
export function groupShare(ex: ExMuscles, group: readonly MuscleId[]): number {
  if (ex.primary.some((m) => group.includes(m))) return 1;
  if (ex.secondary.some((m) => group.includes(m))) return 0.5;
  return 0;
}

export interface WeekPushPull {
  weekStart: IsoDate;
  push: number;
  pull: number;
}

/** Weekly push sets and pull sets (logic 9 definitions) for the last 8 weeks. */
export function pushPullPerWeek(
  stats: readonly Pick<EntryStat, 'date' | 'exerciseId' | 'workingSets' | 'volumeSets'>[],
  exById: ReadonlyMap<string, ExMuscles>,
  today: IsoDate,
  weeks = BALANCE_WEEKS,
): WeekPushPull[] {
  const starts = lastWeekStarts(today, weeks);
  const out = new Map<IsoDate, WeekPushPull>(starts.map((w) => [w, { weekStart: w, push: 0, pull: 0 }]));
  for (const s of stats) {
    const row = out.get(weekStartMonday(s.date));
    const ex = exById.get(s.exerciseId);
    if (!row || !ex) continue;
    row.push += volumeSetsOf(s) * groupShare(ex, PUSH_MUSCLES);
    row.pull += volumeSetsOf(s) * groupShare(ex, PULL_MUSCLES);
  }
  return starts.map((w) => out.get(w) as WeekPushPull);
}

/** Pull sets divided by push sets for a week, to one decimal. Null when there were no push sets. */
export function pullPushRatio(w: Pick<WeekPushPull, 'push' | 'pull'> | undefined): number | null {
  if (!w || w.push <= 0) return null;
  return Math.round((w.pull / w.push) * 10) / 10;
}
