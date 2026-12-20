// C3 pure checks: levels, placement on every ladder, the strength profile, training level, retests, the test flow and the
// results screen (calisthenics LOGIC 9, 14.7; SPEC 13; CA-17, CA-18).
import { beforeEach, describe, expect, it } from 'vitest';
import { CALI_SEED, LADDER_BY_ID, LADDERS, TEMPLATES, TEST_BY_ID, TESTS, WARMUPS } from '@/data/caliSeed';
import { SEED } from '@/data/seed';
import { availableExerciseOf, ladderStatus, ladderStatuses, stepAvailable, type LadderCtx } from '@/domain/cali/ladders';
import {
  flowTests, introRows, latestResults, levelFor, nearestAvailable, nextTest, placeOnLadder, placementOf, resultsAsOf, retestDue, startingSteps,
  stepIndexOf, stepTestSet, strengthProfile, testLines, testSessions, testWarmup, trainingLevel, trainingStageFrom, typicalSets, type TestEnv,
} from '@/domain/cali/tests';
import { setWeightForVolume } from '@/domain/cali/volume';
import type { Exercise, IsoDate, KitState, Ladder, TestResult } from '@/types';
import { caliSession, history, kit, reps, resetIds, test, type FixtureSession } from '../fixtures/cali/builders';

const overlay = new Map(CALI_SEED.overlays.map((o) => [o.id, o]));
const LIBRARY: Exercise[] = [
  ...SEED.exercises.map((e) => (overlay.has(e.id) ? { ...e, discipline: overlay.get(e.id)!.discipline, cali: overlay.get(e.id)!.cali } : e)),
  ...CALI_SEED.exercises,
];
const byId = new Map(LIBRARY.map((e) => [e.id, e]));
const ladder = (id: string) => LADDER_BY_ID.get(id)!;
const ENV: TestEnv = { tests: TEST_BY_ID, ladders: LADDER_BY_ID };
const TODAY: IsoDate = '2026-12-20';
const FULL: KitState = { ...kit('pullup_bar', 'rings', 'dip_bars', 'parallettes', 'raised_surface', 'low_bar', 'added_weight', 'bands', 'wall'), bands: [{ id: 'red', label: 'Red band' }] };
const BAR_WALL = kit('pullup_bar', 'wall');
const r = (testId: string, value: number, stepExerciseId?: string, sessionId = 's1', date: IsoDate = TODAY): TestResult => ({
  testId, value, date, sessionId, ...(stepExerciseId ? { stepExerciseId } : {}),
});
const latest = (...rs: TestResult[]) => latestResults(rs);
const stepAt = (l: string, idx: number | null) => (idx == null ? null : ladder(l).steps[idx].exerciseId);
const place = (l: string, ...rs: TestResult[]) => stepAt(l, placeOnLadder(ladder(l), latest(...rs), ENV));

beforeEach(() => resetIds());

describe('levelFor (LOGIC 9.4)', () => {
  it('gives the highest level whose lower bound is at most the value, for every test with levels', () => {
    for (const t of TESTS.filter((x) => x.levels)) {
      t.levels!.forEach((bound, i) => {
        expect(levelFor(t, { value: bound }), `${t.id} at ${bound}`).toBe(i + 1);
        if (i > 0) expect(levelFor(t, { value: bound - 1 }), `${t.id} just under ${bound}`).toBe(i);
      });
      expect(levelFor(t, { value: 10_000 })).toBe(5);
    }
  });
  it('push-ups: 0 → 1, 4 → 1, 5 → 2, 9 → 2, 15 → 3, 50 → 5', () => {
    const t = TEST_BY_ID.get('t_push_up')!;
    expect([0, 4, 5, 9, 15, 29, 30, 49, 50].map((v) => levelFor(t, { value: v }))).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5]);
  });
  it('highest-step tests read the step levels from the seed', () => {
    const squat = TEST_BY_ID.get('t_squat_step')!;
    for (const [id, lvl] of Object.entries(squat.stepLevels!)) expect(levelFor(squat, { value: 5, stepExerciseId: id })).toBe(lvl);
    const lsit = TEST_BY_ID.get('t_l_sit')!;
    expect(levelFor(lsit, { value: 10, stepExerciseId: 'tuck_l_sit' })).toBe(2);
    expect(levelFor(squat, { value: 0 })).toBeNull();
  });
  it('a step of your own takes the level of the nearest easier seed step', () => {
    const squat = TEST_BY_ID.get('t_squat_step')!;
    const l = ladder('pistol_ladder');
    const mine: Ladder = { ...l, steps: [...l.steps.slice(0, 3), { ...l.steps[2], exerciseId: 'my_squat' }, ...l.steps.slice(3)] };
    expect(levelFor(squat, { value: 5, stepExerciseId: 'my_squat' }, mine)).toBe(2);
  });
});

