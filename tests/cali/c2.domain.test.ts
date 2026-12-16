// C2 pure checks: ladders (LOGIC 4), prescriptions (LOGIC 5), records (LOGIC 8) and ladder edits. Worked examples from
// LOGIC 14.1–14.5 carry their number in the test name (CA-11).
import { beforeEach, describe, expect, it } from 'vitest';
import { CALI_SEED, LADDER_BY_ID, LADDERS } from '@/data/caliSeed';
import { SEED } from '@/data/seed';
import { effectiveLadder, effectiveLadders, placeOf } from '@/domain/cali/ladderEdits';
import { graduated, ladderStatus, ladderStatuses, sessionScore, workingStep, type LadderCtx } from '@/domain/cali/ladders';
import { cardTargetLine, doubleProgression, nextLine, prescribe, targetLine, targetSentence, toSnapshot, type PrescribeInput } from '@/domain/cali/prescribe';
import { fromSnapshot } from '@/domain/cali/sessionRx';
import { caliBadges, caliStat } from '@/domain/cali/records';
import { exercisePhrase } from '@/domain/cali/format';
import { DEFAULT_GYM, normaliseGym, roundToAchievable } from '@/domain/loads';
import type { Exercise, IsoDate, KitState, LadderEdits, PainMark, PrescriptionSnapshot, StepOverrides } from '@/types';
import { caliSession, gtg, hold, history, kit, reps, resetIds, test, type FixtureSession } from '../fixtures/cali/builders';

const overlay = new Map(CALI_SEED.overlays.map((o) => [o.id, o]));
const LIBRARY: Exercise[] = [
  ...SEED.exercises.map((e) => (overlay.has(e.id) ? { ...e, discipline: overlay.get(e.id)!.discipline, cali: overlay.get(e.id)!.cali } : e)),
  ...CALI_SEED.exercises,
];
const byId = new Map(LIBRARY.map((e) => [e.id, e]));
const ex = (id: string) => byId.get(id)!;
const ladder = (id: string) => LADDER_BY_ID.get(id)!;

const TODAY: IsoDate = '2026-12-20';
const FULL: KitState = { ...kit('pullup_bar', 'rings', 'dip_bars', 'parallettes', 'raised_surface', 'low_bar', 'added_weight', 'bands', 'wall'), bands: [{ id: 'red', label: 'Red band' }, { id: 'green', label: 'Green band' }] };

function ctxOf(sessions: FixtureSession[], opts: { kit?: KitState; today?: IsoDate; stepOverrides?: StepOverrides } = {}): LadderCtx {
  return {
    history: opts.stepOverrides ? history({ stepOverrides: opts.stepOverrides }, ...sessions) : history(...sessions),
    kit: opts.kit ?? FULL,
    exercises: byId,
    today: opts.today ?? TODAY,
  };
}
function rx(id: string, sessions: FixtureSession[], more: Partial<PrescribeInput> & { kit?: KitState; today?: IsoDate; stepOverrides?: StepOverrides } = {}) {
  const { kit: k, today, stepOverrides, ...rest } = more;
  return prescribe({
    exercise: ex(id), ladders: LADDERS, ctx: ctxOf(sessions, { kit: k, today, stepOverrides }),
    level: 'beginner', rangeBias: 'mid', deload: false, pain: [], gym: DEFAULT_GYM, bodyweightKg: 75, ...rest,
  });
}

beforeEach(() => resetIds());

