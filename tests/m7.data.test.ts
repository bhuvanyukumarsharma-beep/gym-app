import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GymDB } from '@/data/db';
import { createRepo, type Repo } from '@/data/repo';
import { loadSampleData } from '@/dev/loadSample';
import { setsCsv } from '@/domain/csv';
import { backupCounts } from '@/domain/backup';

let n = 0;
let db: GymDB;
let repo: Repo;
// The fixtures are fixed in November 2026, but some repo paths (edit, restore) read the real clock.
// Pin "today" so a long gap since the fixtures doesn't turn every target into P5 (back after a break).
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 10, 18, 12, 0));
  db = new GymDB(`m7-${++n}`);
  repo = createRepo(db);
  await repo.init();
});
afterEach(() => {
  vi.useRealTimers();
});

const at = (h: number, day: number, month = 10) => new Date(2026, month, day, h, 0);
const BENCH = 'barbell_bench_press';

async function workout(day: number, sets: [number, number][], opts: { exercise?: string; month?: number; note?: string } = {}) {
  const month = opts.month ?? 10;
  const id = await repo.startSession('push', [opts.exercise ?? BENCH], at(18, day, month));
  const [e] = await db.entries.where('sessionId').equals(id).toArray();
  for (const [w, r] of sets) {
    const sid = await repo.logSet(e.id, { weightKg: w, reps: r }, at(18, day, month));
    if (opts.note) await repo.updateSet(sid, { note: opts.note });
  }
  await repo.finishSession(id, at(19, day, month));
  return { sessionId: id, entryId: e.id };
}

describe('sets.csv', () => {
  it('has one row per set, oldest first, with the exercise name, the set number and a tricky note quoted', async () => {
    await workout(9, [[62.5, 8], [62.5, 7]], { note: 'felt "tight", left side' });
    await workout(2, [[60, 10]]);
    const rows = await repo.setsCsvRows();
    expect(rows.map((r) => `${r.date} ${r.set} ${r.weightKg}x${r.reps}`)).toEqual(['2026-11-02 1 60x10', '2026-11-09 1 62.5x8', '2026-11-09 2 62.5x7']);
    expect(rows[1]).toMatchObject({ exercise: 'Barbell Bench Press', day: 'push', type: 'working' });
    const csv = setsCsv(rows);
    expect(csv).toContain('"felt ""tight"", left side"');
    expect(csv.split('\r\n').length).toBe(5); // header + 3 sets + the empty piece after the last CRLF
  });
  it('is empty with no sets', async () => {
    expect(await repo.setsCsvRows()).toEqual([]);
  });
});

describe('rep range override', () => {
  it('is saved, changes the target, goes into a backup, and resets', async () => {
    await workout(2, [[60, 8], [60, 8], [60, 8]]);
    await workout(9, [[60, 8], [60, 8], [60, 8]]);
    expect(await db.suggestions.get(`P2:${BENCH}`)).toBeTruthy(); // 6-10 range: not all at the top, so add reps
    expect(await repo.setRepRange(BENCH, { min: 5, max: 8 })).toEqual({ ok: true });
    expect((await db.exercises.get(BENCH))?.repRangeOverride).toEqual({ min: 5, max: 8 });
    expect(await db.suggestions.get(`P1:${BENCH}`)).toBeTruthy(); // 8 is now the top, so add weight
    expect(await db.suggestions.get(`P2:${BENCH}`)).toBeUndefined();
    const file = await repo.exportBackup();
    expect(file.seedOverrides.find((o) => o.id === BENCH)?.repRangeOverride).toEqual({ min: 5, max: 8 });
    await repo.setRepRange(BENCH, null);
    expect((await db.exercises.get(BENCH))?.repRangeOverride).toBeUndefined();
    expect(await db.suggestions.get(`P2:${BENCH}`)).toBeTruthy();
  });
  it('refuses a range that makes no sense', async () => {
    expect(await repo.setRepRange(BENCH, { min: 0, max: 5 })).toMatchObject({ ok: false });
    expect(await repo.setRepRange(BENCH, { min: 8, max: 5 })).toMatchObject({ ok: false, error: expect.stringContaining('cannot be below') });
    expect(await repo.setRepRange(BENCH, { min: 5, max: 500 })).toMatchObject({ ok: false });
    expect(await repo.setRepRange(BENCH, { min: 5.5, max: 8 })).toMatchObject({ ok: false });
    expect((await db.exercises.get(BENCH))?.repRangeOverride).toBeUndefined();
  });
  it('survives export, wipe and import', async () => {
    await repo.setRepRange(BENCH, { min: 5, max: 8 });
    const file = await repo.exportBackup();
    await repo.wipe();
    await repo.importBackup(file);
    expect((await db.exercises.get(BENCH))?.repRangeOverride).toEqual({ min: 5, max: 8 });
  });
});

