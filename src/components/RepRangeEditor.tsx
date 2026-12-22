import { useEffect, useState } from 'react';
import { NumberStepper } from './ui/NumberStepper';
import { repo } from '@/data/repo';
import type { Exercise } from '@/types';

/** The rep range targets aim for. Change it for this exercise, or go back to the library's. Time exercises read as seconds. */
export function RepRangeEditor({ exercise }: { exercise: Pick<Exercise, 'id' | 'repMin' | 'repMax' | 'repRangeOverride' | 'measure'> }) {
  const now = exercise.repRangeOverride ?? { min: exercise.repMin, max: exercise.repMax };
  const [min, setMin] = useState(now.min);
  const [max, setMax] = useState(now.max);
  const [error, setError] = useState<string | null>(null);
  const unit = exercise.measure === 'time_s' ? 'seconds' : exercise.measure === 'distance_m' ? 'metres' : 'reps';
  useEffect(() => {
    setMin(now.min);
    setMax(now.max);
    setError(null);
  }, [exercise.id, now.min, now.max]);
  const changed = min !== now.min || max !== now.max;

  const save = async () => {
    const r = await repo.setRepRange(exercise.id, { min, max });
    setError(r.ok ? null : r.error);
  };

  return (
    <section data-testid="rep-range" className="space-y-3">
      <h3 className="text-sm font-semibold text-muted">Rep range for targets {exercise.repRangeOverride && <span className="font-normal">(yours)</span>}</h3>
      {/* One under the other: side by side, the number boxes were 41 px wide at 390 px. */}
      <div className="grid gap-3">
        <NumberStepper label={`Lowest (${unit})`} value={min} step={1} integer max={200} onChange={setMin} />
        <NumberStepper label={`Highest (${unit})`} value={max} step={1} integer max={200} onChange={setMax} />
      </div>
      {error && <p role="alert" className="rounded-xl bg-danger/15 px-3 py-2 text-[14px]">{error}</p>}
      <div className="flex gap-2">
        <button onClick={() => void save()} disabled={!changed} className="h-12 flex-1 rounded-xl bg-btn font-bold text-on-btn disabled:opacity-40">Save range</button>
        {exercise.repRangeOverride && (
          <button onClick={() => void repo.setRepRange(exercise.id, null)} className="h-12 rounded-xl border border-line px-4 font-semibold">
            Reset to {exercise.repMin}–{exercise.repMax}
          </button>
        )}
      </div>
    </section>
  );
}
