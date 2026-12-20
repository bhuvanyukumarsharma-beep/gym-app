// C4a data checks: making a plan, starting its sessions and following them through the repo (SPEC 14, 13.4; LOGIC 10).
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { GymDB } from '@/data/db';
import { createRepo, type Repo } from '@/data/repo';
import type { Entry } from '@/types';
import { caliSession, kit, reps, resetIds, saveFixture } from '../fixtures/cali/builders';

let n = 0;
let db: GymDB;
let repo: Repo;
beforeEach(async () => {
  resetIds();
  db = new GymDB(`c4a-${++n}`);
  repo = createRepo(db);
  await repo.init();
  await repo.saveSettings({ trainingMode: 'cali' });
  await repo.cali.saveKit(kit('wall', 'pullup_bar'));
});
/** 2026, or 2027 from January: the block below runs from Monday 14 December to 10 January. */
const on = (month: number, day: number, min = 0) => new Date(month < 6 ? 2027 : 2026, month - 1, day, 18, min);
const input = { goalId: 'muscle', days: 3, minutes: 45, preferredDays: [1, 3, 5] };
const entriesOf = async (id: string) => (await db.entries.where('sessionId').equals(id).sortBy('order')) as Entry[];
async function train(planId: string, key: string, when: (min: number) => Date, amount = 8): Promise<string> {
  const id = await repo.cali.startPlanSession(planId, key, when(0));
  const [first] = await entriesOf(id);
  await repo.logSet(first.id, { type: 'working', typeSource: 'manual', weightKg: null, reps: first.prescription!.unit === 'reps' ? amount : null, seconds: first.prescription!.unit === 's' ? amount : undefined }, when(1));
  await repo.finishSession(id, when(30));
  return id;
}

describe('making a plan', () => {
  it('a preview saves nothing; starting it saves the plan and the goal', async () => {
    const v = await repo.cali.previewPlan(input, on(12, 16));
    expect(v).toMatchObject({ plan: { templateId: 'fb3_ab', level: 'beginner' }, week: 1, deload: false, over: false, back: null, next: 'A', doneThisWeek: 0 });
    expect(v.sessions.map((s) => s.name)).toEqual(['Full body A', 'Full body B']);
    expect(await db.plans.count()).toBe(0);
    const p = await repo.cali.createPlan(input, on(12, 16));
    expect(await repo.cali.getActivePlan()).toMatchObject({ id: p.id, blockNumber: 1, blockStartedOn: '2026-12-14' });
    expect(await repo.cali.getGoal()).toBe('muscle');
  });
  it('replaces the active plan by archiving it', async () => {
    const a = await repo.cali.createPlan(input, on(12, 16));
    const b = await repo.cali.createPlan({ ...input, goalId: 'handstand' }, on(12, 16, 5));
    expect((await repo.cali.listPlans()).map((p) => [p.id, p.status])).toEqual([[b.id, 'active'], [a.id, 'archived']]);
    expect(await repo.cali.getGoal()).toBe('handstand');
  });
  it('uses the two-day plan beside the gym in Both, and the no-bar plan without a bar', async () => {
    await repo.saveSettings({ trainingMode: 'both' });
    expect((await repo.cali.previewPlan({ ...input, days: 2 }, on(12, 16))).plan.templateId).toBe('hybrid2');
    await repo.cali.saveKit(kit('wall'));
    expect((await repo.cali.previewPlan({ ...input, days: 2 }, on(12, 16))).plan.templateId).toBe('home_no_bar');
  });
  it('has no plan view without a plan', async () => expect(await repo.cali.planView(on(12, 16))).toBeNull());
});

