import { describe, expect, it } from 'vitest';
import { feltLevel, heatLevels, painLevel, volumeLevel, weekWindow, weeklySetsByMuscle } from '@/domain/heat';
import { lastWeekStarts, pullPushRatio, pushPullPerWeek, sessionsPerWeek } from '@/domain/balance';
import { measurementSeries, relativeStrength, topCompoundLifts, weightChange, weightSeries, windowAverage } from '@/domain/bodytrend';
import type { MuscleId } from '@/types';

// 2026-11-12 is a Thursday, so this week starts Monday 2026-11-09.
const today = '2026-11-12';
interface Ex { primary: MuscleId[]; secondary: MuscleId[]; category: 'compound' | 'isolation'; measure: 'reps' }
const ex = new Map<string, Ex>([
  ['bench', { primary: ['chest_lower'], secondary: ['triceps', 'delt_front'], category: 'compound', measure: 'reps' }],
  ['row', { primary: ['lats'], secondary: ['biceps'], category: 'compound', measure: 'reps' }],
  ['curl', { primary: ['biceps'], secondary: [], category: 'isolation', measure: 'reps' }],
]);
const stat = (entryId: string, exerciseId: string, date: string, workingSets = 3, bestE1rm: number | null = 80) => ({ entryId, exerciseId, date, workingSets, bestE1rm });

describe('week windows', () => {
  it('this week runs Monday to today, last week the full week before, the average is 28 days per week', () => {
    expect(weekWindow('this', today)).toEqual({ from: '2026-11-09', to: today, divisor: 1 });
    expect(weekWindow('last', today)).toEqual({ from: '2026-11-02', to: '2026-11-08', divisor: 1 });
    expect(weekWindow('avg4', today)).toEqual({ from: '2026-10-16', to: today, divisor: 4 });
  });
  it('a Sunday still belongs to the week that began the Monday before', () => {
    expect(weekWindow('this', '2026-11-15').from).toBe('2026-11-09');
  });
});

describe('sets per muscle', () => {
  it('counts secondary muscles as 0.5', () => {
    const sets = weeklySetsByMuscle([stat('a', 'bench', '2026-11-10')], ex, weekWindow('this', today));
    expect(sets).toEqual({ chest_lower: 3, triceps: 1.5, delt_front: 1.5 });
  });
  it('leaves out stats outside the window and divides the 4-week average by 4', () => {
    const stats = [stat('a', 'curl', '2026-11-10'), stat('b', 'curl', '2026-10-20'), stat('c', 'curl', '2026-09-01')];
    expect(weeklySetsByMuscle(stats, ex, weekWindow('this', today)).biceps).toBe(3);
    expect(weeklySetsByMuscle(stats, ex, weekWindow('avg4', today)).biceps).toBe(1.5);
  });
});

