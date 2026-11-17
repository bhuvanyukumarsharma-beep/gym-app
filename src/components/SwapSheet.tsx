import { useEffect, useMemo, useState } from 'react';
import { Sheet } from './ui/Sheet';
import { ExerciseThumb } from './ExerciseThumb';
import { IconInfo, IconSwap } from './ui/Icons';
import { ExerciseInfoSheet } from './ExerciseInfoSheet';
import { useAvoidJoints, useExercises } from '@/data/hooks';
import { repo, type EntryWithSets } from '@/data/repo';
import { muscleLabel } from '@/data/seed';
import { EQUIPMENT_LABEL } from '@/domain/constants';
import { avoidLabel } from '@/domain/pain';
import { suggestSwaps } from '@/domain/swap';
import type { Exercise } from '@/types';

interface Props {
  open: boolean;
  onClose: () => void;
  /** The exercise whose machine is taken. */
  entry: EntryWithSets | undefined;
  /** All exercises in today's workout (they are never suggested). */
  sessionEntries: EntryWithSets[];
  /** Called with the entry to continue with after a swap. */
  onSwapped: (entryId: string) => void;
}

/** "Machine taken? Swap": 3 ways to train the same muscle on something else. Changes today's workout only. */
export function SwapSheet({ open, onClose, entry, sessionEntries, onSwapped }: Props) {
  const { byId, visible } = useExercises();
  const [doneBefore, setDoneBefore] = useState<Set<string>>(new Set());
  const [info, setInfo] = useState<Exercise | undefined>();
  const [busy, setBusy] = useState(false);
  const avoid = useAvoidJoints(open);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void repo.liftSummaries().then((rows) => !cancelled && setDoneBefore(new Set(rows.map((r) => r.exerciseId))));
    return () => {
      cancelled = true;
    };
  }, [open]);

  const current = entry ? byId.get(entry.exerciseId) : undefined;
  const options = useMemo(
    () =>
      current
        ? suggestSwaps(current, visible, { inSessionIds: new Set(sessionEntries.map((e) => e.exerciseId)), doneBeforeIds: doneBefore, avoidJoints: avoid.map((a) => a.joint) })
        : [],
    [current, visible, sessionEntries, doneBefore, avoid],
  );

  if (!entry || !current) return null;

  const pick = async (ex: Exercise) => {
    if (busy) return;
    setBusy(true);
    try {
      const id = await repo.swapEntry(entry.id, ex.id);
      onClose();
      onSwapped(id);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Sheet open={open} onClose={onClose} title="Machine taken? Swap" subtitle={[`Instead of ${current.name}. Today only; your usual exercise stays as it is.`, avoidLabel(avoid)].filter(Boolean).join(' ')} day={current.day}>
        {entry.sets.length > 0 && (
          <p className="mb-3 rounded-xl bg-raised px-3 py-2 text-sm">
            You already logged {entry.sets.length} {entry.sets.length === 1 ? 'set' : 'sets'} on {current.name}. They stay there, and the swap is added right after it.
          </p>
        )}
        {options.length === 0 ? (
          <p className="py-6 text-center text-[15px] text-muted">No other exercise in the library trains {current.primary.map(muscleLabel).join(', ').toLowerCase()}. Add one from the exercise list instead.</p>
        ) : (
          <ul className="space-y-3">
            {options.map((o) => (
              <li key={o.exercise.id} className="flex items-stretch gap-2">
                <button
                  onClick={() => pick(o.exercise)}
                  disabled={busy}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl border border-line p-2.5 text-left"
                  data-day={o.exercise.day}
                >
                  <ExerciseThumb exercise={o.exercise} width={84} />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold leading-snug">{o.exercise.name}</p>
                    <p className="text-sm text-muted">
                      {EQUIPMENT_LABEL[o.exercise.equipment]} · {o.sharedPrimary.map(muscleLabel).join(', ')}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">{[o.samePattern ? 'Same movement' : null, o.doneBefore ? 'You have done this before' : null].filter(Boolean).join(' · ')}</p>
                  </div>
                  <span className="grid shrink-0 place-items-center rounded-full bg-btn px-3 py-2 text-on-btn" aria-label="Use today">
                    <IconSwap size={20} />
                  </span>
                </button>
                <button onClick={() => setInfo(o.exercise)} aria-label={`About ${o.exercise.name}`} className="grid w-11 shrink-0 place-items-center rounded-2xl text-muted">
                  <IconInfo />
                </button>
              </li>
            ))}
          </ul>
        )}
        {options.length > 0 && options.length < 3 && <p className="mt-3 text-sm text-muted">Only {options.length} close {options.length === 1 ? 'match' : 'matches'} in the library.</p>}
      </Sheet>
      <ExerciseInfoSheet exercise={info} open={!!info} onClose={() => setInfo(undefined)} />
    </>
  );
}
