import { Link } from 'react-router-dom';
import { IconChevron } from '@/components/ui/Icons';
import { dayScope } from '@/domain/cali/focus';

/** "Take the level test" on calisthenics Home, until you have taken one (spec 4.5). A retest is suggestion C7. */
export function TestCard() {
  return (
    <Link to="/cali/test" data-testid="test-card" data-day={dayScope('cali', 'test')} className="mt-5 flex items-center gap-3 rounded-2xl border-2 border-day bg-surface p-4">
      <span className="min-w-0 flex-1">
        <span className="block font-display text-[22px] font-bold leading-tight">Take the level test</span>
        <span className="mt-1 block text-[15px] text-muted">Find the right starting steps in about 15 minutes.</span>
      </span>
      <IconChevron size={18} className="shrink-0 text-muted" />
    </Link>
  );
}
