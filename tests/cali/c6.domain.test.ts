// C6: calisthenics progress, records, feed, weekly report and recap (calisthenics spec 16, logic 8).
import { beforeEach, describe, expect, it } from 'vitest';
import { CALI_SEED, LADDERS, TEST_BY_ID } from '@/data/caliSeed';
import { SEED } from '@/data/seed';
import { buildFeed, filterFeed, groupFeedByWeek } from '@/domain/feed';
import { buildMonthlyRecap } from '@/domain/recap';
import { buildWeeklyReport } from '@/domain/weekly';
import { isRecord, newStepName } from '@/domain/cali/records';
import { caliFeed } from '@/domain/cali/feed';
import { ladderStatuses, type LadderCtx } from '@/domain/cali/ladders';
import {
  addedWeightBests, bandKeyText, buildCaliRecordCards, caliEntryIds, caliLift, caliMonth, caliPoints, caliRecords, caliWeek, gtgPoints, ladderCards, ladderLines,
  caliTrendText, newestSteps, statsOfKind, trainedInCali, weekLadderText, workoutsByColour,
} from '@/domain/cali/progress';
import type { CaliStat, EntryStat, Exercise, Plan } from '@/types';
import { caliSession, gtg, history, hold, kit, reps, resetIds, test, type FixtureSession } from '../fixtures/cali/builders';

/** The library as the app builds it: the gym seed with its calisthenics details, and the calisthenics seed. */
const exercises = new Map<string, Exercise>([...SEED.exercises.map((e) => ({ ...e, ...(CALI_SEED.overlays.find((o) => o.id === e.id) ?? {}) })), ...CALI_SEED.exercises].map((e) => [e.id, e as Exercise]));
beforeEach(() => resetIds());

const cs = (p: Partial<CaliStat> = {}): CaliStat => ({ repsBest: {}, holdBestS: null, addedTop: null, flags: [], ...p });
const stat = (entryId: string, exerciseId: string, date: string, p: Partial<EntryStat> = {}): EntryStat => ({
  entryId, exerciseId, date, workingSets: 3, topLoadKg: null, bestE1rm: null, volumeKg: 0, bestReps: null, repsBySet: [], bestRepsByLoad: {}, prFlags: [], ...p,
});
const ctxOf = (today: string, ...s: FixtureSession[]): LadderCtx => ({ history: history(...s), kit: kit('floor', 'wall', 'pullup_bar', 'raised_surface', 'dip_bars', 'low_bar'), exercises, today });
const ladder = (id: string) => LADDERS.find((l) => l.id === id)!;
/** Incline push-ups finished, then push-ups. */
const pushUp = [
  caliSession('2026-10-05', 'push', [reps('incline_push_up', [15, 15, 15])]),
  caliSession('2026-10-08', 'push', [reps('incline_push_up', [15, 15, 15])]),
  caliSession('2026-10-12', 'push', [reps('push_up', [8, 7, 6])]),
  caliSession('2026-10-15', 'push', [reps('push_up', [10, 10, 10])]),
];

describe('records follow the workout they were set in', () => {
  const both = stat('e', 'pull_up', '2026-10-01', { prFlags: ['volume'], cali: cs() });
  it('a calisthenics workout uses the calisthenics records, a gym workout the gym ones', () => {
    expect(isRecord(both, true)).toBe(false); // only a gym volume record
    expect(isRecord(both, false)).toBe(true);
    expect(isRecord({ ...both, prFlags: [], cali: cs({ flags: ['reps'] }) }, true)).toBe(true);
    expect(isRecord({ ...both, prFlags: [], cali: cs({ flags: ['reps'] }) }, false)).toBe(false);
    expect(isRecord({ ...both, prFlags: [], cali: cs({ newStep: { ladderId: 'l', stepExerciseId: 'x' } }) }, true)).toBe(true);
  });
  it('a gym exercise done in a calisthenics workout keeps the gym record', () => {
    expect(isRecord(stat('e', 'bench', '2026-10-01', { prFlags: ['e1rm'] }), true)).toBe(true);
  });
  it('names the step a record unlocks, or the top step', () => {
    expect(newStepName({ ladderId: 'push_up_ladder', stepExerciseId: 'incline_push_up' }, LADDERS, exercises)).toBe('push-ups');
    expect(newStepName({ ladderId: 'push_up_ladder', stepExerciseId: 'one_arm_push_up' }, LADDERS, exercises)).toMatch(/\(top step done\)$/);
    expect(newStepName(undefined, LADDERS, exercises)).toBeNull();
  });
});

