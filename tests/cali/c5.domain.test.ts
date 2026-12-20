// C5 domain checks: warm-ups, formats, the interval timer and greasing the groove (LOGIC 10.8–10.10, SPEC 7.2, 7.5, 9, 15; CA-23, CA-24, CA-25).
import { describe, expect, it } from 'vitest';
import { CALI_SEED, COOLDOWN, GOAL_BY_ID, LADDERS, TEMPLATE_BY_ID, TEST_BY_ID, WARMUPS, kitLabel } from '@/data/caliSeed';
import seedJson from '@/data/seed/exercises.json';
import { CALI_TABATA_INTERVALS } from '@/domain/cali/constants';
import { graduated, stepAvailable, stepSessions, trainedSessions, workingStep, type LadderCtx } from '@/domain/cali/ladders';
import { placementOf } from '@/domain/cali/tests';
import { breakSince, generatePlan, spreadDays, stepChange, type PlanEnv } from '@/domain/cali/plan';
import { resolveSession } from '@/domain/cali/planSession';
import { buildWarmup, cooldownItems, itemsPassed, rampSet, warmupItemText, warmupPhases } from '@/domain/cali/warmup';
import { amrapResultText, bestClean, defaultFormatPlan, formatLine, formatTargetText, prescribeTimed, timedSets, timerSlots } from '@/domain/cali/formats';
import { amrapToSets, intervalSchedule, scheduleSeconds, type IntervalSlot, type Phase } from '@/domain/cali/schedule';
import { TIMER_READY, intervalCues, intervalReducer, intervalView, openSets, resumeAfterReload, type IntervalEvent, type IntervalState } from '@/domain/cali/intervalTimer';
import { gtgCardText, gtgExercises, gtgHistoryText, gtgSetSize, gtgSuggestedSize, gtgToday, gtgWarnings } from '@/domain/cali/gtg';
import { answersToQuery, readAnswers } from '@/domain/cali/onboarding';
import { caliSetText, caliSetsText } from '@/domain/cali/format';
import { DEFAULT_GYM } from '@/domain/loads';
import type { Exercise, GtgSetup, IsoDate, KitState, Plan, SeedFile, SetRow, TrainingLevel } from '@/types';
import { caliSession, gtg, history, kit, reps, rowsOf, test as levelTest, type FixtureSession } from '../fixtures/cali/builders';

const day = (d: string) => d as IsoDate;
const TODAY = day('2026-12-16');
const overlays = new Map(CALI_SEED.overlays.map((o) => [o.id, o]));
const EXERCISES = new Map<string, Exercise>([
  ...(seedJson as unknown as SeedFile).exercises.map((e) => [e.id, { ...e, ...(overlays.has(e.id) ? { discipline: 'both' as const, cali: overlays.get(e.id)!.cali } : {}) }] as const),
  ...CALI_SEED.exercises.map((e) => [e.id, e] as const),
]);
const exs = (...ids: string[]) => ids.map((id) => EXERCISES.get(id)!);
const ladder = (id: string) => LADDERS.find((l) => l.id === id)!;

function env(sessions: FixtureSession[] = [], k: KitState = kit('wall', 'pullup_bar'), today: IsoDate = TODAY, over: Partial<PlanEnv> = {}): PlanEnv {
  const h = history(...sessions);
  const ctx: LadderCtx = { history: h, kit: k, exercises: EXERCISES, today, kitLabel };
  const testEnv = { tests: TEST_BY_ID, ladders: new Map(LADDERS.map((l) => [l.id, l])) };
  ctx.placement = (l) => placementOf(l, h.tests, testEnv, (s) => stepAvailable(s, ctx));
  return { ctx, ladders: LADDERS, gym: DEFAULT_GYM, pain: [], bodyweightKg: 75, templates: TEMPLATE_BY_ID, goals: GOAL_BY_ID, prereqOverrides: {}, ...over };
}
function plan(goalId: string, o: { minutes?: number; level?: TrainingLevel } = {}): Plan {
  return generatePlan({
    id: 'p1', goal: GOAL_BY_ID.get(goalId)!, days: 3, minutes: o.minutes ?? 45, preferredDays: spreadDays(3), level: o.level ?? 'beginner',
    kit: kit('wall', 'pullup_bar'), mode: 'cali', templates: TEMPLATE_BY_ID, today: TODAY, now: '2026-12-16T18:00:00+05:30' as Plan['createdAt'],
  });
}

