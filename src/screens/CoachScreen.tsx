import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CoachPainNotice, CoachReview, CoachSkeleton } from '@/components/coach/CoachReview';
import { outcomeText, useOnline } from '@/components/coach/CoachCard';
import { PageHeader } from '@/components/PageHeader';
import { IconChevron } from '@/components/ui/Icons';
import { useCoachPayload, useCoachState } from '@/data/hooks';
import { canRefresh, hasRecentPain } from '@/domain/coach';
import { formatDateLong, formatDateShort } from '@/domain/format';
import { isoDateLocal } from '@/domain/time';
import { useCoach } from '@/state/coach';

/** The Coach: today's review (with safety first), Refresh once a day, and the last 14 days of reviews. */
export function CoachScreen() {
  const state = useCoachState();
  const loading = useCoach((s) => s.loading);
  const outcome = useCoach((s) => s.outcome);
  const online = useOnline();
  const today = isoDateLocal(new Date());
  const payload = useCoachPayload(state?.enabled === true, today);
  const [open, setOpen] = useState<string | null>(null);
  // Leaving the screen cancels a request started here.
  useEffect(() => () => useCoach.getState().cancel('screen'), []);

  if (!state) return <div className="grid min-h-dvh place-items-center text-muted">Loading…</div>;
  const latest = state.latest?.date === today ? state.latest : null;
  const pain = payload ? hasRecentPain(payload) : false;
  const message = outcomeText(outcome);
  const earlier = state.history.filter((h) => h.date !== latest?.date);

  return (
    <div className="pb-10">
      <PageHeader title="Coach" subtitle="Daily AI review of your training" back="/" />
      <div className="space-y-4 px-4 pt-4">
        {!state.enabled ? (
          <div className="rounded-2xl bg-surface p-4">
            <p className="text-[15px]">The Coach is off. It sends nothing until you turn it on.</p>
            <Link to="/settings#coach" className="mt-3 flex h-12 items-center justify-center rounded-xl bg-btn font-semibold text-on-btn">Open Settings → Coach</Link>
          </div>
        ) : (
          <>
            {/* Safety first: before the review, before a loading state, before anything the Coach says. */}
            {pain && !latest && <CoachPainNotice />}
            {latest ? (
              <CoachReview reply={latest.reply} date={latest.date} painFirst={pain} />
            ) : loading ? (
              <div className="rounded-2xl bg-surface p-4" role="status" aria-label="Getting today's review">
                <CoachSkeleton />
                <button onClick={() => useCoach.getState().cancel()} className="mt-3 h-12 w-full rounded-xl border border-line font-semibold">Cancel</button>
              </div>
            ) : (
              <div className="rounded-2xl bg-surface p-4">
                <p className="text-[15px]">No review yet today. It reads a summary of your last few weeks and suggests one or two changes.</p>
                {!online && <p className="mt-2 text-[14px] text-muted" data-testid="coach-offline">You’re offline. The review needs a connection.</p>}
                <button disabled={!online} onClick={() => void useCoach.getState().start('get', 'screen')} className="mt-3 h-12 w-full rounded-xl bg-btn font-semibold text-on-btn disabled:opacity-40">Get today’s review</button>
              </div>
            )}

            {message && <p role="status" data-testid="coach-message" className="rounded-xl bg-danger/10 px-3 py-2 text-[14px]">{message}</p>}

            {latest && (
              <div>
                <button
                  disabled={loading || !online || !canRefresh(latest, today)}
                  onClick={() => void useCoach.getState().start('refresh', 'screen')}
                  className="h-12 w-full rounded-xl border border-line font-semibold disabled:opacity-40"
                >
                  {loading ? 'Getting a new review…' : 'Refresh'}
                </button>
                <p className="mt-1 text-[13px] text-muted">{canRefresh(latest, today) ? 'You can refresh once a day.' : 'Today’s refresh is used. A new review is available tomorrow.'}</p>
                {loading && <button onClick={() => useCoach.getState().cancel()} className="mt-2 h-11 w-full rounded-xl border border-line font-semibold">Cancel</button>}
              </div>
            )}

            {earlier.length > 0 && (
              <section>
                <h2 className="mb-2 font-display text-[22px] font-bold">Earlier reviews</h2>
                <ul className="space-y-2">
                  {earlier.map((h) => (
                    <li key={h.date} className="rounded-2xl bg-surface">
                      <button aria-expanded={open === h.date} onClick={() => setOpen(open === h.date ? null : h.date)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left">
                        <span className="min-w-0 flex-1">
                          <span className="block text-[13px] text-muted">{formatDateShort(h.date)}</span>
                          <span className="block truncate font-semibold">{h.reply.headline}</span>
                        </span>
                        <IconChevron size={18} className={`shrink-0 text-muted transition-transform ${open === h.date ? 'rotate-90' : ''}`} />
                      </button>
                      {open === h.date && (
                        <div className="px-3 pb-3">
                          <CoachReview reply={h.reply} date={h.date} painFirst={false} />
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {latest && <p className="text-[13px] text-muted">Today’s review was made on {formatDateLong(latest.date)} from the summary shown in Settings → Coach → What gets sent.</p>}
          </>
        )}
      </div>
    </div>
  );
}