describe('placeOnLadder (LOGIC 9.5)', () => {
  it('min rules: the first match from the top', () => {
    expect(place('push_up_ladder', r('t_push_up', 31))).toBe('diamond_push_up');
    expect(place('push_up_ladder', r('t_push_up', 8))).toBe('push_up');
    expect(place('push_up_ladder', r('t_push_up', 7))).toBe('incline_push_up');
    expect(place('push_up_ladder', r('t_push_up', 1))).toBe('incline_push_up');
  });
  it('max rules', () => {
    expect(place('push_up_ladder', r('t_push_up', 0))).toBe('incline_push_up');
    expect(place('dip_ladder', r('t_dip', 0))).toBe('bar_support_hold');
    expect(place('dip_ladder', r('t_dip', 1))).toBe('negative_dip');
    expect(place('dip_ladder', r('t_dip', 12))).toBe('ring_support_hold');
  });
  it('falls through to a second test when the first has no result or no match', () => {
    expect(place('pull_up_ladder', r('t_pull_up', 0), r('t_dead_hang', 35))).toBe('negative_pull_up');
    expect(place('pull_up_ladder', r('t_pull_up', 0), r('t_dead_hang', 20))).toBe('scapular_pull_up');
    expect(place('pull_up_ladder', r('t_dead_hang', 5))).toBe('dead_hang');
    expect(place('pull_up_ladder', r('t_pull_up', 4), r('t_dead_hang', 5))).toBe('pull_up');
    expect(place('row_ladder', r('t_pull_up', 6))).toBe('feet_elevated_row');
    expect(place('row_ladder', r('t_row', 7), r('t_pull_up', 6))).toBe('inverted_row');
  });
  it('@result: the step reached on this ladder', () => {
    expect(place('pistol_ladder', r('t_squat_step', 5, 'box_pistol'))).toBe('box_pistol');
    expect(place('l_sit_ladder', r('t_l_sit', 0, 'tuck_l_sit'))).toBe('tuck_l_sit');
    expect(place('l_sit_ladder', r('t_hollow', 30))).toBe('foot_supported_l_sit');
  });
  it('stepAtLeast compares the step reached on the test ladder', () => {
    expect(place('hinge_ladder', r('t_squat_step', 5, 'box_pistol'))).toBe('single_leg_hip_thrust');
    expect(place('hinge_ladder', r('t_squat_step', 5, 'bw_bulgarian_split_squat'))).toBe('single_leg_glute_bridge');
    expect(place('hinge_ladder', r('t_squat_step', 20, 'air_squat'))).toBe('bw_glute_bridge');
    expect(place('nordic_ladder', r('t_squat_step', 5, 'pistol_squat'))).toBe('single_leg_slider_curl');
    expect(place('calf_ladder', r('t_squat_step', 5, 'bw_split_squat'))).toBe('single_leg_calf_raise_bw');
  });
  it('catch-all rules (a test taken at all), and null when none of the tests were taken', () => {
    expect(place('nordic_ladder', r('t_squat_step', 20, 'air_squat'))).toBe('slider_leg_curl');
    expect(place('front_lever_ladder', r('t_pull_up', 0))).toBe('tuck_front_lever');
    expect(place('planche_ladder', r('t_push_up', 0))).toBe('planche_lean');
    expect(placeOnLadder(ladder('push_up_ladder'), latest(r('t_hollow', 30)), ENV)).toBeNull();
  });
  it('step 0 when its tests were taken but no rule matches', () => {
    expect(placeOnLadder(ladder('row_ladder'), latest(r('t_pull_up', 0)), ENV)).toBe(0);
  });
  it('every rule of every ladder names a step on that ladder (or @result) and a seed test', () => {
    for (const l of LADDERS) {
      for (const rule of l.placement) {
        expect(TEST_BY_ID.has(rule.test), `${l.id} ${rule.test}`).toBe(true);
        if (rule.step !== '@result') expect(stepIndexOf(l, rule.step), `${l.id} → ${rule.step}`).toBeGreaterThanOrEqual(0);
      }
    }
  });
  it('kit fallback: the nearest easier step you can do', () => {
    const avail = (k: KitState) => (s: Ladder['steps'][number]) => stepAvailable(s, { exercises: byId, kit: k });
    const l = ladder('pistol_ladder');
    const box = stepIndexOf(l, 'box_pistol');
    expect(stepAt('pistol_ladder', nearestAvailable(l, box, avail(kit())))).toBe('bw_split_squat'); // Bulgarian split squats and box pistols need a raised surface
    expect(nearestAvailable(l, box, avail(FULL))).toBe(box);
    expect(nearestAvailable(l, 0, () => false)).toBe(0);
  });
});