describe('starting a plan session (SPEC 14.7)', () => {
  it('opens a workout with the resolved exercises, their slots, pairs, ladders and targets', async () => {
    const p = await repo.cali.createPlan(input, on(12, 16));
    const view = (await repo.cali.planView(on(12, 16)))!;
    const id = await repo.cali.startPlanSession(p.id, 'A', on(12, 16));
    expect(await db.sessions.get(id)).toMatchObject({ day: 'cali', caliFocus: 'full', format: 'pairs', planId: p.id, planSessionKey: 'A', blockNumber: 1, blockWeek: 1, isDeload: false, status: 'active' });
    const rows = await entriesOf(id);
    const a = view.sessions[0];
    expect(rows.map((e) => [e.slotKey, e.exerciseId, e.group, e.ladderId, e.slot])).toEqual(
      a.slots.map((s) => [s.key, s.exerciseId, s.pair, s.ladderId ?? undefined, { sets: s.sets, restS: s.restS, ...(s.hold ? { hold: true } : {}) }]),
    );
    expect(rows.map((e) => e.prescription?.targets)).toEqual(a.slots.map((s) => s.prescription.targets));
  });
  it('keeps its targets when the workout screen refreshes them', async () => {
    const p = await repo.cali.createPlan({ ...input, minutes: 20 }, on(12, 16)); // trimmed to 2 sets
    const id = await repo.cali.startPlanSession(p.id, 'A', on(12, 16));
    const before = await entriesOf(id);
    expect(before.every((e) => e.prescription!.sets === 2)).toBe(true);
    await repo.cali.refreshSessionRx(id, on(12, 16, 5));
    expect(await entriesOf(id)).toEqual(before);
    expect((await repo.cali.prescriptionFor(before[0].id, on(12, 16, 5)))!.prescription).toMatchObject({ sets: 2, restS: 90 });
  });
  it('gives an exercise on no ladder its own target, before and after finishing', async () => {
    const p = await repo.cali.createPlan({ ...input, goalId: 'general_strength', minutes: 75 }, on(12, 16));
    const id = await repo.cali.startPlanSession(p.id, 'A', on(12, 16));
    const ytw = (await entriesOf(id)).find((e) => e.exerciseId === 'prone_ytw')!;
    const live = (await repo.cali.prescriptionFor(ytw.id, on(12, 16)))!;
    expect(live).toMatchObject({ ladder: null, prescription: { ruleId: 'CALIBRATE', targets: [6, 6, 6] } });
    await repo.logSet(ytw.id, { type: 'working', typeSource: 'manual', weightKg: null, reps: 8 }, on(12, 16, 1));
    await repo.finishSession(id, on(12, 16, 30));
    expect((await repo.cali.prescriptionFor(ytw.id, on(12, 17)))!.prescription).toMatchObject({ targets: [6, 6, 6], range: { min: 6, max: 12 } });
    expect((await repo.cali.sessionSummary(id, on(12, 16, 31))).next.get(ytw.id)).toMatchObject({ ruleId: 'OWN', sets: 3, targets: [9, 8, 8] });
  });
  it('starts on the new step after you graduate', async () => {
    const p = await repo.cali.createPlan({ ...input, goalId: 'general_strength', minutes: 75 }, on(12, 9));
    await saveFixture(db, repo, caliSession('2026-12-12', 'push', [reps('push_up', [15, 15, 15])]), caliSession('2026-12-14', 'push', [reps('push_up', [15, 15, 15])]));
    const id = await repo.cali.startPlanSession(p.id, 'A', on(12, 16));
    const c2 = (await entriesOf(id)).find((e) => e.slotKey === 'C2')!;
    expect(c2).toMatchObject({ exerciseId: 'diamond_push_up', prescription: { exerciseId: 'diamond_push_up' } });
    expect(c2.prescription!.why[0]).toMatch(/^You hit 3 × 15 clean/);
  });
  it('refuses while another workout is open', async () => {
    const p = await repo.cali.createPlan(input, on(12, 16));
    await repo.cali.startPlanSession(p.id, 'A', on(12, 16));
    await expect(repo.cali.startPlanSession(p.id, 'B', on(12, 16))).rejects.toThrow('already open');
  });
  it('a swap after logged sets hands the slot and the pair to the new exercise', async () => {
    const p = await repo.cali.createPlan(input, on(12, 16));
    const id = await repo.cali.startPlanSession(p.id, 'A', on(12, 16));
    const a2 = (await entriesOf(id)).find((e) => e.slotKey === 'A2')!;
    await repo.logSet(a2.id, { type: 'working', typeSource: 'manual', weightKg: null, reps: 5 }, on(12, 16, 1));
    const newId = await repo.swapEntry(a2.id, 'push_up');
    expect(await db.entries.get(newId)).toMatchObject({ exerciseId: 'push_up', slotKey: 'A2', group: 'A', slot: a2.slot });
    expect((await db.entries.get(a2.id))!.group).toBeUndefined();
    await repo.cali.refreshSessionRx(id, on(12, 16, 2));
    expect((await db.entries.get(newId))!.prescription).toMatchObject({ exerciseId: 'push_up', sets: 3, restS: 90 });
  });
  it('a free workout still gets the free defaults', async () => {
    await repo.cali.createPlan(input, on(1, 5));
    const id = await repo.cali.startCaliSession('push', ['push_up'], on(1, 5));
    const [e] = await entriesOf(id);
    expect(e.slot).toBeUndefined();
    expect(e.prescription).toMatchObject({ sets: 3, restS: 120, ruleId: 'CALIBRATE' });
  });
});

