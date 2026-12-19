// C4a domain checks: plans (LOGIC 10, SPEC 14, 7.3, 8.4; CA-19, CA-20, CA-21).
import { describe, expect, it } from 'vitest';
import { CALI_SEED, GOALS, GOAL_BY_ID, LADDERS, TEMPLATE_BY_ID, TEST_BY_ID, kitLabel } from '@/data/caliSeed';
import seedJson from '@/data/seed/exercises.json';
import { CALI_DELOAD_SET_FACTOR } from '@/domain/cali/constants';
import { isAvailable } from '@/domain/cali/kit';
import { stepAvailable, type LadderCtx } from '@/domain/cali/ladders';
import { placementOf } from '@/domain/cali/tests';
import {
  blockOver, blockStartFor, blockWeek, breakSince, estimateMinutes, generatePlan, isDeloadWeek, nextUp, pickTemplate, planRotation, planSessions, planStatusLine,
  prescribeSlot, spreadDays, stepChange, trimToMinutes, weekStrip, type PlanEnv, type TimedSlot,
} from '@/domain/cali/plan';
import { resolvePlan, resolveSession } from '@/domain/cali/planSession';
import { cardBlocks, nextInPair, pairRestS } from '@/domain/cali/pairs';
import { setsRangeText } from '@/domain/cali/prescribe';
import { DEFAULT_GYM } from '@/domain/loads';
import { addDays, weekStartMonday } from '@/domain/chart';
import type { Exercise, IsoDate, KitState, Plan, SeedFile, TrainingLevel, TrainingMode } from '@/types';
import { caliSession, gtg, history, hold, kit, reps, rowsOf, test as levelTest, type FixtureSession } from '../fixtures/cali/builders';

const day = (d: string) => d as IsoDate;
const TODAY = day('2026-12-16'); // a Wednesday
const overlays = new Map(CALI_SEED.overlays.map((o) => [o.id, o]));
const EXERCISES = new Map<string, Exercise>([
  ...(seedJson as unknown as SeedFile).exercises.map((e) => [e.id, { ...e, ...(overlays.has(e.id) ? { discipline: 'both' as const, cali: overlays.get(e.id)!.cali } : {}) }] as const),
  ...CALI_SEED.exercises.map((e) => [e.id, e] as const),
]);
const ex = (id: string) => EXERCISES.get(id)!;
const FULL_KIT: KitState = { items: CALI_SEED.kit.map((k) => k.id), bands: [{ id: 'b1', label: 'Green' }], addedWeightsKg: [5, 10] };
const unlock = (...ids: string[]) => ({ prereqOverrides: Object.fromEntries(ids.map((id) => [id, '2026-12-01T10:00:00+05:30' as const])) }) as Partial<PlanEnv>;

function env(sessions: FixtureSession[] = [], k: KitState = kit('wall', 'pullup_bar'), today: IsoDate = TODAY, over: Partial<PlanEnv> = {}): PlanEnv {
  const h = history(...sessions);
  const ctx: LadderCtx = { history: h, kit: k, exercises: EXERCISES, today, kitLabel };
  const testEnv = { tests: TEST_BY_ID, ladders: new Map(LADDERS.map((l) => [l.id, l])) };
  ctx.placement = (l) => placementOf(l, h.tests, testEnv, (s) => stepAvailable(s, ctx));
  return { ctx, ladders: LADDERS, gym: DEFAULT_GYM, pain: [], bodyweightKg: 75, templates: TEMPLATE_BY_ID, goals: GOAL_BY_ID, prereqOverrides: {}, ...over };
}
function plan(goalId: string, days = 3, o: { minutes?: number; level?: TrainingLevel; kit?: KitState; mode?: TrainingMode; templateId?: string } = {}): Plan {
  return generatePlan({
    id: 'p1', goal: GOAL_BY_ID.get(goalId)!, days, minutes: o.minutes ?? 45, preferredDays: spreadDays(days), level: o.level ?? 'beginner',
    kit: o.kit ?? kit('wall', 'pullup_bar'), mode: o.mode ?? 'cali', templates: TEMPLATE_BY_ID, ...(o.templateId ? { templateId: o.templateId } : {}),
    today: TODAY, now: '2026-12-16T18:00:00+05:30' as Plan['createdAt'],
  });
}

