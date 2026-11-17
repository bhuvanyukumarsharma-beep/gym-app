import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { GymDB } from '@/data/db';
import { createRepo, type Repo } from '@/data/repo';

let n = 0;
let db: GymDB;
let repo: Repo;

beforeEach(async () => {
  db = new GymDB(`m15b-${++n}`);
  repo = createRepo(db);
  await repo.init();
});

const at = (h: number, m = 0, day = 11) => new Date(2026, 10, day, h, m);

async function open(exercises: string[], day: 'push' | 'pull' | 'legs' | 'other' = 'push', when = at(18)) {
  const id = await repo.startSession(day, exercises, when);
  const entries = await db.entries.where('sessionId').equals(id).sortBy('order');
  return { id, entries };
}
const sets = (entryId: string) => db.sets.where('entryId').equals(entryId).sortBy('order');

describe('set types', () => {
  it('a plain logged set is automatic; a set whose type you chose is manual', async () => {
    const { entries } = await open(['barbell_bench_press']);
    await repo.logSet(entries[0].id, { weightKg: 60, reps: 8 });
    await repo.logSet(entries[0].id, { weightKg: 60, reps: 8, type: 'drop', typeSource: 'manual' });
    const rows = await sets(entries[0].id);
    expect(rows.map((r) => [r.type, r.typeSource])).toEqual([['working', 'auto'], ['drop', 'manual']]);
  });

  it('editing a set\'s type by hand makes it manual; editing only the numbers does not', async () => {
    const { entries } = await open(['barbell_bench_press']);
    const a = await repo.logSet(entries[0].id, { weightKg: 60, reps: 8 });
    await repo.updateSet(a, { reps: 9 });
    expect((await db.sets.get(a))?.typeSource).toBe('auto');
    await repo.updateSet(a, { type: 'failure' });
    expect(await db.sets.get(a)).toMatchObject({ type: 'failure', typeSource: 'manual' });
  });

  it('saves a note and a side', async () => {
    const { entries } = await open(['barbell_bench_press']);
    const a = await repo.logSet(entries[0].id, { weightKg: 60, reps: 8, side: 'l', note: 'grip slipped' });
    expect(await db.sets.get(a)).toMatchObject({ side: 'l', note: 'grip slipped' });
  });
});

describe('automatic warm-ups', () => {
  it('Finish turns a set below 60% of the entry\'s heaviest into a warm-up, unless you set it by hand', async () => {
    const { id, entries } = await open(['barbell_bench_press', 'pec_deck']);
    await repo.logSet(entries[0].id, { weightKg: 40, reps: 10 }); // auto, 50% of 80
    await repo.logSet(entries[0].id, { weightKg: 50, reps: 8, type: 'working', typeSource: 'manual' }); // 62.5%
    await repo.logSet(entries[0].id, { weightKg: 30, reps: 10, type: 'working', typeSource: 'manual' }); // low but by hand
    await repo.logSet(entries[0].id, { weightKg: 80, reps: 5 });
    await repo.logSet(entries[1].id, { weightKg: 20, reps: 12 }); // only set: 100% of itself
    expect(await repo.finishSession(id, at(19))).toBe(true);
    const bench = await sets(entries[0].id);
    expect(bench.map((s) => s.type)).toEqual(['warmup', 'working', 'working', 'working']);
    expect((await sets(entries[1].id))[0].type).toBe('working');
  });

  it('the same happens when you finish a stale workout', async () => {
    const { id, entries } = await open(['barbell_bench_press'], 'push', at(8, 0, 10));
    await repo.logSet(entries[0].id, { weightKg: 40, reps: 10 }, at(8, 5, 10));
    await repo.logSet(entries[0].id, { weightKg: 80, reps: 5 }, at(8, 9, 10));
    await repo.finishStale(id, at(20));
    expect((await sets(entries[0].id)).map((s) => s.type)).toEqual(['warmup', 'working']);
  });

  it('while the workout is open nothing is changed behind your back', async () => {
    const { entries } = await open(['barbell_bench_press']);
    await repo.logSet(entries[0].id, { weightKg: 40, reps: 10 });
    await repo.logSet(entries[0].id, { weightKg: 80, reps: 5 });
    expect((await sets(entries[0].id)).map((s) => s.type)).toEqual(['working', 'working']);
  });

  it('after Finish, editing a set re-checks that exercise', async () => {
    const { id, entries } = await open(['barbell_bench_press']);
    const light = await repo.logSet(entries[0].id, { weightKg: 40, reps: 10 });
    const heavy = await repo.logSet(entries[0].id, { weightKg: 80, reps: 5 });
    await repo.finishSession(id, at(19));
    expect((await db.sets.get(light))?.type).toBe('warmup');
    await repo.deleteSet(heavy); // the heaviest set is gone, so 40 is no longer a warm-up
    expect((await db.sets.get(light))?.type).toBe('working');
    await repo.logSet(entries[0].id, { weightKg: 100, reps: 3 }); // adding a heavier set re-checks too
    expect((await db.sets.get(light))?.type).toBe('warmup');
    await repo.updateSet(light, { type: 'working' }); // set by hand: stays
    await repo.logSet(entries[0].id, { weightKg: 110, reps: 2 });
    expect((await db.sets.get(light))?.type).toBe('working');
  });
});

