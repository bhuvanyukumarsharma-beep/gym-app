import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { GymDB } from '@/data/db';
import { createRepo, type Repo } from '@/data/repo';
import { STATS_VERSION } from '@/domain/constants';
import type { ExerciseForm } from '@/domain/exercises';
import type { EntryStat } from '@/types';

let n = 0;
let db: GymDB;
let repo: Repo;

beforeEach(async () => {
  db = new GymDB(`stats-${++n}`);
  repo = createRepo(db);
  await repo.init();
});

const at = (h: number, m = 0, day = 11) => new Date(2026, 10, day, h, m);
const date = (day: number) => `2026-11-${String(day).padStart(2, '0')}`;
const BENCH = 'barbell_bench_press';

/** A finished workout on Nov `day` 2026 with one exercise and these (weight, reps) sets. */
async function workout(day: number, exerciseId: string, sets: [number | null, number][], kind: 'push' | 'pull' = 'push') {
  const id = await repo.startSession(kind, [exerciseId], at(18, 0, day));
  const [e] = await db.entries.where('sessionId').equals(id).toArray();
  const setIds: string[] = [];
  for (const [w, r] of sets) setIds.push(await repo.logSet(e.id, { weightKg: w, reps: r }, at(18, 5, day)));
  await repo.finishSession(id, at(19, 0, day));
  return { sessionId: id, entryId: e.id, setIds };
}
const byId = (rows: EntryStat[]) => [...rows].sort((a, b) => (a.entryId < b.entryId ? -1 : 1));

describe('stats on finish', () => {
  it('works out stats for each exercise with sets, after the workout is finished', async () => {
    const id = await repo.startSession('push', [BENCH, 'pec_deck'], at(18));
    const entries = await db.entries.where('sessionId').equals(id).sortBy('order');
    await repo.logSet(entries[0].id, { weightKg: 60, reps: 8 }, at(18, 5));
    expect(await db.entryStats.count()).toBe(0); // nothing while the workout is open
    await repo.finishSession(id, at(19));
    const stats = await db.entryStats.toArray();
    expect(stats.map((s) => s.entryId)).toEqual([entries[0].id]); // pec deck had no sets
    expect(stats[0]).toMatchObject({ exerciseId: BENCH, date: '2026-11-11', workingSets: 1, topLoadKg: 60, volumeKg: 480, bestReps: 8, prFlags: [] });
    expect(stats[0].bestE1rm).toBeCloseTo(60 * (1 + 8 / 30), 6);
  });

  it('spec example: 60 x 10, 62.5 x 8, 62.5 x 10 give e1RM 80.0, 79.2, 83.3 and the right records', async () => {
    await workout(1, BENCH, [[60, 10]]);
    await workout(4, BENCH, [[62.5, 8]]);
    await workout(8, BENCH, [[62.5, 10]]);
    const stats = await repo.statsForExercise(BENCH);
    expect(stats.map((s) => s.date)).toEqual([date(1), date(4), date(8)]);
    expect(stats[0].bestE1rm).toBeCloseTo(80.0, 1);
    expect(stats[1].bestE1rm).toBeCloseTo(79.17, 2);
    expect(stats[2].bestE1rm).toBeCloseTo(83.33, 2);
    expect(stats.map((s) => s.prFlags)).toEqual([[], ['weight'], ['reps', 'e1rm', 'volume']]);
  });

  it('leaves out an automatic warm-up (the rule runs first)', async () => {
    await workout(1, BENCH, [[40, 10], [80, 5]]);
    const [s] = await repo.statsForExercise(BENCH);
    expect(s).toMatchObject({ workingSets: 1, topLoadKg: 80, volumeKg: 400 });
  });

  it('a stale workout finished at its last set also gets stats', async () => {
    const id = await repo.startSession('push', [BENCH], at(8, 0, 10));
    const [e] = await db.entries.where('sessionId').equals(id).toArray();
    await repo.logSet(e.id, { weightKg: 60, reps: 8 }, at(8, 5, 10));
    await repo.finishStale(id, at(20));
    expect(await db.entryStats.count()).toBe(1);
  });

  it('compares same-day workouts by start time', async () => {
    const first = await repo.startSession('push', [BENCH], at(9, 0, 5));
    const [e1] = await db.entries.where('sessionId').equals(first).toArray();
    await repo.logSet(e1.id, { weightKg: 60, reps: 8 }, at(9, 5, 5));
    await repo.finishSession(first, at(10, 0, 5));
    const second = await repo.startSession('push', [BENCH], at(18, 0, 5));
    const [e2] = await db.entries.where('sessionId').equals(second).toArray();
    await repo.logSet(e2.id, { weightKg: 65, reps: 5 }, at(18, 5, 5));
    await repo.finishSession(second, at(19, 0, 5));
    const stats = await repo.statsForExercise(BENCH);
    expect(stats.find((s) => s.entryId === e1.id)?.prFlags).toEqual([]);
    expect(stats.find((s) => s.entryId === e2.id)?.prFlags).toContain('weight');
  });
});

