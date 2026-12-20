import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCaliProgress } from '@/data/caliHooks';
import { useExercises, useFeedHistory, useProgressInputs } from '@/data/hooks';
import { muscleLabel } from '@/data/seed';
import { caliFeed } from '@/domain/cali/feed';
import { caliEntryIds } from '@/domain/cali/progress';
import { buildFeed, filterFeed, groupFeedByWeek, type FeedEvent, type FeedFilter } from '@/domain/feed';
import { FEED_WEEKS_SHOWN } from '@/domain/constants';
import { formatDateShort } from '@/domain/format';
import { jointLabel } from '@/domain/pain';
import { isoDateLocal } from '@/domain/time';
import type { JointId } from '@/types';

const FILTERS: { key: FeedFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'changes', label: 'Changes' },
  { key: 'records', label: 'Records' },
  { key: 'health', label: 'Health' },
];

const CALI_FILTER = { key: 'cali' as const, label: 'Calisthenics' };

const MARK: Record<FeedEvent['group'], string> = { changes: '↔', records: '★', health: '+' };

function linkTo(e: FeedEvent): string | null {
  if (!e.link) return null;
  const { type, id } = e.link;
  switch (type) {
    case 'exercise': return `/progress/exercise/${id}`;
    case 'muscle': return `/muscle/${id}`;
    case 'session': return `/session/${id}/summary`;
    case 'ladder': return `/cali/ladder/${id}`;
    case 'test': return `/cali/test/${id}`;
    case 'plan': return '/cali/plan';
  }
}
/** The ladder and test screens opened from here go back here. */
const FROM = { from: '/progress/feed' };

const weekLabel = (start: string) => `Week of ${formatDateShort(start)}`;

/** "What have I changed?": a timeline built from your history, grouped by week, newest first (spec 4.6), with steps, tests and plans once calisthenics is on (calisthenics spec 16.3). */
export function FeedTab({ cali }: { cali: boolean | undefined }) {
  const history = useFeedHistory();
  const caliData = useCaliProgress(cali);
  const inputs = useProgressInputs();
  const { byId } = useExercises();
  const [filter, setFilter] = useState<FeedFilter>('all');
  const [all, setAll] = useState(false);

  const weeks = useMemo(() => {
    if (!history || cali === undefined || (cali && (!caliData || !inputs))) return null;
    const part = caliData && inputs ? { ...caliFeed({ ...caliData, stats: history.stats }), entries: caliEntryIds(inputs) } : undefined;
    const events = buildFeed(history, isoDateLocal(new Date()), {
      exercise: (id) => byId.get(id)?.name ?? 'an exercise',
      location: (m) => (m.kind === 'joint' ? jointLabel(m.locationId as JointId, m.side) : `${muscleLabel(m.locationId).toLowerCase()}${m.side && m.side !== 'both' ? `, ${m.side === 'l' ? 'left' : 'right'}` : ''}`),
    }, part);
    return groupFeedByWeek(filterFeed(events, filter));
  }, [history, cali, caliData, inputs, byId, filter]);

  return (
    <div>
      <div className="scroll-x px-4 pt-3">
        <div role="radiogroup" aria-label="Show" className="flex gap-2">
          {(cali ? [...FILTERS, CALI_FILTER] : FILTERS).map((f) => (
            <button key={f.key} role="radio" aria-checked={filter === f.key} onClick={() => setFilter(f.key)} className={`h-12 shrink-0 rounded-full border px-5 text-[15px] font-semibold ${filter === f.key ? 'border-transparent bg-btn text-on-btn' : 'border-line'}`}>
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {weeks && weeks.length === 0 && (
        <p className="px-6 py-16 text-center text-[15px] text-muted">
          {filter === 'all' ? 'Nothing to show yet. Finish a few workouts and the changes will appear here: new exercises, heavier weights, records and more.' : 'Nothing here yet.'}
        </p>
      )}

      <div className="space-y-5 px-4 pb-6 pt-3">
        {(weeks ?? []).slice(0, all ? undefined : FEED_WEEKS_SHOWN).map((w) => (
          <section key={w.weekStart}>
            <h2 className="mb-1.5 text-sm font-semibold text-muted">{weekLabel(w.weekStart)}</h2>
            <ul className="overflow-hidden rounded-2xl border border-line bg-surface">
              {w.events.map((e) => {
                const to = linkTo(e);
                const body = (
                  <>
                    <span aria-hidden className={`grid size-8 shrink-0 place-items-center rounded-full text-[15px] font-bold ${e.group === 'records' ? 'bg-ok text-on-ok' : e.group === 'health' ? 'bg-danger text-on-btn' : 'bg-raised'}`}>{MARK[e.group]}</span>
                    <span className="min-w-0 flex-1 text-[15px]">{e.text}</span>
                    <span className="shrink-0 text-[12px] text-muted">{formatDateShort(e.date)}</span>
                  </>
                );
                return (
                  <li key={e.id} className="border-b border-line last:border-b-0">
                    {to ? <Link to={to} state={FROM} className="flex min-h-12 items-center gap-3 px-3 py-2">{body}</Link> : <div className="flex min-h-12 items-center gap-3 px-3 py-2">{body}</div>}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        {weeks && !all && weeks.length > FEED_WEEKS_SHOWN && (
          <button onClick={() => setAll(true)} className="h-12 w-full rounded-full border border-line text-[15px] font-semibold">Show earlier weeks ({weeks.length - FEED_WEEKS_SHOWN})</button>
        )}
      </div>
    </div>
  );
}