// ---------- worked examples (LOGIC 14) ----------
describe('worked examples (CA-11)', () => {
  it('14.1 graduates push-ups after 3 × 15 clean in 2 of the last 3 sessions, then moves up to diamond push-ups at 5, 5, 5', () => {
    const s = [
      caliSession('2026-12-01', 'push', [reps('push_up', [15, 15, 14])]),
      caliSession('2026-12-03', 'push', [reps('push_up', [15, 15, 15])]),
      caliSession('2026-12-05', 'push', [reps('push_up', [15, 15, 15])]),
    ];
    const ctx = ctxOf(s);
    const pushUps = ladder('push_up_ladder');
    expect(sessionScore(pushUps.steps[2], s[0].entries[0].sets as never)).toBe(14);
    expect(graduated(pushUps, 2, ctx)).toMatchObject({ done: true, on: '2026-12-05' });
    expect(graduated(ladder('push_up_ladder'), 2, ctxOf(s.slice(0, 2)))).toMatchObject({ done: false });

    const p = rx('push_up', s)!;
    expect(p).toMatchObject({ ruleId: 'C1', exerciseId: 'diamond_push_up', sets: 3, targets: [5, 5, 5], range: { min: 5, max: 12 } });
    expect(p.why[0]).toBe('You hit 3 × 15 clean in your last 2 sessions. Next: close-grip (diamond) push-ups.');
    expect(ladderStatus(pushUps, ctx)).toMatchObject({ workingIdx: 2, readyToMoveUp: true, progress: 1 });
  });

  it('14.2 mixes diamond push-ups with push-ups, then double progression gives 6, 5, 5', () => {
    const grad = [
      caliSession('2026-12-01', 'push', [reps('push_up', [15, 15, 14])]),
      caliSession('2026-12-03', 'push', [reps('push_up', [15, 15, 15])]),
      caliSession('2026-12-05', 'push', [reps('push_up', [15, 15, 15])]),
    ];
    expect(rx('diamond_push_up', grad)).toMatchObject({ ruleId: 'CALIBRATE', targets: [5, 5, 5] });
    const s4 = caliSession('2026-12-08', 'push', [reps('diamond_push_up', [4, 3, 3])]);
    const p5 = rx('diamond_push_up', [...grad, s4])!;
    expect(p5).toMatchObject({ ruleId: 'TRANSITION', exerciseId: 'diamond_push_up', sets: 2, targets: [5, 5], mixed: { exerciseId: 'push_up', sets: 1, targets: [15] } });
    expect(targetSentence(p5, { name: (id) => exercisePhrase(ex(id)) })).toBe('Today: 2 sets of close-grip (diamond) push-ups, then 1 set of push-ups. Aim for 5, 5.');

    const s5 = caliSession('2026-12-10', 'push', [reps('diamond_push_up', [5, 5]), reps('push_up', [15])]);
    expect(rx('diamond_push_up', [...grad, s4, s5])).toMatchObject({ ruleId: 'C2', targets: [6, 5, 5] });
  });

  it('14.3 adds the 2 s minimum to each tuck L-sit hold: 16, 14, 13', () => {
    const p = rx('tuck_l_sit', [caliSession('2026-12-15', 'skill', [hold('tuck_l_sit', [14, 12, 11])])])!;
    expect(p).toMatchObject({ ruleId: 'C2', unit: 's', targets: [16, 14, 13] });
  });

  it('14.4 steps down from pull-ups to negative pull-ups at range max − 2 = 4', () => {
    const s = [caliSession('2026-12-10', 'pull', [reps('pull_up', [2, 2, 1])]), caliSession('2026-12-13', 'pull', [reps('pull_up', [3, 2, 1])])];
    const p = rx('pull_up', s)!;
    expect(p).toMatchObject({ ruleId: 'C4', exerciseId: 'negative_pull_up', targets: [4, 4, 4] });
    expect(p.why[0]).toContain('scored 1 and 1');
    expect(ladderStatus(ladder('pull_up_ladder'), ctxOf(s)).belowRange).toBe(true);
  });

  it('14.5 an archer push-up session with right 8, 8, 7 scores 7 and does not qualify (CA-12)', () => {
    const step = ladder('push_up_ladder').steps.find((x) => x.exerciseId === 'archer_push_up')!;
    const sets = reps('archer_push_up', { l: [8, 8, 8], r: [8, 8, 7] }).sets;
    expect(sessionScore(step, sets as never)).toBe(7);
    const both = reps('archer_push_up', { l: [8, 8, 8], r: [8, 8, 8] });
    const ctx = ctxOf([caliSession('2026-12-10', 'push', [both]), caliSession('2026-12-12', 'push', [reps('archer_push_up', { l: [8, 8, 8], r: [8, 8, 7] })])]);
    expect(graduated(ladder('push_up_ladder'), 5, ctx).done).toBe(false);
    const ctx2 = ctxOf([caliSession('2026-12-10', 'push', [both]), caliSession('2026-12-12', 'push', [reps('archer_push_up', { l: [8, 8, 8], r: [8, 8, 8] })])]);
    expect(graduated(ladder('push_up_ladder'), 5, ctx2)).toMatchObject({ done: true, on: '2026-12-12' });
  });
});