describe('buildWarmup (LOGIC 10.8, SPEC 7.2)', () => {
  const blocks = (ids: string[], k: KitState) => buildWarmup(WARMUPS, exs(...ids), k);
  const ids = (b: ReturnType<typeof blocks>) => b.map((x) => x.id);
  const items = (b: ReturnType<typeof blocks>, id: string) => b.find((x) => x.id === id)?.items.map((i) => i.exerciseId);

  it('push only: general and wrists', () => {
    expect(ids(blocks(['push_up'], kit()))).toEqual(['general', 'wrists']);
  });
  it('pulling with a bar adds shoulders with scapular pull-ups; without one they are left out', () => {
    const bar = blocks(['pull_up'], kit('pullup_bar'));
    expect(ids(bar)).toContain('shoulders');
    expect(items(bar, 'shoulders')).toEqual(['scapular_push_up', 'scapular_pull_up']);
    expect(items(blocks(['prone_ytw', 'pike_push_up'], kit()), 'shoulders')).toEqual(['scapular_push_up']);
  });
  it('a planche day warms up wrists and shoulders', () => {
    expect(ids(blocks(['tuck_planche'], kit('parallettes')))).toEqual(['general', 'wrists', 'shoulders']);
  });
  it('legs only: general and legs', () => {
    expect(ids(blocks(['air_squat', 'jump_squat'], kit()))).toEqual(['general', 'legs']);
  });
  it('band items only with bands', () => {
    expect(items(blocks(['pull_up'], kit('pullup_bar', 'bands')), 'shoulders')).toContain('band_shoulder_dislocate');
    expect(items(blocks(['pull_up'], kit('pullup_bar')), 'shoulders')).not.toContain('band_shoulder_dislocate');
  });
  it('no exercises yet: the general block', () => {
    expect(ids(blocks([], kit()))).toEqual(['general']);
  });
  it('items read as "Wrist circles 10", "20 s" and "each side"', () => {
    expect(warmupItemText({ exerciseId: 'wrist_circles', amount: 10, unit: 'reps' }, 'Wrist circles')).toBe('Wrist circles 10');
    expect(warmupItemText({ exerciseId: 'x', amount: 20, unit: 's' }, 'Back-of-hand stretch')).toBe('Back-of-hand stretch 20 s');
    expect(warmupItemText({ exerciseId: 'x', amount: 10, unit: 'reps', perSide: true }, 'Leg swings')).toBe('Leg swings 10 each side');
  });
  it('the cool-down leaves out what your kit lacks', () => {
    expect(cooldownItems(COOLDOWN, kit())).toEqual(COOLDOWN);
    expect(cooldownItems([{ exerciseId: 'x', amount: 10, unit: 's', ifKit: 'bands' }], kit())).toEqual([]);
  });
});

describe('rampSet (LOGIC 10.8)', () => {
  const ctx = env().ctx;
  const push = ladder('push_up_ladder');
  it('is half the target on the step before', () => {
    expect(rampSet({ exerciseId: 'push_up', stepIdx: 2, targets: [12, 11, 10], unit: 'reps', perSide: false }, push, ctx)).toEqual({ exerciseId: 'incline_push_up', amount: 6, unit: 'reps', perSide: false });
  });
  it('is the same step on the first step', () => {
    expect(rampSet({ exerciseId: 'wall_push_up', stepIdx: 0, targets: [10], unit: 'reps', perSide: false }, push, ctx)).toMatchObject({ exerciseId: 'wall_push_up', amount: 5 });
  });
  it('is never 0, and uses seconds when the step before is a hold', () => {
    expect(rampSet({ exerciseId: 'pull_up', stepIdx: 4, targets: [1], unit: 'reps', perSide: false }, ladder('pull_up_ladder'), ctx)!.amount).toBe(1);
    expect(rampSet({ exerciseId: 'negative_pull_up', stepIdx: 3, targets: [4], unit: 'reps', perSide: false }, ladder('pull_up_ladder'), ctx)).toMatchObject({ exerciseId: 'flexed_arm_hang', unit: 's', amount: 9 });
  });
  it('only for strength ladders outside the core', () => {
    const of = (id: string) => rampSet({ exerciseId: ladder(id).steps[1].exerciseId, stepIdx: 1, targets: [10], unit: 's', perSide: false }, ladder(id), ctx);
    expect([of('handstand_ladder'), of('core_anti_extension_ladder')]).toEqual([null, null]);
  });
});

const slots = (n: number, over: Partial<IntervalSlot> = {}): IntervalSlot[] => Array.from({ length: n }, (_, i) => ({ key: `e${i}`, label: `Exercise ${i}`, restS: 15, ...over }));
const work = (p: Phase[]) => p.filter((x) => x.kind === 'work');

