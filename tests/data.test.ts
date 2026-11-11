import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { GymDB } from '@/data/db';
import { createRepo, type Repo } from '@/data/repo';
import { SEED } from '@/data/seed';

let n = 0;
let db: GymDB;
let repo: Repo;

beforeEach(async () => {
  db = new GymDB(`test-${++n}`);
  repo = createRepo(db);
  await repo.init();
});

const at = (h: number, m = 0, day = 11) => new Date(2026, 10, day, h, m);

describe('library', () => {
  it('loads all exercises once and keeps your own choices on re-seed', async () => {
    expect(await db.exercises.count()).toBe(SEED.exercises.length);
    await db.exercises.update('pec_deck', { hidden: true, repRangeOverride: { min: 10, max: 15 } });
    await db.kv.delete('seedVersion');
    await repo.init();
    const e = await db.exercises.get('pec_deck');
    expect(e?.hidden).toBe(true);
    expect(e?.repRangeOverride).toEqual({ min: 10, max: 15 });
    expect(await db.exercises.count()).toBe(SEED.exercises.length);
  });
});

describe('logging a workout', () => {
  it('start, log sets, finish', async () => {
    const id = await repo.startSession('push', ['barbell_bench_press', 'pec_deck'], at(18));
    expect((await repo.getActiveSession())?.id).toBe(id);
    const entries = await db.entries.where('sessionId').equals(id).sortBy('order');
    expect(entries.map((e) => e.exerciseId)).toEqual(['barbell_bench_press', 'pec_deck']);
    expect(entries[0].date).toBe('2026-11-11');

    await repo.logSet(entries[0].id, { weightKg: 60, reps: 8 }, at(18, 5));
    await repo.logSet(entries[0].id, { weightKg: 62.5, reps: 7 }, at(18, 8));
    const sets = await db.sets.where('entryId').equals(entries[0].id).sortBy('order');
    expect(sets.map((s) => [s.order, s.weightKg, s.reps])).toEqual([[0, 60, 8], [1, 62.5, 7]]);

    expect(await repo.finishSession(id, at(19))).toBe(true);
    const s = await db.sessions.get(id);
    expect(s?.status).toBe('finished');
    expect(s?.endedAt).toMatch(/^2026-11-11T19:00:00/);
    expect(await repo.getActiveSession()).toBeUndefined();
  });

  it('discards a workout with no sets when you finish it', async () => {
    const id = await repo.startSession('legs', ['back_squat'], at(10));
    expect(await repo.finishSession(id)).toBe(false);
    expect(await db.sessions.count()).toBe(0);
    expect(await db.entries.count()).toBe(0);
  });

  it('deleting a set renumbers the rest', async () => {
    const id = await repo.startSession('push', ['barbell_bench_press'], at(9));
    const [e] = await db.entries.where('sessionId').equals(id).toArray();
    const a = await repo.logSet(e.id, { weightKg: 50, reps: 10 });
    await repo.logSet(e.id, { weightKg: 55, reps: 8 });
    await repo.logSet(e.id, { weightKg: 60, reps: 6 });
    await repo.deleteSet(a);
    const left = await db.sets.where('entryId').equals(e.id).sortBy('order');
    expect(left.map((s) => [s.order, s.weightKg])).toEqual([[0, 55], [1, 60]]);
  });

  it('adds exercises later without duplicating', async () => {
    const id = await repo.startSession('push', ['pec_deck'], at(9));
    await repo.addExercises(id, ['pec_deck', 'push_up', 'plank']);
    const rows = await db.entries.where('sessionId').equals(id).sortBy('order');
    expect(rows.map((r) => r.exerciseId)).toEqual(['pec_deck', 'push_up', 'plank']);
  });

  it('removing an exercise removes its sets', async () => {
    const id = await repo.startSession('push', ['pec_deck', 'push_up'], at(9));
    const [e1] = await db.entries.where('sessionId').equals(id).sortBy('order');
    await repo.logSet(e1.id, { weightKg: 30, reps: 12 });
    await repo.removeEntry(e1.id);
    expect(await db.sets.count()).toBe(0);
    expect(await db.entries.count()).toBe(1);
  });
});

describe('Machine taken? Swap', () => {
  it('replaces in place when no sets are logged, for today only', async () => {
    const id = await repo.startSession('push', ['machine_chest_press', 'pec_deck'], at(9));
    const [e1] = await db.entries.where('sessionId').equals(id).sortBy('order');
    const kept = await repo.swapEntry(e1.id, 'dumbbell_bench_press');
    expect(kept).toBe(e1.id);
    const after = await db.entries.get(e1.id);
    expect(after?.exerciseId).toBe('dumbbell_bench_press');
    expect(after?.swappedFromId).toBe('machine_chest_press');
    // the library itself is untouched
    expect((await db.exercises.get('machine_chest_press'))?.hidden).toBe(false);
  });

  it('keeps already-logged sets with the original exercise and adds the new one after it', async () => {
    const id = await repo.startSession('push', ['machine_chest_press', 'pec_deck'], at(9));
    const [e1] = await db.entries.where('sessionId').equals(id).sortBy('order');
    await repo.logSet(e1.id, { weightKg: 40, reps: 10 });
    const newEntry = await repo.swapEntry(e1.id, 'cable_fly_mid');
    expect(newEntry).not.toBe(e1.id);
    const rows = await db.entries.where('sessionId').equals(id).sortBy('order');
    expect(rows.map((r) => r.exerciseId)).toEqual(['machine_chest_press', 'cable_fly_mid', 'pec_deck']);
    expect(rows.map((r) => r.order)).toEqual([0, 1, 2]);
    expect(rows[1].swappedFromId).toBe('machine_chest_press');
    expect(await db.sets.where('entryId').equals(e1.id).count()).toBe(1);
  });

  it('remembers the first exercise when you swap twice', async () => {
    const id = await repo.startSession('pull', ['lat_pulldown'], at(9));
    const [e] = await db.entries.where('sessionId').equals(id).toArray();
    await repo.swapEntry(e.id, 'pull_up');
    await repo.swapEntry(e.id, 'straight_arm_pulldown');
    expect((await db.entries.get(e.id))?.swappedFromId).toBe('lat_pulldown');
  });
});

