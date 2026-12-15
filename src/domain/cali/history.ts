// The read-only history index the calisthenics domain functions take (calisthenics brief 4.2). Built in one pass by
// repo.cali.buildCaliHistory; the domain never reads the database itself.
import type { Entry, IsoDate, Session, SetRow, StepOverrides, TestResult } from '@/types';

/** An entry with its sets, in set order. */
export interface CaliEntry extends Entry {
  sets: SetRow[];
}

export interface CaliHistory {
  /** Finished workouts that hold at least one calisthenics exercise with sets: every 'cali' workout, plus gym workouts with shared exercises (push-ups, pull-ups…). */
  sessions: Session[];
  /** Per exercise (calisthenics and shared ones only), entries with at least one set, oldest first: by date, then workout start, then order. */
  entriesByExercise: Map<string, CaliEntry[]>;
  /** Level test results, latest first. */
  tests: TestResult[];
  stepOverrides: StepOverrides;
}

/** Oldest first: by date, then by when the workout started, then by the entry's place in it. */
export function compareEntries(a: Pick<Entry, 'date' | 'order'> & { startedAt: string }, b: Pick<Entry, 'date' | 'order'> & { startedAt: string }): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (a.startedAt !== b.startedAt) return Date.parse(a.startedAt) < Date.parse(b.startedAt) ? -1 : 1;
  return a.order - b.order;
}

/**
 * A level test result from a test entry (calisthenics spec 13.3): its one working set holds the reps or seconds; for a
 * highest-step test the entry's exercise is the step reached and the set holds the reps done. Null when there is no working set.
 */
export function testResultOf(
  entry: Pick<Entry, 'testId' | 'exerciseId' | 'date' | 'sessionId'>,
  sets: readonly Pick<SetRow, 'type' | 'reps' | 'seconds'>[],
  kind: 'max_reps' | 'max_hold' | 'highest_step',
): TestResult | null {
  if (!entry.testId) return null;
  const work = sets.filter((s) => s.type === 'working' || s.type === 'failure');
  if (work.length === 0) return null;
  const valueOf = (s: Pick<SetRow, 'reps' | 'seconds'>) => (kind === 'max_hold' ? s.seconds ?? 0 : s.reps ?? 0);
  const value = Math.max(...work.map(valueOf));
  return {
    testId: entry.testId,
    date: entry.date as IsoDate,
    sessionId: entry.sessionId,
    value,
    ...(kind === 'highest_step' ? { stepExerciseId: entry.exerciseId } : {}),
  };
}
