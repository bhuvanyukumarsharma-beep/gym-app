// C1b pure checks: hold timer, Too easy / Too hard, the calisthenics swap, summary numbers, History chips, set text.
import { describe, expect, it } from 'vitest';
import { CALI_SEED, LADDERS } from '@/data/caliSeed';
import { SEED } from '@/data/seed';
import { HOLD_TIMER_IDLE, holdTimerCues, holdTimerReducer, holdTimerView, type HoldTimerConfig, type HoldTimerEvent, type HoldTimerState } from '@/domain/cali/holdTimer';
import { isAvailable } from '@/domain/cali/kit';
import { stepRangeText, stepSwitch, stepSwitchMode, type StepDirection } from '@/domain/cali/stepSwitch';
import { suggestCaliSwaps } from '@/domain/cali/swap';
import { caliTotals, matchesHistoryKind, showHistoryChips } from '@/domain/cali/summary';
import { caliSetText, formatHold } from '@/domain/cali/format';
import type { Exercise, KitItemId } from '@/types';

const overlay = new Map(CALI_SEED.overlays.map((o) => [o.id, o]));
const LIBRARY: Exercise[] = [
  ...SEED.exercises.map((e) => (overlay.has(e.id) ? { ...e, discipline: overlay.get(e.id)!.discipline, cali: overlay.get(e.id)!.cali } : e)),
  ...CALI_SEED.exercises,
];
const byId = new Map(LIBRARY.map((e) => [e.id, e]));
const ex = (id: string) => byId.get(id)!;

// ---------- hold timer (logic 6.3, CA-8) ----------
const UP: HoldTimerConfig = { mode: 'up', countInS: 3, targetS: 20 };
const DOWN: HoldTimerConfig = { mode: 'down', countInS: 3, targetS: 20 };
const run = (cfg: HoldTimerConfig, steps: [HoldTimerEvent['type'], number][]): HoldTimerState =>
  steps.reduce<HoldTimerState>((s, [type, at]) => holdTimerReducer(s, { type } as HoldTimerEvent, at, cfg), HOLD_TIMER_IDLE);

describe('hold timer', () => {
  it('counts in 3 seconds, then counts up; Stop keeps the seconds held', () => {
    const counting = run(UP, [['start', 0]]);
    expect(counting.phase).toBe('countIn');
    expect(holdTimerView(counting, 0, UP)).toMatchObject({ phase: 'countIn', countInLeft: 3, shownS: 3 });
    expect(holdTimerView(counting, 1_200, UP).countInLeft).toBe(2);
    expect(holdTimerView(counting, 2_999, UP).countInLeft).toBe(1);
    expect(holdTimerView(counting, 3_000, UP)).toMatchObject({ phase: 'running', heldS: 0 });
    expect(holdTimerView(counting, 15_500, UP)).toMatchObject({ heldS: 12, shownS: 12, reachedTarget: false });
    expect(holdTimerView(counting, 23_000, UP)).toMatchObject({ heldS: 20, reachedTarget: true, progress: 1 });
    expect(run(UP, [['start', 0], ['tick', 5_000], ['stop', 26_400]])).toEqual({ phase: 'done', seconds: 23, auto: false });
  });

  it('counting up does not stop at the target', () => {
    expect(run(UP, [['start', 0], ['tick', 60_000]]).phase).toBe('running');
  });

  it('counting down shows the seconds left and stops by itself at the target', () => {
    const s = run(DOWN, [['start', 0]]);
    expect(holdTimerView(s, 8_000, DOWN)).toMatchObject({ heldS: 5, shownS: 15 });
    expect(run(DOWN, [['start', 0], ['tick', 23_000]])).toEqual({ phase: 'done', seconds: 20, auto: true });
    expect(run(DOWN, [['start', 0], ['stop', 13_000]])).toEqual({ phase: 'done', seconds: 10, auto: false });
  });

  it('no count-in starts at once; stopping during the count-in keeps nothing', () => {
    const cfg = { ...UP, countInS: 0 };
    expect(run(cfg, [['start', 1_000]])).toEqual({ phase: 'running', since: 1_000 });
    expect(run(UP, [['start', 0], ['stop', 2_000]])).toEqual(HOLD_TIMER_IDLE);
  });

  it('leaving the screen stops the timer and keeps the time', () => {
    expect(run(UP, [['start', 0], ['leave', 13_000]])).toEqual({ phase: 'done', seconds: 10, auto: false });
  });

  it('a new start after a hold begins again; reset clears it', () => {
    expect(run(UP, [['start', 0], ['stop', 10_000], ['start', 20_000]])).toEqual({ phase: 'countIn', since: 20_000 });
    expect(run(UP, [['start', 0], ['reset', 1_000]])).toEqual(HOLD_TIMER_IDLE);
  });

  it('beeps each count-in second, at the start, at the target, and at the automatic end', () => {
    const s = run(UP, [['start', 0]]);
    const v = (t: number, st = s, cfg = UP) => holdTimerView(st, t, cfg);
    expect(holdTimerCues(holdTimerView(HOLD_TIMER_IDLE, 0, UP), v(0))).toEqual(['count']);
    expect(holdTimerCues(v(500), v(1_100))).toEqual(['count']);
    expect(holdTimerCues(v(1_100), v(1_500))).toEqual([]);
    expect(holdTimerCues(v(2_900), v(3_100))).toEqual(['go']);
    expect(holdTimerCues(v(22_900), v(23_100))).toEqual(['target']);
    const d = run(DOWN, [['start', 0]]);
    const before = holdTimerView(d, 22_900, DOWN);
    const after = holdTimerView(holdTimerReducer(d, { type: 'tick' }, 23_100, DOWN), 23_100, DOWN);
    expect(holdTimerCues(before, after)).toEqual(['end']);
  });
});

