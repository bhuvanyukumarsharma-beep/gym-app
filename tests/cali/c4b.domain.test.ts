// C4b domain checks: editing a plan (SPEC 14.4, CA-22), skill practice (14.6, CA-20), changing the goal (14.8), choosing a plan
// yourself (14.2) and the welcome flow (SPEC 3, CA-16).
import { describe, expect, it } from 'vitest';
import { CALI_SEED, GOAL_BY_ID, LADDERS, TEMPLATE_BY_ID, TEST_BY_ID, kitLabel } from '@/data/caliSeed';
import seedJson from '@/data/seed/exercises.json';
import { isAvailable } from '@/domain/cali/kit';
import { stepAvailable, type LadderCtx } from '@/domain/cali/ladders';
import { SKILL_PRACTICE_KEY, blockWeek, generatePlan, isEditedSession, nextUp, planSessions, skillPracticeDue, spreadDays, weekStrip, type PlanEnv } from '@/domain/cali/plan';
import {
  addSlot, changeBasics, copySessions, editableSession, goalChange, moveSlot, newSlot, removeSlot, renameSession, resetToTemplate, setPair, setRotation,
  updateSession, updateSlot,
} from '@/domain/cali/planEdit';
import { resolvePlan, resolveSession, skillLock } from '@/domain/cali/planSession';
import { answersToQuery, readAnswers, welcomeNeeded, templateChoices } from '@/domain/cali/onboarding';
import { placementOf } from '@/domain/cali/tests';
import { DEFAULT_GYM } from '@/domain/loads';
import type { Exercise, IsoDate, KitState, Plan, SeedFile, TemplateSession, TrainingLevel } from '@/types';
import { caliSession, history, kit, reps, rowsOf, type FixtureSession } from '../fixtures/cali/builders';

const day = (d: string) => d as IsoDate;
const TODAY = day('2026-12-16'); // a Wednesday
const overlays = new Map(CALI_SEED.overlays.map((o) => [o.id, o]));
const EXERCISES = new Map<string, Exercise>([
  ...(seedJson as unknown as SeedFile).exercises.map((e) => [e.id, { ...e, ...(overlays.has(e.id) ? { discipline: 'both' as const, cali: overlays.get(e.id)!.cali } : {}) }] as const),
  ...CALI_SEED.exercises.map((e) => [e.id, e] as const),
]);
function env(sessions: FixtureSession[] = [], k: KitState = kit('wall', 'pullup_bar'), over: Partial<PlanEnv> = {}): PlanEnv {
  const h = history(...sessions);
  const ctx: LadderCtx = { history: h, kit: k, exercises: EXERCISES, today: TODAY, kitLabel };
  const testEnv = { tests: TEST_BY_ID, ladders: new Map(LADDERS.map((l) => [l.id, l])) };
  ctx.placement = (l) => placementOf(l, h.tests, testEnv, (s) => stepAvailable(s, ctx));
  return { ctx, ladders: LADDERS, gym: DEFAULT_GYM, pain: [], bodyweightKg: 75, templates: TEMPLATE_BY_ID, goals: GOAL_BY_ID, prereqOverrides: {}, ...over };
}
function plan(goalId: string, days = 3, o: { minutes?: number; level?: TrainingLevel; kit?: KitState; templateId?: string; skillPractice?: boolean } = {}): Plan {
  return generatePlan({
    id: 'p1', goal: GOAL_BY_ID.get(goalId)!, days, minutes: o.minutes ?? 45, preferredDays: spreadDays(days), level: o.level ?? 'beginner', kit: o.kit ?? kit('wall', 'pullup_bar'),
    mode: 'cali', templates: TEMPLATE_BY_ID, ...(o.templateId ? { templateId: o.templateId } : {}), ...(o.skillPractice ? { skillPractice: true } : {}),
    today: TODAY, now: '2026-12-16T18:00:00+05:30' as Plan['createdAt'],
  });
}
const keys = (s: TemplateSession | undefined) => s!.slots.map((x) => x.key);
const custom = (p: Plan, key: string) => p.customSessions!.find((s) => s.key === key);