// ---------- graduation (LOGIC 4.2) ----------
describe('graduation', () => {
  const pu = ladder('push_up_ladder');
  const q = (d: IsoDate) => caliSession(d, 'push', [reps('push_up', [15, 15, 15])]);
  const bad = (d: IsoDate) => caliSession(d, 'push', [reps('push_up', [10, 9, 8])]);

  it('a bad session between two good ones still graduates, on the second good one', () => {
    expect(graduated(pu, 2, ctxOf([q('2026-12-01'), bad('2026-12-03'), q('2026-12-05')]))).toMatchObject({ done: true, on: '2026-12-05' });
  });
  it('two good sessions three apart do not graduate', () => {
    expect(graduated(pu, 2, ctxOf([q('2026-12-01'), bad('2026-12-03'), bad('2026-12-05'), q('2026-12-07')])).done).toBe(false);
  });
  it('is permanent once reached, even after a drop', () => {
    expect(graduated(pu, 2, ctxOf([q('2026-12-01'), q('2026-12-03'), bad('2026-12-05'), bad('2026-12-07'), bad('2026-12-09')]))).toMatchObject({ done: true, on: '2026-12-03' });
  });
  it('sets marked "Form broke down" do not count', () => {
    const broke = (d: IsoDate) => caliSession(d, 'push', [reps('push_up', [15, 15, 15], { formBroke: [false, false, true] })]);
    expect(graduated(pu, 2, ctxOf([broke('2026-12-01'), broke('2026-12-03')])).done).toBe(false);
  });
  it('GTG sets and level-test sets never count', () => {
    const g = [1, 2, 3, 4, 5, 6].map((i) => gtg('push_up', `2026-12-0${i}T09:00`, 15));
    expect(graduated(pu, 2, ctxOf(g)).done).toBe(false);
    const t = [caliSession('2026-12-01', 'test', [test('t_push_up', 40)]), caliSession('2026-12-03', 'test', [test('t_push_up', 40)])];
    expect(graduated(pu, 2, ctxOf(t)).done).toBe(false);
  });
  it('alts count as their step (chin-ups for pull-ups)', () => {
    const p = ladder('pull_up_ladder');
    const idx = p.steps.findIndex((s) => s.exerciseId === 'pull_up');
    const s = [caliSession('2026-12-01', 'pull', [reps('chin_up', [10, 10, 10])]), caliSession('2026-12-03', 'pull', [reps('pull_up', [10, 10, 10])])];
    expect(graduated(p, idx, ctxOf(s)).done).toBe(true);
  });
  it('band-assisted pull-ups never graduate the pull-up step (CA-13), and only the lightest band finishes the negative step', () => {
    const p = ladder('pull_up_ladder');
    const neg = p.steps.findIndex((s) => s.exerciseId === 'negative_pull_up');
    const pullUp = p.steps.findIndex((s) => s.exerciseId === 'pull_up');
    const banded = (d: IsoDate, band: string) => caliSession(d, 'pull', [reps('band_assisted_pull_up', [10, 10, 10], { band })]);
    const red = ctxOf([banded('2026-12-01', 'red'), banded('2026-12-03', 'red')]);
    expect(graduated(p, pullUp, red).done).toBe(false);
    expect(graduated(p, neg, red).done).toBe(false); // red is the stronger band
    const green = ctxOf([banded('2026-12-01', 'green'), banded('2026-12-03', 'green')]);
    expect(graduated(p, neg, green).done).toBe(true);
    expect(graduated(p, pullUp, green).done).toBe(false);
  });
  it('band mode: meeting the standard with the red band moves you to the green band; below range twice goes back', () => {
    const banded = (d: IsoDate, band: string, v: number[]) => caliSession(d, 'pull', [reps('band_assisted_pull_up', v, { band })]);
    const up = rx('band_assisted_pull_up', [banded('2026-12-01', 'red', [6, 6, 6]), banded('2026-12-03', 'red', [6, 6, 6])])!;
    expect(up).toMatchObject({ ruleId: 'BAND', band: 'green', targets: [3, 3, 3] });
    const down = rx('band_assisted_pull_up', [banded('2026-12-01', 'green', [2, 2, 1]), banded('2026-12-03', 'green', [2, 1, 1])])!;
    expect(down).toMatchObject({ ruleId: 'BAND', band: 'red' });
  });
  it('added weight counts towards the standard', () => {
    expect(graduated(pu, 2, ctxOf([caliSession('2026-12-01', 'push', [reps('push_up', [15, 15, 15], { addedKg: 5 })]), q('2026-12-03')])).done).toBe(true);
  });
});

