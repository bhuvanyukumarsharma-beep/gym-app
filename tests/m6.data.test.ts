import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { GymDB } from '@/data/db';
import { createRepo, type Repo } from '@/data/repo';
import { SEED } from '@/data/seed';
import { regionVisual } from '@/domain/bodymap';
import { dayHints, buildWeeklyReport } from '@/domain/weekly';
import type { Suggestion } from '@/types';

let n = 0;
let db: GymDB;
let repo: Repo;
beforeEach(async () => {
  db = new GymDB(`m6-${++n}`);
  repo = createRepo(db);
  await repo.init();
});

const at = (h: number, day: number, month = 10, min = 0) => new Date(2026, month, day, h, min);
const exById = new Map(SEED.exercises.map((e) => [e.id, e]));

async function workout(day: number, exercise: string, sets: number, opts: { month?: number; h?: number; min?: number; kind?: 'push' | 'pull' | 'legs' } = {}) {
  const month = opts.month ?? 10;
  const id = await repo.startSession(opts.kind ?? 'push', [exercise], at(opts.h ?? 18, day, month, opts.min ?? 0));
  const [e] = await db.entries.where('sessionId').equals(id).toArray();
  for (let i = 0; i < sets; i++) await repo.logSet(e.id, { weightKg: 60, reps: 10 }, at(opts.h ?? 18, day, month, opts.min ?? 0));
  await repo.finishSession(id, at(20, day, month));
  return id;
}

describe('profile', () => {
  it('is empty until you set it; the first goal starts today', async () => {
    expect(await repo.getProfile()).toBeNull();
    const p = await repo.saveProfile({ goal: 'gain' }, at(9, 12));
    expect(p).toMatchObject({ goal: 'gain', goalSetOn: '2026-11-12' });
    expect(await repo.getProfile()).toEqual(p);
  });
  it('changing the goal restarts the band on that day; changing details does not', async () => {
    await repo.saveProfile({ goal: 'gain' }, at(9, 2));
    const same = await repo.saveProfile({ heightCm: 181, sex: 'male' }, at(9, 5));
    expect(same).toMatchObject({ goal: 'gain', goalSetOn: '2026-11-02', heightCm: 181, sex: 'male' });
    const again = await repo.saveProfile({ goal: 'gain' }, at(9, 6));
    expect(again.goalSetOn).toBe('2026-11-02');
    const changed = await repo.saveProfile({ goal: 'lose' }, at(9, 9));
    expect(changed).toMatchObject({ goal: 'lose', goalSetOn: '2026-11-09', heightCm: 181 });
  });
  it('two saves at once (leaving one field, then the next) keep both', async () => {
    await repo.saveProfile({ goal: 'gain' }, at(9, 2));
    await Promise.all([repo.saveProfile({ heightCm: 181 }, at(9, 3)), repo.saveProfile({ birthYear: 1998 }, at(9, 3)), repo.saveProfile({ sex: 'male' }, at(9, 3))]);
    expect(await repo.getProfile()).toMatchObject({ goal: 'gain', heightCm: 181, birthYear: 1998, sex: 'male' });
  });
  it('drops numbers out of range and lets you clear a detail', async () => {
    await repo.saveProfile({ goal: 'maintain', heightCm: 5, birthYear: 1990 }, at(9, 2));
    const p = await repo.getProfile();
    expect(p?.heightCm).toBeUndefined();
    expect(p?.birthYear).toBe(1990);
    await repo.saveProfile({ birthYear: undefined }, at(9, 3));
    expect((await repo.getProfile())?.birthYear).toBeUndefined();
  });
  it('is part of a backup (it lives in kv) and comes back after a restore', async () => {
    await repo.saveProfile({ goal: 'lose', heightCm: 175 }, at(9, 2));
    const file = await repo.exportBackup();
    await repo.wipe();
    expect(await repo.getProfile()).toBeNull();
    await repo.importBackup(file);
    expect(await repo.getProfile()).toMatchObject({ goal: 'lose', heightCm: 175, goalSetOn: '2026-11-02' });
  });
});

