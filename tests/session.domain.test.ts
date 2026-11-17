import { describe, expect, it } from 'vitest';
import { initialOpenGroups, isStaleSession, sortForPicker, suggestNextDay, toggleUsual, usualExercises } from '@/domain/session';
import { formatDateWeekday, formatMinutes, formatSetsCompact, lastLine, pluralize, prBadge, resumeCardLine, staleDayWord, trendText } from '@/domain/format';import { PICKER_COLLAPSE_OVER, STALE_SESSION_HOURS, USUAL_LOOKBACK_SESSIONS, USUAL_MIN_SESSIONS } from '@/domain/constants';
import { SEED } from '@/data/seed';
import type { Exercise, SessionDay } from '@/types';

describe('suggestNextDay', () => {
  it('follows Push -> Pull -> Legs -> Push', () => {
    expect(suggestNextDay(['push'])).toBe('pull');
    expect(suggestNextDay(['pull'])).toBe('legs');
    expect(suggestNextDay(['legs'])).toBe('push');
  });
  it('skips Other sessions and uses the newest Push/Pull/Legs one', () => {
    expect(suggestNextDay(['other', 'other', 'pull', 'push'])).toBe('legs');
  });
  it('returns null when nothing has been done', () => {
    expect(suggestNextDay([])).toBeNull();
    expect(suggestNextDay(['other'])).toBeNull();
  });
});

describe('usualExercises', () => {
  const s = (id: string, day: SessionDay) => ({ id, day });
  const entries = (o: Record<string, string[]>) => new Map(Object.entries(o));

  it('uses the new constants', () => {
    expect(USUAL_LOOKBACK_SESSIONS).toBe(4);
    expect(USUAL_MIN_SESSIONS).toBe(2);
  });

  it('is empty until there are 2 sessions of that day type', () => {
    const sessions = [s('a', 'push')];
    expect(usualExercises(sessions, entries({ a: ['bench'] }), 'push')).toEqual([]);
    // two sessions of other days do not count
    expect(usualExercises([s('a', 'push'), s('b', 'pull'), s('c', 'pull')], entries({ a: ['bench'], b: ['row'], c: ['row'] }), 'push')).toEqual([]);
  });

  it('keeps exercises done in at least 2 of the last 4 sessions, in median order', () => {
    const sessions = [s('s4', 'push'), s('s3', 'push'), s('s2', 'push'), s('s1', 'push')];
    const e = entries({
      s1: ['bench', 'incline', 'pushdown', 'once'],
      s2: ['bench', 'pushdown', 'incline'],
      s3: ['incline', 'bench', 'pushdown'],
      s4: ['bench', 'incline', 'pushdown'],
    });
    // bench positions 0,0,1,0 -> 0 ; incline 1,2,0,1 -> 1 ; pushdown 2,1,2,2 -> 2 ; once appears once -> out
    expect(usualExercises(sessions, e, 'push')).toEqual(['bench', 'incline', 'pushdown']);
  });

  it('orders by median position, not by count, name or the newest session', () => {
    // Hand-worked from build-spec 1.2. Positions are 0-based within each session, newest session first.
    //   s_c (newest): alpha, zeta
    //   s_b:          zeta, mid, alpha
    //   s_a (oldest): zeta, alpha, mid
    // zeta  -> 1, 0, 0  -> median 0
    // alpha -> 0, 2, 1  -> median 1
    // mid   -> 1, 2     -> median 1.5   (only 2 sessions, still qualifies)
    // Other orderings that would be wrong: by name (alpha, mid, zeta), by count then name (alpha, zeta, mid),
    // by the newest session (alpha, zeta).
    const sessions = [s('s_c', 'push'), s('s_b', 'push'), s('s_a', 'push')];
    const e = entries({ s_a: ['zeta', 'alpha', 'mid'], s_b: ['zeta', 'mid', 'alpha'], s_c: ['alpha', 'zeta'] });
    expect(usualExercises(sessions, e, 'push')).toEqual(['zeta', 'alpha', 'mid']);
  });

  it('only looks at the newest 4 sessions of the day', () => {
    const sessions = ['s6', 's5', 's4', 's3', 's2', 's1'].map((id) => s(id, 'push'));
    const e = entries({ s1: ['old'], s2: ['old'], s3: ['x'], s4: ['x'], s5: ['y'], s6: ['y'] });
    expect(usualExercises(sessions, e, 'push').sort()).toEqual(['x', 'y']);
  });

  it('includes an exercise from another day type when you did it twice on this one', () => {
    const sessions = [s('b', 'push'), s('a', 'push')];
    const e = entries({ a: ['bench', 'face_pull'], b: ['bench', 'face_pull'] });
    expect(usualExercises(sessions, e, 'push')).toEqual(['bench', 'face_pull']);
  });

  it('Other uses the last 4 Other sessions', () => {
    const sessions = [s('o2', 'other'), s('p1', 'push'), s('o1', 'other')];
    const e = entries({ o1: ['plank', 'curl'], o2: ['curl', 'plank'], p1: ['bench'] });
    expect(usualExercises(sessions, e, 'other').sort()).toEqual(['curl', 'plank']);
  });

  it('sorts ties by how often, then id, so the order is stable', () => {
    const sessions = [s('b', 'legs'), s('a', 'legs')];
    const e = entries({ a: ['x', 'y'], b: ['y', 'x'] });
    expect(usualExercises(sessions, e, 'legs')).toEqual(['x', 'y']);
  });
});