describe('generatePlan (LOGIC 10.1)', () => {
  it('takes the template from the goal and the days, and starts block 1 on a Monday', () => {
    expect(plan('general_strength', 3)).toMatchObject({
      templateId: 'fb3_same', name: 'Full body, 3 days', goalId: 'general_strength', daysPerWeek: 3, minutes: 45, level: 'beginner', status: 'active',
      blockNumber: 1, blockStartedOn: '2026-12-14', preferredDays: [1, 3, 5], skillPractice: false,
    });
    expect(plan('muscle', 6).templateId).toBe('ppl6');
  });
  it('names a flexible template after your days', () => {
    expect(plan('first_pull_up', 5).name).toBe('My first pull-up, 5 days');
    expect(plan('front_lever', 5).name).toBe('Upper / lower, 4 days + skill day');
  });
  it('uses the no-bar plan without a bar, rings or low bar; circuits stay circuits', () => {
    const pick = (id: string, days: number, k: KitState) => pickTemplate(GOAL_BY_ID.get(id)!, days, k, 'cali');
    expect(pick('first_pull_up', 3, kit())).toBe('home_no_bar');
    expect(pick('general_strength', 6, kit())).toBe('home_no_bar');
    expect(pick('conditioning', 3, kit())).toBe('conditioning');
    expect(pick('general_strength', 3, kit('rings'))).toBe('fb3_same');
  });
  it('suggests the two-day plan beside the gym in Both', () => {
    const pick = (days: number, mode: TrainingMode, k = kit('pullup_bar')) => pickTemplate(GOAL_BY_ID.get('general_strength')!, days, k, mode);
    expect([pick(2, 'both'), pick(2, 'cali'), pick(3, 'both'), pick(2, 'both', kit())]).toEqual(['hybrid2', 'fb2', 'fb3_same', 'home_no_bar']);
  });
  it('starts this Monday from Monday to Wednesday, else next Monday', () => {
    expect(['2026-12-14', '2026-12-16', '2026-12-17', '2026-12-20'].map((d) => blockStartFor(day(d)))).toEqual(['2026-12-14', '2026-12-14', '2026-12-21', '2026-12-21']);
  });
  it('spreads the days across the week', () => {
    expect([2, 3, 4, 5, 6].map(spreadDays)).toEqual([[1, 4], [1, 3, 5], [1, 2, 4, 5], [1, 2, 3, 5, 6], [1, 2, 3, 4, 5, 6]]);
  });
});

describe('plan sessions and rotation', () => {
  it('the five-day plan is upper / lower plus a skill day', () => {
    const p = plan('handstand', 5);
    expect(planRotation(p, TEMPLATE_BY_ID)).toEqual(['UA', 'LA', 'SK', 'UB', 'LB']);
    expect(planSessions(p, TEMPLATE_BY_ID, GOAL_BY_ID).map((s) => s.key)).toEqual(['UA', 'LA', 'SK', 'UB', 'LB']);
  });
  it('the no-bar plan gets a skill slot only for a goal with a skill', () => {
    const first = (goalId: string) => planSessions(plan(goalId, 3, { kit: kit() }), TEMPLATE_BY_ID, GOAL_BY_ID)[0].slots[0];
    expect(first('handstand')).toMatchObject({ key: 'S', goalSkill: true });
    expect(first('muscle').key).toBe('A1');
  });
});

