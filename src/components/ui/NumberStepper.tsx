import { useEffect, useState } from 'react';
import { IconMinus, IconPlus } from './Icons';
import { formatKg, stepValue } from '@/domain/format';

interface Props {
  label: string;
  hint?: string;
  value: number;
  step: number;
  onChange: (v: number) => void;
  /** Whole numbers only (reps, seconds). */
  integer?: boolean;
  unit?: string;
}

/** Big − [number] + control. Tap the number to type it. */
export function NumberStepper({ label, hint, value, step, onChange, integer, unit }: Props) {
  const [text, setText] = useState(formatKg(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setText(formatKg(value));
  }, [value, focused]);

  const commit = (v: number) => onChange(integer ? Math.round(v) : v);

  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="text-[15px] font-semibold">{label}</span>
        {hint && <span className="text-xs text-muted">{hint}</span>}
      </div>
      <div className="flex items-stretch gap-2">
        <button type="button" aria-label={`Decrease ${label}`} onClick={() => commit(stepValue(value, -1, step))} className="grid size-14 shrink-0 place-items-center rounded-2xl bg-raised">
          <IconMinus />
        </button>
        <div className="relative min-w-0 flex-1">
          <input
            inputMode={integer ? 'numeric' : 'decimal'}
            aria-label={label}
            value={text}
            onFocus={(e) => {
              setFocused(true);
              e.currentTarget.select();
            }}
            onBlur={() => {
              setFocused(false);
              setText(formatKg(value));
            }}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            onChange={(e) => {
              const raw = e.target.value.replace(',', '.');
              setText(raw);
              const n = Number(raw);
              if (raw.trim() !== '' && Number.isFinite(n) && n >= 0) commit(n);
            }}
            className="num h-14 w-full rounded-2xl border border-line bg-surface text-center text-[40px] font-bold leading-none outline-none focus:border-ink"
          />
          {unit && <span className="pointer-events-none absolute bottom-1.5 right-3 text-xs text-muted">{unit}</span>}
        </div>
        <button type="button" aria-label={`Increase ${label}`} onClick={() => commit(stepValue(value, 1, step))} className="grid size-14 shrink-0 place-items-center rounded-2xl bg-raised">
          <IconPlus />
        </button>
      </div>
    </div>
  );
}
