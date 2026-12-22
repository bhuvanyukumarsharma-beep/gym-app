import { useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { MovementPictogram } from './pictograms';
import { PATTERN_IDS } from './patterns';
import { CALI_PATTERN_IDS } from './caliPatterns';
import { ALL_PATTERNS } from './resolve';
import type { ExerciseDay, MuscleId } from '@/types';

const GYM_ORDER = ['other', ...PATTERN_IDS];
/** Calisthenics exercises (C8) see the 12 calisthenics movements first; the gym's list is unchanged. */
const CALI_ORDER = ['other', ...CALI_PATTERN_IDS, ...PATTERN_IDS];

/** The movement of a custom exercise: shows the one chosen, and a sheet of every movement as a picture to choose from. */
export function PatternPicker({ value, onChange, primary, day, cali = false }: { value: string; onChange: (pattern: string) => void; primary: readonly MuscleId[]; day?: ExerciseDay; cali?: boolean }) {
  const [open, setOpen] = useState(false);
  const current = ALL_PATTERNS[value] ? value : 'other';
  const order = cali ? CALI_ORDER : GYM_ORDER;
  const PATTERNS = ALL_PATTERNS;
  return (
    <>
      <button onClick={() => setOpen(true)} aria-label={`Movement: ${PATTERNS[current].label}. Change`} data-testid="pattern-picker" className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface p-2 text-left">
        <div className="w-28 shrink-0 rounded-xl bg-raised p-1"><MovementPictogram pattern={current} primary={primary} day={day} decorative className="w-full" /></div>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold capitalize">{PATTERNS[current].label}</span>
          <span className="text-[13px] text-muted">{current === 'other' ? 'Not chosen: shows a generic figure' : 'Tap to change'}</span>
        </span>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="How does it move?" subtitle="Pick the picture that looks most like your exercise" day={day}>
        <ul className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Movement">
          {order.map((id) => (
            <li key={id}>
              <button
                role="radio"
                aria-checked={current === id}
                data-pattern-option={id}
                onClick={() => { onChange(id); setOpen(false); }}
                className={`w-full rounded-2xl border p-1.5 text-center ${current === id ? 'border-ink bg-surface' : 'border-line'}`}
              >
                <MovementPictogram pattern={id} primary={primary} day={day} decorative className="w-full" />
                <span className="block pb-1 text-[13px] font-semibold capitalize">{PATTERNS[id].label}</span>
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
    </>
  );
}