describe('intervalSchedule (LOGIC 10.10, SPEC 9)', () => {
  it('CA-23: a 10-minute EMOM of 2 exercises is 10 work phases, alternating, each starting on the minute', () => {
    const p = intervalSchedule('emom', { slots: slots(2), minutes: 10 });
    expect(p[0].kind).toBe('countdown');
    const w = work(p);
    expect(w).toHaveLength(10);
    expect(w.map((x) => x.slotKey)).toEqual(Array.from({ length: 10 }, (_, i) => `e${i % 2}`));
    let at = 0;
    const starts: number[] = [];
    for (const x of p.slice(1)) {
      if (x.kind === 'work') starts.push(at);
      at += x.seconds!;
    }
    expect(starts).toEqual(Array.from({ length: 10 }, (_, i) => i * 60));
    expect(w[6]).toMatchObject({ round: 7, of: 10, seconds: 60 });
  });
  it('a circuit is every exercise once a round, short rests between them and a long one between rounds', () => {
    const p = intervalSchedule('circuit', { slots: slots(3), rounds: 2, restBetweenRoundsS: 90 });
    expect(p.slice(1).map((x) => (x.kind === 'work' ? x.slotKey : x.seconds))).toEqual(['e0', 15, 'e1', 15, 'e2', 90, 'e0', 15, 'e1', 15, 'e2']);
    expect(work(p).every((x) => x.seconds === null)).toBe(true);
    expect(p.slice(1).map((x) => x.round)).toEqual([1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2]);
  });
  it('a circuit with no rest between exercises goes straight on', () => {
    const p = intervalSchedule('circuit', { slots: slots(2, { restS: 0 }), rounds: 1, restBetweenRoundsS: 60 });
    expect(p.slice(1).map((x) => x.kind)).toEqual(['work', 'work']);
  });
  it('AMRAP is one long work phase', () => {
    const p = intervalSchedule('amrap', { slots: slots(3), minutes: 12 });
    expect(p.slice(1)).toHaveLength(1);
    expect(p[1]).toMatchObject({ kind: 'work', seconds: 720 });
    expect(p[1].slotKey).toBeUndefined();
  });
  it('Tabata is 20 s on, 10 s off, 8 times an exercise, with a minute between exercises', () => {
    const p = intervalSchedule('tabata', { slots: slots(2) });
    expect(work(p)).toHaveLength(16);
    expect(p.slice(1, 5).map((x) => [x.kind, x.seconds])).toEqual([['work', 20], ['rest', 10], ['work', 20], ['rest', 10]]);
    const second = p.findIndex((x) => x.slotKey === 'e1');
    expect(p[second - 1]).toMatchObject({ kind: 'rest', seconds: 60 });
    expect(p[p.length - 1].kind).toBe('work');
    expect(work(p)[7]).toMatchObject({ round: 8, of: CALI_TABATA_INTERVALS });
  });
  it('is empty without exercises', () => {
    expect(intervalSchedule('emom', { slots: [], minutes: 10 })).toEqual([]);
  });
});

describe('timed sets and time', () => {
  it('each exercise of an EMOM gets its share of the minutes', () => {
    expect([0, 1, 2, 3].map((i) => timedSets('emom', { minutes: 10 }, i, 4))).toEqual([3, 3, 2, 2]);
    expect([timedSets('circuit', { rounds: 4 }, 0, 3), timedSets('tabata', {}, 0, 2), timedSets('amrap', { minutes: 10 }, 0, 3)]).toEqual([4, 8, 1]);
  });
  it('a 10-minute EMOM takes 10 minutes, a Tabata of one exercise 3 min 50 s', () => {
    expect(scheduleSeconds('emom', { slots: slots(2), minutes: 10 })).toBe(600);
    expect(scheduleSeconds('tabata', { slots: slots(1) })).toBe(8 * 20 + 7 * 10);
  });
  it('a circuit counts the work you will do', () => {
    expect(scheduleSeconds('circuit', { slots: slots(2, { workS: 30 }), rounds: 2, restBetweenRoundsS: 90 })).toBe(2 * (30 + 15 + 30) + 90);
  });
});

describe('amrapToSets (CA-24)', () => {
  const three = [{ key: 'a', target: 5 }, { key: 'b', target: 10 }, { key: 'c', target: 15 }];
  it('rounds are the target each time; extra reps go to the exercises in order', () => {
    expect(amrapToSets(3, 12, three)).toEqual([{ key: 'a', values: [5, 5, 5, 5] }, { key: 'b', values: [10, 10, 10, 7] }, { key: 'c', values: [15, 15, 15] }]);
  });
  it('no rounds: only the extra reps', () => {
    expect(amrapToSets(0, 3, three)).toEqual([{ key: 'a', values: [3] }, { key: 'b', values: [] }, { key: 'c', values: [] }]);
  });
  it('extra reps never make a whole round more', () => {
    expect(amrapToSets(1, 99, three).map((x) => x.values)).toEqual([[5, 5], [10, 10], [15, 14]]);
  });
});

