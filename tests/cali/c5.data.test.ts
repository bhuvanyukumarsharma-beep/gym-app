// C5 data checks: timed workouts, the timer's place, warm-up ticks and greasing the groove through the repo (SPEC 7, 9, 15; CA-24, CA-25).
import 'fake-indexeddb/auto';
import { liveQuery } from 'dexie';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GymDB } from '@/data/db';
import { createRepo, type Repo } from '@/data/repo';
import { TIMER_READY } from '@/domain/cali/intervalTimer';
import { intervalSchedule } from '@/domain/cali/schedule';
import type { Entry } from '@/types';
import { caliSession, kit, reps, resetIds, saveFixture } from '../fixtures/cali/builders';

let n = 0;
let db: GymDB;
let repo: Repo;
beforeEach(async () => {
  resetIds();
  db = new GymDB(`c5-${++n}`);
  repo = createRepo(db);
  await repo.init();
  await repo.saveSettings({ trainingMode: 'both' });
  await repo.cali.saveKit(kit('wall', 'pullup_bar'));
});
const on = (day: number, h = 18, min = 0) => new Date(2026, 11, day, h, min);
const entriesOf = async (id: string) => (await db.entries.where('sessionId').equals(id).sortBy('order')) as Entry[];
const setsOf = async (entryId: string) => (await db.sets.where('entryId').equals(entryId).sortBy('order')).map((s) => ({ reps: s.reps, seconds: s.seconds, side: s.side, type: s.type }));

describe('a free timed workout (SPEC 5, 7.5)', () => {
  it('keeps its format and size, with targets for it', async () => {
    const id = await repo.cali.startCaliSession('full', ['push_up', 'air_squat'], on(16), { format: 'emom', formatPlan: { minutes: 10 } });
    expect(await db.sessions.get(id)).toMatchObject({ format: 'emom', formatPlan: { minutes: 10 } });
    const rows = await entriesOf(id);
    expect(rows.map((e) => [e.prescription?.ruleId, e.prescription?.sets])).toEqual([['FORMAT', 5], ['FORMAT', 5]]);
    expect((await repo.cali.prescriptionFor(rows[0].id, on(16)))!.prescription).toMatchObject({ ruleId: 'FORMAT', sets: 5 });
  });
  it('a circuit rests 15 s between exercises', async () => {
    const id = await repo.cali.startCaliSession('full', ['push_up', 'air_squat'], on(16), { format: 'circuit', formatPlan: { rounds: 2, restBetweenRoundsS: 90 } });
    expect((await entriesOf(id)).map((e) => e.prescription?.restS)).toEqual([15, 15]);
  });
  it('a third exercise shares the minutes', async () => {
    const id = await repo.cali.startCaliSession('full', ['push_up', 'air_squat'], on(16), { format: 'emom', formatPlan: { minutes: 10 } });
    await repo.addExercises(id, ['plank']);
    await repo.cali.refreshSessionRx(id, on(16));
    expect((await entriesOf(id)).map((e) => e.prescription?.sets)).toEqual([4, 3, 3]);
  });
  it('a backup keeps the size, and one made without it still opens', async () => {
    const id = await repo.cali.startCaliSession('full', ['push_up'], on(16), { format: 'circuit', formatPlan: { rounds: 4, restBetweenRoundsS: 60 } });
    await repo.logSet((await entriesOf(id))[0].id, { weightKg: null, reps: 5 }, on(16));
    await repo.finishSession(id, on(16, 19));
    const file = JSON.parse(JSON.stringify(await repo.exportBackup(on(17))));
    await repo.importBackup(file);
    expect((await db.sessions.get(id))!.formatPlan).toEqual({ rounds: 4, restBetweenRoundsS: 60 });
    delete file.tables.sessions[0].formatPlan;
    expect((await repo.importBackup(file)).ok).toBe(true);
  });
});

describe('a plan conditioning session', () => {
  it('starts with the size the plan screen shows, and keeps its targets on a refresh', async () => {
    const p = await repo.cali.createPlan({ goalId: 'conditioning', days: 3, minutes: 45, preferredDays: [1, 3, 5] }, on(16));
    const view = (await repo.cali.planView(on(16)))!;
    for (const s of view.sessions) {
      const id = await repo.cali.startPlanSession(p.id, s.key, on(16));
      expect((await db.sessions.get(id))!.formatPlan).toEqual(s.formatPlan);
      const rows = await entriesOf(id);
      expect(rows.map((e) => e.prescription?.targets)).toEqual(s.slots.map((x) => x.prescription.targets));
      await repo.cali.refreshSessionRx(id, on(16, 18, 5));
      expect(await entriesOf(id)).toEqual(rows);
      await repo.deleteSession(id);
    }
  });
});

