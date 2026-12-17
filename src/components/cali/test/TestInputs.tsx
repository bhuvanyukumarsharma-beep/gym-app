// The three ways a level test result goes in (calisthenics spec 13.2 step 2): a big +1 counter for max reps, the hold timer
// counting up for holds, and a list of steps for highest-step tests. Each calls onSave once with the result.
import { useState } from 'react';
import { HoldTimerSheet } from '@/components/cali/HoldTimerSheet';
import { IconCheck, IconLock } from '@/components/ui/Icons';
import { MAX_REPS, MAX_SECONDS } from '@/domain/constants';
import type { CaliSettings } from '@/types';

function TypedNumber({ unit, max, onSave }: { unit: string; max: number; onSave: (n: number) => void }) {
  const [text, setText] = useState('');
  const n = Number(text);
  const ok = text.trim() !== '' && Number.isInteger(n) && n >= 0 && n <= max;
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) onSave(n);
      }}
    >
      <label className="flex h-12 flex-1 items-center gap-2 rounded-xl border border-line bg-surface px-3">
        <span className="sr-only">Type the number</span>
        <input inputMode="numeric" value={text} onChange={(e) => setText(e.target.value.replace(/[^0-9]/g, ''))} placeholder="Type it" className="w-full bg-transparent text-[17px] outline-none" data-testid="typed-number" />
        <span className="text-muted">{unit}</span>
      </label>
      <button type="submit" disabled={!ok} className="h-12 rounded-xl bg-btn px-5 font-semibold text-on-btn disabled:opacity-40">Save</button>
    </form>
  );
}

/** Max reps: a big number, a whole-width +1 below it, −1, then Save; or type the number. */
export function RepCounter({ onSave }: { onSave: (reps: number) => void }) {
  const [count, setCount] = useState(0);
  const [typing, setTyping] = useState(false);
  return (
    <div data-testid="rep-counter">
      <p className="text-center font-display text-[96px] font-bold leading-none tabular-nums" aria-live="polite" data-testid="count">{count}</p>
      <p className="text-center text-[14px] text-muted">reps</p>
      <button onClick={() => setCount((c) => Math.min(MAX_REPS, c + 1))} className="mt-4 h-40 w-full rounded-3xl bg-day font-display text-[48px] font-bold text-on-day active:opacity-80" aria-label="Add one rep">
        +1
      </button>
      <div className="mt-3 grid grid-cols-[1fr_2fr] gap-2">
        <button onClick={() => setCount((c) => Math.max(0, c - 1))} disabled={count === 0} className="h-14 rounded-2xl border border-line text-[20px] font-semibold disabled:opacity-40" aria-label="Take one off">−1</button>
        <button onClick={() => onSave(count)} className="h-14 rounded-2xl bg-btn text-[17px] font-semibold text-on-btn">Save {count}</button>
      </div>
      {typing ? (
        <div className="mt-3"><TypedNumber unit="reps" max={MAX_REPS} onSave={onSave} /></div>
      ) : (
        <button onClick={() => setTyping(true)} className="mt-2 h-12 w-full text-[15px] font-semibold text-muted">Type the number instead</button>
      )}
    </div>
  );
}

/** Max hold: the hold timer counting up; Stop saves. Or type the seconds. */
export function HoldTest({ name, cali, day, onSave }: { name: string; cali: CaliSettings; day: string; onSave: (seconds: number) => void }) {
  const [open, setOpen] = useState(false);
  const [typing, setTyping] = useState(false);
  const save = (s: number) => {
    setOpen(false);
    onSave(Math.round(s));
  };
  return (
    <div data-testid="hold-test">
      <button onClick={() => setOpen(true)} className="h-40 w-full rounded-3xl bg-day font-display text-[34px] font-bold text-on-day active:opacity-80">Start the timer</button>
      <p className="mt-2 text-center text-[14px] text-muted">Tap Stop when you let go. The time is saved.</p>
      {typing ? (
        <div className="mt-3"><TypedNumber unit="s" max={MAX_SECONDS} onSave={onSave} /></div>
      ) : (
        <button onClick={() => setTyping(true)} className="mt-2 h-12 w-full text-[15px] font-semibold text-muted">Type the time instead</button>
      )}
      <HoldTimerSheet
        open={open}
        exerciseName={name}
        day={day}
        config={{ mode: 'up', countInS: cali.countInS, targetS: 0 }}
        sounds={cali.sounds}
        vibration={cali.vibration}
        onStop={save}
        onLog={save}
        onClose={() => setOpen(false)}
      />
    </div>
  );
}

export interface StepChoiceRow {
  exerciseId: string;
  name: string;
  /** "5 each side", "20 reps", "10 s". */
  target: string;
  /** Why you can't do it ("Needs a raised surface"), or null. */
  locked: string | null;
}

/** Highest step: the ladder's steps from easiest; tap the hardest one you completed cleanly, then Save. */
export function StepChoice({ rows, onSave }: { rows: StepChoiceRow[]; onSave: (exerciseId: string) => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const name = rows.find((r) => r.exerciseId === picked)?.name;
  return (
    <div data-testid="step-choice">
      <p className="mb-2 text-[15px] text-muted">Try the next one after 2 minutes' rest if you think you can.</p>
      <ul role="radiogroup" aria-label="Hardest step you completed cleanly" className="space-y-2">
        {rows.map((r) => (
          <li key={r.exerciseId}>
            <button
              role="radio"
              aria-checked={picked === r.exerciseId}
              disabled={!!r.locked}
              onClick={() => setPicked(r.exerciseId)}
              className={`flex min-h-14 w-full items-center gap-3 rounded-2xl border-2 px-4 py-2 text-left ${picked === r.exerciseId ? 'border-day bg-surface' : 'border-transparent bg-surface'} disabled:opacity-50`}
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold">{r.name}: {r.target}</span>
                {r.locked && <span className="block text-[13px] text-muted">{r.locked}</span>}
              </span>
              {r.locked ? <IconLock size={18} /> : picked === r.exerciseId ? <IconCheck size={20} /> : null}
            </button>
          </li>
        ))}
      </ul>
      <button onClick={() => picked && onSave(picked)} disabled={!picked} className="mt-4 h-14 w-full rounded-2xl bg-btn text-[17px] font-semibold text-on-btn disabled:opacity-40">
        {name ? `Save: ${name}` : 'Pick the hardest one you did'}
      </button>
    </div>
  );
}