describe('interval timer (SPEC 9)', () => {
  const emom = intervalSchedule('emom', { slots: slots(2), minutes: 3 });
  const circuit = intervalSchedule('circuit', { slots: slots(2), rounds: 1, restBetweenRoundsS: 60 });
  const run = (phases: Phase[], steps: [IntervalEvent, number][], from: IntervalState = TIMER_READY) => steps.reduce((s, [e, t]) => intervalReducer(s, e, t * 1000, phases), from);
  const lead = emom[0].seconds!;

  it('waits for Start, counts down, then works', () => {
    expect(intervalView(TIMER_READY, 0, emom).status).toBe('ready');
    const s = run(emom, [[{ type: 'start' }, 0], [{ type: 'tick' }, lead + 5]]);
    expect(intervalView(s, (lead + 5) * 1000, emom)).toMatchObject({ status: 'running', index: 1, leftS: 55 });
  });
  it('keeps exact time over many phases, however late the tick is', () => {
    const s = run(emom, [[{ type: 'start' }, 0], [{ type: 'tick' }, lead + 130]]);
    expect(intervalView(s, (lead + 130) * 1000, emom)).toMatchObject({ index: 3, leftS: 50 });
  });
  it('pause keeps the seconds left; resume goes on from there', () => {
    let s = run(emom, [[{ type: 'start' }, 0], [{ type: 'pause' }, lead + 20]]);
    expect(intervalView(s, 999_000, emom)).toMatchObject({ status: 'paused', index: 1, leftS: 40 });
    s = run(emom, [[{ type: 'resume' }, 1000], [{ type: 'tick' }, 1010]], s);
    expect(intervalView(s, 1_010_000, emom)).toMatchObject({ status: 'running', index: 1, leftS: 30 });
  });
  it('leaving is a pause, and only when it runs', () => {
    expect(run(emom, [[{ type: 'start' }, 0], [{ type: 'leave' }, lead + 1]]).status).toBe('paused');
    expect(run(emom, [[{ type: 'leave' }, 5]]).status).toBe('ready');
  });
  it('ends by itself after the last minute, and End ends it early', () => {
    expect(run(emom, [[{ type: 'start' }, 0], [{ type: 'tick' }, lead + 181]]).status).toBe('ended');
    expect(run(emom, [[{ type: 'start' }, 0], [{ type: 'end' }, lead + 61]])).toMatchObject({ status: 'ended', index: 2 });
  });
  it('a circuit set waits until you answer it, then goes on', () => {
    let s = run(circuit, [[{ type: 'start' }, 0], [{ type: 'tick' }, lead + 500]]);
    expect(intervalView(s, (lead + 500) * 1000, circuit)).toMatchObject({ index: 1, leftS: null, elapsedS: 500 });
    s = run(circuit, [[{ type: 'answer', index: 1 }, lead + 500], [{ type: 'next' }, lead + 500]], s);
    expect(intervalView(s, (lead + 505) * 1000, circuit)).toMatchObject({ index: 2, leftS: 10 });
    expect(s.answered).toEqual([1]);
  });
  it('the last circuit set ends the timer', () => {
    const s = run(circuit, [[{ type: 'start' }, 0], [{ type: 'next' }, lead + 1], [{ type: 'next' }, lead + 2], [{ type: 'next' }, lead + 30]]);
    expect(s.status).toBe('ended');
  });
  it('lists the sets you did not answer, only the ones you got to', () => {
    const s = run(emom, [[{ type: 'start' }, 0], [{ type: 'answer', index: 1 }, lead + 30], [{ type: 'end' }, lead + 70]]);
    expect(openSets(s, emom)).toEqual([2]);
    expect(openSets(run(emom, [[{ type: 'start' }, 0], [{ type: 'end' }, 2]]), emom)).toEqual([]);
  });
  it('counts AMRAP rounds, and can take one back', () => {
    const amrap = intervalSchedule('amrap', { slots: slots(2), minutes: 10 });
    expect(run(amrap, [[{ type: 'start' }, 0], [{ type: 'round', by: 1 }, 60], [{ type: 'round', by: 1 }, 90], [{ type: 'round', by: -1 }, 91]]).rounds).toBe(1);
    expect(run(amrap, [[{ type: 'start' }, 0], [{ type: 'round', by: -1 }, 91]]).rounds).toBe(0);
  });
  it('a reload pauses it where it was last saved', () => {
    const s = run(emom, [[{ type: 'start' }, 0]]);
    const back = resumeAfterReload(s, (lead + 10) * 1000, emom);
    expect(intervalView(back, 9_999_000, emom)).toMatchObject({ status: 'paused', index: 1, leftS: 50 });
  });
  it('beeps 3, 2, 1 before a change, then go', () => {
    const at = (t: number) => intervalView(run(emom, [[{ type: 'start' }, 0], [{ type: 'tick' }, t]]), t * 1000, emom);
    expect(intervalCues(at(lead - 4), at(lead - 3))).toEqual(['count']);
    expect(intervalCues(at(lead - 3), at(lead - 2))).toEqual(['count']);
    expect(intervalCues(at(lead - 1), at(lead))).toEqual(['go']);
    expect(intervalCues(at(lead + 20), at(lead + 21))).toEqual([]);
    expect(intervalCues(at(lead + 179), at(lead + 180))).toEqual(['end']);
  });
});