describe('resolveSession: filling slots (LOGIC 10.2)', () => {
  type R = ReturnType<typeof resolveSession>;
  const slot = (r: R, key: string) => r.slots.find((s) => s.key === key);
  const dropped = (r: R, key: string) => r.dropped.find((s) => s.key === key);
  const at = (p: Plan, key: string, e: PlanEnv) => resolveSession(p, key, e);
  const long = { minutes: 75 };

  it('fills a ladder slot with your working step, and follows you when you move up', () => {
    const p = plan('general_strength', 3, long);
    expect(slot(at(p, 'A', env()), 'A1')).toMatchObject({ exerciseId: 'dead_hang', ladderId: 'pull_up_ladder', stepIdx: 0, stepChange: null });
    const s = [caliSession(day('2026-12-12'), 'full', [reps('push_up', [15, 15, 15])]), caliSession(day('2026-12-14'), 'full', [reps('push_up', [15, 15, 15])])];
    const c2 = slot(at(p, 'A', env(s)), 'C2')!;
    expect(c2).toMatchObject({ exerciseId: 'diamond_push_up', stepChange: 'up' });
    expect(c2.prescription.why[0]).toMatch(/^You hit 3 × 15 clean/);
    expect(c2.prescription.last).toEqual([]);
  });
  it('steps down for now after two sessions below the range, and stays there when the workout refreshes', () => {
    const s = [caliSession(day('2026-12-12'), 'full', [reps('diamond_push_up', [2, 2, 2])]), caliSession(day('2026-12-14'), 'full', [reps('diamond_push_up', [2, 2, 2])])];
    const e = env(s);
    const c2 = slot(at(plan('general_strength', 3, long), 'A', e), 'C2')!;
    expect(c2).toMatchObject({ exerciseId: 'push_up', stepChange: 'down', prescription: { ruleId: 'C4', exerciseId: 'push_up', last: [] } });
    const again = prescribeSlot(e, { exercise: ex('push_up'), ladderId: 'push_up_ladder', sets: 3, restS: 90 }, { level: 'beginner', rangeBias: 'mid', deload: false, back: null });
    expect(again).toEqual(c2.prescription);
  });
  it('prefers an emphasis ladder when two are listed, with one more set', () => {
    const b2 = (goalId: string) => slot(at(plan(goalId, 3, { ...long, templateId: 'fb3_ab' }), 'B', env()), 'B2')!;
    expect(b2('pistol')).toMatchObject({ ladderId: 'pistol_ladder', sets: 4 });
    expect(b2('general_strength')).toMatchObject({ ladderId: 'hinge_ladder', sets: 3 });
  });
  it('starts a new ladder on the first step you have kit for, if it is an early one', () => {
    const p = plan('handstand', 3, long); // box pike hold needs a raised surface
    expect(slot(at(p, 'A', env()), 'S')!.exerciseId).toBe('wall_walk');
  });
  it('support is one step easier than your working step; on the first step it is left out with the reason', () => {
    const p = plan('first_pull_up', 3, long);
    const r = at(p, 'A', env([caliSession(day('2026-12-14'), 'full', [reps('negative_pull_up', [4, 4, 3])])]));
    expect(slot(r, 'A1')!.exerciseId).toBe('negative_pull_up');
    expect(slot(r, 'C1')).toMatchObject({ exerciseId: 'flexed_arm_hang', hold: true });
    expect(dropped(at(p, 'A', env()), 'C1')!.reason).toBe('You are on the first step of the pull-up ladder, so there is no easier one yet.');
  });
  it('uses each exercise once a session', () => {
    const r = at(plan('first_pull_up', 3, long), 'A', env());
    expect(slot(r, 'A1')!.exerciseId).toBe('dead_hang');
    expect(dropped(r, 'D1')).toMatchObject({ kind: 'duplicate', reason: 'Already in this session: dead hang.' });
  });
  it('falls back, and says what is missing', () => {
    const r = at(plan('general_strength', 3, long), 'A', env());
    expect(slot(r, 'C1')).toMatchObject({ exerciseId: 'prone_ytw', ladderId: null, note: 'Row ladder needs low bar or gymnastic rings: using prone Y-T-W raises instead.' });
    expect(slot(r, 'B1')).toMatchObject({ exerciseId: 'pike_push_up', note: 'Dip ladder needs dip bars: using pike push-ups instead.' });
  });
  it('drops a fixed exercise you have no kit for, with the reason', () => {
    expect(dropped(at(plan('general_strength', 3, { ...long, templateId: 'fb3_ab' }), 'B', env()), 'C2')).toMatchObject({ kind: 'kit', reason: 'Band Face Pull needs resistance bands.' });
  });
  it('a goal with no skill has no skill slot and no note about it; the skill day practises handstands', () => {
    const r = at(plan('general_strength', 3), 'A', env());
    expect([...r.slots, ...r.dropped].some((s) => s.key === 'S')).toBe(false);
    expect(slot(at(plan('general_strength', 5), 'SK', env()), 'S')!.ladderId).toBe('handstand_ladder');
  });
  it('leaves a locked skill out until its prerequisites are met, then it joins by itself', () => {
    const p = plan('front_lever', 3, long);
    expect(dropped(at(p, 'A', env()), 'S')).toMatchObject({ kind: 'prereq', reason: 'Front lever starts once you can do 8 strict pull-ups and hanging knee raises without swinging.' });
    expect(slot(at(p, 'A', env([], undefined, TODAY, unlock('front_lever_ladder'))), 'S')!.exerciseId).toBe('tuck_front_lever');
    const done = env([
      caliSession(day('2026-12-05'), 'test', [levelTest('t_pull_up', 9)]),
      caliSession(day('2026-12-10'), 'pull', [reps('hanging_knee_raise', [15, 15, 15])]),
      caliSession(day('2026-12-14'), 'pull', [reps('hanging_knee_raise', [15, 15, 15])]),
    ]);
    expect(slot(at(p, 'A', done), 'S')).toMatchObject({ exerciseId: 'tuck_front_lever', goalSkill: true, restS: 120 });
  });
  it('puts push skills on Push and pull skills on Pull in the six-day plan', () => {
    const e = env([], FULL_KIT, TODAY, unlock('planche_ladder', 'muscle_up_ladder', 'front_lever_ladder'));
    const has = (goalId: string) => ['P', 'U'].filter((k) => slot(at(plan(goalId, 6, { level: 'intermediate', kit: FULL_KIT, minutes: 75 }), k, e), 'S')).join('');
    expect(['handstand', 'planche', 'l_sit', 'front_lever', 'muscle_up', 'muscle'].map(has)).toEqual(['P', 'P', 'P', 'U', 'U', '']);
  });
  it('a pair that lost its partner is an ordinary exercise', () => {
    const r = at(plan('general_strength', 3, { ...long, templateId: 'fb3_ab' }), 'B', env());
    expect([slot(r, 'C1')!.pair, slot(r, 'A1')!.pair, r.format]).toEqual([undefined, 'A', 'pairs']);
  });
  it('a circuit over your minutes loses rounds, down to 2, the same for every exercise', () => {
    const long = resolveSession(plan('conditioning', 3, { minutes: 75, level: 'intermediate' }), 'C1', env());
    const short = resolveSession(plan('conditioning', 3, { minutes: 20, level: 'intermediate' }), 'C1', env());
    expect(new Set(long.slots.map((s) => s.sets))).toEqual(new Set([4]));
    expect(new Set(short.slots.map((s) => s.sets))).toEqual(new Set([2]));
    expect(short.slots.map((s) => s.exerciseId)).toEqual(long.slots.map((s) => s.exerciseId));
  });
  it('conditioning sessions keep their format and show rounds as sets until the timers arrive', () => {
    const p = plan('conditioning', 3);
    const r = at(p, 'C1', env());
    expect(r).toMatchObject({ format: 'circuit', focus: 'conditioning' });
    expect(r.slots.every((s) => s.sets === 3 && s.restS === 60)).toBe(true);
    expect([at(p, 'C2', env()).slots[0].sets, at(p, 'C3', env()).slots[0].sets]).toEqual([3, 3]);
  });
});

