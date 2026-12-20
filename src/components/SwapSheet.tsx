import { useEffect, useMemo, useState } from 'react';
import { Sheet } from './ui/Sheet';
import { ExerciseThumb } from './ExerciseThumb';
import { IconInfo, IconSwap } from './ui/Icons';
import { ExerciseInfoSheet } from './ExerciseInfoSheet';
import { useAvoidJoints, useExercises } from '@/data/hooks';
import { repo, type EntryWithSets } from '@/data/repo';
import { muscleLabel } from '@/data/seed';
import { EQUIPMENT_LABEL } from '@/domain/constants';
import { avoidLabel, jointLabel } from '@/domain/pain';
import { suggestSwaps } from '@/domain/swap';
import { useKit } from '@/data/caliHooks';
import { LADDERS } from '@/data/caliSeed';
import { FAMILY_LABEL, difficultyWord } from '@/domain/cali/picker';
import { suggestCaliSwaps } from '@/domain/cali/swap';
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
  /** A calisthenics workout: the calisthenics swap (logic 3.6) for calisthenics exercises. */
  cali?: boolean;
}

/** "Machine taken? Swap": 3 ways to train the same muscle on something else. Changes today's workout only. */
export function SwapSheet({ open, onClose, entry, sessionEntries, onSwapped, cali = false }: Props) {
  const { byId, visible } = useExercises();
  const { kit } = useKit();
  const [doneBefore, setDoneBefore] = useState<Set<string>>(new Set());
  const [logCounts, setLogCounts] = useState<Map<string, number>>(new Map());
  const [info, setInfo] = useState<Exercise | undefined>();
  const [busy, setBusy] = useState(false);
  const avoid = useAvoidJoints(open);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void repo.liftSummaries().then((rows) => {
      if (cancelled) return;
      setDoneBefore(new Set(rows.map((r) => r.exerciseId)));
      setLogCounts(new Map(rows.map((r) => [r.exerciseId, r.sessions])));
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const current = entry ? byId.get(entry.exerciseId) : undefined;
  // In a calisthenics workout a calisthenics exercise swaps within its family and your equipment. Anything else: the gym swap.
  const caliSwap = cali && !!current?.cali;
  const caliOptions = useMemo(
    () =>
      caliSwap && current
        ? suggestCaliSwaps(current, visible, { kit, ladders: LADDERS, inSessionIds: new Set(sessionEntries.map((e) => e.exerciseId)), avoidJoints: avoid.map((a) => a.joint), logCounts })
        : [],
    [caliSwap, current, visible, kit, sessionEntries, avoid, logCounts],
  );
  const gymOptions = useMemo(
    () =>
      current
        ? suggestSwaps(current, visible, { inSessionIds: new Set(sessionEntries.map((e) => e.exerciseId)), doneBeforeIds: doneBefore, avoidJoints: avoid.map((a) => a.joint) })
        : [],
    [current, visible, sessionEntries, doneBefore, avoid],
  );
  const sore = caliSwap ? avoid.find((a) => current?.jointStress.includes(a.joint)) : undefined;
  const options = caliSwap
    ? caliOptions.map((o) => ({ exercise: o.exercise, line: `${FAMILY_LABEL[o.exercise.cali!.family]} · ${difficultyWord(o.exercise.cali!.difficulty)}`, note: [o.ladderDistance === 0 ? 'Same step' : null, doneBefore.has(o.exercise.id) ? 'You have done this before' : null].filter(Boolean).join(' · ') }))
    : gymOptions.map((o) => ({ exercise: o.exercise, line: `${EQUIPMENT_LABEL[o.exercise.equipment]} · ${o.sharedPrimary.map(muscleLabel).join(', ')}`, note: [o.samePattern ? 'Same movement' : null, o.doneBefore ? 'You have done this before' : null].filter(Boolean).join(' · ') }));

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
      <Sheet open={open} onClose={onClose} title={cali ? 'Swap' : 'Machine taken? Swap'} subtitle={[`Instead of ${current.name}. Today only; your usual exercise stays as it is.`, avoidLabel(avoid)].filter(Boolean).join(' ')} day={current.day}>
        {entry.sets.length > 0 && (
          <p className="mb-3 rounded-xl bg-raised px-3 py-2 text-sm">
            You already logged {entry.sets.length} {entry.sets.length === 1 ? 'set' : 'sets'} on {current.name}. They stay there, and the swap is added right after it.
          </p>
        )}
        {options.length === 0 ? (
          <p className="py-6 text-center text-[15px] text-muted">{sore ? `Nothing close to ${current.name} that spares your ${jointLabel(sore.joint, sore.side)}. Leave it out today, or go lighter with Too hard.` : caliSwap ? `Nothing close to ${current.name} that you can do with your equipment. Try Too easy or Too hard, or add one from the exercise list.` : `No other exercise in the library trains ${current.primary.map(muscleLabel).join(', ').toLowerCase()}. Add one from the exercise list instead.`}</p>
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
                    <p className="text-sm text-muted">{o.line}</p>
                    <p className="mt-0.5 text-xs text-muted">{o.note}</p>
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