describe('muscle target overrides', () => {
  it('are saved in settings, tidied, and reset', async () => {
    expect(await repo.setTarget('lats', { min: 6, max: 12 })).toEqual({ ok: true });
    expect((await repo.getSettings()).targetOverrides).toEqual({ lats: { min: 6, max: 12 } });
    expect(await repo.setTarget('lats', { min: 12, max: 6 })).toMatchObject({ ok: false });
    expect((await repo.getSettings()).targetOverrides).toEqual({ lats: { min: 6, max: 12 } });
    await repo.setTarget('biceps', { min: 8, max: 14 });
    await repo.setTarget('lats', null);
    expect((await repo.getSettings()).targetOverrides).toEqual({ biceps: { min: 8, max: 14 } });
    await repo.resetTargets();
    expect((await repo.getSettings()).targetOverrides).toEqual({});
  });
  it('the weekly findings follow them', async () => {
    // last full week (2 to 8 Nov): 3 bench sets
    await workout(3, [[60, 8], [60, 8], [60, 8]]);
    await workout(10, [[60, 8], [60, 8], [60, 8]]);
    await repo.openedApp(at(9, 12));
    expect((await db.suggestions.get('W1:chest_lower'))?.message).toContain('target 10–20');
    await repo.setTarget('chest_lower', { min: 2, max: 8 });
    expect(await db.suggestions.get('W1:chest_lower')).toBeUndefined();
    await repo.setTarget('chest_lower', { min: 6, max: 9 });
    expect((await db.suggestions.get('W1:chest_lower'))?.message).toContain('target 6–9');
  });
  it('are part of a backup', async () => {
    await repo.setTarget('lats', { min: 6, max: 12 });
    await repo.saveSettings({ restSeconds: 90, countVolumeByFelt: true });
    const file = await repo.exportBackup();
    await repo.wipe();
    expect((await repo.getSettings()).targetOverrides).toBeUndefined();
    await repo.importBackup(file);
    expect(await repo.getSettings()).toMatchObject({ targetOverrides: { lats: { min: 6, max: 12 } }, restSeconds: 90, countVolumeByFelt: true });
  });
});

const dump = async (d: GymDB) => {
  const sort = <T extends object>(rows: T[], key: (r: T) => string) => [...rows].sort((a, b) => (key(a) < key(b) ? -1 : 1));
  return {
    sessions: sort(await d.sessions.toArray(), (r) => r.id),
    entries: sort(await d.entries.toArray(), (r) => r.id),
    sets: sort(await d.sets.toArray(), (r) => r.id),
    felt: sort(await d.felt.toArray(), (r) => `${r.entryId}|${r.muscleId}`),
    pain: sort(await d.pain.toArray(), (r) => r.id),
    bodyLogs: sort(await d.bodyLogs.toArray(), (r) => r.id),
    notes: sort(await d.exerciseNotes.toArray(), (r) => r.exerciseId),
    kv: sort((await d.kv.toArray()).filter((r) => r.key !== 'seedVersion'), (r) => r.key),
    stats: sort(await d.entryStats.toArray(), (r) => r.entryId),
  };
};

