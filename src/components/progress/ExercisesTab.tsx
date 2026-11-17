import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Sparkline } from '@/components/charts/Sparkline';
import { ExerciseThumb } from '@/components/ExerciseThumb';
import { useExercises, useSuggestions } from '@/data/hooks';
import { repo } from '@/data/repo';
import { DAY_LABEL } from '@/domain/constants';
import { exerciseRowSuggestion } from '@/domain/rules/engine';
import { isoDateLocal } from '@/domain/time';
import { lastTopLine } from '@/domain/chart';
import { formatDateShort, formatKg, pluralize, trendText } from '@/domain/format';
import type { ExerciseDay } from '@/types';

type Filter = 'all' | ExerciseDay;
const FILTERS: Filter[] = ['all', 'push', 'pull', 'legs', 'core'];

/** Every exercise you have logged, most recent first, with a sparkline, a trend and your last top set (spec 4.1). */
export function ExercisesTab() {
  const { byId } = useExercises();
  const lifts = useLiveQuery(() => repo.liftSummaries(new Date()), []);
  const [filter, setFilter] = useState<Filter>('all');
  const suggestions = useSuggestions();
  const today = isoDateLocal(new Date());

  const rows = useMemo(() => (lifts ?? []).filter((l) => filter === 'all' || byId.get(l.exerciseId)?.day === filter), [lifts, byId, filter]);

  return (
    <div>
      <div className="scroll-x px-4 pt-3">
        <div role="radiogroup" aria-label="Show" className="flex gap-2">
          {FILTERS.map((f) => (
            <button key={f} role="radio" aria-checked={filter === f} onClick={() => setFilter(f)} className={`h-12 shrink-0 rounded-full border px-5 text-[15px] font-semibold ${filter === f ? 'border-transparent bg-btn text-on-btn' : 'border-line'}`}>
              {f === 'all' ? 'All' : DAY_LABEL[f]}
            </button>
          ))}
        </div>
      </div>

      {lifts && lifts.length === 0 && (
        <p className="px-6 py-16 text-center text-[15px] text-muted">Log a workout and finish it, and your lifts will be listed here with a progress line for each.</p>
      )}
      {lifts && lifts.length > 0 && rows.length === 0 && <p className="px-6 py-12 text-center text-[15px] text-muted">No {filter} exercises logged yet.</p>}

      <ul className="space-y-2 px-4 pt-3">
        {rows.map((l) => {
          const ex = byId.get(l.exerciseId);
          if (!ex) return null;
          const top = lastTopLine(l.lastStat, ex);
          return (
            <li key={l.exerciseId} data-day={ex.day}>
              <Link to={`/progress/exercise/${ex.id}`} className="flex items-center gap-3 rounded-2xl bg-surface p-3">
                <ExerciseThumb exercise={ex} width={60} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 font-semibold leading-snug">
                    {ex.name}
                    {(() => {
                      const hint = exerciseRowSuggestion(suggestions, ex.id, today);
                      return hint ? <span role="img" aria-label={hint.message} title={hint.message} data-testid="row-hint" data-rule={hint.ruleId} className={`size-2.5 shrink-0 rounded-full ${hint.priority === 1 ? 'bg-danger' : 'bg-amber'}`} /> : null;
                    })()}
                  </p>
                  <p className="text-[13px] text-muted">Last {formatDateShort(l.lastDate)} · {pluralize(l.sessions, 'workout')}</p>
                  {top && <p className="num text-[17px] font-bold leading-tight">{top}</p>}
                  <p className={`text-[13px] font-semibold ${l.trend?.label === 'improving' ? 'text-ok' : l.trend?.label === 'dropping' ? 'text-danger' : 'text-muted'}`}>{trendText(l.trend)}</p>
                </div>
                <div className="flex w-[84px] shrink-0 flex-col items-end gap-0.5">
                  <Sparkline values={l.spark} width={80} />
                  <p className="text-right">
                    <span className="num text-[22px] font-bold leading-none">{l.bestE1rm != null ? formatKg(Math.round(l.bestE1rm * 10) / 10) : '–'}</span>
                  </p>
                  <p className="text-[11px] leading-none text-muted">{l.bestE1rm != null ? 'best est. 1RM' : 'no 1RM'}</p>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
