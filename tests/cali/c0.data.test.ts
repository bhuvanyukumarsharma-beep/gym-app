// C0 data checks: calisthenics seed loading, Dexie version 3, backup, CSV and repo.cali.
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { GymDB } from '@/data/db';
import { createRepo, DEFAULT_CALI_SETTINGS, type Repo } from '@/data/repo';
import { SEED, ensureSeed } from '@/data/seed';
import { CALI_SEED, ensureCaliSeed } from '@/data/caliSeed';
import { normaliseKit } from '@/data/caliRepo';
import { CSV_HEADER, setsCsv } from '@/domain/csv';
import type { Plan } from '@/types';
import { caliSession, gtg, hold, reps, resetIds, saveFixture, test } from '../fixtures/cali/builders';

let n = 0;
let db: GymDB;
let repo: Repo;
beforeEach(async () => {
  resetIds();
  db = new GymDB(`c0-${++n}`);
  repo = createRepo(db);
  await repo.init();
});

const at = (day: number, h = 18, min = 0) => new Date(2026, 11, day, h, min);
const plan = (id: string, status: Plan['status'] = 'active', createdAt = '2026-12-01T10:00:00+05:30'): Plan => ({
  id, name: `Plan ${id}`, goalId: 'general_strength', templateId: 'fb3_same', daysPerWeek: 3, minutes: 45, preferredDays: [1, 3, 5],
  status, createdAt, updatedAt: createdAt, blockNumber: 1, blockStartedOn: '2026-11-30', skillPractice: false,
});
const overlayId = CALI_SEED.overlays[0].id;
const caliOnlyId = CALI_SEED.exercises[0].id;

describe('calisthenics seed loading (spec 18.5)', () => {
  it('adds 126 exercises and lays 30 overlays over gym exercises without changing their ids', async () => {
    const all = await db.exercises.toArray();
    expect(all).toHaveLength(SEED.exercises.length + 126);
    expect(all.filter((e) => e.discipline === 'cali')).toHaveLength(126);
    for (const o of CALI_SEED.overlays) {
      const row = (await db.exercises.get(o.id))!;
      expect(row.source, o.id).toBe('seed');
      expect(row.discipline).toBe(o.discipline);
      expect(row.cali).toEqual(o.cali);
      expect(row.name).toBe(SEED.exercises.find((e) => e.id === o.id)!.name);
    }
    expect(await db.kv.get('caliSeedVersion')).toEqual({ key: 'caliSeedVersion', value: CALI_SEED.caliSeedVersion });
  });

  it('a second run with the same version writes nothing', async () => {
    await db.exercises.update(caliOnlyId, { name: 'Changed by hand' });
    await ensureCaliSeed(db);
    expect((await db.exercises.get(caliOnlyId))!.name).toBe('Changed by hand');
  });

  it('a new calisthenics seed version keeps your hidden choices and rep ranges on both kinds of exercise', async () => {
    const range = { min: 6, max: 9 };
    await db.exercises.update(overlayId, { hidden: true, repRangeOverride: range });
    await db.exercises.update(caliOnlyId, { hidden: true, repRangeOverride: range });
    await db.kv.put({ key: 'caliSeedVersion', value: 0 });
    await ensureCaliSeed(db);
    for (const id of [overlayId, caliOnlyId]) {
      const row = (await db.exercises.get(id))!;
      expect(row.hidden, id).toBe(true);
      expect(row.repRangeOverride, id).toEqual(range);
      expect(row.cali, id).toBeDefined();
    }
  });

  it('a gym seed update keeps the overlays', async () => {
    await db.kv.put({ key: 'seedVersion', value: 0 });
    await ensureSeed(db);
    const row = (await db.exercises.get(overlayId))!;
    expect(row.cali).toEqual(CALI_SEED.overlays[0].cali);
    expect(row.discipline).toBe(CALI_SEED.overlays[0].discipline);
  });

  it('never touches your own exercises, even one with a calisthenics id', async () => {
    const mine = { ...(await db.exercises.get('barbell_bench_press'))!, id: caliOnlyId, name: 'My own move', source: 'custom' as const, discipline: undefined, cali: undefined };
    await db.exercises.put(mine);
    await db.kv.put({ key: 'caliSeedVersion', value: 0 });
    await ensureCaliSeed(db);
    expect(await db.exercises.get(caliOnlyId)).toEqual(mine);
  });
});

