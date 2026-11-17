import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { GymDB } from '@/data/db';
import { createRepo, type Repo } from '@/data/repo';

let n = 0;
let db: GymDB;
let repo: Repo;
beforeEach(async () => {
  db = new GymDB(`bodymap-${++n}`);
  repo = createRepo(db);
  await repo.init();
});

const at = (h: number, day = 11) => new Date(2026, 10, day, h, 0);

async function workout(ids = ['barbell_bench_press'], when = at(18)) {
  const id = await repo.startSession('push', ids, when);
  const entries = await db.entries.where('sessionId').equals(id).sortBy('order');
  return { id, entries };
}

describe('felt marks', () => {
  it('saves and reads back a map, with the source', async () => {
    const { entries } = await workout();
    await repo.saveFelt(entries[0].id, { chest_lower: 2, triceps: 1 }, 'edited');
    expect(await repo.feltForEntry(entries[0].id)).toEqual({ map: { chest_lower: 2, triceps: 1 }, source: 'edited' });
  });
  it('saving again replaces the old marks (a muscle you un-felt disappears)', async () => {
    const { entries } = await workout();
    await repo.saveFelt(entries[0].id, { chest_lower: 2, triceps: 1 }, 'default');
    await repo.saveFelt(entries[0].id, { chest_lower: 1 }, 'edited');
    expect(await repo.feltForEntry(entries[0].id)).toEqual({ map: { chest_lower: 1 }, source: 'edited' });
    expect(await db.felt.where('entryId').equals(entries[0].id).count()).toBe(1);
  });
  it('an entry with no marks reads as null (skipped)', async () => {
    const { entries } = await workout();
    expect(await repo.feltForEntry(entries[0].id)).toBeNull();
  });
  it('saving an empty map removes the marks', async () => {
    const { entries } = await workout();
    await repo.saveFelt(entries[0].id, { chest_lower: 2 }, 'default');
    await repo.saveFelt(entries[0].id, {}, 'edited');
    expect(await repo.feltForEntry(entries[0].id)).toBeNull();
  });
  it('deleting the workout deletes its felt marks', async () => {
    const { id, entries } = await workout();
    await repo.saveFelt(entries[0].id, { chest_lower: 2 }, 'default');
    await repo.deleteSession(id);
    expect(await db.felt.count()).toBe(0);
  });
});

describe('pain marks', () => {
  it('saves a right knee mark in the shape the spec asks for', async () => {
    const { id, entries } = await workout();
    const pid = await repo.addPain({ kind: 'joint', locationId: 'knee', side: 'r', severity: 2 }, { sessionId: id, entryId: entries[0].id }, at(18, 12));
    expect(await db.pain.get(pid)).toMatchObject({ kind: 'joint', locationId: 'knee', side: 'r', severity: 2, sessionId: id, entryId: entries[0].id });
  });
  it('lists marks for a workout and can edit and delete one', async () => {
    const { id } = await workout();
    const pid = await repo.addPain({ kind: 'muscle', locationId: 'biceps', side: 'l', severity: 1 }, { sessionId: id, entryId: null }, at(18));
    expect(await repo.painForSession(id)).toHaveLength(1);
    await repo.updatePain(pid, { severity: 3, note: 'worse' });
    expect(await db.pain.get(pid)).toMatchObject({ severity: 3, note: 'worse', locationId: 'biceps' });
    await repo.deletePain(pid);
    expect(await repo.painForSession(id)).toHaveLength(0);
  });
  it('removing an exercise from a workout keeps its pain marks (health notes are not thrown away) but detaches them', async () => {
    const { id, entries } = await workout();
    const pid = await repo.addPain({ kind: 'joint', locationId: 'shoulder', side: 'l', severity: 2 }, { sessionId: id, entryId: entries[0].id }, at(18));
    await repo.removeEntry(entries[0].id);
    expect(await db.pain.get(pid)).toMatchObject({ entryId: null, sessionId: id });
  });
  it('deleting the workout deletes its pain marks', async () => {
    const { id } = await workout();
    await repo.addPain({ kind: 'joint', locationId: 'knee', side: 'r', severity: 2 }, { sessionId: id, entryId: null }, at(18));
    await repo.deleteSession(id);
    expect(await db.pain.count()).toBe(0);
  });
  it('avoidJoints reads recent moderate joint pain across workouts and ignores old marks', async () => {
    const old = await workout(['barbell_bench_press'], at(18, 1));
    await repo.addPain({ kind: 'joint', locationId: 'elbow', side: 'l', severity: 3 }, { sessionId: old.id, entryId: null }, new Date(2026, 9, 20, 18));
    const { id } = await workout(['barbell_bench_press'], at(18, 10));
    await repo.addPain({ kind: 'joint', locationId: 'knee', side: 'r', severity: 2 }, { sessionId: id, entryId: null }, at(18, 10));
    expect(await repo.avoidJoints(new Date(2026, 10, 12, 9))).toEqual([{ joint: 'knee', side: 'r' }]);
  });
});

describe('backup round trip', () => {
  it('felt and pain survive export, wipe and import', async () => {
    const { id, entries } = await workout();
    await repo.logSet(entries[0].id, { weightKg: 60, reps: 8 }, at(18));
    await repo.saveFelt(entries[0].id, { chest_lower: 2 }, 'edited');
    await repo.addPain({ kind: 'joint', locationId: 'knee', side: 'r', severity: 2, type: 'joint' }, { sessionId: id, entryId: entries[0].id }, at(18));
    const file = JSON.parse(JSON.stringify(await repo.exportBackup(at(19))));
    await repo.wipe();
    expect(await db.felt.count()).toBe(0);
    const res = await repo.importBackup(file);
    expect(res.ok).toBe(true);
    expect(await repo.feltForEntry(entries[0].id)).toEqual({ map: { chest_lower: 2 }, source: 'edited' });
    expect(await repo.painForSession(id)).toMatchObject([{ locationId: 'knee', side: 'r', severity: 2, type: 'joint' }]);
  });
});
