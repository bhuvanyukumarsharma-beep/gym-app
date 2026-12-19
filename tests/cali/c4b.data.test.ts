// C4b data checks: editing plans, the plans list, skill practice, the goal and the welcome flow through the repo (SPEC 3, 14).
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { GymDB } from '@/data/db';
import { createRepo, type Repo } from '@/data/repo';
import { SKILL_PRACTICE_KEY } from '@/domain/cali/plan';
import { changeBasics, removeSlot, renameSession, resetToTemplate, sameSets, setRotation, undoTo, updateSession, updateSlot } from '@/domain/cali/planEdit';
import type { Entry } from '@/types';
import { kit, resetIds } from '../fixtures/cali/builders';

let n = 0;
let db: GymDB;
let repo: Repo;
beforeEach(async () => {
  resetIds();
  db = new GymDB(`c4b-${++n}`);
  repo = createRepo(db);
  await repo.init();
});
const trains = async () => {
  await repo.saveSettings({ trainingMode: 'cali' });
  await repo.cali.saveKit(kit('wall', 'pullup_bar'));
};
const on = (month: number, day: number, min = 0) => new Date(month < 6 ? 2027 : 2026, month - 1, day, 18, min);
const WED = on(12, 16);
const input = { goalId: 'muscle', days: 3, minutes: 45, preferredDays: [1, 3, 5] };
const entriesOf = async (id: string) => (await db.entries.where('sessionId').equals(id).sortBy('order')) as Entry[];
async function train(planId: string, key: string, when: (min: number) => Date): Promise<string> {
  const id = await repo.cali.startPlanSession(planId, key, when(0));
  const [first] = await entriesOf(id);
  const reps = first.prescription!.unit === 'reps';
  await repo.logSet(first.id, { type: 'working', typeSource: 'manual', weightKg: null, reps: reps ? 8 : null, seconds: reps ? undefined : 20 }, when(1));
  await repo.finishSession(id, when(30));
  return id;
}

describe('editing a plan (CA-22)', () => {
  beforeEach(trains);
  it('copies the sessions once, starts the edited session as you made it, and Reset brings the template back', async () => {
    const p = await repo.cali.createPlan(input, WED);
    const before = await repo.cali.planView(WED);
    await repo.cali.editPlan(p.id, (plan, env) => updateSession(plan, 'A', (s) => updateSlot(removeSlot(s, 'A2'), 'A1', { sets: sameSets(6), restS: 180 }), env), WED);
    const copy = (await db.plans.get(p.id))!.customSessions!;
    expect(copy.map((s) => s.key)).toEqual(['A', 'B']);
    await repo.cali.editPlan(p.id, (plan, env) => renameSession(plan, 'B', 'Friday', env), WED);
    expect((await db.plans.get(p.id))!.customSessions![0]).toEqual(copy[0]);

    const id = await repo.cali.startPlanSession(p.id, 'A', WED);
    expect((await entriesOf(id))[0]).toMatchObject({ slotKey: 'A1', slot: { sets: 6, restS: 180 }, prescription: { sets: 6, restS: 180 } });
    await repo.deleteSession(id);

    await repo.cali.editPlan(p.id, resetToTemplate, WED);
    const after = (await repo.cali.planView(WED))!;
    expect(after.sessions).toEqual(before!.sessions);
    expect(after.plan).not.toHaveProperty('customSessions');
  });
  it('Undo puts the last change back, and keeps a block you started since', async () => {
    const p = await repo.cali.createPlan(input, WED);
    const was = (await repo.cali.editPlan(p.id, (plan) => changeBasics(plan, { daysPerWeek: 5, minutes: 60 }), WED))!;
    expect(was).toMatchObject({ daysPerWeek: 3, minutes: 45 });
    await repo.cali.startNewBlock(p.id, WED);
    await repo.cali.editPlan(p.id, (plan) => undoTo(plan, was), WED);
    expect(await db.plans.get(p.id)).toMatchObject({ daysPerWeek: 3, minutes: 45, name: p.name, preferredDays: [1, 3, 5], blockNumber: 2 });
  });
  it('an edit that changes nothing is not saved', async () => {
    const p = await repo.cali.createPlan(input, WED);
    expect(await repo.cali.editPlan(p.id, (plan, env) => setRotation(plan, ['A', 'B'], env), WED)).toBeNull();
    expect(await db.plans.get(p.id)).not.toHaveProperty('customRotation');
  });
  it('the editor lists every session, also one out of the order, with its time', async () => {
    const p = await repo.cali.createPlan(input, WED);
    await repo.cali.editPlan(p.id, (plan, env) => setRotation(plan, ['B'], env), WED);
    const v = (await repo.cali.planEditor(p.id, WED))!;
    expect(v.rotation).toEqual(['B']);
    expect(v.sessions.map((s) => [s.session.key, s.edited, s.resolved.minutes > 0])).toEqual([['A', false, true], ['B', false, true]]);
    expect([...v.locks.keys()]).toContain('planche_ladder');
    expect(await repo.cali.planEditor('gone', WED)).toBeNull();
  });
  it('a workout keeps its session name after you take that session out of the order', async () => {
    const p = await repo.cali.createPlan(input, WED);
    const id = await train(p.id, 'A', (m) => on(12, 16, m));
    await repo.cali.editPlan(p.id, (plan, env) => setRotation(plan, ['B'], env), WED);
    expect(await repo.cali.planSessionInfo(id)).toMatchObject({ name: 'Full body A', next: 'Full body B' });
  });
  it('a backup keeps your edits', async () => {
    const p = await repo.cali.createPlan({ ...input, goalId: 'handstand', skillPractice: true }, WED);
    await repo.cali.editPlan(p.id, (plan, env) => setRotation(updateSession(plan, 'A', (s) => removeSlot(s, 'A1'), env), ['A', 'A'], env), WED);
    await repo.cali.setTestReturn('s1', '/welcome');
    const saved = await db.plans.get(p.id);
    const file = JSON.parse(JSON.stringify(await repo.exportBackup()));
    await repo.wipe();
    expect((await repo.importBackup(file)).ok).toBe(true);
    expect(await db.plans.get(p.id)).toEqual(saved);
    expect(await repo.cali.getTestReturn('s1')).toBeNull();
  });
});

