import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ProgressChart } from '@/components/charts/ProgressChart';
import { Sparkline } from '@/components/charts/Sparkline';
import { ChartEmpty } from '@/components/charts/ChartEmpty';
import { PushPullChart, SessionsChart } from '@/components/charts/BalanceCharts';
import { WeightChart } from '@/components/charts/WeightChart';
import { SetsBar } from '@/components/progress/SetsBar';
import { lastWeekStarts } from '@/domain/balance';

describe('every chart has an empty state instead of a blank area', () => {
  it('ChartEmpty shows its message', () => {
    expect(renderToStaticMarkup(createElement(ChartEmpty, { message: 'Nothing yet' }))).toContain('Nothing yet');
  });
  it('the progress chart with no points says what to do', () => {
    const html = renderToStaticMarkup(createElement(ProgressChart, { points: [], metric: 'e1rm', mode: 'strength', unit: 'kg', deloads: [], selected: null, onSelect: () => {} }));
    expect(html).toContain('Log this exercise twice to see your progress line.');
  });
  it('the progress chart with a single point also asks for a second session', () => {
    const point = { entryId: 'e', date: '2026-10-01', value: 80, topLoadKg: 60, volumeKg: 600, pr: false, deload: false };
    const html = renderToStaticMarkup(createElement(ProgressChart, { points: [point], metric: 'e1rm', mode: 'strength', unit: 'kg', deloads: [], selected: null, onSelect: () => {} }));
    expect(html).toContain('Log this exercise twice to see your progress line.');
  });
  it('the sparkline with fewer than 2 values draws a flat placeholder, not a blank', () => {
    const html = renderToStaticMarkup(createElement(Sparkline, { values: [] }));
    expect(html).toContain('<svg');
  });
  it('the workouts per week chart says what to do when there are none', () => {
    const weeks = lastWeekStarts('2026-11-12').map((weekStart) => ({ weekStart, push: 0, pull: 0, legs: 0, other: 0, cali: 0 }));
    expect(renderToStaticMarkup(createElement(SessionsChart, { weeks }))).toContain('Finish a workout');
  });
  it('the push vs pull chart says what to do when there are none', () => {
    const weeks = lastWeekStarts('2026-11-12').map((weekStart) => ({ weekStart, push: 0, pull: 0 }));
    expect(renderToStaticMarkup(createElement(PushPullChart, { weeks }))).toContain('Log some push and pull');
  });
  it('the weight chart asks for two weigh-ins', () => {
    expect(renderToStaticMarkup(createElement(WeightChart, { points: [] }))).toContain('Add two weigh-ins');
    expect(renderToStaticMarkup(createElement(WeightChart, { points: [{ date: '2026-11-12', kg: 74, avg: 74 }] }))).toContain('Add two weigh-ins');
  });
  it('a sets bar with no sets still draws its track', () => {
    expect(renderToStaticMarkup(createElement(SetsBar, { sets: 0, min: 10, max: 20, scale: 24 }))).toContain('data-state="none"');
  });
});