describe('following the plan', () => {
  it('Next up moves on after a finished session, also with the week, last done and the summary line', async () => {
    const p = await repo.cali.createPlan(input, on(12, 14));
    const id = await train(p.id, 'A', (m) => on(12, 14, m));
    const v = (await repo.cali.planView(on(12, 16)))!;
    expect([v.next, v.doneThisWeek, v.lastDone.get('A'), v.days[0].done]).toEqual(['B', 1, '2026-12-14', [{ key: 'A', focus: 'full' }]]);
    expect(await repo.cali.planSessionInfo(id)).toEqual({ name: 'Full body A', week: 1, deload: false, next: 'Full body B' });
    await train(p.id, 'B', (m) => on(12, 16, m));
    expect((await repo.cali.planView(on(12, 16, 40)))!.next).toBe('A');
  });
  it('a workout that is not from a plan has no plan name', async () => {
    const [id] = await saveFixture(db, repo, caliSession('2026-12-14', 'push', [reps('push_up', [10])]));
    expect(await repo.cali.planSessionInfo(id)).toBeNull();
  });
  it('week 4 sessions are deloads; after it the block is over until you start the next one', async () => {
    const p = await repo.cali.createPlan(input, on(12, 14));
    await train(p.id, 'A', (m) => on(12, 30, m));
    expect(await repo.cali.planView(on(1, 5))).toMatchObject({ week: 4, deload: true, over: false });
    const id = await repo.cali.startPlanSession(p.id, 'B', on(1, 5));
    expect(await db.sessions.get(id)).toMatchObject({ isDeload: true, blockWeek: 4 });
    expect((await entriesOf(id)).every((e) => e.prescription!.ruleId === 'DELOAD')).toBe(true);
    // Unticking "This is a deload week" gives the normal targets back.
    await repo.setSessionDeload(id, false);
    await repo.cali.refreshSessionRx(id, on(1, 5, 1));
    expect((await entriesOf(id)).some((e) => e.prescription!.ruleId === 'DELOAD')).toBe(false);
    await repo.deleteSession(id);
    expect(await repo.cali.planView(on(1, 11))).toMatchObject({ week: 5, deload: false, over: true });
    await repo.cali.startNewBlock(p.id, on(1, 11));
    expect(await repo.cali.planView(on(1, 11))).toMatchObject({ plan: { blockNumber: 2, blockStartedOn: '2027-01-11' }, week: 1, over: false });
  });
  it('a deload week you started yourself counts for the plan too', async () => {
    await repo.cali.createPlan(input, on(12, 14));
    await repo.saveSettings({ deloadUntil: '2026-12-20' });
    expect((await repo.cali.planView(on(12, 16)))!.deload).toBe(true);
  });
  it('the first session after a break has one set fewer', async () => {
    const p = await repo.cali.createPlan(input, on(12, 1));
    await train(p.id, 'A', (m) => on(12, 1, m), 20);
    const v = (await repo.cali.planView(on(12, 14)))!;
    expect(v.back).toBe('short');
    expect(v.sessions[0].slots[0]).toMatchObject({ exerciseId: 'dead_hang', sets: 3, prescription: { ruleId: 'C12', sets: 2, targets: [20, 20] } });
  });
});

describe('tests and the plan (SPEC 13.4, LOGIC 9.7)', () => {
  async function runTest(when: (min: number) => Date, results: Record<string, number>) {
    const id = await repo.cali.startTestSession(Object.keys(results), when(0));
    for (const [t, v] of Object.entries(results)) await repo.cali.saveTestResult(id, t, v, undefined, when(1));
    await repo.finishSession(id, when(20));
    await repo.cali.endTestRun();
  }
  it('Update my plan takes the new level and changes the sets', async () => {
    await repo.cali.createPlan({ ...input, goalId: 'general_strength', minutes: 75 }, on(12, 14));
    await runTest((m) => on(12, 15, m), { t_push_up: 17, t_pull_up: 5, t_hollow: 30 });
    expect((await repo.cali.planView(on(12, 16)))!.plan.level).toBe('beginner');
    expect((await repo.cali.updatePlanLevel(on(12, 16)))!.level).toBe('intermediate');
    expect((await repo.cali.planView(on(12, 16)))!.plan).toMatchObject({ level: 'intermediate', blockNumber: 1 });
  });
  it('the retest card follows the block: due once week 4 is over, not again once you have retested', async () => {
    await repo.cali.createPlan(input, on(12, 14));
    await runTest((m) => on(12, 15, m), { t_push_up: 9 });
    expect(await repo.cali.testCard(on(1, 10))).toBeNull(); // the last day of week 4, 26 days
    expect((await repo.cali.testCard(on(1, 11)))?.kind).toBe('retest'); // week 4 is over, 27 days
    await runTest((m) => on(1, 11, m), { t_push_up: 12 });
    expect(await repo.cali.testCard(on(1, 12))).toBeNull();
  });
});

describe('backup', () => {
  it('keeps the plan, the goal and each exercise’s slot', async () => {
    const p = await repo.cali.createPlan(input, on(12, 14));
    const id = await train(p.id, 'A', (m) => on(12, 14, m));
    const file = await repo.exportBackup();
    const other = createRepo(new GymDB(`c4a-restore-${n}`));
    await other.init();
    await other.importBackup(JSON.parse(JSON.stringify(file)));
    expect(await other.cali.getActivePlan()).toEqual(await repo.cali.getActivePlan());
    expect(await other.cali.getGoal()).toBe('muscle');
    expect(await other.cali.planSessionInfo(id)).toMatchObject({ name: 'Full body A', next: 'Full body B' });
  });
});