describe('database version 3 (plans)', () => {
  /** The version 2 schema, exactly as it shipped before calisthenics. */
  class V2 extends Dexie {
    constructor(name: string) {
      super(name);
      this.version(1).stores({
        exercises: 'id, day, equipment, hidden',
        exerciseNotes: 'exerciseId',
        sessions: 'id, startedAt, status, day',
        entries: 'id, sessionId, exerciseId, date, [exerciseId+date]',
        sets: 'id, entryId',
        felt: '[entryId+muscleId], entryId',
        pain: 'id, sessionId, entryId, locationId, createdAt',
        bodyLogs: 'id, date',
        entryStats: 'entryId, exerciseId, date, [exerciseId+date]',
        suggestions: 'id, ruleId, targetId, priority, fingerprint',
        kv: 'key',
      });
      this.version(2).stores({ progressPhotos: 'id, date, pose' });
    }
  }

  it('upgrading a populated version 2 database keeps every row in every table and adds an empty plans table', async () => {
    const name = `c0-upgrade-${++n}`;
    const old = new V2(name);
    const rows = {
      exercises: SEED.exercises.slice(0, 5).map((e) => ({ ...e, hidden: false })),
      exerciseNotes: [{ exerciseId: 'barbell_bench_press', machineNote: 'seat 4', formNote: 'elbows in', stackStepKg: 2.5, updatedAt: '2026-11-01T10:00:00+05:30' }],
      sessions: [{ id: 's1', day: 'push', startedAt: '2026-11-02T18:00:00+05:30', endedAt: '2026-11-02T19:00:00+05:30', status: 'finished', isDeload: false }],
      entries: [{ id: 'e1', sessionId: 's1', exerciseId: 'barbell_bench_press', order: 0, date: '2026-11-02' }],
      sets: [{ id: 'x1', entryId: 'e1', order: 0, type: 'working', typeSource: 'auto', weightKg: 60, reps: 10, completedAt: '2026-11-02T18:10:00+05:30' }],
      felt: [{ entryId: 'e1', muscleId: 'chest_lower', level: 2, source: 'edited' }],
      pain: [{ id: 'p1', sessionId: 's1', entryId: 'e1', kind: 'joint', locationId: 'knee', side: 'l', severity: 2, createdAt: '2026-11-02T18:30:00+05:30' }],
      bodyLogs: [{ id: 'b1', date: '2026-11-02', weightKg: 74.2, waistCm: 82 }],
      entryStats: [{ entryId: 'e1', exerciseId: 'barbell_bench_press', date: '2026-11-02', workingSets: 1, topLoadKg: 60, bestE1rm: 80, volumeKg: 600, bestReps: 10, repsBySet: [10], bestRepsByLoad: { '60': 10 }, prFlags: [] }],
      suggestions: [{ id: 'P2:barbell_bench_press', ruleId: 'P2', targetId: 'barbell_bench_press', priority: 2, fingerprint: 'f', message: 'm', why: [], createdAt: '2026-11-02T19:00:00+05:30' }],
      progressPhotos: [{ id: 'ph1', date: '2026-11-02', pose: 'front', bodyweightKg: 74.2 }],
      kv: [{ key: 'settings', value: { theme: 'dark', rirEnabled: true } }, { key: 'profile', value: { goal: 'gain', goalSetOn: '2026-11-01' } }, { key: 'gym', value: { barKg: 15 } }, { key: 'seedVersion', value: 1 }],
    };
    for (const [table, data] of Object.entries(rows)) await old.table(table).bulkPut(data);
    old.close();

    const upgraded = new GymDB(name);
    await upgraded.open();
    expect(upgraded.verno).toBe(3);
    for (const [table, data] of Object.entries(rows)) expect(await upgraded.table(table).toArray(), table).toEqual(expect.arrayContaining(data as never[]));
    for (const [table, data] of Object.entries(rows)) expect(await upgraded.table(table).count(), table).toBe(data.length);
    expect(await upgraded.plans.count()).toBe(0);
    // the old data still works through the repo, and the new table takes plans
    const repo3 = createRepo(upgraded);
    expect((await repo3.getSettings()).theme).toBe('dark');
    expect((await repo3.getSettings()).cali).toEqual(DEFAULT_CALI_SETTINGS);
    await repo3.cali.savePlan(plan('p1'));
    expect((await repo3.cali.getActivePlan())?.id).toBe('p1');
    upgraded.close();
  });

  it('a brand new database starts at version 3 with the plans table', () => {
    expect(db.verno).toBe(3);
    expect(db.plans.schema.primKey.name).toBe('id');
    expect(db.plans.schema.indexes.map((i) => i.name).sort()).toEqual(['createdAt', 'status']);
  });
});

