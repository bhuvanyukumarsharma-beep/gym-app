import { describe, expect, it } from 'vitest';
import {
  bestE1rm, countsAsSet, effectiveLoadKg, effectiveSetsByMuscle, entryStat, epley, setVolumeKg, topSet, trend, trendPoints,
} from '@/domain/calc';
import { bodyweightOn, latestBodyweight } from '@/domain/body';
import { DROP_COUNTS_AS_SET, IMPROVING_PCT_PER_WEEK, TREND_MIN_POINTS, TREND_SESSIONS } from '@/domain/constants';
import { SEED } from '@/data/seed';
import { entry, exercise, set } from './fixtures/calc';

describe('constants', () => {
  it('start with the values from docs/logic.md', () => {
    expect(DROP_COUNTS_AS_SET).toBe(false);
    expect(TREND_SESSIONS).toBe(6);
    expect(TREND_MIN_POINTS).toBe(3);
    expect(IMPROVING_PCT_PER_WEEK).toBe(0.25);
  });
});

describe('effectiveLoadKg (load types, logic 5)', () => {
  it('total and per-hand use the weight you entered', () => {
    expect(effectiveLoadKg({ weightKg: 60 }, { loadType: 'total', bwFactor: null }, null)).toBe(60);
    expect(effectiveLoadKg({ weightKg: 22.5 }, { loadType: 'per_hand', bwFactor: null }, null)).toBe(22.5);
    expect(effectiveLoadKg({ weightKg: null }, { loadType: 'total', bwFactor: null }, null)).toBeNull();
  });
  it('bodyweight is factor x body weight + added weight', () => {
    const push = { loadType: 'bodyweight' as const, bwFactor: 0.64 };
    expect(effectiveLoadKg({ weightKg: 10 }, push, 80)).toBeCloseTo(0.64 * 80 + 10, 6); // 61.2
    expect(effectiveLoadKg({ weightKg: null }, push, 80)).toBeCloseTo(51.2, 6);
  });
  it('assisted is factor x body weight - assistance', () => {
    expect(effectiveLoadKg({ weightKg: 30 }, { loadType: 'assisted', bwFactor: 1 }, 80)).toBe(50);
  });
  it('is null when body weight or the factor is missing, and for bands', () => {
    expect(effectiveLoadKg({ weightKg: 10 }, { loadType: 'bodyweight', bwFactor: 0.64 }, null)).toBeNull();
    expect(effectiveLoadKg({ weightKg: 10 }, { loadType: 'bodyweight', bwFactor: null }, 80)).toBeNull();
    expect(effectiveLoadKg({ weightKg: 30 }, { loadType: 'assisted', bwFactor: 1 }, null)).toBeNull();
    expect(effectiveLoadKg({ weightKg: null }, { loadType: 'band', bwFactor: null }, 80)).toBeNull();
  });
});

describe('setVolumeKg', () => {
  const bench = exercise();
  it('is load x reps', () => expect(setVolumeKg(set(60, 8), bench)).toBe(480));
  it('counts both dumbbells when both hands work together', () => {
    expect(setVolumeKg(set(20, 10), exercise({ loadType: 'per_hand' }))).toBe(400);
  });
  it('counts both sides for a one-side exercise logged without a side, one side for a row with a side', () => {
    const row = exercise({ loadType: 'per_hand', unilateral: true });
    expect(setVolumeKg(set(20, 10), row)).toBe(400);
    expect(setVolumeKg(set(20, 10, 'working', { side: 'l' }), row)).toBe(200);
    expect(setVolumeKg(set(20, 8, 'working', { side: 'r' }), row)).toBe(160);
    expect(setVolumeKg(set(20, 10), exercise({ unilateral: true }))).toBe(400);
  });
  it('gives 0 for warm-ups, and counts drop and failure sets', () => {
    expect(setVolumeKg(set(60, 8, 'warmup'), bench)).toBe(0);
    expect(setVolumeKg(set(40, 10, 'drop'), bench)).toBe(400);
    expect(setVolumeKg(set(60, 6, 'failure'), bench)).toBe(360);
  });
  it('gives 0 for time and distance exercises', () => {
    expect(setVolumeKg({ weightKg: 20, reps: null, type: 'working', seconds: 45 }, exercise({ measure: 'time_s' }))).toBe(0);
  });
  it('uses body weight for bodyweight lifts, and is 0 without it', () => {
    const push = exercise({ loadType: 'bodyweight', bwFactor: 0.64 });
    expect(setVolumeKg(set(null, 10), push, 80)).toBeCloseTo(512, 6);
    expect(setVolumeKg(set(null, 10), push, null)).toBe(0);
  });
});

