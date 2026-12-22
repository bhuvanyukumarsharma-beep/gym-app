import { ExerciseThumb } from './ExerciseThumb';
import { IconCheck, IconInfo, IconNote } from './ui/Icons';
import { DAY_LABEL } from '@/domain/constants';
import type { Exercise } from '@/types';

interface Props {
  exercise: Exercise;
  selected: boolean;
  /** Already in the open workout (add mode): shown ticked and cannot be picked again. */
  inWorkout: boolean;
  hasNote: boolean;
  /** "Last: 60 kg × 10 · 5 days ago" or "Not done yet". */
  lastText: string;
  /** Show which day the exercise belongs to (search results and the Everything scope). */
  showDay: boolean;
  onToggle: () => void;
  onInfo: () => void;
  /** Calisthenics picker (C1): small tags after the name ("Gym", "Skill") instead of the day, and greyed when you lack the equipment. */
  tags?: string[];
  dimmed?: boolean;
  /** Data-day for the row's tint; defaults to the exercise's day. */
  scope?: string;
  /** Calisthenics picker (C2): "Step 4 of 9 · Your step", shown above the last-time line. */
  stepText?: string;
}

/** One exercise in the picker: picture, name, what you did last time, tick box, info button. */
export function PickerRow({ exercise: e, selected, inWorkout, hasNote, lastText, showDay, onToggle, onInfo, tags, dimmed, scope, stepText }: Props) {
  return (
    <li data-day={scope ?? e.day} className={`flex items-center border-b border-line ${selected ? 'bg-day/10' : ''}${dimmed ? ' opacity-60' : ''}`}>
      <button
        onClick={() => !inWorkout && onToggle()}
        aria-pressed={selected}
        disabled={inWorkout}
        className="flex min-h-[68px] min-w-0 flex-1 items-center gap-3 py-2 pl-4 pr-1 text-left disabled:opacity-50"
      >
        <ExerciseThumb exercise={e} width={68} />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold leading-snug">
            {e.name}
            {e.hidden && <span className="ml-2 rounded-full border border-line px-2 py-px align-middle text-[11px] font-semibold text-muted">Hidden</span>}
            {showDay && <span className="ml-2 rounded-full bg-raised px-2 py-px align-middle text-[11px] font-semibold text-muted">{DAY_LABEL[e.day]}</span>}
            {tags?.map((t) => <span key={t} className="ml-2 rounded-full bg-raised px-2 py-px align-middle text-[11px] font-semibold text-muted">{t}</span>)}
          </span>
          {/* C10: wraps instead of cutting off "Step 3 of 6 · Your step" at 360 px. */}
          {stepText && <span className="block text-[13px] font-semibold leading-snug" data-testid="row-step">{stepText}</span>}
          <span className="flex items-center gap-1 text-[13px] text-muted">
            <span className="min-w-0">{lastText}</span>
            {hasNote && (
              <>
                <IconNote size={14} className="shrink-0" />
                <span className="sr-only">Has a machine note</span>
              </>
            )}
          </span>
        </span>
        <span className={`grid size-8 shrink-0 place-items-center rounded-full border-2 ${selected ? 'border-day bg-day text-on-day' : inWorkout ? 'border-ok bg-ok text-on-ok' : 'border-line'}`}>
          {(selected || inWorkout) && <IconCheck size={18} />}
        </span>
      </button>
      <button onClick={onInfo} aria-label={`About ${e.name}`} className="grid size-12 shrink-0 place-items-center text-muted">
        <IconInfo />
      </button>
    </li>
  );
}