describe('toggleUsual', () => {
  it('ticks the missing usual exercises after the ones already ticked, in usual order', () => {
    expect(toggleUsual(['c', 'a'], ['a', 'b', 'd'])).toEqual(['c', 'a', 'b', 'd']);
  });
  it('unticks only the usual ones when all of them are ticked', () => {
    expect(toggleUsual(['x', 'a', 'b', 'y'], ['a', 'b'])).toEqual(['x', 'y']);
  });
  it('does nothing with no usual exercises', () => {
    expect(toggleUsual(['x'], [])).toEqual(['x']);
  });
});

describe('isStaleSession', () => {
  const start = '2026-11-10T18:00:00+05:30';
  const set = '2026-11-10T20:10:00+05:30';
  const at = (iso: string, plusH: number) => Date.parse(iso) + plusH * 3_600_000;
  it('is 6 hours', () => expect(STALE_SESSION_HOURS).toBe(6));
  it('is stale more than 6 hours after the last set', () => {
    expect(isStaleSession(start, set, at(set, 6.01))).toBe(true);
    expect(isStaleSession(start, set, at(set, 5.9))).toBe(false);
  });
  it('uses the start time when no set was logged', () => {
    expect(isStaleSession(start, null, at(start, 7))).toBe(true);
    expect(isStaleSession(start, null, at(start, 1))).toBe(false);
  });
});

describe('sortForPicker', () => {
  const mk = (id: string, category: Exercise['category'] = 'isolation') => ({ id, name: id, category }) as Exercise;
  const lib = new Map([['a', 0], ['b', 1], ['c', 2], ['d', 3]]);
  it('sorts by sessions in the last 56 days, then last date, then library order', () => {
    const list = [mk('a'), mk('b'), mk('c'), mk('d')];
    const stats = new Map([
      ['a', { recentSessions: 1, lastDate: '2026-10-01' }],
      ['b', { recentSessions: 3, lastDate: '2026-09-20' }],
      ['c', { recentSessions: 1, lastDate: '2026-11-01' }],
    ]);
    expect(sortForPicker(list, stats, lib).map((e) => e.id)).toEqual(['b', 'c', 'a', 'd']);
  });
  it('falls back to compound first, then library order, on a fresh install', () => {
    const list = [mk('a'), mk('b', 'compound'), mk('c'), mk('d', 'compound')];
    expect(sortForPicker(list, new Map(), lib).map((e) => e.id)).toEqual(['b', 'd', 'a', 'c']);
  });
  it('does not change the list it was given', () => {
    const list = [mk('b'), mk('a')];
    sortForPicker(list, new Map(), lib);
    expect(list.map((e) => e.id)).toEqual(['b', 'a']);
  });
});

describe('initialOpenGroups', () => {
  const ids = (n: number, p: string) => Array.from({ length: n }, (_, i) => `${p}${i}`);
  it('opens short groups, the first group and the group with the most-used exercise', () => {
    const groups = [
      { id: 'chest', ids: ids(PICKER_COLLAPSE_OVER + 5, 'c') },
      { id: 'shoulders', ids: ids(PICKER_COLLAPSE_OVER + 3, 's') },
      { id: 'triceps', ids: ids(PICKER_COLLAPSE_OVER + 2, 't') },
      { id: 'small', ids: ids(3, 'x') },
    ];
    const stats = new Map([['t4', { recentSessions: 9, lastDate: '2026-11-01' }], ['s1', { recentSessions: 2, lastDate: '2026-11-01' }]]);
    expect([...initialOpenGroups(groups, stats)].sort()).toEqual(['chest', 'small', 'triceps']);
  });
  it('with no history only the first and the short groups are open', () => {
    const groups = [{ id: 'a', ids: ids(12, 'a') }, { id: 'b', ids: ids(12, 'b') }];
    expect([...initialOpenGroups(groups, new Map())]).toEqual(['a']);
  });
});

