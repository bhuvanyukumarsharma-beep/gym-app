import type { CSSProperties, Ref } from 'react';
import { Link } from 'react-router-dom';
import { ExerciseThumb } from './ExerciseThumb';
import { IconCheck, IconChevron, IconGrip, IconInfo, IconMore, IconSwap, IconTrash } from './ui/Icons';
import type { EntryWithSets } from '@/data/repo';
import { formatSet } from '@/domain/format';
import { entryStatus, type EntryStatus } from '@/domain/session';
import type { Exercise } from '@/types';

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
}

/** One exercise in the open workout: picture, name, status, sets so far, and the card's actions. */
export function EntryCard({ sessionId, entry, exercise: ex, swappedFrom, liRef, dragDy, dropHere, handleProps, onSwap, onInfo, onMenu, onRemove }: Props) {
  const status = entryStatus(entry);
  const shown = entry.sets.slice(0, 4).map((s) => formatSet(s, ex));
  const dragging = dragDy !== undefined;
  const style: CSSProperties | undefined = dragging ? { transform: `translateY(${dragDy}px)`, zIndex: 25, position: 'relative' } : undefined;

  return (
    <li
      ref={liRef}
      data-day={ex.day}
      style={style}
      className={`overflow-hidden rounded-2xl border bg-surface ${dragging ? 'border-ink shadow-xl' : dropHere ? 'border-ink' : 'border-line'} ${dropHere ? 'ring-2 ring-ink/30' : ''}`}
    >
      <Link to={`/session/${sessionId}/log/${entry.id}`} className="flex items-center gap-3 p-3">
        <ExerciseThumb exercise={ex} width={72} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-snug">{ex.name}</p>
          {swappedFrom && <p className="text-[12px] font-semibold text-day">Swapped in for {swappedFrom.name}</p>}
          <p className={`mt-0.5 inline-flex items-center gap-1 text-[12px] font-semibold ${status === 'done' ? 'text-ok' : status === 'in_progress' ? 'text-ink' : 'text-muted'}`}>
            {status === 'done' && <IconCheck size={14} />}
            {STATUS_LABEL[status]}
          </p>
          <p className="truncate text-[13px] text-muted">
            {entry.sets.length === 0 ? 'No sets yet' : shown.join(' · ') + (entry.sets.length > 4 ? ` · +${entry.sets.length - 4}` : '')}
          </p>
        </div>
        <div className="text-center">
          <p className="num text-[28px] font-bold leading-none">{entry.sets.length}</p>
          <p className="text-[11px] text-muted">{entry.sets.length === 1 ? 'set' : 'sets'}</p>
        </div>
        <IconChevron size={18} className="text-muted" />
      </Link>
      <div className="flex border-t border-line text-[14px]">
        <button {...handleProps} aria-label={`Drag to reorder ${ex.name}`} className="grid h-12 w-12 shrink-0 cursor-grab touch-none place-items-center border-r border-line text-muted">
          <IconGrip size={22} />
        </button>
        <button onClick={onSwap} className="flex h-12 flex-1 items-center justify-center gap-2 font-semibold">
          <IconSwap size={18} /> Machine taken? Swap
        </button>
        <button onClick={onInfo} aria-label={`About ${ex.name}`} className="grid w-12 place-items-center border-l border-line text-muted"><IconInfo size={20} /></button>
        <button onClick={onMenu} aria-label={`More for ${ex.name}`} className="grid w-12 place-items-center border-l border-line text-muted"><IconMore size={20} /></button>
        <button onClick={onRemove} aria-label={`Remove ${ex.name}`} className="grid w-12 place-items-center border-l border-line text-muted"><IconTrash size={20} /></button>
      </div>
    </li>
  );
}
