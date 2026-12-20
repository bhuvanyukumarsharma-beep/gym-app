// C2b pure checks: the level line, node states, Home strip, skill tree sections, wording, an exercise's places, the picker's
// ladder rows, prerequisites and your ladder edits (calisthenics spec 4.4, 6.3–6.5, 12; LOGIC 4.4, 4.8, 12.6).
import { beforeEach, describe, expect, it } from 'vitest';
import { CALI_SEED, LADDER_BY_ID, LADDERS } from '@/data/caliSeed';
import { SEED } from '@/data/seed';
import { effectiveLadder } from '@/domain/cali/ladderEdits';
import { ladderStatus, ladderStatuses, type LadderCtx, type LadderStatus } from '@/domain/cali/ladders';
import {
  insertedAt, ladderPickRows, levelLine, liveEdits, nodeState, placesOf, putOnLadder, rangeWords, recentStepSessions, removeFromLadders,
  standardSentence, standardShort, stepStatusText, stripLadders, treeSections,
} from '@/domain/cali/ladderView';
import { prereqStatuses } from '@/domain/cali/safety';
import { FOCUS_FAMILIES } from '@/domain/cali/picker';
import type { Exercise, IsoDate, KitState, LadderEdits } from '@/types';
import { caliSession, history, hold, kit, reps, resetIds, type FixtureSession } from '../fixtures/cali/builders';

const overlay = new Map(CALI_SEED.overlays.map((o) => [o.id, o]));
const LIBRARY: Exercise[] = [
  ...SEED.exercises.map((e) => (overlay.has(e.id) ? { ...e, discipline: overlay.get(e.id)!.discipline, cali: overlay.get(e.id)!.cali } : e)),
  ...CALI_SEED.exercises,
];
const byId = new Map(LIBRARY.map((e) => [e.id, e]));
const ladder = (id: string) => LADDER_BY_ID.get(id)!;
const TODAY: IsoDate = '2026-12-20';
const FULL: KitState = { ...kit('pullup_bar', 'rings', 'dip_bars', 'parallettes', 'raised_surface', 'low_bar', 'added_weight', 'bands', 'wall'), bands: [{ id: 'red', label: 'Red band' }] };
const ctxOf = (sessions: FixtureSession[], k: KitState = FULL, today: IsoDate = TODAY): LadderCtx => ({ history: history(...sessions), kit: k, exercises: byId, today });
const push = (d: IsoDate, id: string, v: number[]) => caliSession(d, 'push', [reps(id, v)]);

beforeEach(() => resetIds());

describe('the level line (spec 12.2)', () => {
  const sessions = () => [
    push('2026-12-01', 'push_up', [10, 9, 8]),
    push('2026-12-03', 'push_up', [12, 12, 11]),
    push('2026-12-05', 'push_up', [15, 15, 15]),
    push('2026-12-07', 'push_up', [15, 15, 15]),
    push('2026-12-09', 'diamond_push_up', [5, 5, 5]),
  ];
  it('plots step + progress after each workout, using only what was logged by then', () => {
    const line = levelLine(ladder('push_up_ladder'), ctxOf(sessions()));
    expect(line.map((p) => p.date)).toEqual(['2026-12-01', '2026-12-03', '2026-12-05', '2026-12-07', '2026-12-09']);
    // Push-ups are step 3 (index 2): range 5–15, standard 15. Scores 8, 11, 15, 15 → 30%, 60%, 100%, 100%.
    expect(line.map((p) => Math.round(p.level * 100) / 100)).toEqual([2.3, 2.6, 3, 3, 3]);
    expect(line.map((p) => p.stepIdx)).toEqual([2, 2, 2, 2, 3]);
  });
  it('marks the workout that finished a step, and labels the first workout on each new step', () => {
    const line = levelLine(ladder('push_up_ladder'), ctxOf(sessions()));
    expect(line.map((p) => p.graduated)).toEqual([false, false, false, true, false]);
    expect(line.map((p) => p.newStep)).toEqual([true, false, false, false, true]);
  });
  it('a missed week does not lower it, and workouts after today are left out', () => {
    const line = levelLine(ladder('push_up_ladder'), ctxOf([...sessions(), push('2027-01-20', 'push_up', [6, 6, 6])], FULL, '2026-12-31'));
    expect(line).toHaveLength(5);
    expect(line[4].level).toBe(3);
  });
  it('has no points for a ladder you never trained', () => {
    expect(levelLine(ladder('dip_ladder'), ctxOf(sessions()))).toEqual([]);
  });
  it('a hold ladder plots seconds the same way', () => {
    const l = ladder('core_anti_extension_ladder');
    const i = l.steps.findIndex((s) => s.range.unit === 's');
    const st = l.steps[i];
    const line = levelLine(l, ctxOf([caliSession('2026-12-01', 'core', [hold(st.exerciseId, [st.range.min, st.range.min, st.range.min])])]));
    expect(line).toEqual([expect.objectContaining({ stepIdx: i, level: i })]);
  });
});

