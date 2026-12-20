import { useState } from 'react';
import type { EntryRx } from '@/data/caliRepo';
import { repo, type EntryWithSets } from '@/data/repo';
import { exercisePhrase } from '@/domain/cali/format';
import { isTimed } from '@/domain/cali/schedule';
import type { RampSet } from '@/domain/cali/warmup';
import type { Exercise, Session } from '@/types';

/** Where an easy first set fits (logic 10.8): before your first set, not against the clock, and not on a skill you hold each week. */
export const rampFits = (session: Session, entry: EntryWithSets, rxData: EntryRx | null | undefined): boolean =>
  session.status === 'active' && entry.sets.length === 0 && !isTimed(session.format) && !entry.slot?.hold && !entry.transitionOf && rxData?.prescription != null;

/** "Easy first set (optional): 4 incline push-ups", logged as a warm-up set of this exercise. */
export function RampSetButton({ entryId, ramp, exercise, own }: { entryId: string; ramp: RampSet; exercise: Exercise; own: boolean }) {
  const [busy, setBusy] = useState(false);
  const amount = `${ramp.amount}${ramp.unit === 's' ? ' s' : ''}`;
  const what = exercisePhrase(exercise);
  const log = async () => {
    setBusy(true);
    const base = { type: 'warmup' as const, typeSource: 'manual' as const, weightKg: null, ...(own ? {} : { note: `Easy first set: ${what}` }) };
    const field = ramp.unit === 's' ? ('seconds' as const) : ('reps' as const);
    if (ramp.perSide) await repo.logSides(entryId, base, ramp.amount, ramp.amount, new Date(), field);
    else await repo.logSet(entryId, { ...base, reps: ramp.unit === 's' ? null : ramp.amount, ...(ramp.unit === 's' ? { seconds: ramp.amount } : {}) });
  };
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-surface p-3" data-testid="ramp-set">
      <p className="min-w-0 flex-1 text-[15px]"><span className="block text-[13px] text-muted">Easy first set, optional</span><span className="font-semibold">{amount} {what}{ramp.perSide ? ' each side' : ''}</span></p>
      <button onClick={() => void log()} disabled={busy} className="h-12 shrink-0 rounded-xl border border-line px-4 text-[15px] font-semibold disabled:opacity-40">Log it</button>
    </div>
  );
}