describe('placementOf: never moves down (CA-18, decision C3-1)', () => {
  const avail = () => true;
  it('keeps the highest placement of any test', () => {
    const results = [r('t_push_up', 3, undefined, 's2', '2026-12-19'), r('t_push_up', 12, undefined, 's1', '2026-11-19')];
    expect(stepAt('push_up_ladder', placementOf(ladder('push_up_ladder'), results, ENV, avail))).toBe('push_up');
  });
  it('a stronger retest moves it up', () => {
    const results = [r('t_push_up', 31, undefined, 's2', '2026-12-19'), r('t_push_up', 12, undefined, 's1', '2026-11-19')];
    expect(stepAt('push_up_ladder', placementOf(ladder('push_up_ladder'), results, ENV, avail))).toBe('diamond_push_up');
  });
  it('a skipped test keeps its earlier result', () => {
    const results = [r('t_hollow', 20, undefined, 's2', '2026-12-19'), r('t_push_up', 12, undefined, 's1', '2026-11-19')];
    const at = resultsAsOf(results, 's2', true);
    expect(latestResults(at).get('t_push_up')?.value).toBe(12);
    expect(stepAt('push_up_ladder', placementOf(ladder('push_up_ladder'), results, ENV, avail))).toBe('push_up');
  });
  it('null when no test applies', () => {
    expect(placementOf(ladder('push_up_ladder'), [], ENV, avail)).toBeNull();
  });
});

describe('strength profile and training level (LOGIC 9.6)', () => {
  it('push is the better of push-ups and dips', () => {
    const p = strengthProfile(latest(r('t_push_up', 9), r('t_dip', 13)), ENV);
    expect(p.push).toEqual({ level: 4, from: 'test' });
  });
  it('pull: pull-ups when you did at least one', () => {
    expect(strengthProfile(latest(r('t_pull_up', 6), r('t_dead_hang', 95)), ENV).pull.level).toBe(3);
    expect(strengthProfile(latest(r('t_pull_up', 1)), ENV).pull.level).toBe(2);
  });
  it('pull: rows and hangs alone are capped at 2', () => {
    expect(strengthProfile(latest(r('t_pull_up', 0), r('t_dead_hang', 95), r('t_row', 25)), ENV).pull.level).toBe(2);
    expect(strengthProfile(latest(r('t_pull_up', 0), r('t_dead_hang', 5)), ENV).pull.level).toBe(1);
    expect(strengthProfile(latest(r('t_pull_up', 0)), ENV).pull.level).toBe(1);
    expect(strengthProfile(latest(r('t_row', 12)), ENV).pull.level).toBe(2);
  });
  it('skills: the best optional skill test, or none', () => {
    expect(strengthProfile(latest(r('t_wall_handstand', 25), r('t_l_sit', 10, 'tuck_l_sit')), ENV).skills.level).toBe(3);
    expect(strengthProfile(latest(r('t_push_up', 9)), ENV).skills).toEqual({ level: null, from: null });
  });
  it('an area with no test takes the stage of your working step on its main ladder ("from your training")', () => {
    const ctx: LadderCtx = { history: history(caliSession('2026-12-10', 'pull', [reps('pull_up', [6, 6, 5])])), kit: FULL, exercises: byId, today: TODAY };
    const statuses = ladderStatuses(LADDERS, ctx);
    const p = strengthProfile(latest(r('t_push_up', 9)), ENV, trainingStageFrom(LADDER_BY_ID, statuses));
    expect(p.pull).toEqual({ level: 3, from: 'training' }); // pull-ups are an intermediate step
    expect(p.push.from).toBe('test');
    expect(p.legs).toEqual({ level: null, from: null });
  });
  it('training level: the mean of push, pull, legs, core', () => {
    const lv = (push: number, pull: number, legs: number, core: number) =>
      trainingLevel({ push: { level: push, from: 'test' }, pull: { level: pull, from: 'test' }, legs: { level: legs, from: 'test' }, core: { level: core, from: 'test' }, skills: { level: 5, from: 'test' } });
    expect(lv(2, 2, 2, 3)).toBe('beginner'); // 2.25
    expect(lv(2, 3, 2, 3)).toBe('intermediate'); // 2.5
    expect(lv(4, 4, 4, 3)).toBe('intermediate'); // 3.75
    expect(lv(4, 4, 4, 4)).toBe('advanced');
    expect(trainingLevel({ push: { level: null, from: null }, pull: { level: null, from: null }, legs: { level: null, from: null }, core: { level: null, from: null }, skills: { level: 3, from: 'test' } })).toBeNull();
  });
  it('typical sets per level from the templates', () => {
    expect(typicalSets(TEMPLATES, 'beginner')).toBe(3);
    expect(typicalSets(TEMPLATES, 'advanced')).toBeGreaterThanOrEqual(typicalSets(TEMPLATES, 'intermediate'));
  });
});