describe('node states and step text (spec 6.2, 12.1)', () => {
  const st = (over: Partial<LadderStatus>): LadderStatus => ({
    ladderId: 'x', workingIdx: 2, workingExerciseId: '', source: 'recent', started: true, progress: 0.4, levelScore: 2.4,
    graduated: [null, '2026-12-01', null, null, null], available: [true, true, true, true, false], lockedReasons: [null, null, null, null, 'Needs rings'],
    readyToMoveUp: false, stalled: false, belowRange: false, lastTrained: '2026-12-10', ...over,
  });
  it('done, current, next, locked, not started', () => {
    const s = st({});
    expect([0, 1, 2, 3, 4].map((i) => nodeState(s, i))).toEqual(['not_started', 'done', 'current', 'next', 'locked']);
  });
  it('a finished working step shows as done; before you start, the first step is next', () => {
    expect(nodeState(st({ graduated: [null, null, '2026-12-05', null, null] }), 2)).toBe('done');
    expect(nodeState(st({ started: false, workingIdx: 0, source: 'none' }), 0)).toBe('next');
  });
  it('"Step 3 of 5 · Your step", "· Next", "· Done", or plain', () => {
    const s = st({});
    const l = { steps: new Array(5) };
    expect([0, 1, 2, 3, 4].map((i) => stepStatusText(s, l, i))).toEqual(['Step 1 of 5', 'Step 2 of 5 · Done', 'Step 3 of 5 · Your step', 'Step 4 of 5 · Next', 'Step 5 of 5']);
    expect(stepStatusText(undefined, l, 1)).toBe('Step 2 of 5');
  });
});

describe('Home ladders strip (spec 4.4)', () => {
  const s = (id: string, lastTrained: IsoDate | null) => [id, { lastTrained } as LadderStatus] as const;
  const ls = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ ...ladder('push_up_ladder'), id }));
  it('ladders trained in the last 28 days, most recent first, at most 4, with how many more', () => {
    const statuses = new Map([s('a', '2026-12-01'), s('b', '2026-12-19'), s('c', '2026-11-01'), s('d', '2026-12-10'), s('e', '2026-12-15'), s('f', '2026-12-12')]);
    const r = stripLadders(ls, statuses, TODAY);
    expect(r.shown.map((l) => l.id)).toEqual(['b', 'e', 'f', 'd']);
    expect(r.more).toBe(1);
  });
  it('is empty when nothing was trained lately', () => {
    expect(stripLadders(ls, new Map([s('a', null), s('c', '2026-10-01')]), TODAY)).toEqual({ shown: [], more: 0 });
  });
});

describe('skill tree sections (spec 12.1, LOGIC 12.6)', () => {
  it('Push, Pull, Legs, Core, Skills; the 5 advanced ladders wait behind "Advanced skills" while the setting is off', () => {
    const off = treeSections(LADDERS, false);
    expect(off.map((x) => x.area)).toEqual(['push', 'pull', 'legs', 'core', 'skill']);
    const skills = off.find((x) => x.area === 'skill')!;
    expect(skills.advanced.map((l) => l.id)).toEqual(['muscle_up_ladder', 'front_lever_ladder', 'back_lever_ladder', 'planche_ladder', 'flag_ladder']);
    expect(skills.ladders.every((l) => !l.advanced)).toBe(true);
    // An advanced ladder you may train already (its base is there, or you chose to see it) joins the others (C7).
    const planche = treeSections(LADDERS, false, new Set(['planche_ladder'])).find((x) => x.area === 'skill')!;
    expect(planche.ladders.map((l) => l.id)).toContain('planche_ladder');
    expect(planche.advanced).toHaveLength(4);
    const on = treeSections(LADDERS, true);
    expect(on.every((x) => x.advanced.length === 0)).toBe(true);
    expect(on.reduce((n, x) => n + x.ladders.length, 0)).toBe(LADDERS.length);
  });
});

