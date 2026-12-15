import { describe, expect, it } from 'vitest';
import { SEED } from '@/data/seed';
import { weightRate } from '@/domain/bodytrend';
import { cleanProfileInput, formatPct, goalBand, goalRangeText, rateStatus, type Profile } from '@/domain/profile';
import { B1, W1, W2, W3, W4, fullWeek } from '@/domain/rules/weekly';
import { buildWeeklyReport, neighbourWeek, reportWeeks, type ReportInput } from '@/domain/weekly';
import { BENCH, CURL, FULL_WEEK_SETS, MONDAYS, ROW, SQUAT, TODAY, monthContext, monthFixture } from './fixtures/month';
import type { MuscleId } from '@/types';

const exById = new Map(SEED.exercises.map((e) => [e.id, e]));
const input = (over: Partial<ReportInput> = {}): ReportInput => {
  const { stats, sessions } = monthFixture();
  return { stats, sessions, pain: [], logs: [], exById, regions: SEED.muscleRegions, profile: null, suggestions: [], today: TODAY, ...over };
};

describe('weeks', () => {
  it('fullWeek: Monday to Sunday, counted back from the week today is in', () => {
    expect(fullWeek(TODAY, 1)).toEqual({ from: '2026-11-02', to: '2026-11-08', divisor: 1 });
    expect(fullWeek(TODAY, 3)).toEqual({ from: '2026-10-19', to: '2026-10-25', divisor: 1 });
    // a Monday and a Sunday both belong to their own week
    expect(fullWeek('2026-11-09', 1).from).toBe('2026-11-02');
    expect(fullWeek('2026-11-15', 1).from).toBe('2026-11-02');
  });
  it('reportWeeks lists every week from the first workout to this one, newest first, with a count', () => {
    const { sessions } = monthFixture();
    const w = reportWeeks(sessions, TODAY);
    expect(w.map((x) => x.weekStart)).toEqual(['2026-11-09', '2026-11-02', '2026-10-26', '2026-10-19']);
    expect(w.map((x) => x.sessions)).toEqual([2, 3, 3, 3]);
    expect(reportWeeks([], TODAY)).toEqual([{ weekStart: '2026-11-09', sessions: 0 }]);
  });
  it('neighbourWeek steps a week and never goes past this week', () => {
    expect(neighbourWeek('2026-11-02', -1, TODAY)).toBe('2026-10-26');
    expect(neighbourWeek('2026-11-02', 1, TODAY)).toBe('2026-11-09');
    expect(neighbourWeek('2026-11-09', 1, TODAY)).toBeNull();
  });
});

describe('the weekly report for a full week of the fixture month (worked out by hand)', () => {
  const r = buildWeeklyReport(input(), '2026-11-02');
  it('counts workouts by day type', () => {
    expect(r.weekEnd).toBe('2026-11-08');
    expect(r.isCurrent).toBe(false);
    expect(r.sessions).toEqual({ push: 1, pull: 1, legs: 1, other: 0, cali: 0, total: 3, deload: 0 });
  });
  it('has the exact effective sets for every one of the 23 regions', () => {
    expect(r.regions).toHaveLength(23);
    for (const row of r.regions) expect(row.sets, row.id).toBe(FULL_WEEK_SETS[row.id as MuscleId] ?? 0);
  });
  it('colours trained regions below their target pale and untrained ones grey', () => {
    for (const row of r.regions) expect(row.level, row.id).toBe(FULL_WEEK_SETS[row.id as MuscleId] ? 1 : 0);
    expect(r.levels.abs).toBe(0);
  });
  it('names the fastest-improving exercises: curl (+3.2% a week) then bench (+2.4%); flat and falling lifts are left out', () => {
    expect(r.fastest.map((f) => f.exerciseId)).toEqual([CURL, BENCH]);
    expect(r.fastest[0].pctPerWeek).toBeCloseTo((1 / 31) * 100, 3);
    expect(r.fastest[1].pctPerWeek).toBeCloseTo((2 / 82) * 100, 3);
    expect(r.fastest.map((f) => f.exerciseId)).not.toContain(ROW);
    expect(r.fastest.map((f) => f.exerciseId)).not.toContain(SQUAT);
  });
  it('lists the records set that week, newest first', () => {
    expect(r.prs.map((p) => `${p.exerciseId} ${p.date}`)).toEqual([`${CURL} 2026-11-03`, `${BENCH} 2026-11-02`]);
  });
});

