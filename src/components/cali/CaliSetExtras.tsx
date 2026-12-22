import { NumberStepper } from '@/components/ui/NumberStepper';
import { Toggle } from '@/components/ui/Toggle';
import type { CaliDraft } from '@/components/cali/useCaliDraft';
import { MAX_WEIGHT_KG } from '@/domain/constants';
import { formatKg } from '@/domain/format';
import { nextLoad, type GymProfile } from '@/domain/loads';
import type { Exercise, KitState } from '@/types';

interface Props {
  exercise: Exercise;
  kit: KitState;
  gym: GymProfile;
  draft: CaliDraft;
  onWeightKeypad: () => void;
}

/** Below the amount: + Add weight (your weights as chips), the band choice and Form broke down. */
export function CaliSetExtras({ exercise, kit, gym, draft: d, onWeightKeypad }: Props) {
  return (
    <>
      {exercise.cali?.addLoadOk && (d.showWeight ? (
        <div className="space-y-2">
          <NumberStepper
            label="Added weight"
            hint="a vest, a dip belt or a backpack"
            value={d.weight}
            step={1}
            stepFn={(v, dir) => nextLoad(v, exercise, gym, dir > 0 ? 'up' : 'down')}
            onChange={(v) => { d.setWeight(v); if (v <= 0) d.setShowWeight(false); }}
            unit="kg"
            max={MAX_WEIGHT_KG}
            onLongPress={onWeightKeypad}
          />
          {kit.addedWeightsKg.length > 0 && (
            <div className="flex flex-wrap gap-2" aria-label="Your weights">
              {kit.addedWeightsKg.map((w) => (
                <button key={w} onClick={() => d.setWeight(w)} aria-pressed={d.weight === w} className={`num h-12 rounded-full px-3 text-[15px] font-semibold ${d.weight === w ? 'bg-btn text-on-btn' : 'border border-line'}`}>+{formatKg(w)}</button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <button onClick={() => { d.setShowWeight(true); if (d.weight <= 0) d.setWeight(kit.addedWeightsKg[0] ?? nextLoad(0, exercise, gym, 'up')); }} className="h-12 rounded-xl border border-line px-4 text-[15px] font-semibold">
          + Add weight
        </button>
      ))}

      {d.usesBands && (
        <div>
          <p className="mb-1.5 text-[15px] font-semibold">Band</p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Band">
            {[{ id: undefined, label: 'No band' }, ...kit.bands].map((b) => (
              <button key={b.id ?? 'none'} role="radio" aria-checked={d.band === b.id} onClick={() => d.setBand(b.id)} className={`h-11 rounded-full px-4 text-[14px] font-semibold ${d.band === b.id ? 'bg-btn text-on-btn' : 'border border-line'}`}>{b.label}</button>
            ))}
          </div>
          <p className="mt-1 text-[13px] text-muted">Strongest first. A lighter band means less help.</p>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl bg-surface">
        <Toggle label="Form broke down" hint={d.formBroke ? "This set won't count towards moving up." : 'Tick it if the last reps got sloppy.'} on={d.formBroke} onChange={d.setFormBroke} />
      </div>
    </>
  );
}
