import type { CSSProperties, Ref } from 'react';
import { Link } from 'react-router-dom';
import { ExerciseThumb } from './ExerciseThumb';
import { IconCheck, IconChevron, IconGrip, IconInfo, IconMore, IconSwap, IconTrash } from './ui/Icons';
import type { EntryWithSets } from '@/data/repo';
import { formatSet } from '@/domain/format';
import { entryStatus, type EntryStatus } from '@/domain/session';
import { StepBadge } from './cali/StepBadge';
import type { Exercise, Ladder } from '@/types';

const STATUS_LABEL: Record<EntryStatus, string> = { not_started: 'Not started', in_progress: 'In progress', done: 'Done' };

interface Props {
  sessionId: string;
  entry: EntryWithSets;
  exercise: Exercise;
  swappedFrom?: Exercise;
  liRef: Ref<HTMLLIElement>;
  /** Being dragged right now, and how far. */
  dragDy?: number;
  /** A dragged card would drop here. */
  dropHere?: boolean;
  handleProps: Record<string, unknown>;
  onSwap: () => void;
  onInfo: () => void;
  onMenu: () => void;
  onRemove: () => void;
  /** Calisthenics workout (spec 7.3): sets as "10 · 9 · 9", "Swap" without the machine, and Too easy / Too hard. */
  cali?: {
    setsText: string;
    onEasier: () => void;
    onHarder: () => void;
    /** "Step 4 of 9", and "Ready to move up" (C2). */
    step?: { ladder: Pick<Ladder, 'steps' | 'name'>; idx: number; ready: boolean };
    /** "Target 3 × 8–12 · aim 10, 9, 9". */
    target?: string;
    /** On the main card of a transition: "Finish with: push-ups × 15". On the linked card: what it finishes. */
    transition?: string;
    /** "New step" or "Easier step" in a plan workout (spec 14.7). */
    tag?: string;
    /** Part of a pair (spec 7.3): its label, where it sits in the block, and on the first card the "Alternate" line. */
    pair?: { label: string | null; at: 'first' | 'middle' | 'last'; line?: string };
  };
}

/** One exercise in the open workout: picture, name, status, sets so far, and the card's actions. */
export function EntryCard({ sessionId, entry, exercise: ex, swappedFrom, liRef, dragDy, dropHere, handleProps, onSwap, onInfo, onMenu, onRemove, cali }: Props) {
  const status = entryStatus(entry);
  const shown = entry.sets.slice(0, 4).map((s) => formatSet(s, ex));
  const dragging = dragDy !== undefined;
  const pair = cali?.pair;
  const joined = !pair || dragging ? 'rounded-2xl' : pair.at === 'first' ? 'mb-0! rounded-t-2xl' : pair.at === 'last' ? 'rounded-b-2xl border-t-0' : 'mb-0! border-t-0';
  const style: CSSProperties | undefined = dragging ? { transform: `translateY(${dragDy}px)`, zIndex: 25, position: 'relative' } : undefined;

  return (
    <li
      ref={liRef}
      data-day={ex.day}
      style={style}
      data-pair={pair?.at}
      className={`overflow-hidden ${joined} border bg-surface ${dragging ? 'border-ink shadow-xl' : dropHere ? 'border-ink' : 'border-line'} ${dropHere ? 'ring-2 ring-ink/30' : ''}`}
    >
      {pair?.line && <p className="border-b border-line bg-raised px-3 py-2 text-[13px] font-semibold" data-testid="pair-line">{pair.line}</p>}
      <Link to={`/session/${sessionId}/log/${entry.id}`} className="flex items-center gap-3 p-3">
        <ExerciseThumb exercise={ex} width={72} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-snug">{pair?.label && <span className="num mr-1.5 text-[17px] font-bold text-day" data-testid="pair-label">{pair.label}</span>}{ex.name}</p>
          {cali?.tag && <p className="text-[12px] font-semibold text-day" data-testid="step-change">{cali.tag}</p>}
          {swappedFrom && <p className="text-[12px] font-semibold text-day">Swapped in for {swappedFrom.name}</p>}
          {cali?.step && <StepBadge ladder={cali.step.ladder} idx={cali.step.idx} ready={cali.step.ready} />}
          {cali?.target && <p className="num text-[13px] font-semibold" data-testid="card-target">{cali.target}</p>}
          {cali?.transition && <p className="text-[13px] font-semibold text-day" data-testid="card-transition">{cali.transition}</p>}
          <p className={`mt-0.5 inline-flex items-center gap-1 text-[12px] font-semibold ${status === 'done' ? 'text-ok' : status === 'in_progress' ? 'text-ink' : 'text-muted'}`}>
            {status === 'done' && <IconCheck size={14} />}
            {STATUS_LABEL[status]}
          </p>
          <p className="truncate text-[13px] text-muted">
            {entry.sets.length === 0 ? 'No sets yet' : cali ? cali.setsText : shown.join(' · ') + (entry.sets.length > 4 ? ` · +${entry.sets.length - 4}` : '')}
          </p>
        </div>
        <div className="text-center">
          <p className="num text-[28px] font-bold leading-none">{entry.sets.length}</p>
          <p className="text-[11px] text-muted">{entry.sets.length === 1 ? 'set' : 'sets'}</p>
        </div>
        <IconChevron size={18} className="text-muted" />
      </Link>
      {cali && (
        <div className="grid grid-cols-2 border-t border-line text-[14px] font-semibold">
          <button onClick={cali.onHarder} className="h-11 border-r border-line">Too easy</button>
          <button onClick={cali.onEasier} className="h-11">Too hard</button>
        </div>
      )}
      <div className="flex border-t border-line text-[14px]">
        <button {...handleProps} aria-label={`Drag to reorder ${ex.name}`} className="grid h-12 w-12 shrink-0 cursor-grab touch-none place-items-center border-r border-line text-muted">
          <IconGrip size={22} />
        </button>
        <button onClick={onSwap} className="flex h-12 flex-1 items-center justify-center gap-2 font-semibold">
          <IconSwap size={18} /> {cali ? 'Swap' : 'Machine taken? Swap'}
        </button>
        <button onClick={onInfo} aria-label={`About ${ex.name}`} className="grid w-12 place-items-center border-l border-line text-muted"><IconInfo size={20} /></button>
        <button onClick={onMenu} aria-label={`More for ${ex.name}`} className="grid w-12 place-items-center border-l border-line text-muted"><IconMore size={20} /></button>
        <button onClick={onRemove} aria-label={`Remove ${ex.name}`} className="grid w-12 place-items-center border-l border-line text-muted"><IconTrash size={20} /></button>
      </div>
    </li>
  );
}