describe('week boundaries', () => {
  it('a workout that starts at 11:30 pm on Sunday belongs to the week that ends that day', async () => {
    await workout(8, 'barbell_bench_press', 3, { h: 23, min: 30 }); // Sunday 8 Nov, 23:30, finished after midnight
    const inputs = await repo.progressInputs();
    expect(inputs.sessions[0].date).toBe('2026-11-08');
    const base = { stats: inputs.stats, sessions: inputs.sessions, pain: [], logs: [], exById, regions: SEED.muscleRegions, profile: null, suggestions: [], today: '2026-11-12' };
    expect(buildWeeklyReport(base, '2026-11-02').sessions.total).toBe(1);
    expect(buildWeeklyReport(base, '2026-11-09').sessions.total).toBe(0);
    expect(buildWeeklyReport(base, '2026-11-02').regions.find((r) => r.id === 'chest_lower')?.sets).toBe(3);
  });
  it('and one at 12:05 am on Monday belongs to the new week', async () => {
    await workout(9, 'barbell_bench_press', 3, { h: 0, min: 5 });
    const inputs = await repo.progressInputs();
    const base = { stats: inputs.stats, sessions: inputs.sessions, pain: [], logs: [], exById, regions: SEED.muscleRegions, profile: null, suggestions: [], today: '2026-11-12' };
    expect(buildWeeklyReport(base, '2026-11-09').sessions.total).toBe(1);
    expect(buildWeeklyReport(base, '2026-11-02').sessions.total).toBe(0);
  });
});

describe('the weekly run', () => {
  it('on a new Monday stores W1 findings from last week and the date it ran; the day picker hint reads them', async () => {
    // last full week (2-8 Nov): 3 bench sets and nothing else, so mid and lower chest is far below its target
    await workout(3, 'barbell_bench_press', 3, { month: 10, kind: 'push' });
    await workout(10, 'barbell_bench_press', 3, { month: 10, kind: 'push' });
    await repo.openedApp(at(9, 12)); // Thursday 12 Nov
    expect((await repo.getSettings()).lastWeeklyRunAt).toBe('2026-11-09');
    const rows = await db.suggestions.toArray();
    const w1 = rows.find((r) => r.id === 'W1:chest_lower');
    expect(w1?.message).toContain('Mid & lower chest: 3 sets last week (target 10–20). Add 4 sets of Barbell Bench Press on Push day.');
    expect(w1?.exerciseId).toBe('barbell_bench_press');
    expect(dayHints(rows, (id) => exById.get(id)?.day, '2026-11-12')).toEqual({ push: 'chest_lower' });
  });
  it('a hidden (dismissed) finding makes no hint', () => {
    const row: Suggestion = { id: 'W1:lats', ruleId: 'W1', targetId: 'lats', exerciseId: 'barbell_row', priority: 4, message: 'm', why: [], fingerprint: 'f', createdAt: '2026-11-09T09:00:00+05:30', dismissedUntil: '2026-11-20' };
    expect(dayHints([row], (id) => exById.get(id)?.day, '2026-11-12')).toEqual({});
    expect(dayHints([row], (id) => exById.get(id)?.day, '2026-11-20')).toEqual({ pull: 'lats' });
  });
  it('B1 appears once the goal is set and the rate is off, and goes when you change to a goal it fits', async () => {
    const weigh = async (date: string, kg: number) => db.bodyLogs.add({ id: `w${date}`, date, weightKg: kg });
    for (const d of ['2026-10-27', '2026-10-28', '2026-10-29']) await weigh(d, 70);
    for (const d of ['2026-11-10', '2026-11-11', '2026-11-12']) await weigh(d, 72);
    await repo.saveProfile({ goal: 'gain' }, at(9, 1));
    await repo.refreshSuggestions(['B1'], { now: at(9, 12) });
    expect((await db.suggestions.get('B1:global'))?.message).toBe('Up 1 kg a week; your goal is a slow bulk.');
    await repo.saveProfile({ goal: 'maintain' }, at(9, 12));
    expect((await db.suggestions.get('B1:global'))?.message).toBe('Up 1 kg a week; your goal is maintenance.');
  });
  it('no profile means no B1', async () => {
    for (const d of ['2026-10-27', '2026-10-28', '2026-10-29']) await db.bodyLogs.add({ id: `a${d}`, date: d, weightKg: 70 });
    for (const d of ['2026-11-10', '2026-11-11', '2026-11-12']) await db.bodyLogs.add({ id: `b${d}`, date: d, weightKg: 75 });
    await repo.refreshSuggestions(['B1'], { now: at(9, 12) });
    expect(await db.suggestions.get('B1:global')).toBeUndefined();
  });
});

describe('the recurring outline on the pain heat map', () => {
  it('is drawn only on regions marked recurring, and only in heat map mode', () => {
    expect(regionVisual('biceps', { mode: 'heatmap', heat: { biceps: 3 }, recurring: { biceps: true } })).toEqual({ heat: 3, recurring: true });
    expect(regionVisual('biceps', { mode: 'heatmap', heat: { biceps: 3 } })).toEqual({ heat: 3 });
    expect(regionVisual('biceps', { mode: 'display', recurring: { biceps: true } })).toEqual({});
  });
});