describe('CA-17: the LOGIC 14.7 example end to end', () => {
  const s = (): FixtureSession =>
    caliSession('2026-12-19', 'test', [
      test('t_dead_hang', 35), test('t_pull_up', 0), test('t_push_up', 9), test('t_squat_step', 5, 'bw_split_squat'), test('t_hollow', 20),
    ]);
  it('places every ladder as stated and gives a beginner profile', () => {
    const h = history(s());
    const avail = (st: Ladder['steps'][number]) => stepAvailable(st, { exercises: byId, kit: BAR_WALL });
    const ctx: LadderCtx = {
      history: h, kit: BAR_WALL, exercises: byId, today: TODAY,
      placement: (l) => placementOf(l, h.tests, ENV, avail),
    };
    const working = (id: string) => {
      const st = ladderStatus(ladder(id), ctx);
      return { step: ladder(id).steps[st.workingIdx].exerciseId, source: st.source };
    };
    expect(working('push_up_ladder')).toEqual({ step: 'push_up', source: 'placement' });
    expect(working('pull_up_ladder')).toEqual({ step: 'negative_pull_up', source: 'placement' });
    expect(working('row_ladder').step).toBe('incline_row');
    expect(working('pistol_ladder')).toEqual({ step: 'bw_split_squat', source: 'placement' });
    expect(working('core_anti_extension_ladder')).toEqual({ step: 'hollow_hold', source: 'placement' });

    const p = strengthProfile(latestResults(h.tests), ENV);
    expect([p.push.level, p.pull.level, p.legs.level, p.core.level]).toEqual([2, 2, 2, 2]);
    expect(trainingLevel(p)).toBe('beginner');
  });
  it('test sets never count as ladder work: placement, not logging, sets the step', () => {
    const h = history(s());
    const ctx: LadderCtx = { history: h, kit: BAR_WALL, exercises: byId, today: TODAY };
    expect(ladderStatus(ladder('push_up_ladder'), ctx).source).toBe('none');
  });
});

