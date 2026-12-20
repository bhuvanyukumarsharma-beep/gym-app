// The plan on calisthenics Home and the plan screen (calisthenics spec 4.2): Next up with Start and Other session, or Make a plan.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DayDisc } from '@/components/DayDisc';
import { IconChevron } from '@/components/ui/Icons';
import { Sheet } from '@/components/ui/Sheet';
import type { PlanView } from '@/data/caliRepo';
import { useExercises } from '@/data/hooks';
import { repo } from '@/data/repo';
import { CALI_FOCUS_LABEL, dayScope } from '@/domain/cali/focus';
import { exercisePhrase } from '@/domain/cali/format';
import { formatLine } from '@/domain/cali/formats';
import { planStatusLine } from '@/domain/cali/plan';
import type { ResolvedSession } from '@/domain/cali/planSession';
import { formatDateWeekday } from '@/domain/format';

const SHOWN = 3;
/** "Conditioning" is too long for the disc. */
const discLabel = (s: ResolvedSession) => (s.focus === 'conditioning' ? 'Fit' : CALI_FOCUS_LABEL[s.focus]);
const upperFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

interface Props {
  view: PlanView;
  /** A workout is open: starting another shows "finish it first". */
  blocked: boolean;
  onBlocked: () => void;
  /** On the plan screen: no link to the plan, and Start block when the block is over. */
  onPlanScreen?: boolean;
}

