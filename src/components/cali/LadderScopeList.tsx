import { Link } from 'react-router-dom';
import { IconCheck, IconChevron } from '@/components/ui/Icons';
import type { LadderPickRow } from '@/domain/cali/ladderView';

interface Props {
  rows: LadderPickRow[];
  loading: boolean;
  picked: readonly string[];
  inWorkout: ReadonlySet<string>;
  lockedReason: (row: LadderPickRow) => string | null;
  onToggle: (exerciseId: string) => void;
}

/** The picker's Ladders scope (calisthenics spec 6.3): one row per ladder; ticking adds its working step, or the next one when you are ready. */
export function LadderScopeList({ rows, loading, picked, inWorkout, lockedReason, onToggle }: Props) {
  return (
    <ul data-testid="ladder-scope">
      {rows.length === 0 && <li className="p-8 text-center text-[15px] text-muted">{loading ? 'Loading ladders…' : 'No ladder here with your equipment. Turn off Only what I have, or switch to Everything.'}</li>}
      {rows.map((r) => {
        const e = r.exercise;
        const on = !!e && picked.includes(e.id);
        const taken = !!e && inWorkout.has(e.id);
        return (
          <li key={r.ladder.id} data-day={r.ladder.area} className={`flex items-center border-b border-line ${on ? 'bg-day/10' : ''}${e ? '' : ' opacity-60'}`}>
            <button onClick={() => e && !taken && onToggle(e.id)} disabled={!e || taken} aria-pressed={on} className="flex min-h-[68px] min-w-0 flex-1 items-center gap-3 py-2 pl-4 pr-1 text-left disabled:opacity-60">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold leading-snug">{r.ladder.name}</span>
                <span className="block truncate text-[13px] text-muted">{r.detail}</span>
                {r.readyToMoveUp && <span className="block text-[12px] font-semibold text-ok">Ready to move up</span>}
                {!e && <span className="block text-[12px] text-muted">{lockedReason(r) ?? 'Needs equipment you have not ticked'}</span>}
              </span>
              <span className={`grid size-8 shrink-0 place-items-center rounded-full border-2 ${on ? 'border-day bg-day text-on-day' : taken ? 'border-ok bg-ok text-on-ok' : 'border-line'}`}>
                {(on || taken) && <IconCheck size={18} />}
              </span>
            </button>
            <Link to={`/cali/ladder/${r.ladder.id}`} aria-label={`Open the ${r.ladder.name.toLowerCase()}`} className="grid size-12 shrink-0 place-items-center text-muted"><IconChevron /></Link>
          </li>
        );
      })}
    </ul>
  );
}
