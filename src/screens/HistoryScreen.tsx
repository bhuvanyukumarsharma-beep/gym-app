import { useState } from 'react';
import { Link } from 'react-router-dom';
import { DayDisc } from '@/components/DayDisc';
import { PageHeader } from '@/components/PageHeader';
import { IconChevron } from '@/components/ui/Icons';
import { useSessionRows } from '@/data/hooks';
import { DAY_LABEL, HISTORY_PAGE } from '@/domain/constants';
import { isDay } from '@/domain/session';
import { formatDateShort, formatMinutes, formatVolume, monthLabel, pluralize } from '@/domain/format';
import { SessionDisc } from '@/components/SessionDisc';
import { dayScope, workoutLabel, workoutPath } from '@/domain/cali/focus';
import { matchesHistoryKind, showHistoryChips, type HistoryKind } from '@/domain/cali/summary';

const KINDS: { id: HistoryKind; label: string }[] = [{ id: 'all', label: 'All' }, { id: 'gym', label: 'Gym' }, { id: 'cali', label: 'Calisthenics' }];

export function HistoryScreen() {
  const { rows, ready } = useSessionRows();
  const [shown, setShown] = useState(HISTORY_PAGE);
  const [kind, setKind] = useState<HistoryKind>('all');
  // All · Gym · Calisthenics only when you have both kinds of workout (spec 11).
  const chips = showHistoryChips(rows.map((r) => r.session.day));
  const list = chips ? rows.filter((r) => matchesHistoryKind(r.session.day, kind)) : rows;

  // A greasing the groove day is not a workout (calisthenics spec 15): it is listed, but not counted.
  const workouts = rows.filter((r) => !r.gtg).length;

  const months: { label: string; items: typeof rows }[] = [];
  for (const r of list.slice(0, shown)) {
    const label = monthLabel(r.session.startedAt.slice(0, 10));
    const last = months[months.length - 1];
    if (last?.label === label) last.items.push(r);
    else months.push({ label, items: [r] });
  }

  return (
    <div>
      <PageHeader title="History" subtitle={workouts ? pluralize(workouts, 'workout') : undefined} />
      {chips && (
        <div role="radiogroup" aria-label="Show" className="flex gap-2 px-4 pt-4" data-testid="history-chips">
          {KINDS.map((k) => (
            <button key={k.id} role="radio" aria-checked={kind === k.id} onClick={() => { setKind(k.id); setShown(HISTORY_PAGE); }} className={`h-11 rounded-full px-4 text-[15px] font-semibold ${kind === k.id ? 'bg-btn text-on-btn' : 'border border-line'}`}>{k.label}</button>
          ))}
        </div>
      )}
      {ready && rows.length === 0 && (
        <p className="px-6 py-16 text-center text-[15px] text-muted">Nothing logged yet. Pick a day on Home and your first workout will show up here.</p>
      )}
      {months.map((m) => (
        <section key={m.label} className="px-4 pt-5">
          <h2 className="mb-2 font-display text-[20px] font-bold">{m.label}</h2>
          <ul className="space-y-2">
            {m.items.map(({ session, stats, exerciseNames, hasNewBest, gtg }) => (
              <li key={session.id}>
                <Link
                  to={workoutPath(session)}
                  data-day={dayScope(session.day, session.caliFocus)}
                  className="flex items-center gap-3 rounded-2xl bg-surface p-3"
                >
                  {isDay(session.day) ? <DayDisc day={session.day} size="sm" /> : session.day === 'cali' ? <SessionDisc session={session} /> : <span className="size-11 rounded-full bg-day" />}
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      {gtg ? 'GTG practice' : session.day === 'cali' ? workoutLabel(session.day, session.caliFocus, (d) => DAY_LABEL[d]) : DAY_LABEL[session.day]} · {formatDateShort(session.startedAt.slice(0, 10))}
                      {session.status === 'active' && <span className="ml-2 rounded-full bg-day px-2 py-0.5 text-[11px] font-bold text-on-day">open</span>}
                      {hasNewBest && <span className="ml-2 rounded-full bg-ok px-2 py-0.5 text-[11px] font-bold text-on-ok">PR</span>}
                    </p>
                    {gtg ? <p className="text-[13px] text-muted" data-testid="gtg-row">{gtg}</p> : <>
                    <p className="truncate text-[13px] text-muted">{exerciseNames.slice(0, 3).join(', ')}{exerciseNames.length > 3 ? ` +${exerciseNames.length - 3}` : ''}</p>
                    <p className="text-[13px] text-muted">
                      {pluralize(stats.exercises, 'exercise')}
                      {session.endedAt ? ` · ${formatMinutes(Date.parse(session.endedAt) - Date.parse(session.startedAt))}` : ''}
                      {' · '}{pluralize(stats.totalSets, 'set')}{session.day === 'cali' ? '' : ` · ${formatVolume(stats.volumeKg)}`}
                    </p>
                    </>}
                  </div>
                  <IconChevron size={18} className="text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {list.length > shown && (
        <div className="px-4 pb-6 pt-4">
          <button onClick={() => setShown((n) => n + HISTORY_PAGE)} className="h-12 w-full rounded-full border border-line text-[15px] font-semibold">Show earlier workouts ({list.length - shown})</button>
        </div>
      )}
    </div>
  );
}