// ---------- Too easy / Too hard (logic 4.7, CA-9) ----------
const KIT_ALL: KitItemId[] = ['wall', 'raised_surface', 'pullup_bar', 'dip_bars', 'low_bar', 'rings', 'parallettes', 'bands', 'added_weight', 'ab_wheel', 'foot_anchor', 'slider', 'vertical_pole'];
const sw = (id: string, direction: StepDirection, items: KitItemId[] = KIT_ALL, inSession: string[] = []) =>
  stepSwitch({ current: ex(id), direction, ladders: LADDERS, byId, available: (e) => isAvailable(e, { items }), inSessionIds: new Set(inSession) });

describe('Too easy / Too hard', () => {
  it('CA-9: Too hard on diamond push-ups offers push-ups; Too easy offers pseudo planche push-ups', () => {
    const easier = sw('diamond_push_up', 'easier');
    expect(easier.kind === 'found' && easier.exercise.id).toBe('push_up');
    const harder = sw('diamond_push_up', 'harder');
    expect(harder.kind === 'found' && harder.exercise.id).toBe('pseudo_planche_push_up');
    expect(stepSwitchMode(0)).toBe('replace');
    expect(stepSwitchMode(2)).toBe('insert');
  });

  it('skips steps you lack the kit for, and steps already in the workout', () => {
    const r = sw('negative_pull_up', 'easier', ['wall']); // no bar: every easier pull-up step needs one
    expect(r).toEqual({ kind: 'none', message: 'No easier step with your equipment. Try fewer reps or a shorter hold.' });
    const skip = sw('push_up', 'harder', KIT_ALL, ['diamond_push_up']);
    expect(skip.kind === 'found' && skip.exercise.id).toBe('pseudo_planche_push_up');
  });

  it('an alternative counts as its step', () => {
    const r = sw('chin_up', 'easier');
    expect(r.kind === 'found' && r.exercise.id).toBe('negative_pull_up');
  });

  it('explains the ends of a ladder and exercises on no ladder', () => {
    expect(sw('wall_push_up', 'easier')).toEqual({ kind: 'none', message: 'Wall Push-Up is the easiest step of the push-up ladder.' });
    const top = sw('one_arm_pull_up', 'harder');
    expect(top.kind === 'none' && top.message).toBe('One-Arm Pull-Up is the hardest step of the pull-up ladder. Add a rep or a few seconds instead.');
    expect(sw('pull_up', 'harder', ['wall'])).toEqual({ kind: 'none', message: 'No harder step with your equipment. Add weight instead?' });
    const gym = stepSwitch({ current: ex('barbell_bench_press'), direction: 'harder', ladders: LADDERS, byId, available: () => true, inSessionIds: new Set() });
    expect(gym.kind).toBe('none');
  });

  it('range text', () => {
    expect(stepRangeText({ range: { min: 3, max: 5, unit: 'reps' } })).toBe('3–5 reps');
    expect(stepRangeText({ range: { min: 20, max: 20, unit: 's' } })).toBe('20 s');
  });
});

// ---------- calisthenics swap (logic 3.6, CA-10) ----------
const swaps = (id: string, items: KitItemId[], extra: Partial<Parameters<typeof suggestCaliSwaps>[2]> = {}) =>
  suggestCaliSwaps(ex(id), LIBRARY, { kit: { items }, ladders: LADDERS, inSessionIds: new Set([id]), ...extra }).map((o) => o.exercise.id);

