// Rest between level tests (calisthenics spec 13.2 step 3): a 3-minute countdown with Skip rest. When it reaches zero the
// next test opens by itself.
import { useEffect } from 'react';
import { useNow, useWakeLock } from '@/data/hooks';
import { formatDuration } from '@/domain/format';

export function TestRest({ until, nextName, onDone }: { until: number; nextName: string; onDone: () => void }) {
  const now = useNow(250);
  const left = Math.max(0, Math.ceil((until - now) / 1000));
  useWakeLock(true);
  useEffect(() => {
    if (left === 0) onDone();
  }, [left, onDone]);
  return (
    <div className="flex min-h-[calc(100dvh-61px)] flex-col px-4 pb-8 text-center" data-testid="test-rest">
      <div className="flex flex-1 flex-col justify-center">
        <p className="text-[15px] font-semibold text-muted">Rest</p>
        <p className="mt-2 font-display text-[88px] font-bold leading-none tabular-nums" role="timer" aria-live="off">{formatDuration(left * 1000)}</p>
        <p className="mt-4 text-[15px]">Next: <span className="font-semibold">{nextName}</span></p>
      </div>
      <button onClick={onDone} className="h-14 w-full rounded-2xl bg-btn text-[17px] font-semibold text-on-btn">Skip rest</button>
    </div>
  );
}
