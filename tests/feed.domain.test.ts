import { describe, expect, it } from 'vitest';
import { buildFeed, filterFeed, groupFeedByWeek, type FeedHistory, type FeedLabels } from '@/domain/feed';
import type { EntryStat, PainMark } from '@/types';

const NAMES: Record<string, string> = { bench: 'Bench press', squat: 'Squat', dip: 'Dips', dl: 'Deadlift', row: 'Row' };
const labels: FeedLabels = {
  exercise: (id) => NAMES[id] ?? id,
  location: (m) => `${m.side === 'r' ? 'right ' : m.side === 'l' ? 'left ' : ''}${m.locationId}`,
};

let n = 0;
const stat = (exerciseId: string, date: string, topLoadKg: number | null, o: Partial<EntryStat> = {}): EntryStat => ({
  entryId: `e${++n}`, exerciseId, date, workingSets: 3, topLoadKg, bestE1rm: topLoadKg, volumeKg: 1000, bestReps: 8, repsBySet: [8], bestRepsByLoad: {}, prFlags: [], ...o,
});
const empty: FeedHistory = { stats: [], sessions: [], pain: [], weights: [] };
const feed = (h: Partial<FeedHistory>, today = '2026-12-31') => buildFeed({ ...empty, ...h }, today, labels);
const texts = (h: Partial<FeedHistory>, today?: string) => feed(h, today).map((e) => e.text);

describe('buildFeed: new exercise and weight changes', () => {
  it('spec example: bench press 60 then 62.5 gives "Bench press +2.5 kg (60 → 62.5)"', () => {
    const t = texts({ stats: [stat('bench', '2026-10-01', 60), stat('bench', '2026-10-08', 62.5)] });
    expect(t).toContain('Bench press +2.5 kg (60 → 62.5)');
  });
  it('the first workout of an exercise is "Added …"', () => {
    const e = feed({ stats: [stat('bench', '2026-10-01', 60)] });
    expect(e.map((x) => x.text)).toEqual(['Added Bench press']);
    expect(e[0]).toMatchObject({ kind: 'new', group: 'changes', date: '2026-10-01', link: { type: 'exercise', id: 'bench' } });
  });
  it('no event when the top load did not change', () => {
    expect(texts({ stats: [stat('bench', '2026-10-01', 60), stat('bench', '2026-10-08', 60)] })).toEqual(['Added Bench press']);
  });
  it('weight down: at least 5% lower outside a deload', () => {
    expect(texts({ stats: [stat('squat', '2026-10-01', 90), stat('squat', '2026-10-08', 80)] })).toContain('Squat −10 kg (90 → 80)');
  });
  it('a drop under 5% is not reported', () => {
    expect(texts({ stats: [stat('squat', '2026-10-01', 90), stat('squat', '2026-10-08', 86)] })).toEqual(['Added Squat']);
  });
  it('a drop in a deload week is not reported', () => {
    const sessions = [{ id: 's', date: '2026-10-08', isDeload: true }];
    expect(texts({ stats: [stat('squat', '2026-10-01', 90), stat('squat', '2026-10-08', 70)], sessions })).not.toContain('Squat −20 kg (90 → 70)');
  });
});

