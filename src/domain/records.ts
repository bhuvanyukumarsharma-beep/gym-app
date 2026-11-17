// The PR wall (spec 7.6): one card per trained exercise with its records. Built from the stored entry statistics, so it reads the same
// prFlags and the same record functions as the workout summary badge and cannot disagree with it.
import { daysBetween } from './chart';
import { records as recordsOf } from './chart';
import type { EntryStat, Exercise, IsoDate } from '@/types';

/** A record is "new" for this many days after the workout that set it. */
export const NEW_RECORD_DAYS = 14;

export interface RecordCard {
  exerciseId: string;
  /** Heaviest set (kg). Null for time, distance and bodyweight-only exercises with no load. */
  heaviest: { kg: number; date: IsoDate } | null;
  /** Best estimated 1RM (kg), warm-ups and sets above 10 reps never count (the stored stat rule). */
  e1rm: { kg: number; date: IsoDate } | null;
  /** Most reps (or seconds, metres) in one set at the heaviest weight you have used. */
  reps: { value: number; loadKg: number | null; date: IsoDate } | null;
  /** The date of the newest record: the latest workout that set one (the summary's "New best"), else the first workout. */
  latestRecord: IsoDate;
  /** True when a workout in the last NEW_RECORD_DAYS days set a record, exactly as the summary badge says. */
  isNew: boolean;
  workouts: number;
}

/**
 * One card per exercise with stats, newest record first (ties by name). `exercises` gives the names for sorting; an exercise
 * that is missing from it is still listed.
 */
export function buildRecordCards(stats: readonly EntryStat[], exercises: ReadonlyMap<string, Pick<Exercise, 'name' | 'measure'>>, today: IsoDate): RecordCard[] {
  const by = new Map<string, EntryStat[]>();
  for (const s of stats) if (s.date <= today) by.set(s.exerciseId, [...(by.get(s.exerciseId) ?? []), s]);
  const cards: RecordCard[] = [];
  for (const [exerciseId, list] of by) {
    const sorted = [...list].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const r = recordsOf(sorted);
    const flagged = sorted.filter((s) => s.prFlags.length > 0);
    const heaviestKg = r.weight?.value ?? null;
    // Most reps at the heaviest weight used: read from the per-load best reps, first date that best was reached.
    let reps: RecordCard['reps'] = null;
    if (heaviestKg != null) {
      for (const s of sorted) {
        const n = s.bestRepsByLoad[String(Math.round(heaviestKg * 100) / 100)];
        if (n != null && (!reps || n > reps.value)) reps = { value: n, loadKg: heaviestKg, date: s.date };
      }
    }
    if (!reps) {
      const loadless = sorted.reduce<RecordCard['reps']>((best, s) => (s.bestReps != null && (!best || s.bestReps > best.value) ? { value: s.bestReps, loadKg: null, date: s.date } : best), null);
      reps = loadless;
    }
    cards.push({
      exerciseId,
      heaviest: r.weight ? { kg: r.weight.value, date: r.weight.date } : null,
      e1rm: r.e1rm ? { kg: r.e1rm.value, date: r.e1rm.date } : null,
      reps,
      latestRecord: flagged.length > 0 ? flagged[flagged.length - 1].date : sorted[0].date,
      isNew: flagged.some((s) => daysBetween(s.date, today) <= NEW_RECORD_DAYS && daysBetween(s.date, today) >= 0),
      workouts: sorted.length,
    });
  }
  const name = (id: string) => exercises.get(id)?.name ?? id;
  return cards.sort((a, b) => (a.latestRecord < b.latestRecord ? 1 : a.latestRecord > b.latestRecord ? -1 : name(a.exerciseId).localeCompare(name(b.exerciseId))));
}
