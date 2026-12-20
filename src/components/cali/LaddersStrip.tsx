import { Link } from 'react-router-dom';
import { useLadderStatuses } from '@/data/caliHooks';
import { stripLadders } from '@/domain/cali/ladderView';

/**
 * The calisthenics Home's ladders strip (spec 4.4): up to 4 ladders trained in the last 28 days, most recent first, each with
 * its current step, a thin progress bar and a dot when you are ready to move up; then "All ladders →" to the skill tree.
 * With history but nothing trained lately, only the link. Nothing before your first calisthenics workout.
 */
export function LaddersStrip({ hasHistory }: { hasHistory: boolean }) {
  const data = useLadderStatuses();
  if (!data || !hasHistory) return null;
  const { shown, more } = stripLadders(data.ladders, data.statuses, data.ctx.today);
  const all = (
    <Link to="/cali/skills" className="flex min-h-12 shrink-0 items-center px-2 text-[14px] font-semibold underline underline-offset-2">
      {shown.length > 0 ? (more > 0 ? `All ladders (+${more}) →` : 'All ladders →') : 'Your ladders →'}
    </Link>
  );
  return (
    <section aria-label="Ladders" className="mt-5" data-testid="ladders-strip">
      <h2 className="mb-2 font-display text-[22px] font-bold">Ladders</h2>
      <div className="scroll-x relative -mx-4 flex items-stretch gap-2 px-4 pb-1">
        {shown.map((l) => {
          const st = data.statuses.get(l.id)!;
          const pct = Math.round(st.progress * 100);
          const step = data.ctx.exercises.get(st.workingExerciseId)?.name ?? '';
          return (
            <Link key={l.id} to={`/cali/ladder/${l.id}`} data-day={l.area} data-testid="ladder-chip" className="block w-[156px] shrink-0 rounded-2xl bg-surface p-3">
              <span className="flex items-center gap-1.5 text-[13px] font-semibold text-muted">
                <span className="truncate">{l.name.replace(/ ladder$/i, '')}</span>
                {st.readyToMoveUp && <span className="size-2 shrink-0 rounded-full bg-ok" role="img" aria-label="Ready to move up" />}
              </span>
              <span className="mt-0.5 line-clamp-2 block min-h-[40px] text-[15px] font-semibold leading-tight">{step}</span>
              <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden><span className="block h-full rounded-full bg-day" style={{ width: `${pct}%` }} /></span>
              <span className="sr-only">{pct}% of the way to the next step</span>
            </Link>
          );
        })}
        {all}
      </div>
    </section>
  );
}