describe('starting steps after a test (SPEC 13.4, CA-18)', () => {
  const ctxWith = (sessions: FixtureSession[]): LadderCtx => {
    const h = history(...sessions);
    return { history: h, kit: FULL, exercises: byId, today: TODAY, placement: (l) => placementOf(l, h.tests, ENV, () => true) };
  };
  const steps = (sessions: FixtureSession[]) => {
    const ctx = ctxWith(sessions);
    return startingSteps(LADDERS, ladderStatuses(LADDERS, ctx), ctx.placement!);
  };
  it('offers Move up when the test places you higher than your logged step', () => {
    const out = steps([
      caliSession('2026-12-10', 'pull', [reps('negative_pull_up', [5, 5, 5])]),
      caliSession('2026-12-19', 'test', [test('t_pull_up', 4)]),
    ]);
    const pull = out.find((x) => x.ladder.id === 'pull_up_ladder')!;
    expect(pull.action).toBe('move_up');
    expect(ladder('pull_up_ladder').steps[pull.placedIdx].exerciseId).toBe('pull_up');
  });
  it('never offers to move down: a lower placement is "ahead"', () => {
    const out = steps([
      caliSession('2026-12-10', 'push', [reps('diamond_push_up', [8, 8, 8])]),
      caliSession('2026-12-19', 'test', [test('t_push_up', 9)]),
    ]);
    const push = out.find((x) => x.ladder.id === 'push_up_ladder')!;
    expect(push.action).toBe('ahead');
    expect(out.every((x) => x.action !== 'move_up' || x.placedIdx > x.workingIdx)).toBe(true);
  });
  it('ladders you have not logged start where the test puts you; advanced ones only when started', () => {
    const out = steps([caliSession('2026-12-19', 'test', [test('t_push_up', 9), test('t_pull_up', 0)])]);
    expect(out.find((x) => x.ladder.id === 'push_up_ladder')?.action).toBe('start');
    expect(out.some((x) => x.ladder.advanced)).toBe(false);
  });
});

describe('retestDue (LOGIC 9.7)', () => {
  it('block: 28 days after the last test', () => {
    expect(retestDue('2026-11-23', null, 'block', TODAY)).toBe(false); // 27 days
    expect(retestDue('2026-11-22', null, 'block', TODAY)).toBe(true); // 28 days
  });
  it('block: the end of a plan block comes first when it is earlier', () => {
    expect(retestDue('2026-12-01', { week: 4, startedOn: '2026-11-29' }, 'block', TODAY)).toBe(false); // week 4 isn't over yet (C7)
    expect(retestDue('2026-12-01', { week: 5, startedOn: '2026-11-22' }, 'block', TODAY)).toBe(true);
    expect(retestDue('2026-12-13', { week: 5, startedOn: '2026-11-22' }, 'block', TODAY)).toBe(false); // tested in week 4 already
    expect(retestDue('2026-12-01', { week: 3, startedOn: '2026-12-05' }, 'block', TODAY)).toBe(false);
  });
  it('6w: 42 days; off: never; never before a first test', () => {
    expect(retestDue('2026-11-09', null, '6w', TODAY)).toBe(false); // 41 days
    expect(retestDue('2026-11-08', null, '6w', TODAY)).toBe(true);
    expect(retestDue('2026-01-01', null, 'off', TODAY)).toBe(false);
    expect(retestDue(null, null, 'block', TODAY)).toBe(false);
  });
});