describe('formatting for the picker and info sheet', () => {
  const ex = (o: Partial<Exercise>) => ({ loadType: 'total', measure: 'reps', ...o }) as Exercise;
  it('lastLine', () => {
    const today = '2026-11-11';
    expect(lastLine({ weightKg: 60, reps: 10 }, ex({}), '2026-11-06', today)).toBe('Last: 60 kg × 10 · 5 days ago');
    expect(lastLine({ weightKg: 62.5, reps: 8 }, ex({}), '2026-11-10', today)).toBe('Last: 62.5 kg × 8 · Yesterday');
    expect(lastLine(null, ex({}), null, today)).toBe('Not done yet');
    expect(lastLine({ weightKg: null, reps: 12 }, ex({ loadType: 'bodyweight' }), '2026-11-11', today)).toBe('Last: BW × 12 · Today');
    expect(lastLine({ weightKg: 0, reps: 0, seconds: 45 }, ex({ measure: 'time_s' }), '2026-11-06', today)).toBe('Last: 45 s · 5 days ago');
  });
  it('formatSetsCompact groups reps under a repeated weight', () => {
    const sets = [{ weightKg: 60, reps: 10 }, { weightKg: 60, reps: 10 }, { weightKg: 60, reps: 9 }];
    expect(formatSetsCompact(sets, ex({}))).toBe('60 × 10, 10, 9');
    expect(formatSetsCompact([{ weightKg: 60, reps: 10 }, { weightKg: 62.5, reps: 8 }], ex({}))).toBe('60 × 10, 62.5 × 8');
  });
  it('prBadge names the record: "New best", with the e1RM when that is the record', () => {
    const base = { bestE1rm: 83.33 };
    expect(prBadge({ ...base, prFlags: [] })).toBeNull();
    expect(prBadge({ ...base, prFlags: ['reps', 'e1rm', 'volume'] })).toBe('New best · est. 1RM 83.3 kg');
    expect(prBadge({ ...base, prFlags: ['weight', 'volume'] })).toBe('New best · heaviest set');
    expect(prBadge({ ...base, prFlags: ['reps'] })).toBe('New best · most reps');
    expect(prBadge({ ...base, prFlags: ['volume'] })).toBe('New best · most volume');
    expect(prBadge({ bestE1rm: null, prFlags: ['e1rm'] })).toBe('New best · most volume'); // cannot happen, but never print "null kg"
  });
  it('trendText', () => {
    expect(trendText(null)).toBe('Trend after 3 workouts');
    expect(trendText({ pctPerWeek: 1.94, label: 'improving' })).toBe('Improving · +1.9% a week');
    expect(trendText({ pctPerWeek: -1.94, label: 'dropping' })).toBe('Dropping · −1.9% a week');
    expect(trendText({ pctPerWeek: 0.02, label: 'flat' })).toBe('Flat · 0.0% a week'); // no sign when it rounds to zero
    expect(trendText({ pctPerWeek: -0.04, label: 'flat' })).toBe('Flat · 0.0% a week');
    expect(trendText({ pctPerWeek: 0.2, label: 'flat' })).toBe('Flat · +0.2% a week');
    expect(trendText({ pctPerWeek: 0, label: 'flat' })).toBe('Flat · 0.0% a week');
  });
  it('formatMinutes reads as a length of time, not a clock', () => {
    expect(formatMinutes(52 * 60_000 + 10_000)).toBe('52 min');
    expect(formatMinutes(65 * 60_000)).toBe('1 h 05 min');
    expect(formatMinutes(0)).toBe('1 min');
  });
  it('pluralize writes 1 exercise and 2 exercises', () => {
    expect(pluralize(1, 'exercise')).toBe('1 exercise');
    expect(pluralize(2, 'exercise')).toBe('2 exercises');
    expect(pluralize(0, 'exercise')).toBe('0 exercises');
    expect(pluralize(1, 'set')).toBe('1 set');
    expect(pluralize(3, 'set')).toBe('3 sets');
  });
  it('the resume card line reads "1 exercise · 1 set" and "2 exercises · 3 sets"', () => {
    expect(resumeCardLine('pull', 1, 1, 0)).toBe('Pull · 1 exercise · 1 set · 0:00');
    expect(resumeCardLine('push', 2, 3, 8 * 3_600_000)).toBe('Push · 2 exercises · 3 sets · 8h 00m');
  });
  it('formatDateWeekday', () => {
    expect(formatDateWeekday('2026-11-04')).toBe('Wed 4 Nov');
  });
  it('staleDayWord', () => {
    expect(staleDayWord('2026-11-10', '2026-11-11')).toBe("yesterday's");
    expect(staleDayWord('2026-11-11', '2026-11-11')).toBe("today's");
    expect(staleDayWord('2026-11-04', '2026-11-11')).toBe("Wednesday's");
  });
});

describe('seed sanity for the picker', () => {
  it('every library exercise has a library index', () => {
    expect(new Set(SEED.exercises.map((e) => e.id)).size).toBe(SEED.exercises.length);
  });
});