describe('sets (LOGIC 10.3)', () => {
  it('muscle adds a set to strength slots, not for beginners; emphasis adds one, never past 5', () => {
    const sets = (goalId: string, level: TrainingLevel) =>
      resolveSession(plan(goalId, 4, { level, minutes: 75, kit: FULL_KIT, templateId: 'ul4' }), 'LA', env([], FULL_KIT), { fit: false }).slots.map((s) => `${s.key}:${s.sets}`).join(' ');
    expect(sets('muscle', 'beginner')).toBe('A1:3 A2:3 B1:3 B2:3 C1:3 C2:3');
    expect(sets('muscle', 'intermediate')).toBe('A1:5 A2:4 B1:4 B2:3 C1:3 C2:3');
    expect(sets('pistol', 'advanced')).toBe('A1:5 A2:4 B1:4 B2:4 C1:4 C2:4');
  });
});

describe('estimateMinutes and trimToMinutes (LOGIC 10.4, 14.6)', () => {
  const example = (): TimedSlot[] => [
    ...['A', 'B', 'C'].flatMap((l) => [1, 2].map((n) => ({ key: `${l}${n}`, role: 'strength' as const, pair: l, sets: 3, restS: 90, workS: 24 }))),
    { key: 'D1', role: 'core', pair: 'D', sets: 2, restS: 60, workS: 24 },
    { key: 'D2', role: 'core', pair: 'D', sets: 2, restS: 60, workS: 20 },
    { key: 'D3', role: 'core', pair: 'D', sets: 2, restS: 60, workS: 24, optional: true },
  ];
  const about = (n: number, want: number) => expect(Math.abs(n - want), `${n} is about ${want}`).toBeLessThanOrEqual(1);
  it('the worked example is about 36 minutes, 34.5 without D3', () => {
    about(estimateMinutes(example()), 36);
    about(estimateMinutes(example().slice(0, 8)), 34.5);
  });
  it('30 minutes: drops D3, keeps the core at 2 sets, takes every strength slot to 2 sets: about 27 minutes', () => {
    const t = trimToMinutes(example(), 30, 'beginner');
    expect(t.dropped).toEqual(['D3']);
    expect(t.slots.map((s) => s.sets)).toEqual([2, 2, 2, 2, 2, 2, 2, 2]);
    about(estimateMinutes(t.slots), 27);
  });
  it('keeps the goal skill even when it is optional, and drops a skill that is not the goal', () => {
    const skill: TimedSlot = { key: 'S', role: 'skill', sets: 3, restS: 120, workS: 20 };
    expect(trimToMinutes([{ ...skill, optional: true, goalSkill: true }, ...example()], 20, 'beginner').slots[0].key).toBe('S');
    expect(trimToMinutes([skill, ...example()], 20, 'beginner').dropped).toEqual(['D3', 'S']);
  });
  it('more than 10 minutes to spare: one more strength set, once, not for beginners', () => {
    const sets = (min: number, level: TrainingLevel) => trimToMinutes(example(), min, level).slots.map((s) => s.sets).join('');
    expect(sets(60, 'beginner')).toBe('333333222');
    expect(sets(60, 'intermediate')).toBe('444444222');
    expect(sets(45, 'intermediate')).toBe('333333222'); // under 10 minutes to spare
  });
});