describe('the week in progress', () => {
  it('only counts what has been done so far', () => {
    const r = buildWeeklyReport(input(), '2026-11-09');
    expect(r.isCurrent).toBe(true);
    expect(r.sessions).toMatchObject({ push: 1, pull: 1, legs: 0, total: 2 });
    expect(r.regions.find((x) => x.id === 'quads')?.sets).toBe(0);
    expect(r.regions.find((x) => x.id === 'biceps')?.sets).toBe(4.5);
    expect(r.levels.quads).toBe(0);
  });
  it('a week with no workouts is an empty report, not an error', () => {
    const r = buildWeeklyReport(input(), '2026-10-12');
    expect(r.sessions.total).toBe(0);
    expect(r.regions.every((x) => x.sets === 0)).toBe(true);
    expect(r.fastest).toEqual([]);
  });
  it('findings and stalled lifts describe now, so they show for this week and last week only', () => {
    const suggestions = [
      { id: 'W1:lats', ruleId: 'W1', targetId: 'lats', priority: 4, message: 'm', why: [], fingerprint: 'f', createdAt: '2026-11-09T09:00:00+05:30' },
      { id: 'G1:x', ruleId: 'G1', targetId: 'x', exerciseId: 'x', priority: 3, message: 'm', why: [], fingerprint: 'f', createdAt: '2026-11-09T09:00:00+05:30' },
      { id: 'P1:x', ruleId: 'P1', targetId: 'x', exerciseId: 'x', priority: 2, message: 'm', why: [], fingerprint: 'f', createdAt: '2026-11-09T09:00:00+05:30' },
    ];
    const now = buildWeeklyReport(input({ suggestions }), '2026-11-09');
    expect(now.findings.map((f) => f.id)).toEqual(['W1:lats']);
    expect(now.stalled).toEqual(['x']);
    expect(buildWeeklyReport(input({ suggestions }), '2026-11-02').findings).toHaveLength(1);
    expect(buildWeeklyReport(input({ suggestions }), '2026-10-26').findings).toEqual([]);
    expect(buildWeeklyReport(input({ suggestions }), '2026-10-26').stalled).toEqual([]);
  });
  it('pain marks and the body weight trend come with it', () => {
    const pain = [
      { id: 'p1', sessionId: 's', entryId: null, kind: 'joint' as const, locationId: 'knee' as const, side: 'l' as const, severity: 2 as const, createdAt: '2026-11-04T18:00:00+05:30' },
      { id: 'p2', sessionId: 's', entryId: null, kind: 'joint' as const, locationId: 'knee' as const, side: 'l' as const, severity: 1 as const, createdAt: '2026-11-10T18:00:00+05:30' },
    ];
    const logs = ['2026-11-02', '2026-11-04', '2026-11-06'].map((date, i) => ({ id: `b${i}`, date, weightKg: 70 + i }));
    const r = buildWeeklyReport(input({ pain, logs, profile: { goal: 'gain', goalSetOn: '2026-10-01' } }), '2026-11-02');
    expect(r.pain.map((p) => p.id)).toEqual(['p1']);
    expect(r.weight.avg).toBeCloseTo(71, 6);
    expect(r.weight.goal).toBe('gain');
  });
});

