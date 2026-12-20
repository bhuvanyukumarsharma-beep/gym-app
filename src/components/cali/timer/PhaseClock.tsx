import type { IntervalView } from '@/domain/cali/intervalTimer';
import { formatDuration } from '@/domain/format';

const CLOCK_FROM_S = 60;
/** "45", or "4:05" from a minute up. */
export const clockText = (s: number): string => (s >= CLOCK_FROM_S ? formatDuration(s * 1000) : String(s));

/** The big number with its bar: seconds left in a timed phase, seconds so far in one that waits for you. */
export function PhaseClock({ view, idle }: { view: IntervalView; idle?: string }) {
  const shown = view.leftS ?? view.elapsedS;
  return (
    <div className="w-full">
      <p role="timer" aria-live="off" data-testid="phase-clock" className="num text-center text-[132px] font-bold leading-[0.95] tabular-nums">{clockText(shown)}</p>
      {view.leftS != null && (
        <div aria-hidden className="mx-auto mt-3 h-3 w-full max-w-[320px] overflow-hidden rounded-full border border-current">
          <div className="h-full bg-current" style={{ width: `${Math.round((1 - view.progress) * 100)}%` }} />
        </div>
      )}
      {idle && <p className="mt-2 text-center text-[15px] font-semibold">{idle}</p>}
    </div>
  );
}
