import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GymDB } from '@/data/db';
import { createRepo, type Repo } from '@/data/repo';
import { homeSuggestions } from '@/domain/rules/engine';

let n = 0;
let db: GymDB;
let repo: Repo;
// The fixtures are fixed in November 2026, but some repo paths (edit, restore) read the real clock.
// Pin "today" so a long gap since the fixtures doesn't turn every target into P5 (back after a break).
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 10, 18, 12, 0));
  db = new GymDB(`m5b-${++n}`);
  repo = createRepo(db);
  await repo.init();
});
afterEach(() => {
  vi.useRealTimers();
});

const at = (h: number, day: number, month = 10) => new Date(2026, month, day, h, 0);
const BENCH = 'barbell_bench_press';

async function workout(day: number, sets: [number, number][], opts: { month?: number; exercise?: string } = {}) {
  const month = opts.month ?? 10;
  const id = await repo.startSession('push', [opts.exercise ?? BENCH], at(18, day, month));
  const [e] = await db.entries.where('sessionId').equals(id).toArray();
  for (const [w, r] of sets) await repo.logSet(e.id, { weightKg: w, reps: r }, at(18, day, month));
  await repo.finishSession(id, at(19, day, month));
  return { sessionId: id, entryId: e.id };
}
const rows = () => db.suggestions.toArray();
const ids = async () => (await rows()).map((r) => r.id).sort();

describe('rules run when a workout is finished', () => {
  it('stores the next target and the new record for the exercise', async () => {
    await workout(2, [[60, 8], [60, 8]]);
    await workout(9, [[60, 10], [60, 10], [60, 10]]);
    const got = await ids();
    expect(got).toContain(`P1:${BENCH}`);
    expect(got).toContain(`I1:${BENCH}`);
    const p1 = await db.suggestions.get(`P1:${BENCH}`);
    expect(p1?.target?.weightKg).toBe(62.5);
    expect(p1?.exerciseId).toBe(BENCH);
  });
  it('editing a finished workout re-runs them: the old target goes, the new one replaces it', async () => {
    await workout(2, [[60, 8], [60, 8]]);
    const second = await workout(9, [[60, 10], [60, 10], [60, 10]]);
    expect(await ids()).toContain(`P1:${BENCH}`);
    const sets = await db.sets.where('entryId').equals(second.entryId).toArray();
    for (const s of sets) await repo.updateSet(s.id, { reps: 7 });
    const after = await ids();
    expect(after).not.toContain(`P1:${BENCH}`);
    expect(after).toContain(`P2:${BENCH}`);
  });
  it('deleting the workout removes its findings', async () => {
    await workout(2, [[60, 8], [60, 8]]);
    const second = await workout(9, [[60, 10], [60, 10], [60, 10]]);
    await repo.deleteSession(second.sessionId);
    expect((await ids()).filter((i) => i.startsWith('I1') || i.startsWith('P1'))).toEqual([]);
  });
});

describe('S1 straight after a sharp pain mark', () => {
  it('is stored at once, is the first thing on Home, can be dismissed until tomorrow, and goes when the mark is deleted', async () => {
    const now = at(18, 12);
    const id = await repo.startSession('push', [BENCH], now);
    const [e] = await db.entries.where('sessionId').equals(id).toArray();
    await repo.logSet(e.id, { weightKg: 60, reps: 10 }, now);
    const markId = await repo.addPain({ kind: 'joint', locationId: 'shoulder', side: 'l', severity: 3 }, { sessionId: id, entryId: e.id }, now);
    const [s1] = (await rows()).filter((r) => r.ruleId === 'S1');
    expect(s1.message).toContain('Sharp pain, left shoulder, Barbell Bench Press. Stop this exercise today.');
    expect(homeSuggestions(await rows(), '2026-11-12')[0].id).toBe(s1.id);
    await repo.dismissSuggestion(s1.id, now);
    expect(homeSuggestions(await rows(), '2026-11-12')).toHaveLength(0);
    expect(homeSuggestions(await rows(), '2026-11-13')).toHaveLength(1);
    await repo.deletePain(markId);
    expect((await rows()).filter((r) => r.ruleId === 'S1')).toHaveLength(0);
  });
  it('mild pain makes no S1', async () => {
    const id = await repo.startSession('push', [BENCH], at(18, 12));
    await repo.addPain({ kind: 'muscle', locationId: 'biceps', side: 'l', severity: 1 }, { sessionId: id, entryId: null }, at(18, 12));
    expect((await rows()).filter((r) => r.ruleId === 'S1')).toHaveLength(0);
  });
});

