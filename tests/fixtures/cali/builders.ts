// Fixture builders for calisthenics tests (calisthenics brief Appendix C). Pure: fixed dates, deterministic ids, the seed
// through caliSeed.ts. `history(...)` builds the CaliHistory index the domain takes; `saveFixture` writes the same sessions
// to a database through the repo (used by data tests and the gym regression test).
import { DEFAULT_KIT, KIT_BY_ID, TEST_BY_ID } from '@/data/caliSeed';
import type { GymDB } from '@/data/db';
import type { Repo } from '@/data/repo';
import { compareEntries, testResultOf, type CaliEntry, type CaliHistory } from '@/domain/cali/history';
import type { CaliFocus, IsoDate, IsoDateTime, KitItemId, KitState, Session, SessionFormat, SetRow, StepOverrides, TestResult } from '@/types';

// ---------- kit ----------
/** A kit with these items (floor is always added). With no items: the default kit (floor, wall). */
export function kit(...items: KitItemId[]): KitState {
  if (items.length === 0) return { ...DEFAULT_KIT, items: [...DEFAULT_KIT.items] };
  for (const id of items) if (!KIT_BY_ID.has(id)) throw new Error(`kit(): unknown kit item "${id}"`);
  return { items: [...new Set<KitItemId>(['floor', ...items])], bands: [], addedWeightsKg: [] };
}

// ---------- entry specs ----------
export interface SetSpec {
  reps: number | null;
  seconds?: number;
  side?: 'l' | 'r';
  weightKg: number | null;
  band?: string;
  formBroke?: boolean;
  gtg?: boolean;
  type?: SetRow['type'];
  /** Only for gtg(): when the set was done. */
  at?: IsoDateTime;
}
export interface EntrySpec {
  exerciseId: string;
  sets: SetSpec[];
  testId?: string;
  ladderId?: string;
  group?: string;
}
interface SetOpts {
  band?: string;
  addedKg?: number;
  formBroke?: boolean[];
}
type Sided = { l: number[]; r: number[] };

function build(exerciseId: string, values: number[] | Sided, unit: 'reps' | 'seconds', opts: SetOpts = {}): EntrySpec {
  const one = (v: number, i: number, side?: 'l' | 'r'): SetSpec => ({
    reps: unit === 'reps' ? v : null,
    ...(unit === 'seconds' ? { seconds: v } : {}),
    ...(side ? { side } : {}),
    weightKg: opts.addedKg ?? null,
    ...(opts.band ? { band: opts.band } : {}),
    ...(opts.formBroke?.[i] ? { formBroke: true } : {}),
  });
  const sets = Array.isArray(values)
    ? values.map((v, i) => one(v, i))
    : values.l.flatMap((v, i) => [one(v, i, 'l'), ...(values.r[i] != null ? [one(values.r[i], i, 'r')] : [])]);
  return { exerciseId, sets };
}

/** Working sets of reps: `reps('push_up', [15, 15, 14])`, per side with `{ l: [...], r: [...] }`. */
export const reps = (exerciseId: string, values: number[] | Sided, opts?: SetOpts): EntrySpec => build(exerciseId, values, 'reps', opts);
/** Working holds in seconds: `hold('tuck_l_sit', [14, 12, 11])`. */
export const hold = (exerciseId: string, values: number[] | Sided, opts?: SetOpts): EntrySpec => build(exerciseId, values, 'seconds', opts);

/** One level test result, as the one working set of a test entry: `test('t_push_up', 9)`. For a highest-step test pass the step reached. */
export function test(testId: string, value: number, stepExerciseId?: string): EntrySpec {
  const t = TEST_BY_ID.get(testId);
  if (!t) throw new Error(`test(): unknown test "${testId}"`);
  const exerciseId = stepExerciseId ?? t.exerciseId;
  if (!exerciseId) throw new Error(`test(): "${testId}" is a highest-step test; pass the step reached`);
  const spec = t.kind === 'max_hold' ? hold(exerciseId, [value]) : reps(exerciseId, [value]);
  return { ...spec, testId, ...(t.ladderId ? { ladderId: t.ladderId } : {}) };
}

// ---------- sessions ----------
export interface FixtureSession {
  id: string;
  date: IsoDate;
  startedAt: IsoDateTime;
  focus: CaliFocus;
  format?: SessionFormat;
  plan?: { planId: string; planSessionKey?: string; blockNumber?: number; blockWeek?: number };
  entries: EntrySpec[];
}

let seq = 0;
/** Deterministic ids, in the shape newId() gives (a UUID). Reset between tests with resetIds(). */
export function fixtureId(): string {
  seq += 1;
  return `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`;
}
export function resetIds(): void {
  seq = 0;
}

/** A finished calisthenics workout on `date` at 18:00 (or `opts.time`, 'HH:MM'). */
export function caliSession(date: IsoDate, focus: CaliFocus, entries: EntrySpec[], opts: { format?: SessionFormat; plan?: FixtureSession['plan']; time?: string } = {}): FixtureSession {
  return {
    id: fixtureId(),
    date,
    startedAt: `${date}T${opts.time ?? '18:00'}:00+05:30` as IsoDateTime,
    focus,
    ...(opts.format ? { format: opts.format } : {}),
    ...(opts.plan ? { plan: opts.plan } : {}),
    entries,
  };
}

/** One grease-the-groove set at a time of day: `gtg('pull_up', '2026-12-01T09:00', 3)`. A one-set 'gtg' workout. */
export function gtg(exerciseId: string, when: string, repCount: number): FixtureSession {
  const date = when.slice(0, 10) as IsoDate;
  const startedAt = `${when}:00+05:30` as IsoDateTime;
  return {
    id: fixtureId(),
    date,
    startedAt,
    focus: 'gtg',
    entries: [{ exerciseId, sets: [{ reps: repCount, weightKg: null, gtg: true, at: startedAt }] }],
  };
}

