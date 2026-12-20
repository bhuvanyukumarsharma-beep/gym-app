// C7 pure checks, part 2: the calisthenics rules C1 and C3–C12 (LOGIC 11), one firing and one quiet test each, every sentence
// pinned (CA-28), the shared Home list, and gym rules that read gym workouts only.
import { beforeEach, describe, expect, it } from 'vitest';
import { CALI_SEED, GOAL_BY_ID, LADDERS } from '@/data/caliSeed';
import { SEED } from '@/data/seed';
import { ladderStatuses, type LadderCtx } from '@/domain/cali/ladders';
import { prescribe } from '@/domain/cali/prescribe';
import { stepLocker } from '@/domain/cali/safety';
import { DEFAULT_GYM } from '@/domain/loads';
import { CALI_TEMPLATES, CALI_TIPS, GET_IT_CHECKED } from '@/domain/rules/caliMessages';
import type { CaliRuleData } from '@/domain/rules/cali';
import { homeSuggestions, mergeSuggestions, runRules, type Finding, type HistoryIndex, type RuleContext } from '@/domain/rules/engine';
import { gymHistory } from '@/domain/rules/gymOnly';
import { ALL_RULES, RULES_BY_ID } from '@/domain/rules/registry';
import type { RuleId } from '@/domain/rules/types';
import type { EntryStat, Exercise, IsoDate, KitState, PainMark, Plan, Session, Suggestion } from '@/types';
import { caliSession, gtg, history, hold, kit, reps, resetIds, rowsOf, test, type FixtureRows, type FixtureSession } from '../fixtures/cali/builders';

const overlay = new Map(CALI_SEED.overlays.map((o) => [o.id, o]));
const LIBRARY: Exercise[] = [
  ...SEED.exercises.map((e) => (overlay.has(e.id) ? { ...e, discipline: overlay.get(e.id)!.discipline, cali: overlay.get(e.id)!.cali } : e)),
  ...CALI_SEED.exercises,
];
const byId = new Map(LIBRARY.map((e) => [e.id, e]));
const muscleName = (id: string) => SEED.muscleRegions.find((r) => r.id === id)?.label ?? id;
const TODAY: IsoDate = '2026-12-20'; // a Sunday
const FULL: KitState = { ...kit('pullup_bar', 'rings', 'dip_bars', 'parallettes', 'raised_surface', 'low_bar', 'bands', 'wall', 'vertical_pole'), bands: [{ id: 'red', label: 'Red band' }] };

interface Opts extends Partial<Pick<CaliRuleData, 'plan' | 'retest' | 'testing' | 'open' | 'overrides'>> {
  today?: IsoDate;
  kit?: KitState;
  pain?: PainMark[];
  planLadders?: string[];
}
const rowsCache = new Map<FixtureSession, FixtureRows>();
const rows = (s: FixtureSession) => rowsCache.get(s) ?? rowsCache.set(s, rowsOf(s)).get(s)!;