describe('calisthenics swap', () => {
  it('CA-10: pull-ups with a bar and rings → the step alternatives first, same family, within ±1, never a gym machine', () => {
    const out = swaps('pull_up', ['pullup_bar', 'rings']);
    expect(out).toHaveLength(3);
    expect(out.slice(0, 2)).toEqual(['chin_up', 'neutral_grip_pull_up']);
    for (const id of out) {
      expect(ex(id).cali?.family).toBe('pull_vertical');
      expect(Math.abs(ex(id).cali!.difficulty - 4)).toBeLessThanOrEqual(1);
    }
  });

  it('kit, pain and today\'s workout filter it; ±2 when ±1 gives fewer than 3', () => {
    expect(swaps('pull_up', ['pullup_bar'])).not.toContain('band_assisted_pull_up'); // needs bands too
    expect(swaps('pull_up', ['pullup_bar', 'bands'], { inSessionIds: new Set(['pull_up', 'chin_up']) })).not.toContain('chin_up');
    const sore = swaps('pull_up', ['pullup_bar', 'rings'], { avoidJoints: ['shoulder'] });
    for (const id of sore) expect(ex(id).jointStress).not.toContain('shoulder');
    expect(sore).toContain('chin_up');
    const wide = suggestCaliSwaps(ex('pull_up'), LIBRARY, { kit: { items: ['pullup_bar', 'rings'] }, ladders: LADDERS, inSessionIds: new Set(['pull_up', 'chin_up', 'neutral_grip_pull_up', 'negative_pull_up']) });
    expect(wide.length).toBeGreaterThan(0);
    expect(wide.some((o) => o.difficultyGap === 2)).toBe(true);
  });

  it('what you have logged most breaks ties', () => {
    const base = swaps('pull_up', ['pullup_bar', 'rings'], { inSessionIds: new Set(['pull_up', 'chin_up', 'neutral_grip_pull_up']) });
    const counts = new Map([[base[1], 9]]);
    const ranked = swaps('pull_up', ['pullup_bar', 'rings'], { inSessionIds: new Set(['pull_up', 'chin_up', 'neutral_grip_pull_up']), logCounts: counts });
    expect(ranked[0]).toBe(base[1]);
  });

  it('a gym-only exercise gets no calisthenics swaps', () => {
    expect(suggestCaliSwaps(ex('barbell_bench_press'), LIBRARY, { kit: { items: KIT_ALL }, ladders: LADDERS, inSessionIds: new Set() })).toEqual([]);
  });
});

// ---------- summary and History ----------
describe('summary and History', () => {
  it('totals hold time and shows volume only when weight was added', () => {
    const m = new Map([['hold', { measure: 'time_s' as const }], ['dip', { measure: 'reps' as const }]]);
    const set = (p: object) => ({ type: 'working' as const, reps: null, seconds: undefined, weightKg: null, side: undefined, ...p });
    expect(caliTotals([{ exerciseId: 'hold', sets: [set({ seconds: 20 }), set({ seconds: 25 }), set({ seconds: 10, type: 'warmup' })] }], m)).toEqual({ holdSeconds: 45, addedVolumeKg: null });
    expect(caliTotals([{ exerciseId: 'dip', sets: [set({ reps: 5, weightKg: 10 }), set({ reps: 8 })] }], m)).toEqual({ holdSeconds: 0, addedVolumeKg: 50 });
  });

  it('History chips only with both kinds; the filter', () => {
    expect(showHistoryChips(['push', 'pull'])).toBe(false);
    expect(showHistoryChips(['cali'])).toBe(false);
    expect(showHistoryChips(['cali', 'legs'])).toBe(true);
    expect(matchesHistoryKind('cali', 'cali')).toBe(true);
    expect(matchesHistoryKind('other', 'gym')).toBe(true);
    expect(matchesHistoryKind('cali', 'gym')).toBe(false);
    expect(matchesHistoryKind('push', 'all')).toBe(true);
  });

  it('set text (logic 6.2)', () => {
    expect(caliSetText({ reps: 8, seconds: undefined, weightKg: null }, { measure: 'reps' })).toBe('8');
    expect(caliSetText({ reps: 5, seconds: undefined, weightKg: 10 }, { measure: 'reps' })).toBe('+10 kg × 5');
    expect(caliSetText({ reps: null, seconds: 75, weightKg: null }, { measure: 'time_s' })).toBe('1 min 15 s');
    expect(formatHold(45)).toBe('45 s');
    expect(formatHold(120)).toBe('2 min');
  });
});
