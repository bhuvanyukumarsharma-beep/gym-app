import { useEffect, useState } from 'react';

/** A chart file loaded on demand. `start()` begins the download (safe to call twice); `peek()` returns it once it has arrived. */
function chartModule<T>(load: () => Promise<T>) {
  let cached: T | null = null;
  let promise: Promise<T> | null = null;
  return {
    start: () => (promise ??= load().then((m) => (cached = m))),
    peek: () => cached,
  };
}

export const balanceCharts = chartModule(() => import('./BalanceCharts'));
export const weightChart = chartModule(() => import('./WeightChart'));
export const ladderChart = chartModule(() => import('./LadderChart'));

/** Starts loading every Progress chart in the background (called from the Progress screen). */
export function preloadProgressCharts(): void {
  void balanceCharts.start();
  void weightChart.start();
}

/**
 * The loaded chart module, or null while it downloads. Once preloaded it is there on the first render, so the chart
 * draws at once instead of waiting behind a Suspense fallback.
 */
export function useChartModule<T>(m: { start: () => Promise<T>; peek: () => T | null }): T | null {
  const [mod, setMod] = useState<T | null>(m.peek());
  useEffect(() => {
    if (!mod) void m.start().then(setMod);
  }, [m, mod]);
  return mod;
}
