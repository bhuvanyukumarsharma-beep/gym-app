import { formatKg } from './format';
import type { EntryStat, Exercise, IsoDate } from '@/types';

// ---------- dates ----------

const DAY_MS = 86_400_000;
const dayNumber = (d: IsoDate) => Math.floor(Date.parse(`${d}T00:00:00Z`) / DAY_MS);
export const addDays = (d: IsoDate, n: number): IsoDate => new Date((dayNumber(d) + n) * DAY_MS).toISOString().slice(0, 10);
export const daysBetween = (from: IsoDate, to: IsoDate): number => dayNumber(to) - dayNumber(from);

/** The Monday of the week a date is in (weeks start on Monday). */
export function weekStartMonday(d: IsoDate): IsoDate {
  const dow = new Date(`${d}T12:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(d, -((dow + 6) % 7));
}

// ---------- ranges ----------

export type RangeKey = '4w' | '12w' | '6m' | '1y' | 'all';
export const RANGES: { key: RangeKey; label: string; days: number | null }[] = [
  { key: '4w', label: '4 weeks', days: 28 },
  { key: '12w', label: '12 weeks', days: 84 },
  { key: '6m', label: '6 months', days: 183 },
  { key: '1y', label: '1 year', days: 365 },
  { key: 'all', label: 'All', days: null },
];
export const DEFAULT_RANGE: RangeKey = '12w';

/** Points from (today minus the range) to today, both ends included. */
export function inRange<T extends { date: IsoDate }>(points: readonly T[], range: RangeKey, today: IsoDate): T[] {
  const days = RANGES.find((r) => r.key === range)?.days ?? null;
  const from = days == null ? null : addDays(today, -days);
  return points.filter((p) => p.date <= today && (from == null || p.date >= from));
}

// ---------- the progress line ----------

export type Metric = 'e1rm' | 'reps' | 'seconds' | 'metres';

/** What the main chart plots: e1RM when the exercise has one, otherwise best reps, seconds or metres. */
export function metricFor(ex: Pick<Exercise, 'measure'>, stats: readonly Pick<EntryStat, 'bestE1rm'>[]): Metric {
  if (ex.measure === 'time_s') return 'seconds';
  if (ex.measure === 'distance_m') return 'metres';
  return stats.some((s) => s.bestE1rm != null) ? 'e1rm' : 'reps';
}

export interface SessionPoint {
  entryId: string;
  date: IsoDate;
  /** Session e1RM (to 0.1 kg), or best reps / seconds / metres. Null when nothing was logged. */
  value: number | null;
  topLoadKg: number | null;
  volumeKg: number;
  /** This session set a record. */
  pr: boolean;
  deload: boolean;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** One point per workout of an exercise, oldest first. */
export function sessionPoints(stats: readonly EntryStat[], deloadDates: ReadonlySet<IsoDate>): SessionPoint[] {
  return [...stats]
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.entryId < b.entryId ? -1 : 1))
    .map((s) => {
      const v = s.bestE1rm ?? s.bestReps;
      return {
        entryId: s.entryId,
        date: s.date,
        value: v == null ? null : round1(v),
        topLoadKg: s.topLoadKg,
        volumeKg: s.volumeKg,
        pr: s.prFlags.length > 0,
        deload: deloadDates.has(s.date),
      };
    });
}

/** Shaded deload weeks: sessions marked deload within a week of each other become one span that covers the week. */
export function deloadSpans(dates: Iterable<IsoDate>): { from: IsoDate; to: IsoDate }[] {
  const sorted = [...new Set(dates)].sort();
  const spans: { from: IsoDate; to: IsoDate }[] = [];
  for (const d of sorted) {
    const last = spans[spans.length - 1];
    if (last && daysBetween(last.from, d) <= 6) last.to = d > addDays(last.from, 6) ? d : addDays(last.from, 6);
    else spans.push({ from: d, to: addDays(d, 6) });
  }
  return spans;
}

// ---------- records ----------

export interface Record1 {
  value: number;
  date: IsoDate;
}
export interface Records {
  weight: Record1 | null;
  e1rm: Record1 | null;
  volume: Record1 | null;
  /** Most reps at any load; the load it was done at is included. */
  reps: (Record1 & { loadKg: number | null }) | null;
}

const better = (cur: Record1 | null, value: number | null, date: IsoDate): Record1 | null =>
  value != null && (cur == null || value > cur.value) ? { value, date } : cur;

export function records(stats: readonly EntryStat[]): Records {
  const sorted = [...stats].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  let weight: Record1 | null = null;
  let e1rm: Record1 | null = null;
  let volume: Record1 | null = null;
  let reps: Records['reps'] = null;
  for (const s of sorted) {
    weight = better(weight, s.topLoadKg, s.date);
    e1rm = better(e1rm, s.bestE1rm == null ? null : round1(s.bestE1rm), s.date);
    volume = s.volumeKg > 0 ? better(volume, s.volumeKg, s.date) : volume;
    for (const [k, r] of Object.entries(s.bestRepsByLoad)) {
      const load = Number(k);
      if (!reps || r > reps.value || (r === reps.value && load > (reps.loadKg ?? -1))) reps = { value: r, date: s.date, loadKg: load };
    }
    if (Object.keys(s.bestRepsByLoad).length === 0 && s.bestReps != null && (!reps || s.bestReps > reps.value)) reps = { value: s.bestReps, date: s.date, loadKg: null };
  }
  return { weight, e1rm, volume, reps };
}

export interface RepRecord {
  loadKg: number;
  reps: number;
  date: IsoDate;
}

/** Your best reps at every load you have used, heaviest first. The date is when that best was first reached. */
export function repRecords(stats: readonly EntryStat[]): RepRecord[] {
  const best = new Map<number, RepRecord>();
  for (const s of [...stats].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))) {
    for (const [k, r] of Object.entries(s.bestRepsByLoad)) {
      const load = Number(k);
      const cur = best.get(load);
      if (!cur || r > cur.reps) best.set(load, { loadKg: load, reps: r, date: s.date });
    }
  }
  return [...best.values()].sort((a, b) => b.loadKg - a.loadKg);
}

// ---------- list rows ----------

/** "62.5 kg × 10", or "12 reps" / "45 s" / "200 m" when there is no load. Null when nothing was logged. */
export function lastTopLine(stat: Pick<EntryStat, 'topLoadKg' | 'bestReps' | 'bestRepsByLoad'>, ex: Pick<Exercise, 'measure'>): string | null {
  if (stat.topLoadKg != null && ex.measure === 'reps') {
    const reps = stat.bestRepsByLoad[String(Math.round(stat.topLoadKg * 100) / 100)];
    return reps != null ? `${formatKg(stat.topLoadKg)} kg × ${reps}` : `${formatKg(stat.topLoadKg)} kg`;
  }
  if (stat.bestReps == null) return null;
  return ex.measure === 'time_s' ? `${stat.bestReps} s` : ex.measure === 'distance_m' ? `${stat.bestReps} m` : `${stat.bestReps} reps`;
}

/** The last 8 session values for a sparkline, oldest first. */
export function sparkValues(stats: readonly Pick<EntryStat, 'date' | 'bestE1rm' | 'bestReps' | 'entryId'>[], count = 8): number[] {
  return [...stats]
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .map((s) => s.bestE1rm ?? s.bestReps)
    .filter((v): v is number => v != null)
    .slice(-count)
    .map(round1);
}