describe('which workouts count under each chip', () => {
  const data = { sessions: [{ id: 'g', day: 'pull' as const }, { id: 'c', day: 'cali' as const }], entries: [{ id: 'eg', sessionId: 'g' }, { id: 'ec', sessionId: 'c' }] };
  it('splits the same exercise by workout', () => {
    const ids = caliEntryIds(data);
    expect([...ids]).toEqual(['ec']);
    const stats = [stat('eg', 'pull_up', '2026-10-01'), stat('ec', 'pull_up', '2026-10-02')];
    expect(statsOfKind(stats, ids, 'all')).toHaveLength(2);
    expect(statsOfKind(stats, ids, 'gym').map((s) => s.entryId)).toEqual(['eg']);
    expect(statsOfKind(stats, ids, 'cali').map((s) => s.entryId)).toEqual(['ec']);
    expect([...trainedInCali([{ ...stats[0], cali: cs() }, { ...stats[1], cali: cs() }], ids)]).toEqual(['pull_up']);
    expect([...trainedInCali([{ ...stats[0], cali: cs() }], ids)]).toEqual([]);
  });
});

describe('the calisthenics line of an exercise', () => {
  it('the trend of added weight is words only: a percent of the added kg would read as too much', () => {
    const up = { pctPerWeek: 40, label: 'improving' as const };
    expect(caliTrendText({ trend: up, trendOn: 'added' })).toBe('Improving · added weight');
    expect(caliTrendText({ trend: { pctPerWeek: 0, label: 'flat' }, trendOn: 'added' })).toBe('Flat · added weight');
    expect(caliTrendText({ trend: { pctPerWeek: 1.9, label: 'improving' }, trendOn: 'best' })).toBe('Improving · +1.9% a week');
    expect(caliTrendText({ trend: null, trendOn: 'added' })).toBe('Trend after 3 workouts');
  });
  it('clean bests only, with the added weight as its own series', () => {
    const pts = caliPoints(
      [stat('b', 'pull_up', '2026-10-08', { cali: cs({ repsBest: { '5|': 6, '0|': 9 }, addedTop: { kg: 5, reps: 6 } }) }), stat('a', 'pull_up', '2026-10-01', { cali: cs({ repsBest: { '0|': 8 } }) })],
      new Set(['a', 'b']), new Set(['2026-10-08']),
    );
    expect(pts.map((p) => [p.entryId, p.best, p.addedKg, p.deload])).toEqual([['a', 8, null, false], ['b', 9, 5, true]]);
  });
  it('a workout with no clean set has no value, and holds read seconds', () => {
    expect(caliPoints([stat('a', 'plank', '2026-10-01', { cali: cs() })], new Set(), new Set())[0].best).toBeNull();
    expect(caliPoints([stat('a', 'plank', '2026-10-01', { cali: cs({ holdBestS: 40 }) })], new Set(), new Set())[0].best).toBe(40);
  });

  const lift = (rows: Partial<CaliStat>[], ex = 'pull_up') => caliLift(rows.map((c, i) => stat(`e${i}`, ex, `2026-10-${String(1 + i * 4).padStart(2, '0')}`, { cali: cs(c) })), exercises.get(ex)!, '2026-10-31')!;
  it('trend on reps: improving', () => {
    const l = lift([6, 7, 8, 9].map((n) => ({ repsBest: { '0|': n } })));
    expect(l).toMatchObject({ big: '9', bigLabel: 'best reps', last: '9 reps', trendOn: 'best', sessions: 4 });
    expect(l.trend?.label).toBe('improving');
    expect(l.spark).toEqual([6, 7, 8, 9]);
  });
  it('once you add weight regularly the trend follows the weight, so fewer reps is not a drop', () => {
    const l = lift([{ repsBest: { '0|': 12 } }, { repsBest: { '5|': 6 }, addedTop: { kg: 5, reps: 6 } }, { repsBest: { '7.5|': 5 }, addedTop: { kg: 7.5, reps: 5 } }, { repsBest: { '10|': 5 }, addedTop: { kg: 10, reps: 5 } }]);
    expect(l).toMatchObject({ big: '+10', bigLabel: 'kg added', last: '+10 kg × 5', trendOn: 'added' });
    expect(l.trend?.label).toBe('improving');
    expect(l.spark).toEqual([5, 7.5, 10]);
  });
  it('one weighted day does not switch it', () => {
    expect(lift([{ repsBest: { '0|': 10 } }, { repsBest: { '5|': 6 }, addedTop: { kg: 5, reps: 6 } }, { repsBest: { '0|': 11 } }]).trendOn).toBe('best');
  });
  it('holds show seconds', () => {
    expect(lift([{ holdBestS: 30 }, { holdBestS: 42 }], 'plank')).toMatchObject({ big: '42', bigLabel: 'longest hold, s', last: '42 s' });
  });
  it('nothing to show without calisthenics numbers', () => {
    expect(caliLift([stat('a', 'x', '2026-10-01')], exercises.get('pull_up')!, '2026-10-31')).toBeNull();
  });
  it('greasing the groove: the best set of each day', () => {
    const h = history(gtg('pull_up', '2026-10-02T09:00', 3), gtg('pull_up', '2026-10-02T12:00', 4), gtg('pull_up', '2026-10-03T09:00', 3));
    expect(gtgPoints(h, exercises.get('pull_up')!)).toEqual([{ date: '2026-10-02', best: 4, sets: 2 }, { date: '2026-10-03', best: 3, sets: 1 }]);
    expect(gtgPoints(h, exercises.get('push_up')!)).toEqual([]);
  });
});