// ---------- rows ----------
export interface FixtureRows {
  session: Session;
  entries: CaliEntry[];
}

/** The rows a fixture session would be stored as. */
export function rowsOf(f: FixtureSession): FixtureRows {
  const session: Session = {
    id: f.id,
    day: 'cali',
    startedAt: f.startedAt,
    endedAt: f.startedAt.replace(/T(\d\d)/, (_m, h: string) => `T${String(Math.min(23, Number(h) + 1)).padStart(2, '0')}`) as IsoDateTime,
    status: 'finished',
    isDeload: false,
    caliFocus: f.focus,
    ...(f.format ? { format: f.format } : {}),
    ...(f.plan ?? {}),
  };
  const entries: CaliEntry[] = f.entries.map((spec, order) => {
    const entryId = fixtureId();
    const sets: SetRow[] = spec.sets.map((s, i) => ({
      id: fixtureId(),
      entryId,
      order: i,
      type: s.type ?? 'working',
      typeSource: 'manual',
      weightKg: s.weightKg,
      reps: s.reps,
      ...(s.seconds != null ? { seconds: s.seconds } : {}),
      ...(s.side ? { side: s.side } : {}),
      ...(s.band ? { band: s.band } : {}),
      ...(s.formBroke ? { formBroke: true } : {}),
      ...(s.gtg ? { gtg: true } : {}),
      completedAt: s.at ?? f.startedAt,
    }));
    return {
      id: entryId,
      sessionId: f.id,
      exerciseId: spec.exerciseId,
      order,
      date: f.date,
      ...(spec.testId ? { testId: spec.testId } : {}),
      ...(spec.ladderId ? { ladderId: spec.ladderId } : {}),
      ...(spec.group ? { group: spec.group } : {}),
      sets,
    };
  });
  return { session, entries };
}

/** The CaliHistory index the domain functions take, built the same way repo.cali.buildCaliHistory builds it. */
export function history(...sessions: (FixtureSession | FixtureRows)[]): CaliHistory;
export function history(opts: { stepOverrides: StepOverrides }, ...sessions: (FixtureSession | FixtureRows)[]): CaliHistory;
export function history(...args: unknown[]): CaliHistory {
  const first = args[0] as { stepOverrides?: StepOverrides } | undefined;
  const stepOverrides = first && 'stepOverrides' in first ? (args.shift() as { stepOverrides: StepOverrides }).stepOverrides : {};
  const all = (args as (FixtureSession | FixtureRows)[]).map((s) => ('session' in s ? s : rowsOf(s)));
  const rows = all
    .flatMap(({ session, entries }) => entries.filter((e) => e.sets.length > 0).map((e) => ({ ...e, startedAt: session.startedAt })))
    .sort(compareEntries);
  const entriesByExercise = new Map<string, CaliEntry[]>();
  const tests: TestResult[] = [];
  for (const { startedAt: _s, ...row } of rows) {
    const list = entriesByExercise.get(row.exerciseId);
    if (list) list.push(row);
    else entriesByExercise.set(row.exerciseId, [row]);
    const t = row.testId ? TEST_BY_ID.get(row.testId) : undefined;
    if (t) {
      const r = testResultOf(row, row.sets, t.kind);
      if (r) tests.push(r);
    }
  }
  tests.reverse();
  const sessions = all.map((a) => a.session).sort((a, b) => (Date.parse(a.startedAt) < Date.parse(b.startedAt) ? -1 : 1));
  return { sessions, entriesByExercise, tests, stepOverrides };
}

/** The local time written in an IsoDateTime (its offset is ignored), so dates never move with the machine's time zone. */
function localDate(t: string): Date {
  const [y, mo, d, h, mi] = t.match(/\d+/g)!.map(Number);
  return new Date(y, mo - 1, d, h, mi);
}

/**
 * Writes fixture sessions through the repo, as the app would log them: start the 'cali' workout, log each set, set the
 * entry fields, finish (which runs the warm-up rule and rebuilds stats). Returns the stored session ids in order.
 */
export async function saveFixture(db: GymDB, repo: Repo, ...sessions: FixtureSession[]): Promise<string[]> {
  const ids: string[] = [];
  for (const f of sessions) {
    const start = localDate(f.startedAt);
    const extra = { ...(f.format ? { format: f.format } : {}), ...(f.plan ?? {}) };
    const id = await repo.cali.startCaliSession(f.focus, f.entries.map((e) => e.exerciseId), start, extra);
    // A transition's "finish with" entry may be added at start (C2); fixtures log only the entries they list.
    const entries = (await db.entries.where('sessionId').equals(id).sortBy('order')).filter((e) => !e.transitionOf);
    for (const [i, spec] of f.entries.entries()) {
      const fields = { ...(spec.testId ? { testId: spec.testId } : {}), ...(spec.ladderId ? { ladderId: spec.ladderId } : {}), ...(spec.group ? { group: spec.group } : {}) };
      if (Object.keys(fields).length > 0) await db.entries.update(entries[i].id, fields);
      for (const [k, s] of spec.sets.entries()) {
        await repo.logSet(
          entries[i].id,
          { type: s.type ?? 'working', typeSource: 'manual', weightKg: s.weightKg, reps: s.reps, seconds: s.seconds, side: s.side, band: s.band, formBroke: s.formBroke, gtg: s.gtg },
          new Date(start.getTime() + (k + 1) * 60_000),
        );
      }
    }
    await repo.finishSession(id, new Date(start.getTime() + 60 * 60_000));
    ids.push(id);
  }
  return ids;
}