function ctxOf(sessions: FixtureSession[], o: Opts = {}): RuleContext {
  const today = o.today ?? TODAY;
  const all = sessions.map(rows);
  const ctx: LadderCtx = { history: history(...all), kit: o.kit ?? FULL, exercises: byId, today };
  ctx.lock = stepLocker(LADDERS, ctx, { overrides: o.overrides ?? {}, showAdvanced: false });
  const pain = o.pain ?? [];
  const stats = all.flatMap(({ session, entries }) => session.caliFocus === 'gtg' ? [] : entries.map((e) => ({ entryId: e.id, exerciseId: e.exerciseId, date: e.date, workingSets: e.sets.length, volumeSets: e.sets.length, prFlags: [], bestE1rm: null, topLoadKg: null }) as unknown as EntryStat));
  const index: HistoryIndex = {
    stats,
    statsByExercise: new Map([...new Set(stats.map((s) => s.exerciseId))].map((id) => [id, stats.filter((s) => s.exerciseId === id)])),
    sessions: all.map(({ session }) => ({ id: session.id, date: session.startedAt.slice(0, 10), day: session.day, isDeload: session.isDeload })),
    entries: all.flatMap(({ entries }) => entries.map((e) => ({ id: e.id, sessionId: e.sessionId, exerciseId: e.exerciseId, date: e.date }))),
    felt: [], pain, logs: [], past: new Map(),
  };
  return {
    today, exercises: byId, regions: SEED.muscleRegions, history: index, gym: DEFAULT_GYM, stackSteps: new Map(), settings: {}, profile: null, labels: { muscle: muscleName }, focus: null,
    cali: {
      ctx, ladders: LADDERS, statuses: ladderStatuses(LADDERS, ctx), overrides: o.overrides ?? {},
      rx: (exercise, ladder) => prescribe({ exercise, ladders: [ladder, ...LADDERS], ctx, level: 'beginner', rangeBias: 'mid', deload: false, pain, gym: DEFAULT_GYM, bodyweightKg: 75 }),
      plan: o.plan ?? null, goal: GOAL_BY_ID.get(o.plan?.goalId ?? '') ?? null, planLadders: new Set(o.planLadders ?? []), retest: o.retest ?? 'block', testing: o.testing ?? false, open: o.open ?? null,
    },
  };
}
const run = (id: RuleId, ctx: RuleContext): Finding[] => RULES_BY_ID.get(id)!.evaluate(ctx);
const one = (id: RuleId, ctx: RuleContext): Finding => {
  const f = run(id, ctx);
  expect(f).toHaveLength(1);
  return f[0];
};
const on = (dates: string[], entry: (i: number) => ReturnType<typeof reps>, focus: 'push' | 'pull' | 'skill' | 'legs' = 'push') => dates.map((d, i) => caliSession(d as IsoDate, focus, [entry(i)]));
const pushUps = (dates: string[], scores: number[]) => on(dates, (i) => reps('push_up', [scores[i], scores[i], scores[i]]));
const LAST4 = ['2026-11-26', '2026-12-03', '2026-12-10', '2026-12-17'];
const planOf = (p: Partial<Plan> = {}): Plan => ({
  id: 'plan', name: 'Three days', goalId: 'planche', templateId: 'fb3_ab', daysPerWeek: 4, minutes: 45, preferredDays: [1, 3, 5], status: 'active', createdAt: '2026-11-01T10:00:00+05:30', updatedAt: '2026-11-01T10:00:00+05:30',
  blockNumber: 1, blockStartedOn: '2026-11-30', skillPractice: false, ...p,
});
const pain = (o: Partial<PainMark> = {}): PainMark => ({ id: 'p1', sessionId: 's', entryId: null, kind: 'joint', locationId: 'wrist', side: 'r', severity: 2, createdAt: '2026-12-18T19:30:00+05:30', ...o }) as PainMark;

beforeEach(() => {
  resetIds();
  rowsCache.clear();
});

describe('C1 ready to move up', () => {
  const ready = () => pushUps(['2026-12-10', '2026-12-13', '2026-12-17'], [12, 20, 20]);
  it('fires when the step is finished and says what your next target says', () => {
    const f = one('C1', ctxOf(ready()));
    expect(f).toMatchObject({ priority: 2, targetId: 'push_up_ladder', exerciseId: 'push_up', link: { type: 'ladder', id: 'push_up_ladder' } });
    expect(f.message).toMatch(/^Push-Up: 3 × 15 clean in your last 2 sessions\. Next time, try close-grip \(diamond\) push-ups\.$/);
  });
  it('is quiet before the standard, without the kit for the next step, and with a sore joint', () => {
    expect(run('C1', ctxOf(pushUps(['2026-12-13', '2026-12-17'], [9, 10])))).toEqual([]);
    expect(run('C1', ctxOf(ready(), { pain: [pain()] }))).toEqual([]);
  });
  it('is quiet about a ladder you only trained in the gym or a while ago', () => {
    expect(run('C1', ctxOf(pushUps(['2026-10-10', '2026-10-13'], [20, 20])))).toEqual([]);
  });
  it('a step whose next one waits for a foundation stays quiet', () => {
    const c = ctxOf(on(['2026-12-13', '2026-12-17'], () => reps('elevated_pike_push_up', [15, 15, 15])));
    expect(run('C1', c)).toEqual([]);
  });
});

