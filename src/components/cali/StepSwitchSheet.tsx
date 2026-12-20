import { useState } from 'react';
import { ExerciseThumb } from '@/components/ExerciseThumb';
import { Sheet } from '@/components/ui/Sheet';
import { useKit, useLadderStatuses } from '@/data/caliHooks';
import { LADDERS } from '@/data/caliSeed';
import { useAvoidJoints, useExercises } from '@/data/hooks';
import { repo, type EntryWithSets } from '@/data/repo';
import { isAvailable } from '@/domain/cali/kit';
import { jointLabel } from '@/domain/pain';
import { stepRangeText, stepSwitch, stepSwitchMode, type StepDirection } from '@/domain/cali/stepSwitch';

interface Props {
  /** The entry to move and which way; closed when undefined. */
  request: { entry: EntryWithSets; direction: StepDirection } | undefined;
  sessionEntries: EntryWithSets[];
  onClose: () => void;
  /** Called with the entry to continue with. */
  onSwitched: (entryId: string) => void;
}

/** Too easy / Too hard (spec 8.5): today's exercise moves one available step along its ladder, through the swap mechanism. */
export function StepSwitchSheet({ request, sessionEntries, onClose, onSwitched }: Props) {
  const { byId } = useExercises();
  const { kit } = useKit();
  const ladderData = useLadderStatuses();
  const avoid = useAvoidJoints(!!request);
  const [busy, setBusy] = useState(false);
  const current = request ? byId.get(request.entry.exerciseId) : undefined;
  if (!request || !current) return null;

  const harder = request.direction === 'harder';
  const result = stepSwitch({
    current, direction: request.direction, ladders: ladderData?.ladders ?? LADDERS, byId,
    // A band step needs a band in your kit (logic 5.6).
    available: (e) => isAvailable(e, kit) && !(e.loadType === 'band' && kit.bands.length === 0),
    inSessionIds: new Set(sessionEntries.map((e) => e.exerciseId)),
    lockedReason: (ladder, i) => ladderData?.statuses.get(ladder.id)?.lockedReasons[i] ?? null,
    sore: (e) => {
      const a = avoid.find((x) => e.jointStress.includes(x.joint));
      return a ? jointLabel(a.joint, a.side) : null;
    },
  });
  const insert = stepSwitchMode(request.entry.sets.length) === 'insert';

  const confirm = async () => {
    if (result.kind !== 'found' || busy) return;
    setBusy(true);
    try {
      const id = await repo.swapEntry(request.entry.id, result.exercise.id);
      onSwitched(id);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open onClose={onClose} title={harder ? 'Too easy?' : 'Too hard?'} subtitle={current.name} day={current.day}>
      {result.kind === 'none' ? (
        <div className="space-y-4" data-testid="step-switch-none">
          <p className="text-[16px]">{result.message}</p>
          <button onClick={onClose} className="h-12 w-full rounded-xl border border-line font-semibold">OK</button>
        </div>
      ) : (
        <div className="space-y-4" data-testid="step-switch">
          <p className="text-[18px] font-semibold">Switch to {result.exercise.name.toLowerCase()} for today?</p>
          <div className="flex items-center gap-3 rounded-2xl bg-raised p-3" data-day={result.exercise.day}>
            <ExerciseThumb exercise={result.exercise} width={72} />
            <div className="min-w-0">
              <p className="font-semibold">{result.exercise.name}</p>
              <p className="text-[14px] text-muted">{harder ? 'Harder' : 'Easier'} step · {stepRangeText(result.step)}</p>
              <p className="text-[13px] text-muted">{result.ladder.name}</p>
            </div>
          </div>
          <p className="text-[14px] text-muted">
            {insert
              ? `Your ${request.entry.sets.length === 1 ? 'set' : 'sets'} on ${current.name} stay; ${result.exercise.name} is added right after it.`
              : `It takes the place of ${current.name} in today's workout.`}
            {' '}Two working sets on the new step make it your step on the ladder.
          </p>
          <div className="flex gap-2">
            <button onClick={onClose} className="h-12 flex-1 rounded-xl border border-line font-semibold">Not now</button>
            <button onClick={() => void confirm()} disabled={busy} className="h-12 flex-1 rounded-xl bg-btn font-bold text-on-btn">Switch</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
