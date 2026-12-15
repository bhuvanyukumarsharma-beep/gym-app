import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { GymDB } from '@/data/db';
import { createRepo, type Repo } from '@/data/repo';
import { SEED } from '@/data/seed';
import { CALI_SEED } from '@/data/caliSeed';
import type { ExerciseForm } from '@/domain/exercises';
import type { Day } from '@/types';

let n = 0;
let db: GymDB;
let repo: Repo;

beforeEach(async () => {
  db = new GymDB(`picker-${++n}`);
  repo = createRepo(db);
  await repo.init();
});

/** A finished workout on Nov `day` 2026 with these exercises, each with the given sets. */
async function workout(day: number, kind: Day | 'other', exercises: [string, [number, number][]][]) {
  const start = new Date(2026, 10, day, 18, 0);
  const id = await repo.startSession(kind, exercises.map(([e]) => e), start);
  const entries = await db.entries.where('sessionId').equals(id).sortBy('order');
  for (const [i, [, sets]] of exercises.entries()) {
    for (const [w, r] of sets) await repo.logSet(entries[i].id, { weightKg: w, reps: r }, new Date(2026, 10, day, 18, 10 + i));
  }
  await repo.finishSession(id, new Date(2026, 10, day, 19, 0));
  return id;
}

const customForm = (o: Partial<ExerciseForm> = {}): ExerciseForm => ({
  name: 'Cable Crossover Press', day: 'push', equipment: 'cable', category: 'isolation', measure: 'reps',
  unilateral: false, apparatus: ['cable_station'], primary: ['chest_upper'], secondary: [], repMin: 10, repMax: 15,
  incrementKg: 2.5, jointStress: [], cue: '', ...o,
});

describe('usualFor', () => {
  it('is empty until two finished sessions of that day exist', async () => {
    await workout(1, 'push', [['barbell_bench_press', [[60, 8]]]]);
    expect(await repo.usualFor('push')).toEqual([]);
  });

  it('applies the 2-of-last-4 rule and keeps your usual order', async () => {
    await workout(1, 'push', [['barbell_bench_press', [[60, 8]]], ['pec_deck', [[40, 12]]], ['incline_dumbbell_press', [[20, 10]]]]);
    await workout(4, 'push', [['barbell_bench_press', [[60, 8]]], ['incline_dumbbell_press', [[20, 10]]]]);
    await workout(8, 'push', [['barbell_bench_press', [[62.5, 8]]], ['pec_deck', [[40, 12]]], ['incline_dumbbell_press', [[22, 8]]]]);
    // median positions: bench 0, pec deck 1 (sessions 1 and 3), incline 2 (sessions 1 and 3 at 2, session 2 at 1)
    expect(await repo.usualFor('push')).toEqual(['barbell_bench_press', 'pec_deck', 'incline_dumbbell_press']);
  });

  it('ignores exercises that were ticked but never logged, and unfinished workouts', async () => {
    const a = await repo.startSession('push', ['barbell_bench_press', 'pec_deck']);
    const [first] = await db.entries.where('sessionId').equals(a).sortBy('order');
    await repo.logSet(first.id, { weightKg: 60, reps: 8 });
    await repo.finishSession(a);
    await workout(5, 'push', [['barbell_bench_press', [[60, 8]]]]);
    expect(await repo.usualFor('push')).toEqual(['barbell_bench_press']);
  });

  it('includes an exercise from another day type you did twice on this one', async () => {
    await workout(1, 'push', [['barbell_bench_press', [[60, 8]]], ['face_pull', [[20, 12]]]]);
    await workout(4, 'push', [['barbell_bench_press', [[60, 8]]], ['face_pull', [[20, 12]]]]);
    const usual = await repo.usualFor('push');
    expect(usual).toContain('face_pull');
  });

  it('Other uses the last Other sessions', async () => {
    await workout(1, 'other', [['barbell_bench_press', [[60, 8]]]]);
    await workout(2, 'other', [['barbell_bench_press', [[60, 8]]]]);
    await workout(3, 'push', [['pec_deck', [[40, 12]]]]);
    expect(await repo.usualFor('other')).toEqual(['barbell_bench_press']);
  });
});