// ---------- working step (LOGIC 4.1) ----------
describe('working step', () => {
  const pu = ladder('push_up_ladder');
  it('is the hardest step with 2 working sets in the last 28 days', () => {
    const s = [caliSession('2026-12-10', 'push', [reps('push_up', [10, 10]), reps('incline_push_up', [12, 12, 12])])];
    expect(workingStep(pu, ctxOf(s))).toEqual({ idx: 2, source: 'recent' });
    expect(workingStep(pu, ctxOf([caliSession('2026-12-10', 'push', [reps('push_up', [10])])]))).toEqual({ idx: 0, source: 'none' });
  });
  it('falls back to the hardest step ever after 28 days, and to "Not started" with nothing logged', () => {
    const s = [caliSession('2026-10-01', 'push', [reps('diamond_push_up', [6, 6])]), caliSession('2026-12-10', 'push', [reps('push_up', [5, 5])])];
    expect(workingStep(pu, ctxOf(s))).toEqual({ idx: 2, source: 'recent' });
    expect(workingStep(pu, ctxOf([s[0]]))).toEqual({ idx: 3, source: 'ever' });
    expect(ladderStatus(pu, ctxOf([]))).toMatchObject({ workingIdx: 0, started: false, progress: 0, source: 'none' });
  });
  it('an override newer than your last log wins; an older one loses (CA-15)', () => {
    const s = [caliSession('2026-12-10', 'push', [reps('push_up', [10, 10, 10])])];
    const newer = { push_up_ladder: { exerciseId: 'archer_push_up', setAt: '2026-12-11T08:00:00+05:30' } };
    const older = { push_up_ladder: { exerciseId: 'archer_push_up', setAt: '2026-12-09T08:00:00+05:30' } };
    expect(workingStep(pu, ctxOf(s, { stepOverrides: newer }))).toEqual({ idx: 5, source: 'override' });
    expect(workingStep(pu, ctxOf(s, { stepOverrides: older }))).toEqual({ idx: 2, source: 'recent' });
    // The next prescription starts at the bottom of the chosen step's range.
    expect(rx('archer_push_up', s, { stepOverrides: newer })).toMatchObject({ ruleId: 'CALIBRATE', targets: [3, 3, 3] });
  });
  it('a level test does not set the working step from its sets (placement arrives in C3)', () => {
    expect(workingStep(pu, ctxOf([caliSession('2026-12-10', 'test', [test('t_push_up', 20)])]))).toEqual({ idx: 0, source: 'none' });
    const ctx = { ...ctxOf([]), placement: () => 2 };
    expect(workingStep(pu, ctx)).toEqual({ idx: 2, source: 'placement' });
  });
  it('progress and level score: best of the last 3 between the range bottom and the standard', () => {
    const s = [caliSession('2026-12-10', 'push', [reps('push_up', [10, 10, 10])])];
    const st = ladderStatus(pu, ctxOf(s));
    expect(st.progress).toBeCloseTo(0.5);
    expect(st.levelScore).toBeCloseTo(2.5);
  });
  it('locked steps say what they need', () => {
    const st = ladderStatus(ladder('pull_up_ladder'), ctxOf([], { kit: kit() }));
    expect(st.available.every((a) => !a)).toBe(true);
    expect(st.lockedReasons[0]).toMatch(/^Needs /);
  });
  it('stalled: no score increase over the last 4 sessions spanning 14 days or more', () => {
    const d = ['2026-12-01', '2026-12-06', '2026-12-11', '2026-12-16'];
    const flat = d.map((x) => caliSession(x, 'push', [reps('push_up', [10, 10, 10])]));
    expect(ladderStatus(pu, ctxOf(flat)).stalled).toBe(true);
    const up = d.map((x, i) => caliSession(x, 'push', [reps('push_up', [10 + i, 10 + i, 10 + i])]));
    expect(ladderStatus(pu, ctxOf(up)).stalled).toBe(false);
  });
});