describe('heat levels', () => {
  it('volume boundaries: 0 grey, below min pale, min to max medium, above max dark', () => {
    expect(volumeLevel(0, 10, 20)).toBe(0);
    expect(volumeLevel(9.5, 10, 20)).toBe(1);
    expect(volumeLevel(10, 10, 20)).toBe(2);
    expect(volumeLevel(20, 10, 20)).toBe(2);
    expect(volumeLevel(20.5, 10, 20)).toBe(3);
    expect(volumeLevel(2, 0, 6)).toBe(2);
  });
  it('felt boundaries: under 25% is 1, 25 to 60% is 2, over 60% is 3, never is 0', () => {
    expect(feltLevel(0, 4)).toBe(0);
    expect(feltLevel(1, 5)).toBe(1);
    expect(feltLevel(1, 4)).toBe(2);
    expect(feltLevel(3, 5)).toBe(2);
    expect(feltLevel(4, 5)).toBe(3);
    expect(feltLevel(1, 0)).toBe(0);
  });
  it('pain boundaries: 0, 1, 2, then 3 or more', () => {
    expect([0, 1, 2, 3, 7].map(painLevel)).toEqual([0, 1, 2, 3, 3]);
  });

  const regions = [
    { id: 'chest_lower' as const, targetMin: 10, targetMax: 20 },
    { id: 'biceps' as const, targetMin: 10, targetMax: 20 },
    { id: 'lats' as const, targetMin: 10, targetMax: 20 },
  ];
  const base = { regions, exById: ex, today, week: 'this' as const };

  it('volume mode reads this week by default and last week on request', () => {
    const stats = [stat('a', 'bench', '2026-11-10', 4), stat('b', 'row', '2026-11-03', 12)];
    const input = { ...base, stats, felt: [], pain: [] };
    expect(heatLevels('volume', input)).toMatchObject({ chest_lower: 1, lats: 0 });
    expect(heatLevels('volume', { ...input, week: 'last' })).toMatchObject({ chest_lower: 0, lats: 2 });
  });
  it('felt mode counts only edited marks, over the entries that trained the muscle in 4 weeks', () => {
    const stats = [stat('a', 'curl', '2026-11-10'), stat('b', 'curl', '2026-11-03'), stat('c', 'curl', '2026-10-27'), stat('d', 'curl', '2026-10-20'), stat('old', 'curl', '2026-08-01')];
    const felt = [
      { entryId: 'a', muscleId: 'biceps' as const, source: 'edited' as const },
      { entryId: 'b', muscleId: 'biceps' as const, source: 'default' as const },
      { entryId: 'old', muscleId: 'biceps' as const, source: 'edited' as const },
    ];
    // 1 edited of 4 entries = 25% -> level 2
    expect(heatLevels('felt', { ...base, stats, felt, pain: [] }).biceps).toBe(2);
    expect(heatLevels('felt', { ...base, stats, felt, pain: [] }).lats).toBe(0);
  });
  it('pain mode counts muscle marks from the last 4 weeks only', () => {
    const pain = [
      { kind: 'muscle' as const, locationId: 'biceps' as const, createdAt: '2026-11-10T10:00:00+05:30' },
      { kind: 'muscle' as const, locationId: 'biceps' as const, createdAt: '2026-11-01T10:00:00+05:30' },
      { kind: 'muscle' as const, locationId: 'biceps' as const, createdAt: '2026-08-01T10:00:00+05:30' },
      { kind: 'joint' as const, locationId: 'knee' as const, createdAt: '2026-11-10T10:00:00+05:30' },
    ];
    expect(heatLevels('pain', { ...base, stats: [], felt: [], pain }).biceps).toBe(2);
  });
});

describe('balance', () => {
  it('lists 8 week starts, oldest first, ending with this week', () => {
    const w = lastWeekStarts(today);
    expect(w).toHaveLength(8);
    expect(w[7]).toBe('2026-11-09');
    expect(w[0]).toBe('2026-09-21');
  });
  it('counts sessions per week by day type and drops older ones', () => {
    const rows = sessionsPerWeek(
      [{ date: '2026-11-10', day: 'push' }, { date: '2026-11-11', day: 'pull' }, { date: '2026-11-02', day: 'legs' }, { date: '2026-11-04', day: 'other' }, { date: '2026-01-01', day: 'push' }],
      today,
    );
    expect(rows[7]).toMatchObject({ push: 1, pull: 1, legs: 0, other: 0 });
    expect(rows[6]).toMatchObject({ push: 0, legs: 1, other: 1 });
    expect(rows.reduce((n, r) => n + r.push + r.pull + r.legs + r.other, 0)).toBe(4);
  });
  it('push counts chest, front delts and triceps; pull counts lats, mid back, rear delts and biceps', () => {
    const rows = pushPullPerWeek([stat('a', 'bench', '2026-11-10'), stat('b', 'row', '2026-11-11'), stat('c', 'curl', '2026-11-11')], ex, today);
    // bench: primary chest -> push 3; row: primary lats -> pull 3; curl: primary biceps -> pull 3
    expect(rows[7]).toMatchObject({ push: 3, pull: 6 });
    expect(pullPushRatio(rows[7])).toBe(2);
    expect(pullPushRatio(rows[0])).toBeNull();
  });
  it('an exercise with only a secondary push muscle counts half', () => {
    const rows = pushPullPerWeek([stat('a', 'row', '2026-11-10', 4)], new Map([['row', { primary: ['lats' as const], secondary: ['delt_front' as const] }]]), today);
    expect(rows[7]).toMatchObject({ push: 2, pull: 4 });
  });
});

