// The read-only history index the calisthenics domain functions take (calisthenics brief 4.2). Built in one pass by
// repo.cali.buildCaliHistory; the domain never reads the database itself.
import type { Entry, IsoDate, LevelTest, Session, SetRow, StepOverrides, TestResult } from '@/types';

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

/**
 * Builds the CaliHistory index from raw rows (repo.cali.buildCaliHistory and the stats pass share it): finished workouts up to
 * `today`, entries with sets of the exercises in `caliIds`, oldest first; test results latest first.
 */
export function indexHistory(input: {
  sessions: readonly Session[];
  entries: readonly Entry[];
  sets: readonly SetRow[];
  caliIds: ReadonlySet<string>;
  stepOverrides: StepOverrides;
  today: IsoDate;
  testById: ReadonlyMap<string, Pick<LevelTest, 'kind'>>;
}): CaliHistory {
  const sessionById = new Map(input.sessions.filter((s) => s.status === 'finished').map((s) => [s.id, s]));
  const setsByEntry = new Map<string, SetRow[]>();
  for (const s of input.sets) {
    const list = setsByEntry.get(s.entryId);
    if (list) list.push(s);
    else setsByEntry.set(s.entryId, [s]);
  }
  const rows: (CaliEntry & { startedAt: string })[] = [];
  for (const e of input.entries) {
    const session = sessionById.get(e.sessionId);
    if (!session || e.date > input.today || !input.caliIds.has(e.exerciseId)) continue;
    const own = setsByEntry.get(e.id);
    if (!own || own.length === 0) continue;
    rows.push({ ...e, sets: [...own].sort((a, b) => a.order - b.order), startedAt: session.startedAt });
  }
  rows.sort(compareEntries);
  const entriesByExercise = new Map<string, CaliEntry[]>();
  const usedSessions = new Set<string>();
  const tests: TestResult[] = [];
  for (const { startedAt: _s, ...row } of rows) {
    usedSessions.add(row.sessionId);
    const list = entriesByExercise.get(row.exerciseId);
    if (list) list.push(row);
    else entriesByExercise.set(row.exerciseId, [row]);
    const test = row.testId ? input.testById.get(row.testId) : undefined;
    if (test) {
      const result = testResultOf(row, row.sets, test.kind);
      if (result) tests.push(result);
    }
  }
  tests.reverse();
  const sessions = [...sessionById.values()].filter((s) => usedSessions.has(s.id)).sort((a, b) => (Date.parse(a.startedAt) < Date.parse(b.startedAt) ? -1 : 1));
  return { sessions, entriesByExercise, tests, stepOverrides: input.stepOverrides };
}

/**
 * The history as it stood around one workout: everything that started before it, plus the workout itself when `including`.
 * The summary compares the two ("40% → 60%"), also for an old workout opened from History.
 */
export function historyAround(h: CaliHistory, session: Pick<Session, 'id' | 'startedAt'>, including: boolean): CaliHistory {
  const t = Date.parse(session.startedAt);
  const keep = new Set(h.sessions.filter((s) => Date.parse(s.startedAt) < t || (including && s.id === session.id)).map((s) => s.id));
  const entriesByExercise = new Map<string, CaliEntry[]>();
  for (const [id, list] of h.entriesByExercise) {
    const kept = list.filter((e) => keep.has(e.sessionId));
    if (kept.length > 0) entriesByExercise.set(id, kept);
  }
  return { ...h, sessions: h.sessions.filter((s) => keep.has(s.id)), entriesByExercise, tests: h.tests.filter((x) => keep.has(x.sessionId)) };
}
