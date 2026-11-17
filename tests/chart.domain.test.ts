import { describe, expect, it } from 'vitest';
import { deloadSpans, inRange, lastTopLine, metricFor, records, repRecords, sessionPoints, sparkValues, weekStartMonday } from '@/domain/chart';
import { entryStat } from '@/domain/calc';
import { entry, exercise, set } from './fixtures/calc';
import type { EntryStat } from '@/types';

const ex = exercise({ id: 'bench' });

/** Build stats the way finishing workouts does, so PR flags are real. */
function history(sessions: { date: string; sets: ReturnType<typeof set>[] }[], e = ex): EntryStat[] {
  const out: EntryStat[] = [];
  sessions.forEach((s, i) => out.push(entryStat(entry(`e${i}`, s.date, e.id), s.sets, e, null, out.slice())));
  return out;
}

const spec = history([
  { date: '2026-10-01', sets: [set(60, 10)] },
  { date: '2026-10-08', sets: [set(62.5, 8)] },
  { date: '2026-10-15', sets: [set(62.5, 10)] },
]);

describe('sessionPoints', () => {
  it('spec example: 60×10, 62.5×8, 62.5×10 chart as 80.0, 79.2, 83.3', () => {
    expect(sessionPoints(spec, new Set()).map((p) => p.value)).toEqual([80, 79.2, 83.3]);
  });
  it('is oldest first, carries top load and volume, and marks sessions that set a record', () => {
    const pts = sessionPoints([...spec].reverse(), new Set());
    expect(pts.map((p) => p.date)).toEqual(['2026-10-01', '2026-10-08', '2026-10-15']);
    expect(pts[1].topLoadKg).toBe(62.5);
    expect(pts[1].volumeKg).toBe(500);
    expect(pts[0].pr).toBe(false); // the first workout has nothing to beat
    expect(pts[1].pr).toBe(true);
  });
  it('marks sessions on a deload date', () => {
    const pts = sessionPoints(spec, new Set(['2026-10-08']));
    expect(pts.map((p) => p.deload)).toEqual([false, true, false]);
  });
  it('for time exercises the value is the best seconds, and stays null when nothing was logged', () => {
    const plank = exercise({ id: 'plank', measure: 'time_s' });
    const stats = history([{ date: '2026-10-01', sets: [set(null, null, 'working', { seconds: 45 })] }], plank);
    expect(sessionPoints(stats, new Set())[0].value).toBe(45);
  });
});

describe('metricFor', () => {
  it('uses e1RM when stats have one, otherwise the exercise measure', () => {
    expect(metricFor({ measure: 'reps' }, spec)).toBe('e1rm');
    expect(metricFor({ measure: 'time_s' }, [])).toBe('seconds');
    expect(metricFor({ measure: 'distance_m' }, [])).toBe('metres');
    expect(metricFor({ measure: 'reps' }, [{ ...spec[0], bestE1rm: null }])).toBe('reps');
  });
});

describe('inRange', () => {
  const pts = sessionPoints(spec, new Set());
  it('keeps points from (today minus the range) up to today; the first day of the window counts', () => {
    expect(inRange(pts, '4w', '2026-11-12').map((p) => p.date)).toEqual(['2026-10-15']); // exactly 28 days back
    expect(inRange(pts, '4w', '2026-11-13')).toEqual([]);
    expect(inRange(pts, '4w', '2026-10-20')).toHaveLength(3);
  });
  it('12 weeks is 84 days, 6 months 183, 1 year 365, and All keeps everything', () => {
    expect(inRange(pts, '12w', '2027-01-10')).toHaveLength(0);
    expect(inRange(pts, '12w', '2026-11-12')).toHaveLength(3);
    expect(inRange(pts, '6m', '2027-04-16')).toHaveLength(1);
    expect(inRange(pts, '1y', '2027-10-01')).toHaveLength(3);
    expect(inRange(pts, 'all', '2035-01-01')).toHaveLength(3);
  });
  it('ignores points after today', () => {
    expect(inRange(pts, 'all', '2026-10-10')).toHaveLength(2);
  });
});

describe('deloadSpans', () => {
  it('merges deload sessions within a week into one span covering the week', () => {
    expect(deloadSpans(['2026-10-06', '2026-10-08', '2026-10-10'])).toEqual([{ from: '2026-10-06', to: '2026-10-12' }]);
  });
  it('keeps far-apart deloads as separate spans, and is empty with none', () => {
    expect(deloadSpans(['2026-09-01', '2026-10-20']).map((s) => s.from)).toEqual(['2026-09-01', '2026-10-20']);
    expect(deloadSpans([])).toEqual([]);
  });
});

describe('records', () => {
  const stats = history([
    { date: '2026-10-01', sets: [set(60, 10), set(60, 8)] },
    { date: '2026-10-08', sets: [set(70, 5), set(60, 12)] },
    { date: '2026-10-15', sets: [set(65, 8)] },
  ]);
  it('finds the best weight, e1RM, volume and reps, each with its date', () => {
    const r = records(stats);
    expect(r.weight).toEqual({ value: 70, date: '2026-10-08' });
    expect(r.e1rm).toEqual({ value: 82.3, date: '2026-10-15' }); // 65 × 8; sets above 10 reps are not used for e1RM
    expect(r.volume).toEqual({ value: 60 * 10 + 60 * 8, date: '2026-10-01' });
    expect(r.reps).toMatchObject({ value: 12, date: '2026-10-08', loadKg: 60 });
  });
  it('is all null with no history', () => {
    expect(records([])).toEqual({ weight: null, e1rm: null, volume: null, reps: null });
  });
  it('repRecords lists the best reps at every load used, heaviest first, with the date', () => {
    expect(repRecords(stats)).toEqual([
      { loadKg: 70, reps: 5, date: '2026-10-08' },
      { loadKg: 65, reps: 8, date: '2026-10-15' },
      { loadKg: 60, reps: 12, date: '2026-10-08' },
    ]);
  });
});

describe('lastTopLine and sparkValues', () => {
  it('writes the heaviest set as load × reps', () => {
    expect(lastTopLine(spec[2], ex)).toBe('62.5 kg × 10');
  });
  it('bodyweight exercises with no load show reps; time shows seconds', () => {
    const dip = exercise({ id: 'dip', loadType: 'bodyweight' });
    const s = history([{ date: '2026-10-01', sets: [set(null, 12)] }], dip)[0];
    expect(lastTopLine({ ...s, topLoadKg: null }, dip)).toBe('12 reps');
    expect(lastTopLine({ ...s, topLoadKg: null, bestReps: 45 }, exercise({ measure: 'time_s' }))).toBe('45 s');
    expect(lastTopLine({ ...s, topLoadKg: null, bestReps: null }, dip)).toBeNull();
  });
  it('sparkValues gives the last 8 session values, oldest first', () => {
    const many = history(Array.from({ length: 10 }, (_, i) => ({ date: `2026-09-${String(i + 1).padStart(2, '0')}`, sets: [set(50 + i, 10)] })));
    const v = sparkValues(many);
    expect(v).toHaveLength(8);
    expect(v[7]).toBeGreaterThan(v[0]);
  });
});

describe('weekStartMonday', () => {
  it('weeks start on Monday', () => {
    expect(weekStartMonday('2026-11-12')).toBe('2026-11-09'); // a Thursday
    expect(weekStartMonday('2026-11-09')).toBe('2026-11-09');
    expect(weekStartMonday('2026-11-15')).toBe('2026-11-09'); // a Sunday
  });
});