describe('repo.cali (brief C0 item 8)', () => {
  it('the kit starts as the floor and a wall, and is cleaned when saved', async () => {
    expect((await repo.cali.getKit()).items.sort()).toEqual(['floor', 'wall']);
    const saved = await repo.cali.saveKit({
      items: ['pullup_bar', 'pullup_bar', 'trampoline' as never],
      bands: [{ id: 'red', label: ' Red ' }, { id: 'red', label: 'again' }, { id: 'x', label: '' }],
      addedWeightsKg: [10, 5, 5, -2, Number.NaN],
    });
    expect(saved).toEqual({ items: ['floor', 'pullup_bar'], bands: [{ id: 'red', label: 'Red' }], addedWeightsKg: [5, 10] });
    expect(await repo.cali.getKit()).toEqual(saved);
    expect(normaliseKit(undefined).items).toEqual(['floor', 'wall']);
  });

  it('keeps one active plan: saving a second archives the first', async () => {
    await repo.cali.savePlan(plan('a'), at(1));
    await repo.cali.savePlan(plan('b', 'active', '2026-12-02T10:00:00+05:30'), at(2));
    expect((await repo.cali.getActivePlan())?.id).toBe('b');
    const a = (await db.plans.get('a'))!;
    expect(a.status).toBe('archived');
    expect(a.archivedAt).toBeDefined();
    expect((await repo.cali.listPlans()).map((p) => p.id)).toEqual(['b', 'a']);
    await repo.cali.archivePlan('b', at(3));
    expect(await repo.cali.getActivePlan()).toBeNull();
    await repo.cali.deletePlan('a');
    expect((await repo.cali.listPlans()).map((p) => p.id)).toEqual(['b']);
  });

  it('stores and clears step, prerequisite and ladder overrides', async () => {
    await repo.cali.setStepOverride('push_up_ladder', 'push_up', at(1));
    await repo.cali.setStepOverride('pull_up_ladder', 'pull_up', at(1));
    await repo.cali.clearStepOverride('pull_up_ladder');
    expect(Object.keys(await repo.cali.getStepOverrides())).toEqual(['push_up_ladder']);
    expect((await repo.cali.getStepOverrides()).push_up_ladder.exerciseId).toBe('push_up');
    await repo.cali.setPrereqOverride('muscle_up_ladder', at(2));
    expect(Object.keys(await repo.cali.getPrereqOverrides())).toEqual(['muscle_up_ladder']);
    const edits = { push_up_ladder: { insert: [], hide: ['wall_push_up'] } };
    await repo.cali.saveLadderEdits(edits);
    expect(await repo.cali.getLadderEdits()).toEqual(edits);
  });

  it("startCaliSession opens a 'cali' workout with its focus and plan fields", async () => {
    const id = await repo.cali.startCaliSession('full', ['push_up', 'incline_row'], at(4, 7), { format: 'pairs', planId: 'p', planSessionKey: 'A', blockNumber: 1, blockWeek: 2 });
    const s = (await db.sessions.get(id))!;
    expect(s).toMatchObject({ day: 'cali', caliFocus: 'full', format: 'pairs', planId: 'p', planSessionKey: 'A', blockNumber: 1, blockWeek: 2, status: 'active' });
    expect((await db.entries.where('sessionId').equals(id).sortBy('order')).map((e) => e.exerciseId)).toEqual(['push_up', 'incline_row']);
  });

  it('buildCaliHistory indexes finished workouts with calisthenics exercises, oldest first, tests latest first', async () => {
    // a gym workout with a shared exercise (push-ups) and a gym-only one (bench)
    const gymId = await repo.startSession('push', ['barbell_bench_press', 'push_up'], at(1));
    const [bench, push] = await db.entries.where('sessionId').equals(gymId).sortBy('order');
    await repo.logSet(bench.id, { weightKg: 60, reps: 10 }, at(1, 18, 5));
    await repo.logSet(push.id, { weightKg: null, reps: 20 }, at(1, 18, 10));
    await repo.finishSession(gymId, at(1, 19));
    await saveFixture(db, repo,
      caliSession('2026-12-03', 'push', [reps('push_up', [15, 15, 14]), hold('tuck_l_sit', [14, 12])]),
      caliSession('2026-12-05', 'test', [test('t_push_up', 25)]),
      caliSession('2026-12-06', 'test', [test('t_squat_step', 5, 'pistol_squat')]),
      gtg('negative_pull_up', '2026-12-07T09:00', 3),
      caliSession('2026-12-20', 'push', [reps('push_up', [10])]), // after "today"
    );
    await repo.cali.startCaliSession('push', ['push_up'], at(8)); // still open
    await repo.cali.setStepOverride('push_up_ladder', 'push_up', at(8));

    const h = await repo.cali.buildCaliHistory('2026-12-10');
    expect(h.entriesByExercise.has('barbell_bench_press')).toBe(false);
    expect(h.entriesByExercise.get('push_up')!.map((e) => e.date)).toEqual(['2026-12-01', '2026-12-03', '2026-12-05']);
    expect(h.entriesByExercise.get('push_up')![1].sets.map((s) => s.reps)).toEqual([15, 15, 14]);
    expect(h.entriesByExercise.get('negative_pull_up')![0].sets[0].gtg).toBe(true);
    expect(h.tests).toEqual([
      expect.objectContaining({ testId: 't_squat_step', value: 5, stepExerciseId: 'pistol_squat', date: '2026-12-06' }),
      expect.objectContaining({ testId: 't_push_up', value: 25, date: '2026-12-05' }),
    ]);
    expect(h.sessions.map((s) => `${s.startedAt.slice(0, 10)} ${s.day}`)).toEqual(['2026-12-01 push', '2026-12-03 cali', '2026-12-05 cali', '2026-12-06 cali', '2026-12-07 cali']);
    expect(h.stepOverrides.push_up_ladder.exerciseId).toBe('push_up');
  });

  it('settings gain homeMode and a calisthenics block; a partial block is filled from the defaults', async () => {
    const s = await repo.getSettings();
    expect(s.homeMode).toBe('gym');
    expect(s.trainingMode).toBeUndefined();
    expect(s.cali).toEqual(DEFAULT_CALI_SETTINGS);
    await db.kv.put({ key: 'settings', value: { theme: 'dark', cali: { sounds: false } } });
    expect((await repo.getSettings()).cali).toEqual({ ...DEFAULT_CALI_SETTINGS, sounds: false });
  });
});