describe('W1 under target', () => {
  const found = W1.evaluate(monthContext());
  it('suggests more sets for the three regions furthest below target last week, from your own exercises', () => {
    // last full week: mid back 3, lats 3 (ratio 0.3), then mid and lower chest 4 (0.4), the rest 0.4 or more; seed order breaks ties
    expect(found.map((f) => f.targetId)).toEqual(['upper_back', 'lats', 'chest_lower']);
    expect(found[1].message).toBe('Lats: 3 sets last week (target 10–20). Add 4 sets of Barbell Bent-Over Row on Pull day.');
    expect(found[2].message).toBe('Mid & lower chest: 4 sets last week (target 10–20). Add 4 sets of Barbell Bench Press on Push day.');
    expect(found[1].exerciseId).toBe(ROW);
  });
  it('adds between 2 and 4 sets: a small gap suggests 2', () => {
    const ctx = monthContext();
    const big = { ...ctx, regions: ctx.regions.filter((r) => r.id === 'lats').map((r) => ({ ...r, targetMin: 5, targetMax: 12 })) };
    expect(W1.evaluate(big).find((f) => f.targetId === 'lats')?.message).toContain('Add 2 sets');
  });
  it('is quiet when a region reached its target, when nothing was trained for 2 weeks, and for regions never trained as a main muscle', () => {
    const ctx = monthContext();
    const met = { ...ctx, regions: ctx.regions.map((r) => ({ ...r, targetMin: 1, targetMax: 20 })) };
    expect(W1.evaluate(met)).toEqual([]);
    expect(W1.evaluate(monthContext({ today: '2026-12-20' }))).toEqual([]);
    expect(found.map((f) => f.targetId)).not.toContain('calves');
  });
  it('a new week of sets changes the fingerprint so a dismissed card returns', () => {
    expect(W1.evaluate(monthContext({ today: '2026-11-16' }))[0].fingerprint).not.toBe(found[0].fingerprint);
  });
});

describe('W2 neglected', () => {
  it('flags regions with no sets for 10 days, naming the days', () => {
    // as of Tuesday 17 Nov the last leg day was 5 Nov: 12 days
    const f = W2.evaluate(monthContext({ today: '2026-11-17' }));
    expect(f.map((x) => x.targetId)).toEqual(['glutes', 'adductors', 'quads', 'hamstrings', 'calves']);
    expect(f[0].message).toBe('Glutes not trained in 12 days.');
  });
  it('boundary: 10 days flags, 9 days does not', () => {
    expect(W2.evaluate(monthContext({ today: '2026-11-15' })).map((x) => x.targetId)).toContain('quads'); // 5 Nov + 10
    expect(W2.evaluate(monthContext({ today: '2026-11-14' }))).toEqual([]);
  });
  it('stays quiet when you have not trained for 10 days at all (a break is not neglect), and for regions never trained', () => {
    expect(W2.evaluate(monthContext({ today: '2026-11-30' }))).toEqual([]);
    expect(W2.evaluate(monthContext({ today: '2026-11-17' })).map((x) => x.targetId)).not.toContain('tibialis');
  });
});

describe('W3 imbalance', () => {
  it('is quiet when push, pull, delts and legs are in proportion', () => {
    expect(W3.evaluate(monthContext())).toEqual([]);
  });
  it('fires for pull below 0.8 x push and for a skipped day when pull sessions stop', () => {
    const { stats, sessions } = monthFixture();
    const noPull = { stats: stats.filter((s) => !(s.date >= '2026-10-26' && (s.exerciseId === ROW || s.exerciseId === CURL))), sessions: sessions.filter((s) => !(s.day === 'pull' && s.date >= '2026-10-26')) };
    const f = W3.evaluate(monthContext(noPull));
    expect(f.map((x) => x.targetId)).toEqual(['push_pull', 'rear_front', 'days']);
    expect(f[0].message).toBe('Pull 0 sets vs push 8. Add a row or face pulls on Pull day.');
    expect(f[1].message).toBe('Rear delts 0 sets vs front delts 4. Add rear delt flies or face pulls.');
    expect(f[2].message).toBe('In the last 4 weeks: Legs 3, Push 3, Pull 1. Pull has been the one skipped.');
  });
  it('boundary: pull at exactly 0.8 x push is fine, a little below is not', () => {
    const base = monthFixture();
    // push 4 sets a week; make pull 3.2 vs 3.0: row 3 sets only (pull 3 < 3.2)
    const noCurl = { stats: base.stats.filter((s) => s.exerciseId !== CURL), sessions: base.sessions };
    expect(W3.evaluate(monthContext(noCurl)).map((x) => x.targetId)).toContain('push_pull');
    const exact = { stats: base.stats.map((s) => (s.exerciseId === CURL ? { ...s, workingSets: 0 } : s.exerciseId === BENCH ? { ...s, workingSets: 3.75 } : s)), sessions: base.sessions };
    expect(W3.evaluate(monthContext(exact)).map((x) => x.targetId)).not.toContain('push_pull'); // 3 = 0.8 x 3.75
  });
  it('needs both of the last 2 weeks to be off, not just one', () => {
    const { stats, sessions } = monthFixture();
    const onlyLastWeek = { stats: stats.filter((s) => !(s.date >= '2026-11-02' && s.date <= '2026-11-08' && (s.exerciseId === ROW || s.exerciseId === CURL))), sessions };
    expect(W3.evaluate(monthContext(onlyLastWeek)).map((x) => x.targetId)).not.toContain('push_pull');
  });
});