describe('buildFeed: dropped and back again', () => {
  const dips = [stat('dip', '2026-08-10', 0), stat('dip', '2026-08-24', 0), stat('dip', '2026-09-07', 0)];
  it('dropped appears once, dated day 21 after the last time, after 3 or more sessions in the 56 days before', () => {
    const e = feed({ stats: dips }, '2026-12-31').filter((x) => x.kind === 'dropped');
    expect(e).toHaveLength(1);
    expect(e[0].date).toBe('2026-09-28');
    expect(e[0].text).toBe('Dropped Dips: last done 3 weeks ago');
    expect(e[0].link).toEqual({ type: 'exercise', id: 'dip' });
  });
  it('not before day 21', () => {
    expect(feed({ stats: dips }, '2026-09-27').some((x) => x.kind === 'dropped')).toBe(false);
    expect(feed({ stats: dips }, '2026-09-28').some((x) => x.kind === 'dropped')).toBe(true);
  });
  it('not with fewer than 3 sessions in the 56 days before', () => {
    expect(feed({ stats: dips.slice(1) }, '2026-12-31').some((x) => x.kind === 'dropped')).toBe(false);
    const spread = [stat('dip', '2026-06-01', 0), stat('dip', '2026-07-20', 0), stat('dip', '2026-09-07', 0)];
    expect(feed({ stats: spread }, '2026-12-31').some((x) => x.kind === 'dropped')).toBe(false);
  });
  it('coming back after the drop gives "Back to …", and does not repeat dropped', () => {
    const all = [...dips, stat('dip', '2026-10-12', 0)]; // 35 days after 2026-09-07
    const e = feed({ stats: all }, '2026-10-20');
    expect(e.filter((x) => x.kind === 'dropped')).toHaveLength(1);
    const back = e.filter((x) => x.kind === 'back');
    expect(back).toHaveLength(1);
    expect(back[0]).toMatchObject({ date: '2026-10-12', text: 'Back to Dips after 5 weeks' });
  });
  it('a gap of 20 days is not a "back again"; 21 days is', () => {
    expect(feed({ stats: [stat('row', '2026-10-01', 50), stat('row', '2026-10-21', 50)] }).some((x) => x.kind === 'back')).toBe(false);
    expect(feed({ stats: [stat('row', '2026-10-01', 50), stat('row', '2026-10-22', 50)] }).some((x) => x.kind === 'back')).toBe(true);
  });
});

describe('buildFeed: records', () => {
  it('names the record type and the value, best type first', () => {
    const base = stat('dl', '2026-10-01', 140);
    const pr = stat('dl', '2026-10-08', 150, { bestE1rm: 152, prFlags: ['weight', 'e1rm'] });
    const e = feed({ stats: [base, pr] }).filter((x) => x.kind === 'pr');
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ text: 'e1RM PR on Deadlift: 152 kg', group: 'records' });
  });
  it('a weight-only record says so', () => {
    const e = feed({ stats: [stat('dl', '2026-10-01', 140), stat('dl', '2026-10-08', 150, { bestE1rm: null, prFlags: ['weight'] })] }).filter((x) => x.kind === 'pr');
    expect(e[0].text).toBe('Weight PR on Deadlift: 150 kg');
  });
});

