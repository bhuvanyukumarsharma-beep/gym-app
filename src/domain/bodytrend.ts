import { BW_RATE_WINDOW_WEEKS, BODYWEIGHT_WINDOW_DAYS, MEASUREMENTS, MIN_WEIGHINS_PER_WEEK, RELATIVE_STRENGTH_LIFTS, WEIGHT_COMPARE_DAYS } from './constants';
import { addDays, daysBetween } from './chart';
import { bodyweightOn } from './body';
import type { BodyLog, EntryStat, Exercise, IsoDate } from '@/types';

type WeightLog = Pick<BodyLog, 'date' | 'weightKg'>;

export interface WeightPoint {
  date: IsoDate;
  kg: number;
  /** The 7-day average on this day. */
  avg: number;
}

/** Every weigh-in (oldest first) with the 7-day average on its day. One pass with a sliding window. */
export function weightSeries(logs: readonly WeightLog[]): WeightPoint[] {
  const ws = logs.filter((l): l is { date: IsoDate; weightKg: number } => l.weightKg != null).sort((a, b) => (a.date < b.date ? -1 : 1));
  const out: WeightPoint[] = [];
  let lo = 0;
  let sum = 0;
  for (let i = 0; i < ws.length; i++) {
    sum += ws[i].weightKg;
    while (daysBetween(ws[lo].date, ws[i].date) >= BODYWEIGHT_WINDOW_DAYS) sum -= ws[lo++].weightKg;
    out.push({ date: ws[i].date, kg: ws[i].weightKg, avg: sum / (i - lo + 1) });
  }
  return out;
}

/** Mean of the weigh-ins in the 7 days ending on `date`; null with none (no fallback to older ones). */
export function windowAverage(logs: readonly WeightLog[], date: IsoDate): number | null {
  const inWin = logs.filter((l) => l.weightKg != null && l.date <= date && daysBetween(l.date, date) < BODYWEIGHT_WINDOW_DAYS);
  return inWin.length === 0 ? null : inWin.reduce((s, l) => s + (l.weightKg as number), 0) / inWin.length;
}

export interface WeightChange {
  avg: number;
  previous: number;
  kg: number;
  pct: number;
}

/** The current 7-day average against the one a week earlier. Null unless both weeks have a weigh-in. */
export function weightChange(logs: readonly WeightLog[], today: IsoDate): WeightChange | null {
  const avg = windowAverage(logs, today);
  const previous = windowAverage(logs, addDays(today, -WEIGHT_COMPARE_DAYS));
  if (avg == null || previous == null) return null;
  return { avg, previous, kg: avg - previous, pct: ((avg - previous) / previous) * 100 };
}

/** The most-logged compound lifts measured in reps with an e1RM: the default relative strength list. */
export function topCompoundLifts(
  stats: readonly Pick<EntryStat, 'exerciseId' | 'bestE1rm'>[],
  exById: ReadonlyMap<string, Pick<Exercise, 'category' | 'measure'>>,
  n = RELATIVE_STRENGTH_LIFTS,
): string[] {
  const count = new Map<string, number>();
  for (const s of stats) {
    const ex = exById.get(s.exerciseId);
    if (s.bestE1rm != null && ex?.category === 'compound' && ex.measure === 'reps') count.set(s.exerciseId, (count.get(s.exerciseId) ?? 0) + 1);
  }
  return [...count.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, n).map(([id]) => id);
}

/** Session e1RM divided by your 7-day average body weight on that day (logic 11). Sessions with no known body weight are skipped. */
export function relativeStrength(stats: readonly Pick<EntryStat, 'date' | 'bestE1rm'>[], logs: readonly WeightLog[]): { date: IsoDate; value: number }[] {
  const out: { date: IsoDate; value: number }[] = [];
  for (const s of [...stats].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    if (s.bestE1rm == null) continue;
    const bw = bodyweightOn(s.date, logs);
    if (bw != null && bw > 0) out.push({ date: s.date, value: s.bestE1rm / bw });
  }
  return out;
}

export type MeasurementKey = (typeof MEASUREMENTS)[number]['key'];

/** One measurement over time (oldest first), skipping days it was not taken. */
export function measurementSeries(logs: readonly BodyLog[], key: MeasurementKey): { date: IsoDate; value: number }[] {
  return logs
    .filter((l) => l[key] != null)
    .map((l) => ({ date: l.date, value: l[key] as number }))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
}

export interface WeightRate {
  /** % of body weight a week, over the window. */
  ratePct: number;
  kgPerWeek: number;
  now: number;
  then: number;
}

const weighIns = (logs: readonly WeightLog[], date: IsoDate) => logs.filter((l) => l.weightKg != null && l.date <= date && daysBetween(l.date, date) < BODYWEIGHT_WINDOW_DAYS).length;

/**
 * How fast your weight is moving: the 7-day average now against the one `weeks` weeks earlier, per week (logic 11).
 * Null unless both weeks have at least MIN_WEIGHINS_PER_WEEK weigh-ins, since one odd morning should not decide it.
 */
export function weightRate(logs: readonly WeightLog[], today: IsoDate, weeks = BW_RATE_WINDOW_WEEKS): WeightRate | null {
  const before = addDays(today, -7 * weeks);
  if (weighIns(logs, today) < MIN_WEIGHINS_PER_WEEK || weighIns(logs, before) < MIN_WEIGHINS_PER_WEEK) return null;
  const now = windowAverage(logs, today);
  const then = windowAverage(logs, before);
  if (now == null || then == null || then <= 0) return null;
  const kgPerWeek = (now - then) / weeks;
  return { ratePct: (kgPerWeek / then) * 100, kgPerWeek, now, then };
}
