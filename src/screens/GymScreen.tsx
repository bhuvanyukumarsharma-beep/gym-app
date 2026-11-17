import { useState } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { NumberStepper } from '@/components/ui/NumberStepper';
import { useGym } from '@/data/hooks';
import { repo } from '@/data/repo';
import { formatKg } from '@/domain/format';
import type { GymProfile } from '@/domain/loads';

/** A list of weights as chips: tap × to remove one, type a number and Add to put one in. */
function WeightChips({ title, hint, values, onChange }: { title: string; hint: string; values: number[]; onChange: (next: number[]) => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const add = () => {
    const n = Number(text.trim().replace(',', '.'));
    if (!Number.isFinite(n) || n <= 0 || n > 500) return setError('Type a weight in kg, for example 12.5.');
    if (values.some((v) => Math.abs(v - n) < 1e-9)) return setError(`${formatKg(n)} kg is already in the list.`);
    setError(null);
    setText('');
    onChange([...values, n].sort((a, b) => a - b));
  };
  return (
    <section>
      <h2 className="font-display text-[20px] font-bold">{title}</h2>
      <p className="mb-2 text-[13px] text-muted">{hint}</p>
      <ul className="flex flex-wrap gap-2" aria-label={title}>
        {values.map((v) => (
          <li key={v}>
            <button
              onClick={() => (values.length > 1 ? onChange(values.filter((x) => x !== v)) : setError('Keep at least one weight in the list.'))}
              aria-label={`Remove ${formatKg(v)} kg`}
              className="num flex h-12 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-[16px] font-semibold"
            >
              {formatKg(v)}
              <span aria-hidden className="text-muted">×</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex gap-2">
        <input
          value={text}
          onChange={(e) => { setText(e.target.value); setError(null); }}
          onKeyDown={(e) => e.key === 'Enter' && add()}
          inputMode="decimal"
          aria-label={`Add to ${title}`}
          placeholder="kg"
          className="num h-12 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 text-[18px]"
        />
        <button onClick={add} className="h-12 rounded-xl bg-btn px-5 font-bold text-on-btn">Add</button>
      </div>
      {error && <p role="alert" className="mt-2 rounded-xl bg-danger/15 px-3 py-2 text-[14px]">{error}</p>}
    </section>
  );
}

/** Settings → My gym: the weights your gym can actually make. Every suggestion and every + and − button follows this. */
export function GymScreen() {
  const gym = useGym();
  const [resetting, setResetting] = useState(false);
  const save = (patch: Partial<GymProfile>) => void repo.saveGym(patch);

  return (
    <div className="pb-10">
      <PageHeader title="My gym" back="/settings" subtitle="So suggestions only name weights you can load" />
      <div className="space-y-7 px-4 pt-5">
        <section className="space-y-4">
          <NumberStepper label="Barbell" hint="the bar on its own" value={gym.barKg} step={2.5} onChange={(v) => v > 0 && save({ barKg: v })} unit="kg" max={50} />
          <NumberStepper label="Smallest plate" hint="plates go on in pairs" value={gym.smallestPlateKg} step={0.25} onChange={(v) => v > 0 && save({ smallestPlateKg: v })} unit="kg" max={25} />
          <NumberStepper label="Machine and cable step" hint="one pin on the stack" value={gym.defaultStackStepKg} step={0.5} onChange={(v) => v > 0 && save({ defaultStackStepKg: v })} unit="kg" max={50} />
          <p className="text-[13px] text-muted">
            A pair of {formatKg(gym.smallestPlateKg)} kg plates moves the bar by {formatKg(gym.smallestPlateKg * 2)} kg. One machine can have its own step: open the exercise in a workout and use its machine note.
          </p>
        </section>

        <WeightChips title="Dumbbells" hint="Every pair on your rack. The + and − buttons and targets move along this list." values={gym.dumbbellsKg} onChange={(v) => save({ dumbbellsKg: v })} />
        <WeightChips title="Kettlebells" hint="The same for kettlebells." values={gym.kettlebellsKg} onChange={(v) => save({ kettlebellsKg: v })} />

        <button onClick={() => setResetting(true)} className="h-12 w-full rounded-xl border border-line font-semibold">Back to the usual gym</button>
      </div>

      <ConfirmDialog
        open={resetting}
        danger
        title="Reset My gym?"
        confirmLabel="Reset"
        onCancel={() => setResetting(false)}
        onConfirm={async () => {
          await repo.resetGym();
          setResetting(false);
        }}
      >
        Bar 20 kg, plates from 1.25 kg, dumbbells 2.5 to 50 kg in 2.5 kg steps, stack step 5 kg. Your workouts do not change.
      </ConfirmDialog>
    </div>
  );
}