describe('plan matrix (CA-19)', () => {
  it('every goal × 2–6 days × three kits × three levels: no empty session, nothing you cannot do, time kept or noted', () => {
    const kits: [string, KitState][] = [['floor+wall', kit()], ['+bar', kit('wall', 'pullup_bar')], ['full', FULL_KIT]];
    const envs = new Map(kits.map(([n, k]) => [n, env([], k)]));
    const bad: string[] = [];
    let checked = 0;
    for (const goal of GOALS) for (const days of [2, 3, 4, 5, 6]) for (const [kn, k] of kits) for (const level of ['beginner', 'intermediate', 'advanced'] as const) for (const minutes of [20, 45, 75]) {
      const p = plan(goal.id, days, { level, kit: k, minutes });
      const say = (key: string, what: string) => bad.push(`${goal.id} ${days}d ${kn} ${level} ${minutes}min ${key}: ${what}`);
      if ((kn === 'floor+wall' && goal.id !== 'conditioning') !== (p.templateId === 'home_no_bar')) say('-', `template ${p.templateId}`);
      for (const r of resolvePlan(p, envs.get(kn)!)) {
        checked++;
        if (r.slots.length < 2) say(r.key, `only ${r.slots.length} exercises`);
        if (new Set(r.slots.map((s) => s.exerciseId)).size !== r.slots.length) say(r.key, 'an exercise twice');
        for (const s of r.slots) {
          const e = ex(s.exerciseId);
          if (!isAvailable(e, k) || (e.loadType === 'band' && k.bands.length === 0)) say(r.key, `cannot do ${s.exerciseId}`);
          if (s.prescription.exerciseId !== s.exerciseId) say(r.key, `${s.key} asks for ${s.prescription.exerciseId}`);
          if (s.prescription.targets.length === 0 || s.prescription.targets.some((t) => !(t > 0))) say(r.key, `${s.key} targets ${s.prescription.targets}`);
          if (s.key === 'S' && !goal.skillLadder && r.key !== 'SK') say(r.key, 'a skill slot without a skill goal');
        }
        for (const d of r.dropped) if (!d.reason) say(r.key, `${d.key} dropped without a reason`);
        if (r.minutes > minutes * 1.1 && !r.over) say(r.key, `${r.minutes} min, not noted`);
      }
    }
    expect(bad.slice(0, 15)).toEqual([]);
    expect(checked).toBeGreaterThan(3000);
  }, 30_000); // thousands of sessions: near 5 s when every file runs at once
});

