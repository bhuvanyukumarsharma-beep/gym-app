import { useEffect, useState } from 'react';
import { Sheet } from './ui/Sheet';
import { formatKg } from '@/domain/format';
import { applyKey, keypadValue } from '@/domain/keypad';

interface Props {
  open: boolean;
  title: string;
  unit?: string;
  initial: number;
  /** Weight has a decimal point; reps, seconds and metres do not. */
  decimal: boolean;
  max: number;
  onDone: (value: number) => void;
  onClose: () => void;
}

/** A big number pad in a bottom sheet, for typing a weight or reps without the phone keyboard. */
export function KeypadSheet({ open, title, unit, initial, decimal, max, onDone, onClose }: Props) {
  const [text, setText] = useState('');
  const [fresh, setFresh] = useState(true);
  useEffect(() => {
    if (open) {
      setText(formatKg(initial));
      setFresh(true);
    }
  }, [open, initial]);

  const opts = { decimal, max };
  const press = (key: string) => {
    // The first digit replaces the number you opened with; after that keys add to it.
    setText((t) => applyKey(fresh && /^[0-9.]$/.test(key) ? '' : t, key, opts));
    setFresh(false);
  };

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', decimal ? '.' : '', '0', 'back'];
  return (
    <Sheet open={open} onClose={onClose} title={title} subtitle={`0 to ${max}${unit ? ` ${unit}` : ''}`}>
      <p aria-live="polite" className="num mb-4 rounded-2xl bg-raised py-3 text-center text-[56px] font-bold leading-none">
        {text === '' ? '0' : text}
        {unit && <span className="ml-2 text-[20px] font-normal text-muted">{unit}</span>}
      </p>
      <div className="grid grid-cols-3 gap-2">
        {keys.map((k, i) =>
          k === '' ? (
            <span key={`gap-${i}`} />
          ) : (
            <button
              key={k}
              onClick={() => press(k)}
              aria-label={k === 'back' ? 'Delete last digit' : k === '.' ? 'Decimal point' : k}
              className="num h-16 rounded-2xl bg-raised text-[30px] font-bold"
            >
              {k === 'back' ? '⌫' : k}
            </button>
          ),
        )}
      </div>
      <div className="mt-3 flex gap-3">
        <button onClick={() => { setText(''); setFresh(false); }} className="h-14 rounded-2xl border border-line px-6 font-semibold">Clear</button>
        <button
          onClick={() => {
            onDone(keypadValue(text));
            onClose();
          }}
          className="h-14 flex-1 rounded-2xl bg-btn text-[18px] font-bold text-on-btn"
        >
          Set {text === '' ? '0' : text}
          {unit ? ` ${unit}` : ''}
        </button>
      </div>
    </Sheet>
  );
}