describe('buildFeed: deload, pain, body weight', () => {
  it('a deload week starts and ends (7 days after it started)', () => {
    const sessions = [{ id: 'a', date: '2026-10-06', isDeload: true }, { id: 'b', date: '2026-10-08', isDeload: true }, { id: 'c', date: '2026-10-01', isDeload: false }];
    const e = feed({ sessions }, '2026-12-31').filter((x) => x.kind.startsWith('deload'));
    expect(e.map((x) => [x.date, x.text])).toEqual([['2026-10-13', 'Deload week ended'], ['2026-10-06', 'Deload week started']]);
    expect(feed({ sessions }, '2026-10-10').filter((x) => x.kind === 'deload_end')).toEqual([]);
  });
  const mark = (id: string, sessionId: string, date: string, o: Partial<PainMark> = {}): PainMark => ({
    id, sessionId, entryId: null, kind: 'joint', locationId: 'knee', side: 'r', severity: 2, createdAt: `${date}T18:00:00+05:30`, ...o,
  });
  it('the first pain mark at a place, and a place becoming recurring (3 workouts within 14 days)', () => {
    const pain = [mark('1', 's1', '2026-10-01'), mark('2', 's2', '2026-10-05'), mark('3', 's3', '2026-10-09')];
    const e = feed({ pain }).filter((x) => x.group === 'health');
    expect(e.map((x) => x.text)).toEqual(['Recurring: right knee', 'First pain mark: right knee']);
    expect(e[0].date).toBe('2026-10-09');
  });
  it('3 marks in the same workout are not recurring; marks more than 14 days apart are not either', () => {
    expect(texts({ pain: [mark('1', 's1', '2026-10-01'), mark('2', 's1', '2026-10-01'), mark('3', 's1', '2026-10-01')] })).toEqual(['First pain mark: right knee']);
    expect(texts({ pain: [mark('1', 's1', '2026-10-01'), mark('2', 's2', '2026-10-20'), mark('3', 's3', '2026-11-10')] })).toEqual(['First pain mark: right knee']);
  });
  it('a muscle mark links to the muscle; a joint mark links to the workout', () => {
    const m = feed({ pain: [mark('1', 's1', '2026-10-01', { kind: 'muscle', locationId: 'biceps', side: 'l' })] })[0];
    expect(m.link).toEqual({ type: 'muscle', id: 'biceps' });
    expect(feed({ pain: [mark('1', 's1', '2026-10-01')] })[0].link).toEqual({ type: 'session', id: 's1' });
  });
  it('body weight: the 7-day average moves 1 kg or more from 4 weeks before, reported once', () => {
    const weights = [];
    for (let d = 1; d <= 28; d++) weights.push({ date: `2026-10-${String(d).padStart(2, '0')}`, weightKg: 70 });
    for (let d = 29; d <= 31; d++) weights.push({ date: `2026-10-${d}`, weightKg: 72 });
    for (let d = 1; d <= 14; d++) weights.push({ date: `2026-11-${String(d).padStart(2, '0')}`, weightKg: 72 });
    const e = feed({ weights }).filter((x) => x.kind === 'bodyweight');
    expect(e).toHaveLength(1);
    expect(e[0].text).toMatch(/^Body weight \+\d(\.\d)? kg in 4 weeks$/);
    expect(e[0].group).toBe('health');
  });
  it('no body weight event for small moves', () => {
    const weights = Array.from({ length: 40 }, (_, i) => ({ date: new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10), weightKg: 70 + i * 0.01 }));
    expect(feed({ weights }).some((x) => x.kind === 'bodyweight')).toBe(false);
  });
});

describe('feed order, future events, groups, filters', () => {
  const h: Partial<FeedHistory> = {
    stats: [stat('bench', '2026-10-01', 60), stat('bench', '2026-10-08', 62.5, { prFlags: ['e1rm'], bestE1rm: 80 }), stat('bench', '2026-10-15', 65)],
  };
  it('stopping again after coming back is a second dropped event', () => {
    const all = [stat('dip', '2026-08-10', 0), stat('dip', '2026-08-24', 0), stat('dip', '2026-09-07', 0), stat('dip', '2026-10-12', 0)];
    expect(feed({ stats: all }, '2026-12-31').filter((x) => x.kind === 'dropped').map((x) => x.date)).toEqual(['2026-11-02', '2026-09-28']);
  });
  it('is newest first, and ignores events after today', () => {
    const e = feed(h, '2026-10-10');
    expect(e.every((x) => x.date <= '2026-10-10')).toBe(true);
    expect(e[0].date >= e[e.length - 1].date).toBe(true);
  });
  it('filters: Changes, Records, Health, All', () => {
    const e = feed(h);
    expect(filterFeed(e, 'all')).toHaveLength(e.length);
    expect(filterFeed(e, 'records').every((x) => x.group === 'records')).toBe(true);
    expect(filterFeed(e, 'changes').some((x) => x.kind === 'up')).toBe(true);
    expect(filterFeed(e, 'health')).toEqual([]);
  });
  it('groups by week, Monday start, newest week first', () => {
    const g = groupFeedByWeek(feed(h, '2026-10-20'));
    expect(g.map((x) => x.weekStart)).toEqual(['2026-10-12', '2026-10-05', '2026-09-28']);
    expect(g[0].events.every((x) => x.date >= '2026-10-12')).toBe(true);
  });
});