describe('same as last time', () => {
  it('copies the last finished session of that day, in order, only exercises that were logged', async () => {
    await workout(1, 'push', [['pec_deck', [[40, 12]]]]);
    const a = await repo.startSession('push', ['barbell_bench_press', 'cable_fly_mid', 'incline_dumbbell_press'], new Date(2026, 10, 5, 18));
    const entries = await db.entries.where('sessionId').equals(a).sortBy('order');
    await repo.logSet(entries[2].id, { weightKg: 20, reps: 10 });
    await repo.logSet(entries[0].id, { weightKg: 60, reps: 8 });
    await repo.finishSession(a, new Date(2026, 10, 5, 19));
    await workout(6, 'pull', [['lat_pulldown', [[50, 10]]]]);

    expect(await repo.lastSessionExercises('push')).toEqual(['barbell_bench_press', 'incline_dumbbell_press']);
    const id = await repo.startSessionLike('push', new Date(2026, 10, 9, 10));
    expect(id).toBeTruthy();
    const copied = await db.entries.where('sessionId').equals(id!).sortBy('order');
    expect(copied.map((e) => e.exerciseId)).toEqual(['barbell_bench_press', 'incline_dumbbell_press']);
    expect((await db.sessions.get(id!))?.day).toBe('push');
    expect(await db.sets.count()).toBe(4); // the copy has no sets of its own
  });

  it('returns null with no history and refuses while a workout is open', async () => {
    expect(await repo.startSessionLike('legs')).toBeNull();
    await workout(1, 'legs', [['back_squat', [[80, 5]]]]);
    await repo.startSession('push', ['pec_deck']);
    await expect(repo.startSessionLike('legs')).rejects.toThrow(/already open/);
  });
});

describe('pickerStats', () => {
  it('counts sessions in the last 56 days, last date and last top set', async () => {
    await workout(1, 'push', [['barbell_bench_press', [[60, 8], [62.5, 6]]]]);
    await workout(8, 'push', [['barbell_bench_press', [[60, 10], [60, 9]]]]);
    const stats = await repo.pickerStats(new Date(2026, 10, 11));
    const s = stats.get('barbell_bench_press')!;
    expect(s.recentSessions).toBe(2);
    expect(s.lastDate).toBe('2026-11-08');
    expect(s.lastTop).toMatchObject({ weightKg: 60, reps: 10 });
    expect(stats.get('pec_deck')).toBeUndefined();
  });

  it('does not count sessions older than 56 days as recent', async () => {
    await workout(1, 'push', [['barbell_bench_press', [[60, 8]]]]);
    const stats = await repo.pickerStats(new Date(2027, 0, 20)); // 80 days later
    expect(stats.get('barbell_bench_press')).toMatchObject({ recentSessions: 0, lastDate: '2026-11-01' });
  });
});

describe('recentPerformances', () => {
  it('returns the last three sessions that had sets, newest first', async () => {
    for (const d of [1, 3, 5, 7]) await workout(d, 'push', [['barbell_bench_press', [[60 + d, 8]]]]);
    const rows = await repo.recentPerformances('barbell_bench_press', 3);
    expect(rows.map((r) => r.date)).toEqual(['2026-11-07', '2026-11-05', '2026-11-03']);
    expect(rows[0].sets[0].weightKg).toBe(67);
  });
});

describe('stale workouts', () => {
  it('finishes at the time of the last set', async () => {
    const id = await repo.startSession('push', ['barbell_bench_press'], new Date(2026, 10, 10, 18, 0));
    const [e] = await db.entries.where('sessionId').equals(id).toArray();
    await repo.logSet(e.id, { weightKg: 60, reps: 8 }, new Date(2026, 10, 10, 20, 10));
    await repo.finishStale(id, new Date(2026, 10, 11, 9, 0));
    const s = await db.sessions.get(id);
    expect(s?.status).toBe('finished');
    expect(s?.endedAt).toMatch(/^2026-11-10T20:10:00/);
  });
  it('discards a stale workout with no sets', async () => {
    const id = await repo.startSession('push', ['barbell_bench_press'], new Date(2026, 10, 10, 18, 0));
    expect(await repo.finishStale(id)).toBe(false);
    expect(await db.sessions.get(id)).toBeUndefined();
  });
});