describe('S3 lowers the next target after pain twice in a row', () => {
  it('is stored with the cut weight when the second painful workout is finished', async () => {
    const a = await workout(2, [[60, 8], [60, 8]]);
    await repo.addPain({ kind: 'joint', locationId: 'elbow', side: 'r', severity: 2 }, { sessionId: a.sessionId, entryId: a.entryId }, at(18, 2));
    const b = await workout(9, [[60, 8], [60, 8]]);
    await repo.addPain({ kind: 'joint', locationId: 'elbow', side: 'r', severity: 2 }, { sessionId: b.sessionId, entryId: b.entryId }, at(19, 9));
    const s3 = await db.suggestions.get(`S3:${BENCH}`);
    expect(s3?.target?.weightKg).toBe(50);
    expect(s3?.priority).toBe(1);
  });
});

describe('dismiss and snooze', () => {
  it('hides a card for 14 days and shows it again when the numbers get worse', async () => {
    const mark = (d: number, session: string) => repo.addPain({ kind: 'joint', locationId: 'knee', side: 'r', severity: 2 }, { sessionId: session, entryId: null }, at(18, d));
    const sA = await repo.startSession('legs', [BENCH], at(17, 6));
    const sB = await repo.startSession('legs', [BENCH], at(17, 8));
    const sC = await repo.startSession('legs', [BENCH], at(17, 10));
    for (const [d, s] of [[6, sA], [8, sB], [10, sC]] as const) await mark(d, s);
    const [s2] = (await rows()).filter((r) => r.ruleId === 'S2');
    expect(s2.message).toContain('Right knee pain in 3 workouts');
    await repo.dismissSuggestion(s2.id, at(18, 10));
    expect(homeSuggestions(await rows(), '2026-11-20')).toHaveLength(0);
    expect(homeSuggestions(await rows(), '2026-11-24')).toHaveLength(1);
    const sD = await repo.startSession('legs', [BENCH], at(17, 11));
    await mark(11, sD);
    const [again] = (await rows()).filter((r) => r.ruleId === 'S2');
    expect(again.dismissedUntil).toBeUndefined();
    expect(homeSuggestions(await rows(), '2026-11-12')).toHaveLength(1);
  });
});

describe('deload', () => {
  it('G2 fires after 6 weeks without a light week; accepting marks the next workouts as deload and clears the card', async () => {
    await workout(2, [[60, 8], [60, 8]], { month: 8 }); // 2026-09-02
    await workout(5, [[60, 8], [60, 8]], { month: 10 });
    await repo.openedApp(at(12, 12));
    const g2 = await db.suggestions.get('G2:global');
    expect(g2?.action).toBe('deload');
    await repo.acceptDeload(at(12, 12));
    expect(await db.suggestions.get('G2:global')).toBeUndefined();
    const during = await repo.startSession('push', [BENCH], at(18, 14));
    expect((await db.sessions.get(during))?.isDeload).toBe(true);
    const after = await repo.startSession('push', [BENCH], at(18, 20));
    expect((await db.sessions.get(after))?.isDeload).toBe(false);
    await repo.setSessionDeload(after, true);
    expect((await db.sessions.get(after))?.isDeload).toBe(true);
  });
});

describe('app opened', () => {
  it('stores the Monday of the weekly run once', async () => {
    await repo.openedApp(at(12, 12));
    expect((await repo.getSettings()).lastWeeklyRunAt).toBe('2026-11-09');
    await repo.saveSettings({ lastWeeklyRunAt: '2026-11-02' });
    await repo.openedApp(at(12, 12));
    expect((await repo.getSettings()).lastWeeklyRunAt).toBe('2026-11-09');
  });
  it('P5 turns up for an exercise left alone more than 14 days', async () => {
    await workout(1, [[100, 8], [100, 8]]);
    await workout(3, [[100, 8], [100, 8]]);
    await repo.openedApp(at(12, 25));
    const p5 = await db.suggestions.get(`P5:${BENCH}`);
    expect(p5?.target?.weightKg).toBe(90);
  });
});

describe('suggestions are derived data', () => {
  it('are left out of a backup, and rebuilt after a restore', async () => {
    await workout(2, [[60, 8], [60, 8]]);
    await workout(9, [[60, 10], [60, 10], [60, 10]]);
    const file = await repo.exportBackup();
    expect(Object.keys(file.tables)).not.toContain('suggestions');
    await repo.wipe();
    expect(await rows()).toHaveLength(0);
    await repo.importBackup(file);
    expect(await ids()).toContain(`P1:${BENCH}`);
  });
});
