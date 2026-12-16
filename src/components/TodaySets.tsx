import { RirChips } from './RirChips';
import { SET_TYPE_LABEL } from './SetTypeChip';
import { IconCheck, IconNote } from './ui/Icons';
import { useLongPress } from './useLongPress';
import { formatSet } from '@/domain/format';
import type { Exercise, SetRow } from '@/types';

interface Props {
  sets: SetRow[];
  exercise: Exercise;
  /** Show the RIR chips under the newest set (RIR is on in Settings and the workout is open). */
  showRir: boolean;
  /** Tap opens the edit sheet; hold opens it on the note. */
  onEdit: (set: SetRow, focusNote: boolean) => void;
  onRir: (setIds: string[], rir: number) => void;
  /** Calisthenics: how a set reads ("8", "20 s", "+5 kg × 8") and small tags ("Red band", "form broke"). */
  format?: (s: SetRow) => string;
  tags?: (s: SetRow) => string[];
}

/** The sets logged so far in this exercise. A left/right pair shares one number. */
export function TodaySets({ sets, exercise, showRir, onEdit, onRir, format, tags }: Props) {
  let number = 0;
  const numbered = sets.map((s) => {
    if (s.side !== 'r') number++;
    return { s, number };
  });
  const last = sets[sets.length - 1];
  // The newest "set" is the last row, plus its left partner when it is a right row.
  const newestIds = last ? (last.side === 'r' && sets.length > 1 ? [sets[sets.length - 2].id, last.id] : [last.id]) : [];

  return (
    <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">
      {numbered.map(({ s, number: n }) => (
        <li key={s.id}>
          <Row set={s} n={n} exercise={exercise} onEdit={onEdit} format={format} tags={tags} />
          {showRir && s.id === last.id && <RirChips value={s.rir} onPick={(rir) => onRir(newestIds, rir)} />}
        </li>
      ))}
    </ul>
  );
}

function Row({ set: s, n, exercise, onEdit, format, tags }: { set: SetRow; n: number; exercise: Exercise; onEdit: Props['onEdit']; format?: Props['format']; tags?: Props['tags'] }) {
  const long = useLongPress(() => onEdit(s, true));
  return (
    <button
      {...long.handlers}
      onClick={() => !long.consumeLong() && onEdit(s, false)}
      className="flex h-14 w-full select-none items-center gap-3 px-4 text-left"
      aria-label={`Edit set ${n}${s.side ? (s.side === 'l' ? ' left' : ' right') : ''}`}
    >
      <span className="num w-6 text-[22px] font-bold text-muted">{s.side === 'r' ? '' : n}</span>
      {s.side && <span className="grid size-6 place-items-center rounded-md bg-raised text-[12px] font-bold">{s.side === 'l' ? 'L' : 'R'}</span>}
      <span className="num flex-1 text-[28px] font-bold leading-none">{format ? format(s) : formatSet(s, exercise)}</span>
      {tags?.(s).map((t) => <span key={t} className="rounded-full border border-line px-2 py-0.5 text-[12px] text-muted">{t}</span>)}
      {s.note && (
        <>
          <IconNote size={16} className="text-muted" />
          <span className="sr-only">Has a note</span>
        </>
      )}
      {s.type !== 'working' && <span className="rounded-full border border-line px-2 py-0.5 text-[12px] text-muted">{SET_TYPE_LABEL[s.type].toLowerCase()}</span>}
      <span className="grid size-7 place-items-center rounded-full bg-ok text-on-ok"><IconCheck size={16} /></span>
    </button>
  );
}
