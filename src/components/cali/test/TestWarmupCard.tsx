// The level test's warm-up (calisthenics spec 13.2 step 1): a simple list of the warm-up blocks, Done or Skip warm-up.
// C5 builds the full warm-up card; until then this list is it.
import { useState } from 'react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import type { Exercise, WarmupBlock } from '@/types';

export function TestWarmupCard({ blocks, exercises, onDone }: { blocks: WarmupBlock[]; exercises: ReadonlyMap<string, Exercise>; onDone: () => void }) {
  const [asking, setAsking] = useState(false);
  return (
    <div className="px-4 pt-4" data-testid="test-warmup">
      <h2 className="font-display text-[26px] font-bold">Warm up first</h2>
      <p className="mt-1 text-[15px] text-muted">About 6 minutes. Easy movements, no straining.</p>
      <div className="mt-4 space-y-3">
        {blocks.map((b) => (
          <section key={b.id} className="rounded-2xl bg-surface p-4">
            <h3 className="text-[15px] font-semibold">{b.name}</h3>
            <ul className="mt-2 space-y-1.5 text-[15px]">
              {b.items.map((i) => (
                <li key={i.exerciseId} className="flex justify-between gap-3">
                  <span>{exercises.get(i.exerciseId)?.name ?? i.exerciseId}</span>
                  <span className="shrink-0 text-muted">{i.amount}{i.unit === 's' ? ' s' : ''}{i.perSide ? ' each side' : ''}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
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
