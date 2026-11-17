import { BODYWEIGHT_WINDOW_DAYS } from './constants';
import type { BodyLog, IsoDate } from '@/types';

type WeightLog = Pick<BodyLog, 'date' | 'weightKg'>;

const DAY_MS = 86_400_000;
const dayNumber = (d: IsoDate) => Math.round(Date.parse(`${d}T12:00:00Z`) / DAY_MS);

/**
 * Your body weight on a date: the average of the weigh-ins in the 7 days ending on that date.
 * With none in that window, your latest earlier weigh-in; with none at all, null.
 */
export function bodyweightOn(date: IsoDate, logs: readonly WeightLog[]): number | null {
  const today = dayNumber(date);
  const earlier = logs.filter((l) => l.weightKg != null && l.date <= date);
  const inWindow = earlier.filter((l) => today - dayNumber(l.date) < BODYWEIGHT_WINDOW_DAYS);
  if (inWindow.length > 0) return inWindow.reduce((sum, l) => sum + (l.weightKg as number), 0) / inWindow.length;
  const latest = earlier.reduce<WeightLog | undefined>((best, l) => (!best || l.date > best.date ? l : best), undefined);
  return latest?.weightKg ?? null;
}

/**
 * The weight to pre-fill after a workout: the 7-day average, to the nearest 0.1 kg (null if you never saved one).
 * Callers keep using this name; it reads bodyweightOn since M2.
 */
export function latestBodyweight(logs: readonly WeightLog[], today: IsoDate): number | null {
  const kg = bodyweightOn(today, logs);
  return kg == null ? null : Math.round(kg * 10) / 10;
}
