import { describe, expect, it } from 'vitest';
import { buildCoachPayload, hasRecentPain, isThinData, payloadHash, weekdayOf } from '@/domain/coach';
import { validatePayload } from '@/domain/coachSchema';
import { COACH_MAX_LIFTS, COACH_MAX_PAIN, COACH_MAX_RULES, COACH_MAX_SETS } from '@/domain/constants';
import { EXERCISES, PPL, TODAY, felt, history, painMark, suggestion } from './fixtures/coach';

const json = (x: unknown) => JSON.stringify(x);

describe('buildCoachPayload', () => {
  it('has the versioned shape and passes its own validator', () => {
    const p = buildCoachPayload(history(PPL), TODAY);
    expect(p.schemaVersion).toBe(1);
    expect(p.today).toBe(TODAY);
    expect(p.weekday).toBe('Wed');
    expect(p.goal).toBe('gain');
    expect(Object.keys(p).sort()).toEqual(['bodyweight', 'goal', 'heatmap', 'last14Days', 'lastSession', 'lifts', 'limits', 'pain', 'ruleSuggestions', 'schemaVersion', 'today', 'weekday', 'weeklySets'].sort());
    const check = validatePayload(p);
    expect(check.ok ? 'ok' : check.reason).toBe('ok');
  });

  it('sends the newest workout with its sets in order', () => {
    const p = buildCoachPayload(history(PPL), TODAY);
    expect(p.lastSession?.date).toBe('2026-11-16');
    expect(p.lastSession?.day).toBe('push');
    expect(p.lastSession?.exercises.map((e) => e.name)).toEqual(['Barbell Bench Press', 'Overhead Press']);
    expect(p.lastSession?.exercises[0].sets).toEqual([{ kg: 62.5, reps: 10 }, { kg: 62.5, reps: 9 }, { kg: 62.5, reps: 9 }]);
  });

  it('lists the last 14 days with counts and volume', () => {
    const p = buildCoachPayload(history(PPL), TODAY);
    expect(p.last14Days.map((d) => d.date)).toEqual(['2026-11-05', '2026-11-09', '2026-11-12', '2026-11-16']);
    expect(p.last14Days[0]).toEqual({ date: '2026-11-05', day: 'push', exercises: 2, sets: 5, volumeKg: Math.round(62.5 * 23 + 40 * 17) });
  });

  it('picks the main lifts (compound first, most done), newest session first, with the trend', () => {
    const p = buildCoachPayload(history(PPL), TODAY);
    expect(p.lifts.length).toBeLessThanOrEqual(COACH_MAX_LIFTS);
    expect(p.lifts[0].name).toBe('Barbell Bench Press');
    expect(p.lifts[0].recent.map((r) => r.date)).toEqual(['2026-11-16', '2026-11-05', '2026-10-29']);
    expect(p.lifts[0].recent[0].bestSet).toEqual({ kg: 62.5, reps: 10 });
    expect(p.lifts[0].recent[0].e1rmKg).toBe(83.3);
    expect(p.lifts[0].trend).toBe('up');
    expect(p.lifts.some((l) => l.name === 'Dumbbell Curl')).toBe(false); // isolation comes after 6 compounds
  });

  it('counts this week\'s sets per muscle against the targets and sorts them into under, within and over', () => {
    const p = buildCoachPayload(history(PPL), TODAY);
    expect(p.weeklySets).toHaveLength(23);
    const chest = p.weeklySets.find((w) => w.region === 'chest_lower')!;
    expect(chest.sets).toBe(3); // Monday's bench only; earlier weeks do not count
    expect(p.heatmap.under).toContain('chest_lower');
    expect([...p.heatmap.under, ...p.heatmap.within, ...p.heatmap.over].sort()).toEqual(p.weeklySets.map((w) => w.region).sort());
    expect(p.limits.daysIntoWeek).toBe(3);
  });

  it('caps the last workout at 60 sets, cutting from the end the same way each time', () => {
    const big = Array.from({ length: 8 }, (_, i) => [[...EXERCISES.keys()][i], Array.from({ length: 9 }, () => [50, 10] as [number, number])] as [string, [number, number][]]);
    const input = history([...PPL, { date: '2026-11-17', day: 'other', work: big }]);
    const a = buildCoachPayload(input, TODAY);
    const total = a.lastSession!.exercises.reduce((n, e) => n + e.sets.length, 0);
    expect(total).toBe(COACH_MAX_SETS);
    expect(a.limits.setsTruncated).toBe(true);
    expect(a.lastSession!.exercises.map((e) => e.sets.length)).toEqual([9, 9, 9, 9, 9, 9, 6]);
    expect(json(buildCoachPayload(input, TODAY))).toBe(json(a));
    expect(validatePayload(a).ok).toBe(true);
  });

  it('caps pain at 14 marks (newest first) and rule findings at 10 (most important first)', () => {
    const pain = Array.from({ length: 20 }, (_, i) => painMark(`p${String(i).padStart(2, '0')}`, { createdAt: `2026-11-${String(5 + (i % 12)).padStart(2, '0')}T10:00:00+05:30` }));
    const suggestions = Array.from({ length: 15 }, (_, i) => suggestion(`g${i}`, { priority: 15 - i }));
    const p = buildCoachPayload(history(PPL, { pain, suggestions }), TODAY);
    expect(p.pain).toHaveLength(COACH_MAX_PAIN);
    expect(p.limits.painTruncated).toBe(true);
    expect(p.pain[0].date >= p.pain[p.pain.length - 1].date).toBe(true);
    expect(p.ruleSuggestions).toHaveLength(COACH_MAX_RULES);
    expect(p.ruleSuggestions[0].title).toBe('Bench press has stalled for 4 workouts.');
    expect(p.ruleSuggestions[0].reason).toBe('Last 4: 62.5 × 8, 8, 9, 10');
  });

  it('leaves out dismissed findings and pain older than 14 days', () => {
    const p = buildCoachPayload(
      history(PPL, {
        pain: [painMark('old', { createdAt: '2026-11-01T10:00:00+05:30' }), painMark('new')],
        suggestions: [suggestion('a', { dismissedUntil: '2026-11-25' }), suggestion('b', { message: 'Hamstrings low' })],
      }),
      TODAY,
    );
    expect(p.pain).toEqual([{ kind: 'joint', location: 'shoulder', side: 'r', severity: 2, type: 'joint', date: '2026-11-16' }]);
    expect(p.ruleSuggestions.map((r) => r.title)).toEqual(['Hamstrings low']);
  });

  it('adds felt marks you edited (not untouched defaults) and pain marks to their exercise', () => {
    const p = buildCoachPayload(history(PPL, { felt: [felt('s7e1', 'chest_lower', 2), felt('s7e1', 'triceps', 1), felt('s7e2', 'delt_front', 2, 'default')], pain: [painMark('p1')] }), TODAY);
    const [bench, press] = p.lastSession!.exercises;
    expect(bench.felt).toEqual([{ region: 'chest_lower', level: 2 }, { region: 'triceps', level: 1 }]);
    expect(bench.pain).toEqual([{ region: 'shoulder', severity: 2, type: 'joint' }]);
    expect(press.felt).toEqual([]);
    expect(hasRecentPain(p)).toBe(true);
  });

  it('sends body weight as the last 5 weigh-ins (newest first) and the 7-day average', () => {
    const logs = ['2026-11-10', '2026-11-12', '2026-11-14', '2026-11-15', '2026-11-16', '2026-11-17'].map((date, i) => ({ date, weightKg: 80 + i * 0.1 }));
    const p = buildCoachPayload(history(PPL, { logs }), TODAY);
    expect(p.bodyweight.recent.map((r) => r.date)).toEqual(['2026-11-17', '2026-11-16', '2026-11-15', '2026-11-14', '2026-11-12']);
    expect(p.bodyweight.recent[0].kg).toBe(80.5);
    expect(p.bodyweight.avg7Kg).toBe(80.3);
  });

  it('contains no names, notes or times of day: only dates', () => {
    const p = buildCoachPayload(history(PPL, { pain: [painMark('p1')], suggestions: [suggestion('a')] }), TODAY);
    const text = json(p);
    expect(text).not.toContain('secret note text');
    expect(text).not.toContain('private pain note');
    expect(text).not.toMatch(/T\d{2}:\d{2}/);
    expect(text).not.toMatch(/\+05:30/);
    expect(text).not.toContain('note');
    for (const d of text.match(/"\d{4}-\d{2}-\d{2}[^"]*"/g) ?? []) expect(d).toMatch(/^"\d{4}-\d{2}-\d{2}"$/);
  });

  it('works with no history at all', () => {
    const p = buildCoachPayload(history([]), TODAY);
    expect(p.lastSession).toBeNull();
    expect(p.last14Days).toEqual([]);
    expect(p.lifts).toEqual([]);
    expect(p.bodyweight).toEqual({ recent: [], avg7Kg: null });
    expect(p.limits).toEqual({ sessionsInLast28Days: 0, sessionsTotal: 0, daysIntoWeek: 3, setsTruncated: false, painTruncated: false });
    expect(isThinData(p)).toBe(true);
    expect(validatePayload(p).ok).toBe(true);
  });

  it('says the data is thin with fewer than 3 workouts in 28 days', () => {
    expect(isThinData(buildCoachPayload(history(PPL.slice(-2)), TODAY))).toBe(true);
    expect(isThinData(buildCoachPayload(history(PPL.slice(-3)), TODAY))).toBe(false);
    expect(isThinData(buildCoachPayload(history(PPL.slice(0, 3)), '2026-12-20'))).toBe(true);
  });

  it('ignores anything after today', () => {
    const p = buildCoachPayload(history(PPL), '2026-11-10');
    expect(p.lastSession?.date).toBe('2026-11-09');
  });

  it('gives the same output for the same input, and a stable hash', () => {
    const a = buildCoachPayload(history(PPL, { pain: [painMark('p1'), painMark('p2', { createdAt: '2026-11-16T18:30:00+05:30' })] }), TODAY);
    const b = buildCoachPayload(history(PPL, { pain: [painMark('p2', { createdAt: '2026-11-16T18:30:00+05:30' }), painMark('p1')] }), TODAY);
    expect(json(a)).toBe(json(b));
    expect(payloadHash(a)).toBe(payloadHash(b));
    expect(payloadHash(a)).toMatch(/^[0-9a-f]{8}$/);
    expect(payloadHash(buildCoachPayload(history(PPL), '2026-11-19'))).not.toBe(payloadHash(a));
  });

  it('never reads anything from progress photos', () => {
    const input = history(PPL);
    const photos = [{ id: 'PHOTO-ID-1', date: '2026-11-17', pose: 'front', blob: 'PHOTO-BLOB', bodyweightKg: 81.2, note: 'PHOTO-NOTE' }];
    // Photos are not part of CoachInput; even a caller that passes them along by mistake gets nothing from them into the payload.
    const p = buildCoachPayload({ ...input, progressPhotos: photos } as never, TODAY);
    const text = json(p);
    for (const marker of ['PHOTO-ID-1', 'PHOTO-BLOB', 'PHOTO-NOTE', '81.2', '"front"', 'pose'])expect(text).not.toContain(marker);
  });

  it('names weekdays from the date alone', () => {
    expect(['2026-11-16', '2026-11-22'].map(weekdayOf)).toEqual(['Mon', 'Sun']);
  });
});