describe('editing a past workout recomputes the stats', () => {
  it('changing a set\'s weight changes that stat and a later workout\'s flags', async () => {
    const w1 = await workout(1, BENCH, [[60, 10]]);
    await workout(4, BENCH, [[62.5, 8]]);
    expect((await repo.statsForExercise(BENCH))[1].prFlags).toEqual(['weight']);

    await repo.updateSet(w1.setIds[0], { weightKg: 70 });
    const stats = await repo.statsForExercise(BENCH);
    expect(stats[0]).toMatchObject({ topLoadKg: 70, volumeKg: 700 });
    expect(stats[1].prFlags).toEqual([]); // 62.5 no longer beats 70
  });

  it('adding a set to a past workout changes its stat and later flags', async () => {
    const w1 = await workout(1, BENCH, [[60, 10]]);
    await workout(4, BENCH, [[62.5, 8]]);
    await repo.logSet(w1.entryId, { weightKg: 80, reps: 3 }, at(19, 30, 1));
    const stats = await repo.statsForExercise(BENCH);
    expect(stats[0]).toMatchObject({ topLoadKg: 80, workingSets: 2 });
    expect(stats[1].prFlags).toEqual([]);
  });

  it('deleting the last set removes the stat, and deleting a heavy set restores a later record', async () => {
    const w1 = await workout(1, BENCH, [[60, 10], [90, 1]]);
    await workout(4, BENCH, [[62.5, 8]]);
    expect((await repo.statsForExercise(BENCH))[1].prFlags).toEqual([]);
    await repo.deleteSet(w1.setIds[1]);
    expect((await repo.statsForExercise(BENCH))[1].prFlags).toContain('weight');
    await repo.deleteSet(w1.setIds[0]);
    const left = await repo.statsForExercise(BENCH);
    expect(left).toHaveLength(1);
    expect(left[0].prFlags).toEqual([]); // the 4 Nov workout is now the first
  });

  it('changing a set\'s type by hand changes the stats', async () => {
    const w1 = await workout(1, BENCH, [[60, 10], [80, 5]]);
    await repo.updateSet(w1.setIds[1], { type: 'drop' });
    const [s] = await repo.statsForExercise(BENCH);
    expect(s.topLoadKg).toBe(60); // a drop set is never the top load
    expect(s.workingSets).toBe(1);
    expect(s.volumeKg).toBe(600 + 400);
  });

  it('removing an exercise from a finished workout removes its stat', async () => {
    const w1 = await workout(1, BENCH, [[60, 10]]);
    await workout(4, BENCH, [[62.5, 8]]);
    await repo.removeEntry(w1.entryId);
    const stats = await repo.statsForExercise(BENCH);
    expect(stats).toHaveLength(1);
    expect(stats[0].prFlags).toEqual([]);
  });
});

describe('deleting a workout', () => {
  it('leaves no orphaned entries, sets or stats, and fixes later records', async () => {
    const w1 = await workout(1, BENCH, [[60, 10]]);
    await workout(4, BENCH, [[62.5, 8]]);
    const w3 = await workout(8, BENCH, [[62.5, 10]]);
    await repo.deleteSession(w1.sessionId);

    expect(await db.entries.where('sessionId').equals(w1.sessionId).count()).toBe(0);
    expect(await db.sets.where('entryId').equals(w1.entryId).count()).toBe(0);
    expect(await db.entryStats.get(w1.entryId)).toBeUndefined();
    const stats = await repo.statsForExercise(BENCH);
    expect(stats).toHaveLength(2);
    expect(stats[0].prFlags).toEqual([]); // 4 Nov is the first workout now
    expect(stats.find((s) => s.entryId === w3.entryId)?.prFlags).toEqual(['reps', 'e1rm', 'volume']);
  });

  it('discarding a workout with no sets leaves no stats behind', async () => {
    const id = await repo.startSession('push', [BENCH], at(18));
    await repo.finishSession(id, at(19)); // no sets: it is discarded
    expect(await db.entryStats.count()).toBe(0);
  });
});

describe('rebuilding', () => {
  async function history() {
    await workout(1, BENCH, [[60, 10]]);
    await workout(4, BENCH, [[62.5, 8], [62.5, 7]]);
    await workout(8, 'lat_pulldown', [[50, 10]], 'pull');
    await workout(9, BENCH, [[62.5, 10]]);
  }

  it('rebuildAllStats gives the same stats from the raw log', async () => {
    await history();
    const before = byId(await db.entryStats.toArray());
    await db.entryStats.clear();
    expect(await repo.rebuildAllStats()).toBe(4);
    expect(byId(await db.entryStats.toArray())).toEqual(before);
  });

  it('export -> wipe -> import gives identical stats', async () => {
    await history();
    const before = byId(await db.entryStats.toArray());
    const file = JSON.parse(JSON.stringify(await repo.exportBackup(at(20))));
    expect(file.tables.entryStats).toBeUndefined(); // stats are never exported
    await repo.wipe();
    expect(await db.entryStats.count()).toBe(0);
    expect((await repo.importBackup(file)).ok).toBe(true);
    expect(byId(await db.entryStats.toArray())).toEqual(before);
  });

  it('opening the app rebuilds stats once when the stats version is missing or old', async () => {
    await history();
    const before = byId(await db.entryStats.toArray());
    await db.entryStats.clear();
    await db.kv.put({ key: 'statsVersion', value: STATS_VERSION - 1 });
    await repo.init();
    expect(byId(await db.entryStats.toArray())).toEqual(before);
    expect((await db.kv.get('statsVersion'))?.value).toBe(STATS_VERSION);
    await db.entryStats.clear();
    await repo.init(); // same version: it does not rebuild again
    expect(await db.entryStats.count()).toBe(0);
  });
});

