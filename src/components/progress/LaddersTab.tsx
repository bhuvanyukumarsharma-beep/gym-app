import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Sparkline } from '@/components/charts/Sparkline';
import { useCaliProgress } from '@/data/caliHooks';
import { ladderCards } from '@/domain/cali/progress';
import { formatDateShort } from '@/domain/format';

/** Screens opened from here go back here. */
const FROM = { from: '/progress/ladders' };

/** Progress → Ladders (calisthenics spec 16.1): every ladder you have trained, with its line, your step and when you last moved up. */
export function LaddersTab() {
  const data = useCaliProgress(true);
  const cards = useMemo(() => (data ? ladderCards(data.ladders, data.statuses, data.lines) : null), [data]);
  if (!data || !cards) return <p className="px-6 py-16 text-center text-muted">Loading…</p>;
  const tree = <Link to="/cali/skills" className="grid h-14 place-items-center rounded-2xl bg-btn text-[17px] font-semibold text-on-btn">See the skill tree</Link>;
  if (cards.length === 0) {
    return (
      <div className="space-y-5 px-4 py-12 text-center" data-testid="ladders-empty">
        <p className="px-2 text-[15px] text-muted">No ladder trained yet. Log an exercise that is on a ladder and your line appears here.</p>
        {tree}
      </div>
    );
  }
  return (
    <div className="space-y-4 px-4 pb-8 pt-3" data-testid="ladders-tab">
      <ul className="space-y-2">
        {cards.map(({ ladder, status, spark, movedUpOn }) => {
          const pct = Math.round(status.progress * 100);
          return (
            <li key={ladder.id} data-day={ladder.area}>
              <Link to={`/cali/ladder/${ladder.id}`} state={FROM} className="block rounded-2xl bg-surface p-4" data-testid="ladder-card" data-ladder={ladder.id}>
                <span className="flex items-center gap-3">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold text-muted">{ladder.name}</span>
                    <span className="block font-semibold leading-snug">{data.ctx.exercises.get(status.workingExerciseId)?.name}</span>
                    <span className="num mt-0.5 block text-[20px] font-bold leading-tight">Step {status.workingIdx + 1} of {ladder.steps.length} · {pct}%</span>
                  </span>
                  {/* Decorative: the step and the percentage are in the text. */}
                  <span aria-hidden className="shrink-0"><Sparkline values={spark} width={84} height={34} /></span>
                </span>
                <span className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden><span className="block h-full rounded-full bg-day" style={{ width: `${pct}%` }} /></span>
                <span className="mt-1.5 block text-[13px] text-muted">
                  {status.readyToMoveUp && <span className="font-semibold text-ok">Ready to move up · </span>}
                  {movedUpOn ? `Last moved up ${formatDateShort(movedUpOn)}` : 'No step up yet'}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {tree}
    </div>
  );
}
