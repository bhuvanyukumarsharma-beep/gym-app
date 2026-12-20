import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { KindChips, kindQuery, useKind } from './KindChips';
import { Sparkline } from '@/components/charts/Sparkline';
import { ExerciseThumb } from '@/components/ExerciseThumb';
import { useExercises, useProgressInputs, useSuggestions } from '@/data/hooks';
import { caliEntryIds, caliTrendText, exerciseRows, type ExerciseRow } from '@/domain/cali/progress';
import { DAY_LABEL } from '@/domain/constants';
import { exerciseRowSuggestion } from '@/domain/rules/engine';
import { isoDateLocal } from '@/domain/time';
import { lastTopLine } from '@/domain/chart';
import { formatDateShort, formatKg, pluralize, trendText } from '@/domain/format';
import { liftSummariesOf } from '@/domain/lifts';
import type { Exercise, ExerciseDay } from '@/types';

type Filter = 'all' | ExerciseDay;
const FILTERS: Filter[] = ['all', 'push', 'pull', 'legs', 'core'];

/** What a row prints: the gym's estimated 1RM, or a calisthenics exercise's clean reps, hold or added weight. */
function rowText(row: ExerciseRow, ex: Exercise) {
  if (row.cali) return { last: row.cali.last, trend: row.cali.trend, trendLine: caliTrendText(row.cali), spark: row.cali.spark, big: row.cali.big, label: row.cali.bigLabel, sessions: row.cali.sessions };
  const l = row.gym!;
  return {
    last: lastTopLine(l.lastStat, ex), trend: l.trend, trendLine: trendText(l.trend), spark: l.spark, sessions: l.sessions,
    big: l.bestE1rm != null ? formatKg(Math.round(l.bestE1rm * 10) / 10) : '–', label: l.bestE1rm != null ? 'best est. 1RM' : 'no 1RM',
  };
}

/** Every exercise you have logged, most recent first, with a sparkline, a trend and your last top set (spec 4.1). `cali`: calisthenics is on. */
export function ExercisesTab({ cali }: { cali: boolean | undefined }) {
  const { byId } = useExercises();
  const data = useProgressInputs();
  const [filter, setFilter] = useState<Filter>('all');
  const { kind, chips, setKind } = useKind(cali, data?.sessions);
  const suggestions = useSuggestions();
  const today = isoDateLocal(new Date());

  const all = useMemo((): ExerciseRow[] | null => {
    if (!data || cali === undefined) return null;
    return cali ? exerciseRows(data.stats, caliEntryIds(data), byId, kind, today) : liftSummariesOf(data.stats, today).map((gym) => ({ exerciseId: gym.exerciseId, lastDate: gym.lastDate, gym }));
  }, [data, cali, byId, kind, today]);
  const rows = useMemo(() => (all ?? []).filter((l) => filter === 'all' || byId.get(l.exerciseId)?.day === filter), [all, byId, filter]);

  return (
    <div>
      {chips && <KindChips kind={kind} onChange={setKind} className="px-4 pt-3" />}
      <div className="scroll-x px-4 pt-3">
        <div role="radiogroup" aria-label="Show" className="flex gap-2">
          {FILTERS.map((f) => (
            <button key={f} role="radio" aria-checked={filter === f} onClick={() => setFilter(f)} className={`h-12 shrink-0 rounded-full border px-5 text-[15px] font-semibold ${filter === f ? 'border-transparent bg-btn text-on-btn' : 'border-line'}`}>
              {f === 'all' ? 'All' : DAY_LABEL[f]}
            </button>
          ))}
        </div>
      </div>

      {all && all.length === 0 && (
        <p className="px-6 py-16 text-center text-[15px] text-muted">Log a workout and finish it, and your lifts will be listed here with a progress line for each.</p>
      )}
      {all && all.length > 0 && rows.length === 0 && <p className="px-6 py-12 text-center text-[15px] text-muted">No {filter} exercises logged yet.</p>}

      <ul className="space-y-2 px-4 pt-3">
        {rows.map((l) => {
          const ex = byId.get(l.exerciseId);
          if (!ex) return null;
          const t = rowText(l, ex);
          return (
            <li key={l.exerciseId} data-day={ex.day}>
              <Link to={`/progress/exercise/${ex.id}${kindQuery(kind)}`} className="flex items-center gap-3 rounded-2xl bg-surface p-3" data-kind={l.cali ? 'cali' : undefined}>
                <ExerciseThumb exercise={ex} width={60} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 font-semibold leading-snug">
                    {ex.name}
                    {(() => {
                      const hint = exerciseRowSuggestion(suggestions, ex.id, today);
                      return hint ? <span role="img" aria-label={hint.message} title={hint.message} data-testid="row-hint" data-rule={hint.ruleId} className={`size-2.5 shrink-0 rounded-full ${hint.priority === 1 ? 'bg-danger' : 'bg-amber'}`} /> : null;
                    })()}
                  </p>
                  <p className="text-[13px] text-muted">Last {formatDateShort(l.lastDate)} · {pluralize(t.sessions, 'workout')}</p>
                  {t.last && <p className="num text-[17px] font-bold leading-tight">{t.last}</p>}
                  <p className={`text-[13px] font-semibold ${t.trend?.label === 'improving' ? 'text-ok' : t.trend?.label === 'dropping' ? 'text-danger' : 'text-muted'}`}>{t.trendLine}</p>
                </div>
                <div className="flex w-[84px] shrink-0 flex-col items-end gap-0.5">
                  <Sparkline values={t.spark} width={80} />
                  <p className="text-right">
                    <span className="num text-[22px] font-bold leading-none">{t.big}</span>
                  </p>
                  <p className="text-[11px] leading-none text-muted">{t.label}</p>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
