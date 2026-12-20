import { describe, expect, it } from 'vitest';
import { SEED } from '@/data/seed';
import { addDays } from '@/domain/chart';
import { DEFAULT_GYM } from '@/domain/loads';
import { exerciseRowSuggestion, exerciseSuggestions, homeSuggestions, isSnoozed, mergeSuggestions, runRules, snoozeUntil, type HistoryIndex, type RuleContext } from '@/domain/rules/engine';
import { ALL_RULES, RULES_BY_ID } from '@/domain/rules/registry';
import { F1, G1, G2, I1 } from '@/domain/rules/progress';
import { S1, S2, S3 } from '@/domain/rules/safety';
import type { PastEntry } from '@/domain/rules/types';
import type { EntryStat, FeltMark, MuscleId, PainMark, Suggestion } from '@/types';

const exercises = new Map(SEED.exercises.map((e) => [e.id, e]));
const BENCH = 'barbell_bench_press';
const ROW = 'barbell_row';
const today = '2026-11-12';
const muscleName = (id: MuscleId) => SEED.muscleRegions.find((r) => r.id === id)?.label ?? id;

let n = 0;
const stat = (exerciseId: string, date: string, e1rm: number | null, o: Partial<EntryStat> = {}): EntryStat => ({
  entryId: `en${++n}`, exerciseId, date, workingSets: 3, topLoadKg: 60, bestE1rm: e1rm, volumeKg: 1800, bestReps: 10, repsBySet: [10, 10, 10], bestRepsByLoad: {}, prFlags: [], ...o,
});
const pain = (o: Partial<PainMark> & Pick<PainMark, 'createdAt'>): PainMark => ({ id: `p${++n}`, sessionId: `s${n}`, entryId: null, kind: 'joint', locationId: 'knee', side: 'l', severity: 2, ...o });

function ctxOf(h: Partial<HistoryIndex> & { stats?: EntryStat[] }, extra: Partial<RuleContext> = {}): RuleContext {
  const stats = h.stats ?? [];
  const byEx = new Map<string, EntryStat[]>();
  for (const s of [...stats].sort((a, b) => (a.date < b.date ? -1 : 1))) byEx.set(s.exerciseId, [...(byEx.get(s.exerciseId) ?? []), s]);
  const entries = h.entries ?? stats.map((s) => ({ id: s.entryId, sessionId: `ses-${s.entryId}`, exerciseId: s.exerciseId, date: s.date }));
  return {
    today,
    exercises,
    regions: SEED.muscleRegions,
    history: { stats, statsByExercise: byEx, sessions: [], entries, felt: [], pain: [], logs: [], past: new Map(), ...h },
    gym: DEFAULT_GYM,
    stackSteps: new Map(),
    settings: {},
    profile: null,
    labels: { muscle: muscleName },
    focus: null,
    ...extra,
  };
}
const find = (rule: { evaluate: (c: RuleContext) => ReturnType<typeof S1.evaluate> }, ctx: RuleContext) => rule.evaluate(ctx);

describe('registry', () => {
  it('has the 17 gym rules in spec order, then the 11 calisthenics ones, once each', () => {
    expect(ALL_RULES.map((r) => r.id)).toEqual(['S1', 'S2', 'S3', 'P1', 'P2', 'P3', 'P4', 'P5', 'G1', 'G2', 'W1', 'W2', 'W3', 'W4', 'F1', 'B1', 'I1', 'C1', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'C9', 'C10', 'C11', 'C12']);
    expect(RULES_BY_ID.size).toBe(28);
  });
  it('every rule is implemented', () => {
    expect(ALL_RULES.filter((r) => !r.implemented)).toEqual([]);
  });
  it('runRules runs only the rules asked for and puts safety first', () => {
    const ctx = ctxOf({ pain: [pain({ createdAt: `${today}T18:00:00+05:30`, severity: 3 })], stats: [stat(BENCH, '2026-11-10', 80, { prFlags: ['e1rm'] })] });
    expect(runRules(ALL_RULES, ctx).map((f) => f.ruleId)).toEqual(['S1', 'I1']);
    expect(runRules(ALL_RULES, ctx, ['I1']).map((f) => f.ruleId)).toEqual(['I1']);
  });
});