describe('backup with calisthenics (spec 18.6)', () => {
  async function fillCali() {
    await repo.cali.savePlan(plan('p1'), at(1));
    await repo.cali.saveKit({ items: ['pullup_bar', 'bands'], bands: [{ id: 'red', label: 'Red' }], addedWeightsKg: [5] });
    await repo.cali.setStepOverride('push_up_ladder', 'push_up', at(1));
    await repo.cali.setPrereqOverride('muscle_up_ladder', at(1));
    await repo.cali.saveLadderEdits({ push_up_ladder: { insert: [], hide: ['wall_push_up'] } });
    await repo.saveSettings({ trainingMode: 'both', homeMode: 'cali', cali: { ...DEFAULT_CALI_SETTINGS, holdCount: 'down' } });
    await saveFixture(db, repo,
      caliSession('2026-12-02', 'full', [
        { ...reps('band_assisted_pull_up', [8, 8], { band: 'red', formBroke: [false, true] }), ladderId: 'pull_up_ladder', group: 'A' },
        { ...reps('pull_up', [5], { addedKg: 10 }), group: 'A' },
      ], { format: 'pairs', plan: { planId: 'p1', planSessionKey: 'A', blockNumber: 1, blockWeek: 1 } }),
      caliSession('2026-12-03', 'test', [test('t_push_up', 20)]),
      gtg('negative_pull_up', '2026-12-04T09:00', 3),
    );
  }
  const strip = (rows: readonly object[]) => rows.map((r) => JSON.parse(JSON.stringify(r)) as unknown).sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1));

  it('a round trip keeps plans, calisthenics settings and every new field on workouts, entries and sets', async () => {
    await fillCali();
    const before = {
      plans: strip(await db.plans.toArray()),
      sessions: strip(await db.sessions.toArray()),
      entries: strip(await db.entries.toArray()),
      sets: strip(await db.sets.toArray()),
      kv: strip((await db.kv.toArray()).filter((r) => r.key.startsWith('cali.') || r.key === 'settings')),
    };
    const file = JSON.parse(JSON.stringify(await repo.exportBackup(at(5))));
    expect(file.backupVersion).toBe(1);
    expect(file.tables.plans).toHaveLength(1);
    expect(file.tables.kv.map((r: { key: string }) => r.key)).not.toContain('caliSeedVersion');
    expect(file.tables.kv.map((r: { key: string }) => r.key)).toEqual(expect.arrayContaining(['cali.kit', 'cali.stepOverrides', 'cali.prereqOverrides', 'cali.ladderEdits']));

    await repo.wipe();
    expect(await db.plans.count()).toBe(0);
    const r = await repo.importBackup(file);
    expect(r).toEqual({ ok: true, sessions: 3 });
    expect(strip(await db.plans.toArray())).toEqual(before.plans);
    expect(strip(await db.sessions.toArray())).toEqual(before.sessions);
    expect(strip(await db.entries.toArray())).toEqual(before.entries);
    expect(strip(await db.sets.toArray())).toEqual(before.sets);
    expect(strip((await db.kv.toArray()).filter((x) => x.key.startsWith('cali.') || x.key === 'settings'))).toEqual(before.kv);
    // stats are rebuilt with the same weights: the GTG entry counts 0 sets for volume
    const gtgEntry = (await db.entries.toArray()).find((e) => e.exerciseId === 'negative_pull_up')!;
    expect((await db.entryStats.get(gtgEntry.id))?.volumeSets).toBe(0);
    expect(await db.kv.get('caliSeedVersion')).toBeDefined();
  });

  it('a file made before calisthenics (no plans table) still imports', async () => {
    const id = await repo.startSession('push', ['barbell_bench_press'], at(1));
    const [e] = await db.entries.where('sessionId').equals(id).toArray();
    await repo.logSet(e.id, { weightKg: 60, reps: 10 }, at(1, 18, 5));
    await repo.finishSession(id, at(1, 19));
    const file = JSON.parse(JSON.stringify(await repo.exportBackup(at(2))));
    delete file.tables.plans;
    await repo.cali.savePlan(plan('stale'));
    const r = await repo.importBackup(file);
    expect(r).toEqual({ ok: true, sessions: 1 });
    expect(await db.plans.count()).toBe(0);
    expect(await db.exercises.count()).toBe(SEED.exercises.length + CALI_SEED.exercises.length);
  });

  it('refuses a file whose plans is not a list', async () => {
    const file = JSON.parse(JSON.stringify(await repo.exportBackup(at(2))));
    file.tables.plans = { nope: true };
    const r = await repo.importBackup(file);
    expect(r.ok).toBe(false);
  });
});

