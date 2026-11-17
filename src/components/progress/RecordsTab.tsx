import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ExerciseThumb } from '@/components/ExerciseThumb';
import { useExercises, useProgressInputs } from '@/data/hooks';
import { formatDateShort, formatKg } from '@/domain/format';
import { buildRecordCards } from '@/domain/records';
import { isoDateLocal } from '@/domain/time';

/** The PR wall (spec 7.6): every exercise you have trained, with its heaviest set, best estimated 1RM and most reps, newest record first. */
export function RecordsTab() {
  const data = useProgressInputs();
  const { byId } = useExercises();
  const today = isoDateLocal(new Date());
  const cards = useMemo(() => (data ? buildRecordCards(data.stats, byId, today) : null), [data, byId, today]);

  if (!cards) return <p className="px-6 py-16 text-center text-muted">Loading…</p>;
  if (cards.length === 0) return <p className="px-6 py-16 text-center text-[15px] text-muted">Your records appear here after your first finished workout: heaviest set, best estimated 1RM and most reps for every exercise.</p>;

  return (
    <ul className="space-y-2 px-4 pb-8 pt-3" data-testid="pr-wall">
      {cards.map((c) => {
        const ex = byId.get(c.exerciseId);
        if (!ex) return null;
        const unit = ex.measure === 'time_s' ? 's' : ex.measure === 'distance_m' ? 'm' : 'reps';
        return (
          <li key={c.exerciseId} data-day={ex.day} data-testid="pr-card">
            <Link to={`/progress/exercise/${ex.id}`} className="block rounded-2xl bg-surface p-3">
              <div className="flex items-center gap-3">
                <ExerciseThumb exercise={ex} width={48} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold leading-snug">{ex.name}</p>
                  <p className="text-[12px] text-muted">{c.workouts} {c.workouts === 1 ? 'workout' : 'workouts'}</p>
                </div>
                {c.isNew && <span className="shrink-0 rounded-full bg-ok px-2.5 py-0.5 text-[12px] font-bold text-on-ok" data-testid="pr-new">New</span>}
              </div>
              <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-raised px-1 py-2">
                  <dt className="text-[11px] text-muted">Heaviest set</dt>
                  <dd className="num text-[22px] font-bold leading-none">{c.heaviest ? `${formatKg(c.heaviest.kg)}` : '–'}<span className="text-[12px] font-normal text-muted"> kg</span></dd>
                  <dd className="text-[11px] text-muted">{c.heaviest ? formatDateShort(c.heaviest.date) : ''}</dd>
                </div>
                <div className="rounded-xl bg-raised px-1 py-2">
                  <dt className="text-[11px] text-muted">Best est. 1RM</dt>
                  <dd className="num text-[22px] font-bold leading-none">{c.e1rm ? `${formatKg(c.e1rm.kg)}` : '–'}<span className="text-[12px] font-normal text-muted"> kg</span></dd>
                  <dd className="text-[11px] text-muted">{c.e1rm ? formatDateShort(c.e1rm.date) : ''}</dd>
                </div>
                <div className="rounded-xl bg-raised px-1 py-2">
                  <dt className="text-[11px] text-muted">{c.reps?.loadKg != null ? `Most reps at ${formatKg(c.reps.loadKg)} kg` : 'Most reps'}</dt>
                  <dd className="num text-[22px] font-bold leading-none">{c.reps ? c.reps.value : '–'}<span className="text-[12px] font-normal text-muted"> {unit}</span></dd>
                  <dd className="text-[11px] text-muted">{c.reps ? formatDateShort(c.reps.date) : ''}</dd>
                </div>
              </dl>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