describe('S1 sharp pain or red flag', () => {
  const session = (o: Partial<PainMark>) => ctxOf({ pain: [pain({ createdAt: `${today}T18:00:00+05:30`, ...o })] });
  it('fires for severity 3, and for tingling at any severity, on the day it was marked', () => {
    expect(find(S1, session({ severity: 3 }))).toHaveLength(1);
    expect(find(S1, session({ severity: 1, type: 'tingling' }))).toHaveLength(1);
  });
  it('does not fire for mild or moderate pain, or for sharp pain from an earlier day', () => {
    expect(find(S1, session({ severity: 2 }))).toHaveLength(0);
    expect(find(S1, ctxOf({ pain: [pain({ createdAt: '2026-11-10T18:00:00+05:30', severity: 3 })] }))).toHaveLength(0);
  });
  it('names the place and the exercise, tells you to stop, points to a professional and never names a diagnosis', () => {
    const s = stat(BENCH, '2026-11-12', 80);
    const ctx = ctxOf({ stats: [s], pain: [pain({ createdAt: `${today}T18:00:00+05:30`, severity: 3, kind: 'joint', locationId: 'shoulder', side: 'l', entryId: s.entryId })] });
    const [f] = find(S1, ctx);
    expect(f.priority).toBe(1);
    expect(f.message).toMatchInlineSnapshot(`"Sharp pain, left shoulder, Barbell Bench Press. Stop this exercise today. If it lasts or limits movement, get it checked by a doctor or physiotherapist."`);
    expect(f.message).not.toMatch(/tear|strain|sprain|tendin|arthritis|diagnos/i);
  });
});

describe('S2 recurring pain', () => {
  const marks = (days: number[], o: Partial<PainMark> = {}) => days.map((d) => pain({ createdAt: `${addDays(today, -d)}T18:00:00+05:30`, ...o }));
  it('fires when the same spot hurt in 3 workouts within 14 days', () => {
    const [f] = find(S2, ctxOf({ pain: marks([1, 5, 9], { locationId: 'knee', side: 'r' }) }));
    expect(f.message).toMatchInlineSnapshot(`"Right knee pain in 3 workouts in the last 2 weeks. Pause exercises that load it, and see a physiotherapist or doctor if it keeps coming back."`);
  });
  it('does not fire for 2 workouts, for marks older than 14 days, or for 3 marks in one workout', () => {
    expect(find(S2, ctxOf({ pain: marks([1, 5]) }))).toHaveLength(0);
    expect(find(S2, ctxOf({ pain: marks([1, 5, 20]) }))).toHaveLength(0);
    expect(find(S2, ctxOf({ pain: marks([1, 1, 1]).map((m) => ({ ...m, sessionId: 'same' })) }))).toHaveLength(0);
  });
  it('a different side is a different spot', () => {
    const mixed = [...marks([1], { side: 'l' }), ...marks([5], { side: 'r' }), ...marks([9], { side: 'l' })];
    expect(find(S2, ctxOf({ pain: mixed }))).toHaveLength(0);
  });
  it('a fourth workout changes the fingerprint so a dismissed card returns', () => {
    const three = find(S2, ctxOf({ pain: marks([1, 5, 9]) }))[0];
    const four = find(S2, ctxOf({ pain: marks([1, 3, 5, 9]) }))[0];
    expect(three.fingerprint).not.toBe(four.fingerprint);
  });
});