describe('timed targets (decision 4)', () => {
  const o = { level: 'beginner' as const, rangeBias: 'mid' as const, deload: false, back: null };
  const rx = (id: string, ladderId: string | null, e: PlanEnv, format: 'circuit' | 'emom' | 'amrap' | 'tabata', p = { rounds: 3, minutes: 10 }) =>
    prescribeTimed(e, { exercise: EXERCISES.get(id)!, ladderId, sets: 3, restS: 15 }, o, { format, plan: p, index: 0, count: 2 })!;
  const trained = [caliSession(day('2026-12-14'), 'full', [reps('push_up', [14, 12, 10]), reps('pull_up', [6, 5, 4]), reps('air_squat', [30])])];

  it('EMOM asks for about half your best set, once per minute it is up', () => {
    expect(rx('push_up', 'push_up_ladder', env(trained), 'emom')).toMatchObject({ ruleId: 'FORMAT', sets: 5, targets: [7, 7, 7, 7, 7] });
    expect(rx('push_up', 'push_up_ladder', env(trained), 'emom').why[0]).toContain('14');
  });
  it('EMOM leaves time to rest in the minute', () => {
    const big = env([caliSession(day('2026-12-14'), 'full', [reps('push_up', [60])])]);
    expect(rx('push_up', 'push_up_ladder', big, 'emom').targets[0] * 3).toBeLessThanOrEqual(40);
  });
  it('a first EMOM starts small', () => {
    const p = rx('push_up', 'push_up_ladder', env(), 'emom');
    expect(p.targets[0]).toBeLessThanOrEqual(p.range.min);
    expect(p.targets[0]).toBeGreaterThan(0);
  });
  it('AMRAP: 5 pulls (3 when the step is hard), 10 pushes, 15 squats', () => {
    const e = env(trained);
    const strong = env([caliSession(day('2026-12-14'), 'full', [reps('pull_up', [12])])]);
    expect([rx('pull_up', 'pull_up_ladder', e, 'amrap'), rx('pull_up', 'pull_up_ladder', strong, 'amrap'), rx('push_up', 'push_up_ladder', e, 'amrap'), rx('air_squat', null, e, 'amrap')].map((p) => p.targets)).toEqual([[3], [5], [10], [15]]);
  });
  it('AMRAP never asks for more than your best set', () => {
    expect(rx('push_up', 'push_up_ladder', env([caliSession(day('2026-12-14'), 'full', [reps('push_up', [6, 5])])]), 'amrap').targets).toEqual([6]);
  });
  it('a circuit uses your normal targets, one per round, and never mixes two steps', () => {
    const p = rx('push_up', 'push_up_ladder', env(trained), 'circuit');
    expect(p.sets).toBe(3);
    expect(p.targets).toEqual([14, 12, 11]);
    expect(p.mixed).toBeUndefined();
  });
  it('pain still keeps the numbers down and shows the caution', () => {
    const pain = [{ id: 'x', sessionId: 's', entryId: null, kind: 'joint' as const, locationId: 'wrist' as const, side: 'l' as const, severity: 2 as const, createdAt: '2026-12-15T10:00:00+05:30' as const }];
    const p = rx('push_up', 'push_up_ladder', env(trained, undefined, TODAY, { pain }), 'emom');
    expect(p).toMatchObject({ ruleId: 'C5', targets: [7, 7, 7, 7, 7] });
    expect(p.caution).toBeTruthy();
  });
  it('best recent set: clean, not from timed or GTG work; tests count', () => {
    const e = env([
      caliSession(day('2026-12-10'), 'push', [reps('push_up', [12, 20], { formBroke: [false, true] })]),
      caliSession(day('2026-12-12'), 'conditioning', [reps('push_up', [40])], { format: 'emom' }),
      gtg('push_up', '2026-12-13T09:00', 30),
      caliSession(day('2026-12-14'), 'test', [levelTest('t_push_up', 16)]),
    ]);
    expect(bestClean(EXERCISES.get('push_up')!, e.ctx.history, TODAY)).toBe(16);
    expect(bestClean(EXERCISES.get('pull_up')!, e.ctx.history, TODAY)).toBeNull();
  });
});

