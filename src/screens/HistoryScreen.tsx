import { useState } from 'react';
import { Link } from 'react-router-dom';
import { DayDisc } from '@/components/DayDisc';
import { PageHeader } from '@/components/PageHeader';
import { IconChevron } from '@/components/ui/Icons';
import { useSessionRows } from '@/data/hooks';
import { DAY_LABEL, HISTORY_PAGE } from '@/domain/constants';
import { isDay } from '@/domain/session';
import { formatDateShort, formatMinutes, formatVolume, monthLabel, pluralize } from '@/domain/format';

export function HistoryScreen() {
  const { rows, ready } = useSessionRows();
  const [shown, setShown] = useState(HISTORY_PAGE);

  const months: { label: string; items: typeof rows }[] = [];
  for (const r of rows.slice(0, shown)) {
    const label = monthLabel(r.session.startedAt.slice(0, 10));
    const last = months[months.length - 1];
    if (last?.label === label) last.items.push(r);
    else months.push({ label, items: [r] });
  }

  return (
    <div>
      <PageHeader title="History" subtitle={rows.length ? `${rows.length} ${rows.length === 1 ? 'workout' : 'workouts'}` : undefined} />
      {ready && rows.length === 0 && (
        <p className="px-6 py-16 text-center text-[15px] text-muted">Nothing logged yet. Pick a day on Home and your first workout will show up here.</p>
      )}
      {months.map((m) => (
        <section key={m.label} className="px-4 pt-5">
          <h2 className="mb-2 font-display text-[20px] font-bold">{m.label}</h2>
          <ul className="space-y-2">
            {m.items.map(({ session, stats, exerciseNames, hasNewBest }) => (
              <li key={session.id}>
                <Link
                  to={session.status === 'active' ? `/session/${session.id}` : `/session/${session.id}/summary`}
                  data-day={session.day}
                  className="flex items-center gap-3 rounded-2xl bg-surface p-3"
                >
                  {isDay(session.day) ? <DayDisc day={session.day} size="sm" /> : <span className="size-11 rounded-full bg-day" />}
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      {DAY_LABEL[session.day]} · {formatDateShort(session.startedAt.slice(0, 10))}
                      {session.status === 'active' && <span className="ml-2 rounded-full bg-day px-2 py-0.5 text-[11px] font-bold text-on-day">open</span>}
                      {hasNewBest && <span className="ml-2 rounded-full bg-ok px-2 py-0.5 text-[11px] font-bold text-on-ok">PR</span>}
                    </p>
                    <p className="truncate text-[13px] text-muted">{exerciseNames.slice(0, 3).join(', ')}{exerciseNames.length > 3 ? ` +${exerciseNames.length - 3}` : ''}</p>
                    <p className="text-[13px] text-muted">
                      {pluralize(stats.exercises, 'exercise')}
                      {session.endedAt ? ` · ${formatMinutes(Date.parse(session.endedAt) - Date.parse(session.startedAt))}` : ''}
                      {' · '}{pluralize(stats.totalSets, 'set')} · {formatVolume(stats.volumeKg)}
                    </p>
                  </div>
                  <IconChevron size={18} className="text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {rows.length > shown && (
        <div className="px-4 pb-6 pt-4">
          <button onClick={() => setShown((n) => n + HISTORY_PAGE)} className="h-12 w-full rounded-full border border-line text-[15px] font-semibold">Show earlier workouts ({rows.length - shown})</button>
        </div>
      )}
    </div>
  );
}
