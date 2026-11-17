import { useEffect, useState } from 'react';
import { Sheet } from './ui/Sheet';
import { NumberStepper } from './ui/NumberStepper';
import { BODY_WEIGHT_STEP_KG } from '@/domain/constants';
import { formatKg } from '@/domain/format';

interface Props {
  open: boolean;
  /** Where the stepper starts: your latest saved weight, or a default when there is none. */
  initial: number;
  /** False when `initial` is only a default because no weight has been saved yet. */
  fromHistory: boolean;
  onSave: (kg: number) => void;
  onSkip: () => void;
  /** Defaults suit the prompt after a workout; the weigh-in button on Home and Progress changes them. */
  title?: string;
  subtitle?: string;
  skipLabel?: string;
}

/** Asked once after Finish. Optional: Skip saves nothing. */
export function BodyWeightSheet({ open, initial, fromHistory, onSave, onSkip, title = 'Body weight today?', subtitle = 'Optional. It helps your charts later.', skipLabel = 'Skip' }: Props) {
  const [kg, setKg] = useState(initial);
  useEffect(() => {
    if (open) setKg(initial);
    // Only when the sheet opens: saving updates `initial` and must not reset the number you just chose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <Sheet open={open} onClose={onSkip} title={title} subtitle={subtitle}>
      <div className="space-y-4">
        <NumberStepper label="Body weight" value={kg} step={BODY_WEIGHT_STEP_KG} onChange={setKg} unit="kg" max={400} />
        <p className="text-[13px] text-muted">
          {fromHistory ? `Starts from your last saved weight, ${formatKg(initial)} kg.` : 'No weight saved yet, so this starts at a guess. Set what the scale says.'}
        </p>
        <div className="flex gap-3">
          <button onClick={onSkip} className="h-14 rounded-2xl border border-line px-6 text-[16px] font-semibold">{skipLabel}</button>
          <button onClick={() => onSave(kg)} className="h-14 flex-1 rounded-2xl bg-btn text-[17px] font-bold text-on-btn">Save {formatKg(kg)} kg</button>
        </div>
      </div>
    </Sheet>
  );
}
