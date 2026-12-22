import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MovementPictogram } from '@/components/movement/pictograms';
import { PhaseClock } from '@/components/cali/timer/PhaseClock';
import { useIntervalRun } from '@/components/cali/timer/useIntervalRun';
import { IconClose } from '@/components/ui/Icons';
import { TIMER_READY } from '@/domain/cali/intervalTimer';
import { itemsPassed, warmupAmount, warmupPhases } from '@/domain/cali/warmup';
import type { Exercise, WarmupItem } from '@/types';

interface Props {
  title: string;
  /** The items to play: the ones you have not ticked yet. */
  items: WarmupItem[];
  exercises: ReadonlyMap<string, Exercise>;
  /** An item is behind you: it gets its tick. */
  onPassed: (exerciseIds: string[]) => void;
  onClose: () => void;
}

/** The guided warm-up (calisthenics spec 7.2): one item per screen. Reps wait for Next; holds count down by themselves. */
export function WarmupPlayer({ title, items, exercises, onPassed, onClose }: Props) {
  const [phases] = useState(() => warmupPhases(items, (id) => exercises.get(id)?.name ?? id));
  const { state, view, send } = useIntervalRun(phases, TIMER_READY);
  const panel = useRef<HTMLDivElement>(null);

  // It opens from a tap, so it starts at once.
  useEffect(() => {
    send({ type: 'start' });
    panel.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [send]);

  const latest = useRef({ onPassed, onClose });
  latest.current = { onPassed, onClose };
  const ended = state.status === 'ended';
  useEffect(() => {
    const passed = itemsPassed(phases, state.index);
    if (passed.length > 0) latest.current.onPassed(passed);
    if (ended) latest.current.onClose();
  }, [phases, state.index, ended]);

  const at = (view.phase?.round ?? 1) - 1;
  const item = items[at];
  const ex = item && exercises.get(item.exerciseId);
  const after = items[at + 1];
  const paused = state.status === 'paused';
  const timed = view.phase?.seconds != null;
  if (!item) return null;
  /** On to the next item, past its count-in and other side. */
  const next = () => {
    const to = phases.findIndex((p) => (p.round ?? 0) > at + 1);
    const steps = (to < 0 ? phases.length : to) - state.index;
    for (let i = 0; i < steps; i++) send({ type: 'next' });
  };

  return createPortal(
    <div
      ref={panel} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} data-testid="warmup-player" data-day="full"
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
      className="fixed inset-0 z-50 mx-auto flex w-full max-w-[480px] flex-col overflow-y-auto bg-bg outline-none"
    >
      <header className="safe-top flex min-h-[60px] items-center gap-2 px-3">
        <p className="min-w-0 flex-1 pl-2 text-[15px] font-semibold">{title} · {at + 1} of {items.length}</p>
        <button onClick={onClose} aria-label="Close" className="grid size-12 place-items-center rounded-full"><IconClose /></button>
      </header>
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-4 text-center" aria-live="polite">
        {ex && <MovementPictogram pattern={ex.pattern} iconKey={ex.iconKey} exerciseId={ex.id} primary={ex.primary} day={ex.day} className="w-48 rounded-2xl bg-raised p-1" />}
        <h2 className="font-display text-[34px] font-bold leading-tight" data-testid="warmup-item">{ex?.name ?? item.exerciseId}</h2>
        {timed ? (
          <>
            <p className="text-[17px] font-semibold">{paused ? 'Paused' : view.phase?.label === ex?.name ? 'Hold' : view.phase?.label.replace(`${ex?.name}, `, 'Hold, ')}</p>
            <PhaseClock view={view} />
          </>
        ) : (
          <p className="num text-[88px] font-bold leading-none">{warmupAmount({ ...item, perSide: false })}{item.perSide && <span className="block font-sans text-[17px] font-semibold">each side</span>}</p>
        )}
        {ex?.cue && <p className="max-w-[320px] text-[15px] text-muted">{ex.cue}</p>}
      </div>
      <div className="safe-bottom"><div className="space-y-2 p-4">
        {after && <p className="text-center text-[15px] text-muted">Next: {exercises.get(after.exerciseId)?.name ?? after.exerciseId} {warmupAmount(after)}</p>}
        <div className="flex gap-2">
          {timed && <button onClick={() => send({ type: paused ? 'resume' : 'pause' })} className="h-16 flex-1 rounded-2xl border-2 border-ink text-[17px] font-bold">{paused ? 'Resume' : 'Pause'}</button>}
          <button onClick={() => { if (paused) send({ type: 'resume' }); next(); }} className="h-16 flex-1 rounded-2xl bg-day text-[19px] font-bold text-on-day">{after ? 'Next' : 'Finish'}</button>
        </div>
      </div></div>
    </div>,
    document.body,
  );
}