describe('the test flow (SPEC 13.1–13.2)', () => {
  const ids = (rows: ReturnType<typeof introRows>) => rows.map((x) => `${x.test.id}${x.required ? '' : x.ticked ? '+' : '-'}`);
  it('intro: tests your kit allows, in test order; optional ones ticked or not', () => {
    expect(ids(introRows(TESTS, BAR_WALL))).toEqual(['t_dead_hang', 't_pull_up', 't_push_up', 't_squat_step', 't_hollow', 't_wall_handstand-', 't_l_sit-']);
    expect(ids(introRows(TESTS, FULL))).toEqual(['t_dead_hang', 't_pull_up', 't_row+', 't_push_up', 't_dip+', 't_squat_step', 't_hollow', 't_wall_handstand-', 't_l_sit-']);
    expect(ids(introRows(TESTS, kit()))).toEqual(['t_push_up', 't_squat_step', 't_hollow', 't_wall_handstand-', 't_l_sit-']);
    const row = introRows(TESTS, FULL).find((x) => x.test.id === 't_row')!;
    expect(row.note).toBe('If you do fewer than 5 pull-ups');
    expect(introRows(TESTS, kit('low_bar')).find((x) => x.test.id === 't_row')!.note).toBeNull(); // no bar: rows instead
  });
  it('rows drop out when today\'s pull-ups reach 5, or your last result did and you skipped them', () => {
    const picked = ['t_push_up', 't_row', 't_pull_up', 't_dead_hang'];
    expect(flowTests(picked, new Map(), new Map())).toEqual(['t_dead_hang', 't_pull_up', 't_row', 't_push_up']);
    expect(flowTests(picked, latest(r('t_pull_up', 6)), new Map())).toEqual(['t_dead_hang', 't_pull_up', 't_push_up']);
    expect(flowTests(picked, latest(r('t_pull_up', 2)), latest(r('t_pull_up', 9)))).toContain('t_row');
    expect(flowTests(picked, new Map(), latest(r('t_pull_up', 9)))).not.toContain('t_row');
  });
  it('next test: the first not saved or skipped', () => {
    expect(nextTest(['a', 'b', 'c'], new Set(['a']))).toBe('b');
    expect(nextTest(['a', 'b'], new Set(['a', 'b']))).toBeNull();
  });
  it('warm-up: every block, minus items for kit you lack', () => {
    const w = testWarmup(WARMUPS, kit());
    expect(w.map((b) => b.id)).toEqual(['general', 'wrists', 'shoulders', 'legs']);
    expect(w.find((b) => b.id === 'shoulders')!.items.map((i) => i.exerciseId)).toEqual(['scapular_push_up']);
    expect(testWarmup(WARMUPS, FULL).find((b) => b.id === 'shoulders')!.items).toHaveLength(3);
  });
  it('a highest-step choice saves 5 each side, 20 reps or a 10 s hold', () => {
    const sq = ladder('pistol_ladder');
    const at = (l: Ladder, id: string) => l.steps[stepIndexOf(l, id)];
    expect(stepTestSet(at(sq, 'bw_split_squat'), byId.get('bw_split_squat'))).toEqual({ reps: 5, text: '5 each side' });
    expect(stepTestSet(at(sq, 'air_squat'), byId.get('air_squat'))).toEqual({ reps: 20, text: '20 reps' });
    const ls = ladder('l_sit_ladder');
    expect(stepTestSet(at(ls, 'tuck_l_sit'), byId.get('tuck_l_sit'))).toEqual({ reps: null, seconds: 10, text: '10 s' });
    expect(availableExerciseOf(at(sq, 'box_pistol'), { exercises: byId, kit: kit() })).toBeNull();
  });
});

describe('results lines (SPEC 13.4)', () => {
  const nameOf = (id: string) => byId.get(id)?.name ?? id;
  it('shows the change since your last result of each test', () => {
    const earlier = latest(r('t_push_up', 12, undefined, 's0'), r('t_squat_step', 5, 'bw_split_squat', 's0'));
    const now = [r('t_push_up', 17), r('t_hollow', 20), r('t_squat_step', 5, 'bw_bulgarian_split_squat')];
    const lines = testLines(now, earlier, ENV, nameOf);
    expect(lines.map((l) => l.text)).toEqual([
      'Push-ups 12 → 17, level 2 → 3',
      `Squat ${nameOf('bw_split_squat')} → ${nameOf('bw_bulgarian_split_squat')}, level 2 → 3`,
      'Hollow hold: 20 s, level 2',
    ]);
  });
  it('the same level says it once', () => {
    const lines = testLines([r('t_push_up', 14)], latest(r('t_push_up', 12, undefined, 's0')), ENV, nameOf);
    expect(lines[0].text).toBe('Push-ups 12 → 14, level 2');
  });
  it('groups results into test workouts, latest first', () => {
    const rs = [r('t_push_up', 14, undefined, 's2', '2026-12-19'), r('t_hollow', 20, undefined, 's2', '2026-12-19'), r('t_push_up', 9, undefined, 's1', '2026-11-19')];
    expect(testSessions(rs).map((s) => [s.sessionId, s.results.length])).toEqual([['s2', 2], ['s1', 1]]);
    expect(resultsAsOf(rs, 's2', false).map((x) => x.sessionId)).toEqual(['s1']);
  });
});

describe('heat map weight of a test set (LOGIC 7.1, 9.3)', () => {
  it('counts 1, but a zero result counts nothing (decision C3-4)', () => {
    const session = { caliFocus: 'test' as const };
    expect(setWeightForVolume({ reps: 9 }, session, byId.get('push_up'))).toBe(1);
    expect(setWeightForVolume({ seconds: 35, reps: null }, session, byId.get('dead_hang'))).toBe(1);
    expect(setWeightForVolume({ reps: 0 }, session, byId.get('pull_up'))).toBe(0);
    expect(setWeightForVolume({ reps: 0 }, { caliFocus: 'pull' as const }, byId.get('pull_up'))).toBe(1); // only tests: other sets as before
  });
});
