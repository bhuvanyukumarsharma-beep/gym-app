import { useState } from 'react';
import { Sheet } from './ui/Sheet';
import { formatDateShort } from '@/domain/format';
import { reasonLabel } from '@/domain/rules/messages';
import type { TargetResult } from '@/domain/rules/types';

/**
 * "Target: 62.5 kg × 6–10 · 3 sets", what happened last time, and a Why? sheet listing what the rule looked at (spec 2.2 item 3).
 * With fewer than 2 sessions it says the app is still calibrating.
 */
export function TargetCard({ result, exerciseName }: { result: TargetResult | null; exerciseName: string }) {
  const [why, setWhy] = useState(false);
  if (!result || result.status === 'none') return null;

  if (result.status === 'calibrating') {
    return (
      <div className="rounded-2xl border border-dashed border-line p-3" data-testid="target-card">
        <p className="text-[13px] font-semibold text-muted">Target</p>
        <p className="mt-0.5 text-[14px]">{result.message}</p>
      </div>
    );
  }

  return (
    <>
      <div className="rounded-2xl border-2 border-day bg-surface p-3" data-testid="target-card">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-muted">Target · {reasonLabel(result.ruleId)}</p>
            <p className="num text-[26px] font-bold leading-tight" data-testid="target-headline">{result.headline}</p>
          </div>
          <button onClick={() => setWhy(true)} className="h-12 shrink-0 rounded-xl border border-line px-4 text-[15px] font-semibold">Why?</button>
        </div>
        <p className="mt-1 text-[14px]">{result.message}</p>
      </div>
      <Sheet open={why} onClose={() => setWhy(false)} title="Why this target?" subtitle={exerciseName}>
        <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-raised">
          {result.why.map((w) => (
            <li key={w.label} className="flex items-baseline justify-between gap-3 px-3 py-2.5 text-[15px]">
              <span className="text-muted">{w.label}</span>
              <span className="text-right font-semibold">
                {w.value}
                {w.date && <span className="block text-[12px] font-normal text-muted">{formatDateShort(w.date)}</span>}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[14px] text-muted">{result.explain}</p>
        <p className="mt-2 text-[13px] text-muted">It is only a suggestion. Log what you actually do and the next target follows that.</p>
      </Sheet>
    </>
  );
}