describe('records of an exercise and the record wall', () => {
  it('keeps the first date of each best, unloaded reps first', () => {
    const r = caliRecords([
      stat('a', 'pull_up', '2026-10-01', { cali: cs({ repsBest: { '0|': 8 } }) }),
      stat('b', 'pull_up', '2026-10-05', { cali: cs({ repsBest: { '0|': 8, '5|': 6, '0|red': 12 }, addedTop: { kg: 5, reps: 6 } }) }),
    ]);
    expect(r.reps).toEqual({ value: 8, key: '0|', date: '2026-10-01' });
    expect(r.added).toEqual({ kg: 5, reps: 6, date: '2026-10-05' });
    expect(r.hold).toBeNull();
    expect(r.byKey.map((x) => [x.key, x.value])).toEqual([['5|', 6], ['0|', 8], ['0|red', 12]]);
  });
  it('says what a best was done with', () => {
    expect(bandKeyText('0|', () => 'x')).toBe('Body weight');
    expect(bandKeyText('7.5|', () => 'x')).toBe('+7.5 kg');
    expect(bandKeyText('0|red', () => 'Red')).toBe('Red band');
    expect(bandKeyText('0|red', () => 'Red band')).toBe('Red band');
  });
  it('CA-26: a card is new exactly when a recent workout set a record by the summary’s rule', () => {
    const stats = [
      stat('a', 'pull_up', '2026-10-01', { cali: cs({ repsBest: { '0|': 8 } }) }),
      stat('b', 'pull_up', '2026-10-20', { prFlags: ['volume'], cali: cs({ repsBest: { '0|': 8 } }) }),
      stat('c', 'push_up', '2026-10-20', { cali: cs({ repsBest: { '0|': 20 }, flags: ['reps'], repsRecord: 20 }) }),
    ];
    const cards = buildCaliRecordCards(stats, exercises, new Set(['a', 'b', 'c']), '2026-10-25');
    expect(cards.map((c) => [c.exerciseId, c.isNew, c.latestRecord, c.workouts])).toEqual([['push_up', true, '2026-10-20', 1], ['pull_up', false, '2026-10-01', 2]]);
    expect(buildCaliRecordCards(stats, exercises, new Set(['a', 'b', 'c']), '2026-11-25').every((c) => !c.isNew)).toBe(true);
  });
  it('the newest step of each ladder, newest first', () => {
    const rows = newestSteps([
      stat('a', 'incline_push_up', '2026-10-08', { cali: cs({ newStep: { ladderId: 'push_up_ladder', stepExerciseId: 'incline_push_up' } }) }),
      stat('b', 'push_up', '2026-10-20', { cali: cs({ newStep: { ladderId: 'push_up_ladder', stepExerciseId: 'push_up' } }) }),
      stat('c', 'dead_hang', '2026-10-22', { cali: cs({ newStep: { ladderId: 'pull_up_ladder', stepExerciseId: 'dead_hang' } }) }),
    ], LADDERS, exercises, '2026-11-20');
    expect(rows.map((r) => [r.ladderId, r.name, r.date, r.isNew])).toEqual([['pull_up_ladder', 'scapular pull-ups', '2026-10-22', false], ['push_up_ladder', 'close-grip (diamond) push-ups', '2026-10-20', false]]);
  });
  it('best added weight per exercise, heaviest first', () => {
    const rows = addedWeightBests([
      stat('a', 'pull_up', '2026-10-01', { cali: cs({ addedTop: { kg: 10, reps: 5 } }) }), stat('b', 'triceps_dip', '2026-10-02', { cali: cs({ addedTop: { kg: 15, reps: 6 } }) }), stat('c', 'push_up', '2026-10-02', { cali: cs() }),
      // A loaded row moves the weight itself: nothing is added to your body weight.
      stat('d', 'backpack_row', '2026-10-02', { cali: cs({ addedTop: { kg: 30, reps: 10 } }) }),
    ], exercises);
    expect(rows.map((r) => [r.exerciseId, r.kg, r.reps])).toEqual([['triceps_dip', 15, 6], ['pull_up', 10, 5]]);
  });
});