describe('S3 pain on the same exercise twice in a row', () => {
  const two = (key: Partial<PainMark> = {}, extraStats: EntryStat[] = []) => {
    const a = stat(BENCH, '2026-11-05', 80, { topLoadKg: 60 });
    const b = stat(BENCH, '2026-11-10', 80, { topLoadKg: 60 });
    return ctxOf({ stats: [a, b, ...extraStats], pain: [pain({ entryId: a.entryId, createdAt: '2026-11-05T18:00:00+05:30', ...key }), pain({ entryId: b.entryId, createdAt: '2026-11-10T18:00:00+05:30', ...key })] });
  };
  it('fires, cuts the load 15% to a weight you can load, and offers a swap that spares the joint', () => {
    const [f] = find(S3, two({ kind: 'joint', locationId: 'elbow', side: 'r' }));
    expect(f.target?.weightKg).toBe(50); // 60 x 0.85 = 51 -> 50
    expect(f.message).toContain('Right elbow pain on Barbell Bench Press twice in a row. Try 50 kg instead of 60 kg');
    expect(f.why.map((w) => w.label)).toContain('Swaps');
    expect(f.message).toContain('get it checked');
  });
  it('does not fire for one painful workout, or when the two painful workouts hurt in different places', () => {
    const a = stat(BENCH, '2026-11-05', 80);
    const b = stat(BENCH, '2026-11-10', 80);
    const one = ctxOf({ stats: [a, b], pain: [pain({ entryId: b.entryId, createdAt: '2026-11-10T18:00:00+05:30' })] });
    expect(find(S3, one)).toHaveLength(0);
    const different = ctxOf({ stats: [a, b], pain: [pain({ entryId: a.entryId, locationId: 'elbow', createdAt: '2026-11-05T18:00:00+05:30' }), pain({ entryId: b.entryId, locationId: 'shoulder', createdAt: '2026-11-10T18:00:00+05:30' })] });
    expect(find(S3, different)).toHaveLength(0);
  });
  it('a third painful workout in a row changes the fingerprint', () => {
    const a = stat(BENCH, '2026-11-01', 80);
    const b = stat(BENCH, '2026-11-05', 80);
    const c = stat(BENCH, '2026-11-10', 80);
    const mark = (e: EntryStat, d: string) => pain({ entryId: e.entryId, createdAt: `${d}T18:00:00+05:30` });
    const two2 = find(S3, ctxOf({ stats: [a, b, c], pain: [mark(b, '2026-11-05'), mark(c, '2026-11-10')] }))[0];
    const three = find(S3, ctxOf({ stats: [a, b, c], pain: [mark(a, '2026-11-01'), mark(b, '2026-11-05'), mark(c, '2026-11-10')] }))[0];
    expect(two2.fingerprint).not.toBe(three.fingerprint);
    expect(three.message).toContain('3 times in a row');
  });
  it('only looks at the exercises asked for', () => {
    expect(find(S3, { ...two(), focus: [ROW] })).toHaveLength(0);
    expect(find(S3, { ...two(), focus: [BENCH] })).toHaveLength(1);
  });
});

