// C7 pure checks, part 1: foundations (LOGIC 4.8, 12.6), locked steps, pain (LOGIC 3.6, 11 C5, 12.3). CA-29, CA-30.
import { beforeEach, describe, expect, it } from 'vitest';
import { CALI_SEED, GOAL_BY_ID, LADDER_BY_ID, LADDERS, TEMPLATE_BY_ID, TEST_BY_ID } from '@/data/caliSeed';
import { exercisePhrase } from '@/domain/cali/format';
import { fewerDaysQuery, readAnswers } from '@/domain/cali/onboarding';
import { SEED } from '@/data/seed';
import { ladderStatus, type LadderCtx } from '@/domain/cali/ladders';
import { prescribe } from '@/domain/cali/prescribe';
import { skillLock } from '@/domain/cali/planSession';
import { foundationHow, friendlierExercise, ladderGate, openLadders, painOn, prereqStatuses, skillVisibility, stepLocker } from '@/domain/cali/safety';
import { stepSwitch } from '@/domain/cali/stepSwitch';
import { suggestCaliSwaps } from '@/domain/cali/swap';
import { caliPickerGroups } from '@/domain/cali/picker';
import { DEFAULT_GYM } from '@/domain/loads';
import type { Exercise, IsoDate, KitState, PainMark, PrereqOverrides, StepOverrides } from '@/types';
import { caliSession, hold, history, kit, reps, resetIds, test, type FixtureSession } from '../fixtures/cali/builders';

const overlay = new Map(CALI_SEED.overlays.map((o) => [o.id, o]));
const LIBRARY: Exercise[] = [
  ...SEED.exercises.map((e) => (overlay.has(e.id) ? { ...e, discipline: overlay.get(e.id)!.discipline, cali: overlay.get(e.id)!.cali } : e)),
  ...CALI_SEED.exercises,
];
const byId = new Map(LIBRARY.map((e) => [e.id, e]));
const ex = (id: string) => byId.get(id)!;
const ladder = (id: string) => LADDER_BY_ID.get(id)!;
const TODAY: IsoDate = '2026-12-20';
const FULL: KitState = {
  ...kit('pullup_bar', 'rings', 'dip_bars', 'parallettes', 'raised_surface', 'low_bar', 'added_weight', 'bands', 'wall', 'vertical_pole'),
  bands: [{ id: 'red', label: 'Red band' }],
};
interface CtxOpts {
  kit?: KitState;
  stepOverrides?: StepOverrides;
  overrides?: PrereqOverrides;
  showAdvanced?: boolean;
}
const gateOpts = (o: CtxOpts) => ({ overrides: o.overrides ?? {}, showAdvanced: o.showAdvanced ?? false });

function ctxOf(sessions: FixtureSession[], o: CtxOpts = {}): LadderCtx {
  const ctx: LadderCtx = {
    history: o.stepOverrides ? history({ stepOverrides: o.stepOverrides }, ...sessions) : history(...sessions),
    kit: o.kit ?? FULL,
    exercises: byId,
    today: TODAY,
  };
  ctx.lock = stepLocker(LADDERS, ctx, gateOpts(o));
  return ctx;
}
const gate = (id: string, sessions: FixtureSession[], o: CtxOpts = {}) => ladderGate(ladder(id), LADDERS, ctxOf(sessions, o), gateOpts(o));
const tested = (...r: [string, number][]) => caliSession('2026-12-01', 'test', r.map(([t, v]) => test(t, v)));
const grad = (id: string, n: number, sets = 3) =>
  ['2026-12-02', '2026-12-04', '2026-12-08'].map((d) => caliSession(d as IsoDate, 'push', [reps(id, Array.from({ length: sets }, () => n))]));
const mark = (o: Partial<PainMark> = {}): PainMark =>
  ({ id: 'p1', sessionId: 's', entryId: null, kind: 'joint', locationId: 'wrist', side: 'r', severity: 2, createdAt: '2026-12-18T18:30:00+05:30', ...o }) as PainMark;
const CHOSEN = '2026-12-19T10:00:00+05:30';

beforeEach(() => resetIds());