describe('ladder cards', () => {
  it('one per ladder you trained, with its line and when you last moved up', () => {
    const ctx = ctxOf('2026-10-20', ...pushUp, caliSession('2026-10-18', 'pull', [hold('dead_hang', [20, 20, 20])]));
    const cards = ladderCards(LADDERS, ladderStatuses(LADDERS, ctx), ladderLines(LADDERS, ctx));
    expect(cards.map((c) => c.ladder.id)).toEqual(['pull_up_ladder', 'push_up_ladder']);
    expect(cards[1]).toMatchObject({ movedUpOn: '2026-10-12' });
    expect(cards[1].status.workingIdx).toBe(2);
    expect(cards[1].spark).toHaveLength(4);
    expect(cards[0].movedUpOn).toBeNull();
  });
});

describe('workouts per week by colour', () => {
  const s = [
    { date: '2026-10-06', day: 'push' as const }, { date: '2026-10-07', day: 'cali' as const, caliFocus: 'push' as const }, { date: '2026-10-08', day: 'cali' as const, caliFocus: 'upper' as const },
    { date: '2026-10-09', day: 'cali' as const, caliFocus: 'test' as const }, { date: '2026-10-10', day: 'other' as const },
  ];
  it('All adds both kinds of push; Calisthenics counts only its own', () => {
    expect(workoutsByColour(s, '2026-10-11', 'all', 1)).toEqual([{ weekStart: '2026-10-05', push: 2, pull: 0, legs: 0, other: 1, full: 1, skill: 1 }]);
    expect(workoutsByColour(s, '2026-10-11', 'cali', 1)[0]).toMatchObject({ push: 1, other: 0, full: 1, skill: 1 });
    expect(workoutsByColour(s, '2026-10-11', 'gym', 1)[0]).toMatchObject({ push: 1, other: 1, full: 0, skill: 0 });
  });
});