describe('G1 stalled', () => {
  const flat = (n2: number, id = BENCH) => Array.from({ length: n2 }, (_, i) => stat(id, `2026-10-${String(1 + i * 5).padStart(2, '0')}`, 80));
  it('fires after 4 flat sessions with no record, starting at step 1 when the muscle is under target', () => {
    const [f] = find(G1, ctxOf({ stats: flat(4) }));
    expect(f.priority).toBe(3);
    expect(f.message).toContain('flat for 4 sessions');
    expect(f.message).toContain('Step 1: add a 4th set');
  });
  it('fires for a dropping line too, and moves on to step 2 and step 3 as the stall goes on', () => {
    expect(find(G1, ctxOf({ stats: [85, 83, 81, 79].map((v, i) => stat(BENCH, `2026-10-${String(1 + i * 5).padStart(2, '0')}`, v)) }))[0].message).toContain('dropping');
    expect(find(G1, ctxOf({ stats: flat(7) }))[0].message).toContain('Step 2');
    expect(find(G1, ctxOf({ stats: flat(10) }))[0].message).toContain('Step 3');
  });
  it('does not fire with fewer than 4 sessions, while improving, or after a record in the last 4', () => {
    expect(find(G1, ctxOf({ stats: flat(3) }))).toHaveLength(0);
    expect(find(G1, ctxOf({ stats: [70, 74, 78, 82].map((v, i) => stat(BENCH, `2026-10-${String(1 + i * 5).padStart(2, '0')}`, v)) }))).toHaveLength(0);
    const withPr = flat(4);
    withPr[2] = { ...withPr[2], prFlags: ['e1rm'] };
    expect(find(G1, ctxOf({ stats: withPr }))).toHaveLength(0);
  });
  it('a longer stall changes the fingerprint', () => {
    expect(find(G1, ctxOf({ stats: flat(4) }))[0].fingerprint).not.toBe(find(G1, ctxOf({ stats: flat(5) }))[0].fingerprint);
  });
});

describe('G2 deload due', () => {
  const session = (date: string, isDeload = false) => ({ id: `s${++n}`, date, day: 'push' as const, isDeload });
  it('fires after 6 weeks with no light week, and carries the deload action', () => {
    const [f] = find(G2, ctxOf({ sessions: [session('2026-09-20'), session('2026-11-10')] }));
    expect(f.message).toContain('7 weeks since a light week');
    expect(f.action).toBe('deload');
  });
  it('fires when 3 lifts dropped this week, and when pain was marked in 2 workouts this week', () => {
    const drop = (id: string) => [stat(id, '2026-11-03', 100), stat(id, '2026-11-10', 90)];
    const stats = [...drop(BENCH), ...drop(ROW), ...drop('barbell_squat')];
    expect(find(G2, ctxOf({ stats, sessions: [session('2026-11-01'), session('2026-11-10')] }))[0].message).toContain('3 lifts dropped this week');
    const hurt = [pain({ createdAt: '2026-11-10T18:00:00+05:30' }), pain({ createdAt: '2026-11-11T18:00:00+05:30' })];
    expect(find(G2, ctxOf({ pain: hurt, sessions: [session('2026-11-01'), session('2026-11-10')] }))[0].message).toContain('Pain marked in 2 workouts this week');
  });
  it('does not fire early in a block, with only 2 dropped lifts, during a deload, or after you accepted one', () => {
    expect(find(G2, ctxOf({ sessions: [session('2026-10-20'), session('2026-11-10')] }))).toHaveLength(0);
    const two = [stat(BENCH, '2026-11-03', 100), stat(BENCH, '2026-11-10', 90), stat(ROW, '2026-11-03', 100), stat(ROW, '2026-11-10', 90)];
    expect(find(G2, ctxOf({ stats: two, sessions: [session('2026-11-01')] }))).toHaveLength(0);
    expect(find(G2, ctxOf({ sessions: [session('2026-09-01'), session('2026-11-09', true)] }))).toHaveLength(0);
    expect(find(G2, { ...ctxOf({ sessions: [session('2026-09-01')] }), settings: { deloadUntil: '2026-11-14' } })).toHaveLength(0);
    expect(find(G2, ctxOf({ sessions: [] }))).toHaveLength(0);
  });
  it('a recent light week resets the 6-week clock', () => {
    expect(find(G2, ctxOf({ sessions: [session('2026-09-01'), session('2026-10-20', true), session('2026-11-10')] }))).toHaveLength(0);
  });
});

