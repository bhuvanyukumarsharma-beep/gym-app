import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { IconChevron } from '@/components/ui/Icons';
import { useCoachState, useProgressInputs } from '@/data/hooks';
import { coachProblemText, hasPainSince } from '@/domain/coach';
import { isoDateLocal } from '@/domain/time';
import { useCoach, type ReviewOutcome } from '@/state/coach';
import { CoachPainNotice, CoachSkeleton, COACH_DISCLAIMER } from './CoachReview';

/** navigator.onLine, kept up to date. */
export function useOnline(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);
  return online;
}

/** The message for an outcome that is not a review: thin data, a missing passcode, Refresh used, or a problem. */
export function outcomeText(o: ReviewOutcome | null): string | null {
  if (!o) return null;
  switch (o.kind) {
    case 'thin': return 'Log a few more workouts first. The review needs at least 3 in the last 4 weeks.';
    case 'no_passcode': return 'Add the passcode in Settings → Coach first.';
    case 'refresh_used': return 'You have used today’s refresh. A new review is available tomorrow.';
    case 'off': return 'The Coach is off. Turn it on in Settings → Coach.';
    case 'error': return coachProblemText(o.problem);
    default: return null;
  }
}

/** Home (gym and calisthenics): today's headline and one improvement, or a one-tap "Get today's review". Only when the Coach is on and has a passcode. */
export function CoachCard() {
  const state = useCoachState();
  const loading = useCoach((s) => s.loading);
  const outcome = useCoach((s) => s.outcome);
  const online = useOnline();
  const inputs = useProgressInputs();
  // Leaving Home cancels a request started from here; it never holds anything else up.
  useEffect(() => () => useCoach.getState().cancel('home'), []);
  // Owner-only (C9): without a passcode on this phone the card never shows, even if the Coach was turned on.
  if (!state?.enabled || !state.passcode) return null;
  const today = isoDateLocal(new Date());
  const latest = state.latest?.date === today ? state.latest : null;
  const message = outcomeText(outcome);
  const pain = inputs ? hasPainSince(inputs.pain, today) : false;

  return (
    <section aria-label="Coach" data-testid="coach-card" className="mt-3 rounded-2xl bg-surface p-3 pl-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-display text-[22px] font-bold leading-none">Coach</h2>
        <span className="text-[12px] text-muted">Daily AI review</span>
      </div>
      {latest ? (
        <>
          {pain && <div className="mt-2"><CoachPainNotice /></div>}
          <p className="mt-2 text-[16px] font-semibold leading-snug" data-testid="coach-card-headline">{latest.reply.headline}</p>
          <p className="mt-1 text-[14px] leading-snug text-muted"><span className="font-semibold text-ink">{latest.reply.improvements[0].title}. </span>{latest.reply.improvements[0].action}</p>
          <Link to="/coach" className="mt-2 inline-flex min-h-11 items-center gap-1 text-[15px] font-semibold">Read full review<IconChevron size={16} /></Link>
          <p className="text-[12px] text-muted">{COACH_DISCLAIMER}</p>
        </>
      ) : loading ? (
        <div className="mt-2 space-y-2" role="status" aria-label="Getting today's review">
          <CoachSkeleton />
          <button onClick={() => useCoach.getState().cancel()} className="h-11 rounded-xl border border-line px-4 text-[15px] font-semibold">Cancel</button>
        </div>
      ) : !online ? (
        <p className="mt-2 text-[14px] text-muted" data-testid="coach-offline">You’re offline. The review needs a connection.</p>
      ) : (
        <>
          {message && <p role="status" className="mt-2 text-[14px] leading-snug" data-testid="coach-card-message">{message}</p>}
          <div className="mt-2 flex items-center gap-2">
            <button onClick={() => void useCoach.getState().start('get', 'home')} className="h-12 flex-1 rounded-xl bg-btn px-4 text-[15px] font-semibold text-on-btn">Get today’s review</button>
            <Link to="/coach" aria-label="Open the Coach" className="grid size-12 shrink-0 place-items-center rounded-xl border border-line"><IconChevron size={18} /></Link>
          </div>
        </>
      )}
    </section>
  );
}
