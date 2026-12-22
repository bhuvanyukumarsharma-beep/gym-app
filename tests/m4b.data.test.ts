import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// These build whole databases in fake IndexedDB: well inside 5 s alone, but over it when several suites run at once (C8).
vi.setConfig({ testTimeout: 20_000 });
import { GymDB } from '@/data/db';
import { createRepo, type Repo } from '@/data/repo';
import { loadSampleData } from '@/dev/loadSample';
import { generateSample } from '@/dev/sampleHistory';
import { heatLevels } from '@/domain/heat';
import { weightChange } from '@/domain/bodytrend';
import { SEED } from '@/data/seed';

let n = 0;
let db: GymDB;
let repo: Repo;
beforeEach(async () => {
  db = new GymDB(`m4b-${++n}`);
  repo = createRepo(db);
  await repo.init();
});

describe('measurements', () => {
  it('saves valid values for today and keeps the weight logged the same day', async () => {
    const now = new Date(2026, 10, 12, 8, 0);
    await repo.saveBodyWeight(74.2, now);
    expect(await repo.saveMeasurements({ waistCm: 82.54, armCm: 35 }, now)).toBe(true);
    const logs = await db.bodyLogs.toArray();
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ date: '2026-11-12', weightKg: 74.2, waistCm: 82.5, armCm: 35 });
  });
  it('a later save keeps earlier measurements and ignores blank or out-of-range ones', async () => {
    const now = new Date(2026, 10, 12, 8, 0);
    await repo.saveMeasurements({ waistCm: 82 }, now);
    expect(await repo.saveMeasurements({ chestCm: 5, thighCm: 999, armCm: NaN }, now)).toBe(false);
    await repo.saveMeasurements({ chestCm: 101 }, now);
    expect(await db.bodyLogs.toArray()).toMatchObject([{ waistCm: 82, chestCm: 101 }]);
  });
  it('a weight saved after measurements on the same day keeps them', async () => {
    const now = new Date(2026, 10, 12, 8, 0);
    await repo.saveMeasurements({ waistCm: 82 }, now);
    await repo.saveBodyWeight(75, now);
    expect(await db.bodyLogs.toArray()).toMatchObject([{ waistCm: 82, weightKg: 75 }]);
  });
});

describe('progressInputs', () => {
  it('lists finished workouts with stats only', async () => {
    const at = (h: number) => new Date(2026, 10, 10, h, 0);
    const done = await repo.startSession('push', ['barbell_bench_press'], at(18));
    const [e] = await db.entries.where('sessionId').equals(done).toArray();
    await repo.logSet(e.id, { weightKg: 60, reps: 10 }, at(18));
    await repo.finishSession(done, at(19));
    const empty = await repo.startSession('pull', ['barbell_row'], at(20));
    const inputs = await repo.progressInputs();
    expect(inputs.sessions).toEqual([{ id: done, date: '2026-11-10', day: 'push', isDeload: false }]);
    expect(inputs.stats).toHaveLength(1);
    expect(empty).toBeTruthy();
  });
});

describe('dev sample data', () => {
  const now = new Date(2026, 10, 12, 12, 0);
  it('makes 12 weeks of workouts with a deload week, felt, pain and weigh-ins', () => {
    const data = generateSample(SEED.exercises, '2026-11-12');
    expect(data.sessions.length).toBeGreaterThanOrEqual(36);
    expect(data.sessions.filter((s) => s.isDeload).length).toBeGreaterThanOrEqual(3);
    expect(data.sessions.every((s) => s.startedAt.slice(0, 10) <= '2026-11-12')).toBe(true);
    expect(data.felt.length).toBeGreaterThan(50);
    expect(data.pain.length).toBeGreaterThanOrEqual(2);
    expect(data.bodyLogs.length).toBeGreaterThan(30);
    expect(new Set(data.sessions.map((s) => s.day))).toEqual(new Set(['push', 'pull', 'legs']));
  });
  it('is the same every time', () => {
    expect(generateSample(SEED.exercises, '2026-11-12')).toEqual(generateSample(SEED.exercises, '2026-11-12'));
  });
  it('replaces the log, rebuilds statistics, keeps exercises, and feeds every progress view', async () => {
    const before = await db.exercises.count();
    expect(await loadSampleData(db, repo, now)).toBeGreaterThan(30);
    expect(await db.exercises.count()).toBe(before);
    const inputs = await repo.progressInputs();
    expect(inputs.stats.length).toBeGreaterThan(100);
    expect(inputs.stats.some((s) => s.prFlags.length > 0)).toBe(true);
    const exById = new Map(SEED.exercises.map((e) => [e.id, e]));
    const level = heatLevels('volume', { regions: SEED.muscleRegions, exById, stats: inputs.stats, felt: inputs.felt, pain: inputs.pain, today: '2026-11-12', week: 'last' });
    expect(Object.values(level).some((l) => l > 0)).toBe(true);
    expect(weightChange(inputs.logs, '2026-11-12')).not.toBeNull();
    // loading it again replaces rather than doubles
    const count = inputs.sessions.length;
    await loadSampleData(db, repo, now);
    expect((await repo.progressInputs()).sessions).toHaveLength(count);
  });
});
