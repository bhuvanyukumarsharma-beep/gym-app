import { useState } from 'react';
import { Link } from 'react-router-dom';
import { NumberStepper } from '@/components/ui/NumberStepper';
import { Sheet } from '@/components/ui/Sheet';
import { useLongPress } from '@/components/useLongPress';
import { useGtgState } from '@/data/caliHooks';
import type { GtgState } from '@/data/caliRepo';
import { repo } from '@/data/repo';
import { gtgCardText } from '@/domain/cali/gtg';
import { MAX_REPS, MAX_SECONDS } from '@/domain/constants';
import { HelpTip } from './HelpTip';

/**
 * Greasing the groove on calisthenics Home (spec 15.2): one tap logs today's set size. Hold the button, or tap Change, for one set
 * with other reps or form that broke down. The last set can be undone.
 */
export function GtgCard({ today }: { today: string }) {
  const gtg = useGtgState(today);
  const [last, setLast] = useState<string[]>([]);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const press = useLongPress(() => setEditing(true));
  if (!gtg) return null;
  const { setup, exercise: ex, done, warnings } = gtg;

  const log = async (o: { amount?: number; formBroke?: boolean }) => {
    if (busy) return;
    setBusy(true);
    try {
      setLast((await repo.cali.logGtgSet(o)) ?? []);
      setEditing(false);
      navigator.vibrate?.(12);
    } finally {
      setBusy(false);
    }
  };
  const undo = async () => {
    const ids = last;
    setLast([]);
    for (const id of ids) await repo.deleteSet(id);
  };
  const full = done >= setup.dailySets;
  return (
    <section data-day="skill" data-testid="gtg-card" aria-label="Greasing the groove" className="mt-5 rounded-2xl bg-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-[17px] font-semibold leading-snug" data-testid="gtg-text" aria-live="polite">{gtgCardText(setup, ex, done)}</p>
        <div className="-mr-2 -mt-3 flex shrink-0 items-center">
          <span className="mt-3"><HelpTip term="GTG" /></span>
          <Link to="/cali/gtg" className="inline-flex min-h-12 items-center px-2 text-[14px] font-semibold underline underline-offset-2">Set up</Link>
        </div>
      </div>
      <div aria-hidden className="mt-2 flex gap-1.5">
        {Array.from({ length: setup.dailySets }, (_, i) => <span key={i} className={`h-2.5 flex-1 rounded-full ${i < done ? 'bg-day' : 'bg-raised ring-1 ring-line'}`} />)}
      </div>
      {full && <p className="mt-2 text-[15px] font-semibold text-ok">That is your day done.</p>}
      {warnings.map((w) => <p key={w} role="note" className="mt-2 rounded-xl bg-raised px-3 py-2 text-[14px]">{w}</p>)}
      <div className="mt-3 flex gap-2">
        <button {...press.handlers} onClick={() => { if (!press.consumeLong()) void log({}); }} disabled={busy} className="h-14 flex-1 select-none rounded-2xl bg-btn text-[18px] font-bold text-on-btn disabled:opacity-40">{full ? 'Log one more' : 'Log a set'}</button>
        <button onClick={() => setEditing(true)} className="h-14 rounded-2xl border border-line px-4 text-[15px] font-semibold">Change…</button>
      </div>
      {last.length > 0 && done > 0 && <button onClick={() => void undo()} className="-mb-2 mt-1 h-12 w-full text-[15px] font-semibold underline underline-offset-2">Undo the last set</button>}
      <Sheet open={editing} onClose={() => setEditing(false)} title="This set" subtitle={ex.name} day="skill">
        <SetForm key={String(editing)} gtg={gtg} busy={busy} onLog={(o) => void log(o)} />
      </Sheet>
    </section>
  );
}

function SetForm({ gtg, busy, onLog }: { gtg: GtgState; busy: boolean; onLog: (o: { amount: number; formBroke: boolean }) => void }) {
  const hold = gtg.exercise.measure === 'time_s';
  const [amount, setAmount] = useState(gtg.setup.setSize);
  const [formBroke, setFormBroke] = useState(false);
  return (
    <div className="space-y-4">
      <NumberStepper label={`${hold ? 'Seconds' : 'Reps'}${gtg.exercise.unilateral ? ' each side' : ''}`} value={amount} step={1} integer max={hold ? MAX_SECONDS : MAX_REPS} onChange={setAmount} />
      <label className="flex min-h-12 items-center gap-3 text-[15px]">
        <input type="checkbox" checked={formBroke} onChange={(e) => setFormBroke(e.target.checked)} className="size-5 accent-[var(--ink)]" />
        Form broke down
      </label>
      <button onClick={() => onLog({ amount, formBroke })} disabled={busy || amount < 1} className="h-14 w-full rounded-2xl bg-btn text-[17px] font-bold text-on-btn disabled:opacity-40">Log {amount}{hold ? ' s' : amount === 1 ? ' rep' : ' reps'}</button>
      <p className="text-[13px] text-muted">Only this set changes. Your usual size stays {gtg.setup.setSize}.</p>
    </div>
  );
}
