// The level test's warm-up (calisthenics spec 13.2 step 1): the warm-up card with its guided player, then Done or Skip warm-up.
import { useState } from 'react';
import { WarmupCard } from '@/components/cali/session/WarmupCard';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import type { Exercise, WarmupBlock } from '@/types';

interface Props {
  blocks: WarmupBlock[];
  exercises: ReadonlyMap<string, Exercise>;
  done: readonly string[];
  onTicks: (exerciseIds: string[]) => void;
  onDone: () => void;
}

export function TestWarmupCard({ blocks, exercises, done, onTicks, onDone }: Props) {
  const [asking, setAsking] = useState(false);
  return (
    <div className="px-4 pt-4" data-testid="test-warmup">
      <h2 className="font-display text-[26px] font-bold">Warm up first</h2>
      <p className="mb-4 mt-1 text-[15px] text-muted">About 6 minutes. Easy movements, no straining.</p>
      <WarmupCard testId="warmup-card" title="Warm-up" doneTitle="Warm-up done" playLabel="Start warm-up timer" groups={blocks} exercises={exercises} done={done} onTicks={onTicks} />
      <div className="mt-6 space-y-2">
        <button onClick={onDone} className="h-14 w-full rounded-2xl bg-day text-[17px] font-semibold text-on-day">Done</button>
        <button onClick={() => setAsking(true)} className="h-12 w-full rounded-2xl text-[15px] font-semibold text-muted">Skip warm-up</button>
      </div>
      <ConfirmDialog
        open={asking}
        title="Skip the warm-up?"
        confirmLabel="Skip warm-up"
        cancelLabel="Warm up"
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          onDone();
        }}
      >
        Sure? A warm-up makes your result more accurate and safer.
      </ConfirmDialog>
    </div>
  );
}