describe('C3 stalled', () => {
  it('four sessions over two weeks at the same score', () => {
    const f = one('C3', ctxOf(pushUps(LAST4, [10, 10, 10, 10])));
    expect(f.priority).toBe(3);
    expect(f.message).toMatch(/^Push-Up has stayed at 10 reps for 3 weeks\. Try one of: add a slow negative set at the end, grease the groove on it, or switch to .* for two weeks\.$/);
  });
  it('is quiet while the score goes up, over a short time, below the range, with pain and in deload weeks', () => {
    expect(run('C3', ctxOf(pushUps(LAST4, [10, 10, 10, 11])))).toEqual([]);
    expect(run('C3', ctxOf(pushUps(['2026-12-11', '2026-12-13', '2026-12-15', '2026-12-17'], [10, 10, 10, 10])))).toEqual([]);
    expect(run('C3', ctxOf(pushUps(LAST4, [2, 2, 2, 2])))).toEqual([]);
    expect(run('C3', ctxOf(pushUps(LAST4, [10, 10, 10, 10]), { pain: [pain()] }))).toEqual([]);
    const deload = LAST4.map((d, i) => caliSession(d as IsoDate, 'push', [reps('push_up', [10, 10, 10])], i === 3 ? { plan: { planId: 'p', blockWeek: 4 } } : {}));
    expect(run('C3', ctxOf(deload))).toEqual([]);
  });
  it('more added weight at the same reps is progress', () => {
    const s = LAST4.map((d, i) => caliSession(d as IsoDate, 'pull', [reps('pull_up', [5, 5, 5], { addedKg: i * 2.5 })]));
    expect(run('C3', ctxOf(s))).toEqual([]);
  });
  it('a hold gets tips that fit a hold, and counts from when the score was first reached', () => {
    const f = one('C3', ctxOf(on(['2026-11-12', ...LAST4], () => hold('tuck_l_sit', [12, 12, 12]), 'skill')));
    expect(f.message).toMatch(/^Tuck L-Sit has stayed at 12 s for 5 weeks\. /);
    expect(f.message).not.toContain('negative');
  });
});

describe('C4 step down', () => {
  it('fires after two sessions below the range, with the scores', () => {
    const f = one('C4', ctxOf(on(['2026-12-13', '2026-12-17'], (i) => reps('diamond_push_up', [3 + i, 3 + i, 3 + i]))));
    expect(f.priority).toBe(2);
    expect(f.message).toMatch(/^Close-Grip \(Diamond\) Push-Up: below \d+ for two sessions \(3 and 4\)\. Drop to push-ups for now and build back up\.$/i);
  });
  it('is quiet after one such session, and clears once you did the easier step', () => {
    const low = on(['2026-12-13', '2026-12-17'], () => reps('diamond_push_up', [3, 3, 3]));
    expect(run('C4', ctxOf(low.slice(1)))).toEqual([]);
    expect(run('C4', ctxOf([...low, caliSession('2026-12-19', 'push', [reps('push_up', [12, 12, 12])])]))).toEqual([]);
  });
});