describe('epley', () => {
  it('is load x (1 + (reps + RIR) / 30)', () => {
    expect(epley(100, 5)).toBeCloseTo(116.667, 2);
    expect(epley(100, 5, 2)).toBeCloseTo(123.333, 2);
  });
  it('is valid up to 10 reps including RIR, and not at 11', () => {
    expect(epley(50, 10)).toBeCloseTo(66.667, 2);
    expect(epley(50, 11)).toBeNull();
    expect(epley(50, 7, 3)).toBeCloseTo(66.667, 2); // 7 + 3 = 10
    expect(epley(50, 8, 3)).toBeNull(); // 8 + 3 = 11
  });
  it('a single rep with nothing in reserve is the load itself', () => {
    expect(epley(100, 1)).toBe(100);
    expect(epley(100, 1, 0)).toBe(100);
    expect(epley(100, 1, 2)).toBeCloseTo(110, 6); // 1 + 2 = 3
  });
  it('is null without a load or reps', () => {
    expect(epley(null, 5)).toBeNull();
    expect(epley(0, 5)).toBeNull();
    expect(epley(60, 0)).toBeNull();
    expect(epley(60, null)).toBeNull();
  });
});

describe('bestE1rm and topSet', () => {
  const bench = exercise();
  it('ignores warm-ups and drop sets', () => {
    expect(bestE1rm([set(120, 3, 'warmup'), set(80, 8), set(100, 5, 'drop')], bench)).toBeCloseTo(80 * (1 + 8 / 30), 6);
  });
  it('counts failure sets, reads RIR, and is null for time exercises', () => {
    expect(bestE1rm([set(60, 8, 'failure')], bench)).toBeCloseTo(76, 6);
    expect(bestE1rm([set(60, 6, 'working', { rir: 2 })], bench)).toBeCloseTo(60 * (1 + 8 / 30), 6);
    expect(bestE1rm([set(60, 8)], exercise({ measure: 'time_s' }))).toBeNull();
  });
  it('uses the effective load for bodyweight lifts', () => {
    const push = exercise({ loadType: 'bodyweight', bwFactor: 0.64 });
    expect(bestE1rm([set(null, 10)], push, null)).toBeNull();
    expect(bestE1rm([set(null, 10)], push, 80)).toBeCloseTo(51.2 * (1 + 10 / 30), 6);
  });
  it('topSet is the heaviest set that is not a warm-up, ties by reps', () => {
    const t = topSet([set(60, 8), set(70, 5), set(70, 6), set(100, 1, 'warmup')]);
    expect(t).toMatchObject({ weightKg: 70, reps: 6 });
  });
});

describe('countsAsSet', () => {
  it('working and failure are 1, warm-up 0, drop follows the constant', () => {
    expect(countsAsSet({ type: 'working' })).toBe(1);
    expect(countsAsSet({ type: 'failure' })).toBe(1);
    expect(countsAsSet({ type: 'warmup' })).toBe(0);
    expect(countsAsSet({ type: 'drop' })).toBe(DROP_COUNTS_AS_SET ? 1 : 0);
  });
  it('the right row of a left/right pair is not a second set', () => {
    expect(countsAsSet({ type: 'working', side: 'l' })).toBe(1);
    expect(countsAsSet({ type: 'working', side: 'r' })).toBe(0);
  });
});

