import { useTarget } from '@/data/hooks';
import { isoDateLocal } from '@/domain/time';
import type { Exercise } from '@/types';

/** "Next time: 62.5 kg × 6–10 · 3 sets" under an exercise on the summary. Quiet while calibrating, and for workouts with nothing to plan from. */
export function NextTarget({ exercise }: { exercise: Exercise }) {
  const { result } = useTarget(exercise, { today: isoDateLocal(new Date()) });
  if (!result || result.status === 'none') return null;
  if (result.status === 'calibrating') return <p className="mt-2 text-[13px] text-muted" data-testid="next-target">Next time: {result.message}</p>;
  return (
    <p className="mt-2 text-[14px]" data-testid="next-target">
      <span className="text-muted">Next time: </span>
      <span className="num text-[16px] font-bold">{result.headline}</span>
    </p>
  );
}
