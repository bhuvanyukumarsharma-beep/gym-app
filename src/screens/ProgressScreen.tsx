import { useLiveQuery } from 'dexie-react-hooks';
import { ExerciseThumb } from '@/components/ExerciseThumb';
import { PageHeader } from '@/components/PageHeader';
import { db } from '@/data/db';
import { useExercises } from '@/data/hooks';
import { repo } from '@/data/repo';
import { formatDateShort, formatKg, formatSet } from '@/domain/format';

/**
 * Milestone 1 placeholder: a plain list of your lifts. Charts, the PR wall and the monthly recap come in the next milestones
 * (see docs/build-spec.md, Part 4).
 */
export function ProgressScreen() {
  const { byId } = useExercises();
  const lifts = useLiveQuery(async () => {
    await Promise.all([db.sets.count(), db.entries.count()]); // subscribe to changes
    return repo.liftSummaries();
  }, []);

  return (
    <div>
      <PageHeader title="Progress" subtitle="Your lifts so far" />
      {lifts && lifts.length === 0 && (
        <p className="px-6 py-16 text-center text-[15px] text-muted">Log a workout and your lifts will be listed here with your best numbers.</p>
      )}
      <ul className="space-y-2 px-4 pt-4">
        {(lifts ?? []).map((l) => {
          const ex = byId.get(l.exerciseId);
          if (!ex) return null;
          return (
            <li key={l.exerciseId} data-day={ex.day} className="flex items-center gap-3 rounded-2xl bg-surface p-3">
              <ExerciseThumb exercise={ex} width={60} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold leading-snug">{ex.name}</p>
                <p className="text-[13px] text-muted">Last {formatDateShort(l.lastDate)} · {l.sessions} {l.sessions === 1 ? 'workout' : 'workouts'}</p>
                {l.top && <p className="text-[13px] text-muted">Heaviest set {formatSet(l.top, ex)}</p>}
              </div>
              <div className="text-right">
                <p className="num text-[28px] font-bold leading-none">{l.bestE1rm != null ? formatKg(Math.round(l.bestE1rm * 10) / 10) : '–'}</p>
                <p className="text-[11px] text-muted">est. 1RM kg</p>
              </div>
            </li>
          );
        })}
      </ul>
      {lifts && lifts.length > 0 && (
        <p className="px-6 py-6 text-center text-[13px] text-muted">Graphs, personal records and your monthly recap arrive in the next milestones.</p>
      )}
    </div>
  );
}