describe('entryStat', () => {
  const bench = exercise();

  it('spec example: 60 x 10, then 62.5 x 8, then 62.5 x 10 give e1RM 80.0, 79.2, 83.3', () => {
    const s1 = entryStat(entry('e1', '2026-11-01'), [set(60, 10)], bench, null, []);
    const s2 = entryStat(entry('e2', '2026-11-04'), [set(62.5, 8)], bench, null, [s1]);
    const s3 = entryStat(entry('e3', '2026-11-08'), [set(62.5, 10)], bench, null, [s1, s2]);
    expect(s1.bestE1rm).toBeCloseTo(80.0, 1);
    expect(s2.bestE1rm).toBeCloseTo(79.17, 2);
    expect(s3.bestE1rm).toBeCloseTo(83.33, 2);
    // flags: nothing on day one; 62.5 is a new heaviest load; then more reps at 62.5, a new e1RM and more volume
    expect(s1.prFlags).toEqual([]);
    expect(s2.prFlags).toEqual(['weight']);
    expect(s3.prFlags).toEqual(['reps', 'e1rm', 'volume']);
  });

  it('the first workout of an exercise gets no flags, however big', () => {
    expect(entryStat(entry('e1', '2026-11-01'), [set(200, 10)], bench, null, []).prFlags).toEqual([]);
  });

  it('warm-ups never count anywhere, and drop sets add volume but never the top load or a record', () => {
    const s = entryStat(entry('e1', '2026-11-01'), [set(100, 5, 'warmup'), set(60, 8), set(40, 10, 'drop'), set(60, 6, 'failure')], bench, null, []);
    expect(s.workingSets).toBe(2); // working + failure; the drop set is not a counted set
    expect(s.topLoadKg).toBe(60);
    expect(s.bestE1rm).toBeCloseTo(76, 6);
    expect(s.volumeKg).toBe(480 + 400 + 360);
    expect(s.bestReps).toBe(8);
    expect(s.repsBySet).toEqual([8, 6]);
    expect(s.bestRepsByLoad).toEqual({ '60': 8 });

    const earlier = entryStat(entry('e0', '2026-10-01'), [set(60, 8)], bench, null, []);
    const withDrop = entryStat(entry('e1', '2026-11-01'), [set(50, 8), set(70, 5, 'drop')], bench, null, [earlier]);
    expect(withDrop.topLoadKg).toBe(50);
    expect(withDrop.prFlags).not.toContain('weight');
    expect(withDrop.prFlags).not.toContain('e1rm');
  });

  it('more reps only count as a record at a load you have used before', () => {
    const a = entryStat(entry('a', '2026-11-01'), [set(60, 8)], bench, null, []);
    const newLoad = entryStat(entry('b', '2026-11-04'), [set(57.5, 12)], bench, null, [a]);
    expect(newLoad.prFlags).not.toContain('reps');
    const sameLoad = entryStat(entry('c', '2026-11-08'), [set(60, 9)], bench, null, [a, newLoad]);
    expect(sameLoad.prFlags).toContain('reps');
    expect(sameLoad.prFlags).not.toContain('weight');
  });

  it('bands and time exercises compare their best amount', () => {
    const band = exercise({ loadType: 'band' });
    const b1 = entryStat(entry('b1', '2026-11-01'), [set(null, 12)], band, null, []);
    const b2 = entryStat(entry('b2', '2026-11-04'), [set(null, 15)], band, null, [b1]);
    expect(b2.bestE1rm).toBeNull();
    expect(b2.topLoadKg).toBeNull();
    expect(b2.prFlags).toEqual(['reps']);

    const plank = exercise({ measure: 'time_s', loadType: 'bodyweight' });
    const secs = (n: number) => ({ weightKg: null, reps: null, type: 'working' as const, seconds: n });
    const p1 = entryStat(entry('p1', '2026-11-01'), [secs(45)], plank, null, []);
    const p2 = entryStat(entry('p2', '2026-11-04'), [secs(60)], plank, null, [p1]);
    expect(p2.bestReps).toBe(60);
    expect(p2.volumeKg).toBe(0);
    expect(p2.prFlags).toEqual(['reps']);
  });

  it('a volume record needs an earlier volume to beat (no flag when it was 0 for lack of a body weight)', () => {
    const push = exercise({ loadType: 'bodyweight', bwFactor: 0.64 });
    const noBw = entryStat(entry('a', '2026-11-01'), [set(null, 10)], push, null, []);
    expect(noBw.volumeKg).toBe(0);
    const withBw = entryStat(entry('b', '2026-11-04'), [set(null, 10)], push, 80, [noBw]);
    expect(withBw.volumeKg).toBeCloseTo(512, 6);
    expect(withBw.prFlags).not.toContain('volume');
  });

  it('a left/right pair is one counted set', () => {
    const row = exercise({ loadType: 'per_hand', unilateral: true });
    const s = entryStat(entry('a', '2026-11-01'), [set(20, 10, 'working', { side: 'l' }), set(20, 8, 'working', { side: 'r' })], row, null, []);
    expect(s.workingSets).toBe(1);
    expect(s.volumeKg).toBe(200 + 160);
  });
});

describe('effectiveSetsByMuscle', () => {
  const row = SEED.exercises.find((e) => e.id === 'barbell_row')!;
  it('4 sets of barbell rows: 4 for each primary muscle and 2 for each secondary one', () => {
    const sets = [set(60, 8), set(60, 8), set(60, 8), set(60, 8)];
    expect(effectiveSetsByMuscle([{ exercise: row, sets }])).toEqual({
      lats: 4, upper_back: 4, delt_rear: 2, biceps: 2, lower_back: 2, forearms: 2,
    });
  });
  it('leaves out warm-ups and drop sets, and counts a left/right pair once', () => {
    const sets = [set(20, 5, 'warmup'), set(60, 8), set(40, 10, 'drop'), set(60, 8, 'working', { side: 'l' }), set(60, 8, 'working', { side: 'r' })];
    expect(effectiveSetsByMuscle([{ exercise: row, sets }]).lats).toBe(2);
  });
  it('adds up several exercises that share a muscle', () => {
    const bench = SEED.exercises.find((e) => e.id === 'barbell_bench_press')!;
    const out = effectiveSetsByMuscle([{ exercise: bench, sets: [set(60, 8), set(60, 8)] }, { exercise: row, sets: [set(60, 8)] }]);
    expect(out.chest_lower).toBe(2);
    expect(out.biceps).toBe(0.5);
    expect(out.delt_front).toBe(1);
  });
  it('an exercise with no counted sets adds nothing', () => {
    expect(effectiveSetsByMuscle([{ exercise: row, sets: [set(20, 5, 'warmup')] }])).toEqual({});
  });
});

