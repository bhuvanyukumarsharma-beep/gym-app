import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DayDisc } from '@/components/DayDisc';
import { ExerciseThumb } from '@/components/ExerciseThumb';
import { PageHeader } from '@/components/PageHeader';
import { useExercises, useSession, useSessionEntries } from '@/data/hooks';
import { repo } from '@/data/repo';
import { DAY_LABEL } from '@/domain/constants';
import { formatDateLong, formatDuration, formatKg, formatSet, formatVolume, timeOf } from '@/domain/format';
import { findNewBests, sessionStats } from '@/domain/session';

/** After you finish, and when you open an old workout from History. */
export function SummaryScreen() {
  const { sessionId } = useParams();
  const nav = useNavigate();
  const fromFinish = (useLocation().state as { from?: string } | null)?.from === 'finish';
  const { session, ready } = useSession(sessionId);
  const { entries } = useSessionEntries(sessionId);
  const { byId } = useExercises();
  const [prior, setPrior] = useState<Map<string, number>>(new Map());
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    void repo.priorBestE1rm(session).then((m) => !cancelled && setPrior(m));
    return () => {
      cancelled = true;
    };
  }, [session]);

  const stats = useMemo(() => sessionStats(entries, byId), [entries, byId]);
  const bests = useMemo(() => {
    const today = new Map<string, typeof entries[number]['sets']>();
    for (const e of entries) today.set(e.exerciseId, [...(today.get(e.exerciseId) ?? []), ...e.sets]);
    return new Map(findNewBests(today, prior).map((b) => [b.exerciseId, b]));
  }, [entries, prior]);

  if (ready && !session) {
    return (
      <div className="p-8 text-center">
        <p className="text-muted">This workout is not on this phone.</p>
        <Link to="/history" className="mt-4 inline-block font-semibold underline">Go to history</Link>
      </div>
    );
  }
  if (!session) return null;

  const start = Date.parse(session.startedAt);
  const duration = session.endedAt ? formatDuration(Date.parse(session.endedAt) - start) : 'Open';
  const withSets = entries.filter((e) => e.sets.length > 0);

  return (
    <div className="pb-32" data-day={session.day}>
      <PageHeader title={fromFinish ? 'Workout saved' : `${DAY_LABEL[session.day]} day`} back={fromFinish ? '/' : '/history'} subtitle={`${formatDateLong(session.startedAt.slice(0, 10))} · ${timeOf(session.startedAt)}`} />

      <section className="px-4 pt-4">
        <div className="flex items-center gap-3">
          {session.day !== 'other' && <div className="w-16"><DayDisc day={session.day} /></div>}
          <div className="grid flex-1 grid-cols-2 gap-2">
            <Tile label="Time" value={duration} />
            <Tile label="Exercises" value={String(stats.exercises)} />
            <Tile label="Sets" value={String(stats.workingSets)} />
            <Tile label="Volume" value={formatVolume(stats.volumeKg)} />
          </div>
        </div>
      </section>

      <section className="mt-6 px-4">
        <h2 className="mb-2 font-display text-[22px] font-bold">What you did</h2>
        <ul className="space-y-2">
          {withSets.map((e) => {
            const ex = byId.get(e.exerciseId);
            if (!ex) return null;
            const best = bests.get(ex.id);
            return (
              <li key={e.id} data-day={ex.day} className="rounded-2xl bg-surface p-3">
                <div className="flex items-start gap-3">
                  <ExerciseThumb exercise={ex} width={56} />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold leading-snug">{ex.name}</p>
                    {e.swappedFromId && <p className="text-[12px] text-muted">Swapped in for {byId.get(e.swappedFromId)?.name ?? 'another exercise'}</p>}
                    {best && (
                      <p className="mt-1 inline-block rounded-full bg-ok px-2.5 py-0.5 text-[12px] font-bold text-white">
                        New best · est. 1RM {formatKg(Math.round(best.e1rm * 10) / 10)} kg
                      </p>
                    )}
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {e.sets.map((s) => (
                    <span key={s.id} className={`num rounded-lg px-2.5 py-1 text-[18px] font-bold ${s.type === 'warmup' ? 'border border-line text-muted' : 'bg-raised'}`}>
                      {formatSet(s, ex)}
                    </span>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="mt-6 flex gap-3 px-4">
        <Link to={`/session/${session.id}`} className="grid h-12 flex-1 place-items-center rounded-xl border border-line font-semibold">Edit workout</Link>
        <button onClick={() => setDeleting(true)} className="h-12 rounded-xl border border-danger px-5 font-semibold text-danger">Delete</button>
      </div>

      <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto max-w-[480px] p-3">
          <button onClick={() => nav(fromFinish ? '/' : '/history')} className="h-14 w-full rounded-2xl bg-btn text-[17px] font-bold text-on-btn">Done</button>
        </div>
      </div>

      <ConfirmDialog
        open={deleting}
        danger
        title="Delete this workout?"
        confirmLabel="Delete"
        onCancel={() => setDeleting(false)}
        onConfirm={async () => {
          await repo.deleteSession(session.id);
          nav('/history', { replace: true });
        }}
      >
        {stats.totalSets === 1 ? 'The 1 set' : `All ${stats.totalSets} sets`} in it will be deleted. This cannot be undone.
      </ConfirmDialog>
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-surface px-3 py-2">
      <p className="text-[12px] text-muted">{label}</p>
      <p className="num text-[26px] font-bold leading-tight">{value}</p>
    </div>
  );
}