// ---------- prescribe (LOGIC 5) ----------
describe('prescribe: one test per decision row', () => {
  const one = (v: number[], d: IsoDate = '2026-12-15') => caliSession(d, 'push', [reps('push_up', v)]);
  const pain = (loc: string, kind: 'joint' | 'muscle', severity: 1 | 2 | 3, at = '2026-12-18T10:00:00+05:30'): PainMark => ({
    id: 'p', sessionId: 's', entryId: null, kind, locationId: loc as never, side: 'both', severity, createdAt: at,
  });

  it('R0: a recent wrist pain keeps last numbers and adds the safety line; a mild or old one does not', () => {
    const p = rx('push_up', [one([10, 9, 8])], { pain: [pain('wrist', 'joint', 2)] })!;
    expect(p).toMatchObject({ ruleId: 'C5', targets: [10, 9, 8] });
    expect(p.caution).toMatch(/physio or doctor\.$/);
    expect(rx('push_up', [one([10, 9, 8])], { pain: [pain('wrist', 'joint', 1)] })!.ruleId).toBe('C2');
    expect(rx('push_up', [one([10, 9, 8])], { pain: [pain('wrist', 'joint', 3, '2026-11-20T10:00:00+05:30')] })!.ruleId).toBe('C2');
    expect(rx('push_up', [one([10, 9, 8])], { pain: [pain('chest_lower', 'muscle', 2)] })!.ruleId).toBe('C5');
  });
  it('R1: deload week, sets × 0.6 at the bottom of the range', () => {
    const p = rx('push_up', [one([10, 9, 8])], { deload: true })!;
    expect(p).toMatchObject({ ruleId: 'DELOAD', sets: 2, targets: [5, 5] });
    expect(targetSentence(p, { name: String })).toBe('Deload week: 2 sets, stop well before your limit.');
  });
  it('R2: first time on a step starts at the bottom (the middle with a muscle goal)', () => {
    expect(rx('push_up', [])).toMatchObject({ ruleId: 'CALIBRATE', targets: [5, 5, 5] });
    expect(rx('push_up', [], { rangeBias: 'high' })).toMatchObject({ targets: [10, 10, 10] });
  });
  it('R3 and R5 are covered by 14.2 and 14.4; R5 does not fire inside a transition', () => {
    const grad = [one([15, 15, 15], '2026-12-01'), one([15, 15, 15], '2026-12-03')];
    const s = [...grad, caliSession('2026-12-05', 'push', [reps('diamond_push_up', [5, 4, 3])]), caliSession('2026-12-07', 'push', [reps('diamond_push_up', [5, 4, 3])])];
    expect(rx('diamond_push_up', s)!.ruleId).toBe('TRANSITION');
  });
  it('R4b afterTop: more_reps extends past the top by one rep a session, up to × 1.5', () => {
    const top = ladder('push_up_ladder').steps.at(-1)!;
    const s = [caliSession('2026-12-10', 'push', [reps(top.exerciseId, { l: [6, 6, 6], r: [6, 6, 6] })]), caliSession('2026-12-12', 'push', [reps(top.exerciseId, { l: [6, 6, 6], r: [6, 6, 6] })])];
    expect(rx(top.exerciseId, s)).toMatchObject({ ruleId: 'AFTER_TOP', targets: [7, 7, 7], range: { max: 9 } });
  });
  it('R4b afterTop: more_time adds 5 s up to × 2; add_load starts at 5% body weight with added weight in the kit', () => {
    const l = ladder('l_sit_ladder');
    const top = l.steps.at(-1)!;
    const s = [caliSession('2026-12-10', 'skill', [hold(top.exerciseId, [10, 10, 10])]), caliSession('2026-12-12', 'skill', [hold(top.exerciseId, [12, 10, 10])])];
    expect(rx(top.exerciseId, s)).toMatchObject({ ruleId: 'AFTER_TOP', targets: [17, 15, 15], range: { max: 30 } });

    const dip = ladder('dip_ladder').steps.at(-1)!;
    const v = dip.standard.value;
    const ds = [caliSession('2026-12-10', 'push', [reps(dip.exerciseId, [v, v, v])]), caliSession('2026-12-12', 'push', [reps(dip.exerciseId, [v, v, v])])];
    if (ex(dip.exerciseId).cali?.addLoadOk) {
      const p = rx(dip.exerciseId, ds, { bodyweightKg: 75 })!;
      expect(p).toMatchObject({ ruleId: 'LOAD', addedKg: 2.5 });
      const noKit = rx(dip.exerciseId, ds, { kit: { ...FULL, items: FULL.items.filter((i) => i !== 'added_weight') } })!;
      expect(noKit.ruleId).toBe('AFTER_TOP');
    }
  });
  it('R6: form broke on half the sets twice: same clean numbers, slower', () => {
    const b = (d: IsoDate) => caliSession(d, 'push', [reps('push_up', [10, 9, 8, 8], { formBroke: [false, false, true, true] })]);
    expect(rx('push_up', [b('2026-12-10'), b('2026-12-12')])).toMatchObject({ ruleId: 'FORM', targets: [10, 9, 9], tempo: 'slow down: 3 s down' });
  });
  it('R7: one more rep on the first lowest set, capped at the top; missing sets take the lowest value', () => {
    expect(rx('push_up', [one([10, 9, 9])])).toMatchObject({ ruleId: 'C2', targets: [10, 10, 9] });
    expect(rx('push_up', [one([15, 15])])).toMatchObject({ targets: [15, 15, 15] });
    expect(rx('push_up', [one([12, 11])])).toMatchObject({ targets: [12, 12, 11] });
  });
  it('range bias low caps targets at 60% of the way up the range', () => {
    // push_up 5–15: cap = 5 + ceil(10 × 0.6) = 11
    expect(doubleProgression(ladder('push_up_ladder').steps[2], [12, 12, 11], 3, 'low')).toEqual([11, 11, 11]);
    expect(doubleProgression(ladder('push_up_ladder').steps[2], [12, 12, 11], 3, 'mid')).toEqual([12, 12, 12]);
  });
  it('free-workout defaults: 3 sets, rest by role', () => {
    expect(rx('push_up', [])).toMatchObject({ sets: 3, restS: 120 });
    expect(rx('tuck_l_sit', [])).toMatchObject({ restS: 120 });
    expect(rx('push_up', [], { slot: { sets: 4, restS: 90 } })).toMatchObject({ sets: 4, restS: 90 });
  });
  it('an exercise on no ladder has no prescription', () => {
    const gymOnly = LIBRARY.find((e) => !e.cali)!;
    expect(prescribe({ exercise: gymOnly, ladders: LADDERS, ctx: ctxOf([]), level: 'beginner', rangeBias: 'mid', deload: false, pain: [], gym: DEFAULT_GYM, bodyweightKg: 75 })).toBeNull();
  });
  it('added load hands over to the gym target logic; every added load is one you can make', () => {
    const w = (d: IsoDate, kg: number, v: number[]) => caliSession(d, 'pull', [reps('pull_up', v, { addedKg: kg })]);
    const p = rx('pull_up', [w('2026-12-08', 5, [8, 7, 6]), w('2026-12-12', 5, [8, 8, 7])])!;
    expect(p.ruleId).toBe('LOAD');
    expect(p.addedKg).toBe(5);
    const gyms = [DEFAULT_GYM, normaliseGym({ smallestPlateKg: 0.5 }), normaliseGym({ smallestPlateKg: 2.5 })];
    for (const gym of gyms) {
      for (const kg of [1, 2, 2.5, 4, 5, 7.5, 10, 12.5, 20].filter((k) => roundToAchievable(k, ex('pull_up'), gym, 'nearest') === k)) {
        for (const top of [[10, 10, 10], [3, 3, 2], [7, 6, 6]]) {
          const q = rx('pull_up', [w('2026-12-08', kg, top), w('2026-12-12', kg, top)], { gym })!;
          if (q.ruleId !== 'LOAD' || q.addedKg == null) continue;
          expect(roundToAchievable(q.addedKg, ex('pull_up'), gym, 'nearest')).toBeCloseTo(q.addedKg);
        }
      }
    }
  });
  it('text: target sentence, card line, next line and snapshot', () => {
    const p = rx('push_up', [one([10, 9, 8])])!;
    expect(targetSentence(p, { name: String })).toBe('Target: 3 × 5–15. Last time 10, 9, 8. Aim for 10, 9, 9.');
    expect(targetLine(p)).toBe('Target 3 × 5–15 · aim 10, 9, 9');
    expect(nextLine(p, null)).toBe('Next: 3 × 5–15, aim 10, 9, 9');
    expect(toSnapshot(p)).toEqual({ ruleId: 'C2', exerciseId: 'push_up', sets: 3, unit: 'reps', range: { min: 5, max: 15 }, targets: [10, 9, 9], restS: 120, why: p.why });
  });
});