describe('the week (CA-27)', () => {
  const ctx = ctxOf('2026-10-18', ...pushUp);
  const stats = [stat('a', 'incline_push_up', '2026-10-08', { cali: cs({ newStep: { ladderId: 'push_up_ladder', stepExerciseId: 'incline_push_up' } }) })];
  const sessions = [{ id: 'g', date: '2026-10-13', day: 'pull' as const }, ...ctx.history.sessions.map((x) => ({ id: x.id, date: x.startedAt.slice(0, 10), day: x.day, caliFocus: x.caliFocus }))];
  const input = { sessions, stats, ladders: LADDERS, statuses: ladderStatuses(LADDERS, ctx), lines: ladderLines(LADDERS, ctx), exercises, today: ctx.today };
  it('workouts by focus, ladders trained and steps gained', () => {
    const first = caliWeek(input, '2026-10-05');
    expect(first.focuses).toEqual([{ focus: 'push', count: 2 }]);
    expect(first.steps.map((x) => x.name)).toEqual(['push-ups']);
    expect(first.ready).toEqual([]); // only for the week in progress
    const now = caliWeek(input, '2026-10-12');
    expect(now.trained.map((t) => t.ladder.id)).toEqual(['push_up_ladder']);
    expect(weekLadderText(now.trained[0])).toBe('Step 2 → step 3');
    expect(now.steps).toEqual([]);
  });
  it('says a first week as started, and a change inside a step in percent', () => {
    const pt = (stepIdx: number, level: number) => ({ stepIdx, level, date: '2026-10-01', sessionId: 's', graduated: false, newStep: false });
    const l = ladder('push_up_ladder');
    expect(weekLadderText({ ladder: l, from: null, to: pt(1, 1.4) })).toBe('Started at step 2, 40%');
    expect(weekLadderText({ ladder: l, from: pt(1, 1.4), to: pt(1, 1.6) })).toBe('Step 2: 40% → 60%');
    expect(weekLadderText({ ladder: l, from: pt(1, 1.4), to: pt(1, 1.4) })).toBe('Step 2: 40%');
  });
  it('lists a ladder ready to move up this week', () => {
    const c = ctxOf('2026-10-09', ...pushUp.slice(0, 2));
    const w = caliWeek({ ...input, statuses: ladderStatuses(LADDERS, c), lines: ladderLines(LADDERS, c), today: c.today }, '2026-10-05');
    expect(w.ready.map((r) => [r.ladder.id, r.next])).toEqual([['push_up_ladder', 'push-ups']]);
  });
  it('the report lists a calisthenics record by its own badge, and keeps a place for C findings', () => {
    const base = { sessions, pain: [], logs: [], exById: exercises, regions: [], profile: null, today: '2026-10-18' };
    const rows = [stat('a', 'push_up', '2026-10-13', { prFlags: ['volume'], cali: cs({ flags: ['reps'], repsRecord: 14, repsBest: { '0|': 14 } }) }), stat('b', 'pull_up', '2026-10-13', { prFlags: ['volume'], cali: cs() })];
    const finding = { id: 'C10:x', ruleId: 'C10', targetId: 'x', message: 'm', why: [], priority: 3, createdAt: '', updatedAt: '' } as never;
    const gym = buildWeeklyReport({ ...base, stats: rows, suggestions: [finding] }, '2026-10-12');
    expect(gym.prs).toHaveLength(2);
    const cali = buildWeeklyReport({ ...base, stats: rows, suggestions: [finding], caliEntries: new Set(['a', 'b']) }, '2026-10-12');
    expect(cali.prs).toEqual([{ exerciseId: 'push_up', date: '2026-10-13', flags: [], badge: 'Most reps: 14' }]);
    expect(cali.findings).toHaveLength(1);
  });
});

describe('the month', () => {
  const sessions = [{ id: 'g', date: '2026-10-02', day: 'push' as const }, { id: 'c1', date: '2026-10-05', day: 'cali' as const, caliFocus: 'full' as const }, { id: 'c2', date: '2026-10-07', day: 'cali' as const, caliFocus: 'pull' as const }, { id: 'old', date: '2026-09-07', day: 'cali' as const, caliFocus: 'pull' as const }];
  const stats = [
    stat('a', 'incline_push_up', '2026-10-05', { cali: cs({ newStep: { ladderId: 'push_up_ladder', stepExerciseId: 'incline_push_up' } }) }),
    stat('b', 'plank', '2026-10-05', { cali: cs({ holdBestS: 40 }) }), stat('c', 'dead_hang', '2026-10-07', { cali: cs({ holdBestS: 55, flags: ['hold'] }) }), stat('d', 'plank', '2026-09-07', { cali: cs({ holdBestS: 90 }) }),
  ];
  const tests = history(
    caliSession('2026-09-07', 'test', [test('t_push_up', 12), test('t_dead_hang', 40)]),
    caliSession('2026-10-25', 'test', [test('t_push_up', 18), test('t_dead_hang', 44)]),
  ).tests;
  it('steps gained, longest hold, best test change and workouts by focus', () => {
    const m = caliMonth({ sessions, stats, tests, testById: TEST_BY_ID, ladders: LADDERS, exercises }, '2026-10');
    expect(m.workouts).toBe(2);
    expect(m.steps.map((s) => s.name)).toEqual(['push-ups']);
    expect(m.longestHold).toEqual({ exerciseId: 'dead_hang', seconds: 55, date: '2026-10-07' });
    expect(m.testChange).toEqual({ name: 'Push-ups', text: '12 → 18' });
  });
  it('no test change without an earlier result, or when nothing got better', () => {
    expect(caliMonth({ sessions, stats, tests: tests.filter((t) => t.date > '2026-10'), testById: TEST_BY_ID, ladders: LADDERS, exercises }, '2026-10').testChange).toBeNull();
    expect(caliMonth({ sessions, stats, tests, testById: TEST_BY_ID, ladders: LADDERS, exercises }, '2026-09').testChange).toBeNull();
  });
  it('CA-26: the recap counts records by the summary’s rule', () => {
    const exById = exercises;
    expect(buildMonthlyRecap({ stats, sessions, exById, caliEntries: new Set(['a', 'b', 'c', 'd']) }, '2026-10').newRecords).toBe(2);
    expect(buildMonthlyRecap({ stats, sessions, exById }, '2026-10').newRecords).toBe(0);
  });
});