describe('nextUp (LOGIC 10.5, CA-20)', () => {
  const done = (date: string, key: string, planId = 'p1') => rowsOf(caliSession(day(date), 'full', [reps('push_up', [10])], { plan: { planId, planSessionKey: key } })).session;
  const p = plan('muscle', 3); // A, B
  it('starts with the first session and follows the rotation, whatever the gap', () => {
    expect(nextUp(p, ['A', 'B'], [])).toBe('A');
    expect(nextUp(p, ['A', 'B'], [done('2026-11-02', 'A')])).toBe('B');
    expect(nextUp(p, ['A', 'B'], [done('2026-12-14', 'B'), done('2026-11-02', 'A')])).toBe('A');
  });
  it('ignores tests, GTG, free workouts, other plans and open workouts', () => {
    const noise = [
      rowsOf(gtg('pull_up', '2026-12-15T09:00', 3)).session,
      rowsOf(caliSession(day('2026-12-15'), 'test', [levelTest('t_push_up', 9)])).session,
      rowsOf(caliSession(day('2026-12-15'), 'full', [])).session,
      done('2026-12-15', 'B', 'old'),
      { ...done('2026-12-16', 'B'), status: 'active' as const },
    ];
    expect(nextUp(p, ['A', 'B'], [done('2026-12-14', 'A'), ...noise])).toBe('B');
  });
  it('after Other session, continues from the one you did', () => {
    expect(nextUp(p, ['UA', 'LA', 'UB', 'LB'], [done('2026-12-14', 'UA'), done('2026-12-15', 'UB')])).toBe('LB');
  });
});

describe('blocks (LOGIC 10.6, CA-21)', () => {
  const p = plan('general_strength', 3); // block from Monday 2026-12-14
  it('counts Monday weeks; days before the block count as week 1', () => {
    expect(['2026-12-10', '2026-12-14', '2026-12-20', '2026-12-21', '2027-01-04', '2027-01-10', '2027-01-11'].map((d) => blockWeek(p, day(d)))).toEqual([1, 1, 1, 2, 4, 4, 5]);
  });
  it('week 4 is a deload; after it the block is over and training is normal again', () => {
    expect([1, 2, 3, 4, 5].map((w) => isDeloadWeek(p, addDays(p.blockStartedOn, (w - 1) * 7)))).toEqual([false, false, false, true, false]);
    expect([blockOver(p, day('2027-01-10')), blockOver(p, day('2027-01-11'))]).toEqual([false, true]);
  });
  it('deload sessions have the same exercises with sets × 0.6 at the bottom of the range', () => {
    const e = env([caliSession(day('2027-01-02'), 'full', [reps('push_up', [12, 12, 11])])], undefined, day('2027-01-05'));
    const normal = resolveSession(p, 'A', e);
    const deload = resolveSession(p, 'A', e, { deload: true });
    expect(deload.slots.map((s) => s.exerciseId)).toEqual(normal.slots.map((s) => s.exerciseId));
    for (const [i, s] of deload.slots.entries()) {
      expect(s.prescription.sets).toBe(Math.max(1, Math.round(normal.slots[i].sets * CALI_DELOAD_SET_FACTOR)));
      expect(s.prescription.ruleId).toBe('DELOAD');
      expect([...new Set(s.prescription.targets)]).toEqual([s.prescription.range.min]);
    }
    expect(deload.minutes).toBeLessThan(normal.minutes);
  });
});

describe('coming back (LOGIC 10.7)', () => {
  const opts = { level: 'beginner' as const, rangeBias: 'mid' as const, deload: false };
  const pushUps = { exercise: ex('push_up'), ladderId: 'push_up_ladder', restS: 90 };
  it('10 days is a break, 28 a long one, counted from your last calisthenics workout', () => {
    const since = (date: string) => breakSince(history(caliSession(day(date), 'full', [reps('push_up', [10])])), TODAY);
    expect(['2026-12-07', '2026-12-06', '2026-11-19', '2026-11-18'].map(since)).toEqual([null, 'short', 'short', 'long']);
    expect(breakSince(history(), TODAY)).toBeNull();
  });
  it('keeps your last numbers, with one set fewer and never under 2', () => {
    const e = env([caliSession(day('2026-12-01'), 'push', [reps('push_up', [12, 11, 10])])]);
    const rx = (sets: number) => prescribeSlot(e, { ...pushUps, sets }, { ...opts, back: 'short' })!;
    expect(rx(3)).toMatchObject({ ruleId: 'C12', sets: 2, targets: [12, 11] });
    expect([rx(2).sets, rx(1).sets]).toEqual([2, 1]);
  });
  it('does not move you up on the first session back', () => {
    const s = [caliSession(day('2026-11-28'), 'push', [reps('push_up', [15, 15, 15])]), caliSession(day('2026-12-01'), 'push', [reps('push_up', [15, 15, 15])])];
    const r = resolveSession(plan('general_strength', 3, { minutes: 75 }), 'A', env(s), { back: 'short' });
    expect(r.slots.find((x) => x.key === 'C2')).toMatchObject({ exerciseId: 'push_up', prescription: { ruleId: 'C12' } });
  });
  it('after 28 days skill ladders start one step easier', () => {
    const s = [caliSession(day('2026-11-10'), 'skill', [hold('chest_to_wall_handstand', [30, 30])])];
    const skill = (back: 'short' | 'long') => resolveSession(plan('handstand', 3, { minutes: 75 }), 'A', env(s), { back }).slots.find((x) => x.key === 'S')!;
    expect(skill('short').exerciseId).toBe('chest_to_wall_handstand');
    expect(skill('long')).toMatchObject({ exerciseId: 'wall_walk', note: 'One step easier after your break.' });
  });
});

