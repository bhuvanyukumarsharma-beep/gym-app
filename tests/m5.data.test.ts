import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { GymDB } from '@/data/db';
import { createRepo, type Repo } from '@/data/repo';
import { DEFAULT_GYM } from '@/domain/loads';

let n = 0;
let db: GymDB;
let repo: Repo;
beforeEach(async () => {
  db = new GymDB(`m5-${++n}`);
  repo = createRepo(db);
  await repo.init();
});

const at = (h: number, day: number) => new Date(2026, 10, day, h, 0);
const BENCH = 'barbell_bench_press';

async function workout(day: number, sets: [number, number][]) {
  const id = await repo.startSession('push', [BENCH], at(18, day));
  const [e] = await db.entries.where('sessionId').equals(id).toArray();
  for (const [w, r] of sets) await repo.logSet(e.id, { weightKg: w, reps: r }, at(18, day));
  await repo.finishSession(id, at(19, day));
  return id;
}

describe('gym profile', () => {
  it('starts as the defaults, saves a change, keeps the rest, and can be reset', async () => {
    expect(await repo.getGym()).toEqual(DEFAULT_GYM);
    const saved = await repo.saveGym({ smallestPlateKg: 2.5, dumbbellsKg: [12, 6, 6, 8] });
    expect(saved).toMatchObject({ smallestPlateKg: 2.5, barKg: 20, dumbbellsKg: [6, 8, 12] });
    expect(await repo.getGym()).toEqual(saved);
    expect(await repo.resetGym()).toEqual(DEFAULT_GYM);
    expect(await repo.getGym()).toEqual(DEFAULT_GYM);
  });
  it('ignores nonsense and keeps the old value', async () => {
    await repo.saveGym({ barKg: 15 });
    const after = await repo.saveGym({ barKg: -3, smallestPlateKg: 0 });
    expect(after.barKg).toBe(20); // nonsense falls back to the default
    expect(after.smallestPlateKg).toBe(1.25);
  });
  it('survives a backup: export, wipe, import', async () => {
    await repo.saveGym({ barKg: 15, dumbbellsKg: [5, 10] });
    await workout(3, [[60, 10]]);
    const file = await repo.exportBackup();
    await repo.wipe();
    expect((await repo.getGym()).barKg).toBe(20);
    expect((await repo.importBackup(file)).ok).toBe(true);
    expect(await repo.getGym()).toMatchObject({ barKg: 15, dumbbellsKg: [5, 10] });
  });
});

describe('stack step on an exercise note', () => {
  it('saves, keeps the other note fields, and clears with null or zero', async () => {
    await repo.setMachineNote('machine_chest_press', 'seat 4');
    await repo.setStackStep('machine_chest_press', 2.5);
    expect(await db.exerciseNotes.get('machine_chest_press')).toMatchObject({ machineNote: 'seat 4', stackStepKg: 2.5 });
    await repo.setStackStep('machine_chest_press', 0);
    expect((await db.exerciseNotes.get('machine_chest_press'))?.stackStepKg).toBeUndefined();
    expect((await db.exerciseNotes.get('machine_chest_press'))?.machineNote).toBe('seat 4');
  });
});

describe('pastEntries', () => {
  it('lists workouts newest first, can leave one out, and stops at a date', async () => {
    await workout(2, [[60, 8]]);
    const mid = await workout(5, [[60, 9]]);
    await workout(9, [[62.5, 8]]);
    const all = await repo.pastEntries(BENCH);
    expect(all.map((e) => e.date)).toEqual(['2026-11-09', '2026-11-05', '2026-11-02']);
    expect((await repo.pastEntries(BENCH, { exceptSessionId: mid })).map((e) => e.date)).toEqual(['2026-11-09', '2026-11-02']);
    expect((await repo.pastEntries(BENCH, { upToDate: '2026-11-06' })).map((e) => e.date)).toEqual(['2026-11-05', '2026-11-02']);
    expect(await repo.pastEntries(BENCH, { count: 1 })).toHaveLength(1);
  });
});

describe('two workouts on one day', () => {
  it('the one that started later counts as the most recent, for targets and for "last time"', async () => {
    const morning = await repo.startSession('pull', [BENCH], new Date(2026, 10, 6, 8, 0));
    const [e1] = await db.entries.where('sessionId').equals(morning).toArray();
    await repo.logSet(e1.id, { weightKg: 40, reps: 10 }, new Date(2026, 10, 6, 8, 10));
    await repo.finishSession(morning, new Date(2026, 10, 6, 9, 0));
    const second = await repo.startSession('pull', [BENCH], new Date(2026, 10, 6, 19, 0));
    const [e2] = await db.entries.where('sessionId').equals(second).toArray();
    await repo.logSet(e2.id, { weightKg: 60, reps: 10 }, new Date(2026, 10, 6, 19, 10));
    await repo.finishSession(second, new Date(2026, 10, 6, 20, 0));
    const past = await repo.pastEntries(BENCH);
    expect(past[0].sets[0].weightKg).toBe(60);
    const third = await repo.startSession('pull', [BENCH], new Date(2026, 10, 7, 9, 0));
    const prev = await repo.previousPerformance(BENCH, { id: third, startedAt: '2026-11-07T09:00:00+05:30' });
    expect(prev?.sets[0].weightKg).toBe(60);
  });
});