describe('C5 pain on a movement (CA-29)', () => {
  const session = () => caliSession('2026-12-18', 'push', [reps('pseudo_planche_push_up', [6, 6, 6]), reps('push_up', [10, 10])]);
  const markOn = (s: FixtureSession, n: number, o: Partial<PainMark> = {}) => pain({ sessionId: s.id, entryId: rows(s).entries[n].id, ...o });

  it('names the place and the exercise, offers the kinder one and ends with where to get it checked', () => {
    const s = session();
    const f = one('C5', ctxOf([s], { pain: [markOn(s, 0)] }));
    expect(f).toMatchObject({ priority: 1, exerciseId: 'pseudo_planche_push_up', swapTo: 'incline_push_up', group: 'pain:joint:wrist', lead: true });
    expect(f.message).toMatchInlineSnapshot(`"You marked right wrist pain after pseudo planche push-ups. Try incline push-ups (hands elevated) instead for now: less load on the wrist. If it lasts or limits movement, get it checked by a physio or doctor."`);
  });
  it('sharp pain: leave it out, with no other exercise for that joint', () => {
    const s = session();
    const f = one('C5', ctxOf([s], { pain: [markOn(s, 0, { severity: 3 })] }));
    expect(f.swapTo).toBeUndefined();
    expect(f.message).toContain('Leave it out for now.');
  });
  it('mild pain, an old mark, or a joint the exercise does not load: quiet', () => {
    const s = session();
    expect(run('C5', ctxOf([s], { pain: [markOn(s, 0, { severity: 1 })] }))).toEqual([]);
    expect(run('C5', ctxOf([s], { pain: [markOn(s, 0, { createdAt: '2026-12-01T19:30:00+05:30' })] }))).toEqual([]);
    expect(run('C5', ctxOf([s], { pain: [markOn(s, 0, { locationId: 'ankle' })] }))).toEqual([]);
  });
  it('an exercise done after the mark that loads the joint gets one too; the kinder version and earlier ones do not', () => {
    const s = session();
    const later = caliSession('2026-12-19', 'push', [reps('diamond_push_up', [8, 8]), reps('incline_push_up', [15, 15])]);
    const f = run('C5', ctxOf([s, later], { pain: [markOn(s, 0)] }));
    expect(f.map((x) => x.exerciseId)).toEqual(['pseudo_planche_push_up', 'diamond_push_up']);
    expect(f[1].lead).toBeUndefined();
    expect(f[1].message).toContain('You marked right wrist pain recently, and did close-grip (diamond) push-ups since.');
  });
  it('a mark made in the gym leaves calisthenics quiet until you do such an exercise there', () => {
    const before = caliSession('2026-12-17', 'push', [reps('push_up', [10, 10])]);
    const gym = pain({ entryId: 'gym-entry' });
    expect(run('C5', ctxOf([before], { pain: [gym] }))).toEqual([]);
    const after = caliSession('2026-12-19', 'push', [reps('push_up', [10, 10])]);
    expect(run('C5', ctxOf([before, after], { pain: [gym] })).map((f) => f.exerciseId)).toEqual(['push_up']);
  });
  it('works in the open workout too: the mark was just made', () => {
    const s = session();
    const open = rows(s);
    const c = ctxOf([], { pain: [markOn(s, 0)], open: { ...open.session, status: 'active' } as Session });
    const withEntry: RuleContext = { ...c, history: { ...c.history, entries: [{ id: open.entries[0].id, sessionId: s.id, exerciseId: 'pseudo_planche_push_up', date: '2026-12-18' }] } };
    expect(run('C5', withEntry)).toHaveLength(1);
  });
});

describe('C6 missing foundations', () => {
  it('names what is missing and only the ladders your plan trains', () => {
    const f = one('C6', ctxOf([], { plan: planOf(), planLadders: ['push_up_ladder', 'dip_ladder', 'pull_up_ladder'] }));
    expect(f.priority).toBe(3);
    expect(f.message).toMatchInlineSnapshot(`"Planche needs a base first: 30 push-ups, 10 dips. Your plan trains the push-up ladder and the dip ladder until then."`);
    expect(one('C6', ctxOf([], { plan: planOf(), planLadders: ['row_ladder'] })).message).toMatch(/Once you can do that, it joins your plan\.$/);
  });
  it('a foundation that is met drops out of the sentence and brings back a dismissed card', () => {
    const t = [caliSession('2026-12-01', 'test', [test('t_push_up', 31)])];
    expect(one('C6', ctxOf(t, { plan: planOf() })).message).toContain('base first: 10 dips.');
    expect(one('C6', ctxOf(t, { plan: planOf() })).fingerprint).not.toBe(one('C6', ctxOf([], { plan: planOf() })).fingerprint);
  });
  it('is quiet without a plan, without a goal skill, with the base met, after your own OK, or once you train it', () => {
    expect(run('C6', ctxOf([]))).toEqual([]);
    expect(run('C6', ctxOf([], { plan: planOf({ goalId: 'muscle' }) }))).toEqual([]);
    expect(run('C6', ctxOf([caliSession('2026-12-01', 'test', [test('t_push_up', 31), test('t_dip', 12)])], { plan: planOf() }))).toEqual([]);
    expect(run('C6', ctxOf([], { plan: planOf(), overrides: { planche_ladder: '2026-12-01T10:00:00+05:30' } }))).toEqual([]);
    expect(run('C6', ctxOf([caliSession('2026-12-10', 'skill', [hold('tuck_planche', [6, 6, 6])])], { plan: planOf() }))).toEqual([]);
  });
});