describe('held steps and exercises on no ladder', () => {
  const opts = { level: 'beginner' as const, rangeBias: 'mid' as const, deload: false, back: null };
  it('a held step progresses in its range and never moves up or down', () => {
    const rx = (v: number) =>
      prescribeSlot(env([12, 14].map((d) => caliSession(day(`2026-12-${d}`), 'push', [reps('push_up', [v, v, v])]))), { exercise: ex('push_up'), ladderId: 'push_up_ladder', sets: 3, restS: 60, hold: true }, opts)!;
    expect(rx(15)).toMatchObject({ exerciseId: 'push_up', targets: [15, 15, 15] });
    expect(rx(2)).toMatchObject({ exerciseId: 'push_up', targets: [3, 2, 2] });
  });
  it('an exercise on no ladder uses its own range: the bottom first, then one more rep, then the top', () => {
    const rx = (...vals: number[][]) =>
      prescribeSlot(env(vals.map((v, i) => caliSession(day(`2026-12-1${i + 1}`), 'pull', [reps('prone_ytw', v)]))), { exercise: ex('prone_ytw'), ladderId: null, sets: 3, restS: 60 }, opts)!;
    expect(rx()).toMatchObject({ exerciseId: 'prone_ytw', ladderId: null, stepIdx: null, ruleId: 'CALIBRATE', range: { min: 6, max: 12 }, unit: 'reps', targets: [6, 6, 6], sets: 3, restS: 60 });
    expect(rx([8, 7, 7])).toMatchObject({ ruleId: 'OWN', targets: [8, 8, 7] });
    expect(rx([12, 12, 12]).targets).toEqual([12, 12, 12]);
  });
  it('uses seconds for a stretch, and a deload or a break applies too', () => {
    const stretch = { exercise: ex('seated_pike_stretch'), ladderId: null, sets: 3, restS: 30 };
    expect(prescribeSlot(env(), stretch, opts)).toMatchObject({ unit: 's', targets: [20, 20, 20] });
    expect(prescribeSlot(env(), stretch, { ...opts, deload: true })).toMatchObject({ ruleId: 'DELOAD', sets: 2, targets: [20, 20] });
  });
});

describe('stepChange: the New step tag (SPEC 14.7)', () => {
  it('compares with the hardest step of your last session on the ladder', () => {
    const e = env([caliSession(day('2026-12-14'), 'push', [reps('push_up', [15]), reps('incline_push_up', [15])])]);
    const ladder = (id: string) => LADDERS.find((l) => l.id === id)!;
    expect([1, 2, 3].map((i) => stepChange(ladder('push_up_ladder'), i, e.ctx))).toEqual(['down', null, 'up']);
    expect(stepChange(ladder('row_ladder'), 0, e.ctx)).toBeNull();
  });
});

