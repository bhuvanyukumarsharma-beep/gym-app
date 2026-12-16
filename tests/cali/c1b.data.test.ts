// C1b data checks: calisthenics sets (form broke, band, added kg) through the repo, edits, backup and CSV; Too hard via swapEntry.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { GymDB } from '@/data/db';
import { createRepo, type Repo } from '@/data/repo';
import { setsCsv } from '@/domain/csv';
import { resetIds } from '../fixtures/cali/builders';

let n = 0;
let db: GymDB;
let repo: Repo;
beforeEach(async () => {
  resetIds();
  db = new GymDB(`c1b-${++n}`);
  repo = createRepo(db);
  await repo.init();
});
const at = (day: number, h = 18, m = 0) => new Date(2026, 11, day, h, m);

async function caliWorkout() {
  await repo.cali.saveKit({ ...(await repo.cali.getKit()), items: ['pullup_bar', 'bands'], bands: [{ id: 'b_red', label: 'Red band' }] });
  const id = await repo.cali.startCaliSession('pull', ['negative_pull_up', 'band_assisted_pull_up', 'archer_pull_up'], at(10));
  const entries = (await db.entries.where('sessionId').equals(id).sortBy('order'));
  return { id, entries };
}

describe('calisthenics sets', () => {
  it('keep form broke, band and added kg, also for left and right sets', async () => {
    const { id, entries } = await caliWorkout();
    await repo.logSet(entries[0].id, { weightKg: 5, reps: 4 }, at(10, 18, 1));
    await repo.logSet(entries[0].id, { weightKg: null, reps: 3, formBroke: true }, at(10, 18, 3));
    await repo.logSet(entries[1].id, { weightKg: null, reps: 6, band: 'b_red' }, at(10, 18, 5));
    await repo.logSides(entries[2].id, { weightKg: null, band: 'b_red', formBroke: true }, 5, 4, at(10, 18, 7));
    const sets = await db.sets.toArray();
    const of = (entryId: string) => sets.filter((s) => s.entryId === entryId).sort((a, b) => a.order - b.order);
    expect(of(entries[0].id).map((s) => [s.weightKg, s.reps, s.formBroke ?? false])).toEqual([[5, 4, false], [null, 3, true]]);
    expect(of(entries[1].id)[0].band).toBe('b_red');
    expect(of(entries[2].id).map((s) => [s.side, s.reps, s.band, s.formBroke])).toEqual([['l', 5, 'b_red', true], ['r', 4, 'b_red', true]]);

    // Editing a set can clear or set the calisthenics fields.
    const broke = of(entries[0].id)[1];
    await repo.updateSet(broke.id, { formBroke: undefined, band: 'b_red', weightKg: 2.5 });
    expect(await db.sets.get(broke.id)).toMatchObject({ band: 'b_red', weightKg: 2.5 });
    expect((await db.sets.get(broke.id))?.formBroke).toBeUndefined();

    await repo.finishSession(id, at(10, 18, 30));
    const backup = JSON.parse(JSON.stringify(await repo.exportBackup(at(11))));
    const r = await repo.importBackup(backup);
    expect(r.ok).toBe(true);
    const back = await db.sets.toArray();
    expect(back.filter((s) => s.band === 'b_red')).toHaveLength(4);
    expect(back.filter((s) => s.formBroke)).toHaveLength(2);
    expect(back.some((s) => s.weightKg === 5 && s.reps === 4)).toBe(true);

    const lines = setsCsv(await repo.setsCsvRows()).replace(/^﻿/, '').split('\r\n').filter(Boolean);
    const header = lines[0].split(',');
    const col = (name: string) => header.indexOf(name);
    const rows = lines.slice(1).map((l) => l.split(','));
    expect(rows.some((r) => r[col('added_kg')] === '5')).toBe(true);
    expect(rows.filter((r) => r[col('band')] === 'Red band' || r[col('band')] === 'b_red')).toHaveLength(4);
    expect(rows.filter((r) => r[col('form_broke')] === '1' || r[col('form_broke')] === 'yes' || r[col('form_broke')] === 'true')).toHaveLength(2);
  });

  it('Too hard with no sets replaces the entry; with sets it adds the easier step after it (CA-9)', async () => {
    const id = await repo.cali.startCaliSession('push', ['diamond_push_up', 'pike_push_up'], at(12));
    const [diamond] = await db.entries.where('sessionId').equals(id).sortBy('order');
    const same = await repo.swapEntry(diamond.id, 'push_up');
    expect(same).toBe(diamond.id);
    expect((await db.entries.get(diamond.id))?.exerciseId).toBe('push_up');

    const id2 = await repo.cali.startCaliSession('push', ['diamond_push_up', 'pike_push_up'], at(13));
    await repo.finishSession(id, at(12, 19)); // (the first one has no sets: discarded)
    const [d2] = await db.entries.where('sessionId').equals(id2).sortBy('order');
    await repo.logSet(d2.id, { weightKg: null, reps: 5 }, at(13, 18, 2));
    const added = await repo.swapEntry(d2.id, 'push_up');
    const order = (await db.entries.where('sessionId').equals(id2).sortBy('order')).map((e) => e.exerciseId);
    expect(added).not.toBe(d2.id);
    expect(order).toEqual(['diamond_push_up', 'push_up', 'pike_push_up']);
  });
});