describe('history lookups', () => {
  async function workout(day: number, ex: string, sets: [number, number][]) {
    const id = await repo.startSession('push', [ex], at(18, 0, day));
    const [e] = await db.entries.where('sessionId').equals(id).toArray();
    for (const [w, r] of sets) await repo.logSet(e.id, { weightKg: w, reps: r }, at(18, 5, day));
    await repo.finishSession(id, at(19, 0, day));
    return id;
  }

  it('finds last time, skipping the current workout', async () => {
    await workout(1, 'barbell_bench_press', [[60, 8], [60, 7]]);
    await workout(4, 'barbell_bench_press', [[62.5, 8]]);
    const cur = await repo.startSession('push', ['barbell_bench_press'], at(18, 0, 8));
    const session = (await db.sessions.get(cur))!;
    const prev = await repo.previousPerformance('barbell_bench_press', session);
    expect(prev?.date).toBe('2026-11-04');
    expect(prev?.sets.map((s) => s.weightKg)).toEqual([62.5]);
  });

  it('computes prior best e1RM only from earlier workouts', async () => {
    await workout(1, 'barbell_bench_press', [[100, 5]]);
    const later = await workout(8, 'barbell_bench_press', [[110, 5]]);
    const s = (await db.sessions.get(later))!;
    const best = await repo.priorBestE1rm(s);
    expect(best.get('barbell_bench_press')).toBeCloseTo(100 * (1 + 5 / 30), 4);
  });

  it('summarises each lift', async () => {
    await workout(1, 'barbell_bench_press', [[60, 8], [70, 5]]);
    const rows = await repo.liftSummaries();
    expect(rows).toHaveLength(1);
    expect(rows[0].top?.weightKg).toBe(70);
    expect(rows[0].sessions).toBe(1);
  });
});

describe('notes and settings', () => {
  it('stores a form note and clears it when emptied', async () => {
    await repo.setFormNote('barbell_bench_press', 'elbows at 45 degrees');
    expect((await repo.getNote('barbell_bench_press'))?.formNote).toBe('elbows at 45 degrees');
    await repo.setFormNote('barbell_bench_press', '   ');
    expect((await repo.getNote('barbell_bench_press'))?.formNote).toBeUndefined();
  });
  it('saves settings on top of defaults', async () => {
    expect((await repo.getSettings()).theme).toBe('system');
    await repo.saveSettings({ theme: 'dark' });
    expect((await repo.getSettings()).theme).toBe('dark');
  });
});

describe('backup', () => {
  it('round-trips everything you logged', async () => {
    const id = await repo.startSession('push', ['barbell_bench_press'], at(18));
    const [e] = await db.entries.where('sessionId').equals(id).toArray();
    await repo.logSet(e.id, { weightKg: 60, reps: 8 });
    await repo.finishSession(id, at(19));
    await repo.setFormNote('barbell_bench_press', 'pause on chest');
    await repo.saveSettings({ theme: 'light' });
    await db.exercises.update('pec_deck', { hidden: true });

    const file = JSON.parse(JSON.stringify(await repo.exportBackup(at(20))));
    expect(file.tables.kv.some((r: { key: string }) => r.key === 'seedVersion')).toBe(false);

    const db2 = new GymDB(`test-restore-${n}`);
    const repo2 = createRepo(db2);
    await repo2.init();
    const res = await repo2.importBackup(file);
    expect(res).toEqual({ ok: true, sessions: 1 });
    expect(await db2.sets.count()).toBe(1);
    expect((await repo2.getNote('barbell_bench_press'))?.formNote).toBe('pause on chest');
    expect((await repo2.getSettings()).theme).toBe('light');
    expect((await db2.exercises.get('pec_deck'))?.hidden).toBe(true);
    expect(await db2.exercises.count()).toBe(SEED.exercises.length);
  });

  it('refuses a bad file and leaves your data alone', async () => {
    const id = await repo.startSession('push', ['barbell_bench_press'], at(18));
    const [e] = await db.entries.where('sessionId').equals(id).toArray();
    await repo.logSet(e.id, { weightKg: 60, reps: 8 });
    const res = await repo.importBackup({ hello: 'world' });
    expect(res.ok).toBe(false);
    expect(await db.sets.count()).toBe(1);
  });

  it('wipe removes your data but keeps the exercise library', async () => {
    await repo.startSession('push', ['pec_deck'], at(9));
    await repo.wipe();
    expect(await db.sessions.count()).toBe(0);
    expect(await db.exercises.count()).toBe(SEED.exercises.length);
  });
});