describe('wording (spec 6.4, 12.2)', () => {
  it('standards and ranges', () => {
    const pu = ladder('push_up_ladder').steps[2];
    expect(standardShort(pu)).toBe('3 × 15 in 2 sessions');
    expect(standardSentence(pu)).toBe('3 sets of 15 clean reps, in 2 sessions');
    expect(rangeWords(pu)).toBe('5–15 reps');
    const h = { range: { min: 10, max: 30, unit: 's' as const }, standard: { sets: 3, value: 30, sessions: 2 } };
    expect(standardShort(h)).toBe('3 × 30 s in 2 sessions');
    expect(standardSentence(h)).toBe('3 holds of 30 s, clean, in 2 sessions');
    expect(rangeWords(h)).toBe('10–30 s');
    expect(standardSentence({ range: { min: 5, max: 8, unit: 'reps' }, standard: { sets: 3, value: 8, sessions: 2, perSide: true } })).toBe('3 sets of 8 clean reps on each side, in 2 sessions');
  });
});

describe('an exercise on ladders (spec 6.4)', () => {
  it('names the step and the steps either side; an alt counts as its step', () => {
    const [p] = placesOf('push_up', LADDERS);
    expect(p).toMatchObject({ index: 2, alt: false, easier: 'incline_push_up', harder: 'diamond_push_up' });
    expect(p.ladder.id).toBe('push_up_ladder');
    expect(placesOf('knee_push_up', LADDERS)[0]).toMatchObject({ index: 1, alt: true, easier: 'wall_push_up', harder: 'push_up' });
    expect(placesOf('wall_push_up', LADDERS)[0].easier).toBeNull();
    expect(placesOf('lat_pulldown', LADDERS)).toEqual([]);
  });
});

describe('picker Ladders scope (spec 6.3)', () => {
  it('one row per ladder in the focus: the working step, or the next one when you are ready to move up', () => {
    const ctx = ctxOf([push('2026-12-01', 'push_up', [15, 15, 15]), push('2026-12-03', 'push_up', [15, 15, 15]), caliSession('2026-12-04', 'push', [reps('bench_dip', [8, 8, 8])])]);
    const statuses = ladderStatuses(LADDERS, ctx);
    const rows = ladderPickRows({ ladders: LADDERS, statuses, ctx, families: FOCUS_FAMILIES.push, showAdvanced: false, onlyKit: true });
    expect(rows.map((r) => r.ladder.id)).toEqual(['push_up_ladder', 'dip_ladder', 'pike_hspu_ladder', 'handstand_ladder']);
    const pu = rows[0];
    expect(pu).toMatchObject({ readyToMoveUp: true, stepIdx: 3 });
    expect(pu.exercise?.id).toBe('diamond_push_up');
    expect(pu.detail).toBe('Close-Grip (Diamond) Push-Up · Next step');
    expect(rows.find((r) => r.ladder.id === 'handstand_ladder')!.detail).toMatch(/· Not started$/);
  });
  it('leaves out ladders you have no kit for when "Only what I have" is on, and advanced ones unless shown', () => {
    const ctx = ctxOf([], kit('wall'));
    const statuses = ladderStatuses(LADDERS, ctx);
    const pull = ladderPickRows({ ladders: LADDERS, statuses, ctx, families: FOCUS_FAMILIES.pull, showAdvanced: false, onlyKit: true });
    expect(pull.map((r) => r.ladder.id)).toEqual([]);
    const all = ladderPickRows({ ladders: LADDERS, statuses, ctx, families: FOCUS_FAMILIES.full, showAdvanced: false, onlyKit: false });
    expect(all.some((r) => r.ladder.advanced)).toBe(false);
    expect(all.find((r) => r.ladder.id === 'pull_up_ladder')!.exercise).toBeNull();
    const opened = ladderPickRows({ ladders: LADDERS, statuses, ctx, families: FOCUS_FAMILIES.full, showAdvanced: false, onlyKit: false, open: new Set(['planche_ladder']) });
    expect(opened.filter((r) => r.ladder.advanced).map((r) => r.ladder.id)).toEqual(['planche_ladder']);
    expect(ladderPickRows({ ladders: LADDERS, statuses, ctx, families: FOCUS_FAMILIES.full, showAdvanced: true, onlyKit: false }).some((r) => r.ladder.advanced)).toBe(true);
  });
});