describe('feed events', () => {
  const plan = (p: Partial<Plan>): Plan => ({
    id: 'p1', name: 'Full body, 3 days', goalId: 'general_strength', templateId: 'fb3_same', daysPerWeek: 3, minutes: 45, preferredDays: [1, 3, 5], status: 'active', createdAt: '2026-08-31T10:00:00+05:30', updatedAt: '2026-08-31T10:00:00+05:30',
    blockNumber: 1, blockStartedOn: '2026-08-31', skillPractice: false, ...p,
  });
  const feed = (today: string, sessions: FixtureSession[], extra: Partial<Parameters<typeof caliFeed>[0]> = {}) => {
    const ctx = ctxOf(today, ...sessions);
    return caliFeed({ stats: [], ladders: LADDERS, ctx, testEnv: { tests: TEST_BY_ID, ladders: new Map(LADDERS.map((l) => [l.id, l])) }, plans: [], prereqOverrides: {}, ...extra });
  };
  const texts = (f: ReturnType<typeof caliFeed>, kind: string) => f.events.filter((e) => e.kind === kind).map((e) => `${e.date} ${e.text}`);

  it('new step, with the ladder as the link', () => {
    const f = feed('2026-10-20', pushUp, { stats: [stat('a', 'incline_push_up', '2026-10-08', { cali: cs({ newStep: { ladderId: 'push_up_ladder', stepExerciseId: 'incline_push_up' } }) })] });
    expect(texts(f, 'cali_step')).toEqual(['2026-10-08 New step: push-ups (push-up ladder)']);
    expect(f.events.find((e) => e.kind === 'cali_step')).toMatchObject({ group: 'records', cali: true, link: { type: 'ladder', id: 'push_up_ladder' } });
  });
  it('started a ladder, once', () => {
    const f = feed('2026-10-20', pushUp);
    expect(texts(f, 'cali_ladder')).toEqual(['2026-10-05 Started the push-up ladder']);
    expect(f.started.has('incline_push_up:2026-10-05')).toBe(true);
  });
  it('moved back only when the ladder line drops, not after one easier workout', () => {
    const easy = caliSession('2026-10-17', 'push', [reps('incline_push_up', [12, 12, 12])]);
    expect(texts(feed('2026-10-20', [...pushUp, easy]), 'cali_step_down')).toEqual([]);
    const later = caliSession('2026-11-20', 'push', [reps('incline_push_up', [12, 12, 12])]); // push-ups are more than 28 days ago
    expect(texts(feed('2026-11-21', [...pushUp, later]), 'cali_step_down')).toEqual(['2026-11-20 Moved back to incline push-ups (hands elevated), push-up ladder']);
  });
  it('a level test with its levels', () => {
    const f = feed('2026-10-20', [caliSession('2026-10-03', 'test', [test('t_push_up', 18), test('t_pull_up', 4)])]);
    const [t] = texts(f, 'cali_test');
    expect(t).toMatch(/^2026-10-03 Level test: push \d, pull \d$/);
    expect(f.events.find((e) => e.kind === 'cali_test')!.link?.type).toBe('test');
  });
  it('plans: started, changed, block finished', () => {
    const inBlock = (date: string, planId: string, blockNumber: number, blockWeek: number) => caliSession(date, 'full', [reps('push_up', [8, 8, 8])], { plan: { planId, planSessionKey: 'A', blockNumber, blockWeek } });
    const f = feed('2026-11-01', [inBlock('2026-09-02', 'p1', 1, 1), inBlock('2026-09-23', 'p1', 1, 4), inBlock('2026-09-30', 'p1', 2, 1)], {
      plans: [plan({ status: 'archived', blockNumber: 2, blockStartedOn: '2026-09-28', archivedAt: '2026-10-10T10:00:00+05:30' }), plan({ id: 'p2', name: 'Handstand', createdAt: '2026-10-10T10:00:00+05:30', blockStartedOn: '2026-10-12' })],
    });
    expect(texts(f, 'cali_plan').sort()).toEqual(['2026-08-31 Started the plan Full body, 3 days', '2026-10-10 Changed plan to Handstand']);
    // Block 2 stopped in its second week, so it never finished.
    expect(texts(f, 'cali_block')).toEqual(['2026-09-27 Finished block 1 of Full body, 3 days']);
  });
  it('a block with no workouts never finished', () => {
    expect(texts(feed('2026-12-01', [], { plans: [plan({})] }), 'cali_block')).toEqual([]);
  });
  it('an advanced ladder unlocks on the day its last foundation was met; showing it early is its own line', () => {
    const f = feed('2026-10-20', [caliSession('2026-10-01', 'test', [test('t_push_up', 31)]), caliSession('2026-10-09', 'test', [test('t_dip', 12)])], { prereqOverrides: { front_lever_ladder: '2026-10-04T09:00:00+05:30' } });
    expect(texts(f, 'cali_unlock')).toEqual(['2026-10-09 Planche ladder unlocked: its foundations are done']);
    expect(texts(f, 'cali_override')).toEqual(['2026-10-04 You chose to show the front lever ladder before its foundations']);
  });

  it('merged into the changes feed: calisthenics records replace the gym lines, grouped by week, with their own filter', () => {
    const cali = feed('2026-10-20', pushUp);
    const stats = [
      stat('a', 'push_up', '2026-10-12', { topLoadKg: 50, cali: cs({ repsBest: { '0|': 8 } }) }),
      stat('b', 'push_up', '2026-10-15', { topLoadKg: 52, prFlags: ['e1rm'], bestE1rm: 70, cali: cs({ repsBest: { '0|': 10 }, flags: ['reps'], repsRecord: 10 }) }),
      stat('c', 'barbell_bench_press', '2026-10-12', { topLoadKg: 50 }), stat('d', 'barbell_bench_press', '2026-10-15', { topLoadKg: 55 }),
    ];
    const h = { stats, sessions: [], pain: [], weights: [] };
    const labels = { exercise: (id: string) => exercises.get(id)?.name ?? 'Bench', location: () => 'x' };
    const events = buildFeed(h, '2026-10-20', labels, { ...cali, entries: new Set(['a', 'b']) });
    const mine = events.filter((e) => e.link?.type === 'exercise' && e.link.id === 'push_up');
    expect(mine.map((e) => e.text)).toEqual(['Most reps on Push-Up: 10', 'Added Push-Up']);
    expect(events.some((e) => /Bench Press \+5 kg/.test(e.text))).toBe(true);
    expect(filterFeed(events, 'cali').every((e) => e.cali)).toBe(true);
    expect(filterFeed(events, 'cali').length).toBe(events.length - 2); // Bench: added, and +5 kg
    expect(groupFeedByWeek(events).map((w) => w.weekStart)).toEqual(['2026-10-12', '2026-10-05']);
    // Without the calisthenics part the gym feed is what it always was.
    expect(buildFeed(h, '2026-10-20', labels).some((e) => e.text.startsWith('e1RM PR on Push-Up'))).toBe(true);
  });
  it('the first workout on a ladder says so once, not also "Added"', () => {
    const cali = feed('2026-10-20', pushUp);
    const events = buildFeed({ stats: [stat('a', 'incline_push_up', '2026-10-05', { cali: cs() })], sessions: [], pain: [], weights: [] }, '2026-10-20', { exercise: (id) => id, location: () => '' }, { ...cali, entries: new Set(['a']) });
    expect(events.filter((e) => e.date === '2026-10-05').map((e) => e.kind)).toEqual(['cali_ladder']);
  });
});
