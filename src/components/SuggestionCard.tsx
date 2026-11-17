import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Sheet } from './ui/Sheet';
import { repo } from '@/data/repo';
import { formatDateShort } from '@/domain/format';
import type { Suggestion } from '@/types';

const linkOf = (s: Suggestion): string | null =>
  !s.link ? null : s.link.type === 'exercise' ? `/progress/exercise/${s.link.id}` : s.link.type === 'muscle' ? `/muscle/${s.link.id}` : `/session/${s.link.id}/summary`;

const KIND: Record<number, string> = { 1: 'Safety', 2: 'Next target', 3: 'Plateau', 4: 'Weekly', 5: 'Info' };

/**
 * One suggestion: its message, a Why? sheet with the numbers behind it, an ✕ that hides it for 14 days
 * (it comes back if the numbers get worse), and a button when it has an action (starting a deload week).
 */
export function SuggestionCard({ suggestion: s, compact = false }: { suggestion: Suggestion; compact?: boolean }) {
  const [why, setWhy] = useState(false);
  const to = linkOf(s);
  const safety = s.priority === 1;
  return (
    <>
      <article
        data-testid="suggestion"
        data-rule={s.ruleId}
        className={`rounded-2xl bg-surface ${compact ? 'p-3' : 'p-3.5'} ${safety ? 'border-2 border-danger' : 'border border-line'}`}
      >
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p className={`text-[12px] font-bold uppercase tracking-wide ${safety ? 'text-danger' : 'text-muted'}`}>{KIND[s.priority] ?? 'Suggestion'}</p>
            <p className="mt-0.5 text-[15px] leading-snug">{s.message}</p>
          </div>
          <button onClick={() => void repo.dismissSuggestion(s.id)} aria-label="Hide this suggestion" className="grid size-12 shrink-0 place-items-center rounded-full text-[20px] text-muted">
            <span aria-hidden>✕</span>
          </button>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {s.action === 'deload' && (
            <button onClick={() => void repo.acceptDeload()} className="h-12 rounded-xl bg-btn px-4 text-[15px] font-bold text-on-btn">Start a deload week</button>
          )}
          <button onClick={() => setWhy(true)} className="h-12 rounded-xl border border-line px-4 text-[15px] font-semibold">Why?</button>
          {to && <Link to={to} className="grid h-12 place-items-center rounded-xl border border-line px-4 text-[15px] font-semibold">Open</Link>}
        </div>
      </article>
      <Sheet open={why} onClose={() => setWhy(false)} title="Why this?" subtitle={KIND[s.priority]}>
        <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-raised">
          {s.why.map((w) => (
            <li key={w.label} className="flex items-baseline justify-between gap-3 px-3 py-2.5 text-[15px]">
              <span className="text-muted">{w.label}</span>
              <span className="text-right font-semibold">
                {w.value}
                {w.date && <span className="block text-[12px] font-normal text-muted">{formatDateShort(w.date)}</span>}
              </span>
            </li>
          ))}
        </ul>
        {s.explain && <p className="mt-3 text-[14px] text-muted">{s.explain}</p>}
        <p className="mt-2 text-[13px] text-muted">Hiding it keeps it away for 14 days unless the numbers get worse.</p>
      </Sheet>
    </>
  );
}