// ---------- records (LOGIC 8) ----------
describe('records', () => {
  const s = (v: number[], o: { kg?: number; band?: string; broke?: boolean } = {}) =>
    v.map((r) => ({ type: 'working' as const, reps: r, weightKg: o.kg ?? null, ...(o.band ? { band: o.band } : {}), ...(o.broke ? { formBroke: true } : {}) }));
  const R = { measure: 'reps' as const };
  it('the first entry gets no flags', () => {
    expect(caliStat(s([20]), R, 5, []).flags).toEqual([]);
  });
  it('most reps compares like with like: same added weight and band', () => {
    const a = caliStat(s([10]), R, 5, []);
    const b = caliStat(s([12], { kg: 5 }), R, 5, [a]);
    expect(b.flags).toEqual([]); // nothing earlier at +5 kg
    const c = caliStat(s([11]), R, 5, [a, b]);
    expect(c.flags).toEqual(['reps']);
    expect(caliBadges(c, null)).toEqual(['Most reps: 11']);
    expect(caliStat(s([30], { broke: true }), R, 5, [a]).flags).toEqual([]); // form broke: not clean
  });
  it('longest hold and heaviest added weight', () => {
    const H = { measure: 'time_s' as const };
    const h1 = caliStat([{ type: 'working', reps: null, seconds: 20, weightKg: null }], H, 10, []);
    const h2 = caliStat([{ type: 'working', reps: null, seconds: 25, weightKg: null }], H, 10, [h1]);
    expect(caliBadges(h2, null)).toEqual(['Longest hold: 25 s']);
    const a = caliStat(s([6], { kg: 5 }), R, 5, []);
    const b = caliStat(s([5, 3], { kg: 10 }), R, 5, [a]);
    expect(b.addedTop).toEqual({ kg: 10, reps: 5 });
    expect(caliBadges(b, null)).toContain('Heaviest: +10 kg × 5');
    expect(caliStat(s([3], { kg: 15 }), R, 5, [a, b]).flags).not.toContain('added'); // under the range bottom
  });
  it('new step badge names the step', () => {
    expect(caliBadges({ repsBest: {}, holdBestS: null, addedTop: null, flags: [], newStep: { ladderId: 'pull_up_ladder', stepExerciseId: 'negative_pull_up' } }, 'pull-ups')).toEqual(['New step: pull-ups']);
  });
});

