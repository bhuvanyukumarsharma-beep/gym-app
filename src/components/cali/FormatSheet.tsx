import { Sheet } from '@/components/ui/Sheet';
import { HelpTip } from './HelpTip';
import { NumberStepper } from '@/components/ui/NumberStepper';
import { CALI_FORMAT_MAX_MINUTES, CALI_FORMAT_MAX_ROUNDS, CALI_FORMAT_MIN_MINUTES } from '@/domain/cali/constants';
import { FORMATS, defaultFormatPlan, type FormatChoice } from '@/domain/cali/formats';
import type { FormatPlan } from '@/types';

const REST_STEP_S = 15;
const MAX_REST_S = 300;

/** How a free workout runs (calisthenics spec 7.5): ordinary sets, or a circuit, EMOM, AMRAP or Tabata with its size. */
export function FormatSheet({ open, choice, onChange, onClose }: { open: boolean; choice: FormatChoice; onChange: (c: FormatChoice) => void; onClose: () => void }) {
  const { format, plan } = choice;
  const size = (patch: FormatPlan) => onChange({ format, plan: { ...plan, ...patch } });
  return (
    <Sheet open={open} onClose={onClose} title="How do you want to train?" day="full">
      <div role="radiogroup" aria-label="Format" className="space-y-2">
        {FORMATS.map((f) => {
          const on = f.id === format;
          return (
            <div key={f.id} className="flex items-center gap-1">
              <button role="radio" aria-checked={on} data-format={f.id} onClick={() => !on && onChange({ format: f.id, plan: defaultFormatPlan(f.id) })} className={`block min-h-16 min-w-0 flex-1 rounded-2xl border-2 bg-raised px-4 py-2.5 text-left ${on ? 'border-day' : 'border-transparent'}`}>
                <span className="block text-[17px] font-semibold">{f.label}</span>
                <span className="block text-[14px] text-muted">{f.about}</span>
              </button>
              {(f.id === 'emom' || f.id === 'amrap' || f.id === 'tabata') && <HelpTip term={f.label} />}
            </div>
          );
        })}
      </div>
      {plan.rounds != null && (
        <div className="mt-5 space-y-4">
          <NumberStepper label="Rounds" value={plan.rounds} step={1} integer max={CALI_FORMAT_MAX_ROUNDS} onChange={(rounds) => size({ rounds: Math.max(1, rounds) })} />
          <NumberStepper label="Rest between rounds" unit="s" value={plan.restBetweenRoundsS ?? 0} step={REST_STEP_S} integer max={MAX_REST_S} onChange={(restBetweenRoundsS) => size({ restBetweenRoundsS })} />
        </div>
      )}
      {plan.minutes != null && (
        <div className="mt-5">
          <NumberStepper label="Minutes" hint={`${CALI_FORMAT_MIN_MINUTES} to ${CALI_FORMAT_MAX_MINUTES}`} value={plan.minutes} step={1} integer max={CALI_FORMAT_MAX_MINUTES} onChange={(minutes) => size({ minutes: Math.max(1, minutes) })} />
        </div>
      )}
      <button onClick={onClose} className="mt-5 h-14 w-full rounded-2xl bg-btn text-[17px] font-bold text-on-btn">Done</button>
    </Sheet>
  );
}
