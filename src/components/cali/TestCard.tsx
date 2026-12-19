import { Link } from 'react-router-dom';
import { IconChevron } from '@/components/ui/Icons';
import { dayScope } from '@/domain/cali/focus';
import { formatDateShort } from '@/domain/format';
import type { IsoDate } from '@/types';

/** The level test card on calisthenics Home: "Take the level test" (spec 4.5) or the retest reminder (spec 4.1, until rule C7). */
export function TestCard({ card }: { card: { kind: 'first' | 'retest'; lastTestDate: IsoDate | null } }) {
  const first = card.kind === 'first';
  return (
    <Link to="/cali/test" data-testid="test-card" data-kind={card.kind} data-day={dayScope('cali', 'test')} className="mt-5 flex items-center gap-3 rounded-2xl border-2 border-day bg-surface p-4">
      <span className="min-w-0 flex-1">
        <span className="block font-display text-[22px] font-bold leading-tight">{first ? 'Take the level test' : 'Time to retest'}</span>
        <span className="mt-1 block text-[15px] text-muted">
          {first
            ? 'Find the right starting steps in about 15 minutes.'
            : `It takes about 20 minutes and updates your steps.${card.lastTestDate ? ` Last test: ${formatDateShort(card.lastTestDate)}.` : ''}`}
        </span>
      </span>
      <IconChevron size={18} className="shrink-0 text-muted" />
    </Link>
  );
}
