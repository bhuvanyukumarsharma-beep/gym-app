import { describe, expect, it } from 'vitest';
import { buildFeed, filterFeed, groupFeedByWeek } from '@/domain/feed';
import { deloadSpans, inRange, records, repRecords, sessionPoints, sparkValues } from '@/domain/chart';
import { bigHistory } from './fixtures/big';
import { heatLevels, HEAT_WEEKS, weekWindow, weeklySetsByMuscle, type HeatMode } from '@/domain/heat';
import { pushPullPerWeek, sessionsPerWeek } from '@/domain/balance';
import { relativeStrength, topCompoundLifts, weightChange, weightSeries } from '@/domain/bodytrend';
import { SEED } from '@/data/seed';
import type { Exercise, FeltMark } from '@/types';

const LIMIT_MS = 500;
const today = '2026-11-12';
const { history, exerciseIds } = bigHistory();
const labels = { exercise: (id: string) => id, location: () => 'x' };

function time<T>(fn: () => T): { ms: number; value: T } {
  const t = performance.now();
  const value = fn();
  return { ms: performance.now() - t, value };
}

describe('speed with 750 sessions (about 5 years)', () => {
  it('the fixture really has 750 workouts and thousands of entries', () => {
    expect(history.sessions).toHaveLength(750);
    expect(history.stats.length).toBe(4500);
  });

  it('the whole changes feed builds in well under 500 ms, then groups and filters', () => {
    const { ms, value } = time(() => groupFeedByWeek(filterFeed(buildFeed(history, today, labels), 'all')));
    console.log(`buildFeed + group: ${ms.toFixed(1)} ms, ${value.length} weeks`);
    expect(ms).toBeLessThan(LIMIT_MS);
    expect(value.length).toBeGreaterThan(50);
  });

  it('the exercise list data (sparklines and last stat for every exercise) is fast', () => {
    const { ms } = time(() => {
      const by = new Map<string, typeof history.stats>();
      for (const s of history.stats) by.set(s.exerciseId, [...(by.get(s.exerciseId) ?? []), s]);
      return exerciseIds.map((id) => sparkValues(by.get(id) ?? []));
    });
    console.log(`sparklines: ${ms.toFixed(1)} ms`);
    expect(ms).toBeLessThan(LIMIT_MS);
  });

  it('one exercise detail (series, ranges, deload spans, records, rep records) is fast', () => {
    const stats = history.stats.filter((s) => s.exerciseId === 'ex0');
    const deloads = new Set(history.sessions.filter((s) => s.isDeload).map((s) => s.date));
    const { ms } = time(() => {
      const pts = sessionPoints(stats, deloads);
      for (const r of ['4w', '12w', '6m', '1y', 'all'] as const) inRange(pts, r, today);
      deloadSpans(deloads);
      records(stats);
      return repRecords(stats);
    });
    console.log(`exercise detail: ${ms.toFixed(1)} ms for ${stats.length} sessions`);
    expect(ms).toBeLessThan(LIMIT_MS);
  });

  // The Muscles, Balance and Body weight tabs (M4b), over the same 750 sessions.
  const ids = SEED.muscleRegions.map((r) => r.id);
  const exById = new Map<string, Exercise>(
    exerciseIds.map((id, i) => [id, { id, category: i % 3 === 0 ? 'isolation' : 'compound', measure: 'reps', primary: [ids[i % ids.length]], secondary: [ids[(i + 5) % ids.length]] } as unknown as Exercise]),
  );
  const felt: FeltMark[] = history.stats.filter((_, i) => i % 2 === 0).map((s) => ({ entryId: s.entryId, muscleId: exById.get(s.exerciseId)!.primary[0], level: 2, source: 'edited' }));
  const dayOf = ['push', 'pull', 'legs'] as const;
  const sessions = history.sessions.map((s, i) => ({ date: s.date, day: dayOf[i % 3] }));
  const logs = history.weights.map((w, i) => ({ id: `w${i}`, date: w.date, weightKg: w.weightKg }));

  it('the Muscles tab data (every mode and week) is fast', () => {
    const { ms } = time(() => {
      for (const mode of ['volume', 'felt', 'pain'] as HeatMode[]) {
        for (const w of HEAT_WEEKS) heatLevels(mode, { regions: SEED.muscleRegions, exById, stats: history.stats, felt, pain: history.pain, today, week: w.key });
      }
      return weeklySetsByMuscle(history.stats, exById, weekWindow('this', today));
    });
    console.log(`muscles tab: ${ms.toFixed(1)} ms`);
    expect(ms).toBeLessThan(LIMIT_MS);
  });

  it('the Balance tab data is fast', () => {
    const { ms } = time(() => [sessionsPerWeek(sessions, today), pushPullPerWeek(history.stats, exById, today), weeklySetsByMuscle(history.stats, exById, weekWindow('this', today))]);
    console.log(`balance tab: ${ms.toFixed(1)} ms`);
    expect(ms).toBeLessThan(LIMIT_MS);
  });

  it('the Body weight tab data (series, change, relative strength for 4 lifts) is fast', () => {
    const { ms, value } = time(() => {
      const series = weightSeries(logs);
      weightChange(logs, today);
      const lifts = topCompoundLifts(history.stats, exById);
      return { series, rel: lifts.map((id) => relativeStrength(history.stats.filter((s) => s.exerciseId === id), logs)) };
    });
    console.log(`body weight tab: ${ms.toFixed(1)} ms, ${value.series.length} weigh-ins`);
    expect(value.series.length).toBe(375);
    expect(ms).toBeLessThan(LIMIT_MS);
  });
});
