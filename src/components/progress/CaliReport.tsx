import { Link } from 'react-router-dom';
import { StepList } from './CaliRecords';
import { dayScope, focusName } from '@/domain/cali/focus';
import { weekLadderText, type CaliWeek } from '@/domain/cali/progress';
import type { CaliFocus, Ladder } from '@/types';

/** Calisthenics workouts of the week, one tile per focus (calisthenics spec 16.4). */
export function FocusTiles({ focuses }: { focuses: readonly { focus: CaliFocus; count: number }[] }) {
  if (focuses.length === 0) return null;
  return (
    <div className="mt-2 grid grid-cols-3 gap-2" data-testid="report-cali">
      {focuses.map((f) => (
        <div key={f.focus} data-day={dayScope('cali', f.focus)} className="rounded-2xl bg-surface p-3 text-center">
          <p className="num text-[32px] font-bold leading-none">{f.count}</p>
          <p className="mt-1 text-[13px] leading-tight text-muted"><span aria-hidden className="mr-1.5 inline-block size-2.5 rounded-full bg-day" />{focusName(f.focus)}</p>
        </div>
      ))}
    </div>
  );
}

/** "Ladders this week": steps gained, each ladder you trained and what is ready to move up. `week` is null while it is worked out. */
export function LaddersThisWeek({ week, ladders, from }: { week: CaliWeek | null; ladders: readonly Ladder[]; from: string }) {
  return (
    <section data-testid="report-ladders">
      <h2 className="mb-2 font-display text-[22px] font-bold">Ladders this week</h2>
      {week && week.steps.length > 0 && (
        <div className="mb-3">
          <h3 className="mb-1 text-sm font-semibold text-muted">New steps</h3>
          <StepList steps={week.steps} ladders={ladders} from={from} />
        </div>
      )}
      {!week ? (
        <p className="min-h-40 text-[15px] text-muted">Loading…</p>
      ) : week.trained.length === 0 ? (
        <p className="text-[15px] text-muted">No ladder trained this week.</p>
      ) : (
        <ul className="overflow-hidden rounded-2xl border border-line bg-surface">
          {week.trained.map((t) => {
            const ready = week.ready.find((r) => r.ladder.id === t.ladder.id);
            return (
              <li key={t.ladder.id} data-day={t.ladder.area} className="border-b border-line last:border-b-0">
                <Link to={`/cali/ladder/${t.ladder.id}`} state={{ from }} className="flex min-h-12 items-center gap-3 px-3 py-2">
                  <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-day" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold">{t.ladder.name}</span>
                    <span className="block text-[13px] text-muted">{weekLadderText(t)}</span>
                    {ready && <span className="block text-[13px] font-semibold text-ok">Ready to move up to {ready.next}</span>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