describe('formats in a plan (SPEC 7.5, decision 7)', () => {
  it('C2 is an EMOM: its minutes, and about 16 minutes with the warm-up', () => {
    const r = resolveSession(plan('conditioning'), 'C2', env());
    expect(r).toMatchObject({ format: 'emom', formatPlan: { minutes: 10 }, minutes: 16, over: false });
    expect(r.slots.reduce((n, s) => n + s.prescription.sets, 0)).toBe(10);
  });
  it('C3 is an AMRAP of 10 minutes', () => {
    const r = resolveSession(plan('conditioning'), 'C3', env());
    expect(r).toMatchObject({ format: 'amrap', formatPlan: { minutes: 10 }, minutes: 16 });
    expect(r.slots.map((s) => s.prescription.ruleId)).toEqual(r.slots.map(() => 'FORMAT'));
  });
  it('C1 keeps its rounds and its rests', () => {
    const r = resolveSession(plan('conditioning'), 'C1', env());
    expect(r.formatPlan).toEqual({ rounds: 3, restBetweenRoundsS: 90 });
    expect(r.slots.every((s) => s.sets === 3 && s.restS === 15)).toBe(true);
  });
  it('an EMOM is cut to fit your minutes', () => {
    const r = resolveSession(plan('conditioning', { level: 'advanced', minutes: 20 }), 'C2', env());
    expect(r).toMatchObject({ formatPlan: { minutes: 14 }, minutes: 20, over: false });
  });
  it('a deload week has fewer rounds and minutes', () => {
    const p = plan('conditioning');
    const r = resolveSession(p, 'C1', env(), { deload: true });
    expect(r.formatPlan!.rounds).toBe(2);
    expect(r.slots.every((s) => s.prescription.sets === 2)).toBe(true);
    expect(resolveSession(p, 'C2', env(), { deload: true }).formatPlan!.minutes).toBe(6);
  });
  it('an ordinary session has no format plan', () => {
    expect(resolveSession(plan('general_strength'), 'A', env()).formatPlan).toBeUndefined();
  });
});

describe('format text', () => {
  it('names the format and its size', () => {
    expect(formatLine('circuit', { rounds: 3, restBetweenRoundsS: 90 })).toBe('Circuit · 3 rounds, 90 s between rounds');
    expect(formatLine('emom', { minutes: 10 })).toBe('EMOM · 10 minutes');
    expect(formatLine('amrap', { minutes: 12 })).toBe('AMRAP · 12 minutes');
    expect(formatLine('tabata', {})).toBe('Tabata · 8 × 20 s per exercise');
    expect(formatLine('straight', {})).toBeNull();
  });
  it('gives each exercise its target in the words of the format', () => {
    const p = { unit: 'reps' as const, perSide: false };
    expect(formatTargetText('circuit', { ...p, sets: 3, targets: [8, 8, 8] })).toBe('8 reps each round');
    expect(formatTargetText('circuit', { ...p, sets: 3, targets: [9, 8, 8] })).toBe('9, 8, 8 reps by round');
    expect(formatTargetText('emom', { ...p, sets: 5, targets: [7] })).toBe('7 reps, 5 times');
    expect(formatTargetText('emom', { ...p, sets: 1, targets: [7] })).toBe('7 reps, once');
    expect(formatTargetText('amrap', { unit: 's', perSide: true, sets: 1, targets: [20] })).toBe('20 s each side, each round');
    expect(formatTargetText('tabata', { ...p, sets: 8, targets: [6] })).toBe('8 × 20 s work, 10 s rest');
  });
  it('free workouts start from sensible sizes', () => {
    expect(defaultFormatPlan('circuit')).toEqual({ rounds: 3, restBetweenRoundsS: 90 });
    expect(defaultFormatPlan('emom')).toEqual({ minutes: 10 });
    expect(defaultFormatPlan('straight')).toEqual({});
  });
  it('a Tabata interval with no reps counted reads as its seconds', () => {
    const s = { reps: null, seconds: 20, weightKg: null, type: 'working' as const };
    expect(caliSetText(s, { measure: 'reps' })).toBe('20 s');
    expect(caliSetsText([s, { ...s, seconds: undefined, reps: 7 }], { measure: 'reps' })).toBe('20 s, 7');
  });
});

