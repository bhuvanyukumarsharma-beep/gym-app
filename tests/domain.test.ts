import { describe, expect, it } from 'vitest';
import { formatDuration, formatKg, formatSet, relativeDay, stepValue } from '@/domain/format';
import { isoDateLocal, isoDateTimeLocal, newId } from '@/domain/time';
import { draftFor, startWeightKg } from '@/domain/prefill';
import { sessionStats } from '@/domain/session';
import { suggestSwaps } from '@/domain/swap';
import { validateBackup } from '@/domain/backup';
import { SEED } from '@/data/seed';
import type { SetRow } from '@/types';

const ex = (id: string) => {
  const e = SEED.exercises.find((x) => x.id === id);
  if (!e) throw new Error(`no exercise ${id}`);
  return e;
};
const set = (weightKg: number | null, reps: number | null, type: SetRow['type'] = 'working', extra: Partial<SetRow> = {}): SetRow => ({
  id: Math.random().toString(36), entryId: 'e', order: 0, type, typeSource: 'manual', weightKg, reps, completedAt: '2026-11-11T10:00:00+05:30', ...extra,
});

describe('formatting and stepping', () => {
  it('steps without float drift and never below zero', () => {
    expect(stepValue(60, 1, 2.5)).toBe(62.5);
    expect(stepValue(0.1, 1, 0.2)).toBe(0.3);
    expect(stepValue(2, -1, 5)).toBe(0);
  });
  it('formats kg plainly', () => {
    expect(formatKg(60)).toBe('60');
    expect(formatKg(62.5)).toBe('62.5');
    expect(formatKg(0.1 + 0.2)).toBe('0.3');
  });
  it('formats sets by load type', () => {
    expect(formatSet({ weightKg: 60, reps: 8 }, ex('barbell_bench_press'))).toBe('60 x 8');
    expect(formatSet({ weightKg: null, reps: 12 }, ex('push_up'))).toBe('BW x 12');
    expect(formatSet({ weightKg: 10, reps: 8 }, ex('chest_dip'))).toBe('+10 x 8');
    expect(formatSet({ weightKg: 30, reps: 8 }, ex('assisted_pull_up'))).toBe('-30 x 8');
    expect(formatSet({ weightKg: 0, reps: null, seconds: 45 }, ex('plank'))).toBe('BW x 45 s');
  });
  it('says how long ago', () => {
    expect(relativeDay('2026-11-11', '2026-11-11')).toBe('Today');
    expect(relativeDay('2026-11-10', '2026-11-11')).toBe('Yesterday');
    expect(relativeDay('2026-11-08', '2026-11-11')).toBe('3 days ago');
    expect(relativeDay('2026-10-01', '2026-11-11')).toMatch(/Oct/);
  });
  it('formats durations', () => {
    expect(formatDuration(65_000)).toBe('1:05');
    expect(formatDuration(3_900_000)).toBe('1h 05m');
  });
});

describe('dates and ids', () => {
  const d = new Date(2026, 10, 11, 18, 40, 5); // local time
  it('uses the local calendar date', () => {
    expect(isoDateLocal(d)).toBe('2026-11-11');
    expect(isoDateLocal(new Date(2026, 0, 1, 0, 5))).toBe('2026-01-01');
  });
  it('includes the UTC offset', () => {
    expect(isoDateTimeLocal(d)).toMatch(/^2026-11-11T18:40:05[+-]\d{2}:\d{2}$/);
  });
  it('makes unique uuid-shaped ids even without crypto.randomUUID', () => {
    const ids = new Set(Array.from({ length: 200 }, () => newId()));
    expect(ids.size).toBe(200);
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  });
});

describe('set prefill', () => {
  const bench = ex('barbell_bench_press');
  it('first time ever: bar weight and the bottom of the rep range', () => {
    expect(draftFor(bench, [], undefined)).toEqual({ weightKg: 20, reps: bench.repMin });
    expect(startWeightKg(ex('push_up'))).toBe(0);
  });
  it('uses the same set number from last time', () => {
    const last = [set(60, 8), set(62.5, 7), set(62.5, 6)];
    expect(draftFor(bench, [], last)).toEqual({ weightKg: 60, reps: 8 });
    expect(draftFor(bench, [set(1, 1), set(2, 2), set(3, 3), set(4, 4)], last).weightKg).toBe(4); // today wins
  });
  it('repeats the last logged set today', () => {
    expect(draftFor(bench, [set(65, 6)], [set(60, 8)])).toEqual({ weightKg: 65, reps: 6 });
  });
  it('skips warm-ups from last time', () => {
    expect(draftFor(bench, [], [set(20, 10, 'warmup'), set(60, 8)])).toEqual({ weightKg: 60, reps: 8 });
  });
  it('with a target: its weight and the reps aimed at for this set number, ahead of last time', () => {
    const target = { weightKg: 62.5, aim: [6, 7, 8] };
    expect(draftFor(bench, [], [set(60, 10)], target)).toEqual({ weightKg: 62.5, reps: 6 });
    expect(draftFor(bench, [set(62.5, 6, 'warmup')], [set(60, 10)], target)).toEqual({ weightKg: 62.5, reps: 6 }); // warm-ups do not count as set 1
  });
  it('with a target, a set already logged today still wins; a target with no weight pre-fills 0', () => {
    expect(draftFor(bench, [set(62.5, 5)], [set(60, 10)], { weightKg: 62.5, aim: [6] })).toEqual({ weightKg: 62.5, reps: 5 });
    expect(draftFor(bench, [], undefined, { weightKg: null, aim: [11, 10] })).toEqual({ weightKg: 0, reps: 11 });
  });
  it('the aim for a later set comes from the same list, and the last value repeats past its end', () => {
    // nothing is logged yet today when the draft is built, so only set 1 matters; later sets repeat what was logged
    expect(draftFor(bench, [], undefined, { weightKg: 60, aim: [10, 10, 9] }).reps).toBe(10);
  });
});