describe('done state', () => {
  it('Done marks an exercise only when it has sets, and a new set clears it', async () => {
    const { entries } = await open(['barbell_bench_press']);
    expect(await repo.markEntryDone(entries[0].id, at(18, 30))).toBe(false);
    expect((await db.entries.get(entries[0].id))?.doneAt).toBeUndefined();
    await repo.logSet(entries[0].id, { weightKg: 60, reps: 8 });
    expect(await repo.markEntryDone(entries[0].id, at(18, 30))).toBe(true);
    expect((await db.entries.get(entries[0].id))?.doneAt).toMatch(/^2026-11-11T18:30:00/);
    await repo.logSet(entries[0].id, { weightKg: 60, reps: 8 });
    expect('doneAt' in ((await db.entries.get(entries[0].id)) ?? {})).toBe(false);
  });
});

describe('reordering exercises', () => {
  it('moves one card up or down and renumbers', async () => {
    const { id, entries } = await open(['barbell_bench_press', 'pec_deck', 'lat_pulldown']);
    const order = async () => (await db.entries.where('sessionId').equals(id).sortBy('order')).map((e) => e.exerciseId);
    await repo.moveEntry(entries[2].id, -1);
    expect(await order()).toEqual(['barbell_bench_press', 'lat_pulldown', 'pec_deck']);
    await repo.moveEntry(entries[0].id, 1);
    expect(await order()).toEqual(['lat_pulldown', 'barbell_bench_press', 'pec_deck']);
    expect((await db.entries.where('sessionId').equals(id).sortBy('order')).map((e) => e.order)).toEqual([0, 1, 2]);
  });
  it('moving past the ends does nothing', async () => {
    const { id, entries } = await open(['barbell_bench_press', 'pec_deck']);
    await repo.moveEntry(entries[0].id, -1);
    await repo.moveEntry(entries[1].id, 1);
    expect((await db.entries.where('sessionId').equals(id).sortBy('order')).map((e) => e.exerciseId)).toEqual(['barbell_bench_press', 'pec_deck']);
  });
  it('reorderEntries applies a full new order from a drag', async () => {
    const { id, entries } = await open(['barbell_bench_press', 'pec_deck', 'lat_pulldown']);
    await repo.reorderEntries(id, [entries[2].id, entries[0].id, entries[1].id]);
    expect((await db.entries.where('sessionId').equals(id).sortBy('order')).map((e) => e.exerciseId)).toEqual(['lat_pulldown', 'barbell_bench_press', 'pec_deck']);
  });
});

describe('left and right sets', () => {
  it('logSides writes a left and a right row with the same weight, one after the other', async () => {
    const { entries } = await open(['one_arm_dumbbell_row']);
    await repo.logSides(entries[0].id, { weightKg: 20 }, 10, 8, at(18, 5));
    const rows = await sets(entries[0].id);
    expect(rows.map((r) => [r.order, r.side, r.weightKg, r.reps])).toEqual([[0, 'l', 20, 10], [1, 'r', 20, 8]]);
    expect(rows[0].completedAt).toBe(rows[1].completedAt);
  });
});

describe('machine note', () => {
  it('saves, edits and clears without touching the form note', async () => {
    await repo.setFormNote('pec_deck', 'elbows high');
    await repo.setMachineNote('pec_deck', 'Pec deck 2 · seat 4', at(10));
    expect(await repo.getNote('pec_deck')).toMatchObject({ machineNote: 'Pec deck 2 · seat 4', formNote: 'elbows high' });
    await repo.setMachineNote('pec_deck', '   ');
    const note = await repo.getNote('pec_deck');
    expect(note?.machineNote).toBeUndefined();
    expect(note?.formNote).toBe('elbows high');
  });
});

describe('body weight', () => {
  it('saves a weight for today and replaces it if you save again the same day', async () => {
    await repo.saveBodyWeight(80.4, at(19));
    await repo.saveBodyWeight(80.1, at(21));
    const logs = await db.bodyLogs.toArray();
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ date: '2026-11-11', weightKg: 80.1 });
    await repo.saveBodyWeight(79.8, at(19, 0, 12));
    expect(await db.bodyLogs.count()).toBe(2);
  });
  it('keeps other measurements on that day', async () => {
    await db.bodyLogs.add({ id: 'x', date: '2026-11-11', waistCm: 88 });
    await repo.saveBodyWeight(80, at(19));
    expect(await db.bodyLogs.get('x')).toMatchObject({ waistCm: 88, weightKg: 80 });
    expect(await db.bodyLogs.count()).toBe(1);
  });
});

describe('backup keeps the new data', () => {
  it('round-trips body logs, machine notes, done marks and set notes', async () => {
    const { id, entries } = await open(['barbell_bench_press']);
    await repo.logSet(entries[0].id, { weightKg: 60, reps: 8, note: 'felt heavy' });
    await repo.markEntryDone(entries[0].id, at(18, 30));
    await repo.finishSession(id, at(19));
    await repo.setMachineNote('barbell_bench_press', 'bench 3');
    await repo.saveBodyWeight(80.2, at(19));

    const file = JSON.parse(JSON.stringify(await repo.exportBackup(at(20))));
    const db2 = new GymDB(`m15b-restore-${n}`);
    const repo2 = createRepo(db2);
    await repo2.init();
    expect((await repo2.importBackup(file)).ok).toBe(true);

    expect((await db2.bodyLogs.toArray())[0]).toMatchObject({ date: '2026-11-11', weightKg: 80.2 });
    expect((await repo2.getNote('barbell_bench_press'))?.machineNote).toBe('bench 3');
    expect((await db2.entries.toArray())[0].doneAt).toMatch(/^2026-11-11T18:30/);
    expect((await db2.sets.toArray())[0].note).toBe('felt heavy');
  });
});