describe('foundations (LOGIC 4.8, CA-30)', () => {
  const planche = (sessions: FixtureSession[]) => {
    const c = ctxOf(sessions);
    return prereqStatuses(ladder('planche_ladder'), LADDERS, c, c.history.tests).map((p) => p.met);
  };
  it('a test result at or over the minimum meets a foundation; one under does not', () => {
    expect(planche([tested(['t_push_up', 30])])).toEqual([true, false]);
    expect(planche([tested(['t_push_up', 29])])).toEqual([false, false]);
  });
  it('finishing the named step meets it too', () => {
    expect(planche(grad('diamond_push_up', 12))).toEqual([true, false]);
  });
  it('with Show advanced skills off, the planche ladder is locked and every step says what is missing', () => {
    const g = gate('planche_ladder', []);
    expect(g.open).toBe(false);
    expect(g.unmet.map((p) => p.prerequisite.label)).toEqual(['30 push-ups', '10 dips']);
    const st = ladderStatus(ladder('planche_ladder'), ctxOf([]));
    expect(st.available.some(Boolean)).toBe(false);
    expect(st.lockedReasons[0]).toBe('Needs: 30 push-ups, 10 dips');
  });
  it('missing equipment and missing foundations are both named', () => {
    expect(ladderStatus(ladder('flag_ladder'), ctxOf([], { kit: kit('wall') })).lockedReasons[0]).toBe(
      'Needs vertical pole · Needs: 10 strict pull-ups, 60-second side plank',
    );
  });
  it('opens when every foundation is met, when the setting is on, or when you chose to see that ladder', () => {
    expect(gate('planche_ladder', [tested(['t_push_up', 31], ['t_dip', 10])]).open).toBe(true);
    const bySetting = gate('planche_ladder', [], { showAdvanced: true });
    expect(bySetting.open).toBe(true);
    expect(bySetting.unmet).toHaveLength(2); // still shown as not met
    expect(gate('planche_ladder', [], { overrides: { planche_ladder: CHOSEN } }).open).toBe(true);
    expect(gate('front_lever_ladder', [], { overrides: { planche_ladder: CHOSEN } }).open).toBe(false);
  });
  it('a ladder you already train, or set as your step, never locks', () => {
    const trained = [caliSession('2026-12-10', 'skill', [hold('tuck_planche', [8, 8, 8])])];
    expect(gate('planche_ladder', trained).open).toBe(true);
    expect(ladderStatus(ladder('planche_ladder'), ctxOf(trained)).lockedReasons.every((r) => r === null)).toBe(true);
    expect(gate('planche_ladder', [], { stepOverrides: { planche_ladder: { exerciseId: 'frog_stand', setAt: '2026-12-10T10:00:00+05:30' } } }).open).toBe(true);
  });
  it('chest-to-bar pull-ups belong to the pull-up ladder: they neither lock nor open the muscle-up ladder', () => {
    const c2b = [caliSession('2026-12-10', 'pull', [reps('chest_to_bar_pull_up', [4, 4, 4])])];
    expect(gate('muscle_up_ladder', c2b).open).toBe(false);
    const st = ladderStatus(ladder('muscle_up_ladder'), ctxOf(c2b));
    expect(st.lockedReasons[0]).toBeNull();
    expect(st.lockedReasons[1]).toMatch(/^Needs: 10 strict pull-ups, /);
  });
});

describe('words on the ladder page and the plan button', () => {
  it('says how to meet each foundation', () => {
    const phrase = (id: string) => exercisePhrase(ex(id));
    const how = (id: string) => ladder(id).prerequisites.map((p) => foundationHow(p, TEST_BY_ID, phrase));
    expect(how('planche_ladder')).toEqual(['30 in the push-ups test, or finish the close-grip (diamond) push-ups step.', '10 in the dips test, or finish the triceps dips (upright) step.']);
    expect(how('pike_hspu_ladder')[0]).toBe('30 s in the wall handstand test, or finish the chest-to-wall handstand step.');
    expect(how('front_lever_ladder')[1]).toBe('Finish the hanging knee raises step.');
  });
  it('Change plan opens the wizard at its days with your goal and fewer days', () => {
    const q = new URLSearchParams(fewerDaysQuery({ goalId: 'planche', minutes: 30, skillPractice: true }, 2));
    expect(q.get('step')).toBe('2');
    expect(readAnswers(q, { goals: GOAL_BY_ID, templates: TEMPLATE_BY_ID })).toMatchObject({ goalId: 'planche', templateId: null, days: 2, minutes: 30, preferredDays: [1, 4], skillPractice: true, gtg: false });
  });
});