describe('W4 low frequency', () => {
  it('flags the regions furthest below target 3 weeks running that only get one day a week', () => {
    const f = W4.evaluate(monthContext());
    expect(f.map((x) => x.targetId)).toEqual(['upper_back', 'lats', 'chest_lower']);
    expect(f[1].message).toBe('Lats below target 3 weeks running with one day a week. Consider running Push Pull Legs twice a week.');
  });
  it('is quiet when one of the 3 weeks reached the target, or when the muscle got two days', () => {
    const { stats, sessions } = monthFixture();
    const extra = { stats: [...stats, { ...stats[0], entryId: 'x1', exerciseId: ROW, date: '2026-10-28', workingSets: 12 }], sessions };
    expect(W4.evaluate(monthContext(extra)).map((x) => x.targetId)).not.toContain('lats');
    const twoDays = { stats: [...stats, { ...stats[0], entryId: 'x2', exerciseId: ROW, date: '2026-11-06', workingSets: 3 }], sessions };
    expect(W4.evaluate(monthContext(twoDays)).map((x) => x.targetId)).not.toContain('lats');
  });
});

describe('B1 body weight rate', () => {
  const week = (endDate: string, kg: number) =>
    [0, 2, 4].map((back, i) => ({ id: `w${endDate}${i}`, date: new Date(Date.parse(`${endDate}T12:00:00Z`) - back * 86_400_000).toISOString().slice(0, 10), weightKg: kg }));
  /** The 7-day average two weeks ago was `then`, now it is `now`. */
  const logs = (then: number, now: number) => [...week('2026-10-29', then), ...week('2026-11-12', now)];
  const profile = (goal: Profile['goal']): Profile => ({ goal, goalSetOn: '2026-10-01' });
  const run = (goal: Profile['goal'], then: number, now: number) => B1.evaluate(monthContext({ logs: logs(then, now), profile: profile(goal) }));

  it('weightRate: the 7-day average now against two weeks ago, per week', () => {
    const r = weightRate(logs(70, 70.4), TODAY)!;
    expect(r.kgPerWeek).toBeCloseTo(0.2, 6);
    expect(r.ratePct).toBeCloseTo((0.2 / 70) * 100, 6);
  });
  it('is not worked out from fewer than 3 weigh-ins in either week', () => {
    expect(weightRate(logs(70, 70.4).slice(1), TODAY)).toBeNull();
    expect(weightRate(logs(70, 70.4).filter((l) => l.date !== '2026-10-27'), TODAY)).toBeNull();
  });
  it('gain: fires below +0.25% a week and above +0.5%, not inside', () => {
    expect(run('gain', 70, 70.4)).toEqual([]);
    expect(run('gain', 70, 70.2)[0].message).toBe('Up 0.1 kg a week; your goal is a slow bulk.');
    expect(run('gain', 70, 71)[0].message).toBe('Up 0.5 kg a week; your goal is a slow bulk.');
    expect(run('gain', 70, 69)[0].message).toBe('Down 0.5 kg a week; your goal is a slow bulk.');
  });
  it('the edges of the range count as on track', () => {
    expect(run('gain', 100, 100.5)).toEqual([]); // exactly +0.25% a week
    expect(run('gain', 100, 101)).toEqual([]); // exactly +0.5% a week
    expect(run('lose', 100, 99)).toEqual([]); // exactly -0.5% a week
    expect(run('lose', 100, 98)).toEqual([]); // exactly -1% a week
    expect(run('maintain', 100, 100.5)).toEqual([]); // exactly +0.25%
    expect(run('maintain', 100, 100.6)).toHaveLength(1);
  });
  it('lose and maintain', () => {
    expect(run('lose', 80, 79)).toEqual([]);
    expect(run('lose', 80, 79.8)[0].message).toBe('Down 0.1 kg a week; your goal is a cut.');
    expect(run('lose', 80, 76)[0].message).toBe('Down 2 kg a week; your goal is a cut.');
    expect(run('maintain', 70, 70.1)).toEqual([]);
    expect(run('maintain', 70, 72)[0].message).toBe('Up 1 kg a week; your goal is maintenance.');
  });
  it('needs a profile', () => {
    expect(B1.evaluate(monthContext({ logs: logs(70, 72) }))).toEqual([]);
  });
  it('a worse rate changes the fingerprint', () => {
    expect(run('gain', 70, 70.2)[0].fingerprint).not.toBe(run('gain', 70, 69)[0].fingerprint);
  });
});