describe('prerequisites (LOGIC 4.8)', () => {
  const pike = ladder('pike_hspu_ladder');
  it('met by a test result at or over the minimum', () => {
    const ctx = ctxOf([]);
    expect(prereqStatuses(pike, LADDERS, ctx, [])[0].met).toBe(false);
    expect(prereqStatuses(pike, LADDERS, ctx, [{ testId: 't_wall_handstand', date: '2026-12-01', sessionId: 's', value: 29 }])[0].met).toBe(false);
    expect(prereqStatuses(pike, LADDERS, ctx, [{ testId: 't_wall_handstand', date: '2026-12-01', sessionId: 's', value: 30 }])[0].met).toBe(true);
  });
  it('or by finishing the named step on any ladder', () => {
    const hs = ladder('handstand_ladder');
    const i = hs.steps.findIndex((s) => s.exerciseId === 'chest_to_wall_handstand');
    const st = hs.steps[i];
    const v = new Array(st.standard.sets).fill(st.standard.value);
    const ctx = ctxOf([caliSession('2026-12-01', 'skill', [hold('chest_to_wall_handstand', v)]), caliSession('2026-12-03', 'skill', [hold('chest_to_wall_handstand', v)])]);
    expect(prereqStatuses(pike, LADDERS, ctx, [])[0].met).toBe(true);
  });
});

describe('putting your exercise on a ladder (spec 6.5, 12.2)', () => {
  const mine = { id: 'my_pushup', measure: 'reps' as const, repMin: 6, repMax: 10, unilateral: false };
  const myHold = { id: 'my_hold', measure: 'time_s' as const, repMin: 10, repMax: 30, unilateral: false };
  const pu = ladder('push_up_ladder');
  const lib = new Map([...byId, ['my_pushup', { ...byId.get('push_up')!, id: 'my_pushup', name: 'My push-up', source: 'custom' as const }]]);

  it('goes in after the chosen step, with that step\'s range and standard', () => {
    const e = putOnLadder({}, pu, 'push_up', mine);
    const eff = effectiveLadder(pu, e);
    expect(eff.steps[3].exerciseId).toBe('my_pushup');
    expect(eff.steps[3].range).toEqual(pu.steps[2].range);
    expect(eff.steps[3].standard).toEqual(pu.steps[2].standard);
    expect(insertedAt(e, 'my_pushup')).toEqual({ ladderId: 'push_up_ladder', afterStep: 'push_up' });
  });
  it('before the first step, with the ladder id', () => {
    expect(effectiveLadder(pu, putOnLadder({}, pu, pu.id, mine)).steps[0].exerciseId).toBe('my_pushup');
  });
  it('a hold after a reps step uses your own range in seconds, 3 sets at the top of it', () => {
    const eff = effectiveLadder(pu, putOnLadder({}, pu, 'push_up', myHold));
    expect(eff.steps[3]).toMatchObject({ range: { min: 10, max: 30, unit: 's' }, standard: { sets: 3, value: 30, sessions: 2 } });
  });
  it('one place per exercise: moving it takes it off the old spot; another of yours at the same spot comes after it', () => {
    let e = putOnLadder({}, pu, 'push_up', mine);
    e = putOnLadder(e, pu, 'diamond_push_up', mine);
    expect(effectiveLadder(pu, e).steps.filter((s) => s.exerciseId === 'my_pushup')).toHaveLength(1);
    expect(insertedAt(e, 'my_pushup')!.afterStep).toBe('diamond_push_up');
    e = putOnLadder(e, pu, 'diamond_push_up', { ...mine, id: 'second' });
    expect(effectiveLadder(pu, e).steps.slice(4, 6).map((s) => s.exerciseId)).toEqual(['second', 'my_pushup']);
  });
  it('removing it puts the ladder back as it was, and steps after it keep their place', () => {
    let e = putOnLadder({}, pu, 'push_up', mine);
    e = putOnLadder(e, pu, 'my_pushup', { ...mine, id: 'after_mine' });
    const back = removeFromLadders(e, 'my_pushup');
    expect(effectiveLadder(pu, back).steps.map((s) => s.exerciseId)).toEqual([...pu.steps.slice(0, 3).map((s) => s.exerciseId), 'after_mine', ...pu.steps.slice(3).map((s) => s.exerciseId)]);
    expect(removeFromLadders(removeFromLadders(back, 'after_mine'), 'x')).toEqual({});
  });
  it('edits for a deleted exercise are dropped', () => {
    const e: LadderEdits = putOnLadder({}, pu, 'push_up', mine);
    expect(liveEdits(e, (id) => id !== 'my_pushup')).toEqual({});
    expect(liveEdits(e, () => true)).toEqual(e);
  });
  it('your step graduates like a seed step and moves you on', () => {
    const e = putOnLadder({}, pu, 'push_up', mine);
    const eff = effectiveLadder(pu, e);
    const ctx: LadderCtx = { ...ctxOf([push('2026-12-01', 'my_pushup', [15, 15, 15]), push('2026-12-03', 'my_pushup', [15, 15, 15])]), exercises: lib };
    const st = ladderStatus(eff, ctx);
    expect(st.workingIdx).toBe(3);
    expect(st.graduated[3]).toBe('2026-12-03');
    expect(st.readyToMoveUp).toBe(true);
  });
});