// ---------- ladder edits ----------
describe('ladder edits', () => {
  const edits: LadderEdits = {
    push_up_ladder: {
      insert: [{ exerciseId: 'my_push', afterStep: 'push_up', range: { min: 5, max: 10, unit: 'reps' }, standard: { sets: 3, value: 10, sessions: 2 } }],
      hide: ['wall_push_up'],
    },
  };
  const mine: Exercise = { ...ex('push_up'), id: 'my_push', name: 'My Push-Up', source: 'custom', discipline: 'cali' };
  it('an inserted step appears in order and a hidden step is skipped', () => {
    const l = effectiveLadder(ladder('push_up_ladder'), edits);
    expect(l.steps.map((s) => s.exerciseId).slice(0, 4)).toEqual(['incline_push_up', 'push_up', 'my_push', 'diamond_push_up']);
    expect(placeOf('my_push', [l])).toMatchObject({ index: 2 });
    expect(ladder('push_up_ladder').steps[0].exerciseId).toBe('wall_push_up'); // the seed is untouched
  });
  it('an inserted step graduates like any step', () => {
    const ladders = effectiveLadders(LADDERS, edits);
    const l = ladders.find((x) => x.id === 'push_up_ladder')!;
    const exercises = new Map([...byId, ['my_push', mine]]);
    const h = history(caliSession('2026-12-01', 'push', [reps('my_push', [10, 10, 10])]), caliSession('2026-12-03', 'push', [reps('my_push', [10, 10, 10])]));
    const ctx: LadderCtx = { history: h, kit: FULL, exercises, today: TODAY };
    expect(graduated(l, 2, ctx).done).toBe(true);
    const p = prescribe({ exercise: mine, ladders, ctx, level: 'beginner', rangeBias: 'mid', deload: false, pain: [], gym: DEFAULT_GYM, bodyweightKg: null });
    expect(p).toMatchObject({ ruleId: 'C1', exerciseId: 'diamond_push_up' });
  });
});

// ---------- names ----------
describe('exercise phrases', () => {
  it('reads naturally in a sentence', () => {
    expect(exercisePhrase(ex('pull_up'))).toBe('pull-ups');
    expect(exercisePhrase(ex('diamond_push_up'))).toBe('close-grip (diamond) push-ups');
    expect(exercisePhrase(ex('tuck_l_sit'))).toBe('tuck L-sit');
    expect(exercisePhrase(ex('bw_split_squat'))).toBe('bodyweight split squats');
    const named = (name: string) => exercisePhrase({ name, measure: 'reps' });
    expect(named('Incline Push-Up (Hands Elevated)')).toBe('incline push-ups (hands elevated)');
    expect(named('Reverse Crunch')).toBe('reverse crunches');
    expect(named('Toes-to-Bar')).toBe('toes-to-bar');
    expect(named('Skin the Cat')).toBe('skin the cat');
    expect(named('Bodyweight Bulgarian Split Squat')).toBe('bodyweight Bulgarian split squats');
  });
});

