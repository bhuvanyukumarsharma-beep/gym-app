import { useEffect, useState } from 'react';
import { Sheet } from './ui/Sheet';
import { NumberStepper } from './ui/NumberStepper';
import { repo } from '@/data/repo';
import type { Exercise, SetRow } from '@/types';
import { loadLabels, repsLabel, repsStep, weightStep } from '@/domain/inputs';

interface Props {
  set: SetRow | undefined;
  exercise: Exercise;
  onClose: () => void;
}

/** Fix a set you already logged, or delete it. */
export function SetEditSheet({ set, exercise, onClose }: Props) {
  const [weight, setWeight] = useState(0);
  const [reps, setReps] = useState(0);
  const [warmup, setWarmup] = useState(false);

  useEffect(() => {
    if (!set) return;
    setWeight(set.weightKg ?? 0);
    setReps((exercise.measure === 'time_s' ? set.seconds : exercise.measure === 'distance_m' ? set.metres : set.reps) ?? 0);
    setWarmup(set.type === 'warmup');
  }, [set, exercise.measure]);

  if (!set) return null;
  const labels = loadLabels(exercise);

  const save = async () => {
    await repo.updateSet(set.id, {
      weightKg: exercise.loadType === 'band' || (exercise.loadType === 'bodyweight' && weight === 0) ? null : weight,
      reps: exercise.measure === 'reps' ? reps : null,
      seconds: exercise.measure === 'time_s' ? reps : undefined,
      metres: exercise.measure === 'distance_m' ? reps : undefined,
      type: warmup ? 'warmup' : 'working',
    });
    onClose();
  };

  return (
    <Sheet open onClose={onClose} title={`Edit set ${set.order + 1}`} subtitle={exercise.name} day={exercise.day}>
      <div className="space-y-4">
        {exercise.loadType !== 'band' && <NumberStepper label={labels.label} hint={labels.hint} value={weight} step={weightStep(exercise)} onChange={setWeight} unit="kg" />}
        <NumberStepper label={repsLabel(exercise)} value={reps} step={repsStep(exercise)} onChange={setReps} integer />
        <label className="flex items-center gap-3 text-[15px]">
          <input type="checkbox" checked={warmup} onChange={(e) => setWarmup(e.target.checked)} className="size-5 accent-[var(--ink)]" />
          Warm-up set (not counted in totals)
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