describe('C7 retest due, C8 block finished', () => {
  const tested = (d: string) => [caliSession(d as IsoDate, 'test', [test('t_push_up', 12)])];
  it('C7 fires 28 days after a test, or once the fourth week of the block has passed', () => {
    expect(one('C7', ctxOf(tested('2026-11-22')))).toMatchObject({ priority: 4, message: 'Time to retest. It takes about 20 minutes and updates your steps.', link: { type: 'test' } });
    const block = planOf({ blockStartedOn: '2026-11-30' }); // week 4 is 21 to 27 December
    expect(run('C7', ctxOf(tested('2026-12-02'), { plan: block, today: '2026-12-27' }))).toEqual([]);
    expect(run('C7', ctxOf(tested('2026-12-02'), { plan: block, today: '2026-12-28' }))).toHaveLength(1);
    expect(run('C7', ctxOf(tested('2026-12-23'), { plan: block, today: '2026-12-28' }))).toEqual([]);
  });
  it('C7 is quiet before a first test, while testing and with the reminder off', () => {
    expect(run('C7', ctxOf([]))).toEqual([]);
    expect(run('C7', ctxOf(tested('2026-11-01'), { testing: true }))).toEqual([]);
    expect(run('C7', ctxOf(tested('2026-11-01'), { retest: 'off' }))).toEqual([]);
  });
  it('C8 fires after week 4 with a Start button, not during it', () => {
    expect(run('C8', ctxOf([], { plan: planOf(), today: '2026-12-27' }))).toEqual([]);
    expect(one('C8', ctxOf([], { plan: planOf({ blockNumber: 2 }), today: '2026-12-28' }))).toMatchObject({ priority: 4, message: 'Block 2 done. Start block 3?', action: 'start_block', targetId: 'plan' });
  });
});

describe('C9 skill practice too rare', () => {
  const p = () => planOf({ goalId: 'handstand' });
  const weeks = (skill: string[]) => [
    ...['2026-12-01', '2026-12-08', '2026-12-15'].map((d) => caliSession(d as IsoDate, 'push', [reps('push_up', [8, 8])])),
    ...skill.map((d) => caliSession(d as IsoDate, 'skill', [hold('chest_to_wall_handstand', [20, 20, 20])])),
  ];
  const today: IsoDate = '2026-12-16';
  it('fires after two weeks with fewer than two skill days each', () => {
    const f = one('C9', ctxOf(weeks(['2026-12-02', '2026-12-09']), { plan: p(), today }));
    expect(f.message).toBe('Handstands improve with short, frequent practice. Add a 10-minute skill session on a rest day.');
    expect(one('C9', ctxOf(weeks(['2026-12-02']), { plan: { ...p(), skillPractice: true }, today })).message).toContain('Your plan offers');
  });
  it('is quiet with one good week, in weeks off, with a new plan or while the skill is locked', () => {
    expect(run('C9', ctxOf(weeks(['2026-12-02', '2026-12-04', '2026-12-09']), { plan: p(), today }))).toEqual([]);
    expect(run('C9', ctxOf([], { plan: p(), today }))).toEqual([]);
    expect(run('C9', ctxOf(weeks([]), { plan: { ...p(), createdAt: '2026-12-10T10:00:00+05:30' }, today }))).toEqual([]);
    expect(run('C9', ctxOf(weeks([]), { plan: planOf(), today }))).toEqual([]);
  });
});

