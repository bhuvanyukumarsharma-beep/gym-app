import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { GymDB } from '@/data/db';
import { createRepo, type Repo } from '@/data/repo';

let n = 0;
let db: GymDB;
let repo: Repo;
beforeEach(async () => {
  db = new GymDB(`progress-${++n}`);
  repo = createRepo(db);
  await repo.init();
});

const at = (h: number, day: number, month = 10) => new Date(2026, month, day, h, 0);
const BENCH = 'barbell_bench_press';

async function workout(day: number, sets: [number, number][], opts: { month?: number; deload?: boolean; exercise?: string } = {}) {
  const month = opts.month ?? 10;
  const id = await repo.startSession('push', [opts.exercise ?? BENCH], at(18, day, month));
  const [e] = await db.entries.where('sessionId').equals(id).toArray();
  for (const [w, r] of sets) await repo.logSet(e.id, { weightKg: w, reps: r }, at(18, day, month));
  if (opts.deload) await db.sessions.update(id, { isDeload: true });
  await repo.finishSession(id, at(19, day, month));
  return { sessionId: id, entryId: e.id };
}

describe('liftSummaries now carry a sparkline and the last stat', () => {
  it('spark is the last 8 session values, oldest first; lastStat is the newest', async () => {
    for (let i = 1; i <= 10; i++) await workout(i, [[50 + i, 10]]);
    const [row] = await repo.liftSummaries(at(12, 12));
    expect(row.spark).toHaveLength(8);
    expect(row.spark[0]).toBeLessThan(row.spark[7]);
    expect(row.lastStat.date).toBe('2026-11-10');
  });
});

describe('deloadDates', () => {
  it('lists the dates of finished workouts marked as deload', async () => {
    await workout(2, [[60, 10]]);
    await workout(9, [[50, 10]], { deload: true });
    expect(await repo.deloadDates()).toEqual(['2026-11-09']);
  });
});

describe('setsForEntry and recentPerformances', () => {
  it('returns the sets of one entry in order', async () => {
    const { entryId } = await workout(2, [[60, 10], [62.5, 8]]);
    expect((await repo.setsForEntry(entryId)).map((s) => s.weightKg)).toEqual([60, 62.5]);
  });
});

describe('recentFelt: your personal map input', () => {
  it('returns only edited felt maps, newest workout first, at most the count asked for', async () => {
    const a = await workout(2, [[60, 10]]);
    const b = await workout(3, [[60, 10]]);
    const c = await workout(4, [[60, 10]]);
    await repo.saveFelt(a.entryId, { chest_lower: 2 }, 'edited');
    await repo.saveFelt(b.entryId, { chest_lower: 2, triceps: 1 }, 'default'); // an untouched default is not evidence
    await repo.saveFelt(c.entryId, { delt_front: 2 }, 'edited');
    expect(await repo.recentFelt(BENCH, 5)).toEqual([{ delt_front: 2 }, { chest_lower: 2 }]);
    expect(await repo.recentFelt(BENCH, 1)).toEqual([{ delt_front: 2 }]);
  });
});

describe('painForExercise', () => {
  it('returns the pain marks made on that exercise, newest first, not other exercises', async () => {
    const a = await workout(2, [[60, 10]]);
    const b = await workout(3, [[40, 10]], { exercise: 'dumbbell_curl' });
    await repo.addPain({ kind: 'joint', locationId: 'shoulder', side: 'l', severity: 2 }, { sessionId: a.sessionId, entryId: a.entryId }, at(18, 2));
    await repo.addPain({ kind: 'joint', locationId: 'elbow', side: 'r', severity: 1 }, { sessionId: b.sessionId, entryId: b.entryId }, at(18, 3));
    const rows = await repo.painForExercise(BENCH);
    expect(rows.map((r) => r.locationId)).toEqual(['shoulder']);
  });
});

describe('feedHistory', () => {
  it('gathers stats, sessions, pain marks and weigh-ins for the feed', async () => {
    const w = await workout(2, [[60, 10]]);
    await repo.saveBodyWeight(70, at(8, 2));
    await repo.addPain({ kind: 'joint', locationId: 'knee', side: 'r', severity: 2 }, { sessionId: w.sessionId, entryId: null }, at(18, 2));
    const h = await repo.feedHistory();
    expect(h.stats).toHaveLength(1);
    expect(h.sessions).toEqual([{ id: w.sessionId, date: '2026-11-02', isDeload: false }]);
    expect(h.pain).toHaveLength(1);
    expect(h.weights).toEqual([{ date: '2026-11-02', weightKg: 70 }]);
  });
});