describe('logging from the timer (SPEC 9)', () => {
  it('logs the confirmed amount: reps, seconds for a hold, both sides when it is one side at a time', async () => {
    const id = await repo.cali.startCaliSession('full', ['push_up', 'plank', 'reverse_lunge'], on(16), { format: 'circuit', formatPlan: { rounds: 2, restBetweenRoundsS: 60 } });
    const [push, plank, lunge] = await entriesOf(id);
    await repo.cali.logTimed(push.id, [{ amount: 8, unit: 'reps' }], on(16, 18, 1));
    await repo.cali.logTimed(plank.id, [{ amount: 30, unit: 's' }], on(16, 18, 2));
    await repo.cali.logTimed(lunge.id, [{ amount: 6, unit: 'reps' }], on(16, 18, 3));
    expect(await setsOf(push.id)).toEqual([{ reps: 8, seconds: undefined, side: undefined, type: 'working' }]);
    expect((await setsOf(plank.id))[0]).toMatchObject({ reps: null, seconds: 30 });
    expect((await setsOf(lunge.id)).map((s) => [s.side, s.reps])).toEqual([['l', 6], ['r', 6]]);
  });
  it('a Tabata interval with no reps counted is kept as its 20 s, and breaks no record or total', async () => {
    const id = await repo.cali.startCaliSession('full', ['push_up'], on(16), { format: 'tabata' });
    const [e] = await entriesOf(id);
    await repo.cali.logTimed(e.id, [{ amount: 20, unit: 's' }, { amount: 7, unit: 'reps' }], on(16));
    await repo.finishSession(id, on(16, 19));
    expect((await setsOf(e.id)).map((s) => [s.reps, s.seconds])).toEqual([[null, 20], [7, undefined]]);
    expect(await db.entryStats.get(e.id)).toMatchObject({ workingSets: 2, volumeSets: 1, cali: { repsBest: { '0|': 7 } } });
  });
  it('CA-24: an AMRAP result becomes sets per exercise and stays on the workout', async () => {
    const id = await repo.cali.startCaliSession('full', ['push_up', 'air_squat'], on(16), { format: 'amrap', formatPlan: { minutes: 10 } });
    const rows = await entriesOf(id);
    const [a, b] = rows.map((e) => e.prescription!.targets[0]);
    await repo.cali.saveAmrap(id, 2, a + 3, on(16, 18, 12));
    expect(await db.sessions.get(id)).toMatchObject({ amrapRounds: 2, amrapExtraReps: a + 3 });
    expect((await setsOf(rows[0].id)).map((s) => s.reps)).toEqual([a, a, a]);
    expect((await setsOf(rows[1].id)).map((s) => s.reps)).toEqual([b, b, 3]);
  });
  it('logs nothing once the workout is finished', async () => {
    const [id] = await saveFixture(db, repo, caliSession('2026-12-14', 'push', [reps('push_up', [10])]));
    const [e] = await entriesOf(id);
    await repo.cali.logTimed(e.id, [{ amount: 8, unit: 'reps' }], on(16));
    expect(await setsOf(e.id)).toHaveLength(1);
  });
});

describe("the timer's place", () => {
  it('is kept for its own open workout only, and never goes in a backup', async () => {
    const id = await repo.cali.startCaliSession('full', ['push_up'], on(16), { format: 'emom', formatPlan: { minutes: 3 } });
    const phases = intervalSchedule('emom', { slots: [{ key: 'a', label: 'Push-ups' }], minutes: 3 });
    const run = { sessionId: id, phases, state: { ...TIMER_READY, status: 'running' as const, index: 1 }, savedAt: 5000 };
    await repo.cali.saveTimerRun(run);
    expect(await repo.cali.getTimerRun(id)).toEqual(run);
    expect(await repo.cali.getTimerRun('other')).toBeNull();
    expect((await repo.exportBackup(on(16))).tables.kv.map((r) => r.key)).not.toContain('cali.timerRun');
    await repo.cali.endTimerRun();
    expect(await repo.cali.getTimerRun(id)).toBeNull();
  });
});

describe('warm-up and cool-down ticks', () => {
  it('are kept on the workout, not as sets', async () => {
    const id = await repo.cali.startCaliSession('push', ['push_up'], on(16));
    await repo.cali.setTicks(id, 'warmupDone', ['wrist_circles', 'inchworm']);
    await repo.cali.setTicks(id, 'cooldownDone', ['pancake_stretch']);
    expect(await db.sessions.get(id)).toMatchObject({ warmupDone: ['wrist_circles', 'inchworm'], cooldownDone: ['pancake_stretch'] });
    expect(await db.sets.count()).toBe(0);
  });
});

