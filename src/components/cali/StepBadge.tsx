import { stepBadge } from '@/domain/cali/ladders';
import type { Ladder } from '@/types';

/** "Step 4 of 9", with a small green dot and "Ready to move up" when the step's standard is met (spec 7.3, 12.3). */
export function StepBadge({ ladder, idx, ready, className = '' }: { ladder: Pick<Ladder, 'steps' | 'name'>; idx: number; ready?: boolean; className?: string }) {
  return (
    <p className={`flex flex-wrap items-center gap-x-2 text-[12px] font-semibold ${className}`} data-testid="step-badge">
      <span className="text-muted">{stepBadge(idx, ladder)}</span>
      {ready && (
        <span className="inline-flex items-center gap-1 text-ok" data-testid="ready-to-move-up">
          <span aria-hidden className="size-2 rounded-full bg-ok" />
          Ready to move up
        </span>
      )}
    </p>
  );
}