describe('editing a plan (SPEC 14.4, CA-22)', () => {
  const e = env();
  const p = plan('general_strength', 3, { templateId: 'fb3_ab', minutes: 75 });
  const named = renameSession(p, 'A', 'Monday', e);

  it('the first edit copies the template sessions, later edits keep the copy', () => {
    expect(p.customSessions).toBeUndefined();
    expect(named.customSessions!.map((s) => s.name)).toEqual(['Monday', 'Full body B']);
    const again = renameSession(named, 'B', 'Friday', e);
    expect(again.customSessions!.map((s) => s.name)).toEqual(['Monday', 'Friday']);
    expect(custom(again, 'A')).toEqual(custom(named, 'A'));
    expect(copySessions(named, e)).toBe(named.customSessions);
  });
  it('never changes the template itself', () => {
    const before = JSON.stringify(TEMPLATE_BY_ID.get('fb3_ab'));
    updateSession(p, 'A', (s) => removeSlot(s, 'A1'), e);
    expect(JSON.stringify(TEMPLATE_BY_ID.get('fb3_ab'))).toBe(before);
  });
  it('Reset to template restores the sessions and the order, and keeps your days and minutes', () => {
    const edited = setRotation(updateSession(changeBasics(p, { minutes: 60 }), 'A', (s) => removeSlot(s, 'A1'), e), ['A', 'A', 'B'], e);
    const back = resetToTemplate(edited);
    expect(back.customSessions).toBeUndefined();
    expect(back.customRotation).toBeUndefined();
    expect(back.minutes).toBe(60);
    expect(resolvePlan({ ...back, minutes: 75 }, e)).toEqual(resolvePlan(p, e));
  });
  it('a rename alone leaves the exercises following the template rules', () => {
    expect(isEditedSession(named, 'A', e)).toBe(false);
    expect(resolveSession(named, 'A', e).slots).toEqual(resolveSession(p, 'A', e).slots);
    expect(renameSession(p, 'A', '   ', e)).toBe(p);
  });

  it('you edit what the plan shows: goal extras and time cuts are already in the sets', () => {
    const muscle = plan('muscle', 4, { level: 'intermediate', minutes: 30 });
    const bands = env([], { ...kit('wall', 'pullup_bar', 'bands'), bands: [{ id: 'b', label: 'Red' }] });
    const shown = resolveSession(muscle, 'UA', bands);
    const draft = editableSession(muscle, 'UA', bands);
    for (const s of shown.slots) expect(draft.slots.find((x) => x.key === s.key)!.sets.intermediate).toBe(s.sets);
    const cut = shown.dropped.filter((d) => d.kind === 'time').map((d) => d.key);
    expect(cut.length).toBeGreaterThan(0);
    expect(draft.slots.some((s) => cut.includes(s.key))).toBe(false);
  });
  it('an edited session keeps exactly your sets and rest, and says when it runs long', () => {
    const muscle = plan('muscle', 3, { level: 'intermediate', minutes: 20 });
    const edited = updateSession(muscle, 'A', (s) => updateSlot(s, 'A1', { sets: { beginner: 5, intermediate: 5, advanced: 5 }, restS: 150 }), e);
    const r = resolveSession(edited, 'A', e);
    expect(r.slots.find((s) => s.key === 'A1')).toMatchObject({ sets: 5, restS: 150 });
    expect(r).toMatchObject({ edited: true, over: true });
    expect(r.dropped.filter((d) => d.kind === 'time')).toEqual([]);
    // The other session was not touched: it still fits your minutes by itself.
    expect(resolveSession(edited, 'B', e)).toEqual(resolveSession(muscle, 'B', e));
  });
  it('a deload still takes an edited session to fewer sets', () => {
    const edited = updateSession(p, 'A', (s) => updateSlot(s, 'A1', { sets: { beginner: 5, intermediate: 5, advanced: 5 } }), e);
    expect(resolveSession(edited, 'A', e, { deload: true }).slots[0].prescription.sets).toBe(3);
  });

  it('adds a ladder, an easier step or a fixed exercise, each with its own key', () => {
    const ladder = (id: string) => LADDERS.find((l) => l.id === id)!;
    let s = editableSession(p, 'A', e);
    s = addSlot(s, newSlot({ kind: 'ladder', ladder: ladder('row_ladder') }));
    s = addSlot(s, newSlot({ kind: 'easier', ladder: ladder('push_up_ladder') }));
    s = addSlot(s, newSlot({ kind: 'exercise', exercise: EXERCISES.get('plank')! }));
    expect(s.slots.slice(-3)).toMatchObject([
      { key: 'D1', choose: ['row_ladder'], role: 'strength', restS: 120 },
      { key: 'E1', support: { ladder: 'push_up_ladder', offset: -1 } },
      { key: 'F1', exercise: 'plank', role: 'core', restS: 60 },
    ]);
    expect(new Set(keys(s)).size).toBe(s.slots.length);
  });
  it('pairs: choosing a letter puts the exercise next to its partner; none takes it out', () => {
    const s = editableSession(plan('general_strength', 4, { minutes: 75 }), 'LA', e);
    expect(keys(s)).toEqual(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
    const joined = setPair(s, 'C2', 'A');
    expect(joined.slots.map((x) => [x.key, x.pair])).toEqual([['A1', 'A'], ['A2', 'A'], ['A3', 'A'], ['B1', 'B'], ['B2', 'B'], ['C1', 'C']]);
    expect(joined.slots[2].choose).toEqual(s.slots[5].choose);
    const alone = setPair(s, 'A2', null);
    expect(alone.slots[1]).toMatchObject({ key: 'D1', choose: s.slots[1].choose });
    expect(alone.slots[1].pair).toBeUndefined();
  });
  it('moving an exercise away from its partner ends the pair, and keys stay unique', () => {
    const s = editableSession(plan('general_strength', 4, { minutes: 75 }), 'LA', e);
    const moved = moveSlot(s, 0, 5);
    expect(moved.slots.map((x) => x.choose?.[0])).toEqual([s.slots[1], s.slots[2], s.slots[3], s.slots[4], s.slots[5], s.slots[0]].map((x) => x.choose?.[0]));
    expect(moved.slots[5].pair).toBeUndefined();
    expect(new Set(keys(moved)).size).toBe(6);
    expect(moveSlot(s, 0, 1).slots.map((x) => x.pair)).toEqual(['A', 'A', 'B', 'B', 'C', 'C']);
  });
  it('keeps at least one exercise in a session and one session in the order', () => {
    let s = editableSession(p, 'A', e);
    while (s.slots.length > 1) s = removeSlot(s, s.slots[0].key);
    expect(removeSlot(s, s.slots[0].key)).toBe(s);
    expect(setRotation(p, [], e)).toBe(p);
    expect(setRotation(p, ['A', 'nope'], e).customRotation).toEqual(['A']);
  });
  it('a session you take out of the order can come back', () => {
    const only = setRotation(p, ['A'], e);
    expect(planSessions(only, TEMPLATE_BY_ID, GOAL_BY_ID).map((s) => s.key)).toEqual(['A']);
    expect(copySessions(only, e).map((s) => s.key)).toEqual(['A', 'B']);
    expect(planSessions(setRotation(only, ['B', 'A'], e), TEMPLATE_BY_ID, GOAL_BY_ID).map((s) => s.key)).toEqual(['B', 'A']);
  });
  it('changing the days changes your week and the name, not the sessions', () => {
    const four = changeBasics(p, { daysPerWeek: 4 });
    expect(four).toMatchObject({ daysPerWeek: 4, preferredDays: [1, 2, 4, 5], name: 'Full body A/B, 4 days', templateId: 'fb3_ab' });
    expect(changeBasics({ ...p, preferredDays: [2, 6] }, { daysPerWeek: 4 }).preferredDays).toEqual([2, 6]);
    expect(changeBasics(plan('handstand', 5), { daysPerWeek: 4 }).name).toBe('Upper / lower, 4 days + skill day');
  });
  it('the no-bar plan keeps its skill exercise when you edit it', () => {
    const s = editableSession(plan('handstand', 3, { kit: kit('wall') }), 'A', env([], kit('wall')));
    expect(s.slots[0]).toMatchObject({ key: 'S', goalSkill: true });
  });
});

describe('skill practice (SPEC 14.6, CA-20)', () => {
  const withPractice = (goalId: string, days = 3) => plan(goalId, days, { skillPractice: true });
  const done = (key: string, date: string, focus: 'full' | 'skill' = 'full') =>
    rowsOf(caliSession(day(date), focus, [reps('push_up', [8])], { plan: { planId: 'p1', planSessionKey: key } })).session;

  it('has its own key, so it never moves the plan on, even with a skill day in the rotation', () => {
    const p = withPractice('handstand', 5);
    const rotation = ['UA', 'LA', 'SK', 'UB', 'LB'];
    const sessions = [done('UA', '2026-12-14'), done('LA', '2026-12-15'), done(SKILL_PRACTICE_KEY, '2026-12-16', 'skill')];
    expect(nextUp(p, rotation, sessions)).toBe('SK');
    expect(weekStrip(p, sessions, TODAY).done).toBe(2);
  });
  it('resolves the goal skill and one easier step, on a pull or a push skill, also beside the six-day plan', () => {
    const r = resolveSession(withPractice('handstand'), SKILL_PRACTICE_KEY, env());
    expect(r).toMatchObject({ key: SKILL_PRACTICE_KEY, name: 'Skill practice', focus: 'skill' });
    expect(r.slots[0]).toMatchObject({ ladderId: 'handstand_ladder', goalSkill: true });
    const six = (goalId: string, ladder: string) => resolveSession(withPractice(goalId, 6), SKILL_PRACTICE_KEY, env([], kit('wall', 'pullup_bar'), { prereqOverrides: { [ladder]: '2026-12-01T10:00:00+05:30' } } as Partial<PlanEnv>)).slots[0]?.ladderId;
    expect(six('front_lever', 'front_lever_ladder')).toBe('front_lever_ladder');
    expect(six('handstand', 'handstand_ladder')).toBe('handstand_ladder');
  });
  it('waits, with the reason, until the skill is open to you', () => {
    const r = resolveSession(withPractice('front_lever'), SKILL_PRACTICE_KEY, env());
    expect(r.slots).toEqual([]);
    expect(r.dropped[0]).toMatchObject({ kind: 'prereq', reason: skillLock(LADDERS.find((l) => l.id === 'front_lever_ladder')!, env()) });
  });
  it('is offered on days that are not yours, until you have trained or practised', () => {
    const p = withPractice('handstand'); // Monday, Wednesday, Friday
    expect(skillPracticeDue(p, [], day('2026-12-16'))).toBe(false);
    expect(skillPracticeDue(p, [], day('2026-12-17'))).toBe(true);
    expect(skillPracticeDue(p, [done('A', '2026-12-17')], day('2026-12-17'))).toBe(false);
    expect(skillPracticeDue(p, [done(SKILL_PRACTICE_KEY, '2026-12-17', 'skill')], day('2026-12-17'))).toBe(false);
    expect(skillPracticeDue(p, [done('A', '2026-12-16')], day('2026-12-17'))).toBe(true);
    expect(skillPracticeDue({ ...p, skillPractice: false }, [], day('2026-12-17'))).toBe(false);
  });
});

describe('changing the goal (SPEC 14.8)', () => {
  const k = kit('wall', 'pullup_bar');
  it('keeps the plan when the template is the same, and asks for a new one when it is not', () => {
    const p = plan('general_strength', 3);
    expect(goalChange(p, GOAL_BY_ID.get('general_strength')!, k, 'cali')).toBe('same');
    expect(goalChange(p, GOAL_BY_ID.get('handstand')!, k, 'cali')).toBe('keep');
    expect(goalChange(p, GOAL_BY_ID.get('muscle')!, k, 'cali')).toBe('new');
  });
});

describe('choosing a plan yourself (SPEC 14.2)', () => {
  it('lists every plan except the skill practice extra; the gym one only in Both', () => {
    const ids = (mode: 'cali' | 'both') => templateChoices([...TEMPLATE_BY_ID.values()], mode).map((t) => t.id);
    expect(ids('cali')).not.toContain('skill_addon');
    expect(ids('cali')).not.toContain('hybrid2');
    expect(ids('both')).toContain('hybrid2');
    expect(ids('cali')).toHaveLength(9);
  });
});

describe('the welcome flow (SPEC 3)', () => {
  const known = { goals: GOAL_BY_ID, templates: TEMPLATE_BY_ID };
  it('shows only on an empty phone with no training mode, until you leave it', () => {
    const base = { trainingMode: undefined, hasData: false, seen: false };
    expect(welcomeNeeded(base)).toBe(true);
    expect(welcomeNeeded({ ...base, seen: true })).toBe(false);
    expect(welcomeNeeded({ ...base, hasData: true })).toBe(false);
    expect(welcomeNeeded({ ...base, trainingMode: 'gym' })).toBe(false);
  });
  it('reads your answers from the address, with safe defaults', () => {
    const read = (q: string) => readAnswers(new URLSearchParams(q), known);
    expect(read('')).toEqual({ mode: null, goalId: null, templateId: null, days: 3, minutes: 45, preferredDays: [1, 3, 5], skillPractice: false, gtg: false });
    expect(read('mode=nope&goal=nope&days=9&min=7&on=0,2,x,9')).toMatchObject({ mode: null, goalId: null, days: 3, minutes: 45, preferredDays: [2] });
    expect(read('goal=handstand&days=4&min=30&on=&practice=1')).toMatchObject({ goalId: 'handstand', days: 4, minutes: 30, preferredDays: [], skillPractice: true });
    expect(read('goal=muscle&practice=1').skillPractice).toBe(false);
  });
  it('a plan you chose yourself sets the days it fits and keeps a goal', () => {
    const read = (q: string) => readAnswers(new URLSearchParams(q), known);
    expect(read('tpl=ul4')).toMatchObject({ templateId: 'ul4', goalId: 'general_strength', days: 4 });
    expect(read('tpl=ppl6&days=3')).toMatchObject({ days: 3 });
    expect(read('tpl=skill_addon')).toMatchObject({ templateId: null, goalId: null });
    expect(read('tpl=ul4&goal=handstand').goalId).toBe('handstand');
  });
  it('writes answers it can read back', () => {
    const a = readAnswers(new URLSearchParams('mode=both&goal=handstand&days=4&min=30&on=1,6&practice=1'), known);
    expect(readAnswers(new URLSearchParams(answersToQuery(a)), known)).toEqual(a);
  });
  it('CA-16: kit, goal and 3 days without a test give a plan you can do from the first step', () => {
    for (const k of [kit('wall'), kit('wall', 'pullup_bar'), { ...kit('wall', 'pullup_bar', 'bands'), bands: [{ id: 'b', label: 'Red' }] }]) {
      for (const g of GOAL_BY_ID.keys()) {
        const p = plan(g, 3, { kit: k });
        const sessions = resolvePlan(p, env([], k));
        expect(p.level).toBe('beginner');
        expect(sessions.every((s) => s.slots.length > 0), g).toBe(true);
        for (const s of sessions) for (const slot of s.slots) expect(isAvailable(EXERCISES.get(slot.exerciseId)!, k), `${g} ${slot.exerciseId}`).toBe(true);
      }
    }
  });
  it('week 1 from the first day', () => expect(blockWeek(plan('muscle'), TODAY)).toBe(1));
});