describe('greasing the groove (SPEC 15, CA-25)', () => {
  const setup = { exerciseId: 'pull_up', setSize: 3, dailySets: 5, on: true };
  it('one tap logs a set of the planned size into today, the next day starts a new session', async () => {
    await repo.cali.saveGtg(setup);
    await repo.cali.logGtgSet({}, on(16, 9));
    await repo.cali.logGtgSet({}, on(16, 11));
    const s = (await repo.cali.gtgState(on(16, 12)))!;
    expect(s).toMatchObject({ done: 2, warnings: [], setup });
    const [session] = await db.sessions.toArray();
    expect(session).toMatchObject({ day: 'cali', caliFocus: 'gtg', status: 'finished', isDeload: false });
    expect((await db.sets.toArray()).map((x) => [x.reps, x.gtg])).toEqual([[3, true], [3, true]]);
    expect((await repo.cali.gtgState(on(17, 8)))!.done).toBe(0);
    await repo.cali.logGtgSet({ amount: 2, formBroke: true }, on(17, 9));
    expect(await db.sessions.count()).toBe(2);
    expect((await repo.cali.gtgState(on(17, 10)))!.warnings).toEqual(['GTG sets should feel easy. Make them smaller.']);
  });
  it('the Home card follows every tap by itself', async () => {
    await repo.cali.saveGtg(setup);
    const seen: (number | undefined)[] = [];
    const sub = liveQuery(async () => repo.cali.gtgState(on(16, 12))).subscribe((s) => void seen.push(s?.done));
    const shows = (done: number) => vi.waitFor(() => expect(seen.at(-1)).toBe(done));
    await shows(0);
    await repo.cali.logGtgSet({}, on(16, 9));
    await shows(1);
    const [last] = (await repo.cali.logGtgSet({}, on(16, 11)))!;
    await shows(2);
    await repo.deleteSet(last);
    await shows(1);
    sub.unsubscribe();
  });
  it('does not stop you starting a workout, and two quick taps share one session', async () => {
    await repo.cali.saveGtg(setup);
    await Promise.all([repo.cali.logGtgSet({}, on(16, 9)), repo.cali.logGtgSet({}, on(16, 9))]);
    expect(await db.sessions.count()).toBe(1);
    expect(await repo.getActiveSession()).toBeUndefined();
    await expect(repo.cali.startCaliSession('pull', ['pull_up'], on(16))).resolves.toBeTruthy();
  });
  it('off: nothing on Home and nothing logged; the size is remembered', async () => {
    await repo.cali.saveGtg(setup);
    await repo.cali.saveGtg({ ...setup, on: false });
    expect(await repo.cali.gtgState(on(16))).toBeNull();
    expect(await repo.cali.logGtgSet({}, on(16))).toBeNull();
    expect(await repo.cali.getGtg()).toEqual({ ...setup, on: false });
  });
  it('keeps the daily sets between 3 and 10 and refuses an exercise that is not for it', async () => {
    await repo.cali.saveGtg({ ...setup, dailySets: 40, setSize: 0 });
    expect(await repo.cali.getGtg()).toMatchObject({ dailySets: 10, setSize: 1 });
    await repo.cali.saveGtg({ ...setup, exerciseId: 'muscle_up' });
    expect((await repo.cali.getGtg())!.exerciseId).toBe('pull_up');
  });
  it('stays out of gym numbers: last time, targets, trends, counts and records (decision 1)', async () => {
    const gym = await repo.startSession('pull', ['pull_up'], on(14));
    const [e] = await entriesOf(gym);
    await repo.logSet(e.id, { weightKg: null, reps: 8 }, on(14, 18, 5));
    await repo.finishSession(gym, on(14, 19));
    const read = async () => ({
      past: await repo.pastEntries('pull_up'),
      previous: await repo.previousPerformance('pull_up', { id: 'next', startedAt: '2026-12-18T18:00:00+05:30' }),
      recent: await repo.recentPerformances('pull_up'),
      picker: (await repo.pickerStats(on(18))).get('pull_up'),
      cali: (await repo.cali.lastSets()).get('pull_up'),
      lifts: await repo.liftSummaries(on(18)),
      inputs: await repo.progressInputs(),
      stats: await repo.statsForExercise('pull_up'),
      usual: await repo.usualFor('pull'),
    });
    const before = await read();
    await repo.cali.saveGtg(setup);
    for (const h of [9, 11, 13]) await repo.cali.logGtgSet({}, on(16, h));
    expect(await read()).toEqual(before);
    await repo.rebuildAllStats();
    expect(await read()).toEqual(before);
    expect((await repo.setsCsvRows()).length).toBe(4);
  });
  it('deleting the only set of the day removes the empty day', async () => {
    await repo.cali.saveGtg(setup);
    await repo.cali.logGtgSet({}, on(16, 9));
    await repo.deleteSet((await db.sets.toArray())[0].id);
    expect(await db.sessions.count()).toBe(0);
  });
  it("a plan made with the extra turns it on for the goal's exercise, sized from your best set", async () => {
    await saveFixture(db, repo, caliSession('2026-12-14', 'pull', [reps('negative_pull_up', [6, 5])]));
    const input = { goalId: 'first_pull_up', days: 3, minutes: 45, preferredDays: [1, 3, 5] };
    await repo.cali.createPlan(input, on(16));
    expect(await repo.cali.getGtg()).toBeNull();
    await repo.cali.createPlan({ ...input, gtg: true }, on(16));
    expect(await repo.cali.getGtg()).toEqual({ exerciseId: 'negative_pull_up', setSize: 3, dailySets: 5, on: true });
  });
  it('goes into a backup', async () => {
    await repo.cali.saveGtg(setup);
    expect((await repo.exportBackup(on(16))).tables.kv.find((r) => r.key === 'cali.gtg')?.value).toEqual(setup);
  });
});