describe('the current step\'s last sessions (spec 12.2)', () => {
  it('the last 3, oldest first, values as logged', () => {
    const ctx = ctxOf([
      push('2026-12-01', 'push_up', [8, 8]),
      push('2026-12-03', 'push_up', [10, 9, 8]),
      push('2026-12-05', 'knee_push_up', [15]),
      push('2026-12-07', 'push_up', [12, 11, 10]),
      push('2026-12-09', 'push_up', [13, 12, 12]),
    ]);
    expect(recentStepSessions(ladder('push_up_ladder').steps[2], ctx)).toEqual([
      { date: '2026-12-03', values: ['10', '9', '8'] },
      { date: '2026-12-07', values: ['12', '11', '10'] },
      { date: '2026-12-09', values: ['13', '12', '12'] },
    ]);
    expect(recentStepSessions(ladder('push_up_ladder').steps[1], ctx)).toEqual([{ date: '2026-12-05', values: ['15'] }]);
  });
  it('holds in seconds', () => {
    const l = ladder('core_anti_extension_ladder');
    const step = l.steps.find((s) => s.range.unit === 's')!;
    const ctx = ctxOf([caliSession('2026-12-01', 'core', [hold(step.exerciseId, [20, 25])])]);
    expect(recentStepSessions(step, ctx)[0].values).toEqual(['20 s', '25 s']);
  });
});

describe('picker groups in ladder order (spec 6.1)', () => {
  it('push-ups follow the ladder, alts with their step, then the rest by difficulty', async () => {
    const { caliPickerGroups } = await import('@/domain/cali/picker');
    const { placeOf } = await import('@/domain/cali/ladderEdits');
    const rank = (e: Exercise) => {
      const p = placeOf(e.id, LADDERS);
      return p && p.ladder.family === e.cali?.family ? p.index : null;
    };
    const groups = caliPickerGroups({ exercises: LIBRARY, focus: 'push', scope: 'focus', kit: FULL, onlyKit: false, showAdvanced: true, advancedSkillIds: new Set(), query: '', stepRank: rank });
    const ids = groups.find((g) => g.id === 'push_horizontal')!.rows.map((r) => r.exercise.id);
    const ladderIds = ids.filter((id) => rank(byId.get(id)!) != null);
    const ranks = ladderIds.map((id) => rank(byId.get(id)!)!);
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    expect(ids.slice(0, ladderIds.length)).toEqual(ladderIds);
    expect(ids.indexOf('knee_push_up')).toBeLessThan(ids.indexOf('push_up'));
  });
});