describe('timed sets and ladders (decision 3)', () => {
  const push = ladder('push_up_ladder');
  const idx = 2;
  type F = 'emom' | 'amrap' | 'tabata' | 'circuit';
  const twice = (format?: F, n = 15) => ['2026-12-12', '2026-12-14'].map((d) => caliSession(day(d), 'conditioning', [reps('push_up', [n, n, n])], format ? { format } : {}));

  it('EMOM, AMRAP and Tabata sets never finish a step; circuit and straight sets do', () => {
    const done = (f?: F) => graduated(push, idx, env(twice(f)).ctx).done;
    expect([done('emom'), done('amrap'), done('tabata'), done('circuit'), done()]).toEqual([false, false, false, true, true]);
  });
  it('they still show which step you are on', () => {
    const { ctx } = env(twice('emom'));
    expect(workingStep(push, ctx)).toEqual({ idx, source: 'recent' });
    expect(stepSessions(push.steps[idx], ctx.history)).toEqual([]);
    expect(trainedSessions(push.steps[idx], ctx.history)).toHaveLength(2);
    expect(stepChange(push, idx, ctx)).toBeNull();
  });
  it('two weak EMOMs do not step you down', () => {
    const r = resolveSession(plan('conditioning'), 'C1', env(twice('emom', 2)));
    expect(r.slots.find((s) => s.ladderId === 'push_up_ladder')!.exerciseId).toBe('push_up');
  });
});

describe('greasing the groove (LOGIC 10.9, SPEC 15, CA-25)', () => {
  it('a set is half your best clean set, at least 1', () => {
    expect([8, 7, 1, 0].map((n) => gtgSetSize(n))).toEqual([4, 4, 1, 1]);
  });
  it('suggests from your best recent set, and starts small without one', () => {
    const e = env([caliSession(day('2026-12-14'), 'pull', [reps('pull_up', [6, 5, 4])])]);
    expect(gtgSuggestedSize(EXERCISES.get('pull_up')!, e.ctx.history, TODAY, LADDERS)).toBe(3);
    expect(gtgSuggestedSize(EXERCISES.get('negative_pull_up')!, env().ctx.history, TODAY, LADDERS)).toBe(2);
  });
  it("offers exercises made for it that you can do, the goal's first", () => {
    const list = gtgExercises([...EXERCISES.values()], kit('pullup_bar'), 'negative_pull_up');
    expect(list[0].id).toBe('negative_pull_up');
    expect(list.every((e) => e.cali?.gtgOk)).toBe(true);
    expect(list.some((e) => e.id === 'triceps_dip')).toBe(false);
  });
  it("finds today's session, and a new day has none yet", () => {
    const rows = [gtg('pull_up', '2026-12-15T09:00', 3), gtg('pull_up', '2026-12-16T08:00', 3)].map((f) => rowsOf(f).session);
    expect(gtgToday(rows, TODAY)?.id).toBe(rows[1].id);
    expect(gtgToday(rows, day('2026-12-17'))).toBeNull();
  });
  const set = (at: string, formBroke = false) => ({ completedAt: `2026-12-16T${at}:00+05:30` as SetRow['completedAt'], ...(formBroke ? { formBroke } : {}) });
  it('warns when the last two sets were under an hour apart, or form broke', () => {
    expect(gtgWarnings([set('09:00'), set('10:00')])).toEqual([]);
    expect(gtgWarnings([set('09:00'), set('09:40')])).toEqual(['Your last two sets were under an hour apart. Leave more time, so each one stays easy.']);
    expect(gtgWarnings([set('09:00'), set('09:40'), set('11:00')])).toEqual([]);
    expect(gtgWarnings([set('09:00', true), set('10:30')])).toEqual(['GTG sets should feel easy. Make them smaller.']);
  });
  it('the Home card and History say it in plain words', () => {
    const setup: NonNullable<GtgSetup> = { exerciseId: 'pull_up', setSize: 3, dailySets: 5, on: true };
    expect(gtgCardText(setup, EXERCISES.get('pull_up')!, 2)).toBe('GTG · Pull-ups: 2 of 5 sets today (3 each)');
    expect(gtgCardText({ ...setup, exerciseId: 'dead_hang', setSize: 20 }, EXERCISES.get('dead_hang')!, 0)).toBe('GTG · Dead hang: 0 of 5 sets today (20 s each)');
    expect(gtgHistoryText([{ exercise: EXERCISES.get('pull_up')!, sets: 6 }])).toBe('GTG: 6 sets of pull-ups');
    expect(gtgHistoryText([{ exercise: EXERCISES.get('pull_up')!, sets: 1 }, { exercise: EXERCISES.get('push_up')!, sets: 2 }])).toBe('GTG: 1 set of pull-ups, 2 sets of push-ups');
  });
  it('does not count as coming back after a break', () => {
    const h = history(caliSession(day('2026-12-01'), 'full', [reps('push_up', [10])]), gtg('pull_up', '2026-12-15T09:00', 3));
    expect(breakSince(h, TODAY)).toBe('short');
  });
  it('the wizard offers it only for a goal that has it', () => {
    const known = { goals: GOAL_BY_ID, templates: TEMPLATE_BY_ID };
    const read = (q: string) => readAnswers(new URLSearchParams(q), known);
    expect([read('goal=first_pull_up&gtg=1').gtg, read('goal=first_pull_up').gtg, read('goal=handstand&gtg=1').gtg]).toEqual([true, false, false]);
    expect(answersToQuery(read('goal=first_pull_up&gtg=1'))).toContain('gtg=1');
  });
});

