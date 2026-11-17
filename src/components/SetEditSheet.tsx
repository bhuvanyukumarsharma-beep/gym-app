import { useEffect, useRef, useState } from 'react';
import { Sheet } from './ui/Sheet';
import { NumberStepper } from './ui/NumberStepper';
import { SetTypeChip } from './SetTypeChip';
import { repo } from '@/data/repo';
import { MAX_METRES, MAX_REPS, MAX_SECONDS, MAX_WEIGHT_KG } from '@/domain/constants';
import { nextSetType } from '@/domain/session';
import type { Exercise, SetRow } from '@/types';
import { loadLabels, repsLabel, repsStep, weightStep } from '@/domain/inputs';

interface Props {
  set: SetRow | undefined;
  exercise: Exercise;
  /** Open with the note box ready to type in (a long-press on the set). */
  focusNote?: boolean;
  onClose: () => void;
}

/** Fix a set you already logged: numbers, type, a note, or delete it. Works on finished workouts too. */
export function SetEditSheet({ set, exercise, focusNote, onClose }: Props) {
  const [weight, setWeight] = useState(0);
  const [reps, setReps] = useState(0);
  const [type, setType] = useState<SetRow['type']>('working');
  const [note, setNote] = useState('');
  const noteBox = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!set) return;
    setWeight(set.weightKg ?? 0);
    setReps((exercise.measure === 'time_s' ? set.seconds : exercise.measure === 'distance_m' ? set.metres : set.reps) ?? 0);
    setType(set.type);
    setNote(set.note ?? '');
  }, [set, exercise.measure]);

  useEffect(() => {
    if (set && focusNote) setTimeout(() => noteBox.current?.focus(), 60);
  }, [set, focusNote]);

  if (!set) return null;
  const labels = loadLabels(exercise);
  const maxReps = exercise.measure === 'time_s' ? MAX_SECONDS : exercise.measure === 'distance_m' ? MAX_METRES : MAX_REPS;
  const side = set.side === 'l' ? ' · left' : set.side === 'r' ? ' · right' : '';

  const save = async () => {
    await repo.updateSet(set.id, {
      weightKg: exercise.loadType === 'band' || (exercise.loadType === 'bodyweight' && weight === 0) ? null : weight,
      reps: exercise.measure === 'reps' ? reps : null,
      seconds: exercise.measure === 'time_s' ? reps : undefined,
      metres: exercise.measure === 'distance_m' ? reps : undefined,
      type,
      note: note.trim() === '' ? undefined : note.trim(),
    });
    onClose();
  };

  return (
    <Sheet open onClose={onClose} title={`Edit set ${set.order + 1}${side}`} subtitle={exercise.name} day={exercise.day}>
      <div className="space-y-4">
        {exercise.loadType !== 'band' && <NumberStepper label={labels.label} hint={labels.hint} value={weight} step={weightStep(exercise)} onChange={setWeight} unit="kg" max={MAX_WEIGHT_KG} />}
        <NumberStepper label={repsLabel(exercise)} value={reps} step={repsStep(exercise)} onChange={setReps} integer max={maxReps} />
        <div className="flex items-center justify-between gap-3">
          <span className="text-[15px] font-semibold">Set type</span>
          <SetTypeChip type={type} onCycle={() => setType((t) => nextSetType(t))} />
        </div>
        {type === 'warmup' && <p className="-mt-2 text-[13px] text-muted">Warm-up sets are saved but not counted in totals.</p>}
        <label className="block">
          <span className="text-[15px] font-semibold">Note</span>
          <textarea
            ref={noteBox}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder="e.g. grip slipped"
            className="mt-1.5 w-full rounded-xl border border-line bg-bg p-3 text-[16px] outline-none focus:border-ink"
          />
        </label>
        <div className="flex gap-3 pt-2">
          <button
            onClick={async () => {
              await repo.deleteSet(set.id);
              onClose();
            }}
            className="h-12 rounded-xl border border-danger px-5 font-semibold text-danger"
          >
            Delete
          </button>
          <button onClick={save} className="h-12 flex-1 rounded-xl bg-btn font-bold text-on-btn">Save</button>
        </div>
      </div>
    </Sheet>
  );
}