describe('F1 felt mismatch', () => {
  const feltFor = (entryId: string, map: Partial<Record<MuscleId, 1 | 2>>, source: FeltMark['source'] = 'edited'): FeltMark[] =>
    Object.entries(map).map(([muscleId, level]) => ({ entryId, muscleId: muscleId as MuscleId, level: level as 1 | 2, source }));
  const history = (maps: Partial<Record<MuscleId, 1 | 2>>[], source: FeltMark['source'] = 'edited') => {
    const stats = maps.map((_, i) => stat(BENCH, `2026-11-0${i + 2}`, 80));
    return ctxOf({ stats, felt: maps.flatMap((m, i) => feltFor(stats[i].entryId, m, source)) });
  };
  it('fires when a main muscle is light or missing in 2 of 3 workouts while another is strong in 2 of 3', () => {
    const [f] = find(F1, history([{ delt_front: 2, chest_lower: 1 }, { delt_front: 2 }, { delt_front: 2, chest_lower: 2 }]));
    expect(f.message).toContain('On Barbell Bench Press you mostly feel front delts, not');
    expect(f.priority).toBe(4);
  });
  it('does not fire when the main muscles are felt, when the other muscle is only felt once, or when the maps were not edited', () => {
    expect(find(F1, history([{ chest_lower: 2, chest_upper: 2, delt_front: 2 }, { chest_lower: 2, chest_upper: 2 }, { chest_lower: 2, chest_upper: 2 }]))).toHaveLength(0);
    expect(find(F1, history([{ delt_front: 2 }, { chest_lower: 1 }, { chest_lower: 1 }]))).toHaveLength(0);
    expect(find(F1, history([{ delt_front: 2 }, { delt_front: 2 }, { delt_front: 2 }], 'default'))).toHaveLength(0);
  });
});

describe('I1 new record', () => {
  it('fires for a record in the last 7 days, not for an older one or for none', () => {
    expect(find(I1, ctxOf({ stats: [stat(BENCH, '2026-11-10', 82.5, { prFlags: ['e1rm'] })] }))[0].message).toBe('New e1RM PR on Barbell Bench Press: 82.5 kg.');
    expect(find(I1, ctxOf({ stats: [stat(BENCH, '2026-10-20', 82.5, { prFlags: ['e1rm'] })] }))).toHaveLength(0);
    expect(find(I1, ctxOf({ stats: [stat(BENCH, '2026-11-10', 82.5)] }))).toHaveLength(0);
  });
});

describe('P rules', () => {
  const past = (date: string, sets: [number, number][]): PastEntry => ({ date, sets: sets.map(([weightKg, reps], i) => ({ type: 'working' as const, weightKg, reps, order: i + 1 })) });
  it('the rule whose id matches computeTarget reports the target, the others stay quiet', () => {
    const ctx = ctxOf({ stats: [stat(BENCH, '2026-11-10', 80)], past: new Map([[BENCH, [past('2026-11-10', [[60, 10], [60, 10], [60, 10]]), past('2026-11-05', [[60, 9]])]]]) });
    const ids = runRules(ALL_RULES, ctx, ['P1', 'P2', 'P3', 'P4', 'P5']).map((f) => f.ruleId);
    expect(ids).toEqual(['P1']);
    expect(runRules(ALL_RULES, ctx, ['P1'])[0].target?.weightKg).toBe(62.5);
  });
});