describe('what else changes the stats', () => {
  it('saving a body weight redoes bodyweight lifts from that date', async () => {
    await workout(4, 'push_up', [[null, 10]]);
    let [s] = await repo.statsForExercise('push_up');
    expect(s).toMatchObject({ topLoadKg: null, volumeKg: 0 });
    await repo.saveBodyWeight(80, at(20, 0, 4));
    [s] = await repo.statsForExercise('push_up');
    expect(s.topLoadKg).toBeCloseTo(0.64 * 80, 6);
    expect(s.volumeKg).toBeCloseTo(0.64 * 80 * 10, 6);
    await repo.saveBodyWeight(82, at(21, 0, 4)); // replaces that day's weight
    [s] = await repo.statsForExercise('push_up');
    expect(s.volumeKg).toBeCloseTo(0.64 * 82 * 10, 6);
  });

  it('a weight saved later does not change an earlier workout\'s stats', async () => {
    await repo.saveBodyWeight(80, at(9, 0, 2));
    await workout(4, 'push_up', [[null, 10]]);
    await repo.saveBodyWeight(90, at(9, 0, 20));
    const [s] = await repo.statsForExercise('push_up');
    expect(s.volumeKg).toBeCloseTo(0.64 * 80 * 10, 6); // uses the 80 kg weigh-in from 2 Nov
  });

  it('editing your own exercise redoes its stats', async () => {
    const form: ExerciseForm = {
      name: 'Cable Press Thing', day: 'push', equipment: 'dumbbell', category: 'isolation', measure: 'reps', unilateral: false,
      apparatus: ['dumbbells'], primary: ['chest_upper'], secondary: [], repMin: 10, repMax: 15, incrementKg: 2, jointStress: [], cue: '',
    };
    const res = await repo.createCustomExercise(form);
    if (!res.ok) throw new Error('create failed');
    await workout(4, res.id, [[20, 10]]);
    expect((await repo.statsForExercise(res.id))[0].volumeKg).toBe(400); // dumbbells: both hands
    await repo.updateCustomExercise(res.id, { ...form, equipment: 'barbell', apparatus: ['barbell'] });
    expect((await repo.statsForExercise(res.id))[0].volumeKg).toBe(200);
  });
});

describe('queries for the progress screens', () => {
  it('statsBetween returns the stats from one date to another, inclusive', async () => {
    await workout(1, BENCH, [[60, 10]]);
    await workout(4, BENCH, [[62.5, 8]]);
    await workout(8, 'lat_pulldown', [[50, 10]], 'pull');
    expect((await repo.statsBetween(date(4), date(8))).map((s) => s.date).sort()).toEqual([date(4), date(8)]);
    expect(await repo.statsBetween(date(20), date(30))).toEqual([]);
  });

  it('liftSummaries reads the stats: best and latest e1RM, heaviest load, trend', async () => {
    await workout(1, BENCH, [[60, 8]]);
    await workout(8, BENCH, [[62.5, 8]]);
    await workout(15, BENCH, [[65, 8]]);
    const [row] = await repo.liftSummaries(at(20, 0, 20));
    expect(row).toMatchObject({ exerciseId: BENCH, lastDate: date(15), sessions: 3, topLoadKg: 65 });
    expect(row.bestE1rm).toBeCloseTo(65 * (1 + 8 / 30), 6);
    expect(row.latestE1rm).toBeCloseTo(65 * (1 + 8 / 30), 6);
    expect(row.trend?.label).toBe('improving');
  });

  it('liftSummaries lists newest first and skips exercises with no finished workout', async () => {
    await workout(1, BENCH, [[60, 8]]);
    await workout(8, 'lat_pulldown', [[50, 10]], 'pull');
    const open = await repo.startSession('push', ['pec_deck'], at(18, 0, 9));
    const [e] = await db.entries.where('sessionId').equals(open).toArray();
    await repo.logSet(e.id, { weightKg: 40, reps: 12 }, at(18, 5, 9));
    const rows = await repo.liftSummaries();
    expect(rows.map((r) => r.exerciseId)).toEqual(['lat_pulldown', BENCH]);
  });
});
