import { useEffect, useRef, useState } from 'react';
import { IconMinus, IconPlus } from './Icons';
import { useLongPress } from '../useLongPress';
import { formatKg, stepValue } from '@/domain/format';

interface Props {
  label: string;
  hint?: string;
  value: number;
  step: number;
  /** Replaces `step`: where the − and + buttons go from the current value (for loads that come in fixed sizes). */
  stepFn?: (value: number, direction: 1 | -1) => number;
  onChange: (v: number) => void;
  /** Whole numbers only (reps, seconds). */
  integer?: boolean;
  unit?: string;
  /** Largest value the − and + buttons and typing can reach. */
  max?: number;
  /** Holding the number opens the keypad. Tapping it still lets you type with the phone keyboard. */
  onLongPress?: () => void;
}

/** Big − [number] + control. Tap the number to type it; hold it for the keypad. */
export function NumberStepper({ label, hint, value, step, stepFn, onChange, integer, unit, max, onLongPress }: Props) {
  const [text, setText] = useState(formatKg(value));
  const [focused, setFocused] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const long = useLongPress(() => {
    if (!onLongPress) return;
    input.current?.blur();
    onLongPress();
  });

  useEffect(() => {
    if (!focused) setText(formatKg(value));
  }, [value, focused]);

  const commit = (v: number) => {
    const n = integer ? Math.round(v) : v;
    onChange(max != null ? Math.min(max, n) : n);
  };

  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="text-[15px] font-semibold">{label}</span>
        {hint && <span className="text-xs text-muted">{hint}</span>}
      </div>
      <div className="flex items-stretch gap-2">
        <button type="button" aria-label={`Decrease ${label}`} onClick={() => commit(stepFn ? stepFn(value, -1) : stepValue(value, -1, step))} className="grid size-14 shrink-0 place-items-center rounded-2xl bg-raised">
          <IconMinus />
        </button>
        <div className="relative min-w-0 flex-1">
          <input
            ref={input}
            inputMode={integer ? 'numeric' : 'decimal'}
            aria-label={label}
            aria-description={onLongPress ? 'Hold for the keypad' : undefined}
            value={text}
            {...(onLongPress ? long.handlers : {})}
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
            className={`num h-14 w-full rounded-2xl border border-line bg-surface text-center text-[40px] font-bold leading-none outline-none focus:border-ink ${onLongPress ? 'select-none' : ''}`}
          />
          {unit && <span className="pointer-events-none absolute bottom-1.5 right-3 text-xs text-muted">{unit}</span>}
        </div>
        <button type="button" aria-label={`Increase ${label}`} onClick={() => commit(stepFn ? stepFn(value, 1) : stepValue(value, 1, step))} className="grid size-14 shrink-0 place-items-center rounded-2xl bg-raised">
          <IconPlus />
        </button>
      </div>
    </div>
  );
}
