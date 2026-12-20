import { useExercises } from '@/data/hooks';
import { dayScope } from '@/domain/cali/focus';
import { stepBadge } from '@/domain/cali/ladders';
import { formatLine, formatTargetText } from '@/domain/cali/formats';
import { setsRangeText } from '@/domain/cali/prescribe';
import { isTimed } from '@/domain/cali/schedule';
import type { ResolvedSession } from '@/domain/cali/planSession';
import { LADDER_BY_ID } from '@/data/caliSeed';
import { useLadderStatuses } from '@/data/caliHooks';

/** One session of a plan (spec 14.3): each slot with its exercise, step and sets × range, what was left out and why, and the time. */
export function PlanSessionCard({ session: s, next }: { session: ResolvedSession; next?: boolean }) {
  const { byId } = useExercises();
  // Your own steps count in "Step 4 of 10".
  const ladders = useLadderStatuses()?.ladders;
  const ladderOf = (id: string) => ladders?.find((l) => l.id === id) ?? LADDER_BY_ID.get(id);
  return (
    <li data-day={dayScope('cali', s.focus)} data-testid="plan-session" data-key={s.key} className="rounded-2xl bg-surface p-4">
      <div className="flex items-baseline gap-2">
        <span aria-hidden className="size-3.5 shrink-0 self-center rounded-full bg-day" />
        <h3 className="min-w-0 flex-1 font-display text-[22px] font-bold leading-tight">{s.name}</h3>
        <span className="shrink-0 text-[14px] text-muted">About {s.minutes} min</span>
      </div>
      {next && <p className="text-[13px] font-semibold text-muted">Next up</p>}
      {s.formatPlan && <p className="text-[14px] font-semibold" data-testid="plan-format">{formatLine(s.format, s.formatPlan)}</p>}
      <ul className="mt-2 space-y-2">
        {s.slots.map((slot) => {
          const ladder = slot.ladderId ? ladderOf(slot.ladderId) : undefined;
          return (
            <li key={slot.key} className="flex gap-3" data-testid="plan-slot" data-slot={slot.key}>
              <span className="num w-7 shrink-0 pt-px text-[15px] font-bold text-muted">{slot.key}</span>
              <span className="min-w-0 flex-1">
                <span className={`block text-[15px] font-semibold leading-snug ${slot.optional ? 'text-muted' : ''}`}>{byId.get(slot.exerciseId)?.name ?? slot.exerciseId}</span>
                <span className="block text-[13px] text-muted">
                  {[ladder && slot.stepIdx != null ? stepBadge(slot.stepIdx, ladder) : null, slot.optional ? 'Optional' : null, slot.stepChange === 'up' ? 'New step' : null].filter(Boolean).join(' · ')}
                </span>
                {isTimed(s.format) && <span className="block text-[14px] font-semibold">{formatTargetText(s.format, slot.prescription)}</span>}
                {slot.note && <span className="block text-[13px] text-muted">{slot.note}</span>}
              </span>
              {!isTimed(s.format) && <span className="num shrink-0 text-[16px] font-bold">{setsRangeText(slot.prescription)}</span>}
            </li>
          );
        })}
      </ul>
      {s.dropped.length > 0 && (
        <ul className="mt-3 space-y-1 border-t border-line pt-2 text-[13px] text-muted" data-testid="plan-dropped">
          {s.dropped.map((d) => <li key={d.key}>{d.reason}</li>)}
        </ul>
      )}
      {s.over && s.edited && <p className="mt-2 text-[13px] font-semibold">Longer than the minutes you chose. Your own exercises and sets are never cut.</p>}
      {s.over && !s.edited && <p className="mt-2 text-[13px] text-muted">A little longer than you asked for: this is the shortest version that still covers everything.</p>}
    </li>
  );
}
