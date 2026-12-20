// The end of the interval timer (calisthenics spec 9): sets you didn't answer, an AMRAP's rounds, or a Tabata's reps. Nothing is
// logged until you confirm it here.
import { useState } from 'react';
import { NumberStepper } from '@/components/ui/NumberStepper';
import type { TimedValue } from '@/data/caliRepo';
import { CALI_TABATA_WORK_S } from '@/domain/cali/constants';
import { amrapMaxExtra } from '@/domain/cali/schedule';
import { MAX_REPS } from '@/domain/constants';
import { pluralize } from '@/domain/format';
import type { AskedSet } from './FewerSheet';

const primary = 'h-16 w-full rounded-2xl bg-btn text-[19px] font-bold text-on-btn disabled:opacity-40';
const MAX_ROUNDS = 99;

/** Circuit and EMOM: the sets the timer passed while you were busy. */
export function OpenSetsList({ sets, logged, onDone, onFewer, onSkip, onClose }: {
  sets: (AskedSet & { place: string; label: string })[];
  logged: number;
  onDone: (set: AskedSet) => void;
  onFewer: (set: AskedSet) => void;
  onSkip: (set: AskedSet) => void;
  onClose: () => void;
}) {
  return (
    <div data-testid="timer-end">
      <p className="text-[17px]">{logged === 0 ? 'No sets logged yet.' : `${pluralize(logged, 'set')} logged.`}</p>
      {sets.length > 0 && (
        <section className="mt-5">
          <h2 className="font-display text-[22px] font-bold">Did you do these?</h2>
          <p className="text-[14px] text-muted">The timer moved on before you answered.</p>
          {sets.length > 1 && (
            <div className="mt-3 grid grid-cols-2 gap-2 text-[15px] font-semibold">
              <button onClick={() => sets.forEach(onDone)} className="h-12 rounded-xl border-2 border-ink">I did them all</button>
              <button onClick={() => sets.forEach(onSkip)} className="h-12 rounded-xl border border-line">None of them</button>
            </div>
          )}
          <ul className="mt-3 space-y-2">
            {sets.map((s) => (
              <li key={s.index} className="rounded-2xl bg-surface p-3" data-testid="open-set">
                <p className="text-[13px] text-muted">{s.place}</p>
                <p className="font-semibold">{s.label}</p>
                <div className="mt-2 grid grid-cols-3 gap-2 text-[15px] font-semibold">
                  <button onClick={() => onDone(s)} className="h-12 rounded-xl bg-btn text-on-btn">Done</button>
                  <button onClick={() => onFewer(s)} className="h-12 rounded-xl border border-line">Fewer…</button>
                  <button onClick={() => onSkip(s)} className="h-12 rounded-xl border border-line">Not done</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <button onClick={onClose} disabled={sets.length > 0} className={`mt-6 ${primary}`}>Back to workout</button>
    </div>
  );
}

/** AMRAP: full rounds, and the extra reps of the round you were in (CA-24). */
export function AmrapResult({ slots, counted, onSave, onSkip }: { slots: { name: string; target: number; unit: 'reps' | 's' }[]; counted: number; onSave: (rounds: number, extra: number) => void; onSkip: () => void }) {
  const [rounds, setRounds] = useState(counted);
  const [extra, setExtra] = useState(0);
  const max = amrapMaxExtra(slots);
  return (
    <div className="space-y-5" data-testid="amrap-result">
      <p className="text-[15px] text-muted">One round: {slots.map((s) => `${s.target}${s.unit === 's' ? ' s' : ''} ${s.name}`).join(', ')}.</p>
      <NumberStepper label="How many full rounds?" value={rounds} step={1} integer max={MAX_ROUNDS} onChange={setRounds} />
      <NumberStepper label="Extra reps in the next round?" hint={`Up to ${max}`} value={extra} step={1} integer max={max} onChange={setExtra} />
      <div className="space-y-2">
        <button onClick={() => onSave(rounds, extra)} disabled={rounds + extra === 0} className={primary}>Save</button>
        <button onClick={onSkip} className="h-12 w-full rounded-2xl text-[15px] font-semibold text-muted">Back without saving</button>
      </div>
    </div>
  );
}

export interface TabataRow {
  entryId: string;
  name: string;
  /** Intervals you got through. */
  done: number;
  unit: 'reps' | 's';
}
/** Tabata: reps per interval if you counted them; an empty box is saved as 20 s of work. */
export function TabataResult({ rows, onSave, onSkip }: { rows: TabataRow[]; onSave: (sets: { entryId: string; values: TimedValue[] }[]) => void; onSkip: () => void }) {
  const [typed, setTyped] = useState<Record<string, string>>({});
  const total = rows.reduce((n, r) => n + r.done, 0);
  const key = (r: TabataRow, i: number) => `${r.entryId}:${i}`;
  const save = () => onSave(rows.map((r) => ({
    entryId: r.entryId,
    values: Array.from({ length: r.done }, (_, i): TimedValue => {
      const n = Math.min(MAX_REPS, Number(typed[key(r, i)]) || 0);
      return n > 0 ? { amount: n, unit: r.unit } : { amount: CALI_TABATA_WORK_S, unit: 's' };
    }),
  })));
  if (total === 0) return <div data-testid="tabata-result"><p className="text-[17px]">You ended before the first interval was over, so there is nothing to save.</p><button onClick={onSkip} className={`mt-6 ${primary}`}>Back to workout</button></div>;
  return (
    <div data-testid="tabata-result">
      <p className="text-[15px] text-muted">Counted your reps? Type them in. An empty box is saved as {CALI_TABATA_WORK_S} s of work.</p>
      {rows.filter((r) => r.done > 0).map((r) => (
        <section key={r.entryId} className="mt-5">
          <h2 className="font-semibold">{r.name} · {pluralize(r.done, 'interval')}</h2>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {Array.from({ length: r.done }, (_, i) => (
              <input
                key={i} inputMode="numeric" aria-label={`${r.name}, interval ${i + 1}, ${r.unit === 's' ? 'seconds' : 'reps'}`} placeholder={`${CALI_TABATA_WORK_S} s`}
                value={typed[key(r, i)] ?? ''} onChange={(e) => setTyped((t) => ({ ...t, [key(r, i)]: e.target.value.replace(/\D/g, '').slice(0, 3) }))}
                className="num h-14 w-full rounded-xl border border-line bg-surface text-center text-[24px] font-bold outline-none placeholder:text-[17px] placeholder:text-muted focus:border-ink"
              />
            ))}
          </div>
        </section>
      ))}
      <div className="mt-6 space-y-2">
        <button onClick={save} className={primary}>Save {pluralize(total, 'set')}</button>
        <button onClick={onSkip} className="h-12 w-full rounded-2xl text-[15px] font-semibold text-muted">Back without saving</button>
      </div>
    </div>
  );
}
