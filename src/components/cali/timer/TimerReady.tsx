import { CALI_TIMER_LEAD_S } from '@/domain/cali/constants';
import { FORMATS } from '@/domain/cali/formats';
import type { TimedFormat } from '@/domain/cali/schedule';

/** Before you press Start: what the format is, and what you will do. */
export function TimerReady({ format, rows, minutes, onStart }: { format: TimedFormat; rows: { id: string; name: string; target: string }[]; minutes: number; onStart: () => void }) {
  return (
    <div className="flex flex-1 flex-col" data-testid="timer-ready">
      <div className="flex-1 px-4 pt-4">
        <p className="text-[17px]">{FORMATS.find((f) => f.id === format)?.about}</p>
        <p className="mt-1 text-[15px] text-muted">About {minutes} min. {format === 'circuit' ? 'It waits while you do each set and times your rest.' : 'It runs by itself once you start.'}</p>
        <ul className="mt-4 divide-y divide-line rounded-2xl bg-surface px-4">
          {rows.map((r) => (
            <li key={r.id} className="py-3">
              <p className="font-semibold">{r.name}</p>
              {r.target && <p className="text-[14px] text-muted">{r.target}</p>}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-[14px] text-muted">Keep this screen open: leaving it or the app pauses the timer. Beeps follow your phone’s volume and silent switch.</p>
      </div>
      <div className="safe-bottom"><div className="p-4">
        <button onClick={onStart} className="h-[72px] w-full rounded-2xl bg-day text-[24px] font-bold text-on-day">Start</button>
        <p className="mt-2 text-center text-[14px] text-muted">{CALI_TIMER_LEAD_S} seconds to get ready first.</p>
      </div></div>
    </div>
  );
}