describe('CSV with calisthenics columns (spec 18.7)', () => {
  it('fills mode, focus, ladder, added kg, band name, form, GTG and format; gym rows leave them empty', async () => {
    await repo.cali.saveKit({ items: ['pullup_bar', 'bands'], bands: [{ id: 'red', label: 'Red, heavy' }], addedWeightsKg: [10] });
    const gymId = await repo.startSession('pull', ['lat_pulldown'], at(1));
    const [lat] = await db.entries.where('sessionId').equals(gymId).toArray();
    await repo.logSet(lat.id, { weightKg: 50, reps: 10, typeSource: 'manual' }, at(1, 18, 5));
    await repo.finishSession(gymId, at(1, 19));
    await saveFixture(db, repo,
      caliSession('2026-12-02', 'pull', [
        { ...reps('band_assisted_pull_up', [8, 7], { band: 'red', formBroke: [false, true] }), ladderId: 'pull_up_ladder' },
        reps('pull_up', [5], { addedKg: 10 }),
      ]),
      caliSession('2026-12-03', 'conditioning', [reps('knee_push_up', [15])], { format: 'circuit' }),
      gtg('negative_pull_up', '2026-12-04T09:00', 3),
    );
    const csv = setsCsv(await repo.setsCsvRows());
    const lines = csv.replace(/^﻿/, '').split('\r\n').filter(Boolean);
    expect(lines[0]).toBe(CSV_HEADER.join(','));
    const name = (id: string) => (SEED.exercises.find((e) => e.id === id) ?? CALI_SEED.exercises.find((e) => e.id === id))!.name;
    const tail = (line: string) => line.split(',').slice(-8).join(',');
    const row = (exercise: string, set = 1) => lines.find((l) => l.includes(`,${name(exercise)},${set},`))!;
    expect(tail(row('lat_pulldown'))).toBe('gym,,,,,,,');
    expect(row('band_assisted_pull_up')).toMatch(/,cali,pull,pull_up_ladder,,"Red, heavy",,,straight$/);
    expect(row('band_assisted_pull_up', 2)).toMatch(/,cali,pull,pull_up_ladder,,"Red, heavy",yes,,straight$/);
    expect(tail(row('pull_up'))).toBe('cali,pull,,10,,,,straight');
    expect(tail(row('knee_push_up'))).toBe('cali,conditioning,,,,,,circuit');
    expect(tail(row('negative_pull_up'))).toBe('cali,gtg,,,,,yes,straight');
  });
});