describe('rebuilding statistics', () => {
  it('gives exactly what the incremental updates gave, through edits, deletes and a body weight change', async () => {
    const BW = 'push_up';
    await repo.saveBodyWeight(70, at(8, 1));
    const a = await workout(2, [[60, 8], [60, 8], [60, 7]]);
    await workout(3, [[0, 15], [0, 12]], { exercise: BW });
    const b = await workout(5, [[62.5, 8], [62.5, 8]]);
    await workout(7, [[0, 18], [0, 14]], { exercise: BW });
    await workout(9, [[65, 6], [65, 5]]);
    const c = await workout(12, [[60, 12], [60, 11], [60, 10]]);
    const [set] = await db.sets.where('entryId').equals(b.entryId).toArray();
    await repo.updateSet(set.id, { reps: 11, weightKg: 70 });
    await repo.deleteSet((await db.sets.where('entryId').equals(a.entryId).toArray())[0].id);
    await repo.saveBodyWeight(74, at(8, 6));
    await repo.deleteSession(c.sessionId);
    await workout(14, [[67.5, 6], [67.5, 6]]);
    const before = (await dump(db)).stats;
    expect(before.length).toBeGreaterThan(5);
    await repo.rebuildAllStats();
    expect((await dump(db)).stats).toEqual(before);
  });
  it('and on the sample data too', async () => {
    await loadSampleData(db, repo, at(12, 12));
    const before = (await dump(db)).stats;
    expect(before.length).toBeGreaterThan(100);
    await repo.rebuildAllStats();
    expect((await dump(db)).stats).toEqual(before);
  });
});

describe('export, delete everything, import', () => {
  it('gives back identical workouts, sets, felt, pain, weights, notes, settings, profile and gym, and identical charts', async () => {
    await loadSampleData(db, repo, at(12, 12));
    await repo.saveProfile({ goal: 'gain', heightCm: 181, birthYear: 1998, sex: 'male' }, at(9, 2));
    await repo.saveGym({ barKg: 15, smallestPlateKg: 2.5, dumbbellsKg: [5, 10, 15] });
    await repo.setMachineNote('lat_pulldown_wide_grip', 'seat 4, "pin" 7');
    await repo.setFormNote('barbell_bench_press', 'elbows in, feel it in the chest');
    await repo.setStackStep('lat_pulldown_wide_grip', 2.5);
    await repo.saveSettings({ rirEnabled: true, keepAwake: false, restSeconds: 90, countVolumeByFelt: true, theme: 'dark' });
    await repo.setTarget('lats', { min: 6, max: 12 });
    await repo.setRepRange(BENCH, { min: 5, max: 8 });
    await repo.setHidden('chin_up', true);
    await repo.saveBodyWeight(75.4, at(8, 12));
    await repo.saveMeasurements({ waistCm: 82 }, at(8, 12));

    const before = await dump(db);
    const charts = { lifts: await repo.liftSummaries(at(12, 12)), inputs: await repo.progressInputs(), feed: await repo.feedHistory() };
    const file = await repo.exportBackup();
    expect(backupCounts(file).workouts).toBe(before.sessions.length);
    expect(file.tables.sets).toHaveLength(before.sets.length);

    // through JSON, as a real file would be
    const raw = JSON.parse(JSON.stringify(file));
    await repo.wipe();
    expect((await db.sessions.count()) + (await db.sets.count()) + (await db.bodyLogs.count())).toBe(0);
    expect((await repo.importBackup(raw)).ok).toBe(true);

    const after = await dump(db);
    expect(after).toEqual(before);
    expect({ lifts: await repo.liftSummaries(at(12, 12)), inputs: await repo.progressInputs(), feed: await repo.feedHistory() }).toEqual(charts);
    expect(await repo.getProfile()).toMatchObject({ goal: 'gain', goalSetOn: '2026-11-02', heightCm: 181 });
    expect((await repo.getGym()).dumbbellsKg).toEqual([5, 10, 15]);
    expect((await db.exercises.get('chin_up'))?.hidden).toBe(true);
    expect((await db.exercises.get(BENCH))?.repRangeOverride).toEqual({ min: 5, max: 8 });
  });
  it('findings are worked out again after the restore', async () => {
    await workout(2, [[60, 8], [60, 8], [60, 8]]);
    await workout(9, [[60, 10], [60, 10], [60, 10]]);
    const file = await repo.exportBackup();
    await repo.wipe();
    await repo.importBackup(file);
    expect(await db.suggestions.get(`P1:${BENCH}`)).toBeTruthy();
  });
});