describe('a foundation from one step on (handstand push-ups)', () => {
  const id = 'pike_hspu_ladder';
  const steps = ladder(id).steps.map((s) => s.exerciseId);
  const from = steps.indexOf(ladder(id).prerequisites.find((p) => p.fromStep)!.fromStep!);

  it('locks upside-down pressing only, even with Show advanced skills on', () => {
    for (const showAdvanced of [false, true]) {
      const r = ladderStatus(ladder(id), ctxOf([], { showAdvanced })).lockedReasons;
      expect(r.slice(0, from).every((x) => x === null)).toBe(true);
      expect(r[from]).toMatch(/^Needs: .*wall handstand/);
      expect(r.at(-1)).toBe(r[from]);
    }
  });
  it('a finished pike step does not move you into it, and the reason names the foundation', () => {
    const last = steps[from - 1];
    const rx = (extra: FixtureSession[]) =>
      prescribe({ exercise: ex(last), ladders: LADDERS, ctx: ctxOf([...extra, ...grad(last, 15)]), level: 'beginner', rangeBias: 'mid', deload: false, pain: [], gym: DEFAULT_GYM, bodyweightKg: 75 })!;
    const before = rx([]);
    expect(before.exerciseId).toBe(last);
    expect(before.why.join(' ')).toContain('the next step is locked');
    expect(before.why.join(' ')).not.toContain('equipment');
    expect(rx([tested(['t_wall_handstand', 30])]).exerciseId).toBe(steps[from]);
  });
  it('steps you already train stay open', () => {
    const r = ladderStatus(ladder(id), ctxOf([caliSession('2026-12-10', 'push', [reps(steps[from + 1], [4, 4, 3])])])).lockedReasons;
    expect(r.slice(0, from + 2).every((x) => x === null)).toBe(true);
    expect(r[from + 2]).toContain('Needs:');
  });
  it('Too easy names the foundation', () => {
    const st = ladderStatus(ladder(id), ctxOf([]));
    const r = stepSwitch({ current: ex(steps[from - 1]), direction: 'harder', ladders: LADDERS, byId, available: () => true, inSessionIds: new Set(), lockedReason: (_l, i) => st.lockedReasons[i] });
    expect(r.kind).toBe('none');
    expect(r.kind === 'none' && r.message).toMatch(/^The next step is locked\..*wall handstand/);
  });
});

describe('what shows with Show advanced skills off (LOGIC 12.6)', () => {
  const picker = (v: ReturnType<typeof skillVisibility>, query = '') =>
    caliPickerGroups({ exercises: LIBRARY, focus: 'full', scope: 'all', kit: FULL, onlyKit: false, showAdvanced: false, advancedSkillIds: v.hidden, shownIds: v.shown, query }).flatMap((g) =>
      g.rows.map((r) => r.exercise.id),
    );
  it('advanced steps are only found by searching; chest-to-bar pull-ups are in the list', () => {
    const v = skillVisibility(LADDERS, new Set());
    expect(picker(v)).not.toContain('frog_stand');
    expect(picker(v)).toContain('chest_to_bar_pull_up');
    expect(picker(v, 'frog')).toContain('frog_stand');
  });
  it('an opened ladder shows all its steps, also the very hard ones, and no other ladder', () => {
    const o = { overrides: { planche_ladder: CHOSEN }, showAdvanced: false };
    const open = openLadders(LADDERS, ctxOf([], o), o);
    expect([...open]).toEqual(['planche_ladder']);
    const rows = picker(skillVisibility(LADDERS, open));
    for (const s of ladder('planche_ladder').steps) expect(rows).toContain(s.exerciseId);
    expect(rows).not.toContain('tuck_front_lever');
  });
});

describe('plans build the base first', () => {
  const env = (o: CtxOpts) => ({ ctx: ctxOf([], o), ladders: LADDERS, prereqOverrides: o.overrides ?? {} });
  it('Show advanced skills alone does not put a locked skill in your plan; your own OK for that ladder does', () => {
    expect(skillLock(ladder('planche_ladder'), env({ showAdvanced: true }))).not.toBeNull();
    expect(skillLock(ladder('planche_ladder'), env({ overrides: { planche_ladder: CHOSEN } }))).toBeNull();
  });
});