describe('C10 big jump in volume', () => {
  const week = (monday: string, sets: number) => caliSession(monday as IsoDate, 'push', [reps('push_up', Array.from({ length: sets }, () => 8))]);
  const base = () => [week('2026-11-16', 16), week('2026-11-23', 16), week('2026-11-30', 16), week('2026-12-07', 16)];
  it('fires over 30% more than the four weeks before, from 20 sets', () => {
    const f = one('C10', ctxOf([...base(), week('2026-12-15', 22)]));
    expect(f.priority).toBe(3);
    expect(f.message).toBe('You did 22 sets this week, up from about 16. Tendons adapt slower than muscles; keep next week closer to 16.');
  });
  it('is quiet for a small rise, under 20 sets, and before you have four weeks to compare with', () => {
    expect(run('C10', ctxOf([...base(), week('2026-12-15', 20)]))).toEqual([]);
    expect(run('C10', ctxOf([...['2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07'].map((d) => week(d, 8)), week('2026-12-15', 19)]))).toEqual([]);
    expect(run('C10', ctxOf([week('2026-12-07', 16), week('2026-12-15', 30)]))).toEqual([]);
  });
  it('greasing the groove does not count', () => {
    const groove = Array.from({ length: 12 }, (_, i) => gtg('pull_up', `2026-12-16T${String(8 + i).padStart(2, '0')}:00`, 3));
    expect(run('C10', ctxOf([...base(), week('2026-12-15', 18), ...groove]))).toEqual([]);
  });
});

describe('C11 missed plan sessions', () => {
  const done = (dates: string[]) => dates.map((d) => caliSession(d as IsoDate, 'push', [reps('push_up', [8, 8])], { plan: { planId: 'plan', planSessionKey: 'A' } }));
  const today: IsoDate = '2026-12-21'; // weeks of 7 and 14 December
  it('two weeks running: offers a plan you would keep', () => {
    expect(one('C11', ctxOf(done(['2026-12-08', '2026-12-15']), { plan: planOf(), today }))).toMatchObject({
      priority: 4, action: 'change_plan', days: 2, message: "You've done 1 of 4 planned sessions for two weeks. Want a 2-day plan instead?",
    });
    expect(one('C11', ctxOf(done(['2026-12-08', '2026-12-09', '2026-12-15']), { plan: planOf({ daysPerWeek: 5 }), today })).message).toBe("You've done 2 and 1 of 5 planned sessions in the last two weeks. Want a 3-day plan instead?");
  });
  it('is quiet with one good week, with a plan that is too new, and never for a two-day plan', () => {
    expect(run('C11', ctxOf(done(['2026-12-08', '2026-12-09', '2026-12-15']), { plan: planOf(), today }))).toEqual([]);
    expect(run('C11', ctxOf([], { plan: planOf({ createdAt: '2026-12-09T10:00:00+05:30' }), today }))).toEqual([]);
    expect(run('C11', ctxOf([], { plan: planOf({ daysPerWeek: 2 }), today }))).toEqual([]);
    expect(run('C11', ctxOf([]))).toEqual([]);
  });
});