// ---------- speed ----------
describe('speed', () => {
  it('ladderStatuses for all 19 ladders on 750 gym-shaped + 250 calisthenics workouts takes under 50 ms', () => {
    const steps = LADDERS.flatMap((l) => l.steps.map((s) => s.exerciseId));
    const sessions: FixtureSession[] = [];
    for (let i = 0; i < 1000; i++) {
      const d = new Date(Date.UTC(2024, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);
      const ids = [0, 1, 2, 3, 4].map((k) => steps[(i * 5 + k) % steps.length]);
      sessions.push(caliSession(d, 'full', ids.map((id) => (ex(id)?.measure === 'time_s' ? hold(id, [20, 18, 15]) : reps(id, [8, 7, 6])))));
    }
    // Best of 10 runs, each on a fresh history (no cache carried over): the real cost, not the noise of 56 test files in parallel.
    let best = Infinity;
    for (let run = 0; run < 10; run++) {
      const ctx: LadderCtx = { history: history(...sessions), kit: FULL, exercises: byId, today: '2026-12-20' };
      const t0 = performance.now();
      ladderStatuses(LADDERS, ctx);
      best = Math.min(best, performance.now() - t0);
    }
    console.log(`ladderStatuses, 19 ladders, 1000 workouts: ${best.toFixed(1)} ms`);
    expect(best).toBeLessThan(50);
  });
});

// ---------- summary and Too easy (C2) ----------
import { historyAround } from '@/domain/cali/history';
import { ladderProgressLines } from '@/domain/cali/summary';
import { stepSwitch } from '@/domain/cali/stepSwitch';
import { isAvailable } from '@/domain/cali/kit';

describe('summary ladder lines', () => {
  it('reads "40% → 60%", "step 3 → step 4" and marks a step done', () => {
    const pos = (workingIdx: number, progress: number, graduated: (string | null)[] = []) => ({ workingIdx, progress, started: true, graduated });
    const lines = ladderProgressLines(
      [{ id: 'a', name: 'Pull-up ladder' }, { id: 'b', name: 'Push-up ladder' }, { id: 'c', name: 'Dip ladder' }],
      new Set(['a', 'b', 'c']),
      new Map([['a', pos(4, 0.4)], ['b', pos(2, 0.9, [null, null, null])], ['c', pos(1, 0.2)]]),
      new Map([['a', pos(4, 0.6)], ['b', pos(2, 1, [null, null, '2026-12-05'])], ['c', pos(2, 0)]]),
    );
    expect(lines.map((l) => l.text)).toEqual(['Pull-up ladder: 40% → 60%', 'Push-up ladder: 90% → 100%, step done', 'Dip ladder: step 2 → step 3']);
    expect(lines[1].newStep).toBe(true);
  });
  it('says "step 3 done" when the bar was already full before the workout', () => {
    const lines = ladderProgressLines(
      [{ id: 'b', name: 'Push-up ladder' }],
      new Set(['b']),
      new Map([['b', { workingIdx: 2, progress: 1, started: true, graduated: [null, null, null] }]]),
      new Map([['b', { workingIdx: 2, progress: 1, started: true, graduated: [null, null, '2026-12-05'] }]]),
    );
    expect(lines).toEqual([{ ladderId: 'b', text: 'Push-up ladder: step 3 done', newStep: true }]);
  });
  it('history around a workout leaves out later ones', () => {
    const s = [one('2026-12-01'), one('2026-12-03'), one('2026-12-05')];
    function one(d: IsoDate) { return caliSession(d, 'push', [reps('push_up', [10, 10, 10])]); }
    const h = history(...s);
    const mid = h.sessions[1];
    expect(historyAround(h, mid, false).entriesByExercise.get('push_up')).toHaveLength(1);
    expect(historyAround(h, mid, true).entriesByExercise.get('push_up')).toHaveLength(2);
  });
});

describe('Too easy names why the next step is locked', () => {
  it('says the next step needs an ab wheel', () => {
    const k = kit('floor', 'wall', 'pullup_bar');
    const r = stepSwitch({
      current: ex('hollow_hold'), direction: 'harder', ladders: LADDERS, byId, available: (e) => isAvailable(e, k), inSessionIds: new Set(),
      lockedReason: (l, i) => ladderStatus(l, ctxOf([], { kit: k })).lockedReasons[i],
    });
    expect(r.kind).toBe('none');
    if (r.kind === 'none') expect(r.message).toMatch(/: needs .*ab wheel/i);
  });
});

describe('the workout card target line', () => {
  const snap = (over: Partial<PrescriptionSnapshot> = {}): PrescriptionSnapshot => ({ ruleId: 'C2', sets: 3, unit: 'reps', range: { min: 5, max: 12 }, targets: [5, 5, 5], restS: 120, why: [], ...over });
  const phrase = (id: string) => (id === 'diamond_push_up' ? 'diamond push-ups' : 'incline push-ups');
  it('reads "Target 3 × 5–12 · aim 5, 5, 5" for its own exercise, and for snapshots saved before C2a', () => {
    expect(cardTargetLine(snap({ exerciseId: 'push_up' }), 'push_up', phrase)).toBe('Target 3 × 5–12 · aim 5, 5, 5');
    expect(cardTargetLine(snap(), 'push_up', phrase)).toBe('Target 3 × 5–12 · aim 5, 5, 5');
  });
  it('names the next step when you are ready to move up, and the easier step when it steps you down', () => {
    expect(cardTargetLine(snap({ ruleId: 'C1', exerciseId: 'diamond_push_up' }), 'push_up', phrase)).toBe('Next step: diamond push-ups · 3 × 5–12 · aim 5, 5, 5');
    expect(cardTargetLine(snap({ ruleId: 'C4', exerciseId: 'incline_push_up' }), 'push_up', phrase)).toBe('For now: incline push-ups · 3 × 5–12 · aim 5, 5, 5');
  });
  it('the snapshot keeps which exercise it is for, and reading it back keeps that', () => {
    const p = rx('push_up', [caliSession('2026-12-01', 'push', [reps('push_up', [15, 15, 15])]), caliSession('2026-12-03', 'push', [reps('push_up', [15, 15, 15])])]);
    expect(p).toMatchObject({ ruleId: 'C1', exerciseId: 'diamond_push_up' });
    const s = toSnapshot(p!);
    expect(s.exerciseId).toBe('diamond_push_up');
    expect(fromSnapshot(s, 'push_up', 'push_up_ladder', 2).exerciseId).toBe('diamond_push_up');
    expect(fromSnapshot({ ...s, exerciseId: undefined }, 'push_up', 'push_up_ladder', 2).exerciseId).toBe('push_up');
  });
});
