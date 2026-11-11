import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DayDisc } from '@/components/DayDisc';
import { ExerciseInfoSheet } from '@/components/ExerciseInfoSheet';
import { ExerciseThumb } from '@/components/ExerciseThumb';
import { SwapSheet } from '@/components/SwapSheet';
import { IconBack, IconChevron, IconInfo, IconPlus, IconSwap, IconTrash } from '@/components/ui/Icons';
import { useExercises, useNow, useSession, useSessionEntries } from '@/data/hooks';
import { repo, type EntryWithSets } from '@/data/repo';
import { DAY_LABEL } from '@/domain/constants';
import { formatDuration, formatSet, pluralize } from '@/domain/format';
import type { Exercise } from '@/types';

/** The open workout: the list of exercises you picked, with their sets so far. */
export function SessionScreen() {
  const { sessionId } = useParams();
  const nav = useNavigate();
  const { session, ready } = useSession(sessionId);
  const { entries } = useSessionEntries(sessionId);
  const { byId } = useExercises();
  const now = useNow();
  const [swapFor, setSwapFor] = useState<EntryWithSets | undefined>();
  const [info, setInfo] = useState<Exercise | undefined>();
  const [removing, setRemoving] = useState<EntryWithSets | undefined>();
  const [discard, setDiscard] = useState(false);

  if (ready && !session) {
    return (
      <div className="p-8 text-center">
        <p className="text-muted">This workout is not on this phone.</p>
        <Link to="/" className="mt-4 inline-block font-semibold underline">Go home</Link>
      </div>
    );
  }
  if (!session) return null;

  const active = session.status === 'active';
  const totalSets = entries.reduce((n, e) => n + e.sets.length, 0);
  const elapsed = (session.endedAt ? Date.parse(session.endedAt) : now) - Date.parse(session.startedAt);

  const finish = async () => {
    if (totalSets === 0) return setDiscard(true);
    await repo.finishSession(session.id);
    nav(`/session/${session.id}/summary`, { replace: true, state: { from: 'finish' } });
  };

  return (
    <div className="pb-44" data-day={session.day}>
      <header className="safe-top sticky top-0 z-20 border-b border-line bg-bg/95 backdrop-blur">
        <div className="flex min-h-[60px] items-center gap-2 px-3">
          <button onClick={() => nav(active ? '/' : `/session/${session.id}/summary`)} aria-label="Back" className="grid size-11 place-items-center rounded-full"><IconBack /></button>
          {session.day !== 'other' && <DayDisc day={session.day} size="sm" />}
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-[28px] font-bold leading-none">{DAY_LABEL[session.day]} day</h1>
            <p className="text-[13px] text-muted">{active ? 'In progress' : 'Finished'} · {formatDuration(elapsed)} · {pluralize(totalSets, 'set')}</p>
          </div>
        </div>
      </header>

      <ul className="space-y-3 px-4 pt-4">
        {entries.map((entry) => {
          const ex = byId.get(entry.exerciseId);
          if (!ex) return null;
          const from = entry.swappedFromId ? byId.get(entry.swappedFromId) : undefined;
          const shown = entry.sets.slice(0, 4).map((s) => formatSet(s, ex));
          return (
            <li key={entry.id} data-day={ex.day} className="overflow-hidden rounded-2xl border border-line bg-surface">
              <Link to={`/session/${session.id}/log/${entry.id}`} className="flex items-center gap-3 p-3">
                <ExerciseThumb exercise={ex} width={72} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold leading-snug">{ex.name}</p>
                  {from && <p className="text-[12px] font-semibold text-day">Swapped in for {from.name}</p>}
                  <p className="truncate text-[13px] text-muted">
                    {entry.sets.length === 0 ? 'No sets yet' : shown.join(' · ') + (entry.sets.length > 4 ? ` · +${entry.sets.length - 4}` : '')}
                  </p>
                </div>
                <div className="text-center">
                  <p className="num text-[28px] font-bold leading-none">{entry.sets.length}</p>
                  <p className="text-[11px] text-muted">sets</p>
                </div>
                <IconChevron size={18} className="text-muted" />
              </Link>
              <div className="flex border-t border-line text-[14px]">
                <button onClick={() => setSwapFor(entry)} className="flex h-11 flex-1 items-center justify-center gap-2 font-semibold">
                  <IconSwap size={18} /> Machine taken? Swap
                </button>
                <button onClick={() => setInfo(ex)} aria-label={`About ${ex.name}`} className="grid w-12 place-items-center border-l border-line text-muted"><IconInfo size={20} /></button>
                <button onClick={() => (entry.sets.length === 0 ? repo.removeEntry(entry.id) : setRemoving(entry))} aria-label={`Remove ${ex.name}`} className="grid w-12 place-items-center border-l border-line text-muted"><IconTrash size={20} /></button>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="px-4 pt-4">
        <Link to={`/session/${session.id}/add`} className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-dashed border-ink/40 font-semibold">
          <IconPlus size={20} /> Add exercise
        </Link>
      </div>

      <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto max-w-[480px] p-3">
          {active ? (
            <button onClick={finish} className="h-14 w-full rounded-2xl bg-btn text-[17px] font-bold text-on-btn">Finish workout</button>
          ) : (
            <Link to={`/session/${session.id}/summary`} className="grid h-14 w-full place-items-center rounded-2xl bg-btn text-[17px] font-bold text-on-btn">Back to summary</Link>
          )}
        </div>
      </div>

      <SwapSheet open={!!swapFor} onClose={() => setSwapFor(undefined)} entry={swapFor} sessionEntries={entries} onSwapped={() => setSwapFor(undefined)} />
      <ExerciseInfoSheet exercise={info} open={!!info} onClose={() => setInfo(undefined)} />

      <ConfirmDialog
        open={!!removing}
        danger
        title="Remove this exercise?"
        confirmLabel="Remove"
        onCancel={() => setRemoving(undefined)}
        onConfirm={async () => {
          if (removing) await repo.removeEntry(removing.id);
          setRemoving(undefined);
        }}
      >
        {removing && `Its ${removing.sets.length} logged ${removing.sets.length === 1 ? 'set' : 'sets'} will be deleted too.`}
      </ConfirmDialog>

      <ConfirmDialog
        open={discard}
        danger
        title="No sets logged"
        confirmLabel="Discard workout"
        cancelLabel="Keep going"
        onCancel={() => setDiscard(false)}
        onConfirm={async () => {
          await repo.deleteSession(session.id);
          nav('/', { replace: true });
        }}
      >
        Finishing now will throw this workout away. Log at least one set to keep it.
      </ConfirmDialog>
    </div>
  );
}