describe('storing, dismissing and snoozing', () => {
  const now = `${today}T12:00:00+05:30`;
  const finding = (fp: string, ruleId = 'S2' as const) => ({ ruleId, targetId: 'knee', priority: 1 as const, message: 'm', why: [], fingerprint: fp });
  const row = (o: Partial<Suggestion>): Suggestion => ({ id: 'S2:knee', ruleId: 'S2', targetId: 'knee', priority: 1, message: 'm', why: [], fingerprint: 'a', createdAt: '2026-11-01T10:00:00+05:30', ...o });

  it('a dismissed finding does not reappear for 14 days while its fingerprint is the same', () => {
    const dismissed = row({ dismissedUntil: snoozeUntil('S2', '2026-11-12') });
    expect(dismissed.dismissedUntil).toBe('2026-11-26');
    const merged = mergeSuggestions([dismissed], [finding('a')], ['S2'], { exerciseIds: null }, now);
    expect(merged.put[0].dismissedUntil).toBe('2026-11-26');
    expect(merged.put[0].createdAt).toBe('2026-11-01T10:00:00+05:30');
    expect(isSnoozed(merged.put[0], '2026-11-25')).toBe(true);
    expect(isSnoozed(merged.put[0], '2026-11-26')).toBe(false);
    expect(homeSuggestions(merged.put, '2026-11-20')).toHaveLength(0);
    expect(homeSuggestions(merged.put, '2026-11-26')).toHaveLength(1);
  });
  it('a changed fingerprint shows it again, as new', () => {
    const merged = mergeSuggestions([row({ dismissedUntil: '2026-11-26' })], [finding('b')], ['S2'], { exerciseIds: null }, now);
    expect(merged.put[0].dismissedUntil).toBeUndefined();
    expect(merged.put[0].createdAt).toBe(now);
    expect(homeSuggestions(merged.put, '2026-11-13')).toHaveLength(1);
  });
  it('S1 comes back the next day, other dismissals after 14 days', () => {
    expect(snoozeUntil('S1', '2026-11-12')).toBe('2026-11-13');
    expect(snoozeUntil('G1', '2026-11-12')).toBe('2026-11-26');
  });
  it('rows with no finding any more are removed, but only for rules that ran and exercises that were looked at', () => {
    const rows = [
      row({ id: 'S2:knee' }),
      row({ id: 'G1:a', ruleId: 'G1', targetId: 'a', exerciseId: 'a' }),
      row({ id: 'G1:b', ruleId: 'G1', targetId: 'b', exerciseId: 'b' }),
      row({ id: 'F1:a', ruleId: 'F1', targetId: 'a', exerciseId: 'a' }),
    ];
    const merged = mergeSuggestions(rows, [], ['S2', 'G1'], { exerciseIds: ['a'] }, now);
    expect(merged.remove.sort()).toEqual(['G1:a', 'S2:knee']);
  });
  it('Home shows at most 3, safety first, then priority, then newest, and never next targets or records', () => {
    const mk = (id: string, ruleId: string, priority: number, createdAt: string) => row({ id, ruleId, targetId: id, priority, createdAt });
    const rows = [
      mk('g1a', 'G1', 3, '2026-11-10T10:00:00+05:30'), mk('s2', 'S2', 1, '2026-11-01T10:00:00+05:30'), mk('g1b', 'G1', 3, '2026-11-11T10:00:00+05:30'),
      mk('g2', 'G2', 3, '2026-11-09T10:00:00+05:30'), mk('p1', 'P1', 2, '2026-11-12T10:00:00+05:30'), mk('i1', 'I1', 5, '2026-11-12T11:00:00+05:30'), mk('s1', 'S1', 1, '2026-11-12T09:00:00+05:30'),
    ];
    expect(homeSuggestions(rows, today).map((s) => s.id)).toEqual(['s1', 's2', 'g1b']);
  });
  it('an exercise row shows one finding, the most important; next targets and records are not among them', () => {
    const rows = [
      row({ id: 'G1:a', ruleId: 'G1', targetId: 'a', exerciseId: 'a', priority: 3 }),
      row({ id: 'S3:a', ruleId: 'S3', targetId: 'a', exerciseId: 'a', priority: 1 }),
      row({ id: 'P1:a', ruleId: 'P1', targetId: 'a', exerciseId: 'a', priority: 2 }),
      row({ id: 'I1:a', ruleId: 'I1', targetId: 'a', exerciseId: 'a', priority: 5 }),
    ];
    expect(exerciseRowSuggestion(rows, 'a', today)?.id).toBe('S3:a');
    expect(exerciseSuggestions(rows, 'a', today).map((s) => s.id)).toEqual(['S3:a', 'G1:a']);
  });
});