describe('C12 welcome back', () => {
  const open = (o: Partial<Session> = {}): Session => ({ ...rowsOf(caliSession(TODAY, 'push', [])).session, status: 'active', endedAt: null, ...o });
  it('the first workout after 10 days or more, on that workout', () => {
    const s = open();
    const f = one('C12', ctxOf(pushUps(['2026-12-10'], [8]), { open: s }));
    expect(f).toMatchObject({ targetId: s.id, priority: 5, message: "Welcome back. Today's targets match last time with one set fewer, to ease back in." });
    expect(one('C12', ctxOf(pushUps(['2026-11-10'], [8]), { open: s }))).toMatchObject({ link: { type: 'test' } });
  });
  it('is quiet after a shorter gap, on your first workout, in a test and with no workout open', () => {
    expect(run('C12', ctxOf(pushUps(['2026-12-11'], [8]), { open: open() }))).toEqual([]);
    expect(run('C12', ctxOf([], { open: open() }))).toEqual([]);
    expect(run('C12', ctxOf(pushUps(['2026-12-01'], [8]), { open: open({ caliFocus: 'test' }) }))).toEqual([]);
    expect(run('C12', ctxOf(pushUps(['2026-12-01'], [8])))).toEqual([]);
  });
});

describe('every sentence (CA-28)', () => {
  const t = CALI_TEMPLATES;
  const all = [
    t.C1({ exercise: 'Push-up', sets: 3, value: 15, seconds: false, window: 'in your last 2 sessions', next: 'diamond push-ups' }),
    t.C1({ exercise: 'Hollow hold', sets: 3, value: 30, seconds: true, window: 'in 2 of your last 3 sessions', next: 'ab wheel rollouts' }),
    t.C3({ exercise: 'Pull-up', score: 6, seconds: false, weeks: 3, tips: [CALI_TIPS.negative, CALI_TIPS.gtg, CALI_TIPS.swap('negative pull-ups')] }),
    t.C3({ exercise: 'Tuck L-sit', score: 12, seconds: true, weeks: 2, tips: [CALI_TIPS.rest, CALI_TIPS.gtg] }),
    t.C3({ exercise: 'Archer row', score: 1, seconds: false, weeks: 2, tips: [CALI_TIPS.rest] }),
    t.C4({ exercise: 'Archer push-up', min: 5, seconds: false, scores: [3, 4], previous: 'pseudo planche push-ups' }),
    t.C5({ where: 'right wrist', exercise: 'push-ups', after: true, instead: 'incline push-ups', lessWrist: true }),
    t.C5({ where: 'left elbow', exercise: 'pull-ups', after: false, instead: 'dead hang', lessWrist: false }),
    t.C5({ where: 'shoulder', exercise: 'dips', after: true, instead: null, lessWrist: false }),
    t.C5({ where: 'shoulder', exercise: 'dips', after: false, instead: null, lessWrist: false }),
    t.C6({ skill: 'Planche', missing: ['30 push-ups', '10 dips'], support: ['the push-up ladder', 'the dip ladder'] }),
    t.C6({ skill: 'Back lever', missing: ['5 strict pull-ups'], support: [] }),
    t.C7(),
    t.C8({ block: 1 }),
    t.C9({ skills: 'Handstands', hasPractice: false }),
    t.C9({ skills: 'L-sits', hasPractice: true }),
    t.C10({ sets: 34, avg: 22 }),
    t.C11({ done: [1, 1], planned: 4, smaller: 2 }),
    t.C11({ done: [0, 2], planned: 5, smaller: 3 }),
    t.C12({ long: false }),
    t.C12({ long: true }),
  ];
  it('reads like this', () => expect(all).toMatchSnapshot());
  it('no exclamation marks, no diagnosis, no "push through", and pain always says where to get it checked', () => {
    for (const m of all) expect(m).not.toMatch(/!|tear|strain|sprain|tendin|arthritis|diagnos|push through/i);
    for (const m of all.filter((x) => x.startsWith('You marked'))) expect(m.endsWith(GET_IT_CHECKED)).toBe(true);
  });
});