describe('pairs (SPEC 7.3, 8.4)', () => {
  type E = { id: string; group?: string; transitionOf?: string; prescription?: { sets: number }; sets: { type: 'working' | 'warmup'; side?: 'l' | 'r' }[] };
  const e = (id: string, group: string | undefined, want: number, done: number, transitionOf?: string): E => ({
    id, ...(group ? { group } : {}), ...(transitionOf ? { transitionOf } : {}), prescription: { sets: want }, sets: Array.from({ length: done }, () => ({ type: 'working' as const })),
  });
  it('half the rest after each exercise, or all of it', () => {
    expect([pairRestS(90, 'half'), pairRestS(90, 'full'), pairRestS(75, 'half')]).toEqual([45, 90, 38]);
  });
  it('groups neighbours with the same letter; a "finish with" card stays with its exercise', () => {
    const list = [e('s', undefined, 3, 0), e('a1', 'A', 2, 0), e('a1x', undefined, 1, 0, 'a1'), e('a2', 'A', 3, 0), e('b1', 'B', 3, 0)];
    expect(cardBlocks(list).map((b) => [b.group, b.entries.map((x) => x.id)])).toEqual([[null, ['s']], ['A', ['a1', 'a1x', 'a2']], [null, ['b1']]]);
  });
  it('dragged apart, they are ordinary cards', () => {
    const list = [e('a1', 'A', 3, 0), e('b', undefined, 3, 0), e('a2', 'A', 3, 0)];
    expect(cardBlocks(list).every((b) => b.group === null)).toBe(true);
    expect(nextInPair(list, 'a1')).toBeNull();
  });
  it('alternates until both are done; a triplet goes round', () => {
    const next = (id: string, ...n: number[]) => nextInPair(n.map((k, i) => e(`a${i + 1}`, 'A', 3, k)), id)?.id ?? null;
    expect([next('a1', 1, 0), next('a2', 1, 1), next('a1', 3, 2), next('a2', 3, 3), next('a3', 1, 1, 1), next('a2', 2, 3)]).toEqual(['a2', 'a1', 'a2', null, 'a1', 'a1']);
    expect(nextInPair([e('x', undefined, 3, 1)], 'x')).toBeNull();
  });
  it('goes on to the "finish with" card once the new step has its sets', () => {
    const list = [e('a1', 'A', 2, 2), e('a1x', undefined, 1, 0, 'a1'), e('a2', 'A', 3, 2)];
    expect([nextInPair(list, 'a2')?.id, nextInPair(list, 'a1')?.id, nextInPair(list, 'a1x')?.id]).toEqual(['a1x', 'a2', 'a2']);
  });
  it('counts a left and right set once, and no warm-ups', () => {
    const a1: E = { id: 'a1', group: 'A', prescription: { sets: 2 }, sets: [{ type: 'working', side: 'l' }, { type: 'working', side: 'r' }, { type: 'warmup' }] };
    expect(nextInPair([a1, e('a2', 'A', 2, 1)], 'a2')?.id).toBe('a1');
  });
});

describe('weekStrip (SPEC 14.3)', () => {
  it('seven days from Monday, with your days, today and what you did', () => {
    const did = (d: string) => rowsOf(caliSession(day(d), 'full', [reps('push_up', [10])], { plan: { planId: 'p1', planSessionKey: 'A' } })).session;
    const w = weekStrip(plan('general_strength', 3), [did('2026-12-11'), did('2026-12-14')], TODAY);
    expect(w.days[0].date).toBe(weekStartMonday(TODAY));
    expect(w.days.map((d) => (d.preferred ? 'p' : '-') + (d.today ? 't' : '-') + d.done.length)).toEqual(['p-1', '--0', 'pt0', '--0', 'p-0', '--0', '--0']);
    expect(w.done).toBe(1);
  });
});

describe('planStatusLine (SPEC 4.2)', () => {
  it.each([
    [1, false, 'Week 1 of 4'],
    [4, true, 'Deload week'],
    [2, true, 'Week 2 of 4 · Deload week'],
    [5, false, 'Between blocks'],
    [6, true, 'Deload week'],
  ])('week %i, deload %s', (week, deload, text) => expect(planStatusLine({ week, deload })).toBe(text));
});

describe('setsRangeText', () => {
  it('sets by range, with mixed sets counted in', () => {
    expect(setsRangeText({ sets: 3, range: { min: 5, max: 12 }, unit: 'reps' })).toBe('3 × 5–12');
    expect(setsRangeText({ sets: 2, range: { min: 10, max: 30 }, unit: 's' })).toBe('2 × 10–30 s');
    const mixed = { exerciseId: 'pull_up', sets: 1 } as unknown as NonNullable<Parameters<typeof setsRangeText>[0]['mixed']>;
    expect(setsRangeText({ sets: 2, range: { min: 5, max: 8 }, unit: 'reps', mixed })).toBe('3 × 5–8');
  });
});