export function NextUpCard({ view, blocked, onBlocked, onPlanScreen }: Props) {
  const nav = useNavigate();
  const { byId } = useExercises();
  const [other, setOther] = useState(false);
  const [starting, setStarting] = useState(false);
  const { plan } = view;
  const next = view.sessions.find((s) => s.key === view.next) ?? view.sessions[0];
  if (!next) return null;

  const start = async (key: string) => {
    if (blocked) {
      setOther(false);
      return onBlocked();
    }
    if (starting) return;
    setStarting(true);
    try {
      nav(`/session/${await repo.cali.startPlanSession(plan.id, key)}`);
    } finally {
      setStarting(false);
    }
  };
  const names = next.slots.map((s) => byId.get(s.exerciseId)).filter((x) => !!x).map((x) => upperFirst(exercisePhrase(x)));
  const more = names.length - SHOWN;

  return (
    <section data-day={dayScope('cali', next.focus)} data-testid="next-up" aria-label="Next up" className="mt-5 rounded-2xl border-2 border-day bg-surface p-4">
      <div className="flex items-center gap-4">
        <div className="w-24 shrink-0"><DayDisc day={dayScope('cali', next.focus)} size="md" label={discLabel(next)} /></div>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold text-muted">Next up</p>
          <h2 className="font-display text-[26px] font-bold leading-tight" data-testid="next-up-name">{next.name}</h2>
          <p className="text-[14px] font-semibold" data-testid="next-up-status">{planStatusLine(view)}</p>
          <p className="text-[14px] text-muted">{[next.formatPlan ? formatLine(next.format, next.formatPlan) : null, `About ${next.minutes} min`].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      <p className="mt-3 text-[15px]" data-testid="next-up-exercises">
        {names.slice(0, SHOWN).join(' · ')}
        {more > 0 && <> <span className="whitespace-nowrap text-muted">+ {more} more</span></>}
      </p>
      {view.back && (
        <p className="mt-2 rounded-xl bg-raised px-3 py-2 text-[14px]" data-testid="welcome-back">
          Welcome back. This session keeps your last numbers, with one set fewer.
          {view.back === 'long' && <> A <Link to="/cali/test" className="font-semibold underline underline-offset-2">retest</Link> is a good idea after a long break.</>}
        </p>
      )}
      {/* On Home this is a suggestion card (C8). */}
      {view.over && onPlanScreen && <StartBlock view={view} />}
      <div className="mt-3 flex gap-2">
        <button onClick={() => void start(next.key)} disabled={starting} className="h-14 flex-1 rounded-2xl bg-btn text-[18px] font-bold text-on-btn disabled:opacity-40">Start</button>
        {(view.sessions.length > 1 || (view.practice?.slots.length ?? 0) > 0) && <button onClick={() => setOther(true)} className="h-14 rounded-2xl border border-line px-4 text-[15px] font-semibold">Other session</button>}
      </div>
      {!onPlanScreen && (
        <Link to="/cali/plan" className="-mb-2 mt-1 flex min-h-12 items-center justify-between gap-2 text-[15px] font-semibold" data-testid="open-plan">
          <span className="min-w-0">{plan.name}</span>
          <span className="flex shrink-0 items-center gap-1 text-muted">{view.doneThisWeek} of {plan.daysPerWeek} this week<IconChevron size={18} /></span>
        </Link>
      )}

      <Sheet open={other} onClose={() => setOther(false)} title="Other session" subtitle="Your plan carries on from the one you do.">
        <ul className="space-y-2" data-testid="other-sessions">
          {view.sessions.map((s) => {
            const last = view.lastDone.get(s.key);
            return (
              <li key={s.key} data-day={dayScope('cali', s.focus)}>
                <button onClick={() => void start(s.key)} disabled={starting} className="flex min-h-16 w-full items-center gap-3 rounded-2xl bg-raised p-3 text-left">
                  <span aria-hidden className="size-4 shrink-0 rounded-full bg-day" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{s.name}{s.key === next.key && <span className="font-normal text-muted"> · Next up</span>}</span>
                    <span className="block text-[13px] text-muted">{last ? `Last done ${formatDateWeekday(last)}` : 'Not done yet'} · about {s.minutes} min</span>
                  </span>
                  <IconChevron size={18} className="shrink-0 text-muted" />
                </button>
              </li>
            );
          })}
          {view.practice && view.practice.slots.length > 0 && (
            <li data-day={dayScope('cali', view.practice.focus)}>
              <button onClick={() => void start(view.practice!.key)} disabled={starting} className="flex min-h-16 w-full items-center gap-3 rounded-2xl bg-raised p-3 text-left">
                <span aria-hidden className="size-4 shrink-0 rounded-full bg-day" />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{view.practice.name}</span>
                  <span className="block text-[13px] text-muted">Extra: your plan stays where it is · about {view.practice.minutes} min</span>
                </span>
                <IconChevron size={18} className="shrink-0 text-muted" />
              </button>
            </li>
          )}
        </ul>
      </Sheet>
    </section>
  );
}

/** After week 4 (LOGIC 10.6): normal training goes on, and the next block starts when you say so. */
function StartBlock({ view }: { view: PlanView }) {
  const { plan } = view;
  return (
    <div className="mt-2 rounded-xl bg-raised p-3 text-[14px]" data-testid="block-done">
      <p><span className="font-semibold">Block {plan.blockNumber} is done.</span> The next one is 3 normal weeks and a lighter one.</p>
      <button onClick={() => void repo.cali.startNewBlock(plan.id)} className="mt-2 h-12 w-full rounded-xl border border-line bg-surface text-[15px] font-semibold">Start block {plan.blockNumber + 1}</button>
    </div>
  );
}

/** Home without a plan. */
export function MakePlanCard() {
  return (
    <section data-day="full" data-testid="make-plan" className="mt-5 rounded-2xl border-2 border-day bg-surface p-4">
      <div className="flex items-center gap-4">
        <div className="w-24 shrink-0"><DayDisc day="full" size="md" label="Plan" /></div>
        <p className="min-w-0 flex-1 text-[17px] font-semibold leading-snug">Get a plan made for your goal, days and equipment.</p>
      </div>
      <Link to="/cali/plan/new" className="mt-3 grid h-14 place-items-center rounded-2xl bg-btn text-[18px] font-bold text-on-btn">Make a plan</Link>
    </section>
  );
}