describe('the plans list (SPEC 14.5)', () => {
  beforeEach(trains);
  it('Make active archives the current plan and starts a new block', async () => {
    const a = await repo.cali.createPlan(input, WED);
    await train(a.id, 'A', (m) => on(12, 16, m));
    const b = await repo.cali.createPlan({ ...input, goalId: 'handstand' }, on(12, 17));
    expect((await repo.cali.planRows()).map((r) => [r.plan.id, r.plan.status, r.done])).toEqual([[b.id, 'active', 0], [a.id, 'archived', 1]]);
    await repo.cali.activatePlan(a.id, on(1, 12));
    expect((await repo.cali.planRows()).map((r) => [r.plan.id, r.plan.status])).toEqual([[a.id, 'active'], [b.id, 'archived']]);
    const now = (await repo.cali.getActivePlan())!;
    expect(now).toMatchObject({ blockNumber: 2, blockStartedOn: '2027-01-11' });
    expect(now).not.toHaveProperty('archivedAt');
    expect(await repo.cali.getGoal()).toBe('muscle');
    expect((await repo.cali.planView(on(1, 12)))!.next).toBe('B');
  });
  it('deleting a plan keeps its workouts', async () => {
    const a = await repo.cali.createPlan(input, WED);
    const id = await train(a.id, 'A', (m) => on(12, 16, m));
    await repo.cali.archivePlan(a.id, WED);
    await repo.cali.deletePlan(a.id);
    expect(await repo.cali.planRows()).toEqual([]);
    expect(await db.sessions.get(id)).toMatchObject({ status: 'finished' });
    expect(await repo.cali.planSessionInfo(id)).toBeNull();
  });
});

describe('skill practice (SPEC 14.6)', () => {
  beforeEach(trains);
  it('is offered on the days between, and does not move the plan on (CA-20)', async () => {
    const p = await repo.cali.createPlan({ ...input, goalId: 'handstand', skillPractice: true }, WED);
    expect((await repo.cali.planView(WED))!.practiceToday).toBe(false);
    const thu = (await repo.cali.planView(on(12, 17)))!;
    expect(thu).toMatchObject({ practiceToday: true, practice: { name: 'Skill practice' } });
    const next = thu.next;
    const id = await train(p.id, SKILL_PRACTICE_KEY, (m) => on(12, 17, m));
    expect(await db.sessions.get(id)).toMatchObject({ caliFocus: 'skill', planSessionKey: SKILL_PRACTICE_KEY });
    expect(await repo.cali.planSessionInfo(id)).toMatchObject({ name: 'Skill practice' });
    expect(await repo.cali.planView(on(12, 17, 40))).toMatchObject({ practiceToday: false, next, doneThisWeek: 0 });
  });
  it('is only kept for a goal with a skill, and stays away while the skill is locked', async () => {
    expect((await repo.cali.createPlan({ ...input, skillPractice: true }, WED)).skillPractice).toBe(false);
    await repo.cali.createPlan({ ...input, goalId: 'planche', skillPractice: true }, WED);
    const v = (await repo.cali.planView(on(12, 17)))!;
    expect(v.practiceToday).toBe(false);
    expect(v.practice!.dropped[0].kind).toBe('prereq');
  });
});