describe('trend', () => {
  const weekly = (values: number[]) => values.map((e1rm, i) => ({ date: new Date(Date.UTC(2026, 9, 1 + 7 * i)).toISOString().slice(0, 10), e1rm }));
  const today = '2026-12-31';

  it('rising: +2 kg a week on about 103 is about +1.94% a week', () => {
    const t = trend(weekly([100, 102, 104, 106]), today)!;
    expect(t.label).toBe('improving');
    expect(t.pctPerWeek).toBeCloseTo((2 / 103) * 100, 3);
  });
  it('falling', () => {
    const t = trend(weekly([106, 104, 102, 100]), today)!;
    expect(t.label).toBe('dropping');
    expect(t.pctPerWeek).toBeCloseTo((-2 / 103) * 100, 3);
  });
  it('flat', () => {
    expect(trend(weekly([100, 100.1, 99.9, 100]), today)!.label).toBe('flat');
    expect(trend(weekly([100, 100, 100]), today)!.pctPerWeek).toBeCloseTo(0, 9);
  });
  it('needs 3 points', () => {
    expect(trend(weekly([100, 102]), today)).toBeNull();
    expect(trend(weekly([100, 102, 104]), today)).not.toBeNull();
  });
  it('fits only the last 6 sessions', () => {
    const t = trend(weekly([500, 500, 100, 100.5, 101, 101.5, 102, 102.5]), today)!;
    expect(t.pctPerWeek).toBeCloseTo((0.5 / 101.25) * 100, 3);
    expect(t.label).toBe('improving');
  });
  it('ignores points after today, and several sessions on the same day are flat', () => {
    expect(trend(weekly([100, 102, 104, 300]), '2026-10-21')!.label).toBe('improving'); // the 300 is on 10-22
    expect(trend([{ date: '2026-11-01', e1rm: 100 }, { date: '2026-11-01', e1rm: 110 }, { date: '2026-11-01', e1rm: 90 }], today)!.label).toBe('flat');
  });
  it('is null when the values are not positive', () => {
    expect(trend(weekly([0, 0, 0]), today)).toBeNull();
  });
  it('trendPoints uses e1RM, falls back to best reps, and skips empty stats', () => {
    expect(trendPoints([
      { date: '2026-11-01', bestE1rm: 80, bestReps: 10 },
      { date: '2026-11-04', bestE1rm: null, bestReps: 45 },
      { date: '2026-11-08', bestE1rm: null, bestReps: null },
    ])).toEqual([{ date: '2026-11-01', e1rm: 80 }, { date: '2026-11-04', e1rm: 45 }]);
  });
});

describe('bodyweightOn', () => {
  const logs = [
    { date: '2026-11-01', weightKg: 80 },
    { date: '2026-11-05', weightKg: 81 },
    { date: '2026-11-08', weightKg: 79 },
    { date: '2026-11-09' } as { date: string; weightKg?: number }, // a measurement with no weight
  ];
  it('is the average of the 7 days ending on the date', () => {
    expect(bodyweightOn('2026-11-08', logs)).toBe(80); // 11-02..11-08: 81 and 79
    expect(bodyweightOn('2026-11-11', logs)).toBe(80); // 11-05..11-11: 81 and 79
    expect(bodyweightOn('2026-11-12', logs)).toBe(79); // 11-06..11-12: only 79
    expect(bodyweightOn('2026-11-01', logs)).toBe(80);
  });
  it('falls back to the latest earlier weigh-in when none is in the window', () => {
    expect(bodyweightOn('2026-11-20', logs)).toBe(79);
  });
  it('is null with nothing on or before the date', () => {
    expect(bodyweightOn('2026-10-30', logs)).toBeNull();
    expect(bodyweightOn('2026-11-11', [])).toBeNull();
    expect(bodyweightOn('2026-11-11', [{ date: '2026-11-09' }])).toBeNull();
  });
  it('ignores weigh-ins after the date', () => {
    expect(bodyweightOn('2026-11-02', logs)).toBe(80);
  });
  it('latestBodyweight is that average to the nearest 0.1 kg', () => {
    expect(latestBodyweight([{ date: '2026-11-10', weightKg: 80.34 }, { date: '2026-11-11', weightKg: 80.35 }], '2026-11-11')).toBe(80.3);
    expect(latestBodyweight(logs, '2026-11-11')).toBe(80);
    expect(latestBodyweight([], '2026-11-11')).toBeNull();
  });
});