describe('profile and goal band', () => {
  it('rateStatus against each goal', () => {
    expect(rateStatus('gain', 0.3)).toBe('in');
    expect(rateStatus('gain', 0.1)).toBe('below');
    expect(rateStatus('gain', 0.6)).toBe('above');
    expect(rateStatus('lose', -0.75)).toBe('in');
    expect(rateStatus('lose', -1.2)).toBe('below');
    expect(rateStatus('maintain', 0)).toBe('in');
  });
  it('wording', () => {
    expect(goalRangeText('gain')).toBe('+0.25% to +0.5%');
    expect(goalRangeText('lose')).toBe('−1% to −0.5%');
    expect(goalRangeText('maintain')).toBe('within ±0.25%');
    expect(formatPct(0.3)).toBe('+0.3%');
    expect(formatPct(-0.5)).toBe('−0.5%');
  });
  it('cleans what you typed: out-of-range numbers and unknown values are dropped', () => {
    expect(cleanProfileInput({ heightCm: 180.4, birthYear: 1990, sex: 'male' }, 2026)).toEqual({ heightCm: 180, birthYear: 1990, sex: 'male' });
    expect(cleanProfileInput({ heightCm: 5, birthYear: 2100, sex: 'x' }, 2026)).toEqual({ heightCm: undefined, birthYear: undefined, sex: undefined });
  });
  it('the band starts at your 7-day average on the day the goal was set and widens by the goal rates a week', () => {
    const logs = ['2026-11-02', '2026-11-01', '2026-10-31'].map((date, i) => ({ id: `g${i}`, date, weightKg: 70 }));
    const band = goalBand({ goal: 'gain', goalSetOn: '2026-11-02' }, logs, '2026-11-12')!;
    expect(band[0]).toEqual({ date: '2026-11-02', lo: 70, hi: 70 });
    const weeks = 10 / 7;
    expect(band[1].lo).toBeCloseTo(70 * (1 + (0.25 * weeks) / 100), 6);
    expect(band[1].hi).toBeCloseTo(70 * (1 + (0.5 * weeks) / 100), 6);
    const cut = goalBand({ goal: 'lose', goalSetOn: '2026-11-02' }, logs, '2026-11-12')!;
    expect(cut[1].lo).toBeCloseTo(70 * (1 - weeks / 100), 6);
    expect(cut[1].hi).toBeLessThan(70);
  });
  it('no band without a weigh-in around the day, or when the end is not after the start', () => {
    expect(goalBand({ goal: 'gain', goalSetOn: '2026-11-02' }, [], '2026-11-12')).toBeNull();
    expect(goalBand({ goal: 'gain', goalSetOn: '2026-11-02' }, [{ date: '2026-11-02', weightKg: 70 }], '2026-11-02')).toBeNull();
  });
});

describe('Monday starts', () => {
  it('the fixture Mondays really are Mondays', () => {
    for (const m of MONDAYS) expect(new Date(`${m}T12:00:00Z`).getUTCDay()).toBe(1);
  });
});