describe('pain (LOGIC 3.6, 11, 12.3; CA-29)', () => {
  const find = (id: string, m: PainMark, k: KitState = FULL, exercises = byId) => friendlierExercise(ex(id), m, { exercises, ladders: LADDERS, kit: k });
  it('wrist pain after pseudo planche push-ups: a push-up that loads the wrist less', () => {
    expect(find('pseudo_planche_push_up', mark())).toMatchObject({ exercise: { id: 'incline_push_up' }, kind: 'less' });
    expect(find('pseudo_planche_push_up', mark(), kit('raised_surface'))?.exercise.id).toBe('incline_push_up');
  });
  it('sharp pain or tingling never gets another exercise that loads the joint', () => {
    expect(find('pseudo_planche_push_up', mark({ severity: 3 }))).toBeNull();
    expect(find('pseudo_planche_push_up', mark({ type: 'tingling' }))).toBeNull();
  });
  it('every answer for a joint either spares it or is the low-wrist version, and is never harder', () => {
    for (const e of LIBRARY.filter((x) => x.cali))
      for (const j of e.jointStress) {
        const r = find(e.id, mark({ locationId: j }));
        if (!r) continue;
        expect(r.exercise.cali!.family).toBe(e.cali!.family);
        expect(r.exercise.cali!.difficulty).toBeLessThanOrEqual(e.cali!.difficulty);
        if (r.kind === 'spares') expect(r.exercise.jointStress).not.toContain(j);
        else expect([j, r.exercise.cali!.wristLoad]).toEqual(['wrist', 'low']);
        expect(find(e.id, mark({ locationId: j, severity: 3 }))?.kind ?? 'spares').toBe('spares');
      }
  });
  it('a sore muscle: the step before, as it loads the same muscle less; nothing after sharp pain', () => {
    const steps = LADDERS.find((l) => l.steps.some((s) => s.exerciseId === 'pull_up'))!.steps.map((s) => s.exerciseId);
    const m = mark({ kind: 'muscle', locationId: ex('pull_up').primary[0], side: null });
    expect(find('pull_up', m)?.exercise.id).toBe(steps[steps.indexOf('pull_up') - 1]);
    expect(find('pull_up', { ...m, severity: 3 })).toBeNull();
  });
  it('never suggests a hidden exercise', () => {
    const hidden = new Map(byId).set('incline_push_up', { ...ex('incline_push_up'), hidden: true });
    expect(find('pseudo_planche_push_up', mark(), FULL, hidden)?.exercise.id).toBe('wall_push_up');
  });
  it('a mark counts for 14 days, from moderate pain on', () => {
    expect(painOn(ex('push_up'), [mark({ createdAt: '2026-12-06T08:00:00+05:30' })], TODAY)).not.toBeNull();
    expect(painOn(ex('push_up'), [mark({ createdAt: '2026-12-05T08:00:00+05:30' })], TODAY)).toBeNull();
    expect(painOn(ex('push_up'), [mark({ severity: 1 })], TODAY)).toBeNull();
  });
  it('the swap list leaves out every exercise that loads the sore wrist', () => {
    const o = suggestCaliSwaps(ex('pseudo_planche_push_up'), LIBRARY, { kit: FULL, ladders: LADDERS, inSessionIds: new Set(), avoidJoints: ['wrist'] });
    expect(o.every((x) => !x.exercise.jointStress.includes('wrist'))).toBe(true);
  });
  it('Too easy stays on the step while the next one loads a sore joint; Too hard still works', () => {
    const base = { current: ex('push_up'), ladders: LADDERS, byId, available: () => true, inSessionIds: new Set<string>(), sore: (e: Exercise) => (e.jointStress.includes('wrist') ? 'wrist' : null) };
    const up = stepSwitch({ ...base, direction: 'harder' });
    expect(up.kind === 'none' && up.message).toBe('You marked wrist pain recently, so stay on this step or go easier for now.');
    expect(stepSwitch({ ...base, direction: 'easier' }).kind).toBe('found');
  });
});