describe('your own exercises', () => {
  it('creates one that shows up in its day, with a fixed id and source custom', async () => {
    const res = await repo.createCustomExercise(customForm(), new Date(2026, 10, 11, 10));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const e = await db.exercises.get(res.id);
    expect(e).toMatchObject({ source: 'custom', day: 'push', hidden: false, name: 'Cable Crossover Press' });
    expect(res.id).toMatch(/^custom_cable_crossover_press_[a-z0-9]{4}$/);
    expect((await db.exercises.where('day').equals('push').toArray()).length).toBe([...SEED.exercises, ...CALI_SEED.exercises].filter((x) => x.day === 'push').length + 1);
  });

  it('refuses an invalid form and a duplicate name (including seed names)', async () => {
    const bad = await repo.createCustomExercise(customForm({ name: '', primary: [] }));
    expect(bad.ok).toBe(false);
    const dup = await repo.createCustomExercise(customForm({ name: 'barbell bench press' }));
    expect(dup.ok).toBe(false);
    if (!dup.ok) expect(dup.errors.name).toMatch(/already have/);
    expect(await db.exercises.count()).toBe(SEED.exercises.length + CALI_SEED.exercises.length);
  });

  it('edits keep the id, and renaming to your own name is fine', async () => {
    const res = await repo.createCustomExercise(customForm());
    if (!res.ok) throw new Error('create failed');
    const upd = await repo.updateCustomExercise(res.id, customForm({ name: 'Cable Crossover Press', cue: 'slow' }));
    expect(upd.ok).toBe(true);
    expect((await db.exercises.get(res.id))?.cue).toBe('slow');
    const ren = await repo.updateCustomExercise(res.id, customForm({ name: 'Cable Press Down Low' }));
    expect(ren.ok).toBe(true);
    expect((await db.exercises.get(res.id))?.name).toBe('Cable Press Down Low');
    expect((await db.exercises.get(res.id))?.id).toBe(res.id);
  });

  it('will not edit or delete a built-in exercise', async () => {
    expect((await repo.updateCustomExercise('pec_deck', customForm({ name: 'Zzz' }))).ok).toBe(false);
    expect((await repo.deleteCustomExercise('pec_deck')).ok).toBe(false);
    expect(await db.exercises.get('pec_deck')).toBeDefined();
  });

  it('deletes a custom exercise without sets, but never one with logged sets', async () => {
    const a = await repo.createCustomExercise(customForm({ name: 'Unused one' }));
    const b = await repo.createCustomExercise(customForm({ name: 'Used one' }));
    if (!a.ok || !b.ok) throw new Error('create failed');
    await workout(2, 'push', [[b.id, [[20, 10]]]]);
    expect((await repo.deleteCustomExercise(a.id)).ok).toBe(true);
    expect(await db.exercises.get(a.id)).toBeUndefined();
    const refused = await repo.deleteCustomExercise(b.id);
    expect(refused.ok).toBe(false);
    expect(await db.exercises.get(b.id)).toBeDefined();
  });

  it('survives export -> wipe -> import, hidden state included', async () => {
    const res = await repo.createCustomExercise(customForm());
    if (!res.ok) throw new Error('create failed');
    await repo.setHidden(res.id, true);
    await repo.setHidden('pec_deck', true);
    await workout(3, 'push', [[res.id, [[20, 10]]]]);
    const file = JSON.parse(JSON.stringify(await repo.exportBackup()));
    await repo.wipe();
    expect(await db.exercises.get(res.id)).toBeUndefined();
    const restored = await repo.importBackup(file);
    expect(restored.ok).toBe(true);
    expect(await db.exercises.get(res.id)).toMatchObject({ name: 'Cable Crossover Press', source: 'custom', hidden: true });
    expect((await db.exercises.get('pec_deck'))?.hidden).toBe(true);
  });
});

describe('hide and unhide', () => {
  it('toggles hidden on any exercise and keeps its history', async () => {
    await workout(1, 'push', [['pec_deck', [[40, 12]]]]);
    await repo.setHidden('pec_deck', true);
    expect((await db.exercises.get('pec_deck'))?.hidden).toBe(true);
    expect(await db.sets.count()).toBe(1);
    await repo.setHidden('pec_deck', false);
    expect((await db.exercises.get('pec_deck'))?.hidden).toBe(false);
  });
});