describe('the guided warm-up (SPEC 7.2)', () => {
  const item = (exerciseId: string, amount: number, unit: 'reps' | 's', perSide?: boolean) => ({ exerciseId, amount, unit, ...(perSide ? { perSide } : {}) });
  const name = (id: string) => ({ wrist_circles: 'Wrist circles', stretch: 'Hip stretch' })[id] ?? id;

  it('reps wait for you; a hold counts in, then counts down', () => {
    const phases = warmupPhases([item('wrist_circles', 10, 'reps'), item('hold', 30, 's')], name);
    expect(phases.map((p) => [p.kind, p.label, p.seconds, p.slotKey, p.round, p.of])).toEqual([
      ['work', 'Wrist circles', null, 'wrist_circles', 1, 2],
      ['countdown', 'Get ready', 5, undefined, 2, 2],
      ['work', 'hold', 30, 'hold', 2, 2],
    ]);
  });
  it('a hold each side is two holds, with time to change over', () => {
    const phases = warmupPhases([item('stretch', 30, 's', true)], name);
    expect(phases.map((p) => [p.kind, p.label, p.seconds])).toEqual([
      ['countdown', 'Get ready', 5], ['work', 'Hip stretch, first side', 30], ['rest', 'Change sides', 5], ['work', 'Hip stretch, other side', 30],
    ]);
  });
  it('ticks an item once its last part is behind you', () => {
    const phases = warmupPhases([item('stretch', 30, 's', true), item('wrist_circles', 10, 'reps')], name);
    expect(itemsPassed(phases, 2)).toEqual([]);
    expect(itemsPassed(phases, 4)).toEqual(['stretch']);
    expect(itemsPassed(phases, phases.length)).toEqual(['stretch', 'wrist_circles']);
  });
});

describe('the timer of a workout', () => {
  const entry = (id: string, exerciseId: string, targets: number[], unit: 'reps' | 's' = 'reps') => ({
    id, exerciseId, prescription: { ruleId: 'C2' as const, exerciseId, sets: targets.length, unit, range: { min: 5, max: 12 }, targets, restS: 20, why: [] },
  });
  it('has one slot per exercise, with its target in the label and its rest', () => {
    expect(timerSlots([entry('e1', 'push_up', [10, 10]), entry('e2', 'plank', [30], 's')], EXERCISES)).toEqual([
      { key: 'e1', label: 'Push-ups × 10', restS: 20 }, { key: 'e2', label: 'Plank × 30 s', restS: 20 },
    ]);
  });
  it('says each side, and leaves the number out of a Tabata', () => {
    const e = [{ ...entry('e1', 'side_plank', [20], 's') }];
    expect(timerSlots(e, EXERCISES)[0].label).toBe('Side plank × 20 s each side');
    expect(timerSlots(e, EXERCISES, 'tabata')[0].label).toBe('Side plank');
  });
  it('an exercise with no target still gets its turn', () => {
    expect(timerSlots([{ id: 'e1', exerciseId: 'push_up' }], EXERCISES)[0]).toEqual({ key: 'e1', label: 'Push-ups' });
  });
  it('says what an AMRAP came to', () => {
    expect(amrapResultText(4, 6)).toBe('4 rounds and 6 reps');
    expect(amrapResultText(1, 0)).toBe('1 round');
    expect(amrapResultText(0, 1)).toBe('1 rep');
    expect(amrapResultText(0, 0)).toBe('No rounds');
  });
});
