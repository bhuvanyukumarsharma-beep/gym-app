// C3b pure checks: a line per test over time (SPEC 13.5), which level test card Home shows (SPEC 4.1, 4.5, LOGIC 9.7), and when
// Progress has a Tests tab (SPEC 16.1).
import { describe, expect, it } from 'vitest';
import { LADDER_BY_ID, TEST_BY_ID } from '@/data/caliSeed';
import { showTestsTab } from '@/domain/cali/mode';
import { testHomeCard, testTrends, type TestEnv } from '@/domain/cali/tests';
import type { IsoDate, TestResult } from '@/types';

const ENV: TestEnv = { tests: TEST_BY_ID, ladders: LADDER_BY_ID };
const r = (testId: string, value: number, sessionId: string, date: IsoDate, stepExerciseId?: string): TestResult => ({
  testId, value, date, sessionId, ...(stepExerciseId ? { stepExerciseId } : {}),
});
const nameOf = (id: string) => id;

describe('testTrends (SPEC 13.5)', () => {
  // Latest first, as the history index gives them. Pull-ups were skipped in the last test.
  const results = [
    r('t_hollow', 35, 's3', '2026-12-19'), r('t_push_up', 17, 's3', '2026-12-19'),
    r('t_push_up', 12, 's2', '2026-11-20'), r('t_pull_up', 4, 's2', '2026-11-20'),
    r('t_push_up', 9, 's1', '2026-10-20'), r('t_pull_up', 0, 's1', '2026-10-20'),
  ];
  it('one line per test you have taken, in test order, values oldest first', () => {
    const t = testTrends(results, ENV, nameOf);
    expect(t.map((x) => x.test.id)).toEqual(['t_pull_up', 't_push_up', 't_hollow']);
    expect(t.map((x) => x.values)).toEqual([[0, 4], [9, 12, 17], [35]]);
  });
  it('shows the latest result and the one before it; a skipped test keeps its earlier result', () => {
    const [pull, push, hollow] = testTrends(results, ENV, nameOf);
    expect(push.latest).toEqual({ text: '17', level: 3, date: '2026-12-19' });
    expect(push.before).toEqual({ text: '12', level: 2, date: '2026-11-20' });
    expect(pull.latest).toMatchObject({ text: '4', date: '2026-11-20' });
    expect(hollow.latest.text).toBe('35 s');
    expect(hollow.before).toBeNull();
  });
  it('a highest-step test draws the step on its ladder, and leaves out a step that is gone', () => {
    const steps = LADDER_BY_ID.get('pistol_ladder')!.steps.map((s) => s.exerciseId);
    const [squat] = testTrends([
      r('t_squat_step', 5, 's3', '2026-12-19', steps[3]), r('t_squat_step', 5, 's2', '2026-11-20', 'deleted_step'), r('t_squat_step', 5, 's1', '2026-10-20', steps[1]),
    ], ENV, nameOf);
    expect(squat.values).toEqual([1, 3]);
    expect(squat.latest.text).toBe(steps[3]);
  });
  it('nothing without results, and an unknown test is left out', () => {
    expect(testTrends([], ENV, nameOf)).toEqual([]);
    expect(testTrends([r('t_gone', 3, 's1', '2026-12-19')], ENV, nameOf)).toEqual([]);
  });
});

describe('testHomeCard (SPEC 4.1, 4.5)', () => {
  const base = { lastTestDate: null, block: null, retest: 'block' as const, testing: false, today: '2026-12-20' as IsoDate };
  it('offers the first test when you have never taken one, whatever the reminder setting', () => {
    expect(testHomeCard(base)).toBe('first');
    expect(testHomeCard({ ...base, retest: 'off' })).toBe('first');
  });
  it('offers a retest when one is due, and nothing before that', () => {
    expect(testHomeCard({ ...base, lastTestDate: '2026-11-22' })).toBe('retest');
    expect(testHomeCard({ ...base, lastTestDate: '2026-11-23' })).toBeNull();
    expect(testHomeCard({ ...base, lastTestDate: '2026-11-22', retest: '6w' })).toBeNull();
    expect(testHomeCard({ ...base, lastTestDate: '2026-01-01', retest: 'off' })).toBeNull();
  });
  it('shows nothing while a test is open: the resume card is there', () => {
    expect(testHomeCard({ ...base, testing: true })).toBeNull();
    expect(testHomeCard({ ...base, lastTestDate: '2026-01-01', testing: true })).toBeNull();
  });
});

describe('showTestsTab (SPEC 16.1, brief 3.2 rule 1)', () => {
  it('appears once calisthenics has been used, and never in Gym mode', () => {
    expect(showTestsTab({ trainingMode: 'cali' }, true)).toBe(true);
    expect(showTestsTab({ trainingMode: 'both' }, true)).toBe(true);
    expect(showTestsTab({ trainingMode: 'both' }, false)).toBe(false);
    expect(showTestsTab({ trainingMode: 'gym' }, true)).toBe(false);
    expect(showTestsTab({ trainingMode: undefined }, true)).toBe(false);
  });
});
