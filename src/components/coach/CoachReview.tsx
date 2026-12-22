import { COACH_PAIN_MESSAGE } from '@/domain/coach';
import type { CoachArea, CoachReply } from '@/domain/coachSchema';
import { formatDateLong } from '@/domain/format';

export const AREA_LABEL: Record<CoachArea, string> = {
  load: 'Load',
  volume: 'Volume',
  balance: 'Balance',
  recovery: 'Recovery',
  form: 'Form',
  consistency: 'Consistency',
  bodyweight: 'Body weight',
  skill: 'Skills',
};

export const COACH_DISCLAIMER = 'AI-written from your logged data. Not medical advice.';

/** The pain safety message. It always comes before anything the Coach wrote. */
export function CoachPainNotice() {
  return (
    <div role="note" data-testid="coach-pain-first" className="rounded-2xl border-2 border-pain bg-surface p-3">
      <p className="text-[12px] font-bold uppercase tracking-wide text-danger">Safety first</p>
      <p className="mt-0.5 text-[15px] leading-snug">{COACH_PAIN_MESSAGE}</p>
    </div>
  );
}

/** A full review: safety first, then Watch out, the headline, summary, wins and improvements. Plain text only. */
export function CoachReview({ reply, date, painFirst }: { reply: CoachReply; date: string; painFirst: boolean }) {
  return (
    <article className="space-y-3" data-testid="coach-review">
      {painFirst && <CoachPainNotice />}
      {reply.watchOut && (
        <div data-testid="coach-watch-out" className="rounded-2xl border border-pain bg-pain/10 p-3">
          <p className="text-[12px] font-bold uppercase tracking-wide text-danger">Watch out</p>
          <p className="mt-0.5 text-[15px] leading-snug">{reply.watchOut}</p>
        </div>
      )}
      <div className="rounded-2xl bg-surface p-4">
        <h2 className="font-display text-[26px] font-bold leading-tight" data-testid="coach-headline">{reply.headline}</h2>
        <p className="mt-2 text-[15px] leading-snug">{reply.summary}</p>
      </div>
      {reply.wins.length > 0 && (
        <section className="rounded-2xl bg-surface p-4">
          <h3 className="font-display text-[20px] font-bold">Wins</h3>
          <ul className="mt-1 space-y-1.5">
            {reply.wins.map((w, i) => (
              <li key={i} className="flex gap-2 text-[15px] leading-snug"><span aria-hidden="true" className="text-ok">✓</span><span>{w}</span></li>
            ))}
          </ul>
        </section>
      )}
      <section className="rounded-2xl bg-surface p-4">
        <h3 className="font-display text-[20px] font-bold">{reply.improvements.length === 1 ? 'One thing to change' : 'Things to change'}</h3>
        <ol className="mt-2 space-y-3">
          {reply.improvements.map((m, i) => (
            <li key={i} className="rounded-xl bg-raised p-3">
              <p className="text-[12px] font-semibold uppercase tracking-wide text-muted">{AREA_LABEL[m.area]}</p>
              <p className="text-[16px] font-semibold leading-snug">{m.title}</p>
              <p className="mt-1 text-[14px] leading-snug text-muted"><span className="font-semibold text-ink">Why: </span>{m.why}</p>
              <p className="mt-1 text-[14px] leading-snug"><span className="font-semibold">Next session: </span>{m.action}</p>
            </li>
          ))}
        </ol>
      </section>
      {reply.dataNote && <p className="rounded-2xl bg-surface p-3 text-[14px] text-muted" data-testid="coach-data-note">{reply.dataNote}</p>}
      <p className="text-[13px] text-muted">Generated on {formatDateLong(date)}.</p>
      <p className="text-[13px] text-muted" data-testid="coach-disclaimer">{COACH_DISCLAIMER}</p>
    </article>
  );
}

/** A grey placeholder while the review is on its way. */
export function CoachSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-2 motion-safe:animate-pulse">
      <div className="h-6 w-4/5 rounded bg-raised" />
      <div className="h-4 w-full rounded bg-raised" />
      <div className="h-4 w-2/3 rounded bg-raised" />
    </div>
  );
}
