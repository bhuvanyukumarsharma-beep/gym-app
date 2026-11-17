import { useEffect, useRef } from 'react';
import { formatDuration } from '@/domain/format';

/**
 * Time since the last set, against the rest length you chose in Settings. At the chosen time it turns bold, says "Rest over"
 * and gives one short buzz where the phone can. It never blocks anything.
 */
export function RestClock({ sinceMs, restSeconds }: { sinceMs: number | null; restSeconds: number }) {
  const over = sinceMs != null && sinceMs >= restSeconds * 1000;
  const wasOver = useRef(false);
  useEffect(() => {
    if (over && !wasOver.current) navigator.vibrate?.([80, 60, 80]);
    wasOver.current = over;
  }, [over]);
  if (sinceMs == null) return <span />;
  return (
    <span data-testid="rest-clock" className={over ? 'font-bold text-ink' : ''}>
      {over ? `Rest over · ${formatDuration(sinceMs)}` : `Rest ${formatDuration(sinceMs)} of ${formatDuration(restSeconds * 1000)}`}
    </span>
  );
}