describe('body weight', () => {
  const logs = [
    { date: '2026-11-12', weightKg: 75 }, { date: '2026-11-10', weightKg: 74 }, { date: '2026-11-08', weightKg: 73 },
    { date: '2026-11-04', weightKg: 72 }, { date: '2026-11-02', weightKg: 71 },
  ];
  it('the 7-day average is the mean of that week of weigh-ins', () => {
    expect(windowAverage(logs, today)).toBeCloseTo((75 + 74 + 73) / 3, 6);
    expect(windowAverage(logs, '2026-11-05')).toBeCloseTo((72 + 71) / 2, 6);
    expect(windowAverage(logs, '2026-10-01')).toBeNull();
  });
  it('the series carries a sliding 7-day average and matches the plain calculation', () => {
    const s = weightSeries(logs);
    expect(s.map((p) => p.date)).toEqual(['2026-11-02', '2026-11-04', '2026-11-08', '2026-11-10', '2026-11-12']);
    for (const p of s) expect(p.avg).toBeCloseTo(windowAverage(logs, p.date) as number, 6);
  });
  it('change vs last week in kg and percent', () => {
    const c = weightChange(logs, today)!;
    expect(c.avg).toBeCloseTo(74, 6);
    expect(c.previous).toBeCloseTo(71.5, 6);
    expect(c.kg).toBeCloseTo(2.5, 6);
    expect(c.pct).toBeCloseTo((2.5 / 71.5) * 100, 6);
    expect(weightChange([{ date: today, weightKg: 70 }], today)).toBeNull();
  });
  it('ignores logs with only measurements', () => {
    expect(weightSeries([{ date: today, weightKg: undefined }])).toEqual([]);
  });
  it('picks the most-logged compound lifts with an e1RM', () => {
    const stats = [
      stat('1', 'bench', '2026-10-01'), stat('2', 'bench', '2026-10-08'), stat('3', 'row', '2026-10-02'),
      stat('4', 'curl', '2026-10-02'), stat('5', 'curl', '2026-10-03'), stat('6', 'curl', '2026-10-04'),
    ];
    expect(topCompoundLifts(stats, ex, 4)).toEqual(['bench', 'row']);
    expect(topCompoundLifts(stats, ex, 1)).toEqual(['bench']);
  });
  it('relative strength is e1RM divided by the 7-day average body weight', () => {
    const rs = relativeStrength([stat('1', 'bench', '2026-11-12', 3, 90), stat('2', 'bench', '2026-11-12', 3, null)], [{ date: '2026-11-12', weightKg: 75 }, { date: '2026-11-11', weightKg: 73 }]);
    expect(rs).toHaveLength(1);
    expect(rs[0].value).toBeCloseTo(90 / 74, 6);
    expect(relativeStrength([stat('1', 'bench', '2026-11-12', 3, 90)], [])).toEqual([]);
  });
  it('measurement series skips days without that measurement and sorts by date', () => {
    const rows = [{ id: 'a', date: '2026-11-10', waistCm: 82 }, { id: 'b', date: '2026-11-01', waistCm: 83, armCm: 35 }, { id: 'c', date: '2026-11-05', weightKg: 70 }];
    expect(measurementSeries(rows, 'waistCm')).toEqual([{ date: '2026-11-01', value: 83 }, { date: '2026-11-10', value: 82 }]);
    expect(measurementSeries(rows, 'armCm')).toHaveLength(1);
  });
});