describe('one list for both sides', () => {
  const row = (id: string, ruleId: string, priority: number, o: Partial<Suggestion> = {}): Suggestion => ({ id, ruleId, targetId: id, priority, message: id, why: [], fingerprint: id, createdAt: '2026-12-20T10:00:00+05:30', ...o });
  it('three cards at most: sharp pain, then a sore movement, then the most useful of gym and calisthenics', () => {
    const rowsAll = [row('g1', 'G1', 3), row('c7', 'C7', 4), row('c1', 'C1', 2), row('c5', 'C5', 1), row('s1', 'S1', 1, { createdAt: '2026-12-20T09:00:00+05:30' }), row('c12', 'C12', 5), row('p1', 'P1', 2)];
    expect(homeSuggestions(rowsAll, TODAY).map((s) => s.id)).toEqual(['s1', 'c5', 'c1']);
    expect(homeSuggestions([row('c12', 'C12', 5)], TODAY)).toEqual([]);
  });
  it('one card for one sore spot, and dismissing it does not bring up the next', () => {
    const a = row('a', 'C5', 1, { group: 'pain:joint:wrist' });
    const b = row('b', 'C5', 1, { group: 'pain:joint:wrist', lead: true });
    const c = row('c', 'C5', 1, { group: 'pain:joint:elbow' });
    expect(homeSuggestions([a, b, c], TODAY).map((s) => s.id)).toEqual(['b', 'c']);
    expect(homeSuggestions([a, { ...b, dismissedUntil: '2027-01-03' }, c], TODAY).map((s) => s.id)).toEqual(['c']);
  });
  it('dismissed for 14 days while nothing changed; back at once when it got worse', () => {
    const f = (fingerprint: string): Finding => ({ ruleId: 'C3', targetId: 'push_up_ladder', exerciseId: 'push_up', priority: 3, message: 'm', why: [], fingerprint });
    const old = [row('C3:push_up_ladder', 'C3', 3, { exerciseId: 'push_up', fingerprint: 'x', dismissedUntil: '2027-01-03' })];
    expect(mergeSuggestions(old, [f('x')], ['C3'], { exerciseIds: [] }, 'now').put[0].dismissedUntil).toBe('2027-01-03');
    expect(mergeSuggestions(old, [f('y')], ['C3'], { exerciseIds: [] }, 'now').put[0].dismissedUntil).toBeUndefined();
  });
  it('a calisthenics card that no longer holds goes away, whatever exercise was just trained; a gym one only for its own', () => {
    const rowsAll = [row('C1:l', 'C1', 2, { exerciseId: 'push_up' }), row('G1:bench', 'G1', 3, { exerciseId: 'bench' })];
    expect(mergeSuggestions(rowsAll, [], ['C1', 'G1'], { exerciseIds: ['squat'] }, 'now').remove).toEqual(['C1:l']);
  });
});

describe('gym rules read gym workouts only', () => {
  it('a history with no calisthenics is the very same object', () => {
    const c = ctxOf([]);
    const gymOnlyHistory = { ...c.history, sessions: [{ id: 'g', date: TODAY, day: 'push' as const, isDeload: false }] };
    expect(gymHistory(gymOnlyHistory)).toBe(gymOnlyHistory);
  });
  it('calisthenics entries, records and pain are left out; weekly sets still count both', () => {
    const s = caliSession('2026-12-18', 'push', [reps('push_up', [10, 10])]);
    const c = ctxOf([s], { pain: [pain({ sessionId: s.id })] });
    const h = gymHistory(c.history);
    expect([h.entries, h.sessions, h.pain, [...h.statsByExercise]]).toEqual([[], [], [], []]);
    expect(h.stats).toBe(c.history.stats);
    // Pain twice running on a calisthenics exercise is C5's card, not "go lighter" from the gym side.
    const twice = [s, caliSession('2026-12-19', 'push', [reps('push_up', [10, 10])])];
    const marks = twice.map((x, i) => pain({ id: `m${i}`, sessionId: x.id, entryId: rows(x).entries[0].id }));
    expect(runRules(ALL_RULES, ctxOf(twice, { pain: marks }), ['S3'])).toEqual([]);
  });
  it('without calisthenics data the calisthenics rules say nothing', () => {
    const c = { ...ctxOf(pushUps(LAST4, [10, 10, 10, 10])), cali: null };
    expect(runRules(ALL_RULES, c).filter((f) => /^C\d/.test(f.ruleId))).toEqual([]);
  });
});
