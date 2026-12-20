// The monthly recap (spec 7.6): a month of training at a glance, worked out from sessions and entry statistics. Never stored.
import { daysBetween } from './chart';
import { trendPoints } from './calc';
import { weeklySetsByMuscle, type PersonalWeights } from './heat';
import { isRecord } from './cali/records';
import type { EntryStat, Exercise, IsoDate, MuscleId, SessionDay } from '@/types';

/** A month with fewer workouts than this shows its numbers without any "compared with last month" wording. */
export const RECAP_MIN_WORKOUTS = 4;
/** The Home card shows the month just ended from the 1st to this day of the month. */
export const RECAP_HOME_DAYS = 7;

export type MonthKey = string; // '2026-10'

export const monthOf = (date: IsoDate): MonthKey => date.slice(0, 7);
export const isMonthKey = (s: string): s is MonthKey => /^\d{4}-(0[1-9]|1[0-2])$/.test(s);

export function monthBounds(month: MonthKey): { from: IsoDate; to: IsoDate } {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, '0')}` };
}

export function shiftMonth(month: MonthKey, delta: number): MonthKey {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function monthLabel(month: MonthKey): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export interface RecapInput {
  stats: readonly EntryStat[];
  /** Finished workouts with sets. `date` is the local day the workout started. */
  sessions: readonly { id: string; date: IsoDate; day: SessionDay }[];
  exById: ReadonlyMap<string, Pick<Exercise, 'primary' | 'secondary'>>;
  personal?: PersonalWeights;
  /** Entries logged in calisthenics workouts, so their records are the calisthenics ones. Left out in Gym mode. */
  caliEntries?: ReadonlySet<string>;
}

export interface MonthTotals {
  workouts: number;
  sets: number;
  volumeKg: number;
}

export interface MonthlyRecap {
  month: MonthKey;
  totals: MonthTotals;
  previous: MonthTotals;
  /** False for a month with fewer than RECAP_MIN_WORKOUTS workouts: show the numbers, not comparisons. */
  comparable: boolean;
  byDay: Record<SessionDay, number>;
  /** Exercises that set a record in a workout, counted once per workout (the summary's badges). */
  newRecords: number;
  /** The lift whose best estimated 1RM rose most against its best before the month. */
  biggestGain: { exerciseId: string; gainKg: number; pct: number; e1rmKg: number } | null;
  topMuscle: { muscleId: MuscleId; sets: number } | null;
  /** The most days between two workouts inside the month. */
  longestGap: { days: number; from: IsoDate; to: IsoDate } | null;
}

const totalsFor = (input: RecapInput, from: IsoDate, to: IsoDate): MonthTotals => {
  const inR = (d: IsoDate) => d >= from && d <= to;
  let sets = 0;
  let volumeKg = 0;
  for (const s of input.stats) {
    if (!inR(s.date)) continue;
    sets += s.workingSets;
    volumeKg += s.volumeKg;
  }
  return { workouts: input.sessions.filter((s) => inR(s.date)).length, sets, volumeKg };
};

export function buildMonthlyRecap(input: RecapInput, month: MonthKey): MonthlyRecap {
  const { from, to } = monthBounds(month);
  const prev = monthBounds(shiftMonth(month, -1));
  const inMonth = (d: IsoDate) => d >= from && d <= to;
  const totals = totalsFor(input, from, to);

  const byDay: Record<SessionDay, number> = { push: 0, pull: 0, legs: 0, other: 0, cali: 0 };
  for (const s of input.sessions) if (inMonth(s.date)) byDay[s.day]++;

  const newRecords = new Set(input.stats.filter((s) => inMonth(s.date) && isRecord(s, input.caliEntries?.has(s.entryId) ?? false)).map((s) => s.entryId)).size;

  // Biggest gain: best e1RM in the month against the best before it. A lift first done this month has nothing to compare with.
  let biggestGain: MonthlyRecap['biggestGain'] = null;
  const byExercise = new Map<string, EntryStat[]>();
  for (const s of input.stats) byExercise.set(s.exerciseId, [...(byExercise.get(s.exerciseId) ?? []), s]);
  for (const [exerciseId, list] of byExercise) {
    const before = trendPoints(list.filter((s) => s.date < from));
    const during = trendPoints(list.filter((s) => inMonth(s.date)));
    if (before.length === 0 || during.length === 0) continue;
    const base = Math.max(...before.map((p) => p.e1rm));
    const best = Math.max(...during.map((p) => p.e1rm));
    const gainKg = Math.round((best - base) * 10) / 10;
    if (gainKg > 0 && (!biggestGain || gainKg > biggestGain.gainKg)) biggestGain = { exerciseId, gainKg, pct: (gainKg / base) * 100, e1rmKg: Math.round(best * 10) / 10 };
  }

  const muscleSets = weeklySetsByMuscle(input.stats, input.exById, { from, to, divisor: 1 }, input.personal);
  const topEntry = (Object.entries(muscleSets) as [MuscleId, number][]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];

  const dates = [...new Set(input.sessions.filter((s) => inMonth(s.date)).map((s) => s.date))].sort();
  let longestGap: MonthlyRecap['longestGap'] = null;
  for (let i = 1; i < dates.length; i++) {
    const days = daysBetween(dates[i - 1], dates[i]);
    if (!longestGap || days > longestGap.days) longestGap = { days, from: dates[i - 1], to: dates[i] };
  }

  return {
    month,
    totals,
    previous: totalsFor(input, prev.from, prev.to),
    comparable: totals.workouts >= RECAP_MIN_WORKOUTS,
    byDay,
    newRecords,
    biggestGain,
    topMuscle: topEntry && topEntry[1] > 0 ? { muscleId: topEntry[0], sets: Math.round(topEntry[1] * 10) / 10 } : null,
    longestGap,
  };
}

/** Months to pick from, newest first: this month back to the month of the first workout. */
export function recapMonths(sessions: readonly { date: IsoDate }[], today: IsoDate): { month: MonthKey; workouts: number }[] {
  const current = monthOf(today);
  if (sessions.length === 0) return [];
  const first = monthOf(sessions.reduce((m, s) => (s.date < m ? s.date : m), sessions[0].date));
  const count = new Map<MonthKey, number>();
  for (const s of sessions) count.set(monthOf(s.date), (count.get(monthOf(s.date)) ?? 0) + 1);
  const out: { month: MonthKey; workouts: number }[] = [];
  for (let m = current; m >= first; m = shiftMonth(m, -1)) out.push({ month: m, workouts: count.get(m) ?? 0 });
  return out;
}

/** The Home recap card: from the 1st to the 7th it points at the month just ended (when you trained in it). */
export function homeRecapMonth(today: IsoDate, sessions: readonly { date: IsoDate }[]): MonthKey | null {
  if (Number(today.slice(8, 10)) > RECAP_HOME_DAYS) return null;
  const last = shiftMonth(monthOf(today), -1);
  return sessions.some((s) => monthOf(s.date) === last) ? last : null;
}