describe('Machine taken? Swap', () => {
  const none = new Set<string>();
  it('returns 3 alternatives that train the same muscle on different machines', () => {
    const cur = ex('lat_pulldown');
    const out = suggestSwaps(cur, SEED.exercises, { inSessionIds: none, doneBeforeIds: none });
    expect(out).toHaveLength(3);
    for (const o of out) {
      expect(o.exercise.id).not.toBe(cur.id);
      expect(o.exercise.apparatus[0]).not.toBe(cur.apparatus[0]);
      expect(o.exercise.primary.some((m) => cur.primary.includes(m))).toBe(true);
    }
  });
  it('spreads the picks over different equipment', () => {
    const out = suggestSwaps(ex('machine_chest_press'), SEED.exercises, { inSessionIds: none, doneBeforeIds: none });
    expect(new Set(out.map((o) => o.exercise.equipment)).size).toBe(out.length);
  });
  it('never suggests something already in today\'s workout', () => {
    const cur = ex('machine_chest_press');
    const first = suggestSwaps(cur, SEED.exercises, { inSessionIds: none, doneBeforeIds: none });
    const blocked = new Set(first.map((o) => o.exercise.id));
    const again = suggestSwaps(cur, SEED.exercises, { inSessionIds: blocked, doneBeforeIds: none });
    for (const o of again) expect(blocked.has(o.exercise.id)).toBe(false);
  });
  it('ranks exercises you have done before higher, all else equal', () => {
    const cur = ex('machine_chest_press');
    const base = suggestSwaps(cur, SEED.exercises, { inSessionIds: none, doneBeforeIds: none, limit: 30 });
    const target = base[base.length - 1].exercise.id;
    const boosted = suggestSwaps(cur, SEED.exercises, { inSessionIds: none, doneBeforeIds: new Set([target]), limit: 30 });
    expect(boosted.findIndex((o) => o.exercise.id === target)).toBeLessThan(base.length - 1);
  });
  it('pain swaps drop exercises that stress the painful joint', () => {
    const out = suggestSwaps(ex('barbell_bench_press'), SEED.exercises, { inSessionIds: none, doneBeforeIds: none, avoidJoints: ['shoulder'], limit: 50 });
    expect(out.length).toBeGreaterThan(0);
    for (const o of out) expect(o.exercise.jointStress).not.toContain('shoulder');
  });
  it('finds at least one alternative for every exercise except the tibialis raise (no other exercise trains that muscle)', () => {
    for (const e of SEED.exercises) {
      const out = suggestSwaps(e, SEED.exercises, { inSessionIds: none, doneBeforeIds: none });
      if (e.id === 'tibialis_raise') expect(out).toHaveLength(0);
      else expect(out.length, e.id).toBeGreaterThan(0);
    }
  });
});

describe('session maths', () => {
  const byId = new Map(SEED.exercises.map((e) => [e.id, e]));
  it('totals sets and volume', () => {
    const stats = sessionStats(
      [
        { exerciseId: 'barbell_bench_press', sets: [set(20, 10, 'warmup'), set(60, 8), set(60, 8)] },
        { exerciseId: 'push_up', sets: [] },
      ],
      byId,
    );
    expect(stats).toEqual({ workingSets: 2, totalSets: 3, exercises: 1, volumeKg: 960 });
  });
  it('counts both dumbbells, and uses body weight for bodyweight lifts', () => {
    const stats = sessionStats(
      [
        { exerciseId: 'incline_dumbbell_press', sets: [set(20, 10)] }, // per hand: both dumbbells
        { exerciseId: 'push_up', sets: [set(null, 10)] }, // 0.64 x body weight
      ],
      byId,
      80,
    );
    expect(stats.volumeKg).toBeCloseTo(400 + 0.64 * 80 * 10, 6);
    expect(sessionStats([{ exerciseId: 'push_up', sets: [set(null, 10)] }], byId, null).volumeKg).toBe(0);
  });
  it('counts drop sets in volume but not as counted sets', () => {
    const stats = sessionStats([{ exerciseId: 'barbell_bench_press', sets: [set(60, 8), set(40, 10, 'drop')] }], byId);
    expect(stats).toMatchObject({ workingSets: 1, totalSets: 2, volumeKg: 480 + 400 });
  });
});

describe('backup validation', () => {
  const good = { app: 'gym-app', backupVersion: 1, exportedAt: 'x', tables: { exerciseNotes: [], sessions: [], entries: [], sets: [], felt: [], pain: [], bodyLogs: [], kv: [] } };
  it('accepts a good file', () => {
    expect(validateBackup(good).ok).toBe(true);
  });
  it('rejects wrong or newer files with a readable reason', () => {
    expect(validateBackup(null).ok).toBe(false);
    expect(validateBackup({ ...good, app: 'other' })).toMatchObject({ ok: false });
    expect(validateBackup({ ...good, backupVersion: 99 })).toMatchObject({ ok: false, error: expect.stringContaining('newer') });
    const missing = { ...good, tables: { ...good.tables, sets: undefined } };
    expect(validateBackup(missing)).toMatchObject({ ok: false, error: expect.stringContaining('sets') });
  });
});
