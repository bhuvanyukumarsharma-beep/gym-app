import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { IconChevron } from '@/components/ui/Icons';
import { useProgressInputs } from '@/data/hooks';
import { pluralize } from '@/domain/format';
import { monthLabel, monthOf, recapMonths } from '@/domain/recap';
import { isoDateLocal } from '@/domain/time';

/** Progress → Recaps: every month you have trained in, newest first. */
export function RecapsTab() {
  const data = useProgressInputs();
  const today = isoDateLocal(new Date());
  const months = useMemo(() => (data ? recapMonths(data.sessions, today) : null), [data, today]);
  if (!months) return <p className="px-6 py-16 text-center text-muted">Loading…</p>;
  if (months.length === 0) return <p className="px-6 py-16 text-center text-[15px] text-muted">Your first monthly recap appears after your first finished workout.</p>;
  return (
    <ul className="space-y-2 px-4 pb-8 pt-3" data-testid="recap-list">
      {months.map((m) => (
        <li key={m.month}>
          <Link to={`/recap/${m.month}`} className="flex min-h-16 items-center gap-3 rounded-2xl bg-surface px-4 py-2">
            <span className="min-w-0 flex-1">
              <span className="block font-display text-[24px] font-bold leading-tight">{monthLabel(m.month)}</span>
              <span className="text-[13px] text-muted">{pluralize(m.workouts, 'workout')}{m.month === monthOf(today) ? ' · so far' : ''}</span>
            </span>
            <IconChevron size={18} className="text-muted" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