describe('the goal (SPEC 14.8)', () => {
  beforeEach(trains);
  it('is remembered without a plan; keeps a plan that fits; otherwise leaves everything until you make a new one', async () => {
    expect(await repo.cali.changeGoal('muscle', WED)).toBe('saved');
    expect(await repo.cali.getGoal()).toBe('muscle');
    const p = await repo.cali.createPlan({ ...input, goalId: 'general_strength' }, WED);
    await repo.cali.editPlan(p.id, (plan, env) => renameSession(plan, 'A', 'Mine', env), WED);
    expect(await repo.cali.changeGoal('handstand', WED)).toBe('saved');
    expect(await repo.cali.getActivePlan()).toMatchObject({ id: p.id, goalId: 'handstand', customSessions: [{ name: 'Mine' }] });
    expect(await repo.cali.changeGoal('muscle', WED)).toBe('new');
    expect(await repo.cali.getGoal()).toBe('handstand');
    expect(await repo.cali.getActivePlan()).toMatchObject({ goalId: 'handstand' });
  });
});

describe('the welcome flow (SPEC 3)', () => {
  it('opens on an empty phone, and not again once you leave it', async () => {
    await repo.cali.applyStartupMode();
    expect((await repo.cali.getHomeFlags()).welcome).toBe(true);
    await repo.cali.markWelcomeSeen();
    expect((await repo.cali.getHomeFlags()).welcome).toBe(false);
  });
  it('never opens for someone with data or a training mode', async () => {
    await repo.saveSettings({ trainingMode: 'gym' });
    expect((await repo.cali.getHomeFlags()).welcome).toBe(false);
    await repo.wipe();
    expect((await repo.cali.getHomeFlags()).welcome).toBe(true);
    await repo.startSession('push', ['push_up']);
    expect((await repo.cali.getHomeFlags()).welcome).toBe(false);
  });
  it('a preview uses the mode you are choosing, before it is saved', async () => {
    await repo.cali.saveKit(kit('wall', 'pullup_bar'));
    const two = { ...input, days: 2, preferredDays: [1, 4] };
    expect((await repo.cali.previewPlan({ ...two, mode: 'both' }, WED)).plan.templateId).toBe('hybrid2');
    expect((await repo.cali.previewPlan({ ...two, mode: 'cali' }, WED)).plan.templateId).toBe('fb2');
    expect((await repo.cali.previewPlan({ ...input, templateId: 'fb3_same' }, WED)).plan).toMatchObject({ templateId: 'fb3_same', goalId: 'muscle' });
  });
  it('remembers the safety note, and where its own level test leads back to', async () => {
    expect(await repo.cali.getSafetyAcknowledged()).toBeNull();
    await repo.cali.acknowledgeSafety(WED);
    expect(await repo.cali.getSafetyAcknowledged()).toMatch(/^2026-12-16T18:00/);
    await repo.cali.setTestReturn('s1', '/welcome?step=plan');
    expect(await repo.cali.getTestReturn('s1')).toBe('/welcome?step=plan');
    expect(await repo.cali.getTestReturn('s2')).toBeNull();
  });
  it('restoring an old gym backup on an empty phone gives a gym app with the calisthenics card', async () => {
    await repo.startSession('push', ['push_up']);
    const file = JSON.parse(JSON.stringify(await repo.exportBackup()));
    await repo.wipe();
    await repo.cali.applyStartupMode();
    await repo.importBackup(file);
    await repo.cali.applyStartupMode();
    expect((await repo.getSettings()).trainingMode).toBe('gym');
    expect(await repo.cali.getHomeFlags()).toMatchObject({ whatsNew: 'pending', welcome: false });
  });
});
